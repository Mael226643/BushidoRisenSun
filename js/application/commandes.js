// Branchements : souris sur le plateau (sélection, glisser, vue), barre d'outils, bandeau de partie,
// boutons de mise en place, raccourcis clavier. Chargé après les autres fichiers : toutes les
// fonctions existent déjà.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Plateau : clic, glisser, molette ----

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
moveTypeSelect.addEventListener('change', () => {
  refreshMoveOptions();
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
losButton.addEventListener('click', e => { e.currentTarget.blur(); setLosShown(!losShown); });
document.getElementById('statesBtn').addEventListener('click', e => { e.currentTarget.blur(); setPaletteShown(!paletteShown); });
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

// ---- Barre d'outils, bandeau de partie, clavier ----
document.getElementById('jetBtn').addEventListener('click', e => { e.currentTarget.blur(); openJet(); });
document.getElementById('diceBtn').addEventListener('click', e => {
  e.currentTarget.blur();
  renderDice();
  openModal(document.getElementById('diceModal'));
});
document.getElementById('helpBtn').addEventListener('click', e => {
  e.currentTarget.blur();
  openModal(document.getElementById('helpModal'));
});
document.getElementById('meleeBtn').addEventListener('click', e => { e.currentTarget.blur(); startMelee(); });
faceButton.addEventListener('click', e => { e.currentTarget.blur(); faceToFace(); });
// Fenêtre Scénario : bandeau de partie, ou panneau de mise en place (cliquables sans la main)
for (const id of ['scenarioBtn', 'setupScenarioBtn']) {
  document.getElementById(id).addEventListener('click', e => {
    e.currentTarget.blur();
    renderTracker();
    openModal(document.getElementById('scenarioModal'));
  });
}

window.addEventListener('keydown', e => {
  if (drag) return;
  // Fenêtre ouverte : Échap la ferme, les raccourcis du plateau sont ignorés
  const modal = openModalEl();
  if (modal) { if (e.key === 'Escape') closeModal(modal); return; }
  if (e.key === 'Escape' && !cibleList.hidden) { openCibles(false); return; }
  if (e.key === 'Escape' && stateEdit) { closeStateEditor(); return; }
  if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return; // saisie en cours
  // Partie en ligne sans la main : seule la mesure (M / Échap) reste disponible
  if (netLocked() && !(e.key === 'm' || e.key === 'M' || (e.key === 'Escape' && measureMode))) return;
  if (e.key === 'm' || e.key === 'M') setMeasureMode(!measureMode);
  else if (e.key === 'Escape' && measureMode) setMeasureMode(false);
  else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) removeBase(selected);
  else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedDecor && (!decorLock.checked || selectedDecor.bande)) {
    if (pending) flashConfirm(); else { const wasBand = selectedDecor.bande; removeDecor(selectedDecor); if (wasBand) renderTracker(); }
  }
  else if (e.key === 'Enter' && pending) { e.preventDefault(); if (!okButton.disabled) validateMove(); }
  else if (e.key === 'Escape' && pending) cancelMove();
});
window.addEventListener('resize', () => applyView());
