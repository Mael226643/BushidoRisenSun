// Démarrage du constructeur (chargé en dernier) : brouillon, historique, affichage, lien reçu.
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// Sans cartes (cartes.js absent ou vide) : message à la place de la page
if (!DATA.factions.length) {
  document.querySelector('main').textContent = 'cartes.js est introuvable ou vide.';
} else {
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

  loadDraft();
  record();
  renderAll();
  openFromHash();
}
