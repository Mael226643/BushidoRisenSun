// Flank : section « Flank » de la réserve de chaque joueur (figurines Elsewhere, hors de la table).
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Flank ----------------------------------------------------------------
// Une figurine en Flank est « Elsewhere » : b.reserve et b.elsewhere vrais, rangée dans la section
// « Flank » en bas de la réserve de son joueur (layoutReserve), hors de la table (ni obstacle, ni ZoC,
// ni LdV), sans activation. N'importe quelle figurine peut y aller (choix de l'utilisateur) :
//  - à l'étape Déploiement, en la glissant de la réserve ou de la table sur la section Flank ;
//  - en partie, en glissant une figurine de la table sur la section Flank de sa réserve.
// Elle arrive en la glissant de la section Flank sur la table : posée là où on la lâche (aucun bord
// imposé : certaines figurines arrivent n'importe où), avec 2 activations. Le tour et le bord ne sont
// pas notés : les joueurs s'en souviennent (ou les écrivent dans une note secrète, secrets.js).
// Aucune règle n'est vérifiée.

const flankTop = { j1: null, j2: null }; // hauteur du titre « Flank » de chaque réserve (null : pas de section)
let flankHover = null; // réserve dont la section Flank est survolée pendant un glisser (surlignée)
const flankSectionShown = () => phase === 'deploiement' || phase === 'jeu';
const FLANK_LINE = 0.55; // la section commence à la ligne pointillée, au-dessus du titre

// Joueur dont la section Flank est sous le point w (monde), ou null
function flankAt(w) {
  if (!flankSectionShown()) return null;
  return ['j1', 'j2'].find(p => {
    if (flankTop[p] === null) return false;
    const [x0, , x1, y1] = reserveRect(p);
    return w.x >= x0 && w.x <= x1 && w.y >= flankTop[p] - FLANK_LINE && w.y <= y1;
  }) || null;
}
// Section Flank de la réserve du joueur de b sous le point w (les invocations n'y vont pas)
const flankDropOk = (b, w) => !b.invoque && flankAt(w) === playerOfList(b.list);

function setFlankHover(p) {
  if (flankHover === p) return;
  flankHover = p;
  renderReserve();
}

// Met la figurine en Flank (section Flank de sa réserve), sans activation
function sendToFlank(b) {
  if (pending && pending.base === b) cancelMove();
  putInReserve(b, true);
  if (hovered === b) hideTooltip();
  scheduleNames();
  layoutReserve();
  renderTracker();
  renderMeasure();
}
