export function getViewportH(): number {
  return window.visualViewport?.height ?? window.innerHeight;
}

export function getViewportW(): number {
  return window.visualViewport?.width ?? window.innerWidth;
}

/**
 * Pure helper: max scrollable Y given a document height + viewport height.
 * Used for all scroll-target clamping across the engine to keep behavior
 * consistent on mobile Safari (where innerHeight and visualViewport.height
 * can diverge during URL-bar show/hide animations).
 */
export function getMaxScrollY(docHeight: number, viewportH: number): number {
  return Math.max(0, docHeight - viewportH);
}

/**
 * Current max scrollable Y using live document height and the canonical
 * viewport height (visualViewport-aware). Callers that already hold a
 * measured `state.viewportH` / `state.docHeight` pair should use
 * `getMaxScrollY` directly to avoid redundant DOM reads.
 */
export function currentMaxScrollY(): number {
  return getMaxScrollY(document.documentElement.scrollHeight, getViewportH());
}

/**
 * Distinguish soft chrome resize (iOS URL bar show/hide — small height-only delta)
 * from a real layout change (width changes, big jumps).
 */
export function isSoftChromeResize(
  prev: { w: number; h: number },
  next: { w: number; h: number }
): boolean {
  if (prev.w !== next.w) return false;
  const dh = Math.abs(prev.h - next.h);
  return dh > 0 && dh <= 120;
}

export type ViewportResizeKind = 'layout' | 'chrome';

export function watchViewport(
  cb: (next: { w: number; h: number }, kind: ViewportResizeKind) => void
): () => void {
  let prev = { w: getViewportW(), h: getViewportH() };

  const handler = (): void => {
    const next = { w: getViewportW(), h: getViewportH() };
    // iOS Safari often emits both `window.resize` and `visualViewport.resize`
    // for the same URL-bar animation step. The second event can carry the
    // exact same dimensions; treating that as a layout resize mutates <html>
    // during native CSS snap and can force WebKit to re-run snap selection.
    if (next.w === prev.w && next.h === prev.h) return;
    const kind: ViewportResizeKind = isSoftChromeResize(prev, next)
      ? 'chrome'
      : 'layout';
    prev = next;
    cb(next, kind);
  };

  window.addEventListener('resize', handler);
  window.visualViewport?.addEventListener('resize', handler);

  return (): void => {
    window.removeEventListener('resize', handler);
    window.visualViewport?.removeEventListener('resize', handler);
  };
}
