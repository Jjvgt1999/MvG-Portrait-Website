import type {
  EngineState,
  ChapterGeometry,
  SceneGeometry,
  SurfaceGroup,
  SurfaceRegion,
  InvalidationReason,
  TimelineFrameState,
} from './types';
import { SURFACE_COLORS } from './header-theme';
import type { HeaderSurface } from './header-theme';
import { Spring } from './spring';
import { ScrollController } from './scroll-controller';
import { ZoomController } from './zoom-controller';
import { SettleController } from './settle-controller';
import type { ProgrammaticScrollSource } from './settle-controller';
import { GestureController } from './gesture-controller';
import type { GestureLogEntry } from './gesture-controller';
import { easeInOutQuart } from './easing';
import { TimelineEngine } from './timeline/timeline-engine';
import type { TimelineRefs } from './timeline/timeline-engine';
import { DebugLayer } from './debug-layer';
import { rootCSS, rootAttrs, setScopedVar } from './root-state';
import { DESKTOP_TIMELINE_MIN_WIDTH } from './breakpoints';
import { measureGeometry, measureScenes, markBoundaryScenes, mergeConsecutiveSameSurface, computeSurfaceGroups, recomputeStableIntervals, recomputeSurfaceGroupIntervals } from './layout-measurements';
import { watchViewport, getViewportH, getViewportW, currentMaxScrollY } from './viewport';
import { playheadN, activeReferenceN, clamp01 } from './normalize';

const TIMELINE_WIDTH_COLLAPSED = 48;
const TIMELINE_WIDTH_EXPANDED_VW = 0.22;
const SCROLL_IDLE_MS = 200;
const TIMELINE_REVEAL_HOLD_MS = 5000;
const TIMELINE_NAV_SCROLL_DURATION_MS = 3200;
const TIMELINE_NAV_TRANSITION_IN_MS = 520;
const TIMELINE_NAV_TRANSITION_OUT_MS = 620;

type InitParams = {
  zoomStage: HTMLElement;
  content: HTMLElement;
  overlay: HTMLElement;
  timelineRefs: TimelineRefs;
};

export type ScrollRequestOptions = {
  duration?: number;
  source?: ProgrammaticScrollSource;
  visualTransition?: boolean;
};

export const timelineNavScrollOptions: ScrollRequestOptions = {
  duration: TIMELINE_NAV_SCROLL_DURATION_MS,
  source: 'timeline',
  visualTransition: true,
};

function makeInitialState(): EngineState {
  const vh = typeof window !== 'undefined' ? getViewportH() : 800;
  const vw = typeof window !== 'undefined' ? getViewportW() : 1200;
  return {
    rawScrollY: 0,
    viewportW: vw,
    viewportH: vh,
    docHeight: 0,
    playheadRaw: 0,
    activeChapterId: '',
    activePageId: '',
    chapterProgress: 0,
    pageProgress: 0,
    zoomMode: 'idle',
    timelineMode: 'collapsed',
    zoomScale: 1,
    scrollDirection: 'idle',
    scrollDirectionLastY: 0,
    scrollDirectionIdleTimer: 0,
    prefersReducedMotion: false,
    scrubbing: false,
    pastHero: false,
    settleState: 'idle',
    lastScrollDirection: 'idle',
    scrollActive: false,
    hoveringRightEdge: false,
    timelineReveal: false,
    debug: false,
  };
}

function waitForAnimationFrames(count: number): Promise<void> {
  return new Promise((resolve) => {
    const step = (remaining: number): void => {
      if (remaining <= 0) {
        resolve();
        return;
      }
      requestAnimationFrame(() => step(remaining - 1));
    };
    step(count);
  });
}

function waitMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

export class ScrollEngine {
  state: EngineState = makeInitialState();
  chapters: ChapterGeometry[] = [];
  /** Measured scene geometry — merged same-surface runs. Used by header analysis. */
  scenes: SceneGeometry[] = [];
  /**
   * Raw scene geometry, one entry per `[data-scene-type]` in the DOM. Never
   * merged by same-surface. Used by mobile gesture paging and scrub settle —
   * paging must operate at the real scene granularity, not the surface-group
   * granularity.
   */
  pagingScenes: SceneGeometry[] = [];
  /** Surface groups — consecutive same-surface scenes. Used by settle targeting. */
  surfaceGroups: SurfaceGroup[] = [];
  /**
   * Set when a soft-chrome (iOS URL bar) viewport change arrives during an
   * active gesture or programmatic scroll. Stable intervals are re-derived
   * the next time both are idle, avoiding mid-tween geometry flips.
   */
  private pendingChromeRecompute = false;
  /** Token indicating the active programmatic scroll source. 'none' = user scroll. */
  programmaticScrollSource: ProgrammaticScrollSource = 'none';
  /**
   * Monotonic epoch for programmatic-scroll lifecycles.
   * Incremented on every beginProgrammatic(). Async completions check their
   * captured epoch against this to avoid clobbering a newer programmatic scroll
   * that opened while they were in-flight.
   */
  programmaticEpoch = 0;
  /** Measured surface regions for header theme detection. Independent from chapters. */
  surfaceRegions: SurfaceRegion[] = [];

  /** Global surface-background layer (body-level, z-index -1). Engine
   *  writes surface colors + viewport-scale boundary position on it
   *  every rAF tick. Sole target of surface-color updates. */
  private surfaceBgEl: HTMLElement | null = null;
  private scrubJustEnded = false;
  /** Open programmatic handle for the active scrub session. Null when not scrubbing. */
  private activeScrubProg: { id: number; end: (cancelled?: boolean) => void } | null = null;

