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
let rulerAdv = null; // règle de l'adversaire en ligne : { a, b }, ou null

function setMeasureMode(on) {
  measureMode = on;
  rulerBtn.classList.toggle('active', on);
  svg.classList.toggle('measuring', on);
  if (!on) { ruler = null; renderRuler(); }
  rulerBtn.blur();
}

function renderRuler() {
  rulerOverlay.replaceChildren();
  if (rulerAdv && net.active) {
    const k = otherPlayer(net.seat);
    drawRuler(rulerAdv, alignColor(k), `${playerName(k)} : `);
  }
  if (ruler) drawRuler(ruler, '#4fd1ff');
}
function drawRuler(r, color, label = '') {
  const g = el('g', { 'pointer-events': 'none' }, rulerOverlay);
  const a = toScreen(r.a), b = toScreen(r.b);
  const d = Math.hypot(r.b.x - r.a.x, r.b.y - r.a.y);
  const line = { x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  el('line', { ...line, stroke: '#000', 'stroke-width': 4, 'stroke-opacity': 0.5 }, g);
  el('line', { ...line, stroke: color, 'stroke-width': 2 }, g);
  for (const p of [a, b]) el('circle', { cx: p.x, cy: p.y, r: 4, fill: color, stroke: '#000' }, g);
  // Graduations tous les pouces
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len > 1) {
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    for (let i = 1; i < d; i++) {
      const px = a.x + ux * i * view.scale, py = a.y + uy * i * view.scale;
      el('line', { x1: px - uy * 5, y1: py + ux * 5, x2: px + uy * 5, y2: py - ux * 5,
        stroke: color, 'stroke-width': 1.5 }, g);
    }
  }
  const t = el('text', { class: 'measure-text', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 12,
    'text-anchor': 'middle', fill: color }, g);
  t.textContent = `${label}${d.toFixed(2)}"`;
}

// ---- En ligne (Ticket 16) : chacun voit la règle de l'autre, avec ou sans la main ----
// Envoyée (message « regle ») dès qu'elle change, au plus toutes les RULER_TICK ms (en-ligne.js) ; null : effacée
const RULER_TICK = 100;
let rulerSent = 'null'; // dernière règle envoyée (texte)
function netSendRuler() {
  if (!net.connected || !net.conn) return;
  const r = ruler && { a: ptOf(ruler.a), b: ptOf(ruler.b) }, txt = JSON.stringify(r);
  if (txt === rulerSent) return;
  rulerSent = txt;
  netMsg({ type: 'regle', r });
}
function rulerReceive(msg) {
  const ok = q => !!q && Number.isFinite(q.x) && Number.isFinite(q.y);
  rulerAdv = msg.r && ok(msg.r.a) && ok(msg.r.b) ? { a: ptOf(msg.r.a), b: ptOf(msg.r.b) } : null;
  renderRuler();
}
// Connexion ouverte ou fermée : plus de règle adverse, la sienne sera (r)envoyée
function rulerNetReset() {
  rulerAdv = null;
  rulerSent = 'null';
  renderRuler();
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
