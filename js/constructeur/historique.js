// Annuler / rétablir (historique d'états) ; mise à jour de toute la page après un changement.
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// ---- Annuler / rétablir : historique d'états (100 au plus) ---------------------------------
let undoStack = [], hpos = -1;
const snapshot = () => JSON.stringify({ state, nextUid });
function record() {
  const snap = snapshot();
  if (undoStack[hpos] === snap) return;
  undoStack = undoStack.slice(0, hpos + 1);
  undoStack.push(snap);
  if (undoStack.length > 100) undoStack.shift();
  hpos = undoStack.length - 1;
}
function travel(step) {
  const i = hpos + step;
  if (i < 0 || i >= undoStack.length) return;
  hpos = i;
  const o = JSON.parse(undoStack[hpos]);
  state = o.state; nextUid = o.nextUid;
  saveDraft();
  renderAll();
}
function updateUndo() {
  $('btnUndo').disabled = hpos <= 0;
  $('btnRedo').disabled = hpos >= undoStack.length - 1;
}

function changed() {
  record();
  saveDraft();
  renderAll();
}
function renderAll() {
  updateUndo();
  renderLibrary();
  renderSettings();
  renderCatalog();
  renderBand();
  renderWarnings();
}
