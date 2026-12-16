/**
 * Surface color tokens.
 *
 * The engine samples surfaceRegions at the current scroll position and
 * writes SURFACE_COLORS[surface] onto `#surface-bg` every rAF tick via
 * `--surface-top` / `--surface-bottom`. The mobile header sits above
 * with `mix-blend-mode: difference` and picks up its UI color from
 * the layer automatically.
 */

export type HeaderSurface = 'paper' | 'ink' | 'dust';
export type HeaderTheme = 'dark-surface' | 'light-surface';

export const SURFACE_COLORS: Record<HeaderSurface, string> = {
  paper: '#e2e2e2',
  ink: '#1a1a1a',
  dust: '#7a7a7a',
};
