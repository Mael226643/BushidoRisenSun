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

// Décors posés avant le choix d'un scénario (ou chargés) qui ne respectent pas les règles :
// signalés en rouge, sans être déplacés
function refreshDecorWarnings() {
  for (const d of decors) d.g.classList.toggle('invalid', decorViolations(d).length > 0);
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
  for (const d of decors) d.g.classList.toggle('locked', decorLock.checked && !d.bande);
  if (decorLock.checked && !(selectedDecor && selectedDecor.bande)) selectDecor(null);
  renderForbidden();
}

function startDecorPointer(e, d) {
  // Partie en ligne sans la main : le glisser déplace la vue ; un simple clic sur un terrain de bande
  // affiche sa carte
  if (netLocked()) { if (e.button === 0 && d.bande) lockedClickDecor = d; return; }
  if (decorLock.checked && !d.bande) return; // verrouillé : le clic passe au fond (déplacement de la vue) ; terrain de bande : toujours libre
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
  hideTooltip();
  if (!st) return;
  const d = st.d;
  // Terrain de bande : lâché sur la réserve → en réserve ; sinon sur la table (pose libre)
  if (d.bande && st.offX !== undefined && (st.overRes || d.reserve)) {
    const wasReserve = d.reserve;
    d.reserve = !!st.overRes;
    if (d.reserve || wasReserve) layoutReserve();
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
  refreshDecorWarnings();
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
  const bad = decorViolations(d);
  if (bad.length && st.from.wasValid) {
    tooltip.textContent = `Interdit : ${bad.join(', ')} (relâcher = place verte)`;
    tooltip.classList.add('visible');
    moveTooltip(e);
    const now = performance.now();
    if (now - landingCalcAt > 100) { landingCalcAt = now; drawLanding(d, nearestValidSpot(d, d)); }
  } else {
    if (!hovered) tooltip.classList.remove('visible');
    drawLanding(d, null);
  }
}

function showDecorTooltip(d, e) {
  if (decorDrag || decorRot) return;
  hovered = d;
  const bad = decorViolations(d);
  tooltip.textContent = `${d.nom} ${decorTraits(d)} — ${decorDims(d)}`
    + (isRestricted(d) && !d.objectif ? ' — restreint' : '')
    + (d.objectif ? ` — ${alignLabel(d.align)}` : '')
    + (d.bande ? ` — terrain de bande (${playerName(d.owner)})${d.destructible ? ' [Destructible]' : ''}` : '')
    + (d.texte ? ` — ${d.texte.length > 220 ? d.texte.slice(0, 220) + '…' : d.texte}` : '')
    + (bad.length ? ` — ⚠ ${bad.join(', ')}` : '');
  tooltip.classList.add('visible');
  moveTooltip(e);
}
