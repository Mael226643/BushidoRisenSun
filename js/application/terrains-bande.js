// Terrains de bande et invocations (bandes du constructeur).
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Terrains de bande (constructeur) ----------------------------------------
// Posés au déploiement devant la zone du joueur (ceux marqués auDeploiement), ou en partie par
// « Poser » dans la fiche du joueur. Pose libre (le texte de la carte fait foi), mais un terrain solide
// (Impassable) ne chevauche ni figurine ni décor solide (solidHit, decors-regles.js). Déplaçables et
// orientables pendant la mise en place ; ceux qui sont sur la table au début de la partie deviennent
// fixes (d.fixe), ceux posés en cours de partie restent libres. bandIdx = rang dans band.terrains.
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

// Invocation (« Poser », fiche du joueur) : la première figurine de cette invocation qui attend dans
// la réserve est posée au centre de la vue (2 activations, PV pleins), à déplacer ensuite ; sans figurine
// en réserve (partie enregistrée avant la v31), une nouvelle est créée tant que le maximum n'est pas atteint
function summonBase(key, idx) {
  const inv = (bandOf(key)?.invocations || [])[idx];
  if (!inv || netLocked()) return;
  if (pending) { flashConfirm(); return; }
  const r = svg.getBoundingClientRect();
  const w = toWorld({ x: r.width / 2, y: r.height / 2 });
  const c = clampDecor(w.x, w.y);
  const listKey = listOfPlayer(key), angle = sideOf(key) === 'j2' ? 180 : 0;
  const mine = bases.filter(o => o.list === listKey && o.invoque && o.invIdx === idx);
  let b = mine.filter(o => o.reserve).sort(bySrc)[0];
  if (b) {
    b.reserve = false; b.x = c.x; b.y = c.y; b.angle = angle;
    b.zone.style.display = '';
    placeBase(b);
    layoutReserve();
  } else {
    if (mine.length >= inv.max) return;
    b = createSummonBase(inv, idx, mine.length, listKey, key, c.x, c.y, { angle });
  }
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
  settleSolid(d);
  refreshDecorWarnings();
  selectDecor(d);
  renderTracker();
  renderMeasure();
}
