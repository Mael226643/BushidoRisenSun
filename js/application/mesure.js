// Affichage de la mesure d'un mouvement : cercle de portée, trajets et détours, distances par étape,
// total, zone de Placement, sortie de mêlée (renderMeasure).
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// Point situé à la distance s le long d'une ligne brisée
function pointAlong(points, s) {
  for (let i = 0; i < points.length - 1; i++) {
    const p = points[i], q = points[i + 1];
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (s <= d || i === points.length - 2) {
      const k = d > 0 ? Math.min(1, s / d) : 0;
      return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k };
    }
    s -= d;
  }
  return points[0];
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
  updateFaceButton(); // les figurines ont pu bouger : contact pour « Face à face »
  refreshContacts();  // anneaux rouges (réserve, Elsewhere, suppression…)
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
