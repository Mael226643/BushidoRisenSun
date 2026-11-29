// Réserve à côté du plateau et pose des figurines (glisser depuis la réserve, déploiement automatique).
// Fichier de l'application index.html, chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Réserve de figurines (à côté du plateau) ------------------------------------
// Joueur 1 à gauche, Joueur 2 à droite. Les figurines y sont rangées dans l'ordre de la bande ;
// à l'étape Déploiement (ou en partie, s'il en reste) on les glisse sur la table : elles se posent
// à l'endroit libre le plus proche de leur zone de déploiement, sinon elles retournent en réserve.
const RES_GAP = 1, RES_W = 6; // pouces : écart au plateau, largeur d'une réserve
const reserveLayer = document.getElementById('reserveLayer');
const deployGhostLayer = document.getElementById('deployGhostLayer');
const playerOfList = l => (l === 'liste2' ? 'j2' : 'j1');
const reserveRect = p => (p === 'j1' ? [-RES_GAP - RES_W, 0, -RES_GAP, BOARD_SIZE]
  : [BOARD_SIZE + RES_GAP, 0, BOARD_SIZE + RES_GAP + RES_W, BOARD_SIZE]);
const reserveShown = () => phase !== 'jeu' || bases.some(b => b.reserve) || decors.some(d => d.reserve);
// Orientation à la pose : vers l'adversaire (coins : vers le centre)
const deployAngle = p => ((deploySelect.value === 'baseline' ? 0 : 45) + (sideOf(p) === 'j2' ? 180 : 0)) % 360;
const bySrc = (a, b) => (a.srcIndex ?? 1e9) - (b.srcIndex ?? 1e9) || a.id - b.id;

function layoutReserve() {
  for (const p of ['j1', 'j2']) {
    const [x0, , x1] = reserveRect(p), M = 0.3;
    let x = x0 + M, y = 1.4, rowH = 0;
    for (const b of bases.filter(o => o.reserve && playerOfList(o.list) === p).sort(bySrc)) {
      const d = 2 * b.r;
      if (x > x0 + M && x + d > x1 - M) { x = x0 + M; y += rowH + 0.75; rowH = 0; } // place du nom dessous
      b.x = x + b.r; b.y = y + b.r; b.angle = 0;
      placeBase(b);
      x += d + 0.35; rowH = Math.max(rowH, d);
    }
    // Terrains de bande en réserve : sous les figurines (place du nom des socles réservée)
    if (rowH) { y += rowH + 0.9; x = x0 + M; rowH = 0; }
    for (const t of decors.filter(o => o.reserve && o.owner === p).sort((a, c) => a.bandIdx - c.bandIdx)) {
      const { w, h } = bandTerrainSize(t);
      if (x > x0 + M && x + w > x1 - M) { x = x0 + M; y += rowH + 0.4; rowH = 0; }
      t.x = x + w / 2; t.y = y + h / 2; t.angle = 0;
      placeDecor(t);
      x += w + 0.35; rowH = Math.max(rowH, h);
    }
  }
  renderReserve();
}

function renderReserve() {
  reserveLayer.replaceChildren();
  if (!reserveShown()) return;
  for (const p of ['j1', 'j2']) {
    const [x0, y0, x1, y1] = reserveRect(p);
    el('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 0.3, fill: alignColor(p), 'fill-opacity': 0.08,
      stroke: alignColor(p), 'stroke-opacity': 0.7, 'stroke-width': 1.5, 'stroke-dasharray': '6 4',
      'vector-effect': 'non-scaling-stroke' }, reserveLayer);
    const title = `Réserve · ${playerName(p)}`;
    el('text', { x: (x0 + x1) / 2, y: 0.85, 'text-anchor': 'middle', 'font-size': 0.45, fill: '#cfd2d6' },
      reserveLayer).textContent = title.length > 24 ? title.slice(0, 23).trimEnd() + '…' : title;
  }
}

function putInReserve(b) {
  b.reserve = true;
  b.zone.style.display = 'none';
  b.arriving = false;
}

// Position libre la plus proche de p où le socle b est entièrement dans sa zone de déploiement,
// sans chevaucher un autre socle ni un décor Impassable ; null s'il n'y en a pas
function deploySpot(b, p) {
  const shapes = blockingShapesFor(b);
  let best = null, bd = Infinity;
  const consider = c => {
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < bd && !shapes.some(sh => insideShape(c, sh))) { best = c; bd = d; }
  };
  const STEP = 0.1;
  for (const [x0, y0, x1, y1] of deployRects(playerOfList(b.list))) {
    const ax = x0 + b.r, ay = y0 + b.r, bx = x1 - b.r, by = y1 - b.r;
    if (bx < ax - 1e-9 || by < ay - 1e-9) continue;
    consider({ x: Math.min(bx, Math.max(ax, p.x)), y: Math.min(by, Math.max(ay, p.y)) }); // projection directe
    for (let x = ax; x <= bx + 1e-9; x += STEP) for (let y = ay; y <= by + 1e-9; y += STEP) consider({ x, y });
  }
  return best;
}

