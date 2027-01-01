// Constantes, éléments de la page, état général de l'application, plateau et vue (zoom, déplacement de la vue).
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Constantes -----------------------------------------------------------
// Unité du monde : le pouce (inch). Le plateau fait 24" × 24".
const BOARD_SIZE = 24;
const MM_PER_INCH = 25.4;
const BASE_SIZES = { 30: 'Small', 40: 'Medium', 50: 'Large', 60: 'Huge' };
// Taille d'une figurine (carte : Tiny, Small, Medium, Large, Huge ; ligne de vue) ; inconnue (bande ou partie
// d'avant le 01/01/2027) : déduite du socle
const GABARITS = ['Tiny', 'Small', 'Medium', 'Large', 'Huge'];
const normGabarit = g => (GABARITS.includes(g) ? g : null);
const sizeOf = b => b.gabarit || BASE_SIZES[b.sizeMm];
// Type de mouvement : multiplicateur appliqué à la portée de déplacement du modèle
// placement : pas lié à la portée du modèle (distance choisie dans #placeDist), voir placementMove()
// move : action Move, distance choisie dans #moveDist (voir maxMove())
// tir : comme une marche, avec les distances de tir (voir renderShots())
const MOVE_TYPES = { marche: 1, course: 1.5, charge: 2, melee: 1, placement: 0, move: 1, tir: 1 };
const FRONT_ZONE = 1;      // pouces : profondeur de la zone de contrôle de chaque socle
// Caractéristiques par défaut des modèles (socles.js : vie, ki) et taille maximale d'une liste
const DEFAULT_VIE = 5, DEFAULT_KI = 6, MAX_MODELS_PER_LIST = 15;
const MAX_ACTIVATIONS = 2; // pastilles d'activation par figurine (gérées à la main par les joueurs)
const ACT_LIMIT = 3;       // maximum du compteur (3e activation bonus de certaines figurines, ajoutée à la main)
const DEPLOY_MARGIN = 0;  // pouces entre le bord du plateau et la première rangée (0 = contre le bord)
const DEPLOY_GAP = 0.5;    // pouces entre deux socles voisins
const MIN_SCALE = 8;     // px par pouce
const MAX_SCALE = 600;
const SVG_NS = 'http://www.w3.org/2000/svg';

// ---- Éléments -------------------------------------------------------------
const svg = document.getElementById('board');
const world = document.getElementById('world');
const boardLayer = document.getElementById('boardLayer');
const trailLayer = document.getElementById('trailLayer');
const baseLayer = document.getElementById('baseLayer');
const zoneLayer = document.getElementById('zoneLayer');
const overlay = document.getElementById('overlay');
const zoomLabel = document.getElementById('zoomLevel');

// ---- État général (partagé par tous les fichiers) ---------------------------
// Chaque fichier garde aussi son propre état près du code qui le gère (ex. scen dans scenario.js,
// phase dans tours-etapes.js, melee / dice dans melee-des.js, passTokens dans colonnes.js) ;
// tout ce qui fait partie de la partie est enregistré par serializeGame() (sauvegarde.js).
const view = { scale: 1, tx: 0, ty: 0, fitScale: 1 }; // vue : pixels par pouce et décalage (zoom)
const bases = [];       // socles des figurines (sur la table, en réserve ou Elsewhere)
const decors = [];      // décors (sur la table, objectifs de scénario, terrains de bande en réserve)
let nextId = 1;         // identifiant du prochain socle
let selected = null;    // socle sélectionné
let selected2 = null;   // 2e socle sélectionné (Maj + clic) pour « Face à face » (validation.js)
let drag = null;        // déplacement de socle en cours (bouton gauche maintenu)
let pan = null;         // déplacement de la vue en cours
let rot = null;         // rotation de socle en cours (bouton droit maintenu)
let pending = null;     // déplacement terminé en attente de validation (Valider / Revenir)
let lastMove = null;    // dernier déplacement mesuré (reste affiché)
// Partie en ligne : seat = joueur de ce poste (j1 hôte / j2 invité), hand = joueur qui a la main
const net = { peer: null, conn: null, seat: null, hand: 'j1', active: false, connected: false, lastSent: '', code: '' };
const netLocked = () => net.active && net.hand !== net.seat; // ce poste est en lecture seule

