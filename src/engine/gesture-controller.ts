/**
 * GestureController — mobile-touch scene paging.
 *
 * Responsibilities:
 *   - Maintain a strict user-gesture lifecycle (one touchstart → one decision).
 *   - Sample `window.scrollY` velocity during a gesture (never during
 *     programmatic scrolls).
 *   - On `touchend`, run a short quiet-window. If the peak velocity crossed
 *     the flick threshold and the user has left the origin stable interval,
 *     commit an early settle to `origin ± 1` — don't wait for iOS inertia's
 *     `scrollend`.
 *   - Otherwise fall through to `scrollend` (slow-drag branch): advance when
 *     the next scene is >= 50% visible, return to origin otherwise. If the
 *     gesture ended inside a stable interval of a `flow` scene, do nothing —
 *     free reading inside long text is preserved.
 *   - Never open a gesture while a programmatic scroll is active. Never
 *     produce more than one decision per gesture.
 *
 * Scroll ownership stays with `ScrollController`: settle commits call
 * `scrollController.scrollToY` wrapped in `engine.beginProgrammatic('settle')`.
 *
 * Activation: constructed unconditionally by the engine. Listeners are only
 * attached when `matchMedia('(pointer: coarse) and (max-width: 767px)')`
 * matches, except Apple touch devices by default. Desktop and iPhone Safari
 * keep native CSS scroll-snap unless explicitly overridden.
 */

import type { SceneGeometry } from './types';
import { easeOutExpo } from './easing';
import { currentMaxScrollY, getViewportH } from './viewport';

// Tunable constants — instrumentation-driven (see debugFlags.enableGestureLogging).
const FLICK_THRESHOLD_PX_MS = 0.8;
const QUIET_WINDOW_MS = 55;
const SETTLE_DURATION_MS = 300;
const EXIT_MARGIN_PX = 2;
/** Ring capacity for velocity samples. Enough to cover one iOS touch frame burst. */
const VELOCITY_SAMPLE_MAX = 8;
/** Scene-visibility fraction above which the slow-drag branch advances. */
const ADVANCE_FRACTION = 0.5;
/**
 * If `scrollend` hasn't arrived this long after touchend (and no flick was
 * committed), run the slow-drag decision ourselves. Covers the iOS edge case
 * where a drag with no residual inertia sometimes doesn't emit scrollend.
 */
const SCROLLEND_FALLBACK_MS = 250;

// Mobile viewport gate — shared with the CSS `data-paging-mode` attribute.
// Actual attach also requires the URL override to not be `force-off`; Apple
// touch devices stay native unless `?gc=force-on` is present.
const MOBILE_MATCH = '(pointer: coarse) and (max-width: 767px)';

/**
 * URL query override for dev/test:
 *   ?gc=force-on  → run GC if matchMedia matches, bypass the Apple filter
 *   ?gc=force-off → never run GC
 * No parameter → Apple touch devices use native CSS snap.
 */
type GCOverride = 'force-on' | 'force-off' | null;

function readGCOverride(): GCOverride {
  if (typeof window === 'undefined') return null;
  try {
    const v = new URLSearchParams(window.location.search).get('gc');
    if (v === 'force-on' || v === 'force-off') return v;
  } catch {
    /* malformed URL — ignore */
  }
  return null;
}

/**
 * Detect Apple touch devices (iPhone, iPad, iPod), including iPads that
 * report as MacIntel under "Request Desktop Site". MacBooks are excluded by
 * requiring touch points. Result is cached because platform identity does not
 * change at runtime.
 */
let appleTouchDeviceCache: boolean | null = null;
function isAppleTouchDevice(): boolean {
  if (appleTouchDeviceCache !== null) return appleTouchDeviceCache;
  if (typeof navigator === 'undefined') {
    appleTouchDeviceCache = false;
    return false;
  }
  const vendor = navigator.vendor ?? '';
  const ua = navigator.userAgent ?? '';
  const touchPoints = navigator.maxTouchPoints ?? 0;
  const vendorApple = vendor.includes('Apple');
  const uaIOS = /iPhone|iPad|iPod/.test(ua);
  const iPadAsMac = navigator.platform === 'MacIntel' && touchPoints > 1;
  appleTouchDeviceCache =
    (vendorApple && touchPoints > 0) || uaIOS || iPadAsMac;
  return appleTouchDeviceCache;
}

