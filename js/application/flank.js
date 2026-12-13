// Flank : figurines Elsewhere qui arrivent par un bord neutre.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Flank ----------------------------------------------------------------
// Une figurine en Flank est « Elsewhere » : hors de la table (ni obstacle, ni ZoC, ni LdV), sans
// compteur d'activation. On note en secret un tour d'arrivée et un bord neutre ; au tour venu, on
// la pose contre ce bord (hors zone de déploiement adverse) et elle reçoit 2 activations.

// Bords neutres du déploiement en cours : toujours deux choix, gauche ou droite (vus de l'écran).
// Chaque bord est fait d'un ou deux segments ; inward = direction vers l'intérieur de la table.
// Baseline : bords latéraux entiers ; coins : les 12" des deux bords autour du coin sans déploiement
// (gauche = coin haut-gauche, droite = coin bas-droite).
function neutralEdges() {
  const B = BOARD_SIZE, N = NEUTRAL_EDGE;
  if (deploySelect.value === 'baseline') return [
    { id: 'gauche', label: 'bord gauche', segs: [{ x0: 0, y0: 0, x1: 0, y1: B, inward: { x: 1, y: 0 } }] },
    { id: 'droite', label: 'bord droit', segs: [{ x0: B, y0: 0, x1: B, y1: B, inward: { x: -1, y: 0 } }] },
  ];
  return [
    { id: 'gauche', label: 'bord gauche (coin haut-gauche)', segs: [
      { x0: 0, y0: 0, x1: N, y1: 0, inward: { x: 0, y: 1 } }, { x0: 0, y0: 0, x1: 0, y1: N, inward: { x: 1, y: 0 } }] },
    { id: 'droite', label: 'bord droit (coin bas-droite)', segs: [
      { x0: B - N, y0: B, x1: B, y1: B, inward: { x: 0, y: -1 } }, { x0: B, y0: B - N, x1: B, y1: B, inward: { x: -1, y: 0 } }] },
  ];
}
// Anciennes sauvegardes (4 bords en déploiement de coin) : ramenées à gauche / droite
const LEGACY_EDGES = { hautG: 'gauche', gaucheH: 'gauche', basD: 'droite', droiteB: 'droite' };
const edgeById = id => neutralEdges().find(e => e.id === (LEGACY_EDGES[id] || id)) || null;
const inwardAngle = v => ((Math.atan2(v.x, -v.y) * 180 / Math.PI) + 360) % 360;
const edgeLabel = id => (edgeById(id) || { label: 'bord ?' }).label;

function setElsewhere(b, on) {
  if (on && pending && pending.base === b) cancelMove();
  if (on && b.reserve) { b.reserve = false; layoutReserve(); } // Flank depuis la réserve
  b.elsewhere = on;
  b.g.style.display = on ? 'none' : '';
  b.zone.style.display = on ? 'none' : '';
  scheduleNames();
  if (on) {
    b.act = 0; // pas de compteur d'activation Elsewhere
    b.arriving = false;
    drawActivations(b);
    if (selected === b) select(null);
    if (hovered === b) hideTooltip();
  }
  renderTracker();
  renderMeasure();
}

// Positions possibles du centre le long du bord e : socle au contact du bord, dans le segment,
// hors de la zone de déploiement adverse et sans chevaucher un socle ou un décor Impassable
function edgeSlots(b, e) {
  const enemy = otherPlayer(playerOfList(b.list));
  const enemyPolys = deployRects(enemy).map(rectPoly);
  const blocking = blockingShapesFor(b);
  const out = [];
  e.segs.forEach((g, k) => {
    const len = Math.hypot(g.x1 - g.x0, g.y1 - g.y0);
    const ux = (g.x1 - g.x0) / len, uy = (g.y1 - g.y0) / len;
    for (let i = 0; i <= 200; i++) {
      const s = b.r + (len - 2 * b.r) * i / 200;
      const c = { x: g.x0 + ux * s + g.inward.x * b.r, y: g.y0 + uy * s + g.inward.y * b.r, seg: k, inward: g.inward };
      if (enemyPolys.some(P => pointPolyDistance(c, P) < b.r - 1e-6)) continue;
      if (blocking.some(sh => insideShape(c, sh))) continue;
      out.push(c);
    }
  });
  return out;
}

