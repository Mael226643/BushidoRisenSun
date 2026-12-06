// Géométrie des obstacles : formes à éviter (socles, zones de contrôle, décors), collisions, glissement le long des obstacles.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Obstacles ------------------------------------------------------------
// Objets qui bloquent le socle b : tous les autres objets impassables
// Figurines sur la table (sans celles qui sont Elsewhere, en Flank)
const onTable = () => bases.filter(o => !o.elsewhere && !o.reserve && !o.retire); // ni Elsewhere, ni en réserve, ni retirée
const obstaclesFor = b => onTable().filter(o => o !== b && o.impassable);

// Zones de contrôle (FRONT_ZONE devant chaque socle) : bloquantes, sauf en mêlée et en charge
const ZONE_FREE_TYPES = ['melee', 'charge', 'move']; // Move : seuls socles et Impassable bloquent
const zonesBlock = () => !ZONE_FREE_TYPES.includes(moveTypeSelect.value);

const ARC_SEG = 48;   // côtés des polygones approchant un socle (calcul de chemin)
const ZONE_SEG = 24;  // côtés de l'arc avant d'une zone de contrôle
const PATH_EPS = 1e-3;

// Formes interdites au CENTRE du socle b (chaque obstacle « gonflé » du rayon de b) :
//  - { kind: 'circle', x, y, R } pour chaque socle impassable ;
//  - { kind: 'poly', pts, nrm, cx, cy, br } (polygone convexe) pour chaque zone de contrôle
//    d'un autre socle, quand le type de mouvement les rend bloquantes.
function shapesFor(b) {
  // Cloudwalk : ignore les autres modèles et les zones de contrôle pendant le mouvement
  // (trajet en ligne droite). L'arrivée sur un socle est empêchée par resolveOverlap().
  if (passesThrough(b)) return []; // Cloudwalk / Intangible
  const shapes = blockingShapesFor(b);
  // ZoC des figurines ennemies seulement ; Evasive les ignore
  if (zonesBlock() && !b.evasive) for (const o of onTable()) if (o !== b && o.list !== b.list) shapes.push(zoneShape(o, b.r));
  return shapes;
}

// Décors qui comptent pour le jeu : tous sauf les terrains de bande encore dans la réserve
const tableDecors = () => decors.filter(d => !d.reserve);

// Formes sur lesquelles le socle b ne peut jamais se trouver : autres socles impassables
// et décors Impassable (sans les zones de contrôle). Sert aussi à resolveOverlap().
function blockingShapesFor(b) {
  const shapes = obstaclesFor(b).map(o => ({ kind: 'circle', x: o.x, y: o.y, R: b.r + o.r }));
  for (const d of tableDecors()) if (d.impassable) shapes.push(decorShape(d, b.r));
  return shapes;
}

// Décor gonflé du rayon rm : cercle pour un décor rond, sinon rectangle aux coins arrondis
// (somme de Minkowski du rectangle et du disque, circonscrite).
function decorShape(d, rm) {
  if (d.forme === 'rond') return { kind: 'circle', x: d.x, y: d.y, R: d.diametre / 2 + rm };
  const hw = d.largeur / 2, hh = d.profondeur / 2, loc = [];
  arcPoints(loc, hw, -hh, rm, -Math.PI / 2, 0, 4);
  arcPoints(loc, hw, hh, rm, 0, Math.PI / 2, 4);
  arcPoints(loc, -hw, hh, rm, Math.PI / 2, Math.PI, 4);
  arcPoints(loc, -hw, -hh, rm, Math.PI, 1.5 * Math.PI, 4);
  return makePoly(loc, d.x, d.y, d.angle);
}