interface GestureEngine {
  state: {
    viewportH: number;
    prefersReducedMotion: boolean;
  };
  pagingScenes: readonly SceneGeometry[];
  programmaticScrollSource: string;
  beginProgrammatic(source: 'settle'): {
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
}

type GesturePhase =
  | 'open'
  | 'scroll'
  | 'finger-released'
  | 'deciding'
  | 'settling'
  | 'closed';

type GestureMode = 'none' | 'flick' | 'drag' | 'flow-rest';

type VelocitySample = { ts: number; y: number };

export type GestureLogEntry = {
  ts: number;
  gestureId: number;
  phase: GesturePhase;
  scrollY: number;
  netDelta: number;
  peakAbsVelocity: number;
  mode: GestureMode;
  targetSceneIndex: number | null;
  targetY: number | null;
  source: string;
  decisionMade: boolean;
  note?: string;
};

const GESTURE_LOG_MAX = 300;

export class GestureController {
  private engine: GestureEngine;

  // Activation / media-query state
  private mediaQuery: MediaQueryList | null = null;
  private mediaChangeListener: ((e: MediaQueryListEvent) => void) | null = null;
  private listenersAttached = false;

  // Option P: URL override for dev/test (read once at construction).
  private readonly gcOverride: GCOverride = readGCOverride();

  // Bound event handlers (null when detached).
  private touchStartHandler: ((e: TouchEvent) => void) | null = null;
  private touchEndHandler: ((e: TouchEvent) => void) | null = null;
  private touchCancelHandler: ((e: TouchEvent) => void) | null = null;
  private scrollHandler: (() => void) | null = null;
  private scrollEndHandler: (() => void) | null = null;

  // Gesture state — reset on every touchstart.
  private gestureActive = false;
  private gestureId = 0;
  private gestureOriginSceneIndex = -1;
  private gestureStartScrollY = 0;
  private gestureNetDelta = 0;
  private gestureDirection: 'up' | 'down' | null = null;
  private peakAbsVelocity = 0;
  private gestureHasExitedOriginInterval = false;
  private gestureDecisionMade = false;
  private fingerReleased = false;
  private velocitySamples: VelocitySample[] = [];
  private quietWindowTimer: number | null = null;
  private scrollEndFallbackTimer: number | null = null;

  // Dev-only log (allocated only when debugFlags.enableGestureLogging).
  private log: GestureLogEntry[] = [];
  private logEnabled = false;

  constructor(engine: GestureEngine) {
    this.engine = engine;
  }

  // =========================================================================
  // Lifecycle
  // =========================================================================

  init(): void {
    if (typeof window === 'undefined') return;
    this.mediaQuery = window.matchMedia(MOBILE_MATCH);
    this.mediaChangeListener = (_e: MediaQueryListEvent): void => {
      if (this.enableGestureListeners && this.shouldActivateGC()) {
        this.attachListeners();
      } else {
        this.detachListeners();
      }
    };
    // Safari <14 doesn't support addEventListener on MediaQueryList — fall back
    // to the deprecated addListener only if needed.
    if ('addEventListener' in this.mediaQuery) {
      this.mediaQuery.addEventListener('change', this.mediaChangeListener);
    } else {
      (this.mediaQuery as MediaQueryList).addListener(this.mediaChangeListener);
    }
    // Initial attach if already matching.
    // NOTE: no-op until Commit 5 enables this; currently the flag is opt-in
    // via `enableGestureListeners` below.
    if (this.enableGestureListeners && this.shouldActivateGC()) {
      this.attachListeners();
    }
  }

  destroy(): void {
    this.detachListeners();
    if (this.mediaQuery && this.mediaChangeListener) {
      if ('removeEventListener' in this.mediaQuery) {
        this.mediaQuery.removeEventListener('change', this.mediaChangeListener);
      } else {
        (this.mediaQuery as MediaQueryList).removeListener(
          this.mediaChangeListener
        );
      }
    }
    this.mediaQuery = null;
    this.mediaChangeListener = null;
    this.resetGestureState();
  }

