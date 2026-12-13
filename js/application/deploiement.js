// Déploiement : zones de chaque joueur, bords neutres, ligne centrale, échange des bords de table.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Déploiement : zones, ligne centrale, bords neutres ---------------------------
// Baseline : socles au contact de son bord ; Corner Square : carré 6" × 6" dans deux coins
// opposés ; Corner Edge : au contact d'un bord à 8" max d'un coin. Joueur 1 en bas / bas-gauche.
// Pour la règle des décors restreints, la zone Baseline / Corner Edge est la bande le long du bord
// où un socle au contact peut se trouver : profondeur = plus grand socle (60 mm).
const CORNER_SQUARE = 6, CORNER_EDGE = 8, NEUTRAL_EDGE = 12;
const DEPLOY_DEPTH = 60 / MM_PER_INCH;
// Bords de table échangés (choix du bord avant le déploiement) : le Joueur 1 prend le bord haut /
// coin haut-droit et le Joueur 2 le bord bas. sideOf(p) = côté géométrique ('j1' = bas) du joueur p.
let edgesSwapped = false;
const sideOf = p => (edgesSwapped ? otherPlayer(p) : p);
// Alignement d'un objectif / d'une zone écrit pour « ton bord » = bas → joueur concerné
const alignForSide = a => (a === 'j1' || a === 'j2' ? sideOf(a) : a);
const sideLabel = p => {
  const bottom = sideOf(p) === 'j1';
  return deploySelect.value === 'baseline' ? (bottom ? 'bord bas' : 'bord haut')
    : (bottom ? 'coin bas-gauche' : 'coin haut-droit');
};
const deploySelect = document.getElementById('deploySelect');
const deployLayer = document.getElementById('deployLayer');

// Rectangles [x0, y0, x1, y1] de la zone de déploiement d'un joueur
function deployRects(player) {
  const B = BOARD_SIZE, D = DEPLOY_DEPTH, mode = deploySelect.value;
  let rects;
  if (mode === 'cornerSquare') rects = [[0, B - CORNER_SQUARE, CORNER_SQUARE, B]];
  else if (mode === 'cornerEdge') rects = [[0, B - D, CORNER_EDGE, B], [0, B - CORNER_EDGE, D, B]];
  else rects = [[0, B - D, B, B]];
  return sideOf(player) === 'j1' ? rects : rects.map(([x0, y0, x1, y1]) => [B - x1, B - y1, B - x0, B - y0]);
}

const rectPoly = ([x0, y0, x1, y1]) => makePoly(
  [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], 0, 0, 0);
const deployPolys = () => ['j1', 'j2'].flatMap(p => deployRects(p).map(rectPoly));

// Bords de déploiement d'un joueur, à dessiner [x1, y1, x2, y2] : Baseline et Corner Edge n'ont pas
// d'aire (socles au contact du bord), seulement un trait le long du bord ; Corner Square : aucun.
function deployEdges(player) {
  const B = BOARD_SIZE, mode = deploySelect.value;
  if (mode === 'cornerSquare') return [];
  const segs = mode === 'cornerEdge' ? [[0, B, CORNER_EDGE, B], [0, B, 0, B - CORNER_EDGE]] : [[0, B, B, B]];
  return sideOf(player) === 'j1' ? segs : segs.map(([x1, y1, x2, y2]) => [B - x1, B - y1, B - x2, B - y2]);
}

function renderDeployment() {
  deployLayer.replaceChildren();
  const B = BOARD_SIZE, mode = deploySelect.value;
  for (const p of ['j1', 'j2']) {
    for (const [x1, y1, x2, y2] of deployEdges(p)) {
      el('line', { x1, y1, x2, y2, stroke: alignColor(p), 'stroke-width': 6, 'stroke-opacity': 0.9,
        'stroke-linecap': 'square', 'vector-effect': 'non-scaling-stroke' }, deployLayer);
    }
    if (mode !== 'cornerSquare') continue;
    for (const [x0, y0, x1, y1] of deployRects(p)) {
      el('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: alignColor(p), 'fill-opacity': 0.16,
        stroke: alignColor(p), 'stroke-width': 1.5, 'stroke-dasharray': '6 4',
        'vector-effect': 'non-scaling-stroke' }, deployLayer);
    }
  }
  const line = (x1, y1, x2, y2, attrs) => el('line', { x1, y1, x2, y2, stroke: NEUTRAL_COLOR,
    'vector-effect': 'non-scaling-stroke', ...attrs }, deployLayer);
  const edge = (x1, y1, x2, y2) => line(x1, y1, x2, y2, { 'stroke-width': 6, 'stroke-opacity': 0.8 });
  const center = (x1, y1, x2, y2) => line(x1, y1, x2, y2, { 'stroke-width': 1.5, 'stroke-dasharray': '10 6',
    'stroke-opacity': 0.8 });
  if (mode === 'baseline') {
    edge(0, 0, 0, B); edge(B, 0, B, B);                 // bords latéraux neutres
    center(0, B / 2, B, B / 2);                         // ligne centrale à 12"
  } else {
    const N = NEUTRAL_EDGE;                             // 12" depuis les coins sans déploiement
    edge(0, 0, N, 0); edge(0, 0, 0, N);                 // coin haut-gauche
    edge(B, B, B - N, B); edge(B, B, B, B - N);         // coin bas-droite
    center(0, 0, B, B);                                 // diagonale haut-gauche → bas-droite
  }
  renderEdgeInfo();
  refreshDecorWarnings();
}

// Ligne « Joueur : bord » de l'étape Déploiement
function renderEdgeInfo() {
  const box = document.getElementById('edgeInfo');
  box.replaceChildren();
  for (const p of ['j1', 'j2']) {
    const line = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = playerName(p);
    name.style.setProperty('--pc', alignColor(p));
    line.append(name, ` : ${sideLabel(p)}`);
    box.appendChild(line);
  }
  renderPreSetup(); // Preordain (colonnes.js)
}

// « ⇅ Échanger les bords de table » (étape Déploiement) : les deux joueurs échangent leurs zones.
// Figurines posées et terrains de bande passent de l'autre côté par symétrie centrale (les
// déploiements sont symétriques autour du centre) ; objectifs et zones restent en place mais leur
// alignement Friendly suit le bord ; décors du pool et colonnes de réserve ne bougent pas.
function swapEdges() {
  if (pending) { flashConfirm(); return; }
  if (netLocked()) return;
  edgesSwapped = !edgesSwapped;
  const B = BOARD_SIZE;
  lastMove = null;
  for (const b of bases) {
    if (b.reserve || b.elsewhere) continue;
    b.x = B - b.x; b.y = B - b.y; b.angle = (b.angle + 180) % 360;
    placeBase(b);
  }
  for (const d of bandDecors()) { if (d.reserve) continue; d.x = B - d.x; d.y = B - d.y; placeDecor(d); settleSolid(d); }
  const flip = a => (a === 'j1' || a === 'j2' ? otherPlayer(a) : a);
  for (const d of scenarioObjectives()) d.align = flip(d.align);
  for (const z of scenarioZones) z.align = flip(z.align);
  refreshAlignments();
  renderDeployment();
  renderTracker();
  renderMeasure();
}
