// Plus court chemin autour des obstacles ; effets des décors sur le mouvement (Difficult, Ideal) ; compteurs PV / Ki / activations.
// Fichier de l'application index.html, chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Plus court chemin de contournement -----------------------------------
// Graphe de visibilité sur les sommets des formes interdites (polygones circonscrits) :
// le chemin obtenu est très légèrement plus long que le vrai minimum, jamais plus court.
// Coût d'un trajet : chaque pouce parcouru par le centre du socle dans un décor Difficult
// compte double. Les arêtes du graphe ont ce coût ; on ajoute aussi les coins des décors
// Difficult comme sommets pour pouvoir les contourner (approximation : le vrai optimum peut
// entrer / sortir d'un décor ailleurs qu'à un coin).
//
// Renvoie { length (coût), dist (longueur réelle), extra (pouces en Difficult), ideal (le
// trajet passe sur un décor Ideal), points }, ou null s'il n'existe aucun chemin.
function shortestPath(b, A, B) {
  // Une forme qui contient déjà le départ ou l'arrivée (socles au contact au départ) est ignorée
  const shapes = shapesFor(b).filter(sh => !insideShape(A, sh) && !insideShape(B, sh));
  const diffs = terrainEffects(b) ? terrainFootprints('Difficult', b.r) : [];
  const ideals = terrainEffects(b) ? terrainFootprints('Ideal', b.r) : [];
  const extraOf = (p, q) => lenInside(p, q, diffs);
  const result = points => {
    let dist = 0, extra = 0, ideal = false;
    for (let i = 0; i < points.length - 1; i++) {
      const p = points[i], q = points[i + 1];
      dist += Math.hypot(q.x - p.x, q.y - p.y);
      extra += extraOf(p, q);
      if (!ideal) ideal = lenInside(p, q, ideals) > 1e-6;
    }
    return { length: dist + extra, dist, extra, ideal, points };
  };
  // Course / Charge : ligne droite uniquement (pas de contournement)
  if (isStraight()) return segClear(A, B, shapes) ? result([A, B]) : null;
  // Ligne droite libre et hors terrain difficile : c'est forcément le minimum
  if (segClear(A, B, shapes) && extraOf(A, B) < 1e-9) return result([A, B]);

  // Sommets candidats : A, B et les sommets des formes, s'ils sont libres et sur le plateau
  const cand = [];
  for (const f of diffs) {
    if (f.kind === 'circle') {
      const Rc = f.R / Math.cos(Math.PI / 16) + 1e-3;
      for (let i = 0; i < 16; i++) {
        const t = (2 * Math.PI * i) / 16;
        cand.push({ x: f.x + Rc * Math.cos(t), y: f.y + Rc * Math.sin(t) });
      }
    } else {
      for (const v of f.pts) {
        const dx = v.x - f.cx, dy = v.y - f.cy, l = Math.hypot(dx, dy) || 1;
        cand.push({ x: v.x + dx / l * 1e-3, y: v.y + dy / l * 1e-3 });
      }
    }
  }
  for (const sh of shapes) {
    if (sh.kind === 'circle') {
      const Rc = sh.R / Math.cos(Math.PI / ARC_SEG) + 1e-4;
      for (let i = 0; i < ARC_SEG; i++) {
        const t = (2 * Math.PI * i) / ARC_SEG;
        cand.push({ x: sh.x + Rc * Math.cos(t), y: sh.y + Rc * Math.sin(t) });
      }
    } else {
      for (const v of sh.pts) {
        const dx = v.x - sh.cx, dy = v.y - sh.cy, l = Math.hypot(dx, dy) || 1;
        cand.push({ x: v.x + dx / l * 1e-4, y: v.y + dy / l * 1e-4 });
      }
    }
  }
  const lo = b.r, hi = BOARD_SIZE - b.r;
  const nodes = [A, B, ...cand.filter(v => v.x >= lo && v.x <= hi && v.y >= lo && v.y <= hi
    && !shapes.some(sh => insideShape(v, sh)))];

  // A* sur le graphe de visibilité (arêtes testées à la demande)
  const n = nodes.length;
  const g = new Float64Array(n).fill(Infinity);
  const prev = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const h = i => Math.hypot(nodes[i].x - B.x, nodes[i].y - B.y);
  g[0] = 0;
  const open = new Set([0]);
  while (open.size) {
    let u = -1, best = Infinity;
    for (const i of open) { const f = g[i] + h(i); if (f < best) { best = f; u = i; } }
    open.delete(u);
    if (u === 1) break;
    closed[u] = 1;
    for (let v = 1; v < n; v++) {
      if (closed[v]) continue;
      const d = Math.hypot(nodes[v].x - nodes[u].x, nodes[v].y - nodes[u].y);
      if (g[u] + d >= g[v]) continue; // le coût est toujours ≥ la longueur
      if (!segClear(nodes[u], nodes[v], shapes)) continue;
      const c = d + extraOf(nodes[u], nodes[v]);
      if (g[u] + c >= g[v]) continue;
      g[v] = g[u] + c;
      prev[v] = u;
      open.add(v);
    }
  }
  if (!isFinite(g[1])) return null;
  const points = [];
  for (let i = 1; i !== -1; i = prev[i]) points.push(nodes[i]);
  return result(points.reverse());
}

