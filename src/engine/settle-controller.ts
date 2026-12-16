/**
 * SettleController — minimal programmatic-scroll guard + scrub-settle.
 *
 * CSS scroll-snap (mandatory) handles normal paging behavior natively.
 * This controller handles:
 *   1. Suppress scrollend from programmatic scrolls.
 *   2. Track lastScrollDirection for other engine consumers.
 *   3. Idle-fallback timer for browsers without scrollend.
 *   4. Animated settle to nearest scene after timeline scrub release.
 */

import { easeOutExpo } from './easing';
import { rootAttrs } from './root-state';

export type ProgrammaticScrollSource =
  | 'none'
  | 'settle'
  | 'chapter-nav'
  | 'timeline'
  | 'scrub'
  | 'zoom-exit';

interface SettleEngine {
  state: {
    settleState: 'idle' | 'settling';
    lastScrollDirection: 'up' | 'down' | 'idle';
    scrollDirection: 'up' | 'down' | 'idle';
    zoomMode: string;
    scrubbing: boolean;
    viewportH: number;
    prefersReducedMotion: boolean;
  };
  /**
   * Raw paging scenes (unmerged). `settleAfterScrub` lands on the nearest
   * paging scene top — not the nearest surface-group boundary.
   */
  pagingScenes: readonly { top: number; bottom: number }[];
  programmaticScrollSource: ProgrammaticScrollSource;
  beginProgrammatic(source: ProgrammaticScrollSource): {
    id: number;
    end: (cancelled?: boolean) => void;
  };
  scrollController: {
    isActive(): boolean;
    scrollToY(
      targetY: number,
      duration: number,
      easing?: (t: number) => number
    ): Promise<boolean>;
    cancel(): void;
  };
  kick(): void;
}

const FOCUS_NAV_KEYS = new Set(['Tab']);

export class SettleController {
  private engine: SettleEngine;

  private suppressNextScrollEnd = false;
  private scrollEndSupported: boolean;
  private idleFallbackTimer: number | null = null;
  private static readonly IDLE_FALLBACK_MS = 150;
  // Reserved for future use: focus-nav gating (Tab suppresses snap behavior)
  // @ts-expect-error — set by key handlers, read by future settle logic
  private focusNavigating = false;

  private scrollEndListener: (() => void) | null = null;
  private keyDownListener: ((e: KeyboardEvent) => void) | null = null;
  private keyUpListener: ((e: KeyboardEvent) => void) | null = null;

  constructor(engine: SettleEngine) {
    this.engine = engine;
    this.scrollEndSupported =
      typeof document !== 'undefined' && 'onscrollend' in document;
  }

  // =========================================================================
  // Lifecycle
  // =========================================================================

  init(): void {
    if (this.scrollEndSupported) {
      this.scrollEndListener = (): void => this.onScrollEnd();
      document.addEventListener('scrollend', this.scrollEndListener);
    }

    this.keyDownListener = (e: KeyboardEvent): void => {
      if (FOCUS_NAV_KEYS.has(e.key)) this.focusNavigating = true;
    };
    this.keyUpListener = (e: KeyboardEvent): void => {
      if (FOCUS_NAV_KEYS.has(e.key)) this.focusNavigating = false;
    };
    window.addEventListener('keydown', this.keyDownListener);
    window.addEventListener('keyup', this.keyUpListener);
  }

  destroy(): void {
    if (this.scrollEndListener) {
      document.removeEventListener('scrollend', this.scrollEndListener);
      this.scrollEndListener = null;
    }
    if (this.keyDownListener) {
      window.removeEventListener('keydown', this.keyDownListener);
      this.keyDownListener = null;
    }
    if (this.keyUpListener) {
      window.removeEventListener('keyup', this.keyUpListener);
      this.keyUpListener = null;
    }
    this.clearIdleFallback();
    this.engine.state.settleState = 'idle';
    this.suppressNextScrollEnd = false;
    this.focusNavigating = false;
  }

