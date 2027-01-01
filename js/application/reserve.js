// Réserve à côté du plateau : création des figurines des bandes, glisser depuis la réserve,
// déploiement automatique, tout remettre en réserve.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Réserve de figurines (à côté du plateau) ------------------------------------
// Joueur 1 à gauche, Joueur 2 à droite. Les figurines y sont rangées dans l'ordre de la bande ;
// à l'étape Déploiement (ou en partie, s'il en reste) on les glisse sur la table : elles se posent
// à l'endroit libre le plus proche de leur zone de déploiement, sinon elles retournent en réserve.
const RES_GAP = 1, RES_W = 6; // pouces : écart au plateau, largeur d'une réserve
const reserveLayer = document.getElementById('reserveLayer');
const deployGhostLayer = document.getElementById('deployGhostLayer');
const reserveRect = p => (p === 'j1' ? [-RES_GAP - RES_W, 0, -RES_GAP, BOARD_SIZE]
  : [BOARD_SIZE + RES_GAP, 0, BOARD_SIZE + RES_GAP + RES_W, BOARD_SIZE]);
// Toujours affichée (aussi en partie : section Flank, figurines et invocations à poser)
const reserveShown = () => true;
// Orientation à la pose : vers l'adversaire (coins : vers le centre)
const deployAngle = p => ((deploySelect.value === 'baseline' ? 0 : 45) + (sideOf(p) === 'j2' ? 180 : 0)) % 360;
const bySrc = (a, b) => (a.srcIndex ?? 1e9) - (b.srcIndex ?? 1e9) || a.id - b.id;
// Invocations : par invocation puis par numéro
const byInv = (a, b) => (a.invIdx ?? 1e9) - (b.invIdx ?? 1e9) || bySrc(a, b);
const invTitleY = { j1: null, j2: null }; // hauteur du titre « Invocations » de chaque réserve (null : aucune)