  /** Dev-only: mutable isolation flags. Toggle from console via __engine.debugFlags */
  debugFlags = import.meta.env.DEV ? {
    enableBoundarySnap: true,
    /**
     * When true, GestureController populates a rolling log of touch /
     * settle decisions. Read via `__engine.getGestureFrameLog()`.
     * Off by default — enable from the console:
     *   `__engine.debugFlags.enableGestureLogging = true;`
     *   `__engine.gestureController.setLogEnabled(true);`
     */
    enableGestureLogging: false,
  } : null;

  /** Dev-only: read the latest gesture log entries. */
  getGestureFrameLog(): readonly GestureLogEntry[] {
    return this.gestureController?.getLog() ?? [];
  }

  /** Latest computed surface-layer values, consumed by DebugLayer readouts. */
  headerDebugSnapshot = {
    boundaryZonePx: 0,
    boundariesInZone: 0,
    topSurface: 'paper' as HeaderSurface,
    bottomSurface: 'paper' as HeaderSurface,
  };

  // Springs
  readonly playheadSpring = new Spring(0, 180, 28);
  readonly activeSegmentStartSpring = new Spring(0, 170, 30);
  readonly activeSegmentEndSpring = new Spring(0, 170, 22);
  readonly zoomScaleSpring = new Spring(1, 120, 22);
  readonly timelineWidthSpring = new Spring(TIMELINE_WIDTH_COLLAPSED, 160, 24);
  readonly labelOpacitySpring = new Spring(0, 150, 24);
  readonly labelScaleSpring = new Spring(1, 180, 26);

  // Controllers
  readonly scrollController = new ScrollController();
  settleController!: SettleController;
  gestureController!: GestureController;
  zoomController!: ZoomController;
  timelineEngine!: TimelineEngine;
  debugLayer!: DebugLayer;

  // DOM refs
  private contentEl: HTMLElement | null = null;

  // rAF
  private rafId: number | null = null;
  private lastTime = 0;

  // Pub/sub
  private subscribers = new Set<() => void>();
  private discreteKey = '';

  // Scroll direction tracking
  private scrollIdleTimeoutId: number | null = null;
  // Scroll-active (reveal trigger) tracking — stays true briefly after scroll
  private scrollActiveTimeoutId: number | null = null;
  // Right-edge hover detection threshold (90% of viewport width from left)
  private static readonly RIGHT_EDGE_THRESHOLD_FRAC = 0.9;

  // Measure invalidation
  private pendingMeasureReason: InvalidationReason | null = null;
  private measureDebounceTimer: number | null = null;
  private imageLoadDebounceTimer: number | null = null;

  // Lifecycle guards
  private initialized = false;
  private viewportUnwatch: (() => void) | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private wheelCancelListener: ((e: WheelEvent) => void) | null = null;
  private touchCancelListener: ((e: TouchEvent) => void) | null = null;
  private fontsReadyListener: (() => void) | null = null;
  private debugKeyListener: ((e: KeyboardEvent) => void) | null = null;
  private escapeListener: ((e: KeyboardEvent) => void) | null = null;
  private mouseMoveListener: ((e: MouseEvent) => void) | null = null;
  private pointerLeaveListener: (() => void) | null = null;

  async init(params: InitParams): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    this.contentEl = params.content;

    // Prefers-reduced-motion detection
    this.state.prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    rootAttrs.setReducedMotion(this.state.prefersReducedMotion);
    if (this.state.prefersReducedMotion) {
      // Tune springs to snap instantly
      this.playheadSpring.setPhysics(10000, 300);
      this.activeSegmentStartSpring.setPhysics(10000, 300);
      this.activeSegmentEndSpring.setPhysics(10000, 300);
      this.zoomScaleSpring.setPhysics(10000, 300);
      this.timelineWidthSpring.setPhysics(10000, 300);
      this.labelOpacitySpring.setPhysics(10000, 300);
      this.labelScaleSpring.setPhysics(10000, 300);
    }

    // Controllers
    this.settleController = new SettleController(this);
    this.settleController.init();
    // GestureController owns mobile-touch scene paging where enabled. iOS
    // Safari stays on the native CSS-snap path by default; use `?gc=force-on`
    // for an explicit A/B run of the custom controller.
    this.gestureController = new GestureController(this);
    this.gestureController.init();
    this.gestureController.setEnabled(true);
    this.zoomController = new ZoomController(this, params.zoomStage, params.overlay);
    this.timelineEngine = new TimelineEngine(this, params.timelineRefs);
    this.debugLayer = new DebugLayer(this, params.content);

    // Initial CSS vars (before first tick)
    rootCSS.setScrollY(0);
    rootCSS.setTimelineWidth(TIMELINE_WIDTH_COLLAPSED);
    rootCSS.setLabelOpacity(0);
    rootAttrs.setZoomMode('idle');
    rootAttrs.setTimelineMode('collapsed');
    rootAttrs.setScrollDirection('idle');
    rootAttrs.setChapterBg('paper');
    rootAttrs.setHeaderTheme('light-surface');
    // Cache DOM ref for the global surface layer
    this.cacheHeaderDOMRefs();
    // Set initial surface CSS vars (paper surface) so first paint is
    // correct before the engine tick runs.
    const paperBg = SURFACE_COLORS['paper'];
    if (this.surfaceBgEl) {
      // Surface vars live on #surface-bg itself (its ::before/::after are
      // the only consumers). Writing them on :root would invalidate style
      // for the whole document on every frame.
      setScopedVar(this.surfaceBgEl, '--surface-top', paperBg);
      setScopedVar(this.surfaceBgEl, '--surface-bottom', paperBg);
      setScopedVar(this.surfaceBgEl, '--surface-boundary-px', '0px');
    }
    rootAttrs.setPastHero(false);
    rootAttrs.setTimelineReveal(false);