  /** Called by external programmatic scroll sources. */
  suppressProgrammaticScrollEnd(): void {
    this.suppressNextScrollEnd = true;
  }

  // =========================================================================
  // Scroll handler — direction tracking only
  // =========================================================================

  onScroll(): void {
    // Programmatic scroll → ignore for direction tracking
    if (this.engine.programmaticScrollSource !== 'none') return;

    // Direction freeze
    if (this.engine.state.settleState !== 'settling') {
      this.engine.state.lastScrollDirection =
        this.engine.state.scrollDirection;
    }

    // Idle fallback
    if (!this.scrollEndSupported) {
      this.resetIdleFallback();
    }
  }

  // =========================================================================
  // ScrollEnd — suppress programmatic ones
  // =========================================================================

  private onScrollEnd(): void {
    if (this.suppressNextScrollEnd) {
      this.suppressNextScrollEnd = false;
      return;
    }
    // CSS scroll-snap handles all paging. Nothing to do here.
  }

  private onIdleTimeout(): void {
    this.idleFallbackTimer = null;
    if (this.suppressNextScrollEnd) {
      this.suppressNextScrollEnd = false;
      return;
    }
  }

  /**
   * After scrub release — animate to nearest scene snap point.
   * Called from endScrubbing() while data-scrubbing is still set on <html>,
   * so CSS scroll-snap is disabled and won't interfere with the animation.
   * Re-enables CSS scroll-snap on completion (or cancellation).
   */
  settleAfterScrub(): void {
    const scenes = this.engine.pagingScenes;
    if (scenes.length === 0) {
      rootAttrs.setScrubbing(false);
      return;
    }

    const scrollY = window.scrollY;
    const viewportH = this.engine.state.viewportH;

    // Find nearest scene top (all scenes have scroll-snap-align: start)
    let nearest = scenes[0].top;
    let minDist = Math.abs(scenes[0].top - scrollY);
    for (const s of scenes) {
      const d = Math.abs(s.top - scrollY);
      if (d < minDist) {
        minDist = d;
        nearest = s.top;
      }
    }

    // Clamp to document bounds
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - viewportH);
    nearest = Math.max(0, Math.min(nearest, maxScroll));

    if (Math.abs(nearest - scrollY) < 1) {
      rootAttrs.setScrubbing(false);
      return;
    }

    this.engine.state.settleState = 'settling';
    const prog = this.engine.beginProgrammatic('settle');
    this.suppressNextScrollEnd = true;

    const duration = this.engine.state.prefersReducedMotion ? 0 : 300;

    this.engine.scrollController
      .scrollToY(nearest, duration, easeOutExpo)
      .then((completed) => {
        prog.end(!completed);
        if (this.engine.state.settleState === 'settling') {
          this.engine.state.settleState = 'idle';
        }
        if (!completed) this.suppressNextScrollEnd = false;
        // Re-enable CSS scroll-snap (whether completed or cancelled)
        rootAttrs.setScrubbing(false);
      });

    this.engine.kick();
  }

  cancel(): void {
    this.engine.state.settleState = 'idle';
    // Only clear the programmatic tag if it's still ours. Otherwise a newer
    // scroll (chapter-nav, scrub, zoom-exit) owns it and must not be clobbered.
    if (this.engine.programmaticScrollSource === 'settle') {
      this.engine.programmaticScrollSource = 'none';
    }
    this.suppressNextScrollEnd = false;
    this.clearIdleFallback();
  }

  // =========================================================================
  // Idle fallback timer
  // =========================================================================

  private resetIdleFallback(): void {
    if (this.idleFallbackTimer !== null) {
      clearTimeout(this.idleFallbackTimer);
    }
    this.idleFallbackTimer = window.setTimeout(
      () => this.onIdleTimeout(),
      SettleController.IDLE_FALLBACK_MS
    );
  }

  private clearIdleFallback(): void {
    if (this.idleFallbackTimer !== null) {
      clearTimeout(this.idleFallbackTimer);
      this.idleFallbackTimer = null;
    }
  }
}