function layoutReserve() {
  for (const p of ['j1', 'j2']) {
    const [x0, , x1] = reserveRect(p), M = 0.3;
    let x = x0 + M, y = 1.4, rowH = 0;
    for (const b of bases.filter(o => o.reserve && !o.invoque && !o.elsewhere && playerOfList(o.list) === p).sort(bySrc)) {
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
    // Invocations en attente : sous-section titrée, sous le reste
    const inv = bases.filter(o => o.reserve && o.invoque && playerOfList(o.list) === p).sort(byInv);
    invTitleY[p] = null;
    if (inv.length) {
      if (rowH) { y += rowH + 0.9; x = x0 + M; rowH = 0; }
      invTitleY[p] = y + 0.45;
      y += 0.8;
      for (const b of inv) {
        const d = 2 * b.r;
        if (x > x0 + M && x + d > x1 - M) { x = x0 + M; y += rowH + 0.75; rowH = 0; }
        b.x = x + b.r; b.y = y + b.r; b.angle = 0;
        placeBase(b);
        x += d + 0.35; rowH = Math.max(rowH, d);
      }
    }
    // Section Flank (étape Déploiement et partie) : tout en bas, jusqu'au bas de la réserve (zone de dépôt)
    flankTop[p] = null;
    if (flankSectionShown()) {
      if (rowH) { y += rowH + 0.9; x = x0 + M; rowH = 0; }
      flankTop[p] = y + 0.45;
      y += 0.8;
      for (const b of bases.filter(o => o.reserve && o.elsewhere && playerOfList(o.list) === p).sort(bySrc)) {
        const d = 2 * b.r;
        if (x > x0 + M && x + d > x1 - M) { x = x0 + M; y += rowH + 0.75; rowH = 0; }
        b.x = x + b.r; b.y = y + b.r; b.angle = 0;
        placeBase(b);
        x += d + 0.35; rowH = Math.max(rowH, d);
      }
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
    if (invTitleY[p] !== null) {
      el('line', { x1: x0 + 0.3, x2: x1 - 0.3, y1: invTitleY[p] - 0.55, y2: invTitleY[p] - 0.55, stroke: alignColor(p),
        'stroke-opacity': 0.5, 'stroke-width': 1, 'stroke-dasharray': '3 3', 'vector-effect': 'non-scaling-stroke' }, reserveLayer);
      el('text', { x: (x0 + x1) / 2, y: invTitleY[p], 'text-anchor': 'middle', 'font-size': 0.4, fill: '#cfd2d6' },
        reserveLayer).textContent = 'Invocations';
    }
    if (flankTop[p] !== null) {
      const top = flankTop[p] - FLANK_LINE;
      // Zone de dépôt : surlignée quand une figurine du joueur la survole
      if (flankHover === p) el('rect', { x: x0, y: top, width: x1 - x0, height: y1 - top, fill: '#c9a0ff', 'fill-opacity': 0.18 }, reserveLayer);
      el('line', { x1: x0 + 0.3, x2: x1 - 0.3, y1: top, y2: top, stroke: '#c9a0ff',
        'stroke-opacity': 0.7, 'stroke-width': 1, 'stroke-dasharray': '3 3', 'vector-effect': 'non-scaling-stroke' }, reserveLayer);
      el('text', { x: (x0 + x1) / 2, y: flankTop[p], 'text-anchor': 'middle', 'font-size': 0.4, fill: '#d8c2ff' },
        reserveLayer).textContent = 'Flank (hors de la table)';
    }
  }
}

// Figurine invoquée tuée (ou renvoyée) : retour dans la réserve « Invocations », remise à neuf
// (PV pleins, Ki à 0 ou plein pour un Kami, 2 activations, sans marqueur d'état) ; invocable de nouveau
function summonBack(b) {
  if (!b || !b.invoque || netLocked()) return;
  if (pending) { flashConfirm(); return; }
  if (selected === b) select(null);
  b.vie = b.vieMax; b.ki = b.kami ? b.kiMax : 0; b.act = MAX_ACTIVATIONS; b.etats = {}; b.equipAjout = []; // équipements ajoutés en partie : retirés
  b.g.classList.remove('ko');
  putInReserve(b);
  drawActivations(b);
  scheduleNames();
  layoutReserve();
  statesChanged(b);
  renderMeasure();
}

// flank : dans la section Flank (Elsewhere, sans activation) ; sinon réserve normale (2 activations
// si elle sort du Flank)
function putInReserve(b, flank = false) {
  if (b.retire) showRetired(b, false); // retirée du plateau : revient avec les autres
  const was = b.elsewhere;
  b.reserve = true;
  b.elsewhere = flank === true && !b.invoque;
  b.zone.style.display = 'none';
  if (b.elsewhere) b.act = 0;
  else if (was) b.act = MAX_ACTIVATIONS;
  if (b.elsewhere !== was) drawActivations(b);
}

// Position libre la plus proche de p où le socle b est dans sa zone de déploiement, sans chevaucher
// un autre socle ni un décor Impassable ; null s'il n'y en a pas. Baseline / Corner Edge : socle
// toujours au contact du bord (choix de l'utilisateur), donc centre sur une ligne à un rayon du bord,
// le socle restant entier sur le segment de bord ; Corner Square : n'importe où dans le carré.
function deploySpot(b, p) {
  const shapes = blockingShapesFor(b);
  let best = null, bd = Infinity;
  const consider = c => {
    const d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < bd && !shapes.some(sh => insideShape(c, sh))) { best = c; bd = d; }
  };
  const STEP = 0.1, player = playerOfList(b.list), C = BOARD_SIZE / 2;
  for (const [x1, y1, x2, y2] of deployEdges(player)) {
    const L = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    // normale vers l'intérieur du plateau
    let nx = -uy, ny = ux;
    if (nx * (C - x1) + ny * (C - y1) < 0) { nx = -nx; ny = -ny; }
    const at = t => ({ x: x1 + ux * t + nx * b.r, y: y1 + uy * t + ny * b.r });
    if (L < 2 * b.r - 1e-9) continue;
    const proj = (p.x - x1) * ux + (p.y - y1) * uy;
    consider(at(Math.min(L - b.r, Math.max(b.r, proj)))); // projection directe
    for (let t = b.r; t <= L - b.r + 1e-9; t += STEP) consider(at(t));
  }
  if (deploySelect.value !== 'cornerSquare') return best;
  for (const [x0, y0, x1, y1] of deployRects(player)) {
    const ax = x0 + b.r, ay = y0 + b.r, bx = x1 - b.r, by = y1 - b.r;
    if (bx < ax - 1e-9 || by < ay - 1e-9) continue;
    consider({ x: Math.min(bx, Math.max(ax, p.x)), y: Math.min(by, Math.max(ay, p.y)) }); // projection directe
    for (let x = ax; x <= bx + 1e-9; x += STEP) for (let y = ay; y <= by + 1e-9; y += STEP) consider({ x, y });
  }
  return best;
}

// Invocation : posée où on la lâche (pas de zone de déploiement), si la place est libre
function freeSpot(b, p) {
  const shapes = blockingShapesFor(b);
  return shapes.some(sh => insideShape(p, sh)) ? null : { x: p.x, y: p.y };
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
  // Invocation, ou arrivée depuis le Flank en partie : pose libre ; sinon dans la zone de déploiement
  drag.spot = overReserve ? null : b.invoque || (b.elsewhere && phase === 'jeu') ? freeSpot(b, p) : deploySpot(b, p);
  drag.toFlank = overReserve && flankDropOk(b, w); // lâchée ici : en Flank
  setFlankHover(drag.toFlank ? playerOfList(b.list) : null);
  placeBase(b);
  drawDeployGhost(b, drag.spot);
}

function endDeployDrag() {
  const d = drag, b = d.base;
  drag = null;
  deployGhostLayer.replaceChildren();
  setFlankHover(null);
  if (!d.moved) return; // simple clic
  if (d.spot) {
    if (b.reserve) b.angle = b.invoque || b.elsewhere ? (sideOf(playerOfList(b.list)) === 'j2' ? 180 : 0) : deployAngle(playerOfList(b.list));
    if (b.elsewhere) { b.elsewhere = false; b.act = MAX_ACTIVATIONS; drawActivations(b); } // arrivée du Flank
    b.reserve = false;
    b.x = d.spot.x; b.y = d.spot.y;
    b.zone.style.display = '';
    placeBase(b);
  } else putInReserve(b, d.toFlank);
  layoutReserve();
  renderTracker();
  renderMeasure();
}

// « Déploiement automatique » : figurines restées en réserve posées comme l'ancien placement
// (rangées contre le bord / dans le coin), décalées vers la place libre la plus proche
function autoDeploy() {
  if (pending) { flashConfirm(); return; }
  for (const p of ['j1', 'j2']) {
    const res = bases.filter(b => b.reserve && !b.invoque && !b.elsewhere && playerOfList(b.list) === p).sort(bySrc); // invocations, Flank : non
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
      if (!settleSolid(d)) d.reserve = true; // plus de place
    }
  }
  layoutReserve();
  renderTracker();
  renderMeasure();
}

