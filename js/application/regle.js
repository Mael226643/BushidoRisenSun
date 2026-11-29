// Règle de mesure (bouton Mesurer / touche M) : trace une distance point à point sur le plateau.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Outil de mesure ------------------------------------------------------
// Mode activé par le bouton ou la touche M : le clic gauche (même sur un socle) trace une règle.
const rulerOverlay = document.getElementById('rulerOverlay');
const rulerBtn = document.getElementById('rulerBtn');
let measureMode = false;
let ruler = null; // { a, b, pointerId? } en coordonnées plateau (pouces)

function setMeasureMode(on) {
  measureMode = on;
  rulerBtn.classList.toggle('active', on);
  svg.classList.toggle('measuring', on);
  if (!on) { ruler = null; renderRuler(); }
  rulerBtn.blur();
}

function renderRuler() {
  rulerOverlay.replaceChildren();
  if (!ruler) return;
  const a = toScreen(ruler.a), b = toScreen(ruler.b);
  const d = Math.hypot(ruler.b.x - ruler.a.x, ruler.b.y - ruler.a.y);
  const line = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  el('line', { ...line, stroke: '#000', 'stroke-width': 4, 'stroke-opacity': 0.5 }, rulerOverlay);
  el('line', { ...line, stroke: '#4fd1ff', 'stroke-width': 2 }, rulerOverlay);
  for (const p of [a, b]) el('circle', { cx: p.x, cy: p.y, r: 4, fill: '#4fd1ff', stroke: '#000' }, rulerOverlay);
  // Graduations tous les pouces
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len > 1) {
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    for (let i = 1; i < d; i++) {
      const px = a.x + ux * i * view.scale, py = a.y + uy * i * view.scale;
      el('line', { x1: px - uy * 5, y1: py + ux * 5, x2: px + uy * 5, y2: py - ux * 5,
        stroke: '#4fd1ff', 'stroke-width': 1.5 }, rulerOverlay);
    }
  }
  const t = el('text', { class: 'measure-text', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 12,
    'text-anchor': 'middle', fill: '#4fd1ff' }, rulerOverlay);
  t.textContent = `${d.toFixed(2)}"`;
}

// Phase de capture : passe avant les gestionnaires des socles
svg.addEventListener('pointerdown', e => {
  if (!measureMode || e.button !== 0 || drag || rot) return;
  e.stopPropagation();
  e.preventDefault();
  const w = toWorld(screenPoint(e));
  ruler = { a: w, b: w, pointerId: e.pointerId };
  hideTooltip();
  svg.setPointerCapture(e.pointerId);
  renderRuler();
}, true);
