// Tir : distance, ligne de vue, couvert ; dessin de la mesure de mouvement (portée, trajets, totaux).
// Fichier de l'application index.html, chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Tir : ligne de vue (LdV), distance et couvert ----------------------------
// Mode « Tir » : comme une marche, et le modèle sélectionné affiche vers chaque ennemi :
//  - la DISTANCE de tir : à vol d'oiseau, bord à bord, sur l'axe des centres (exacte), sans tenir
//    compte des obstacles (figurines, décors, Impassable) ;
//  - la LIGNE DE VUE (oui / non) et le couvert, calculés séparément :
//    - La cible doit être dans l'arc avant du tireur (demi-plan devant son centre), 360° si Aware.
//    - Bloquent : les autres modèles et les décors Blocking, sauf s'ils sont plus petits que la cible
//      ou que le tireur ; un tireur sur un décor Enhancing ignore aussi ce qui est plus petit que ce décor.
//    - Couvert (décors seulement, jamais les figurines) : cible à 1" ou moins d'un décor Obscuring
//      traversé par une ligne de vue vers son socle, d'un décor Blocking qui en cache une partie (une
//      autre ligne restant dégagée), ou d'un décor Blocking trop petit pour bloquer la vue (haie basse,
//      muret Tiny, ou ignoré grâce à Enhancing) traversé par une ligne de vue.
// Ligne de vue et couvert par échantillonnage du bord des deux socles.
const SIZE_RANK = { Zero: 0, Tiny: 1, Small: 2, Medium: 3, Large: 4, Huge: 5 };
const LOS_SAMPLES = 48;
const COVER_RANGE = 1;
const baseSize = b => SIZE_RANK[BASE_SIZES[b.sizeMm]] ?? 2;
const decorSize = d => SIZE_RANK[d.taille] ?? 0;
const isShootMode = () => moveTypeSelect.value === 'tir';

const rimPoints = (b, n) => Array.from({ length: n }, (_, i) => {
  const a = (2 * Math.PI * i) / n;
  return { x: b.x + b.r * Math.cos(a), y: b.y + b.r * Math.sin(a) };
});

// Le point p est-il dans l'arc avant du tireur s ?
function inFacing(s, p) {
  if (s.aware) return true;
  const a = s.angle * Math.PI / 180, fx = Math.sin(a), fy = -Math.cos(a); // 0° = avant vers le haut
  return (p.x - s.x) * fx + (p.y - s.y) * fy >= -1e-9;
}

// Décor Enhancing sous le centre du tireur (le plus grand), ou null
function enhancingUnder(s) {
  let best = null;
  for (const d of tableDecors()) {
    if (d.visibilite !== 'Enhancing' || !insideShape(s, decorPoly(d), 0)) continue;
    if (!best || decorSize(d) > decorSize(best)) best = d;
  }
  return best;
}

// Obstacles de LdV entre le tireur s et la cible t : { kind: 'base', b } ou { kind: 'decor', d, P }
function losBlockers(s, t) {
  // Ignoré s'il est plus petit que la cible OU que le tireur, donc plus petit que le plus grand des deux
  const lim = Math.max(baseSize(s), baseSize(t));
  const high = enhancingUnder(s);
  const ignore = size => size < lim || (high && size < decorSize(high));
  const out = [];
  for (const o of onTable()) {
    if (o === s || o === t || ignore(baseSize(o))) continue;
    out.push({ kind: 'base', b: o });
  }
  for (const d of tableDecors()) {
    if (d.visibilite !== 'Blocking' || ignore(decorSize(d))) continue;
    out.push({ kind: 'decor', d, P: decorPoly(d) });
  }
  return out;
}

// Décors Blocking ignorés pour la ligne de vue (trop petits) : ils donnent quand même un couvert
function lowBlockingDecors(s, t) {
  const lim = Math.max(baseSize(s), baseSize(t));
  const high = enhancingUnder(s);
  return tableDecors().filter(d => d.visibilite === 'Blocking'
    && (decorSize(d) < lim || (high && decorSize(d) < decorSize(high))));
}

