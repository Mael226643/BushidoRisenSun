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
  updateFaceButton();
}

// Rétablit l'orientation d'origine de l'adversaire tourné par « face à face »
function restoreFaced() {
  if (pending.faced) { pending.faced.other.angle = pending.faced.angle; placeBase(pending.faced.other); }
}

function cancelMove() {
  if (!pending) return;
  const b = pending.base;
  b.x = pending.start.x;
  b.y = pending.start.y;
  b.angle = pending.startAngle;
  placeBase(b);
  // Annule aussi la rotation « face à face » de l'adversaire
  restoreFaced();
  closePending();
}

// ---- Face à face (charge / mêlée) -----------------------------------------
// Règle : au début d'un échange de mêlée, les deux modèles sont tournés pour que leurs
// orientations soient alignées l'une sur l'autre (chacun pointe son avant vers le centre de l'autre).
const FACE_TYPES = ['charge', 'melee'];
const CONTACT_TOL = 0.02; // pouces : tolérance du contact socle à socle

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

function updateFaceButton() {
  faceButton.hidden = !(pending && FACE_TYPES.includes(moveTypeSelect.value) && contactOf(pending.base));
}

function faceToFace() {
  if (!pending) return;
  const b = pending.base, o = contactOf(b);
  if (!o) return;
  // Mémorise l'orientation d'origine de l'adversaire (une seule fois) pour « Revenir »
  if (!pending.faced || pending.faced.other !== o) {
    restoreFaced();
    pending.faced = { other: o, angle: o.angle };
  }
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
