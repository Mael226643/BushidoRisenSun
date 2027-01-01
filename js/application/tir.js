// Tir : distance de tir (vol d'oiseau), ligne de vue, couvert, tir impossible ; lignes de tir affichées ;
// bouton « 👁 LoS » (ennemis qui voient la figurine sélectionnée).
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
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
const baseSize = b => SIZE_RANK[sizeOf(b)] ?? 2; // taille de la carte (01/01/2027), sinon celle du socle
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

// Tir de s vers t : { target, visible, a, b, dist, cover, los, open } (los = ligne de vue la plus
// courte { p, q, d } du bord de s au bord de t, ou null) ; noCover (bouton « 👁 LoS ») : couvert non
// calculé, et open = ligne la plus courte qui ne traverse AUCUNE figurine ni AUCUN décor Blocking
// (même plus petits : elle montre à l'œil que la vue passe), ou null si la vue passe seulement par-dessus
function shotFrom(s, t, noCover) {
  const from = rimPoints(s, LOS_SAMPLES);
  // Distance de tir : à vol d'oiseau, bord à bord (segment le plus court entre les deux socles)
  const cd = Math.hypot(t.x - s.x, t.y - s.y) || 1e-9;
  const ux = (t.x - s.x) / cd, uy = (t.y - s.y) / cd;
  const direct = { a: { x: s.x + ux * s.r, y: s.y + uy * s.r }, b: { x: t.x - ux * t.r, y: t.y - uy * t.r },
    dist: Math.max(0, cd - s.r - t.r) };
  const to = rimPoints(t, LOS_SAMPLES).filter(p => inFacing(s, p));
  const blockers = losBlockers(s, t);
  const pairs = [];
  for (const p of from) for (const q of to) pairs.push({ p, q, d: Math.hypot(q.x - p.x, q.y - p.y) });
  pairs.sort((u, v) => u.d - v.d);
  // Ligne de vue la plus courte
  let best = null;
  for (const pr of pairs) {
    if (!blockers.some(k => blockedBy(pr.p, pr.q, k))) { best = pr; break; }
  }
  if (!best) return { target: t, visible: false, ...direct, cover: false, los: null };
  if (noCover) {
    const all = [...onTable().filter(o => o !== s && o !== t).map(b => ({ kind: 'base', b })),
      ...tableDecors().filter(d => d.visibilite === 'Blocking').map(d => ({ kind: 'decor', d, P: decorPoly(d) }))];
    const open = pairs.find(pr => pr.d >= best.d && !all.some(k => blockedBy(pr.p, pr.q, k))) || null;
    return { target: t, visible: true, ...direct, cover: false, los: best, open };
  }
  const obscuring = tableDecors().filter(d => d.visibilite === 'Obscuring').map(d => ({ d, P: decorPoly(d) }));
  // Décors Blocking trop petits pour bloquer la vue : donnent quand même un couvert
  const lowCover = lowBlockingDecors(s, t).map(d => ({ d, P: decorPoly(d) }));
  const near = P => pointPolyDistance(t, P) - t.r <= COVER_RANGE + 1e-6;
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
  return { target: t, visible: true, ...direct, cover, los: best };
}

// Résultat par ennemi du tireur s
const computeShots = s => onTable().filter(t => t.list !== s.list).map(t => shotFrom(s, t));

// Bouton « 👁 LoS » (préférence du navigateur, tous types de mouvement) : chaque ennemi qui VOIT la
// figurine t (mêmes règles, dans l'autre sens : arc avant de l'ennemi, Enhancing sous l'ennemi…)
// -> { from, p, q, d, over } : ligne la plus courte du bord de l'ennemi au bord de t qui ne traverse
// rien ; à défaut (over), la ligne de vue la plus courte, qui passe par-dessus un obstacle plus petit
const LOS_PREF_KEY = 'bushido-los-visible';
const losButton = document.getElementById('losBtn');
let losShown = false;
try { losShown = localStorage.getItem(LOS_PREF_KEY) === '1'; } catch { /* stockage indisponible */ }
function seenBy(t) {
  return onTable().filter(e => e.list !== t.list).map(e => ({ from: e, r: shotFrom(e, t, true) }))
    .filter(o => o.r.visible).map(o => ({ from: o.from, ...(o.r.open || o.r.los), over: !o.r.open }));
}
function setLosShown(on) {
  losShown = on;
  try { localStorage.setItem(LOS_PREF_KEY, on ? '1' : '0'); } catch { /* stockage indisponible */ }
  losButton.classList.toggle('active', on);
  renderMeasure();
}
losButton.classList.toggle('active', losShown);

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
  if (!(isShootMode() || losShown) || !s || s.reserve || s.elsewhere || s.retire || !bases.includes(s)) return;
  if (s === remoteShooter) { // repère du tireur adverse
    el('circle', { cx: s.x, cy: s.y, r: s.r + 0.12, fill: 'none', stroke: '#4fd1ff', 'stroke-width': 2,
      'stroke-dasharray': '4 3', 'vector-effect': 'non-scaling-stroke' }, trailLayer);
  }
  // « 👁 LoS » : ennemis qui voient la figurine (trait orange : ligne de vue qui ne traverse rien, ou
  // « par-dessus » un obstacle plus petit ; avec sa longueur)
  if (losShown) {
    for (const v of seenBy(s)) {
      el('line', { x1: v.p.x, y1: v.p.y, x2: v.q.x, y2: v.q.y, stroke: '#ff9f40', 'stroke-width': 2,
        'stroke-dasharray': '6 4', 'vector-effect': 'non-scaling-stroke' }, trailLayer);
      // Étiquette près de l'ennemi (les lignes y sont plus écartées qu'à l'arrivée)
      const m = toScreen({ x: v.q.x + (v.p.x - v.q.x) * 0.78, y: v.q.y + (v.p.y - v.q.y) * 0.78 });
      const lbl = el('text', { class: 'measure-text', x: m.x, y: m.y - 8, 'text-anchor': 'middle', fill: '#ff9f40' }, overlay);
      lbl.textContent = (v.over ? 'LoS par-dessus ' : 'LoS ') + `${v.d.toFixed(2)}"`;
    }
  }
  if (!isShootMode()) return;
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