// Polygone convexe (repère local → plateau, rotation en degrés) avec normales intérieures
function makePoly(loc, ox, oy, angleDeg) {
  const a = angleDeg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const pts = convexHull(loc.map(v => ({ x: ox + v.x * c - v.y * s, y: oy + v.x * s + v.y * c })));
  const nrm = pts.map((v, i) => {
    const w = pts[(i + 1) % pts.length], ex = w.x - v.x, ey = w.y - v.y, l = Math.hypot(ex, ey) || 1;
    return { x: -ey / l, y: ex / l }; // normale intérieure
  });
  const br = Math.max(...pts.map(v => Math.hypot(v.x - ox, v.y - oy)));
  return { kind: 'poly', pts, nrm, cx: ox, cy: oy, br };
}

// Points d'un arc circonscrit (les côtés sont tangents à l'arc : forme jamais sous-estimée)
function arcPoints(out, cx, cy, rho, a0, a1, n) {
  const d = (a1 - a0) / n, rc = rho / Math.cos(d / 2);
  for (let i = 0; i <= n; i++) {
    const a = a0 + i * d;
    out.push({ x: cx + rc * Math.cos(a), y: cy + rc * Math.sin(a) });
  }
}

function convexHull(pts) {
  const p = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [], upper = [];
  for (const v of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], v) <= 0) lower.pop();
    lower.push(v);
  }
  for (let i = p.length - 1; i >= 0; i--) {
    const v = p[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], v) <= 0) upper.pop();
    upper.push(v);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1)); // sens trigonométrique
}

// Zone de contrôle de o (demi-disque avant de rayon o.r + FRONT_ZONE) gonflée de rm.
// Dans le repère du socle (avant vers -y) : grand arc avant, deux quarts de cercle de rayon rm
// aux extrémités du diamètre, et un bord arrière à rm derrière le diamètre.
function zoneShape(o, rm) {
  const Rz = o.r + FRONT_ZONE, loc = [];
  arcPoints(loc, 0, 0, Rz + rm, Math.PI, 2 * Math.PI, ZONE_SEG);
  arcPoints(loc, Rz, 0, rm, 0, Math.PI / 2, 6);
  arcPoints(loc, -Rz, 0, rm, Math.PI / 2, Math.PI, 6);
  return makePoly(loc, o.x, o.y, o.angle);
}

const segPointDist = (p, q, c) => {
  const dx = q.x - p.x, dy = q.y - p.y, a = dx * dx + dy * dy;
  const u = a < 1e-12 ? 0 : Math.max(0, Math.min(1, ((c.x - p.x) * dx + (c.y - p.y) * dy) / a));
  return Math.hypot(p.x + u * dx - c.x, p.y + u * dy - c.y);
};

// Le point p est-il à l'intérieur de la forme (de plus de eps) ?
function insideShape(p, sh, eps = PATH_EPS) {
  if (sh.kind === 'circle') return Math.hypot(p.x - sh.x, p.y - sh.y) < sh.R - eps;
  return sh.pts.every((v, i) => sh.nrm[i].x * (p.x - v.x) + sh.nrm[i].y * (p.y - v.y) > eps);
}

// Le segment p→q traverse-t-il l'intérieur de la forme ? (frôler le bord est permis)
function segHits(p, q, sh) {
  if (sh.kind === 'circle') return segPointDist(p, q, sh) < sh.R - PATH_EPS;
  if (segPointDist(p, q, { x: sh.cx, y: sh.cy }) > sh.br) return false;
  const dx = q.x - p.x, dy = q.y - p.y;
  let tE = 0, tL = 1;
  for (let i = 0; i < sh.pts.length; i++) {
    const n = sh.nrm[i], v = sh.pts[i];
    const num = n.x * (p.x - v.x) + n.y * (p.y - v.y) - PATH_EPS, den = n.x * dx + n.y * dy;
    if (Math.abs(den) < 1e-12) { if (num <= 0) return false; continue; }
    const t = -num / den;
    if (den > 0) tE = Math.max(tE, t); else tL = Math.min(tL, t);
    if (tE >= tL) return false;
  }
  return true;
}

