// Règles de placement des décors (écarts, zones interdites), place valide la plus proche, glisser d'un décor.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Pas de superposition des décors Difficult ----------------------------
// Emprise réelle d'un décor en polygone convexe (rond : 24-gone circonscrit, légèrement prudent)
function decorPoly(d) {
  if (d.forme === 'rond') {
    const loc = [];
    arcPoints(loc, 0, 0, d.diametre / 2, 0, 2 * Math.PI, 24);
    return makePoly(loc, d.x, d.y, 0);
  }
  const hw = d.largeur / 2, hh = d.profondeur / 2;
  return makePoly([{ x: -hw, y: -hh }, { x: hw, y: -hh }, { x: hw, y: hh }, { x: -hw, y: hh }],
    d.x, d.y, d.angle);
}

// Deux polygones convexes se chevauchent-ils ? (axes séparateurs ; se toucher est permis)
function polysOverlap(A, B) {
  for (const P of [A, B]) {
    for (const n of P.nrm) {
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const v of A.pts) { const t = n.x * v.x + n.y * v.y; a0 = Math.min(a0, t); a1 = Math.max(a1, t); }
      for (const v of B.pts) { const t = n.x * v.x + n.y * v.y; b0 = Math.min(b0, t); b1 = Math.max(b1, t); }
      if (a1 <= b0 + 1e-6 || b1 <= a0 + 1e-6) return false;
    }
  }
  return true;
}

// ---- Règles de placement des décors ----------------------------------------
//  - Tous les décors sont à au moins DECOR_GAP pouces les uns des autres (bord à bord).
//  - Décors restreints (Impassable, ou marqués `restreint: true` dans decors.js : murs, Void
//    Rifts… où une figurine ne peut pas finir son mouvement) : interdits dans une zone de
//    scénario (ou de déploiement, quand il y en aura) et à moins de DECOR_GAP pouces d'un objectif.
// Les objectifs de scénario ne comptent pas comme des « décors » pour la première règle.
const DECOR_GAP = 3;
const isRestricted = d => d.passage === 'Impassable' || d.restreint === true;

// Distance bord à bord entre deux polygones convexes (0 s'ils se chevauchent)
function polyDistance(A, B) {
  if (polysOverlap(A, B)) return 0;
  let m = Infinity;
  for (const [P, Q] of [[A, B], [B, A]]) {
    for (const v of P.pts) {
      for (let i = 0; i < Q.pts.length; i++) {
        m = Math.min(m, segPointDist(Q.pts[i], Q.pts[(i + 1) % Q.pts.length], v));
      }
    }
  }
  return m;
}

// Distance d'un point au polygone convexe P (0 si le point est dedans)
function pointPolyDistance(p, P) {
  if (insideShape(p, P, 0)) return 0;
  let m = Infinity;
  for (let i = 0; i < P.pts.length; i++) m = Math.min(m, segPointDist(P.pts[i], P.pts[(i + 1) % P.pts.length], p));
  return m;
}

// Liste des règles de placement que le décor d enfreint (vide = placement valide)
function decorViolations(d) {
  if (d.objectif || d.bande) return []; // terrains de bande : pas de règles de pose
  const out = [], P = decorPoly(d);
  const near = decors.find(o => o !== d && !o.objectif && !o.bande && polyDistance(P, decorPoly(o)) < DECOR_GAP - 1e-6);
  if (near) out.push(`à moins de ${DECOR_GAP}" du décor « ${near.nom} »`);
  const solid = d.impassable && tableDecors().find(o => o.bande && o.impassable && polysOverlap(P, decorPoly(o)));
  if (solid) out.push(`sur le terrain de bande « ${solid.nom} »`);
  if (isRestricted(d)) {
    const obj = decors.find(o => o.objectif && polyDistance(P, decorPoly(o)) < DECOR_GAP - 1e-6);
    if (obj) out.push(`décor restreint à moins de ${DECOR_GAP}" de l'${obj.nom.toLowerCase()}`);
    if (scenarioZones.some(z => pointPolyDistance(z, P) < z.r - 1e-6)) {
      out.push('décor restreint dans une zone de scénario');
    }
    if (deployPolys().some(R => polysOverlap(P, R))) {
      out.push('décor restreint dans une zone de déploiement');
    }
  }
  return out;
}

