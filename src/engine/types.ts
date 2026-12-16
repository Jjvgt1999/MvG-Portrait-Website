import type { HeaderSurface } from './header-theme';

export type ZoomMode = 'idle' | 'entering' | 'zoomed' | 'exiting';
export type TimelineMode = 'collapsed' | 'expanding' | 'expanded' | 'contracting';
export type SettleState = 'idle' | 'settling';
export type SceneType = 'flow' | 'media' | 'quote';

/** A measured region of the document with a known surface color.
 *  Independent from chapter geometry — includes image-break sub-sections. */
export type SurfaceRegion = {
  id: string;
  startPx: number;
  endPx: number;
  surface: HeaderSurface;
};

export type PageGeometry = {
  id: string;
  chapterId: string;
  index: number;
  title: string;
  startY: number;
  endY: number;
  startN: number;
  endN: number;
  lengthN: number;
};

export type ChapterGeometry = {
  id: string;
  label: string;
  title: string;
  startY: number;
  endY: number;
  startN: number;
  endN: number;
  lengthN: number;
  pages: PageGeometry[];
  labelYN: number;
};

export type EngineState = {
  rawScrollY: number;
  viewportW: number;
  viewportH: number;
  docHeight: number;
  playheadRaw: number;
  activeChapterId: string;
  activePageId: string;
  chapterProgress: number;
  pageProgress: number;
  zoomMode: ZoomMode;
  timelineMode: TimelineMode;
  zoomScale: number;
  scrollDirection: 'up' | 'down' | 'idle';
  scrollDirectionLastY: number;
  scrollDirectionIdleTimer: number;
  prefersReducedMotion: boolean;
  scrubbing: boolean;
  /** True when scrolled past the hero — gates the chapter indicator + reveal. */
  pastHero: boolean;
  /** Settle controller state — single source of truth. */
  settleState: SettleState;
  /** Last scroll direction at handoff time, used by settle targeting. */
  lastScrollDirection: 'up' | 'down' | 'idle';
  /** True for ~1500ms after any user scroll event. */
  scrollActive: boolean;
  /** True while the pointer is in the right ~10% of the viewport. */
  hoveringRightEdge: boolean;
  /** Derived: pastHero && (scrollActive || hoveringRightEdge || zoomMode !== 'idle') */
  timelineReveal: boolean;
  debug: boolean;
};

export type TimelineFrameState = {
  playheadRaw: number;
  playheadSmoothed: number;
  segmentStart: number;
  segmentEnd: number;
  labelOpacity: number;
  labelScale: number;
  zoomMode: ZoomMode;
  timelineMode: TimelineMode;
  activeChapterId: string;
  activePageId: string;
};

/** Measured scene geometry for the settle system. */
export type SceneGeometry = {
  id: string;
  type: SceneType;
  chapterId: string;
  pageId: string;
  surface: HeaderSurface;
  /** Document-px: top edge of the scene element. */
  top: number;
  /** Document-px: bottom edge of the scene element. */
  bottom: number;
  /** Document-px: first stable scroll position for this scene. */
  stableStart: number;
  /** Document-px: last stable scroll position (bottom - viewportH, clamped). */
  stableEnd: number;
  /** Ordinal position in the flat scene list (0-based). */
  index: number;
};

/** A run of consecutive same-surface scenes, used for settle targeting.
 *  Settle only fires at group boundaries (surface transitions). */
export type SurfaceGroup = {
  surface: HeaderSurface;
  /** Document-px: top of the first scene in this group. */
  top: number;
  /** Document-px: bottom of the last scene in this group. */
  bottom: number;
  stableStart: number;
  stableEnd: number;
  firstSceneIndex: number;
  lastSceneIndex: number;
};

export type InvalidationReason =
  | 'resize'
  | 'font-load'
  | 'image-load'
  | 'content'
  | 'init';
