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

import { easeOutExpo, easeOutQuart } from './easing';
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
  pagingScenes: readonly {
    top: number;
    bottom: number;
    stableStart: number;
    stableEnd: number;
  }[];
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
  /** Quiet time after the last user scroll event before checking that the
   *  page rests on a valid snap position. */
  private static readonly ALIGN_CHECK_MS = 260;
  /** Only rescue small misses; larger offsets mean something else is going
   *  on (zoom, resize) and are left to the browser. */
  private static readonly ALIGN_MAX_PX = 80;
  private static readonly ALIGN_DURATION_MS = 280;
  private alignTimer: number | null = null;
  private touching = false;
  private touchStartListener: (() => void) | null = null;
  private touchEndListener: (() => void) | null = null;
  private wheelListener: (() => void) | null = null;
  /** Timestamp of the last wheel / trackpad event. A trackpad or mouse
   *  wheel can pause mid-gesture with no touch events; the guard must not
   *  grab the page then (that was the slight stutter after PR 21). */
  private lastWheelAt = 0;
  /** Last user scroll event, for the toolbar (chrome-resize) landing. */
  private lastUserScrollAt = 0;
  private chromeTimer: number | null = null;
  private chromeActive = false;
  private static readonly CHROME_QUIET_MS = 220;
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

    this.touchStartListener = (): void => {
      this.touching = true;
      this.clearAlignTimer();
    };
    this.touchEndListener = (): void => {
      this.touching = false;
      this.scheduleAlignCheck();
    };
    window.addEventListener('touchstart', this.touchStartListener, { passive: true });
    window.addEventListener('touchend', this.touchEndListener, { passive: true });
    window.addEventListener('touchcancel', this.touchEndListener, { passive: true });
    this.wheelListener = (): void => {
      this.lastWheelAt = performance.now();
      this.scheduleAlignCheck();
    };
    window.addEventListener('wheel', this.wheelListener, { passive: true });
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
    if (this.touchStartListener) {
      window.removeEventListener('touchstart', this.touchStartListener);
      this.touchStartListener = null;
    }
    if (this.touchEndListener) {
      window.removeEventListener('touchend', this.touchEndListener);
      window.removeEventListener('touchcancel', this.touchEndListener);
      this.touchEndListener = null;
    }
    if (this.wheelListener) {
      window.removeEventListener('wheel', this.wheelListener);
      this.wheelListener = null;
    }
    this.clearAlignTimer();
    if (this.chromeTimer !== null) {
      clearTimeout(this.chromeTimer);
      this.chromeTimer = null;
    }
    if (this.chromeActive) {
      this.chromeActive = false;
      rootAttrs.setViewportResizing(false);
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
    this.lastUserScrollAt = performance.now();

    // Direction freeze
    if (this.engine.state.settleState !== 'settling') {
      this.engine.state.lastScrollDirection =
        this.engine.state.scrollDirection;
    }

    // Idle fallback
    if (!this.scrollEndSupported) {
      this.resetIdleFallback();
    }

    this.scheduleAlignCheck();
  }

  // =========================================================================
  // Snap-rest guard
  //
  // iOS/iPadOS Safari sometimes ends a momentum scroll a few dozen px short
  // of the snap position, typically when the toolbar collapses during the
  // fling (seen on the first scroll from the hero, 2026-12-17). WebKit then
  // corrects it only on its next style change, as one hard jump. This guard
  // notices the bad rest position shortly after scrolling stops and glides
  // to the nearest valid position instead.
  // =========================================================================

  // =========================================================================
  // Safari toolbar (chrome resize)
  //
  // When Safari's tab/address bar collapses or expands, the viewport height
  // changes mid-scroll. WebKit's CSS snap then lands short or re-snaps with
  // a hard jump (Jonathan, 2026-12-17: problems appear exactly when the bar
  // moves). Like the reference site, snapping is switched off while the
  // viewport is changing; once finger, scroll and toolbar are all still, we
  // glide to the nearest snap position ourselves and switch snap back on.
  // =========================================================================

  onChromeResize(): void {
    if (this.engine.state.prefersReducedMotion) return;
    if (this.engine.state.zoomMode !== 'idle') return;
    if (this.engine.state.scrubbing) return;
    if (document.documentElement.dataset.pagingMode === 'custom') return;
    if (!this.chromeActive) {
      this.chromeActive = true;
      rootAttrs.setViewportResizing(true);
    }
    this.armChromeTimer(SettleController.CHROME_QUIET_MS);
  }

  private armChromeTimer(ms: number): void {
    if (this.chromeTimer !== null) clearTimeout(this.chromeTimer);
    this.chromeTimer = window.setTimeout(() => {
      this.chromeTimer = null;
      this.finishChromeResize();
    }, ms);
  }

  private finishChromeResize(): void {
    if (!this.chromeActive) return;
    const sinceScroll = performance.now() - this.lastUserScrollAt;
    const sinceWheel = performance.now() - this.lastWheelAt;
    if (
      this.touching ||
      sinceScroll < 150 ||
      sinceWheel < 300 ||
      this.engine.programmaticScrollSource !== 'none'
    ) {
      this.armChromeTimer(120);
      return;
    }
    const y = window.scrollY;
    const maxScroll = Math.max(
      0,
      document.documentElement.scrollHeight - this.engine.state.viewportH
    );
    let target = this.nearestRestY(y);
    const done = (): void => {
      this.chromeActive = false;
      rootAttrs.setViewportResizing(false);
    };
    if (target === null) {
      done();
      return;
    }
    target = Math.max(0, Math.min(target, maxScroll));
    if (Math.abs(target - y) < 1.5) {
      done();
      return;
    }
    this.glideTo(target, done);
  }

  private scheduleAlignCheck(): void {
    this.clearAlignTimer();
    if (this.touching) return;
    this.alignTimer = window.setTimeout(() => {
      this.alignTimer = null;
      this.checkAlignment();
    }, SettleController.ALIGN_CHECK_MS);
  }

  private clearAlignTimer(): void {
    if (this.alignTimer !== null) {
      clearTimeout(this.alignTimer);
      this.alignTimer = null;
    }
  }

  /** Nearest scroll position at which CSS snap would let the page rest. */
  private nearestRestY(y: number): number | null {
    let best: number | null = null;
    let bestDist = Infinity;
    for (const s of this.engine.pagingScenes) {
      // Inside a long scene's free reading range — a valid rest.
      if (y >= s.stableStart - 1 && y <= s.stableEnd + 1) return y;
      for (const c of [s.stableStart, s.stableEnd]) {
        const d = Math.abs(c - y);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
    }
    return best;
  }

  private checkAlignment(): void {
    if (this.touching) return;
    if (this.chromeActive) return;
    if (this.engine.programmaticScrollSource !== 'none') return;
    if (this.engine.state.zoomMode !== 'idle') return;
    if (this.engine.state.scrubbing) return;
    if (this.engine.state.prefersReducedMotion) return;
    if (document.documentElement.dataset.pagingMode === 'custom') return;
    if (this.engine.scrollController.isActive()) return;

    if (performance.now() - this.lastWheelAt < 400) {
      this.scheduleAlignCheck();
      return;
    }

    const y = window.scrollY;
    const maxScroll = Math.max(
      0,
      document.documentElement.scrollHeight - this.engine.state.viewportH
    );
    let target = this.nearestRestY(y);
    if (target === null) return;
    target = Math.max(0, Math.min(target, maxScroll));
    const dist = Math.abs(target - y);
    if (dist < 1.5 || dist > SettleController.ALIGN_MAX_PX) return;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (Math.abs(window.scrollY - y) > 0.5) return; // still moving
        if (this.touching || this.alignTimer !== null) return;
        if (this.engine.programmaticScrollSource !== 'none') return;
        this.glideTo(target as number);
      })
    );
  }

  private glideTo(target: number, after?: () => void): void {

    // Snap off while we glide, so the browser doesn't fight the tween.
    rootAttrs.setScrubbing(true);
    this.engine.state.settleState = 'settling';
    const prog = this.engine.beginProgrammatic('settle');
    this.suppressNextScrollEnd = true;
    this.engine.scrollController
      .scrollToY(target, SettleController.ALIGN_DURATION_MS, easeOutQuart)
      .then((completed) => {
        prog.end(!completed);
        if (this.engine.state.settleState === 'settling') {
          this.engine.state.settleState = 'idle';
        }
        if (!completed) this.suppressNextScrollEnd = false;
        if (!this.engine.state.scrubbing) rootAttrs.setScrubbing(false);
        after?.();
      });
    this.engine.kick();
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