  /**
   * Master switch — flipped to `true` in Commit 5 (engine init). In Commit 4
   * this stays `false` so the controller stays dormant even if `init()` was
   * called. Makes it easy to bisect paging regressions.
   */
  private enableGestureListeners = false;

  /**
   * Public: called by the engine during Commit 5 rollout to flip the master
   * switch. Safe to call at any time; re-evaluates the matchMedia gate.
   */
  setEnabled(enabled: boolean): void {
    this.enableGestureListeners = enabled;
    if (enabled && this.shouldActivateGC()) {
      this.attachListeners();
    } else {
      this.detachListeners();
    }
  }

  isActive(): boolean {
    return this.gestureActive;
  }

  /**
   * Debug accessor — true when Apple-touch suppression is currently keeping
   * this controller off. Useful for iPhone console checks.
   */
  get isAppleMobileSuppressed(): boolean {
    return this.gcOverride === null && isAppleTouchDevice();
  }

  /**
   * Combined activation gate: matchMedia + Apple-touch filter + URL override.
   * Does NOT consult `enableGestureListeners` — callers combine both.
   */
  private shouldActivateGC(): boolean {
    if (this.gcOverride === 'force-off') return false;
    if (!this.mediaQuery?.matches) return false;
    if (this.gcOverride === 'force-on') return true;
    // Native CSS snap everywhere by default. The custom controller started
    // its settle tween while the browser's own fling was still running, so
    // on Android the page came to rest 5-500 px off a scene (audit
    // 2026-12-16). `?gc=force-on` keeps it available for experiments.
    return false;
  }

  attachListeners(): void {
    if (this.listenersAttached) return;
    this.listenersAttached = true;
    this.touchStartHandler = (e: TouchEvent): void => this.onTouchStart(e);
    this.touchEndHandler = (e: TouchEvent): void => this.onTouchEnd(e);
    this.touchCancelHandler = (e: TouchEvent): void => this.onTouchCancel(e);
    this.scrollHandler = (): void => this.onScroll();
    this.scrollEndHandler = (): void => this.onScrollEnd();
    window.addEventListener('touchstart', this.touchStartHandler, {
      passive: true,
    });
    window.addEventListener('touchend', this.touchEndHandler, {
      passive: true,
    });
    window.addEventListener('touchcancel', this.touchCancelHandler, {
      passive: true,
    });
    window.addEventListener('scroll', this.scrollHandler, { passive: true });
    if ('onscrollend' in document) {
      document.addEventListener('scrollend', this.scrollEndHandler);
    }
    // Signal CSS: JS now owns paging. CSS scroll-snap rules are gated on this.
    document.documentElement.dataset.pagingMode = 'custom';
  }

  detachListeners(): void {
    if (!this.listenersAttached) return;
    this.listenersAttached = false;
    if (this.touchStartHandler) {
      window.removeEventListener('touchstart', this.touchStartHandler);
      this.touchStartHandler = null;
    }
    if (this.touchEndHandler) {
      window.removeEventListener('touchend', this.touchEndHandler);
      this.touchEndHandler = null;
    }
    if (this.touchCancelHandler) {
      window.removeEventListener('touchcancel', this.touchCancelHandler);
      this.touchCancelHandler = null;
    }
    if (this.scrollHandler) {
      window.removeEventListener('scroll', this.scrollHandler);
      this.scrollHandler = null;
    }
    if (this.scrollEndHandler) {
      document.removeEventListener('scrollend', this.scrollEndHandler);
      this.scrollEndHandler = null;
    }
    delete document.documentElement.dataset.pagingMode;
    this.resetGestureState();
  }

  // =========================================================================
  // Dev instrumentation
  // =========================================================================

  setLogEnabled(enabled: boolean): void {
    this.logEnabled = enabled;
    if (!enabled) this.log = [];
  }

  getLog(): readonly GestureLogEntry[] {
    return this.log;
  }

