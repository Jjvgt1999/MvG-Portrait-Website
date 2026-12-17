import type { ZoomMode, TimelineMode } from './types';

/**
 * Centralized documentElement mutations. Nothing outside the engine
 * should touch CSS custom properties or root data attrs directly.
 */
const root = () => document.documentElement;

/**
 * Element-scoped CSS custom properties.
 *
 * Writing a custom property on <html> invalidates style for the whole
 * document, because every element inherits it. Doing that on every rAF
 * tick during scroll made style recalculation the dominant per-frame
 * cost (measured 2026-12-16: ~9 s of recalc in a 10-swipe run at 6x CPU
 * throttle, ~30 fps). Each variable is therefore written only on the
 * element whose subtree consumes it, and only when its value changes.
 */
const lastVarValues = new WeakMap<HTMLElement, Map<string, string>>();

export function setScopedVar(
  el: HTMLElement | null,
  name: string,
  value: string
): void {
  if (!el) return;
  let values = lastVarValues.get(el);
  if (!values) {
    values = new Map();
    lastVarValues.set(el, values);
  }
  if (values.get(name) === value) return;
  values.set(name, value);
  el.style.setProperty(name, value);
}

/** Consumers: `.hero-polaroid` (parallax). */
let heroPolaroidEl: HTMLElement | null = null;
/** Consumers: `.timeline-nav` and its descendants (width, label opacity). */
let timelineNavEl: HTMLElement | null = null;

const heroPolaroid = (): HTMLElement | null => {
  if (!heroPolaroidEl || !heroPolaroidEl.isConnected) {
    heroPolaroidEl = document.querySelector<HTMLElement>('.hero-polaroid');
  }
  return heroPolaroidEl;
};

const timelineNav = (): HTMLElement | null => {
  if (!timelineNavEl || !timelineNavEl.isConnected) {
    timelineNavEl = document.querySelector<HTMLElement>('.timeline-nav');
  }
  return timelineNavEl;
};

export const rootCSS = {
  setScrollY: (y: number): void => {
    setScopedVar(heroPolaroid(), '--scroll-y', y.toString());
  },
  setTimelineWidth: (w: number): void => {
    setScopedVar(timelineNav(), '--timeline-width-px', w.toFixed(1));
  },
  setLabelOpacity: (o: number): void => {
    setScopedVar(timelineNav(), '--label-opacity', o.toFixed(3));
  },
};

export const rootAttrs = {
  setZoomMode: (m: ZoomMode): void => {
    root().dataset.zoomMode = m;
  },
  setTimelineMode: (m: TimelineMode): void => {
    root().dataset.timelineMode = m;
  },
  setOverlayPhase: (p: string | null): void => {
    if (p) root().dataset.overlayPhase = p;
    else delete root().dataset.overlayPhase;
  },
  setChapter: (id: string): void => {
    root().dataset.chapter = id;
  },
  setPage: (id: string): void => {
    root().dataset.page = id;
  },
  setChapterBg: (bg: 'paper' | 'ink' | 'dust'): void => {
    root().dataset.chapterBg = bg;
  },
  setScrollDirection: (d: 'up' | 'down' | 'idle'): void => {
    root().dataset.scrollDirection = d;
  },
  setReducedMotion: (r: boolean): void => {
    root().dataset.reducedMotion = r ? 'true' : 'false';
  },
  setDebug: (d: boolean): void => {
    root().dataset.debug = d ? 'true' : 'false';
  },
  setPastHero: (v: boolean): void => {
    root().dataset.pastHero = v ? 'true' : 'false';
  },
  setTimelineReveal: (v: boolean): void => {
    root().dataset.timelineReveal = v ? 'true' : 'false';
  },
  setHeaderTheme: (theme: 'dark-surface' | 'light-surface'): void => {
    root().dataset.headerTheme = theme;
  },
  setScrubbing: (v: boolean): void => {
    if (v) root().dataset.scrubbing = 'true';
    else delete root().dataset.scrubbing;
  },
  setViewportResizing: (v: boolean): void => {
    if (v) root().dataset.viewportResizing = 'true';
    else delete root().dataset.viewportResizing;
  },
  setNavigationTransition: (kind: string | null): void => {
    if (kind) root().dataset.navigationTransition = kind;
    else delete root().dataset.navigationTransition;
  },
};