function allToReserve({ ask = true } = {}) {
  if (pending) { flashConfirm(); return; }
  const placed = bases.filter(b => !b.reserve);
  const terr = decors.filter(d => d.bande && !d.reserve && isDeployTerrain(d));
  if (!placed.length && !terr.length) return;
  const what = [placed.length && `${placed.length} figurine(s)`, terr.length && `${terr.length} terrain(s) de bande`].filter(Boolean).join(' et ');
  if (ask && !confirm(`Remettre ${what} dans la réserve ?`)) return;
  placed.forEach(b => putInReserve(b));
  terr.forEach(d => { d.reserve = true; });
  layoutReserve();
  renderTracker();
  renderMeasure();
}

// Changement de type de déploiement : figurines recréées en réserve, terrains de bande replacés
function redeployBases() {
  if (pending) { flashConfirm(); return; }
  const placed = bases.filter(b => !b.reserve).length;
  if (placed && !confirm(`Le déploiement a changé : remettre les ${placed} figurine(s) posée(s) en réserve et replacer les terrains de bande ?`)) return;
  select(null);
  for (const b of bases.slice()) removeBase(b);
  removeBandTerrains();
  loadLists();
  renderMeasure();
}

// ---- Chargement des listes (socles.js) ------------------------------------
// liste1 : bord bas, avant vers le haut ; liste2 : bord haut, avant vers le bas.
// Les socles sont alignés en rangées centrées ; une rangée pleine passe à la suivante.
// Positions calculées pour le Joueur 1 (bord bas / coin bas-gauche) ; le Joueur 2 est placé
// par symétrie centrale (les trois déploiements sont symétriques autour du centre du plateau).
// band : bande de la bibliothèque (modèles déjà validés, 15 au maximum)
function deployList(band, key, player) {
  if (!band) return;
  // Les figurines commencent dans la réserve du joueur ; on les glisse sur la table au déploiement
  band.modeles.forEach((s, i) => {
    createBase(s.taille, 0, 0, {
      srcIndex: i, reserve: true, // rang dans la bande (ordre de la réserve)
      color: alignColor(player), angle: 0, name: s.nom, list: key,
      move: s.deplacement, ...traitFlags(s.traits), vieMax: s.vie, kiMax: s.ki, equipements: s.equipements, effetsTheme: s.effetsTheme, stats: s.stats, gabarit: s.gabarit,
      kami: s.kami === true, ...(s.kami ? { ki: s.ki } : {}),
    });
  });
  // Invocations : toutes leurs figurines attendent dans la réserve, sous-section « Invocations »
  (band.invocations || []).forEach((inv, i) => {
    for (let j = 0; j < inv.max; j++) createSummonBase(inv, i, j, key, player, 0, 0, { reserve: true });
  });
  deployBandTerrains(band, player);
}
// Figurine invoquée n° j de l'invocation i (rang dans band.invocations), PV pleins, 2 activations
function createSummonBase(inv, i, j, list, player, x, y, extra = {}) {
  return createBase(inv.taille, x, y, {
    srcIndex: j, invoque: true, invIdx: i, color: alignColor(player), angle: 0,
    name: inv.max > 1 ? `${inv.nom} ${j + 1}` : inv.nom, list,
    move: inv.deplacement, ...traitFlags(inv.traits), vieMax: inv.vie, kiMax: inv.ki, stats: inv.stats, gabarit: inv.gabarit,
    equipements: (inv.equipements || [])[j] || [], effetsTheme: inv.effetsTheme,
    kami: inv.kami === true, ...(inv.kami ? { ki: inv.ki } : {}), ...extra,
  });
}