const blockedBy = (p, q, k) => k.kind === 'base'
  ? segPointDist(p, q, k.b) < k.b.r - 1e-3
  : segHits(p, q, k.P);

// Résultat par ennemi : { target, visible, a, b, dist, cover }
function computeShots(s) {
  const from = rimPoints(s, LOS_SAMPLES);
  const obscuring = tableDecors().filter(d => d.visibilite === 'Obscuring').map(d => ({ d, P: decorPoly(d) }));
  return onTable().filter(t => t.list !== s.list).map(t => {
    // Distance de tir : à vol d'oiseau, bord à bord (segment le plus court entre les deux socles)
    const cd = Math.hypot(t.x - s.x, t.y - s.y) || 1e-9;
    const ux = (t.x - s.x) / cd, uy = (t.y - s.y) / cd;
    const direct = { a: { x: s.x + ux * s.r, y: s.y + uy * s.r }, b: { x: t.x - ux * t.r, y: t.y - uy * t.r },
      dist: Math.max(0, cd - s.r - t.r) };
    const to = rimPoints(t, LOS_SAMPLES).filter(p => inFacing(s, p));
    const blockers = losBlockers(s, t);
    // Décors Blocking trop petits pour bloquer la vue : donnent quand même un couvert
    const lowCover = lowBlockingDecors(s, t).map(d => ({ d, P: decorPoly(d) }));
    const near = P => pointPolyDistance(t, P) - t.r <= COVER_RANGE + 1e-6;
    const pairs = [];
    for (const p of from) for (const q of to) pairs.push({ p, q, d: Math.hypot(q.x - p.x, q.y - p.y) });
    pairs.sort((u, v) => u.d - v.d);
    // Ligne de vue la plus courte
    let best = null;
    for (const pr of pairs) {
      if (!blockers.some(k => blockedBy(pr.p, pr.q, k))) { best = pr; break; }
    }
    if (!best) return { target: t, visible: false, ...direct, cover: false };
    // Couvert : lignes vers le socle de la cible (sous-échantillon des paires)
    let cover = false;
    const step = Math.max(1, Math.floor(pairs.length / 600));
    for (let i = 0; i < pairs.length && !cover; i += step) {
      const { p, q } = pairs[i];
      const hit = blockers.filter(k => blockedBy(p, q, k));
      if (hit.length) {
        // Ligne coupée par un décor Blocking proche de la cible (alors qu'une autre ligne est dégagée)
        cover = hit.every(k => k.kind === 'decor') && hit.some(k => near(k.P));
      } else {
        // Ligne dégagée qui traverse un décor Obscuring (ou un Blocking bas) proche de la cible
        cover = obscuring.some(o => segHits(p, q, o.P) && near(o.P)) || lowCover.some(o => segHits(p, q, o.P) && near(o.P));
      }
    }
    return { target: t, visible: true, ...direct, cover };
  });
}

// Le tireur est-il au contact d'un ennemi ou dans sa zone de contrôle ?
function shootForbidden(s) {
  const foes = onTable().filter(o => o.list !== s.list);
  // En déclarant l'action : Agile / Intangible ignorent le BtB, Evasive ignore les ZoC
  if (!s.agile && !s.intangible
    && foes.some(o => Math.hypot(o.x - s.x, o.y - s.y) - o.r - s.r <= CONTACT_TOL)) return 'au contact d\'un ennemi';
  if (!s.evasive && foes.some(o => insideShape(s, zoneShape(o, s.r), 1e-6))) return 'dans la zone de contrôle d\'un ennemi';
  return null;
}

