// Terrains de bande et invocations (bandes du constructeur) ; emplacements du déploiement automatique.
// Fichier de l'application index.html, chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Terrains de bande (constructeur) ----------------------------------------
// Posés au déploiement devant la zone du joueur (ceux marqués auDeploiement), ou en partie par
// « Poser » dans la fiche du joueur. Libres : déplaçables / orientables à toutes les étapes,
// sans règles de pose (le texte de la carte fait foi). bandIdx = rang dans band.terrains.
const bandTerrainSize = t => (t.forme === 'rond' ? { w: t.diametre, h: t.diametre } : { w: t.largeur, h: t.profondeur });

// Terrains « au déploiement » : créés dans la réserve du joueur (posés à la main ou par le
// déploiement automatique, à l'emplacement donné par bandTerrainSpots())
function deployBandTerrains(band, player) {
  for (const o of (band.terrains || []).map((t, i) => ({ t, i })).filter(o => o.t.auDeploiement)) {
    const d = createBandTerrain(o.t, player, o.i, 0, 0, 0);
    d.reserve = true;
  }
}

// Emplacements { [bandIdx]: { x, y } } des terrains « au déploiement » : rangées devant la zone
function bandTerrainSpots(band, player) {
  const spots = {};
  const list = (band.terrains || []).map((t, i) => ({ t, i })).filter(o => o.t.auDeploiement);
  if (!list.length) return spots;
  // Rangées devant la zone du Joueur 1 (bas), puis symétrie centrale pour le Joueur 2
  // Coins : juste au-delà de la zone (carré 6" ou bandes de bord), à partir du coin
  const corner = deploySelect.value !== 'baseline';
  const extent = deploySelect.value === 'cornerSquare' ? CORNER_SQUARE : DEPLOY_DEPTH;
  let rowY = BOARD_SIZE - (corner ? extent : DEPLOY_DEPTH) - 1;
  const startX = corner ? extent + 1 : null;
  const room = corner ? BOARD_SIZE - startX - 1 : BOARD_SIZE - 2;
  const gap = DEPLOY_GAP * 2;
  const rows = [[]];
  let used = 0;
  for (const o of list) {
    const { w } = bandTerrainSize(o.t);
    if (rows[rows.length - 1].length && used + w > room) { rows.push([]); used = 0; }
    rows[rows.length - 1].push(o);
    used += w + gap;
  }
  for (const row of rows) {
    const width = row.reduce((a, o) => a + bandTerrainSize(o.t).w, 0) + gap * (row.length - 1);
    const depth = Math.max(...row.map(o => bandTerrainSize(o.t).h));
    let x = startX ?? (BOARD_SIZE - width) / 2;
    for (const o of row) {
      const { w } = bandTerrainSize(o.t);
      let px = x + w / 2, py = rowY - depth / 2;
      if (sideOf(player) === 'j2') { px = BOARD_SIZE - px; py = BOARD_SIZE - py; } // pas de rotation : nom lisible
      spots[o.i] = clampDecor(px, py);
      x += w + gap;
    }
    rowY -= depth + gap;
  }
  return spots;
}
// Terrain de bande à poser au déploiement (sinon joué en cours de partie)
const isDeployTerrain = d => !!((bandOf(d.owner)?.terrains || [])[d.bandIdx] || {}).auDeploiement;

function createBandTerrain(t, player, idx, x, y, angle = 0) {
  const { auDeploiement, ...src } = t;
  const p = clampDecor(x, y);
  return createDecor({ ...src, bande: true, owner: player, bandIdx: idx }, p.x, p.y, angle);
}

const bandDecors = key => decors.filter(d => d.bande && (!key || d.owner === key));
function removeBandTerrains() { for (const d of bandDecors()) removeDecor(d); }

// Invocation : la figurine est posée au centre de la vue (2 activations, PV pleins), à déplacer ensuite
function summonBase(key, idx) {
  const inv = (bandOf(key)?.invocations || [])[idx];
  if (!inv || netLocked()) return;
  if (pending) { flashConfirm(); return; }
  const r = svg.getBoundingClientRect();
  const w = toWorld({ x: r.width / 2, y: r.height / 2 });
  const c = clampDecor(w.x, w.y);
  const b = createBase(inv.taille, c.x, c.y, {
    color: alignColor(key), angle: sideOf(key) === 'j2' ? 180 : 0, name: inv.nom, list: key === 'j1' ? 'liste1' : 'liste2',
    move: inv.deplacement, ...traitFlags(inv.traits), vieMax: inv.vie, kiMax: inv.ki, invoque: true, invIdx: idx, stats: inv.stats,
    kami: inv.kami === true, ...(inv.kami ? { ki: inv.ki } : {}),
  });
  select(b);
  renderTracker();
  renderMeasure();
}

// « Poser » (fiche du joueur, en partie) : au centre de la vue
function placeBandTerrain(key, idx) {
  const t = (bandOf(key)?.terrains || [])[idx];
  if (!t || netLocked()) return;
  if (pending) { flashConfirm(); return; }
  const r = svg.getBoundingClientRect();
  const c = toWorld({ x: r.width / 2, y: r.height / 2 });
  // Terrain en réserve : il en sort (même décor) ; sinon nouveau terrain
  let d = decors.find(o => o.bande && o.owner === key && o.bandIdx === idx && o.reserve);
  if (d) {
    const p = clampDecor(c.x, c.y);
    d.reserve = false; d.x = p.x; d.y = p.y;
    placeDecor(d);
    layoutReserve();
  } else d = createBandTerrain(t, key, idx, c.x, c.y, 0);
  selectDecor(d);
  renderTracker();
  renderMeasure();
}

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