    // Wheel + touch cancellation of in-flight tweens (passive listeners).
    // All settles are cancellable by user input.
    this.wheelCancelListener = (): void => {
      if (this.scrollController.isActive()) {
        this.scrollController.cancel();
      }
      this.settleController?.cancel();
    };
    this.touchCancelListener = (): void => {
      if (this.scrollController.isActive()) {
        this.scrollController.cancel();
      }
      this.settleController?.cancel();
    };
    window.addEventListener('wheel', this.wheelCancelListener, { passive: true });
    window.addEventListener('touchstart', this.touchCancelListener, { passive: true });

    // Escape key closes zoom
    this.escapeListener = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && this.state.zoomMode === 'zoomed') {
        this.requestZoomExit();
      }
    };
    window.addEventListener('keydown', this.escapeListener);

    // Debug toggle: Shift + D
    this.debugKeyListener = (e: KeyboardEvent): void => {
      if (e.shiftKey && (e.key === 'D' || e.key === 'd')) {
        this.state.debug = !this.state.debug;
        rootAttrs.setDebug(this.state.debug);
        this.debugLayer.refresh();
      }
    };
    window.addEventListener('keydown', this.debugKeyListener);

    // Native scroll listener (passive). The rAF tick reads window.scrollY each
    // frame, but an explicit listener ensures the rAF loop wakes up promptly.
    window.addEventListener('scroll', this.onNativeScroll, { passive: true });

    // Mouse-move listener for right-edge hover detection (timeline reveal)
    this.mouseMoveListener = (e: MouseEvent): void => {
      const frac = e.clientX / this.state.viewportW;
      const hovering = frac >= ScrollEngine.RIGHT_EDGE_THRESHOLD_FRAC;
      if (hovering !== this.state.hoveringRightEdge) {
        this.state.hoveringRightEdge = hovering;
        this.updateTimelineReveal();
      }
    };
    window.addEventListener('mousemove', this.mouseMoveListener, { passive: true });

    // Pointer leaving the window — clear hover state
    this.pointerLeaveListener = (): void => {
      if (this.state.hoveringRightEdge) {
        this.state.hoveringRightEdge = false;
        this.updateTimelineReveal();
      }
    };
    document.addEventListener('mouseleave', this.pointerLeaveListener);

    // ResizeObserver on body for layout changes
    this.resizeObserver = new ResizeObserver(() => {
      this.invalidateMeasure('resize');
    });
    this.resizeObserver.observe(document.body);

    // visualViewport resize — two kinds:
    //   - 'layout': real resize / orientation / keyboard open → full remeasure.
    //   - 'chrome': iOS URL bar show/hide. DOM geometry is unchanged; only
    //     `stableEnd = bottom - viewportH` drifts. Re-derive intervals in-place
    //     to avoid the jank of a full remeasure, and defer while a gesture /
    //     programmatic scroll is active so in-flight targets aren't perturbed.
    this.viewportUnwatch = watchViewport((next, kind) => {
      this.state.viewportH = next.h;
      this.state.viewportW = next.w;
      this.updateTimelineReveal();
      if (kind === 'layout') {
        this.invalidateMeasure('resize');
        return;
      }
      // kind === 'chrome' — Safari toolbar moving. Native snap mis-lands
      // while the viewport height changes, so hand the landing to the
      // settle controller (snap off until things are still again).
      this.settleController?.onChromeResize();
      if (
        this.programmaticScrollSource !== 'none' ||
        this.gestureController?.isActive()
      ) {
        this.pendingChromeRecompute = true;
        return;
      }
      this.applyChromeRecompute();
    });

    // Fonts ready
    if (document.fonts && document.fonts.ready) {
      this.fontsReadyListener = (): void => {
        this.invalidateMeasure('font-load');
      };
      document.fonts.ready.then(this.fontsReadyListener);
    }

    // Image load listeners on current images
    this.attachImageLoadListeners();

    // Initial measure
    await this.invalidateMeasure('init');

    // Kick the loop once so initial CSS vars write
    this.kick();
  }

  destroy(): void {
    if (!this.initialized) return;
    this.initialized = false;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      // Also clear in case it was a setTimeout id (the two id spaces don't conflict
      // in practice but clearing both is harmless and idempotent)
      clearTimeout(this.rafId);
      this.rafId = null;
    }
    this.scrollController.cancel();

    window.removeEventListener('scroll', this.onNativeScroll);
    if (this.wheelCancelListener) {
      window.removeEventListener('wheel', this.wheelCancelListener);
      this.wheelCancelListener = null;
    }
    if (this.touchCancelListener) {
      window.removeEventListener('touchstart', this.touchCancelListener);
      this.touchCancelListener = null;
    }
    if (this.escapeListener) {
      window.removeEventListener('keydown', this.escapeListener);
      this.escapeListener = null;
    }
    if (this.debugKeyListener) {
      window.removeEventListener('keydown', this.debugKeyListener);
      this.debugKeyListener = null;
    }
    if (this.viewportUnwatch) {
      this.viewportUnwatch();
      this.viewportUnwatch = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.mouseMoveListener) {
      window.removeEventListener('mousemove', this.mouseMoveListener);
      this.mouseMoveListener = null;
    }
    if (this.pointerLeaveListener) {
      document.removeEventListener('mouseleave', this.pointerLeaveListener);
      this.pointerLeaveListener = null;
    }
    if (this.scrollActiveTimeoutId !== null) {
      clearTimeout(this.scrollActiveTimeoutId);
      this.scrollActiveTimeoutId = null;
    }
    if (this.measureDebounceTimer !== null) {
      clearTimeout(this.measureDebounceTimer);
      this.measureDebounceTimer = null;
    }
    if (this.imageLoadDebounceTimer !== null) {
      clearTimeout(this.imageLoadDebounceTimer);
      this.imageLoadDebounceTimer = null;
    }
    if (this.scrollIdleTimeoutId !== null) {
      clearTimeout(this.scrollIdleTimeoutId);
      this.scrollIdleTimeoutId = null;
    }

    this.settleController?.destroy();
    this.gestureController?.destroy();
    this.timelineEngine?.destroy();
    this.zoomController?.destroy();
    this.debugLayer?.destroy();

    this.contentEl = null;
    this.chapters = [];
    this.scenes = [];
    this.state = makeInitialState();
    this.subscribers.clear();
  }

  // ============================================================
  // Pub/sub for React
  // ============================================================
  getSnapshot = (): EngineState => this.state;

  subscribe = (cb: () => void): (() => void) => {
    this.subscribers.add(cb);
    return (): void => {
      this.subscribers.delete(cb);
    };
  };

  notifyDiscreteChange(): void {
    const key = `${this.state.activeChapterId}|${this.state.activePageId}|${this.state.zoomMode}|${this.state.timelineMode}|${this.state.pastHero}|${this.state.timelineReveal}|${this.state.debug}|${this.state.scrubbing}`;
    if (key === this.discreteKey) return;
    this.discreteKey = key;
    // React may re-render; the snapshot reference hasn't changed but
    // useSyncExternalStore will call the selector again.
    for (const cb of this.subscribers) cb();
  }

  // ============================================================
  // Arbitration entry points
  // ============================================================

  /**
   * Open a programmatic-scroll lifecycle. Every code path that issues a
   * programmatic scroll (chapter-nav, settle, scrub, zoom-exit, timeline)
   * must wrap itself in a begin/end pair so velocity sampling and gesture
   * opening stay suppressed for its duration.
   *
   * The returned `end(cancelled?)` is idempotent and epoch-checked: if a
   * newer programmatic scroll has begun between begin() and end(), the
   * old end() becomes a no-op and will not clobber the newer source tag.
   */
  beginProgrammatic(source: ProgrammaticScrollSource): {
    id: number;
    end: (cancelled?: boolean) => void;
  } {
    this.programmaticEpoch += 1;
    const id = this.programmaticEpoch;
    this.programmaticScrollSource = source;
    this.settleController?.suppressProgrammaticScrollEnd();
    let ended = false;
    return {
      id,
      end: (_cancelled?: boolean): void => {
        if (ended) return;
        ended = true;
        // Only clear the tag if our epoch is still the active one.
        if (this.programmaticEpoch === id) {
          this.programmaticScrollSource = 'none';
          // Flush any deferred chrome-kind recompute now that we're idle.
          if (this.pendingChromeRecompute) {
            this.applyChromeRecompute();
          }
          if (this.pendingMeasureReason) {
            void this.performMeasure();
          }
        }
      },
    };
  }

  /**
   * Apply a deferred or immediate chrome-kind recompute. Safe to call when
   * `programmaticScrollSource === 'none'`; re-derives stable intervals for
   * `pagingScenes`, `scenes`, and `surfaceGroups` against the current
   * viewport height without touching measured top/bottom coordinates.
   */
  private applyChromeRecompute(): void {
    this.pendingChromeRecompute = false;
    const vh = this.state.viewportH;
    this.pagingScenes = recomputeStableIntervals(this.pagingScenes, vh);
    this.scenes = recomputeStableIntervals(this.scenes, vh);
    this.surfaceGroups = recomputeSurfaceGroupIntervals(this.surfaceGroups, vh);
  }

  async requestScrollTo(
    targetY: number,
    options: number | ScrollRequestOptions = {}
  ): Promise<boolean> {
    if (this.state.zoomMode !== 'idle') return false;
    if (this.state.scrubbing) return false;
    const resolvedOptions: ScrollRequestOptions =
      typeof options === 'number' ? { duration: options } : options;
    const duration = resolvedOptions.duration ?? 1400;
    const source = resolvedOptions.source ?? 'chapter-nav';
    const visualTransition =
      resolvedOptions.visualTransition === true && !this.state.prefersReducedMotion;
    const dur = this.state.prefersReducedMotion ? 0 : duration;
    const prog = this.beginProgrammatic(source);
    // Disable CSS scroll-snap during the animation so intermediate frames
    // aren't snapped. The final target IS a snap point, so re-enabling after
    // the animation doesn't cause a second snap.
    rootAttrs.setScrubbing(true);

    let result = false;
    try {
      if (visualTransition) {
        rootAttrs.setNavigationTransition('timeline');
        await waitMs(TIMELINE_NAV_TRANSITION_IN_MS);
        if (this.programmaticEpoch !== prog.id) return false;
      }

      // Soft ease-in-out (quart) — slower start, slow end, faster middle
      result = await this.scrollController.scrollToY(
        targetY,
        dur,
        easeInOutQuart
      );
      if (result) {
        const clampedTarget = Math.max(0, Math.min(targetY, currentMaxScrollY()));
        window.scrollTo(0, clampedTarget);
        this.kick();
        await waitForAnimationFrames(8);
      }
      return result;
    } finally {
      if (this.programmaticEpoch === prog.id) {
        rootAttrs.setScrubbing(false);
        rootAttrs.setNavigationTransition(null);
        if (visualTransition) {
          await waitMs(TIMELINE_NAV_TRANSITION_OUT_MS);
        }
      }
      prog.end(!result);
    }
  }

  scrollToChapter(
    chapterId: string,
    options?: number | ScrollRequestOptions
  ): void {
    const c = this.chapters.find((ch) => ch.id === chapterId);
    if (!c) return;
    void this.requestScrollTo(c.startY, options);
  }

  scrollToPage(pageId: string, options?: number | ScrollRequestOptions): void {
    for (const c of this.chapters) {
      const p = c.pages.find((pg) => pg.id === pageId);
      if (p) {
        void this.requestScrollTo(this.snapTargetFor(p.startY), options);
        return;
      }
    }
  }

  /**
   * Page anchors sit a little below their scene's top edge. Scrolling to the
   * anchor and then re-enabling CSS snap made the page jump ~100 px at the
   * end of the timeline animation. Target the top of the containing scene
   * instead — that is where snap would put it anyway.
   */
  private snapTargetFor(y: number): number {
    let target = y;
    for (const s of this.pagingScenes) {
      if (s.top <= y + 1) target = s.top;
      else break;
    }
    return target;
  }

  chapterStartY(chapterId: string): number {
    const c = this.chapters.find((ch) => ch.id === chapterId);
    return c ? c.startY : 0;
  }

  pageStartY(pageId: string): number {
    for (const c of this.chapters) {
      const p = c.pages.find((pg) => pg.id === pageId);
      if (p) return this.snapTargetFor(p.startY);
    }
    return 0;
  }

  startScrubbing(): boolean {
    if (this.state.zoomMode === 'entering' || this.state.zoomMode === 'exiting') {
      return false;
    }
    if (this.scrollController.isActive()) {
      this.scrollController.cancel();
    }
    this.state.scrubbing = true;
    rootAttrs.setScrubbing(true); // disable CSS scroll-snap during scrub
    // Mark the whole scrub session as programmatic so gesture / velocity
    // sampling stays suppressed for the duration of the drag.
    this.activeScrubProg = this.beginProgrammatic('scrub');
    this.notifyDiscreteChange();
    return true;
  }

  setScrubTarget(y: number): void {
    if (!this.state.scrubbing) return;
    if (this.state.zoomMode === 'entering' || this.state.zoomMode === 'exiting') {
      return;
    }
    const clamped = Math.max(0, Math.min(y, currentMaxScrollY()));
    window.scrollTo(0, clamped);
  }

  endScrubbing(): void {
    if (!this.state.scrubbing) return;
    this.state.scrubbing = false;
    // Keep data-scrubbing set until settleAfterScrub() finishes its animation
    // — otherwise CSS scroll-snap would instantly snap (no animation).
    // Flag survives until after the click event that follows pointerup,
    // preventing handleTrackClick from triggering zoom enter.
    this.scrubJustEnded = true;
    setTimeout(() => { this.scrubJustEnded = false; }, 0);
    // Close the scrub programmatic session. If settleAfterScrub animates,
    // it will open its own 'settle' session (increments epoch). The brief
    // 'none' window between these two synchronous calls cannot be observed
    // by any async listener.
    this.activeScrubProg?.end();
    this.activeScrubProg = null;
    this.notifyDiscreteChange();
    // Settle to nearest stable point after scrub release
    this.settleController?.settleAfterScrub();
  }

  isScrubbing(): boolean {
    return this.state.scrubbing;
  }

  /** True between endScrubbing() and the next event-loop tick. */
  wasScrubbing(): boolean {
    return this.scrubJustEnded;
  }

  requestZoomEnter(): void {
    if (this.state.zoomMode !== 'idle') return;
    if (window.innerWidth < DESKTOP_TIMELINE_MIN_WIDTH) return;
    if (this.scrollController.isActive()) this.scrollController.cancel();
    if (this.state.scrubbing) this.endScrubbing();
    this.zoomController.enter();
    this.kick();
  }

  requestZoomExit(): void {
    if (this.state.zoomMode !== 'zoomed') return;
    this.zoomController.exit();
    this.kick();
  }

  requestZoomExitToChapter(chapterId: string): void {
    if (this.state.zoomMode !== 'zoomed') return;
    this.zoomController.exitToChapter(chapterId);
    this.kick();
  }

  requestZoomExitToPage(pageId: string): void {
    if (this.state.zoomMode !== 'zoomed') return;
    this.zoomController.exitToPage(pageId);
    this.kick();
  }

  // ============================================================
  // Geometry & measurement
  // ============================================================

  async invalidateMeasure(reason: InvalidationReason): Promise<void> {
    if (!this.contentEl) return;
    if (reason !== 'init' && this.programmaticScrollSource !== 'none') {
      this.pendingMeasureReason = reason;
      return;
    }
    if (this.state.zoomMode !== 'idle') {
      this.pendingMeasureReason = reason;
      return;
    }
    // Debounce all reasons except 'init'
    if (reason !== 'init') {
      if (this.measureDebounceTimer !== null) {
        clearTimeout(this.measureDebounceTimer);
      }
      this.measureDebounceTimer = window.setTimeout(() => {
        this.measureDebounceTimer = null;
        void this.performMeasure();
      }, 150);
      return;
    }
    await this.performMeasure();
  }

  private async performMeasure(): Promise<void> {
    if (!this.contentEl) return;
    if (this.programmaticScrollSource !== 'none') {
      this.pendingMeasureReason = 'content';
      return;
    }
    if (this.state.zoomMode !== 'idle') {
      this.pendingMeasureReason = 'content';
      return;
    }
    const chapters = await measureGeometry(this.contentEl);
    this.chapters = chapters;
    // Mark boundary flow sections BEFORE measuring (triggers CSS min-height)
    markBoundaryScenes(this.contentEl);
    // Measure raw scenes. Two consumers branch off here:
    //   - `pagingScenes`: raw, one-per-DOM-scene; used by paging & scrub settle.
    //   - `scenes`: merged same-surface runs; kept for existing header analysis
    //     consumers that still expect the coarser granularity.
    const rawScenes = measureScenes(this.contentEl, this.state.viewportH);
    this.pagingScenes = rawScenes;
    this.scenes = mergeConsecutiveSameSurface(rawScenes, this.state.viewportH);
    this.surfaceGroups = computeSurfaceGroups(rawScenes, this.state.viewportH);
    this.surfaceRegions = this.measureSurfaceRegions();
    this.cacheHeaderDOMRefs();
    if (import.meta.env.DEV && this.state.scrollActive) {
      // eslint-disable-next-line no-console
      console.warn('[header] performMeasure during scroll');
    }
    this.state.docHeight = this.contentEl.offsetHeight;
    this.state.viewportH = getViewportH();
    this.state.viewportW = getViewportW();

    // Re-derive active chapter and re-target segment springs to current active
    this.updateDerived(window.scrollY);
    // Explicit post-measure surface update (second legitimate call site)
    this.updateSurfaceLayer();
    const active = this.chapters.find((c) => c.id === this.state.activeChapterId);
    if (active) {
      this.activeSegmentStartSpring.jumpTo(active.startN);
      this.activeSegmentEndSpring.jumpTo(active.endN);
    }

    // Timeline geometry needs to know about chapters now
    this.timelineEngine.onGeometryUpdated(this.chapters);
    this.debugLayer.onGeometryUpdated(this.chapters);

    this.pendingMeasureReason = null;
    this.kick();
  }

  onModeIdle(): void {
    if (this.pendingMeasureReason) {
      void this.performMeasure();
    }
  }

  // ============================================================
  // rAF loop
  // ============================================================

  kick(): void {
    // Always reconcile scroll position when kicked — handles cases where
    // window.scrollTo did not fire a scroll event (some headless environments).
    const sy = window.scrollY;
    if (sy !== this.state.rawScrollY) {
      const delta = sy - this.state.rawScrollY;
      this.state.rawScrollY = sy;
      this.updateDerived(sy);
      this.playheadSpring.setTarget(this.state.playheadRaw);
      this.updateScrollDirection(delta);
      rootCSS.setScrollY(sy);
    }
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    // Background tabs throttle rAF; fall back to setTimeout so the engine
    // remains responsive when the page is briefly hidden (e.g. headless preview).
    if (typeof document !== 'undefined' && document.hidden) {
      this.rafId = window.setTimeout(() => this.tick(performance.now()), 16) as unknown as number;
    } else {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  private onNativeScroll = (): void => {
    // Read scroll synchronously inside the listener so the engine remains
    // responsive even in background tabs (where rAF/setTimeout are throttled).
    // The rAF loop still drives spring physics and other interpolation.
    const sy = window.scrollY;
    if (sy !== this.state.rawScrollY) {
      const delta = sy - this.state.rawScrollY;
      this.state.rawScrollY = sy;
      this.updateDerived(sy);
      this.playheadSpring.setTarget(this.state.playheadRaw);
      this.updateScrollDirection(delta);
      // Imperative writes for the values that should track scroll exactly
      rootCSS.setScrollY(sy);
    }
    // Notify settle controller (idle-fallback timer + direction freeze)
    this.settleController?.onScroll();
    this.kick();
  };

  private tick = (now: number): void => {
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    let keep = false;

    // 1. Read scroll
    const sy = window.scrollY;
    if (sy !== this.state.rawScrollY) {
      const delta = sy - this.state.rawScrollY;
      this.state.rawScrollY = sy;
      this.updateDerived(sy);
      this.playheadSpring.setTarget(this.state.playheadRaw);
      this.updateScrollDirection(delta);
      keep = true;
    }

    // 2. Step springs
    if (this.playheadSpring.step(dt)) keep = true;
    if (this.activeSegmentStartSpring.step(dt)) keep = true;
    if (this.activeSegmentEndSpring.step(dt)) keep = true;
    if (this.zoomScaleSpring.step(dt)) keep = true;
    if (this.timelineWidthSpring.step(dt)) keep = true;
    if (this.labelOpacitySpring.step(dt)) keep = true;
    if (this.labelScaleSpring.step(dt)) keep = true;

    // 3. Zoom controller phase checks (spring-rest conditions)
    this.zoomController.advancePhases();

    // 4. Write CSS vars
    // (--playhead, --zoom-scale, --label-scale, --viewport-h were written
    // here before but have no CSS consumer; dropped.)
    rootCSS.setScrollY(this.state.rawScrollY);
    rootCSS.setTimelineWidth(this.timelineWidthSpring.get());
    rootCSS.setLabelOpacity(this.labelOpacitySpring.get());
    this.state.zoomScale = this.zoomScaleSpring.get();

    // 5. Surface layer — exactly once per animation frame.
    this.updateSurfaceLayer();

    // 6. Timeline layers update (imperative SVG writes)
    const frameState: TimelineFrameState = {
      playheadRaw: this.state.playheadRaw,
      playheadSmoothed: this.playheadSpring.get(),
      segmentStart: this.activeSegmentStartSpring.get(),
      segmentEnd: this.activeSegmentEndSpring.get(),
      labelOpacity: this.labelOpacitySpring.get(),
      labelScale: this.labelScaleSpring.get(),
      zoomMode: this.state.zoomMode,
      timelineMode: this.state.timelineMode,
      activeChapterId: this.state.activeChapterId,
      activePageId: this.state.activePageId,
    };
    this.timelineEngine.update(frameState);

    // 7. Apply zoom scale to ZoomStage
    this.zoomController.applyScale(this.zoomScaleSpring.get());

    // 8. Discrete state change notify
    this.notifyDiscreteChange();

    // 9. Debug layer
    if (this.state.debug) {
      this.debugLayer.update();
    }

    // 10. Schedule or sleep
    if (keep) {
      if (typeof document !== 'undefined' && document.hidden) {
        this.rafId = window.setTimeout(
          () => this.tick(performance.now()),
          16
        ) as unknown as number;
      } else {
        this.rafId = requestAnimationFrame(this.tick);
      }
    } else {
      this.rafId = null;
      this.onModeIdle();
    }
  };

  private updateDerived(sy: number): void {
    const { docHeight, viewportH } = this.state;
    if (docHeight === 0) return;
    this.state.playheadRaw = playheadN(sy, docHeight);
    const ref = activeReferenceN(sy, viewportH, docHeight);

    // Past-hero threshold: gate for the chapter indicator + reveal.
    // Use 70% of viewport so the indicator fades in as the hero finishes
    // scrolling away rather than the moment the user touches the wheel.
    const shouldShow = sy > viewportH * 0.7;
    if (shouldShow !== this.state.pastHero) {
      this.state.pastHero = shouldShow;
      rootAttrs.setPastHero(shouldShow);
      this.updateTimelineReveal();
    }

    // Active chapter
    let newActiveChapter = this.chapters[0]?.id ?? '';
    let newActiveChapterObj = this.chapters[0];
    for (const c of this.chapters) {
      if (ref < c.endN) {
        newActiveChapter = c.id;
        newActiveChapterObj = c;
        break;
      }
      newActiveChapter = c.id;
      newActiveChapterObj = c;
    }

    if (newActiveChapter !== this.state.activeChapterId && newActiveChapterObj) {
      this.state.activeChapterId = newActiveChapter;
      rootAttrs.setChapter(newActiveChapter);
      // Retarget segment springs
      this.activeSegmentStartSpring.setTarget(newActiveChapterObj.startN);
      this.activeSegmentEndSpring.setTarget(newActiveChapterObj.endN);
      // Background attr for timeline contrast
      const bg = this.computeChapterBg(newActiveChapter);
      rootAttrs.setChapterBg(bg);
    }

    // Header surface is NOT called here — it runs exactly once per frame
    // in tick(), or once per measure in performMeasure().

    if (newActiveChapterObj) {
      const cLen = newActiveChapterObj.endN - newActiveChapterObj.startN;
      this.state.chapterProgress =
        cLen > 0
          ? clamp01((ref - newActiveChapterObj.startN) / cLen)
          : 0;

      // Active page
      let newActivePage = newActiveChapterObj.pages[0]?.id ?? '';
      let newActivePageObj = newActiveChapterObj.pages[0];
      for (const p of newActiveChapterObj.pages) {
        if (ref < p.endN) {
          newActivePage = p.id;
          newActivePageObj = p;
          break;
        }
        newActivePage = p.id;
        newActivePageObj = p;
      }
      if (newActivePage !== this.state.activePageId) {
        this.state.activePageId = newActivePage;
        rootAttrs.setPage(newActivePage);
      }
      if (newActivePageObj) {
        const pLen = newActivePageObj.endN - newActivePageObj.startN;
        this.state.pageProgress =
          pLen > 0 ? clamp01((ref - newActivePageObj.startN) / pLen) : 0;
      }
    }
  }

  /**
   * Measure all elements with `data-surface` and return sorted SurfaceRegion[].
   * Called on init and resize, NOT per frame.
   */
  private measureSurfaceRegions(): SurfaceRegion[] {
    if (!this.contentEl) return [];
    const els = this.contentEl.querySelectorAll<HTMLElement>('[data-surface]');
    const regions: SurfaceRegion[] = [];
    const scrollY = window.scrollY;
    els.forEach((el) => {
      const rect = el.getBoundingClientRect();
      const surface = el.dataset.surface as HeaderSurface;
      if (surface) {
        regions.push({
          id: el.id || el.dataset.chapterId || el.className,
          startPx: rect.top + scrollY,
          endPx: rect.bottom + scrollY,
          surface,
        });
      }
    });
    // Sort by startPx ascending — later DOM elements win ties via order
    regions.sort((a, b) => a.startPx - b.startPx);
    return regions;
  }

  /** Cache DOM ref for the global surface layer. Called on init + geometry update. */
  private cacheHeaderDOMRefs(): void {
    this.surfaceBgEl = document.getElementById('surface-bg');
  }


  /**
   * Surface layer update — sole surface-color pipeline.
   *
   * Writes --surface-top, --surface-bottom, --surface-boundary-px on
   * `#surface-bg` (change-guarded) every rAF tick. #surface-shield is
   * disabled, so #surface-bg is the only consumer. The mobile header sits
   * above with mix-blend-mode: difference and picks up its UI color
   * from whichever layer is visible at the header zone automatically.
   *
   * Zone for this layer = full viewport height. Boundary is expressed
   * in viewport coordinates (0 .. viewportH). Layer 3's sub-boundary
   * inside the 80 px header zone is derived in CSS via clamp().
   */
  private updateSurfaceLayer(): void {
    if (!this.surfaceBgEl) return;
    const h = this.state.viewportH;
    if (h <= 0) return;
    const zoneTop = this.state.rawScrollY;
    const dpr = window.devicePixelRatio || 1;

    // Count boundaries in the full-viewport zone
    const edgeCandidates: number[] = [];
    for (const region of this.surfaceRegions) {
      if (region.startPx > zoneTop && region.startPx < zoneTop + h) {
        edgeCandidates.push(region.startPx);
      }
      if (region.endPx > zoneTop && region.endPx < zoneTop + h) {
        edgeCandidates.push(region.endPx);
      }
    }
    edgeCandidates.sort((a, b) => a - b);
    let boundariesInZone = 0;
    let rawBoundaryPx = h;
    const edgeProbeEps = 0.5 / dpr;
    let lastEdge = -Infinity;
    for (const edge of edgeCandidates) {
      if (edge - lastEdge < 1) continue;
      if (this.surfaceAtY(edge - edgeProbeEps) !== this.surfaceAtY(edge + edgeProbeEps)) {
        if (boundariesInZone === 0) rawBoundaryPx = edge - zoneTop;
        boundariesInZone++;
        lastEdge = edge;
      }
    }

    let topSurface: HeaderSurface;
    let bottomSurface: HeaderSurface;
    let boundaryPx: number;

    if (boundariesInZone > 1) {
      const midSurface = this.surfaceAtY(zoneTop + h / 2);
      topSurface = midSurface;
      bottomSurface = midSurface;
      boundaryPx = 0;
    } else if (boundariesInZone === 0) {
      const uniformSurface = this.surfaceAtY(zoneTop + h / 2);
      topSurface = uniformSurface;
      bottomSurface = uniformSurface;
      boundaryPx = 0;
    } else {
      boundaryPx = Math.round(rawBoundaryPx * dpr) / dpr;
      const probeEpsilon = Math.min(
        0.5 / dpr,
        rawBoundaryPx / 2,
        (h - rawBoundaryPx) / 2
      );
      topSurface = this.surfaceAtY(zoneTop + rawBoundaryPx - probeEpsilon);
      bottomSurface = this.surfaceAtY(zoneTop + rawBoundaryPx + probeEpsilon);
    }

    // Stash snapshot for DebugLayer readouts
    this.headerDebugSnapshot.boundaryZonePx = boundaryPx;
    this.headerDebugSnapshot.boundariesInZone = boundariesInZone;
    this.headerDebugSnapshot.topSurface = topSurface;
    this.headerDebugSnapshot.bottomSurface = bottomSurface;

    // Publish — change-guarded, scoped to #surface-bg (sole consumer).
    // The debug hairlines (Shift+D) read --surface-boundary-px too, so
    // mirror it there only while debug is on.
    const boundaryValue = boundaryPx + 'px';
    setScopedVar(this.surfaceBgEl, '--surface-top', SURFACE_COLORS[topSurface]);
    setScopedVar(this.surfaceBgEl, '--surface-bottom', SURFACE_COLORS[bottomSurface]);
    setScopedVar(this.surfaceBgEl, '--surface-boundary-px', boundaryValue);
    if (this.state.debug) {
      setScopedVar(
        document.querySelector<HTMLElement>('.debug-header-hairlines'),
        '--surface-boundary-px',
        boundaryValue
      );
    }
  }


  /**
   * Find the surface at a given document Y position.
   * Walks ALL matching regions — later (nested) entries override parents.
   */
  private surfaceAtY(docY: number): HeaderSurface {
    let surface: HeaderSurface = 'paper';
    for (const region of this.surfaceRegions) {
      if (docY >= region.startPx && docY < region.endPx) {
        surface = region.surface;
        // Don't break — later (nested) regions override parent
      }
    }
    return surface;
  }

  private computeChapterBg(_chapterId: string): 'paper' {
    // All text chapters are paper; ink sections are image/quote breaks
    return 'paper';
  }

  private updateScrollDirection(delta: number): void {
    const dir: 'up' | 'down' = delta > 0 ? 'down' : 'up';
    if (dir !== this.state.scrollDirection) {
      this.state.scrollDirection = dir;
    }
    // Reset idle timer
    if (this.scrollIdleTimeoutId !== null) {
      clearTimeout(this.scrollIdleTimeoutId);
    }
    this.scrollIdleTimeoutId = window.setTimeout(() => {
      this.state.scrollDirection = 'idle';
      this.scrollIdleTimeoutId = null;
    }, SCROLL_IDLE_MS);

    // Also mark scroll-active for the timeline reveal trigger
    this.markScrollActive();
  }

  private markScrollActive(): void {
    if (!this.state.scrollActive) {
      this.state.scrollActive = true;
      this.updateTimelineReveal();
    }
    if (this.scrollActiveTimeoutId !== null) {
      clearTimeout(this.scrollActiveTimeoutId);
    }
    this.scrollActiveTimeoutId = window.setTimeout(() => {
      this.state.scrollActive = false;
      this.scrollActiveTimeoutId = null;
      this.updateTimelineReveal();
    }, TIMELINE_REVEAL_HOLD_MS);
  }

  refreshTimelineReveal(): void {
    this.updateTimelineReveal();
  }

  private updateTimelineReveal(): void {
    // Reveal the desktop timeline only on large viewports, when we're past the
    // hero and the user is scrolling, hovering the right edge, or zooming.
    const reveal =
      this.state.viewportW >= DESKTOP_TIMELINE_MIN_WIDTH &&
      this.state.pastHero &&
      (this.state.scrollActive ||
        this.state.hoveringRightEdge ||
        this.state.zoomMode !== 'idle');
    if (reveal !== this.state.timelineReveal) {
      this.state.timelineReveal = reveal;
      rootAttrs.setTimelineReveal(reveal);
      this.notifyDiscreteChange();
    }
  }

  // ============================================================
  // Image load tracking
  // ============================================================

  attachImageLoadListeners(): void {
    if (!this.contentEl) return;
    const imgs = this.contentEl.querySelectorAll('img');
    const onLoad = (): void => {
      if (this.imageLoadDebounceTimer !== null) {
        clearTimeout(this.imageLoadDebounceTimer);
      }
      this.imageLoadDebounceTimer = window.setTimeout(() => {
        this.imageLoadDebounceTimer = null;
        void this.invalidateMeasure('image-load');
      }, 150);
    };
    imgs.forEach((img) => {
      if (!img.complete) {
        img.addEventListener('load', onLoad, { once: true });
        img.addEventListener('error', onLoad, { once: true });
      }
    });
  }

  // Helpers exposed for controllers
  getTimelineWidthCollapsed(): number {
    return TIMELINE_WIDTH_COLLAPSED;
  }
  getTimelineWidthExpanded(): number {
    return Math.max(
      TIMELINE_WIDTH_COLLAPSED,
      window.innerWidth * TIMELINE_WIDTH_EXPANDED_VW
    );
  }
}

// Module-level singleton
export const scrollEngine = new ScrollEngine();

// Diagnostic global — remove for production
if (typeof window !== 'undefined') {
  (window as unknown as { __engine: ScrollEngine }).__engine = scrollEngine;
}
