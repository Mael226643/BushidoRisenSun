// Règle de mesure et commandes : souris sur le plateau, boutons de la barre d'outils.
// Fichier de l'application index.html, chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Événements -----------------------------------------------------------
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

let lockedClickBase = null; // figurine cliquée sans la main (sélectionnée si le pointeur ne bouge pas)
let lockedClickDecor = null; // terrain de bande cliqué sans la main (sa carte s'affiche)
svg.addEventListener('pointerdown', e => {
  // Clic sur le fond : déplacer la vue (gauche, milieu ou droit)
  if (drag || rot || decorDrag || decorRot) return;
  const clickBase = lockedClickBase, clickDecor = lockedClickDecor;
  lockedClickBase = null; lockedClickDecor = null;
  if (!clickBase && !clickDecor) { select(null); selectDecor(null); }
  pan = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty, clickBase, clickDecor };
  svg.classList.add('panning');
  svg.setPointerCapture(e.pointerId);
});

svg.addEventListener('pointermove', e => {
  if (ruler && e.pointerId === ruler.pointerId) { ruler.b = toWorld(screenPoint(e)); renderRuler(); }
  else if (drag && e.pointerId === drag.pointerId) moveDrag(e);
  else if (rot && e.pointerId === rot.pointerId) moveRotate(e);
  else if ((decorDrag && e.pointerId === decorDrag.pointerId)
    || (decorRot && e.pointerId === decorRot.pointerId)) moveDecorPointer(e);
  else if (pan && e.pointerId === pan.pointerId) {
    view.tx = pan.tx + (e.clientX - pan.x);
    view.ty = pan.ty + (e.clientY - pan.y);
    applyView();
  }
});

const endPointer = e => {
  if (ruler && e.pointerId === ruler.pointerId) ruler.pointerId = null; // la mesure reste affichée
  if (drag && e.pointerId === drag.pointerId) endDrag();
  if (rot && e.pointerId === rot.pointerId) { rot = null; renderMeasure(); }
  if ((decorDrag && e.pointerId === decorDrag.pointerId) || (decorRot && e.pointerId === decorRot.pointerId)) endDecorPointer();
  if (pan && e.pointerId === pan.pointerId) {
    // Sans la main : clic sans glisser sur une figurine → sélection (carte affichée)
    const still = Math.hypot(e.clientX - pan.x, e.clientY - pan.y) < 4;
    if (pan.clickBase && still) select(pan.clickBase);
    if (pan.clickDecor && still && decors.includes(pan.clickDecor))
      showCardFocus({ key: pan.clickDecor.owner, kind: 'terrain', idx: pan.clickDecor.bandIdx }, { toggle: false });
    pan = null; svg.classList.remove('panning');
  }
};
svg.addEventListener('pointerup', endPointer);
svg.addEventListener('pointercancel', endPointer);
svg.addEventListener('contextmenu', e => e.preventDefault());

svg.addEventListener('wheel', e => {
  e.preventDefault();
  const p = screenPoint(e);
  zoomAt(Math.exp(-e.deltaY * 0.0015), p.x, p.y);
}, { passive: false });

document.getElementById('zoomIn').addEventListener('click', () => zoomCenter(1.25));
document.getElementById('zoomOut').addEventListener('click', () => zoomCenter(1 / 1.25));
document.getElementById('zoomFit').addEventListener('click', fitView);
document.getElementById('confirmOk').addEventListener('click', validateMove);
document.getElementById('confirmCancel').addEventListener('click', cancelMove);
stepButton.addEventListener('click', addStep);
faceButton.addEventListener('click', faceToFace);
moveTypeSelect.addEventListener('change', () => {
  document.getElementById('placeGroup').hidden = !isPlacement();
  document.getElementById('moveDistGroup').hidden = !isMoveAction();
  document.getElementById('crossGroup').hidden = isPlacement();
  // Course / Charge : ligne droite depuis l'origine, les étapes intermédiaires sont abandonnées
  if (pending && isStraight() && pending.waypoints.length) pending.waypoints.length = 0;
  renderMeasure();
  updateStepButton();
  moveTypeSelect.blur(); // rend le clavier (Entrée / Échap / Suppr) au plateau
});
placeDistSelect.addEventListener('change', () => { renderMeasure(); placeDistSelect.blur(); });
moveDistSelect.addEventListener('change', () => { renderMeasure(); moveDistSelect.blur(); });
crossSelect.addEventListener('change', () => { renderMeasure(); crossSelect.blur(); });
rulerBtn.addEventListener('click', () => setMeasureMode(!measureMode));
cardBtn.addEventListener('click', e => { e.currentTarget.blur(); setCardShown(!cardShown); });
document.getElementById('statesBtn').addEventListener('click', e => { e.currentTarget.blur(); setPaletteShown(!paletteShown); });
fillStatePalette();
document.getElementById('cardPanelClose').addEventListener('click', e => { e.currentTarget.blur(); setCardShown(false); });
decorCatalog.addEventListener('change', () => { refreshCatalogCounts(); decorCatalog.blur(); });
document.getElementById('decorPlace').addEventListener('click', e => {
  placeFromCatalog();
  e.currentTarget.blur();
});
decorLock.addEventListener('change', () => { applyDecorLock(); decorLock.blur(); });
scenarioSelect.addEventListener('change', () => {
  if (scen && !confirm('Changer de scénario ? Les objectifs, zones et compteurs actuels seront remis à zéro.')) {
    scenarioSelect.value = scen.id;
  } else {
    applyScenario(scenarioSelect.value);
  }
  scenarioSelect.blur();
});
objSizeSelect.addEventListener('change', () => { resizeObjectives(); objSizeSelect.blur(); });
deploySelect.addEventListener('change', () => {
  renderDeployment();
  deploySelect.blur();
  redeployBases(); // propose de replacer les socles dans les nouvelles zones
});
document.getElementById('swapEdgesBtn').addEventListener('click', e => { e.currentTarget.blur(); swapEdges(); });
document.getElementById('autoDeployBtn').addEventListener('click', e => { e.currentTarget.blur(); if (!netLocked()) autoDeploy(); });
document.getElementById('toReserveBtn').addEventListener('click', e => { e.currentTarget.blur(); if (!netLocked()) allToReserve(); });
document.getElementById('setupNext').addEventListener('click', e => { e.currentTarget.blur(); nextPhase(); });
document.getElementById('setupPrev').addEventListener('click', e => { e.currentTarget.blur(); prevPhase(); });
document.getElementById('turnNext').addEventListener('click', e => { nextTurn(); e.currentTarget.blur(); });
document.getElementById('turnPrev').addEventListener('click', e => { prevTurn(); e.currentTarget.blur(); });
document.getElementById('rollD6').addEventListener('click', e => { rollEnd(); e.currentTarget.blur(); });