const segClear = (p, q, shapes) => !shapes.some(sh => segHits(p, q, sh));

// Déplacement du centre de p vers t : fraction s ∈ [0,1] atteignable avant de toucher une forme,
// et normale sortante au point de contact.
function sweep(p, t, shapes) {
  const dx = t.x - p.x, dy = t.y - p.y;
  const a = dx * dx + dy * dy;
  let best = 1, normal = null;
  if (a < 1e-12) return { s: 1, normal };
  for (const sh of shapes) {
    if (sh.kind === 'circle') {
      const fx = p.x - sh.x, fy = p.y - sh.y;
      const b = 2 * (fx * dx + fy * dy);
      const c = fx * fx + fy * fy - sh.R * sh.R;
      const nl = Math.hypot(fx, fy) || 1;
      if (c < 0) { // déjà en contact / chevauchement : on peut seulement s'éloigner
        if (b < 0) { best = 0; normal = { x: fx / nl, y: fy / nl }; }
        continue;
      }
      const disc = b * b - 4 * a * c;
      if (disc < 0) continue;
      const s = (-b - Math.sqrt(disc)) / (2 * a);
      if (s >= 0 && s < best) {
        const hx = p.x + dx * s - sh.x, hy = p.y + dy * s - sh.y, hl = Math.hypot(hx, hy) || 1;
        best = s; normal = { x: hx / hl, y: hy / hl };
      }
    } else {
      if (insideShape(p, sh, 1e-6)) continue; // déjà dans la zone (au contact au départ) : libre
      let tE = 0, tL = 1, edge = -1;
      for (let i = 0; i < sh.pts.length; i++) {
        const n = sh.nrm[i], v = sh.pts[i];
        const num = n.x * (p.x - v.x) + n.y * (p.y - v.y), den = n.x * dx + n.y * dy;
        if (Math.abs(den) < 1e-12) { if (num <= 0) { tE = 2; break; } continue; }
        const t = -num / den;
        if (den > 0) { if (t > tE) { tE = t; edge = i; } } else tL = Math.min(tL, t);
      }
      if (edge >= 0 && tE <= tL && tE < best) {
        best = tE; normal = { x: -sh.nrm[edge].x, y: -sh.nrm[edge].y };
      }
    }
  }
  return { s: best, normal };
}

// Déplacement contraint : s'arrête au contact d'un obstacle puis glisse le long de son bord.
// Pointeur poussé dans un obstacle : place libre la plus proche du pointeur, exactement au contact
// (suit l'arrondi des socles, se cale dans le creux entre deux socles — mêlée à plusieurs, Split
// Attack), si on peut y glisser depuis la position actuelle ; sinon glissement le long de la tangente.
function constrainedMove(b, target) {
  const shapes = shapesFor(b);
  const p = tangentSlide(b, target, shapes);
  if (!shapes.some(sh => insideShape(target, sh, 0))) return p;
  const c = contactSpot(target, shapes);
  if (!c) return p;
  const q = clampToBoard(b, c.x, c.y);
  if (shapes.some(sh => insideShape(q, sh, 0))) return p;
  return slideClear({ x: b.x, y: b.y }, q, shapes) ? q : p;
}

// ---- Contact : place libre la plus proche, creux entre deux socles -------------------------
const PUSH_EPS = 1e-4;   // pouces : marge hors de la forme (contact sans chevauchement)
const NOTCH_SNAP = 0.1;  // pouces : aimant vers le creux au contact de deux socles
const SLIDE_TOL = 0.03;  // pouces : enfoncement toléré en glissant le long d'un arrondi