// ---- Terrains de bande solides (Impassable) -----------------------------------------------------
// Un terrain de bande solide ne peut pas chevaucher une figurine de la table ni un autre décor solide
// (objectifs compris) ; le contact est permis. Les terrains franchissables se posent librement.
// Nom de ce que d chevauche à la place at ({ x, y }, par défaut la sienne), ou null
function solidHit(d, at) {
  if (!d.bande || !d.impassable) return null;
  const g = at ? { ...d, x: at.x, y: at.y } : d, P = decorPoly(g), rond = g.forme === 'rond', e = 1e-6;
  const b = onTable().find(o => (rond ? Math.hypot(o.x - g.x, o.y - g.y) < o.r + g.diametre / 2 - e : pointPolyDistance(o, P) < o.r - e));
  if (b) return b.name || 'une figurine';
  const o = tableDecors().find(o => o !== d && o.impassable && (rond && o.forme === 'rond'
    ? Math.hypot(o.x - g.x, o.y - g.y) < (o.diametre + g.diametre) / 2 - e
    : polysOverlap(P, decorPoly(o))));
  return o ? o.nom : null;
}
// Place libre la plus proche de p pour le terrain solide d, jusqu'au contact de ce qui la gêne (null : aucune)
function solidSpot(d, p) {
  const c = clampDecor(p.x, p.y);
  if (!solidHit(d, c)) return c;
  for (let rad = 0.1; rad <= BOARD_SIZE; rad += 0.1) {
    for (let k = 0; k < 72; k++) {
      const a = (2 * Math.PI * k) / 72, q = { x: c.x + rad * Math.cos(a), y: c.y + rad * Math.sin(a) };
      if (q.x < 0 || q.y < 0 || q.x > BOARD_SIZE || q.y > BOARD_SIZE || solidHit(d, q)) continue;
      let lo = 0, hi = 1; // au plus près de c, le long du segment
      const at = t => ({ x: c.x + (q.x - c.x) * t, y: c.y + (q.y - c.y) * t });
      for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if (solidHit(d, at(m))) lo = m; else hi = m; }
      return at(hi);
    }
  }
  return null;
}
// Terrain solide posé sur un obstacle : décalé vers la place libre la plus proche. Faux s'il n'y en a aucune
function settleSolid(d) {
  if (!solidHit(d)) return true;
  const q = solidSpot(d, d);
  if (q) { d.x = q.x; d.y = q.y; placeDecor(d); }
  return !!q;
}
// Terrain posé au déploiement : fixe dès que la partie commence (ceux posés en partie restent libres)
const terrainFixe = d => d.bande === true && d.fixe === true && phase === 'jeu';