function drawDeployGhost(b, spot) {
  deployGhostLayer.replaceChildren();
  if (!spot) return;
  el('circle', { cx: spot.x, cy: spot.y, r: b.r, fill: '#5fd38a', 'fill-opacity': 0.3, stroke: '#5fd38a',
    'stroke-width': 2, 'stroke-dasharray': '5 3', 'vector-effect': 'non-scaling-stroke' }, deployGhostLayer);
}

// Glisser de déploiement : la figurine suit le pointeur, sans mesure ni validation
function startDeployDrag(e, base) {
  const w = toWorld(screenPoint(e));
  drag = { base, pointerId: e.pointerId, offX: base.x - w.x, offY: base.y - w.y, deploy: true,
    from: { x: base.x, y: base.y }, spot: null, moved: false };
  lastMove = null;
  select(base);
  baseLayer.appendChild(base.g);
  svg.setPointerCapture(e.pointerId);
  renderMeasure();
}

function moveDeployDrag(e) {
  const w = toWorld(screenPoint(e)), b = drag.base;
  drag.moved = true;
  // Pointeur au-dessus d'une réserve : la figurine y retournera. Ailleurs, le bord du plateau est
  // infranchissable (la figurine glisse le long, pour la caler contre) ; place la plus proche dans la zone
  const overReserve = ['j1', 'j2'].some(pl => {
    const [x0, y0, x1, y1] = reserveRect(pl);
    return w.x >= x0 && w.x <= x1 && w.y >= y0 && w.y <= y1;
  });
  const p = overReserve ? { x: w.x + drag.offX, y: w.y + drag.offY } : clampToBoard(b, w.x + drag.offX, w.y + drag.offY);
  b.x = p.x; b.y = p.y;
  drag.spot = overReserve ? null : deploySpot(b, p);
  placeBase(b);
  drawDeployGhost(b, drag.spot);
}

function endDeployDrag() {
  const d = drag, b = d.base;
  drag = null;
  deployGhostLayer.replaceChildren();
  if (!d.moved) return; // simple clic
  if (d.spot) {
    if (b.reserve) b.angle = deployAngle(playerOfList(b.list));
    b.reserve = false;
    b.x = d.spot.x; b.y = d.spot.y;
    b.zone.style.display = '';
    placeBase(b);
  } else putInReserve(b);
  layoutReserve();
  renderTracker();
  renderMeasure();
}

// « Déploiement automatique » : figurines restées en réserve posées comme l'ancien placement
// (rangées contre le bord / dans le coin), décalées vers la place libre la plus proche
function autoDeploy() {
  if (pending) { flashConfirm(); return; }
  for (const p of ['j1', 'j2']) {
    const res = bases.filter(b => b.reserve && playerOfList(b.list) === p).sort(bySrc);
    if (!res.length) continue;
    const items = res.map(b => ({ taille: b.sizeMm })), mode = deploySelect.value;
    const slots = mode === 'cornerSquare' ? slotsCornerSquare(items)
      : mode === 'cornerEdge' ? slotsCornerEdge(items) : slotsBaseline(items);
    res.forEach((b, i) => {
      let { x, y, angle } = slots[i];
      if (sideOf(p) === 'j2') { x = BOARD_SIZE - x; y = BOARD_SIZE - y; angle = (angle + 180) % 360; }
      const spot = deploySpot(b, { x, y });
      if (!spot) return; // plus de place : reste en réserve
      b.reserve = false;
      b.x = spot.x; b.y = spot.y; b.angle = angle;
      b.zone.style.display = '';
      placeBase(b);
    });
  }
  // Terrains de bande restés en réserve : rangées devant la zone de leur joueur
  for (const p of ['j1', 'j2']) {
    const band = bandOf(p);
    if (!band) continue;
    const spots = bandTerrainSpots(band, p);
    for (const d of decors.filter(o => o.reserve && o.owner === p)) {
      const q = spots[d.bandIdx];
      if (!q) continue;
      d.reserve = false; d.x = q.x; d.y = q.y; d.angle = 0;
      placeDecor(d);
    }
  }
  layoutReserve();
  renderTracker();
  renderMeasure();
}

function allToReserve({ ask = true } = {}) {
  if (pending) { flashConfirm(); return; }
  const placed = bases.filter(b => !b.reserve && !b.elsewhere);
  const terr = decors.filter(d => d.bande && !d.reserve && isDeployTerrain(d));
  if (!placed.length && !terr.length) return;
  const what = [placed.length && `${placed.length} figurine(s)`, terr.length && `${terr.length} terrain(s) de bande`].filter(Boolean).join(' et ');
  if (ask && !confirm(`Remettre ${what} dans la réserve ?`)) return;
  placed.forEach(putInReserve);
  terr.forEach(d => { d.reserve = true; });
  layoutReserve();
  renderTracker();
  renderMeasure();
}

// Changement de type de déploiement : figurines recréées en réserve, terrains de bande replacés
function redeployBases() {
  if (pending) { flashConfirm(); return; }
  const placed = bases.filter(b => !b.reserve && !b.elsewhere).length;
  if (placed && !confirm(`Le déploiement a changé : remettre les ${placed} figurine(s) posée(s) en réserve et replacer les terrains de bande ?`)) return;
  select(null);
  for (const b of bases.slice()) removeBase(b);
  removeBandTerrains();
  loadLists();
  renderMeasure();
}