// Point le plus proche de x sur le bord de la forme (juste à l'extérieur)
function projectOut(x, sh) {
  if (sh.kind === 'circle') {
    const dx = x.x - sh.x, dy = x.y - sh.y, d = Math.hypot(dx, dy) || 1e-9;
    return { x: sh.x + dx / d * (sh.R + PUSH_EPS), y: sh.y + dy / d * (sh.R + PUSH_EPS) };
  }
  let best = Infinity, k = 0;
  sh.pts.forEach((v, i) => {
    const d = sh.nrm[i].x * (x.x - v.x) + sh.nrm[i].y * (x.y - v.y);
    if (d < best) { best = d; k = i; }
  });
  return { x: x.x - sh.nrm[k].x * (best + PUSH_EPS), y: x.y - sh.nrm[k].y * (best + PUSH_EPS) };
}

// Points au contact de deux cercles à la fois (creux entre deux socles), 0 ou 2 points
function circleCross(a, c) {
  const R1 = a.R + PUSH_EPS, R2 = c.R + PUSH_EPS, dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
  if (d < 1e-9 || d > R1 + R2 || d < Math.abs(R1 - R2)) return [];
  const l = (R1 * R1 - R2 * R2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, R1 * R1 - l * l));
  const mx = a.x + dx * l / d, my = a.y + dy * l / d;
  return [{ x: mx - dy * h / d, y: my + dx * h / d }, { x: mx + dy * h / d, y: my - dx * h / d }];
}

// Place libre la plus proche de target au contact d'une forme, ou d'un creux entre deux socles
// (préféré s'il est à moins de NOTCH_SNAP) ; null si aucune
function contactSpot(target, shapes) {
  const free = c => c && !shapes.some(sh => insideShape(c, sh, 0));
  const dist = c => Math.hypot(c.x - target.x, c.y - target.y);
  const singles = shapes.map(sh => projectOut(target, sh)).filter(free);
  const circles = shapes.filter(sh => sh.kind === 'circle'), notches = [];
  for (let i = 0; i < circles.length; i++) {
    for (let j = i + 1; j < circles.length; j++) notches.push(...circleCross(circles[i], circles[j]).filter(free));
  }
  let best = null;
  for (const c of [...singles, ...notches]) if (!best || dist(c) < dist(best)) best = c;
  if (!best) return null;
  let near = null;
  for (const c of notches) {
    const d = Math.hypot(c.x - best.x, c.y - best.y);
    if (d <= NOTCH_SNAP && (!near || d < near.d)) near = { c, d };
  }
  return near ? near.c : best;
}

// Peut-on glisser de p à q ? (segment échantillonné, léger enfoncement toléré le long d'un arrondi)
function slideClear(p, q, shapes) {
  const n = Math.max(2, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 0.05));
  for (let i = 1; i <= n; i++) {
    const t = i / n, m = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
    if (shapes.some(sh => insideShape(m, sh, SLIDE_TOL))) return false;
  }
  return true;
}

// Le socle (centre en p) est-il au contact d'un obstacle ? (pas d'aimantation de distance dans ce cas)
const touchesShape = (b, p) => shapesFor(b).some(sh => !insideShape(p, sh, 0) && insideShape(p, sh, -1e-3));

// Glissement simple : s'arrête au premier obstacle puis suit la tangente (3 rebonds au plus)
function tangentSlide(b, target, shapes) {
  let p = { x: b.x, y: b.y };
  let t = target;
  for (let iter = 0; iter < 3; iter++) {
    const { s, normal } = sweep(p, t, shapes);
    const len = Math.hypot(t.x - p.x, t.y - p.y);
    const k = normal ? Math.max(0, s - 1e-4 / Math.max(len, 1e-9)) : 1;
    const np = { x: p.x + (t.x - p.x) * k, y: p.y + (t.y - p.y) * k };
    if (!normal) return np;
    // Reste du mouvement projeté sur la tangente au point de contact
    const rx = t.x - np.x, ry = t.y - np.y;
    const dot = rx * normal.x + ry * normal.y;
    t = clampToBoard(b, np.x + rx - normal.x * Math.min(dot, 0), np.y + ry - normal.y * Math.min(dot, 0));
    p = np;
  }
  return p;
}