// ---- Conditions de pose des terrains de bande (Ticket 9) ---------------------------------------
// Seules les conditions écrites sur la carte (js/commun/terrains-regles.js) ; non respectées : simple
// avertissement (contour rouge, infobulle, ⚠ dans la fiche du joueur), jamais bloquant.
// Position par rapport à la ligne centrale : > 0 du côté du joueur 1 (bas / coin bas-gauche)
const centreSide = p => (deploySelect.value === 'baseline' ? p.y - BOARD_SIZE / 2 : (p.y - p.x) / Math.SQRT2);
const bandRules = d => (d.bande ? window.TerrainRegles.regles(d.texte) : []);
const rectDist = (v, [x0, y0, x1, y1]) => Math.hypot(Math.max(x0 - v.x, 0, v.x - x1), Math.max(y0 - v.y, 0, v.y - y1));
// Conditions non respectées par le terrain de bande d (libellés) ; at = { x, y } : essai à une autre place
function bandTerrainIssues(d, at) {
  if (!d.bande || (d.reserve && !at)) return [];
  const rules = bandRules(d);
  if (!rules.length) return [];
  const g = at ? { ...d, ...at } : d, P = decorPoly(g), pts = P.pts, B = BOARD_SIZE, e = 1e-6;
  const others = () => tableDecors().filter(o => o !== d);
  const out = [];
  for (const r of rules) {
    let ok = true;
    if (r.type === 'centre') {
      const s = pts.map(centreSide), lo = Math.min(...s), hi = Math.max(...s);
      ok = (lo > 0 ? lo : hi < 0 ? -hi : 0) <= r.n + e;
    } else if (r.type === 'bord') ok = pts.every(v => Math.min(v.x, v.y, B - v.x, B - v.y) >= r.n - e);
    else if (r.type === 'moitie') { const k = sideOf(d.owner) === 'j1' ? 1 : -1; ok = pts.every(v => k * centreSide(v) >= -e); }
    else if (r.type === 'deploiement') { const R = deployRects(d.owner); ok = pts.every(v => Math.min(...R.map(x => rectDist(v, x))) <= r.n + e); }
    else if (r.type === 'zoneNon') ok = !scenarioZones.some(z => pointPolyDistance(z, P) < z.r - e);
    else if (r.type === 'zonePasEntier') ok = !scenarioZones.some(z => pts.every(v => Math.hypot(v.x - z.x, v.y - z.y) <= z.r + e));
    else if (r.type === 'zoneSeul') ok = scenarioZones.some(z => pointPolyDistance(z, P) <= z.r + e); // le bord qui touche suffit (26/12/2026)
    else if (r.type === 'pasImpassable') ok = !others().some(o => o.passage === 'Impassable' && polysOverlap(P, decorPoly(o)));
    else if (r.type === 'ecart') ok = !others().some(o => !o.objectif && polyDistance(P, decorPoly(o)) < r.n - e);
    else if (r.type === 'max') ok = tableDecors().filter(o => o.bande && o.nom === d.nom).length <= r.n;
    if (!ok) out.push(window.TerrainRegles.libelle(r));
  }
  return out;
}
// Zone écrite sur la carte d'un terrain de bande, affichée pendant qu'on le glisse (cases de 0,5", dans la
// couleur du joueur) : ligne centrale et zones de scénario à toucher, moitié de table, zone de déploiement
// et bords à respecter par tout le terrain (Ticket 4 du 26/12/2026 : la zone de la carte, plus les places
// possibles du centre). Les conditions sans zone (écart, chevauchement, nombre) ne sont pas dessinées.
const AREA_RULES = ['centre', 'bord', 'moitie', 'deploiement', 'zoneNon', 'zoneSeul'];
function bandZoneAt(d, rules, p) {
  const B = BOARD_SIZE;
  return rules.every(r => {
    if (r.type === 'centre') return Math.abs(centreSide(p)) <= r.n;
    if (r.type === 'bord') return Math.min(p.x, p.y, B - p.x, B - p.y) >= r.n;
    if (r.type === 'moitie') return (sideOf(d.owner) === 'j1' ? 1 : -1) * centreSide(p) >= 0;
    if (r.type === 'deploiement') return Math.min(...deployRects(d.owner).map(x => rectDist(p, x))) <= r.n;
    if (r.type === 'zoneNon') return !scenarioZones.some(z => Math.hypot(p.x - z.x, p.y - z.y) < z.r);
    if (r.type === 'zoneSeul') return scenarioZones.some(z => Math.hypot(p.x - z.x, p.y - z.y) <= z.r);
    return true;
  });
}
function drawBandAllowed(d) {
  document.getElementById('bandAllowed')?.remove();
  const rules = d ? bandRules(d).filter(r => AREA_RULES.includes(r.type)) : [];
  if (!rules.length) return;
  const g = el('g', { id: 'bandAllowed', 'pointer-events': 'none' }, landingLayer);
  const S = 0.5, n = Math.round(BOARD_SIZE / S), col = playerColor(d.owner);
  const okAt = (x, y) => bandZoneAt(d, rules, { x, y });
  for (let j = 0; j < n; j++) {
    let start = -1;
    for (let i = 0; i <= n; i++) {
      const ok = i < n && okAt((i + 0.5) * S, (j + 0.5) * S);
      if (ok && start < 0) start = i;
      if (!ok && start >= 0) {
        el('rect', { x: start * S, y: j * S, width: (i - start) * S, height: S, fill: col, 'fill-opacity': 0.22 }, g);
        start = -1;
      }
    }
  }
}