// ---- Déploiement automatique : emplacements des socles ; pose des bandes choisies ----
const diamOf = s => s.taille / MM_PER_INCH;

// Baseline : rangées centrées contre le bord bas, chaque socle touchant le bord (ou la rangée précédente)
function slotsBaseline(items) {
  const usable = BOARD_SIZE - 2 * DEPLOY_MARGIN, rows = [], out = [];
  let row = [], width = 0;
  for (const s of items) {
    const d = diamOf(s);
    if (row.length && width + DEPLOY_GAP + d > usable) { rows.push(row); row = []; width = 0; }
    width += (row.length ? DEPLOY_GAP : 0) + d;
    row.push(s);
  }
  if (row.length) rows.push(row);
  let depth = DEPLOY_MARGIN;
  for (const r of rows) {
    const ds = r.map(diamOf);
    const rowW = ds.reduce((a, d) => a + d, 0) + DEPLOY_GAP * (r.length - 1);
    let x = (BOARD_SIZE - rowW) / 2;
    ds.forEach(d => { out.push({ x: x + d / 2, y: BOARD_SIZE - depth - d / 2, angle: 0 }); x += d + DEPLOY_GAP; });
    depth += Math.max(...ds) + DEPLOY_GAP;
  }
  return out;
}

// Corner Square : rangées dans le carré 6" × 6" du coin bas-gauche, avant vers le centre
function slotsCornerSquare(items) {
  const out = [], W = CORNER_SQUARE;
  let x = 0, base = 0, rowH = 0;
  for (const s of items) {
    const d = diamOf(s);
    if (x > 0 && x + d > W) { x = 0; base += rowH + DEPLOY_GAP / 2; rowH = 0; }
    out.push({ x: x + d / 2, y: BOARD_SIZE - base - d / 2, angle: 45 });
    x += d + DEPLOY_GAP / 2;
    rowH = Math.max(rowH, d);
  }
  return out;
}

// Corner Edge : socles au contact du bord, à 8" max du coin bas-gauche — d'abord le long du bord
// bas, puis le long du bord gauche ; au-delà, nouvelle rangée le long du bord bas
function slotsCornerEdge(items) {
  const out = [], L = CORNER_EDGE;
  let xb = 0, yl = null, extra = 0;
  for (const s of items) {
    const d = diamOf(s);
    if (xb + d <= L) { out.push({ x: xb + d / 2, y: BOARD_SIZE - d / 2, angle: 45 }); xb += d + DEPLOY_GAP / 2; continue; }
    if (yl === null) yl = out.length ? diamOf(items[0]) + DEPLOY_GAP / 2 : 0; // au-dessus du socle du coin
    if (yl + d <= L) { out.push({ x: d / 2, y: BOARD_SIZE - yl - d / 2, angle: 45 }); yl += d + DEPLOY_GAP / 2; continue; }
    // Plus de place contre les bords : rangée suivante (hors zone, à replacer à la main)
    out.push({ x: L / 2 + extra, y: BOARD_SIZE - 3 - d / 2, angle: 45 });
    extra += d + DEPLOY_GAP / 2;
  }
  return out;
}

// Pose les bandes choisies par les deux joueurs (Joueur 1 = liste1 en bas, Joueur 2 = liste2 en haut)
function loadLists() {
  deployList(bandOf('j1'), 'liste1', 'j1');
  deployList(bandOf('j2'), 'liste2', 'j2');
  layoutReserve();
}

// Remplace tous les socles par ceux des bandes choisies (mise en place uniquement)
function redeployAll() {
  if (pending) cancelMove();
  select(null);
  for (const b of bases.slice()) removeBase(b);
  removeBandTerrains();
  loadLists();
  renderDeployment();
  refreshAlignments();
  renderTracker();
  renderMeasure();
}
