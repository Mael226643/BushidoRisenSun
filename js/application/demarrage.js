// Démarrage de l'application (chargé en dernier).
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Démarrage ------------------------------------------------------------
fillStatePalette();

drawBoard();
fillCatalog();
fillScenarioSelect();
loadBandLibrary();
renderDeployment();
loadLists();
setPhase('bandes');
fitView();
