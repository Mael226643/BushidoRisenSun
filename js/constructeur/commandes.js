// Branchements des champs, filtres et boutons de la page.
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// ---- Événements -------------------------------------------------------------------------
$('bandName').addEventListener('input', e => { state.nom = e.target.value; saveDraft(); });
$('bandColor').addEventListener('input', e => { state.couleur = e.target.value; saveDraft(); });
$('faction').addEventListener('change', e => { state.faction = e.target.value; if (state.theme && !allowed(state.theme)) state.theme = ''; changed(); });
$('limit').addEventListener('change', e => { state.limite = Number(e.target.value); changed(); });
$('theme').addEventListener('change', e => { state.theme = e.target.value; changed(); });
$('reserveLimit').addEventListener('change', e => { state.reserveLimite = Number(e.target.value); changed(); });
$('hiredSwords').addEventListener('change', e => { state.hiredSwords = e.target.checked; changed(); });
$('search').addEventListener('input', renderCatalog);
$('showRonin').addEventListener('change', renderCatalog);
$('showOutTheme').addEventListener('change', renderCatalog);
for (const id of ['sortBy', 'fSize', 'fType', 'fUnique', 'fNonUnique', 'fFits']) $(id).addEventListener('change', renderCatalog);
$('library').addEventListener('change', e => { if (e.target.value) libSwitch(e.target.value); });
$('libSave').addEventListener('click', libSave);
$('libDup').addEventListener('click', libDuplicate);
$('libDel').addEventListener('click', libDelete);
$('btnNew').addEventListener('click', () => {
  // Bande modifiée : proposer de l'enregistrer avant de la vider
  if (state.items.length && isDirty() && confirm('Enregistrer la bande en cours dans « Mes bandes » avant d\'en commencer une nouvelle ?')) libSave();
  const f = state.faction;
  state = blankState();
  state.faction = f;
  changed();
});
$('btnOpen').addEventListener('click', () => { $('openFile').value = ''; $('openFile').click(); });
$('openFile').addEventListener('change', () => { const f = $('openFile').files[0]; if (f) f.text().then(openFile); });
$('btnExport').addEventListener('click', exportBand);
$('btnSend1').addEventListener('click', () => sendToApp('j1'));
$('btnSend2').addEventListener('click', () => sendToApp('j2'));
$('btnList').addEventListener('click', openList);
$('btnShare').addEventListener('click', copyShareLink);
window.addEventListener('hashchange', openFromHash);
$('listClose').addEventListener('click', () => { $('listModal').hidden = true; });
$('listModal').addEventListener('click', e => { if (e.target === $('listModal')) $('listModal').hidden = true; });
$('listPrint').addEventListener('click', () => window.print());
$('listCopy').addEventListener('click', () => {
  const t = $('listText').textContent;
  try { navigator.clipboard.writeText(t).then(() => { $('listCopy').textContent = '✔ Copié'; setTimeout(() => { $('listCopy').textContent = 'Copier le texte'; }, 1500); }); }
  catch { /* copie manuelle (sélectionner le texte) */ }
});

// Annuler / rétablir : boutons ↶ ↷ et Ctrl+Z / Ctrl+Y
$('btnUndo').addEventListener('click', () => travel(-1));
$('btnRedo').addEventListener('click', () => travel(1));
// Nom / couleur : enregistrés dans l'historique à la fin de la saisie
$('bandName').addEventListener('change', () => { record(); updateUndo(); renderLibrary(); });
$('bandColor').addEventListener('change', () => { record(); updateUndo(); });
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); travel(-1); }
  else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); travel(1); }
});