  private push(
    phase: GesturePhase,
    mode: GestureMode = 'none',
    extras?: Partial<GestureLogEntry>
  ): void {
    if (!this.logEnabled) return;
    this.log.push({
      ts: performance.now(),
      gestureId: this.gestureId,
      phase,
      scrollY: window.scrollY,
      netDelta: this.gestureNetDelta,
      peakAbsVelocity: this.peakAbsVelocity,
      mode,
      targetSceneIndex: null,
      targetY: null,
      source: this.engine.programmaticScrollSource,
      decisionMade: this.gestureDecisionMade,
      ...extras,
    });
    if (this.log.length > GESTURE_LOG_MAX) {
      this.log.shift();
    }
  }

  // =========================================================================
  // touchstart — open gesture
  // =========================================================================

  private onTouchStart(_e: TouchEvent): void {
    // Never open a gesture on top of a programmatic scroll. Cancel the
    // programmatic animation first (user touch always wins) and let the
    // user's next movement potentially open a fresh gesture.
    if (this.engine.programmaticScrollSource !== 'none') {
      if (this.engine.scrollController.isActive()) {
        this.engine.scrollController.cancel();
      }
      this.resetGestureState();
      this.push('open', 'none', { note: 'cancelled-programmatic' });
      return;
    }

    // A new touch during a quiet window → cancel timer, treat as continued
    // gesture (merge into the same gestureId).
    if (this.quietWindowTimer !== null) {
      clearTimeout(this.quietWindowTimer);
      this.quietWindowTimer = null;
      // Don't reset peakAbsVelocity — a quick double-tap flick should still
      // count as one continuous gesture for decision purposes.
      this.fingerReleased = false;
      this.push('open', 'none', { note: 'touchstart-in-quiet-window' });
      return;
    }

    this.gestureId += 1;
    this.gestureActive = true;
    this.gestureStartScrollY = window.scrollY;
    this.gestureNetDelta = 0;
    this.gestureDirection = null;
    this.peakAbsVelocity = 0;
    this.gestureHasExitedOriginInterval = false;
    this.gestureDecisionMade = false;
    this.fingerReleased = false;
    this.velocitySamples.length = 0;
    this.velocitySamples.push({
      ts: performance.now(),
      y: this.gestureStartScrollY,
    });
    this.gestureOriginSceneIndex = this.findSceneIndexAtViewportCenter();
    this.push('open');
  }

  // =========================================================================
  // scroll — sample velocity during gesture
  // =========================================================================

  private onScroll(): void {
    if (!this.gestureActive || this.gestureDecisionMade) return;
    if (this.engine.programmaticScrollSource !== 'none') return;

    const now = performance.now();
    const y = window.scrollY;
    this.velocitySamples.push({ ts: now, y });
    if (this.velocitySamples.length > VELOCITY_SAMPLE_MAX) {
      this.velocitySamples.shift();
    }

    // Instantaneous velocity from last two samples (px/ms).
    if (this.velocitySamples.length >= 2) {
      const a = this.velocitySamples[this.velocitySamples.length - 2];
      const b = this.velocitySamples[this.velocitySamples.length - 1];
      const dt = Math.max(1, b.ts - a.ts);
      const v = Math.abs((b.y - a.y) / dt);
      if (v > this.peakAbsVelocity) this.peakAbsVelocity = v;
    }

    this.gestureNetDelta = y - this.gestureStartScrollY;

    // Freeze direction on first net delta past the margin.
    if (
      this.gestureDirection === null &&
      Math.abs(this.gestureNetDelta) > EXIT_MARGIN_PX
    ) {
      this.gestureDirection = this.gestureNetDelta > 0 ? 'down' : 'up';
    }

    // Detect exit from origin stable interval (with hysteresis).
    if (!this.gestureHasExitedOriginInterval) {
      const origin = this.pagingScene(this.gestureOriginSceneIndex);
      if (origin) {
        const below = y < origin.stableStart - EXIT_MARGIN_PX;
        const above = y > origin.stableEnd + EXIT_MARGIN_PX;
        if (below || above) this.gestureHasExitedOriginInterval = true;
      }
    }

    this.push('scroll');
  }

  // =========================================================================
  // touchend — quiet window → flick or defer to scrollend
  // =========================================================================

