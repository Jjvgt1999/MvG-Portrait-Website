# Scroll-Architektur — Referenz-Analyse

*Externe Analyse einer Referenz-Website, die das angestrebte "edle Scroll-Gefühl" auf iOS Safari erreicht. Quelle: Analyse des ausgelieferten, minifizierten Production-Bundles. Detail-Interpretation der Spring-Werte/Timing ist Rekonstruktion, Kernmechanik ist klar.*

*Übernommen in Session vom 2026-04-17 als Grundlage für Neuaufbau-Audit.*

---

## Fazit

Ja, man kann den Look und das Verhalten ziemlich nah nachbauen. Der wichtigste Punkt aus meiner Analyse der Live-Seite ist: Das ist kein kompletter Scroll-Hijacker. Das eigentliche Einrasten kommt primär aus nativem CSS Scroll Snap, und das "edle", weiche Gefühl kommt aus einer zusätzlichen JS-Schicht, die den Content per transform verzögert nachzieht. Das ist genau der richtige Ansatz für Desktop und Mobile Safari.

Ich habe mir den ausgelieferten Quelltext der Seite angesehen. Dabei sehe ich keine Hinweise auf GSAP, Lenis, Locomotive oder Swiper; das wirkt als custom gebautes System. Ein Teil der Detaildeutung ist wegen des minifizierten Production-Bundles Interpretation, aber die Kernmechanik ist klar.

## Was die Referenzseite technisch macht

* `html` ist der Scroll-Container mit `scroll-snap-type: y mandatory`.
* Jede "Seite" ist ein eigener Block mit ungefähr `min-height: calc(100vh + overscroll * 2)`.
* Innerhalb jeder Seite liegen zwei Snap-Sentinels: `snap-start` und `snap-end`.
* Beide haben `scroll-snap-stop: always`, damit schnelles Scrollen nicht mehrere Seiten überspringt.
* Der eigentliche Content liegt in `main`, und `main` wird per JS mit `transform: translateY(...) scale(...)` weich gegen die echte Scrollposition animiert.
* Die Scrollbars werden versteckt.
* Die rechte Scrubber-/Swipe-Leiste ist eine separate Interaktionsfläche mit pointer, touch und wheel Events.
* Auf Mobile Safari wird mit `visualViewport`, `100svh`, `100lvh` und einem Delta wie `100lvh - 100svh` gearbeitet, damit Address-Bar-Änderungen die Snap-Punkte nicht zerstören.
* Snap wird in bestimmten Zuständen deaktiviert: `resizing`, `zoomed`, `minimode-active`, `disable-snapping`.

Der spannendste Punkt: Das "Swipen" passiert dort nicht als kompletter eigener Scroll-Physik-Stack für die ganze Seite, sondern vor allem als Drag-/Scrub-Interaktion an einer Edge-Leiste. Das normale Seiten-Scrollen bleibt nativ.

## Warum es so gut wirkt

* Native Scroll-Physik bleibt erhalten.
* Das Snap-System gibt Struktur, ohne dass sich die Seite "kaputt gesteuert" anfühlt.
* Der verzögerte transform-Layer macht das Ganze hochwertig, ohne die Browser-Scroll-Engine zu ersetzen.
* Die Seite kompensiert Safari-Probleme aktiv, statt sie zu ignorieren.

## So würde ich das custom bauen

1. Baue dein Layout als vertikale Folge von `section.page`.
2. Jede Seite bekommt ein `snap-start` und optional ein `snap-end`.
3. Lass den Browser normal scrollen.
4. Lege den sichtbaren Content in einen Wrapper, den du per Spring leicht hinter `scrollY` herziehst.
5. Baue einen separaten Scrubber nur dann, wenn du dieses Quick-Navigation-Gefühl wirklich willst.
6. Deaktiviere Snap während Resize, Zoom und bei aktiver Spezialinteraktion.
7. Behandle Mobile Safari als eigenen Fall.

## Minimaler CSS-Kern

```css
html {
  scroll-snap-type: y mandatory;
  scrollbar-width: none;
}

html.disable-snapping,
html.zoomed,
html.resizing {
  scroll-snap-type: none;
}

html::-webkit-scrollbar {
  display: none;
}

:root {
  --page-overscroll: 96px;
  --delvh: calc(100lvh - 100svh);
}

.page {
  position: relative;
  min-height: calc(100vh + var(--page-overscroll) * 2);
}

.page > .snap-start,
.page > .snap-end {
  position: absolute;
  left: 0;
  width: 100%;
  scroll-snap-stop: always;
  pointer-events: none;
}

.page > .snap-start {
  top: var(--page-overscroll);
  height: calc(100% - var(--page-overscroll) * 2 - var(--delvh));
  scroll-snap-align: start;
}

.page > .snap-end {
  bottom: calc(var(--page-overscroll) + var(--delvh));
  height: 100px;
  scroll-snap-align: end;
}

.main-visual {
  will-change: transform, transform-origin;
}
```

## Minimaler JS-Kern für das weiche Nachziehen

```js
const state = { targetY: 0, y: 0, v: 0 };
const main = document.querySelector(".main-visual");

addEventListener("scroll", () => {
  state.targetY = scrollY;
}, { passive: true });

function step(dt) {
  const k = 80;
  const c = 14;
  const force = (state.targetY - state.y) * k - state.v * c;
  state.v += force * dt;
  state.y += state.v * dt;
}

let last = performance.now();
function raf(now) {
  const dt = Math.min((now - last) / 1000, 1 / 30);
  last = now;

  step(dt);

  const offset = scrollY - state.y;
  main.style.transformOrigin = `50% ${scrollY + innerHeight / 2}px`;
  main.style.transform = `translate3d(0, ${offset}px, 0)`;

  requestAnimationFrame(raf);
}
requestAnimationFrame(raf);
```

## Mobile-Safari-Checkliste

* Nutze nicht nur `100vh`, sondern `svh`/`lvh`/`dvh`.
* Höre auf `window.visualViewport.resize`.
* Deaktiviere Snap, solange gezoomt oder während Toolbar-/Viewport-Umbauten.
* Animier nur `transform` und `opacity`, nicht `top`/`height`.
* Intercepte `touchmove` nicht global auf der ganzen Seite.
* Wenn du `overflow: hidden` und transformierte Overlays umschaltest, plane auf iOS kleine Timing-Workarounds ein. Die Referenzseite macht dafür sogar Safari-spezifische `requestAnimationFrame`-Ketten.

## Was ich nicht 1:1 kopieren würde

* `user-scalable=no` würde ich für normale Websites nicht übernehmen.
* Globales `user-select: none` nur mit sehr gutem Grund.
* Kein vollständiger Custom-Scroller für die Hauptseite. Das verschlechtert Safari meist eher.

## Meine Empfehlung

Wenn du genau dieses Gefühl willst, bau es als:

* native vertical scroll
* CSS scroll snap
* sentinel-based snap points
* custom spring transform layer
* optionaler edge scrubber

Das ist stabiler als ein Lenis/Locomotive-Klon und näher an dem, was die Referenz tatsächlich macht.
