# Abschluss: Surface Drift / Native Scene Shields

## 1. Ausgangsproblem

Auf iOS Safari driftete die paper/ink Boundary im Content- und Header-Bereich. Die Boundary wirkte bei langsamen Scrolls und Settle-Phasen verzögert, stotternd oder schwammig.

## 2. Ursache

Die fixed JS/rAF Surface-Boundary lief nicht framegenau synchron zum nativen Scroll-/Compositor-Pfad. `#surface-bg` und `#surface-shield` wurden per Engine-Tick aktualisiert, waehrend die Sections nativ vom Browser-Compositor scrollten.

## 3. Getestete Schritte

- Track 1 / `07003f8`: Native opake Scene-Backgrounds fuer `bg-section-paper`, `bg-section-ink` und `bg-section-dust`. Ergebnis: Content-Drift geloest.
- Option A / `d233549`: Uniform sampled fixed header shield. Ergebnis: Stottern und Farbbalken verschwanden, aber es entstand ein stoerender Farbsnap. Nicht final.
- Option B / `2ebc6f1`: Native scene-owned sticky header shields. Ergebnis: Header-Boundary laeuft ohne Snap, Stottern oder Farbbalken.

## 4. Finale Loesung

Alle Content-Scenes tragen eigene opake native Backgrounds. Jede `data-surface` Scene besitzt `.scene-header-shield` als erstes Kind. Diese mobile sticky Shield-Flaeche erzeugt die Header-Boundary nativ mit dem Section-Scroll statt ueber eine JS-simulierte fixed Boundary.

`#surface-bg` bleibt als Fallback/Debug-Surface erhalten. `#surface-shield` ist mobil deaktiviert.

## 5. Production-Stand

- Production Alias: `https://3-zeta-mauve.vercel.app`
- Finaler Production-Commit: `c1106cc` — `feat(surface): add native scene and header shields`
- Ergebnis: Content-Boundary und Header-Boundary laufen nativ/sticky. Kein Drift, kein Snap, keine Farbbalken, kein Stottern.

## 6. Wichtige Referenz-Commits

- `c1106cc` — finaler Production-Stand auf `main`.
- `07003f8` — Track 1: native opake Scene-Backgrounds loesen Content-Drift.
- `2ebc6f1` — Option B: getesteter Prototyp fuer native scene-owned sticky header shields.
- `d233549` — Option A: gescheiterter, aber diagnostisch nuetzlicher Prototyp mit uniform sampled fixed header shield.

## 7. Offene Folgearbeiten / Nicht vermischen

Andere Problemfelder ausdruecklich nicht in diese Loesung einmischen. Die Surface-Drift-Loesung betrifft nur native Scene-Backgrounds, native scene-owned Header-Shields und die Deaktivierung des mobilen fixed `#surface-shield`. Weitere Themen sollten separat analysiert, getestet und committed werden.