// En ligne sans la main : lignes de tir du tireur sélectionné par le joueur actif (la sélection
// locale ne sert qu'à afficher la carte)
let remoteShooter = null;
function renderShots() {
  const s = netLocked() ? remoteShooter : selected;
  if (!isShootMode() || !s || s.reserve || s.elsewhere || !bases.includes(s)) return;
  if (s === remoteShooter) { // repère du tireur adverse
    el('circle', { cx: s.x, cy: s.y, r: s.r + 0.12, fill: 'none', stroke: '#4fd1ff', 'stroke-width': 2,
      'stroke-dasharray': '4 3', 'vector-effect': 'non-scaling-stroke' }, trailLayer);
  }
  // Un seul trait par cible : la distance de tir (vol d'oiseau) ; sa couleur dit s'il y a une
  // ligne de vue (bleu) ou non (gris)
  for (const r of computeShots(s)) {
    const color = r.visible ? '#4fd1ff' : '#a0a3a8';
    el('line', { x1: r.a.x, y1: r.a.y, x2: r.b.x, y2: r.b.y, stroke: color, 'stroke-width': r.visible ? 2 : 1.5,
      'stroke-opacity': r.visible ? 1 : 0.6, 'stroke-dasharray': r.visible ? '6 4' : '3 4',
      'vector-effect': 'non-scaling-stroke' }, trailLayer);
    // Étiquette vers la cible (les lignes y sont plus écartées qu'au départ du tireur)
    const m = toScreen({ x: r.a.x + (r.b.x - r.a.x) * 0.78, y: r.a.y + (r.b.y - r.a.y) * 0.78 });
    const lbl = el('text', { class: 'measure-text', x: m.x, y: m.y - 8, 'text-anchor': 'middle', fill: color }, overlay);
    lbl.textContent = `${r.dist.toFixed(2)}"` + (r.cover ? ' · couvert' : '') + (r.visible ? '' : ' · pas de LdV');
  }
  const why = shootForbidden(s);
  if (why) {
    const c = toScreen(s);
    const lbl = el('text', { class: 'measure-text', x: c.x, y: c.y - s.r * view.scale - 28,
      'text-anchor': 'middle', fill: '#ff7a70' }, overlay);
    lbl.textContent = `Tir impossible : ${why}`;
  }
}

// Portée maximale selon le type de mouvement choisi (marche ×1, course ×1,5, charge ×2)
// Move : distance choisie (indépendante du déplacement du modèle)
const maxMove = b => isMoveAction() ? Number(moveDistSelect.value) : b.move * MOVE_TYPES[moveTypeSelect.value];
const fmtInch = v => (Math.round(v * 100) / 100).toString();

// Cercle de portée autour de c : portée restante du centre + rayon du socle,
// c.-à-d. la limite que peut atteindre le bord du socle
function drawRange(layer, base, c, range) {
  if (!(range > 1e-6)) return;
  el('circle', { cx: c.x, cy: c.y, r: range + base.r, fill: 'rgba(255, 213, 74, 0.08)', stroke: '#ffd54a',
    'stroke-width': 1.5, 'stroke-dasharray': '8 5', 'vector-effect': 'non-scaling-stroke' }, layer);
}

// Dessine : fantôme du socle au départ, segment départ→centre, distance en pouces.
// Placement : zone autorisée = tout ce qui est à moins de la distance de placement du socle
// d'origine (cercle de rayon r + distance) ; le nouveau socle doit la toucher.
function renderPlacement(layer, base, start, end) {
  lastMove.blocked = false;
  const D = placeDistance();
  el('circle', { cx: start.x, cy: start.y, r: base.r + D, fill: 'rgba(79, 209, 255, 0.10)',
    stroke: '#4fd1ff', 'stroke-width': 1.5, 'stroke-dasharray': '8 5',
    'vector-effect': 'non-scaling-stroke' }, layer);
  el('circle', { cx: start.x, cy: start.y, r: base.r, fill: 'none', stroke: '#fff',
    'stroke-opacity': 0.6, 'stroke-width': 1.5, 'stroke-dasharray': '5 4',
    'vector-effect': 'non-scaling-stroke' }, trailLayer);
  const dc = Math.hypot(end.x - start.x, end.y - start.y);
  if (dc > 1e-6) {
    // Segment entre les points les plus proches des deux socles (l'écart mesuré)
    const ux = (end.x - start.x) / dc, uy = (end.y - start.y) / dc;
    const gap = placementGap(base, start, end);
    if (gap > 1e-6) {
      el('line', { x1: start.x + ux * base.r, y1: start.y + uy * base.r,
        x2: end.x - ux * base.r, y2: end.y - uy * base.r, stroke: '#4fd1ff', 'stroke-width': 2,
        'vector-effect': 'non-scaling-stroke' }, trailLayer);
    }
  }
  const c = toScreen(end);
  const t = el('text', { class: 'measure-text', x: c.x, y: c.y + base.r * view.scale + 18,
    'text-anchor': 'middle', fill: '#4fd1ff' }, overlay);
  t.textContent = `Placement : ${placementGap(base, start, end).toFixed(2)}" / ${D}"`;
  updateStepButton();
}

