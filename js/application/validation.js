// Valider / Revenir / étape intermédiaire, face à face, rotation (clic droit).
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Validation / annulation du déplacement -------------------------------
function closePending() {
  pending = null;
  lastMove = null;
  confirmBox.classList.remove('visible');
  renderMeasure();
}

function validateMove() {
  if (!pending) return;
  const b = pending.base;
  closePending();
  if (b.arriving) finishFlankArrival(b); // arrivée par Flank terminée
}

// Point de départ de l'étape en cours : dernière étape intermédiaire, sinon l'origine
const legStart = m => m.waypoints.length ? m.waypoints[m.waypoints.length - 1] : m.start;

// Fige la position actuelle comme étape intermédiaire ; la suite du mouvement repart d'ici
function addStep() {
  if (!pending || isStraight()) return; // course / charge : ligne droite, pas d'étape
  const b = pending.base, s = legStart(pending);
  if (Math.hypot(b.x - s.x, b.y - s.y) < 1e-6) return;
  pending.waypoints.push({ x: b.x, y: b.y });
  updateStepButton();
  renderMeasure();
}

// Valider / Étape sont désactivés si une étape traverse un objet impassable
function updateStepButton() {
  if (!pending) return;
  const b = pending.base, s = legStart(pending);
  const blocked = !!(lastMove && lastMove.blocked);
  stepButton.disabled = blocked || isPlacement() || isStraight() || b.arriving || Math.hypot(b.x - s.x, b.y - s.y) < 1e-6;
  okButton.disabled = blocked;
}

function cancelMove() {
  if (!pending) return;
  const b = pending.base;
  b.x = pending.start.x;
  b.y = pending.start.y;
  b.angle = pending.startAngle;
  placeBase(b);
  closePending();
}

// ---- Face à face (commande du bandeau de partie) ------------------------------
// Règle : au début d'un échange de mêlée, les deux modèles sont tournés pour que leurs orientations
// soient alignées l'une sur l'autre (chacun pointe son avant vers le centre de l'autre). Commande à part,
// hors du mouvement (choix de l'utilisateur, 05/12/2026) : figurine sélectionnée + 2e figurine
// sélectionnée par Maj + clic (selected2), au contact socle à socle, amies ou ennemies.
const CONTACT_TOL = 0.02; // pouces : tolérance du contact socle à socle
const inContact = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r <= CONTACT_TOL;

// Socle au contact de b le plus proche (ou null)
function contactOf(b) {
  let best = null, bestGap = Infinity;
  for (const o of onTable()) {
    if (o === b) continue;
    const gap = Math.hypot(o.x - b.x, o.y - b.y) - b.r - o.r;
    if (gap <= CONTACT_TOL && gap < bestGap) { best = o; bestGap = gap; }
  }
  return best;
}

const angleToward = (from, to) =>
  ((Math.atan2(to.x - from.x, -(to.y - from.y)) * 180 / Math.PI) + 360) % 360;

// 2e figurine sélectionnée (contour orange), ou null
function setSelected2(b) {
  if (selected2) selected2.g.classList.remove('selected2');
  selected2 = b;
  if (b) b.g.classList.add('selected2');
  updateFaceButton();
}

const faceReady = () => {
  if (!selected || !selected2 || selected === selected2) return false;
  const table = onTable();
  return table.includes(selected) && table.includes(selected2) && inContact(selected, selected2);
};

// Bouton actif seulement avec deux figurines sélectionnées au contact (appelé à chaque sélection / mesure)
function updateFaceButton() {
  const ok = faceReady();
  faceButton.disabled = !ok;
  faceButton.title = ok ? 'Tourner les deux figurines sélectionnées l’une vers l’autre'
    : 'Sélectionnez deux figurines au contact : clic sur la première, puis Maj + clic sur la seconde';
}

function faceToFace() {
  if (netLocked()) return;
  if (pending) { flashConfirm(); return; }
  if (!faceReady()) return;
  const b = selected, o = selected2;
  b.angle = angleToward(b, o);
  o.angle = angleToward(o, b);
  placeBase(b);
  placeBase(o);
  renderMeasure();
}

// Boutons placés contre le bord droit du plateau (suivent le zoom / déplacement de la vue)
function positionConfirm() {
  if (!pending) return;
  const r = svg.getBoundingClientRect();
  const w = confirmBox.offsetWidth, h = confirmBox.offsetHeight;
  let x = view.tx + BOARD_SIZE * view.scale + 16;
  // Carte affichée à droite (Joueur 2) : boutons contre le bord gauche pour ne pas la masquer
  if (!cardPanel.hidden && cardSide() === 'j2') x = view.tx - w - 16;
  let y = view.ty + BOARD_SIZE * view.scale / 2 - h / 2;
  x = Math.max(8, Math.min(r.width - w - 8, x));
  y = Math.max(8, Math.min(r.height - h - 8, y));
  confirmBox.style.left = x + 'px';
  confirmBox.style.top = y + 'px';
}

function flashConfirm() {
  confirmBox.classList.remove('flash');
  void confirmBox.offsetWidth; // relance l'animation
  confirmBox.classList.add('flash');
}

// ---- Rotation (clic droit maintenu) ---------------------------------------
const pointerAngle = (b, e) => {
  const w = toWorld(screenPoint(e));
  return Math.atan2(w.y - b.y, w.x - b.x) * 180 / Math.PI;
};

function startRotate(e, base) {
  e.stopPropagation();
  e.preventDefault();
  rot = { base, pointerId: e.pointerId, startAngle: base.angle, startPointer: pointerAngle(base, e) };
  select(base);
  baseLayer.appendChild(base.g);
  svg.setPointerCapture(e.pointerId);
  renderMeasure();
}

function moveRotate(e) {
  const b = rot.base;
  let a = rot.startAngle + (pointerAngle(b, e) - rot.startPointer);
  if (e.shiftKey) a = Math.round(a / 10) * 10;
  b.angle = ((a % 360) + 360) % 360;
  placeBase(b);
  renderMeasure();
}