  private onTouchEnd(_e: TouchEvent): void {
    if (!this.gestureActive) return;
    this.fingerReleased = true;
    this.push('finger-released');

    if (this.quietWindowTimer !== null) {
      clearTimeout(this.quietWindowTimer);
    }
    this.quietWindowTimer = window.setTimeout(() => {
      this.quietWindowTimer = null;
      this.onQuietWindowExpired();
    }, QUIET_WINDOW_MS);
  }

  private onTouchCancel(_e: TouchEvent): void {
    // Treat cancel same as end — iOS emits this when a swipe is intercepted
    // by another gesture (e.g. pull-to-refresh).
    this.onTouchEnd(_e);
  }

  private onQuietWindowExpired(): void {
    if (!this.gestureActive || this.gestureDecisionMade) return;

    // Fast-flick branch.
    if (
      this.peakAbsVelocity >= FLICK_THRESHOLD_PX_MS &&
      this.gestureHasExitedOriginInterval &&
      this.gestureDirection !== null
    ) {
      const step = this.gestureDirection === 'down' ? 1 : -1;
      const target = this.clampSceneIndex(
        this.gestureOriginSceneIndex + step
      );
      this.push('deciding', 'flick', {
        targetSceneIndex: target,
        targetY: this.pagingScene(target)?.top ?? null,
      });
      this.commitSettle(target, 'flick');
      return;
    }
    // Otherwise wait for scrollend to do slow-drag decision.
    this.push('deciding', 'none', { note: 'waiting-scrollend' });
    // Fallback: some iOS drag patterns don't emit scrollend if there is no
    // residual inertia. If we don't hear one in time, run the slow-drag
    // decision ourselves.
    if (this.scrollEndFallbackTimer !== null) {
      clearTimeout(this.scrollEndFallbackTimer);
    }
    this.scrollEndFallbackTimer = window.setTimeout(() => {
      this.scrollEndFallbackTimer = null;
      if (this.gestureActive && !this.gestureDecisionMade) {
        this.push('deciding', 'none', { note: 'scrollend-fallback' });
        this.onScrollEnd();
      }
    }, SCROLLEND_FALLBACK_MS);
  }

  // =========================================================================
  // scrollend — slow-drag branch
  // =========================================================================

  private onScrollEnd(): void {
    if (!this.gestureActive || this.gestureDecisionMade) return;
    if (!this.fingerReleased) return; // finger still down — not our scrollend
    if (this.engine.programmaticScrollSource !== 'none') return;

    if (this.scrollEndFallbackTimer !== null) {
      clearTimeout(this.scrollEndFallbackTimer);
      this.scrollEndFallbackTimer = null;
    }

    const y = window.scrollY;
    const vh = this.engine.state.viewportH || getViewportH();

    // Flow-rest rule: if we're inside any stable interval of a `flow` scene,
    // leave the user where they let go — preserves free reading scroll.
    const restingIn = this.findPagingSceneAtY(y);
    if (restingIn && restingIn.type === 'flow' && this.inStableInterval(restingIn, y)) {
      this.push('deciding', 'flow-rest', { note: 'flow-rest' });
      this.close();
      return;
    }

    // Slow-drag decision: upper / lower visible pair.
    const { upperIdx, lowerIdx, lowerFraction } = this.computeVisiblePair(y, vh);
    let target: number;
    if (
      lowerIdx !== -1 &&
      lowerFraction >= ADVANCE_FRACTION &&
      lowerIdx !== this.gestureOriginSceneIndex
    ) {
      target = lowerIdx;
    } else if (upperIdx !== -1) {
      target = upperIdx;
    } else {
      // Shouldn't happen, but fall back to origin.
      target = this.gestureOriginSceneIndex;
    }
    target = this.clampSceneIndex(target);

    this.push('deciding', 'drag', {
      targetSceneIndex: target,
      targetY: this.pagingScene(target)?.top ?? null,
    });
    this.commitSettle(target, 'drag');
  }

  // =========================================================================
  // Settle commit
  // =========================================================================

