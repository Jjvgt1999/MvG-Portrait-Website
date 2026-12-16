import type { ChapterGeometry, PageGeometry, SceneGeometry, SceneType, SurfaceGroup } from './types';
import type { HeaderSurface } from './header-theme';
import { toChapterN } from './normalize';

/**
 * Wait two animation frames to ensure layout is fully flushed
 * (rAF fires after style recalc but before layout; double rAF guarantees it).
 *
 * Falls back to a microtask if document is hidden (background tabs throttle rAF).
 */
export async function waitForLayout(): Promise<void> {
  if (typeof document !== 'undefined' && document.hidden) {
    // Background tab: don't wait for rAF — use a microtask + 0ms timer
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    return;
  }
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

/**
 * Measure chapter + page geometry against a canonical content wrapper.
 * Must only be called when zoomMode === 'idle' (the wrapper's bounding rects
 * are only correct when the wrapper is in normal flow).
 */
export async function measureGeometry(
  contentEl: HTMLElement
): Promise<ChapterGeometry[]> {
  await waitForLayout();

  const docHeight = contentEl.offsetHeight;
  const scrollTop = window.scrollY;

  // Chapter markers: have data-chapter-id but NOT data-page-id
  const chapterEls = Array.from(
    contentEl.querySelectorAll<HTMLElement>(
      '[data-chapter-id]:not([data-page-id])'
    )
  );

  const chapters: ChapterGeometry[] = [];

  for (let i = 0; i < chapterEls.length; i++) {
    const el = chapterEls[i];
    const rect = el.getBoundingClientRect();
    const startY = rect.top + scrollTop;
    const nextEl = chapterEls[i + 1];
    const endY = nextEl
      ? nextEl.getBoundingClientRect().top + scrollTop
      : docHeight;

    const chapterId = el.dataset.chapterId ?? `chapter-${i}`;
    const label = el.dataset.label ?? '';
    const title = el.dataset.title ?? '';

    // Collect page markers belonging to this chapter
    const pages: PageGeometry[] = [];
    const allPageEls = contentEl.querySelectorAll<HTMLElement>(
      `[data-page-id][data-chapter-id="${chapterId}"]`
    );
    const pageList = Array.from(allPageEls);
    for (let p = 0; p < pageList.length; p++) {
      const pe = pageList[p];
      const pr = pe.getBoundingClientRect();
      const pStart = pr.top + scrollTop;
      const pEnd =
        p + 1 < pageList.length
          ? pageList[p + 1].getBoundingClientRect().top + scrollTop
          : endY;
      pages.push({
        id: pe.dataset.pageId ?? `page-${chapterId}-${p}`,
        chapterId,
        index: p,
        title: pe.dataset.title ?? '',
        startY: pStart,
        endY: pEnd,
        startN: toChapterN(pStart, docHeight),
        endN: toChapterN(pEnd, docHeight),
        lengthN: toChapterN(pEnd - pStart, docHeight),
      });
    }

    const startN = toChapterN(startY, docHeight);
    const endN = toChapterN(endY, docHeight);

    chapters.push({
      id: chapterId,
      label,
      title,
      startY,
      endY,
      startN,
      endN,
      lengthN: endN - startN,
      pages,
      labelYN: (startN + endN) / 2,
    });
  }

  return chapters;
}

/**
 * Measure all scene elements ([data-scene-type]) and compute stable intervals.
 * Called alongside measureGeometry inside performMeasure().
 */
export function measureScenes(
  contentEl: HTMLElement,
  viewportH: number
): SceneGeometry[] {
  const els = Array.from(
    contentEl.querySelectorAll<HTMLElement>('[data-scene-type]')
  );
  const scrollY = window.scrollY;
  const scenes: SceneGeometry[] = [];

  for (let i = 0; i < els.length; i++) {
    const el = els[i];
    const rect = el.getBoundingClientRect();
    const top = rect.top + scrollY;
    const bottom = rect.bottom + scrollY;
    const type = (el.dataset.sceneType ?? 'flow') as SceneType;
    const surface = (el.dataset.surface ?? 'paper') as HeaderSurface;

    // Walk up to find chapter and page context
    const chapterMarker = el.closest('[data-chapter-id]');
    const pageMarker = el.querySelector('[data-page-id]') ??
      el.closest('[data-page-id]');
    const chapterId = chapterMarker?.getAttribute('data-chapter-id') ?? '';
    const pageId = pageMarker?.getAttribute('data-page-id') ?? '';

    const stableStart = top;
    const stableEnd = Math.max(top, bottom - viewportH);

    scenes.push({
      id: `scene-${i}-${type}-${chapterId || 'root'}`,
      type,
      chapterId,
      pageId,
      surface,
      top,
      bottom,
      stableStart,
      stableEnd,
      index: i,
    });
  }

  return scenes;
}

/**
 * Mark the last scene element before each surface transition with
 * `data-scene-boundary`. CSS uses this to apply min-height: 100lvh to
 * boundary flow sections so a surface group always fills the viewport.
 *
 * Must be called BEFORE measureScenes() so measurements reflect the
 * padded heights.
 */
export function markBoundaryScenes(contentEl: HTMLElement): void {
  const els = Array.from(
    contentEl.querySelectorAll<HTMLElement>('[data-scene-type]')
  );

  // Clear old marks
  for (const el of els) {
    el.removeAttribute('data-scene-boundary');
  }

  for (let i = 0; i < els.length; i++) {
    const surface = els[i].dataset.surface ?? 'paper';
    const nextSurface = els[i + 1]?.dataset.surface;

    // Last section before a surface change (or last section overall)
    if (nextSurface !== undefined && nextSurface !== surface) {
      els[i].setAttribute('data-scene-boundary', 'last');
    }
    // First section after a surface change
    const prevSurface = els[i - 1]?.dataset.surface;
    if (prevSurface !== undefined && prevSurface !== surface) {
      els[i].setAttribute('data-scene-boundary',
        els[i].hasAttribute('data-scene-boundary') ? 'both' : 'first');
    }
  }
}

/**
 * Compute surface groups from measured scenes. A group is a run of
 * consecutive scenes sharing the same surface (paper/ink/dust).
 * Settle only fires at group boundaries.
 */
export function computeSurfaceGroups(
  scenes: SceneGeometry[],
  viewportH: number
): SurfaceGroup[] {
  if (scenes.length === 0) return [];
  const groups: SurfaceGroup[] = [];
  let groupStart = 0;

  for (let i = 1; i <= scenes.length; i++) {
    if (i === scenes.length || scenes[i].surface !== scenes[groupStart].surface) {
      const first = scenes[groupStart];
      const last = scenes[i - 1];
      const top = first.top;
      const bottom = last.bottom;
      groups.push({
        surface: first.surface,
        top,
        bottom,
        stableStart: top,
        stableEnd: Math.max(top, bottom - viewportH),
        firstSceneIndex: groupStart,
        lastSceneIndex: i - 1,
      });
      groupStart = i;
    }
  }

  return groups;
}

/**
 * Merge consecutive scenes that share the same surface into one logical
 * scene. This makes consecutive flow sections (e.g. Introduction + Early
 * Years, both paper) scroll as one continuous unit with a single stable
 * interval. Media and quote scenes between different surfaces are never
 * adjacent in practice, so they stay separate.
 *
 * Call AFTER measureScenes() to post-process the raw scene list.
 */
export function mergeConsecutiveSameSurface(
  scenes: SceneGeometry[],
  viewportH: number
): SceneGeometry[] {
  if (scenes.length === 0) return [];
  const result: SceneGeometry[] = [{ ...scenes[0] }];

  for (let i = 1; i < scenes.length; i++) {
    const prev = result[result.length - 1];
    const curr = scenes[i];
    if (curr.surface === prev.surface) {
      // Merge: extend the previous scene to cover this one
      prev.bottom = curr.bottom;
      prev.stableEnd = Math.max(prev.top, prev.bottom - viewportH);
      // Keep first scene's id/type/chapter/page metadata
    } else {
      result.push({ ...curr, index: result.length });
    }
  }

  // Fix indices
  for (let i = 0; i < result.length; i++) {
    result[i].index = i;
  }

  return result;
}

export function computeDocHeight(contentEl: HTMLElement): number {
  return contentEl.offsetHeight;
}

/**
 * Re-derive `stableEnd` for every scene against a new viewport height.
 * Pure helper; returns a new array and does not mutate inputs.
 *
 * Used when iOS Safari's soft chrome (URL bar) shows/hides: the scene
 * top/bottom positions don't change (they're measured against document
 * coordinates), but the stable intervals depend on viewport height.
 * Calling this is O(n) and avoids a full DOM remeasure.
 */
export function recomputeStableIntervals(
  scenes: SceneGeometry[],
  viewportH: number
): SceneGeometry[] {
  return scenes.map((s) => ({
    ...s,
    stableEnd: Math.max(s.top, s.bottom - viewportH),
  }));
}

/**
 * Re-derive stable intervals for surface groups after a viewport-height
 * change (same rationale as `recomputeStableIntervals`).
 */
export function recomputeSurfaceGroupIntervals(
  groups: SurfaceGroup[],
  viewportH: number
): SurfaceGroup[] {
  return groups.map((g) => ({
    ...g,
    stableEnd: Math.max(g.top, g.bottom - viewportH),
  }));
}