function renderMeasure() {
  trailLayer.replaceChildren();
  overlay.replaceChildren();
  if (rot) {
    const b = rot.base;
    const c = toScreen(b);
    let delta = ((b.angle - rot.startAngle) % 360 + 540) % 360 - 180; // dans ]-180, 180]
    const t = el('text', { class: 'measure-text', x: c.x, y: c.y - b.r * view.scale - 10,
      'text-anchor': 'middle' }, overlay);
    t.textContent = `${Math.round(b.angle)}° (${delta >= 0 ? '+' : ''}${Math.round(delta)}°)`;
  }
  renderShots();
  // Arrivée par Flank : bord autorisé surligné, pas de mesure ni de portée
  if (selected && selected.arriving) {
    const e = edgeById(selected.flankEdge);
    for (const g of e ? e.segs : []) {
      el('line', { x1: g.x0, y1: g.y0, x2: g.x1, y2: g.y1, stroke: '#c9a0ff', 'stroke-width': 8,
        'stroke-opacity': 0.8, 'vector-effect': 'non-scaling-stroke' }, trailLayer);
    }
    // Étiquette côté intérieur de la table (sinon elle sortirait de l'écran au bord)
    const seg = e && (e.segs[selected.flankSeg] || e.segs[0]);
    const c = toScreen(selected), off = selected.r * view.scale + 10, inw = seg ? seg.inward : { x: 0, y: 0 };
    const t = el('text', { class: 'measure-text', x: c.x + inw.x * off, y: c.y + (inw.y ? inw.y * (off + 8) : 5),
      'text-anchor': inw.x > 0 ? 'start' : inw.x < 0 ? 'end' : 'middle', fill: '#c9a0ff' }, overlay);
    t.textContent = 'Arrivée par Flank : glisser le long du bord';
    if (lastMove) { lastMove.blocked = false; updateStepButton(); }
    return;
  }
  if (!lastMove) return;
  const { base, start, waypoints, end, path } = lastMove;
  const rangeLayer = el('g', {}, trailLayer); // sous les tracés
  if (isPlacement()) { renderPlacement(rangeLayer, base, start, end); return; }
  if (path < 1e-6) { drawRange(rangeLayer, base, start, maxMove(base)); return; }

  // Origine → étapes intermédiaires → position actuelle ; une distance par étape
  const pts = [start, ...waypoints, end];
  let total = 0;
  let doneBefore = 0; // coût des étapes déjà fixées (avant l'étape en cours)
  let idealAll = false; // le mouvement passe-t-il sur un décor Ideal ?
  pts.slice(0, -1).forEach((p, i) => {
    el('circle', { cx: p.x, cy: p.y, r: base.r, fill: 'none', stroke: '#fff',
      'stroke-opacity': i === 0 ? 0.6 : 0.4, 'stroke-width': 1.5, 'stroke-dasharray': '5 4',
      'vector-effect': 'non-scaling-stroke' }, trailLayer);
    el('circle', { cx: p.x, cy: p.y, r: 3 / view.scale, fill: '#fff' }, trailLayer);
  });
  lastMove.blocked = false;
  for (let i = 0; i < pts.length - 1; i++) {
    const p = pts[i], q = pts[i + 1];
    if (i === pts.length - 2) doneBefore = total;
    if (Math.hypot(q.x - p.x, q.y - p.y) < 1e-6) continue;
    // Distance minimale de l'étape : ligne droite, ou contournement des obstacles
    const sp = shortestPath(base, p, q);
    if (!sp) {
      // Aucun chemin possible (socle enfermé) : on bloque la validation
      lastMove.blocked = true;
      el('line', { x1: p.x, y1: p.y, x2: q.x, y2: q.y, stroke: '#ff4d40', 'stroke-width': 2,
        'stroke-dasharray': '6 4', 'vector-effect': 'non-scaling-stroke' }, trailLayer);
      const a = toScreen(p), b = toScreen(q);
      const t = el('text', { class: 'measure-text', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 10,
        'text-anchor': 'middle', fill: '#ff7a70' }, overlay);
      t.textContent = 'passage impossible';
      continue;
    }
    total += sp.length;
    idealAll = idealAll || sp.ideal;
    el('polyline', { points: sp.points.map(v => `${v.x},${v.y}`).join(' '), fill: 'none',
      stroke: '#fff', 'stroke-width': 2, 'stroke-linejoin': 'round',
      'vector-effect': 'non-scaling-stroke' }, trailLayer);
    // Étiquette en coordonnées écran (taille de texte constante quel que soit le zoom)
    const m = toScreen(pointAlong(sp.points, sp.dist / 2));
    const t = el('text', { class: 'measure-text', x: m.x, y: m.y - 10, 'text-anchor': 'middle' }, overlay);
    // Coût de l'étape ; en terrain difficile, détail : distance réelle + pouces comptés double
    t.textContent = sp.extra > 0.005
      ? `${sp.length.toFixed(2)}" (${sp.dist.toFixed(2)}" dont ${sp.extra.toFixed(2)}" difficile ×2)`
      : `${sp.length.toFixed(2)}"`;
  }
  updateStepButton();
  // Portée restante (avec le bonus Ideal s'il est déjà acquis), centrée sur le départ de l'étape en cours
  const bonusAll = idealBonus(base, idealAll);
  drawRange(rangeLayer, base, pts[pts.length - 2], maxMove(base) + bonusAll - doneBefore);
  if (waypoints.length || maxMove(base)) {
    const c = toScreen(end);
    const max = maxMove(base) + bonusAll;
    const over = maxMove(base) && total > max + 1e-6;
    const t = el('text', { class: 'measure-text', x: c.x, y: c.y + base.r * view.scale + 18,
      'text-anchor': 'middle', fill: over ? '#ff7a70' : '#fff' }, overlay);
    t.textContent = `Total : ${total.toFixed(2)}"`
      + (maxMove(base) ? ` / ${fmtInch(max)}"` : '') + (bonusAll ? ` (dont +${IDEAL_BONUS}" idéal)` : '');
  }
  // Rappel (non bloquant) : quitter le contact socle à socle d'un ennemi demande un Disengage,
  // sauf pour les traits Agile et Intangible (Cloudwalk ne suffit pas)
  const left = meleeLeft(base, start, end);
  if (left.length) {
    const c = toScreen(end);
    const t = el('text', { class: 'measure-text', x: c.x, y: c.y + base.r * view.scale + 36,
      'text-anchor': 'middle', fill: '#ff7a70' }, overlay);
    t.textContent = `Sortie de mêlée (${left.map(e => e.name || BASE_SIZES[e.sizeMm]).join(', ')}) : Disengage requis`;
  }
}

// Ennemis au contact au départ du mouvement et plus au contact à l'arrivée
function meleeLeft(b, start, end) {
  if (b.agile || b.intangible || crossMode() === 'intangible' || isPlacement()) return [];
  const gap = (o, p) => Math.hypot(o.x - p.x, o.y - p.y) - o.r - b.r;
  return onTable().filter(o => o !== b && o.list !== b.list
    && gap(o, start) <= CONTACT_TOL && gap(o, end) > CONTACT_TOL);
}