// Décors posés avant le choix d'un scénario (ou chargés) qui ne respectent pas les règles :
// signalés en rouge, sans être déplacés ; terrains de bande : conditions de leur carte
function refreshDecorWarnings() {
  for (const d of decors) d.g.classList.toggle('invalid', decorViolations(d).length > 0 || bandTerrainIssues(d).length > 0);
  renderForbidden();
}

// Zones interdites aux décors restreints, affichées tant que les décors ne sont pas verrouillés
// (phase d'installation de la table) : 3" autour de chaque objectif, et les zones de scénario.
function renderForbidden() {
  const layer = document.getElementById('forbidLayer');
  layer.replaceChildren();
  if (decorLock.checked) return;
  const ring = (cx, cy, r) => {
    el('circle', { cx, cy, r, fill: 'url(#forbidHatch)', stroke: '#ff3b30', 'stroke-opacity': 0.8,
      'stroke-width': 1.5, 'stroke-dasharray': '3 3', 'vector-effect': 'non-scaling-stroke' }, layer);
  };
  for (const d of decors) if (d.objectif) ring(d.x, d.y, d.diametre / 2 + DECOR_GAP);
  for (const z of scenarioZones) ring(z.x, z.y, z.r);
  for (const p of ['j1', 'j2']) {
    for (const [x0, y0, x1, y1] of deployRects(p)) {
      el('rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: 'url(#forbidHatch)' }, layer);
    }
  }
}

// Place valide la plus proche de p pour le décor d (orientation actuelle), en spirale ;
// d est laissé à sa position d'origine. Renvoie { x, y } ou null s'il n'y en a aucune.
function nearestValidSpot(d, p, maxR = BOARD_SIZE) {
  const keep = { x: d.x, y: d.y };
  let found = null;
  const tryAt = q => { d.x = q.x; d.y = q.y; if (!decorViolations(d).length) found = { x: q.x, y: q.y }; };
  tryAt(clampDecor(p.x, p.y));
  for (let rad = 0.5; rad <= maxR && !found; rad += 0.5) {
    for (let k = 0; k < 24 && !found; k++) {
      const a = (2 * Math.PI * k) / 24;
      tryAt(clampDecor(p.x + rad * Math.cos(a), p.y + rad * Math.sin(a)));
    }
  }
  d.x = keep.x; d.y = keep.y;
  return found;
}

function placeFromCatalog() {
  const src = decorCatalogList[decorCatalog.value];
  if (!src) return;
  if (pending) { flashConfirm(); return; }
  if (decorCount(src.nom) >= src.max) {
    alert(`Pool de décors limité : ${src.max} « ${src.nom} » au maximum sur la table.`);
    return;
  }
  if (decorLock.checked) { decorLock.checked = false; applyDecorLock(); }
  const r = svg.getBoundingClientRect();
  const c = toWorld({ x: r.width / 2, y: r.height / 2 });
  const p = clampDecor(c.x, c.y);
  const d = createDecor(src, p.x, p.y);
  // Règles de placement non respectées au centre de la vue : place valide la plus proche
  if (decorViolations(d).length) {
    const spot = nearestValidSpot(d, p);
    if (!spot) {
      removeDecor(d);
      alert(`Pas de place libre pour ce décor : les décors doivent être à au moins ${DECOR_GAP}" les uns `
        + `des autres, et un décor restreint ne peut être ni dans une zone ni à moins de ${DECOR_GAP}" d'un objectif.`);
      return;
    }
    d.x = spot.x; d.y = spot.y;
    placeDecor(d);
  }
  selectDecor(d);
  refreshDecorWarnings();
}

function applyDecorLock() {
  for (const d of decors) d.g.classList.toggle('locked', d.bande ? terrainFixe(d) : decorLock.checked);
  if (decorLock.checked && !(selectedDecor && selectedDecor.bande)) selectDecor(null);
  renderForbidden();
}

function startDecorPointer(e, d) {
  // Partie en ligne sans la main : le glisser déplace la vue ; un simple clic sur un terrain de bande
  // affiche sa carte
  if (netLocked()) { if (e.button === 0 && d.bande) lockedClickDecor = d; return; }
  if (terrainFixe(d)) { if (e.button === 0) lockedClickDecor = d; return; } // ne bouge plus : clic = sa carte
  if (decorLock.checked && !d.bande) return; // verrouillé : le clic passe au fond (déplacement de la vue) ; terrain de bande : libre
  if (d.objectif) return;        // objectifs de scénario : fixes, gérés dans le panneau Scénario
  if (e.button !== 0 && e.button !== 2) return;
  e.stopPropagation();
  e.preventDefault();
  // Terrain de bande en réserve : ni rotation, et sortie de la réserve seulement au déploiement / en partie
  if (d.reserve && (e.button === 2 || (phase !== 'deploiement' && phase !== 'jeu'))) {
    if (!pending && !drag && !rot) selectDecor(d);
    return;
  }
  // Modifier les décors pendant un déplacement de socle fausserait la mesure en cours
  if (pending || drag || rot) { flashConfirm(); return; }
  selectDecor(d);
  decorLayer.appendChild(d.g); // au premier plan des décors
  hideTooltip();
  const w = toWorld(screenPoint(e));
  // État de départ : position / angle (retour si aucune place valide) et validité initiale
  const from = { x: d.x, y: d.y, angle: d.angle, wasValid: decorViolations(d).length === 0 };
  if (e.button === 0) {
    decorDrag = { d, pointerId: e.pointerId, offX: d.x - w.x, offY: d.y - w.y, from };
    if (d.bande) drawBandAllowed(d); // zone autorisée par la carte
  } else {
    decorRot = { d, pointerId: e.pointerId, startAngle: d.angle,
      startPointer: Math.atan2(w.y - d.y, w.x - d.x) * 180 / Math.PI, from };
  }
  svg.setPointerCapture(e.pointerId);
}

// Silhouette verte de l'emprise du décor à sa place d'atterrissage (ou rien)
let landingCalcAt = 0;
const landingLayer = el('g', { 'pointer-events': 'none' }, world); // au-dessus des décors
function drawLanding(d, spot) {
  document.getElementById('landingGhost')?.remove();
  if (!spot) return;
  const P = decorPoly({ ...d, x: spot.x, y: spot.y });
  el('polygon', { id: 'landingGhost', points: P.pts.map(v => `${v.x},${v.y}`).join(' '), fill: 'rgba(70, 200, 110, 0.15)',
    stroke: '#46c86e', 'stroke-width': 2, 'stroke-dasharray': '6 4', 'vector-effect': 'non-scaling-stroke',
    'pointer-events': 'none' }, landingLayer);
}

// Relâchement : un décor valide au départ et lâché en position interdite va à la place valide
// la plus proche du point de relâchement ; s'il n'y en a aucune, il revient à son point de départ
function endDecorPointer() {
  const st = decorDrag || decorRot;
  decorDrag = null; decorRot = null;
  document.getElementById('landingGhost')?.remove();
  document.getElementById('bandAllowed')?.remove();
  hideTooltip();
  if (!st) return;
  const d = st.d;
  // Terrain de bande : lâché sur la réserve → en réserve ; sinon sur la table (pose libre)
  if (d.bande && st.offX !== undefined && (st.overRes || d.reserve)) {
    const wasReserve = d.reserve;
    d.reserve = !!st.overRes;
    if (!d.reserve && !settleSolid(d)) d.reserve = true; // terrain solide, aucune place libre
    if (d.reserve || wasReserve) layoutReserve();
    refreshDecorWarnings();
    renderTracker();
    renderMeasure();
    return;
  }
  if (st.from.wasValid && decorViolations(d).length) {
    const spot = nearestValidSpot(d, d);
    if (spot) { d.x = spot.x; d.y = spot.y; }
    else { d.x = st.from.x; d.y = st.from.y; d.angle = st.from.angle; }
    placeDecor(d);
  }
  if (!settleSolid(d)) { d.x = st.from.x; d.y = st.from.y; d.angle = st.from.angle; placeDecor(d); }
  refreshDecorWarnings();
  if (d.bande) renderTracker(); // ⚠ de la fiche du joueur
}

function moveDecorPointer(e) {
  const w = toWorld(screenPoint(e));
  const st = decorDrag || decorRot, d = st.d;
  if (decorDrag) {
    // Terrain de bande au-dessus de la réserve de son joueur : il suit le pointeur (retour en réserve)
    const [rx0, ry0, rx1, ry1] = d.bande ? reserveRect(d.owner) : [0, 0, 0, 0];
    decorDrag.overRes = d.bande && w.x >= rx0 && w.x <= rx1 && w.y >= ry0 && w.y <= ry1;
    const p = decorDrag.overRes ? { x: w.x + decorDrag.offX, y: w.y + decorDrag.offY }
      : clampDecor(w.x + decorDrag.offX, w.y + decorDrag.offY);
    d.x = p.x; d.y = p.y;
  } else {
    let a = decorRot.startAngle + (Math.atan2(w.y - d.y, w.x - d.x) * 180 / Math.PI - decorRot.startPointer);
    if (e.shiftKey) a = Math.round(a / 10) * 10;
    d.angle = ((a % 360) + 360) % 360;
  }
  // Le décor suit librement la souris (il peut traverser les zones interdites) ; les règles
  // s'appliquent au relâchement. En position interdite : contour rouge, explication et
  // silhouette verte de la place valide la plus proche (calcul limité à ~10 fois par seconde).
  placeDecor(d);
  refreshDecorWarnings();
  const bad = decorViolations(d), hit = decorDrag && decorDrag.overRes ? null : solidHit(d);
  if (hit) {
    // Terrain de bande solide au-dessus d'un obstacle : silhouette verte de la place libre la plus proche
    tooltip.textContent = `Place occupée : ${hit} (relâcher = place verte)`;
    tooltip.classList.add('visible');
    moveTooltip(e);
    drawLanding(d, solidSpot(d, d));
  } else if (bad.length && st.from.wasValid) {
    tooltip.textContent = `Interdit : ${bad.join(', ')} (relâcher = place verte)`;
    tooltip.classList.add('visible');
    moveTooltip(e);
    const now = performance.now();
    if (now - landingCalcAt > 100) { landingCalcAt = now; drawLanding(d, nearestValidSpot(d, d)); }
  } else if (d.bande && !(decorDrag && decorDrag.overRes) && bandTerrainIssues(d).length) {
    // Terrain de bande : avertissement seulement (pose libre)
    tooltip.textContent = `⚠ Pose : ${bandTerrainIssues(d).join(', ')}`;
    tooltip.classList.add('visible');
    moveTooltip(e);
    drawLanding(d, null);
  } else {
    if (!hovered) tooltip.classList.remove('visible');
    drawLanding(d, null);
  }
}

function showDecorTooltip(d, e) {
  if (decorDrag || decorRot) return;
  hovered = d;
  const bad = [...decorViolations(d), ...bandTerrainIssues(d)];
  tooltip.textContent = `${d.nom} ${decorTraits(d)} — ${decorDims(d)}`
    + (isRestricted(d) && !d.objectif ? ' — restreint' : '')
    + (d.objectif ? ` — ${alignLabel(d.align)}` : '')
    + (d.bande ? ` — terrain de bande (${playerName(d.owner)})${d.destructible ? ' [Destructible]' : ''}` : '')
    + (d.texte ? ` — ${d.texte.length > 220 ? d.texte.slice(0, 220) + '…' : d.texte}` : '')
    + (bad.length ? ` — ⚠ ${bad.join(', ')}` : '');
  tooltip.classList.add('visible');
  moveTooltip(e);
}