  private commitSettle(targetIndex: number, _mode: GestureMode): void {
    const target = this.pagingScene(targetIndex);
    if (!target) {
      this.close();
      return;
    }
    this.gestureDecisionMade = true;

    const targetY = Math.max(0, Math.min(target.top, currentMaxScrollY()));
    const dur = this.engine.state.prefersReducedMotion ? 0 : SETTLE_DURATION_MS;

    const prog = this.engine.beginProgrammatic('settle');
    this.push('settling', _mode, {
      targetSceneIndex: targetIndex,
      targetY,
    });
    this.engine.scrollController
      .scrollToY(targetY, dur, easeOutExpo)
      .then((completed) => {
        prog.end(!completed);
        this.close();
      });
  }

  private close(): void {
    this.gestureActive = false;
    this.push('closed');
    this.resetGestureState();
  }

  private resetGestureState(): void {
    this.gestureActive = false;
    this.gestureNetDelta = 0;
    this.gestureDirection = null;
    this.peakAbsVelocity = 0;
    this.gestureHasExitedOriginInterval = false;
    this.gestureDecisionMade = false;
    this.fingerReleased = false;
    this.velocitySamples.length = 0;
    if (this.quietWindowTimer !== null) {
      clearTimeout(this.quietWindowTimer);
      this.quietWindowTimer = null;
    }
    if (this.scrollEndFallbackTimer !== null) {
      clearTimeout(this.scrollEndFallbackTimer);
      this.scrollEndFallbackTimer = null;
    }
  }

  // =========================================================================
  // Scene math helpers
  // =========================================================================

  private pagingScene(i: number): SceneGeometry | null {
    const scenes = this.engine.pagingScenes;
    if (i < 0 || i >= scenes.length) return null;
    return scenes[i];
  }

  private clampSceneIndex(i: number): number {
    const scenes = this.engine.pagingScenes;
    if (scenes.length === 0) return 0;
    return Math.max(0, Math.min(i, scenes.length - 1));
  }

  /**
   * Scene whose top/bottom range contains Y (uses viewport center, not top).
   * Returns -1 if no scene is present at the location.
   */
  private findSceneIndexAtViewportCenter(): number {
    const scenes = this.engine.pagingScenes;
    if (scenes.length === 0) return -1;
    const vh = this.engine.state.viewportH || getViewportH();
    const y = window.scrollY + vh / 2;
    for (let i = 0; i < scenes.length; i++) {
      if (y >= scenes[i].top && y < scenes[i].bottom) return i;
    }
    // Past the last scene: return its index.
    return scenes.length - 1;
  }

  private findPagingSceneAtY(y: number): SceneGeometry | null {
    const scenes = this.engine.pagingScenes;
    const vh = this.engine.state.viewportH || getViewportH();
    const probe = y + vh / 2;
    for (const s of scenes) {
      if (probe >= s.top && probe < s.bottom) return s;
    }
    return null;
  }

  private inStableInterval(scene: SceneGeometry, y: number): boolean {
    return y >= scene.stableStart - EXIT_MARGIN_PX && y <= scene.stableEnd + EXIT_MARGIN_PX;
  }

  /**
   * Compute the upper/lower visible pair at scrollY + half-height and the
   * fraction of the lower scene currently visible in the viewport.
   */
  private computeVisiblePair(
    y: number,
    vh: number
  ): { upperIdx: number; lowerIdx: number; lowerFraction: number } {
    const scenes = this.engine.pagingScenes;
    if (scenes.length === 0) {
      return { upperIdx: -1, lowerIdx: -1, lowerFraction: 0 };
    }
    // Upper = the scene whose top is at or above viewport top.
    let upperIdx = -1;
    for (let i = 0; i < scenes.length; i++) {
      if (scenes[i].top <= y) upperIdx = i;
      else break;
    }
    if (upperIdx === -1) upperIdx = 0;
    const lowerIdx = Math.min(upperIdx + 1, scenes.length - 1);
    // Fraction of the lower scene visible = how much of its top→bottom range
    // falls inside [y, y+vh].
    const lower = scenes[lowerIdx];
    const viewTop = y;
    const viewBottom = y + vh;
    const visibleTop = Math.max(viewTop, lower.top);
    const visibleBottom = Math.min(viewBottom, lower.bottom);
    const visiblePx = Math.max(0, visibleBottom - visibleTop);
    const lowerFraction = Math.min(1, visiblePx / vh);
    return { upperIdx, lowerIdx, lowerFraction };
  }
}