// ---- Effets des décors sur le mouvement ------------------------------------
// Difficult : chaque pouce parcouru dedans en coûte 2 (marche, mêlée, course, charge).
// Ideal : traverser le décor pendant une marche, une course ou une charge donne +2" à la
// distance totale (une fois par mouvement). Ni Cloudwalk ni le placement ne sont concernés.
// Un socle est « dans » le décor dès que son socle le chevauche : le centre est alors dans
// l'emprise du décor gonflée du rayon du socle (decorShape(d, r)).
const IDEAL_BONUS = 2;
const IDEAL_TYPES = ['marche', 'course', 'charge', 'tir'];
// Difficult / Ideal ne visent que Walk, Melee, Run et Charge : pas le placement ni l'action Move
const terrainEffects = b => !passesThrough(b) && !isPlacement() && !isMoveAction();

// Emprises des décors posés ayant ce trait de passage, gonflées du rayon rm
const terrainFootprints = (passage, rm) =>
  tableDecors().filter(d => d.passage === passage).map(d => decorShape(d, rm));

// Intervalle [tE, tL] ⊂ [0, 1] du segment p→q à l'intérieur de la forme convexe f (ou null)
function insideInterval(p, q, f) {
  const dx = q.x - p.x, dy = q.y - p.y;
  if (dx * dx + dy * dy < 1e-24) return null;
  let tE = 0, tL = 1;
  if (f.kind === 'circle') {
    const fx = p.x - f.x, fy = p.y - f.y, a = dx * dx + dy * dy;
    const bq = 2 * (fx * dx + fy * dy), c = fx * fx + fy * fy - f.R * f.R;
    const disc = bq * bq - 4 * a * c;
    if (disc <= 0) return null;
    const s = Math.sqrt(disc);
    tE = Math.max(0, (-bq - s) / (2 * a));
    tL = Math.min(1, (-bq + s) / (2 * a));
  } else {
    if (segPointDist(p, q, { x: f.cx, y: f.cy }) > f.br) return null;
    for (let i = 0; i < f.pts.length; i++) {
      const n = f.nrm[i], v = f.pts[i];
      const num = n.x * (p.x - v.x) + n.y * (p.y - v.y), den = n.x * dx + n.y * dy;
      if (Math.abs(den) < 1e-12) { if (num < 0) return null; continue; }
      const t = -num / den;
      if (den > 0) tE = Math.max(tE, t); else tL = Math.min(tL, t);
    }
  }
  return tL > tE ? [tE, tL] : null;
}

// Longueur du segment p→q à l'intérieur d'au moins une des formes (réunion : un passage
// touchant deux décors en même temps n'est compté qu'une fois)
function lenInside(p, q, shapes) {
  const iv = shapes.map(f => insideInterval(p, q, f)).filter(Boolean).sort((a, b) => a[0] - b[0]);
  let total = 0, s = -1, e = -1;
  for (const [a, b] of iv) {
    if (a > e) { total += e - s; s = a; e = b; } else e = Math.max(e, b);
  }
  total += e - s;
  return total * Math.hypot(q.x - p.x, q.y - p.y);
}

// Bonus Ideal du mouvement en cours si l'un des trajets passe sur un décor Ideal
const idealBonus = (b, crossed) =>
  crossed && terrainEffects(b) && IDEAL_TYPES.includes(moveTypeSelect.value) ? IDEAL_BONUS : 0;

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

function removeBase(b) {
  const i = bases.indexOf(b);
  if (i < 0) return;
  bases.splice(i, 1);
  b.g.remove();
  b.zone.remove();
  scheduleNames();
  if (selected === b) selected = null;
  if (pending && pending.base === b) closePending();
  if (hovered === b) hideTooltip();
  if (lastMove && lastMove.base === b) { lastMove = null; renderMeasure(); }
  renderTracker(); // liste des modèles du joueur
}

// Pastilles d'activation à l'arrière du socle (repère du socle : l'avant est vers -y) :
// pleine = activation disponible, vide = utilisée
function drawActivations(b) {
  b.actG.replaceChildren();
  const pr = Math.max(0.07, b.r * 0.16), y = b.r * 0.55;
  for (let i = 0; i < MAX_ACTIVATIONS; i++) {
    const x = (i - (MAX_ACTIVATIONS - 1) / 2) * pr * 2.6;
    el('circle', { cx: x, cy: y, r: pr, fill: i < b.act ? '#fff' : 'none', stroke: '#000',
      'stroke-width': 0.03 }, b.actG);
  }
}

// Remet toutes les figurines d'une liste à 2 activations (bouton manuel, jamais automatique)
function resetActivations(listKey) {
  if (!colEditable(playerOfList(listKey))) return;
  for (const b of bases) if (b.list === listKey) { b.act = MAX_ACTIVATIONS; drawActivations(b); }
  renderTracker();
}

// Ajoute / retire des compteurs de PV, de Ki ou d'activation, sans dépasser le maximum ni descendre sous 0
function adjustStat(b, stat, delta) {
  if (!colEditable(playerOfList(b.list))) return; // en ligne : seulement ses propres figurines
  const max = stat === 'vie' ? b.vieMax : stat === 'ki' ? b.kiMax : MAX_ACTIVATIONS;
  b[stat] = Math.max(0, Math.min(max, b[stat] + delta));
  if (b.kami && stat === 'ki') b.vie = b.ki; // Kami : le Ki sert de PV
  b.g.classList.toggle('ko', b.vie === 0);
  scheduleNames(); // nom grisé à 0 PV
  drawActivations(b);
  renderTracker();
}
