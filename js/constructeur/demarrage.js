// Démarrage du constructeur (chargé en dernier) : brouillon, historique, affichage, lien reçu.
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// Sans cartes (cartes.js absent ou vide) : message à la place de la page
if (!DATA.factions.length) {
  document.querySelector('main').textContent = 'cartes.js est introuvable ou vide.';
} else {
  loadDraft();
  record();
  renderAll();
  openFromHash();
}