// ---- Barre d'outils (type de mouvement) et boutons de validation ------------
const confirmBox = document.getElementById('confirm');
const tooltip = document.getElementById('tooltip');
const moveTypeSelect = document.getElementById('moveType');
const placeDistSelect = document.getElementById('placeDist');
const moveDistSelect = document.getElementById('moveDist');
const isMoveAction = () => moveTypeSelect.value === 'move';
// Traversée choisie pour le mouvement en cours (Cloudwalk / Intangible gagnés par un effet) ;
// sans effet en Placement. S'ajoute aux traits de la figurine.
const crossSelect = document.getElementById('crossMode');
const CROSS_MODES = ['normale', 'cloudwalk', 'intangible'];
const crossMode = () => moveTypeSelect.value === 'placement' ? 'normale' : crossSelect.value;
const stepButton = document.getElementById('confirmStep');
const faceButton = document.getElementById('faceBtn'); // « ⚔ Face à face » du bandeau de partie
const okButton = document.getElementById('confirmOk');

// Joueurs : 'j1' (bord bas, socles de la liste 'liste1') et 'j2' (bord haut, 'liste2')
const listOfPlayer = k => (k === 'j2' ? 'liste2' : 'liste1');
const playerOfList = l => (l === 'liste2' ? 'j2' : 'j1');
const otherPlayer = p => (p === 'j1' ? 'j2' : 'j1');

const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
};

// ---- Plateau --------------------------------------------------------------
function drawBoard() {
  el('rect', { x: -0.3, y: -0.3, width: BOARD_SIZE + 0.6, height: BOARD_SIZE + 0.6,
    fill: 'var(--board-edge)', rx: 0.2 }, boardLayer);
  el('rect', { x: 0, y: 0, width: BOARD_SIZE, height: BOARD_SIZE, fill: 'var(--board)' }, boardLayer);
}

// ---- Vue / zoom -----------------------------------------------------------
function applyView() {
  world.setAttribute('transform', `translate(${view.tx} ${view.ty}) scale(${view.scale})`);
  zoomLabel.textContent = Math.round(view.scale / view.fitScale * 100) + '%';
  renderMeasure();
  renderRuler();
  renderNames();
  renderStates();
  positionStateEditor();
  positionCardPanel();
  positionConfirm();
}

function fitView() {
  const r = svg.getBoundingClientRect();
  // Réserves de figurines (mise en place, ou tant qu'il en reste) : de part et d'autre du plateau
  const W = BOARD_SIZE + (reserveShown() ? 2 * (RES_GAP + RES_W) : 0);
  // Carte de la figurine sélectionnée : place réservée des deux côtés (plateau centré et stable,
  // quel que soit le joueur sélectionné) dès qu'au moins une figurine a une carte ; jamais moins
  // de 75 % de la taille normale (écran étroit : la carte déborde alors un peu sur le plateau)
  const room = cardRoom();
  const normal = Math.min(r.width / W, r.height / BOARD_SIZE) * 0.92;
  const withCard = Math.min((r.width - 2 * room) / W, r.height / BOARD_SIZE) * 0.92;
  view.fitScale = Math.max(MIN_SCALE, withCard, normal * 0.75);
  view.scale = view.fitScale;
  view.tx = (r.width - BOARD_SIZE * view.scale) / 2;
  view.ty = (r.height - BOARD_SIZE * view.scale) / 2;
  applyView();
}

function zoomAt(factor, sx, sy) {
  const s = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor));
  const k = s / view.scale;
  view.tx = sx - (sx - view.tx) * k;
  view.ty = sy - (sy - view.ty) * k;
  view.scale = s;
  applyView();
}

function zoomCenter(factor) {
  const r = svg.getBoundingClientRect();
  zoomAt(factor, r.width / 2, r.height / 2);
}

function screenPoint(evt) {
  const r = svg.getBoundingClientRect();
  return { x: evt.clientX - r.left, y: evt.clientY - r.top };
}
const toWorld = p => ({ x: (p.x - view.tx) / view.scale, y: (p.y - view.ty) / view.scale });
const toScreen = p => ({ x: p.x * view.scale + view.tx, y: p.y * view.scale + view.ty });