const nearestSlot = (slots, p) => slots.reduce((best, c) =>
  !best || Math.hypot(c.x - p.x, c.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? c : best, null);

// Glisser pendant l'arrivée : seulement le long du bord choisi
function edgeSlide(b, target) {
  const e = edgeById(b.flankEdge);
  const slot = e && nearestSlot(edgeSlots(b, e), target);
  if (!slot) return { x: b.x, y: b.y };
  // Passage d'un segment à l'autre (coin) : la figurine se tourne vers l'intérieur du nouveau bord
  if (slot.seg !== b.flankSeg) { b.flankSeg = slot.seg; b.angle = inwardAngle(slot.inward); }
  return slot;
}

// « Déployer » : pose la figurine au milieu du bord, tournée vers la table, avec 2 activations
function startFlankArrival(b) {
  if (pending) { flashConfirm(); return; }
  const e = edgeById(b.flankEdge) || neutralEdges()[0];
  b.flankEdge = e.id;
  b.flankRevele = true; // l'arrivée révèle le tour et le bord
  const slots = edgeSlots(b, e);
  const g0 = e.segs[0], mid = { x: (g0.x0 + g0.x1) / 2, y: (g0.y0 + g0.y1) / 2 };
  const slot = nearestSlot(slots, mid);
  if (!slot) { alert(`Aucune place libre le long du ${e.label} : la figurine reste Elsewhere.`); return; }
  b.x = slot.x; b.y = slot.y;
  b.flankSeg = slot.seg;
  b.angle = inwardAngle(slot.inward);
  setElsewhere(b, false);
  b.act = MAX_ACTIVATIONS;
  drawActivations(b);
  b.arriving = true;
  placeBase(b);
  select(b);
  renderTracker();
}

// Fin de l'arrivée (bouton « ✔ Arrivée » ou validation d'un glisser)
function finishFlankArrival(b) {
  b.arriving = false;
  b.flankTurn = null;
  b.flankEdge = null;
  b.flankRevele = false; b.flankCache = false;
  renderTracker();
  renderMeasure();
}

// « ⤴ Flank » en cours de partie : tour postérieur au tour en cours + bord neutre
let flankTarget = null;
function openFlankModal(b) {
  if (pending) { flashConfirm(); return; }
  flankTarget = b;
  document.getElementById('flankModalTitle').textContent = `Partir en Flank : ${b.name || BASE_SIZES[b.sizeMm]}`;
  // Trait Flank au premier tour (choix « au déploiement ») : tours 2, 3 ou 4 ;
  // sinon (Flank gagné en cours de partie) : n'importe quel tour après le tour en cours
  const tour = scen ? scen.tour : 1;
  const turns = b.flank && tour <= 1 ? [2, 3, 4]
    : Array.from({ length: Math.max(1, 8 - (tour + 1)) }, (_, i) => tour + 1 + i);
  document.getElementById('flankTurnSel').replaceChildren(...turns.map(t =>
    elh('option', { value: t, textContent: `tour ${t}` })));
  document.getElementById('flankEdgeSel').replaceChildren(...neutralEdges().map(e =>
    elh('option', { value: e.id, textContent: e.label })));
  openModal(document.getElementById('flankModal'));
}

function confirmFlankModal() {
  const b = flankTarget;
  if (!b) return;
  b.flankTurn = Number(document.getElementById('flankTurnSel').value);
  b.flankEdge = document.getElementById('flankEdgeSel').value;
  b.flankRevele = false; b.flankCache = false; // en ligne : secret jusqu'à l'arrivée ou « Révéler »
  closeModal(document.getElementById('flankModal'));
  setElsewhere(b, true);
  flankTarget = null;
}

document.getElementById('flankConfirm').addEventListener('click', e => { e.currentTarget.blur(); confirmFlankModal(); });
