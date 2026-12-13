// Déplacement d'une figurine : glisser, aimantation, portée, Placement, Course / Charge en ligne droite.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Déplacement + mesure -------------------------------------------------
function startDrag(e, base) {
  // Partie en ligne sans la main : le glisser déplace la vue ; un simple clic sélectionne la figurine
  // (pour afficher sa carte), sans la déplacer — voir le gestionnaire du fond
  if (netLocked()) { if (e.button === 0) lockedClickBase = base; return; }
  if (e.button === 2 && base.reserve) { e.stopPropagation(); e.preventDefault(); return; } // pas de rotation en réserve
  if (e.button === 2) return startRotate(e, base);
  if (e.button !== 0) return;
  e.stopPropagation();
  e.preventDefault();
  // Maj + clic : 2e figurine sélectionnée (pour « Face à face »), sans la déplacer
  if (e.shiftKey && !base.reserve && !base.elsewhere) {
    if (pending) { flashConfirm(); return; }
    if (!selected || selected === base) select(base);
    else setSelected2(selected2 === base ? null : base);
    return;
  }
  setSelected2(null); // clic normal : la 2e sélection s'efface
  // Déploiement : depuis la réserve (étape Déploiement ou en partie), ou déplacement libre dans la zone
  // pendant l'étape Déploiement
  if (base.reserve || phase === 'deploiement') {
    if (pending) { flashConfirm(); return; }
    if (base.reserve && phase !== 'deploiement' && phase !== 'jeu') { select(base); return; } // pose à l'étape Déploiement
    return startDeployDrag(e, base);
  }
  // Un déplacement attend validation : seul ce socle peut continuer à bouger
  if (pending && pending.base !== base) { flashConfirm(); return; }
  const w = toWorld(screenPoint(e));
  drag = {
    base, pointerId: e.pointerId,
    offX: base.x - w.x, offY: base.y - w.y,
    // Si on reprend un déplacement non validé, on garde l'origine et le trajet déjà parcouru
    start: pending ? pending.start : { x: base.x, y: base.y },
    startAngle: pending ? pending.startAngle : base.angle,
    waypoints: pending ? pending.waypoints : [], // étapes intermédiaires déjà fixées
    prev: { x: base.x, y: base.y },
    path: pending ? pending.path : 0,
  };
  lastMove = { base, start: drag.start, waypoints: drag.waypoints, end: { x: base.x, y: base.y }, path: drag.path };
  select(base);
  baseLayer.appendChild(base.g); // au premier plan
  svg.setPointerCapture(e.pointerId);
  renderMeasure();
}

// Aimantation : si la distance de l'étape en cours est proche d'un multiple de SNAP_STEP,
// on ajuste la position pour tomber pile dessus. Le réglage se fait le long du dernier
// segment du chemin (la ligne droite, ou la fin du contournement d'un obstacle).
const SNAP_STEP = 0.5; // pouces
const SNAP_TOL = 0.12; // pouces de part et d'autre de chaque valeur ronde
function snapLeg(b, p) {
  if (touchesEdge(b, p) || touchesShape(b, p)) return p; // calé contre le bord ou au contact : pas d'aimantation
  const A = legStart(drag);
  const sp = shortestPath(b, A, p);
  if (!sp) return p;
  const target = Math.round(sp.length / SNAP_STEP) * SNAP_STEP;
  if (target <= 0 || Math.abs(sp.length - target) > SNAP_TOL) return p;
  const v = sp.points[sp.points.length - 2];
  const s = Math.hypot(p.x - v.x, p.y - v.y);
  // Dans un décor Difficult, 1" de déplacement coûte 2" : on ajuste deux fois moins
  const inDifficult = terrainEffects(b) && terrainFootprints('Difficult', b.r).some(f => insideShape(p, f, 0));
  const ns = s + (target - sp.length) / (inDifficult ? 2 : 1);
  if (s < 1e-6 || ns <= 0) return p;
  const q = clampToBoard(b, v.x + (p.x - v.x) * ns / s, v.y + (p.y - v.y) * ns / s);
  return constrainedMove(b, q); // ne traverse pas d'obstacle pour s'aimanter
}

// Course et charge : l'avant du socle suit la direction du mouvement, c.-à-d. la direction du
// dernier segment du plus court chemin de l'étape en cours (ligne droite ou fin du contournement).
const ORIENT_TYPES = ['course', 'charge'];
function orientAlongMove(b, p) {
  const sp = shortestPath(b, legStart(drag), p);
  if (!sp) return;
  const v = sp.points[sp.points.length - 2];
  const dx = p.x - v.x, dy = p.y - v.y;
  if (Math.hypot(dx, dy) < 0.05) return; // trop court pour donner une direction fiable
  b.angle = ((Math.atan2(dx, -dy) * 180 / Math.PI) + 360) % 360; // 0° = avant vers le haut
}

// Coût des étapes déjà fixées (origine → dernière étape intermédiaire), et passage sur un Ideal
function completedDistance(b, m) {
  const pts = [m.start, ...m.waypoints];
  let cost = 0, ideal = false;
  for (let i = 0; i < pts.length - 1; i++) {
    const sp = shortestPath(b, pts[i], pts[i + 1]);
    if (sp) { cost += sp.length; ideal = ideal || sp.ideal; }
  }
  return { cost, ideal };
}

// Bloque le socle à la portée maximale du type de mouvement choisi.
// Coût compté = étapes déjà fixées + plus court chemin de l'étape en cours (terrain Difficult
// compté double) ; la portée gagne +2" si le mouvement passe sur un décor Ideal.
function limitToRange(b, p) {
  const max = maxMove(b);
  if (!max) return p; // pas de portée définie : pas de limite
  const A = legStart(drag);
  if (drag.done === undefined) drag.done = completedDistance(b, drag); // fixe pendant le glisser
  // Marge restante pour l'étape en cours en allant jusqu'à q (Infinity = impossible)
  const over = q => {
    const sp = shortestPath(b, A, q);
    if (!sp) return Infinity;
    return sp.length - (max + idealBonus(b, drag.done.ideal || sp.ideal) - drag.done.cost);
  };
  const fits = q => over(q) <= 1e-6;
  const op = over(p);
  if (op <= 1e-6) return p;

  // 1) On ramène le point sur le cercle de portée restante (glisse le long), avec ou sans bonus
  const dA = Math.hypot(p.x - A.x, p.y - A.y);
  for (const bonus of [idealBonus(b, drag.done.ideal), idealBonus(b, true)]) {
    const budget = max + bonus - drag.done.cost;
    if (budget > 0 && dA > budget) {
      const q = constrainedMove(b, { x: A.x + (p.x - A.x) * budget / dA, y: A.y + (p.y - A.y) * budget / dA });
      if (fits(q)) return q;
    }
  }
  // 2) Contournement ou terrain difficile : on avance de la position actuelle vers p jusqu'à la limite
  const cur = { x: b.x, y: b.y };
  const oc = over(cur);
  if (oc > 1e-6) return op < oc ? p : cur; // déjà au-delà (type changé) : seulement se rapprocher
  let lo = 0, hi = 1, best = cur;
  for (let i = 0; i < 14; i++) {
    const t = (lo + hi) / 2;
    const q = constrainedMove(b, { x: cur.x + (p.x - cur.x) * t, y: cur.y + (p.y - cur.y) * t });
    if (fits(q)) { lo = t; best = q; } else hi = t;
  }
  return best;
}

// ---- Placement --------------------------------------------------------------
// Le socle est posé (pas de trajet : il peut passer par-dessus les obstacles) de façon que
// l'écart entre le socle d'origine et le nouvel emplacement (du point le plus proche de l'un
// au point le plus proche de l'autre) soit au plus la distance de placement choisie.
// Soit : distance entre centres ≤ distance + 2 × rayon. Le socle ne peut pas finir sur un
// objet impassable ; les zones de contrôle ne gênent pas.
const isPlacement = () => moveTypeSelect.value === 'placement';
const placeDistance = () => Number(placeDistSelect.value);
const placementGap = (b, start, p) => Math.max(0, Math.hypot(p.x - start.x, p.y - start.y) - 2 * b.r);

// Options de la barre d'outils propres au type choisi : distance de Placement, distance de Move,
// Traversée (sans objet en Placement)
function refreshMoveOptions() {
  document.getElementById('placeGroup').hidden = !isPlacement();
  document.getElementById('moveDistGroup').hidden = !isMoveAction();
  document.getElementById('crossGroup').hidden = isPlacement();
  refreshCibles(); // cibles : mêlée et charge
}

function placementMove(b, target, snap) {
  const S = drag.start;
  const maxC = placeDistance() + 2 * b.r;
  const radial = (q, d) => {
    const l = Math.hypot(q.x - S.x, q.y - S.y);
    return l < 1e-9 ? q : { x: S.x + (q.x - S.x) * d / l, y: S.y + (q.y - S.y) * d / l };
  };
  let p = target;
  let dc = Math.hypot(p.x - S.x, p.y - S.y);
  if (dc > maxC) { p = radial(p, maxC); dc = maxC; }
  // Aimantation de l'écart tous les 0,5" (sauf socle calé contre un bord)
  if (snap && dc > 2 * b.r && !touchesEdge(b, target)) {
    const gap = dc - 2 * b.r, g = Math.round(gap / SNAP_STEP) * SNAP_STEP;
    if (Math.abs(gap - g) <= SNAP_TOL) p = radial(p, g + 2 * b.r);
  }
  p = resolveOverlap(b, clampToBoard(b, p.x, p.y));
  const inRange = p && Math.hypot(p.x - S.x, p.y - S.y) <= maxC + 1e-6;
  return inRange ? p : { x: b.x, y: b.y }; // emplacement impossible : on ne bouge pas
}

// Repousse p hors des objets impassables (le socle ne peut pas finir sur un autre socle).
// Renvoie la position libre, ou null si aucune n'a été trouvée.
function resolveOverlap(b, p) {
  // Autres socles et décors Impassable (formes gonflées du rayon de b)
  const shapes = blockingShapesFor(b);
  for (let i = 0; i < 6; i++) {
    let moved = false;
    for (const sh of shapes) {
      if (!insideShape(p, sh, 1e-6)) continue;
      if (sh.kind === 'circle') {
        const dx = p.x - sh.x, dy = p.y - sh.y, l = Math.hypot(dx, dy);
        const k = (sh.R + 1e-4) / (l || 1);
        p = clampToBoard(b, sh.x + (l ? dx : 1) * k, sh.y + (l ? dy : 0) * k);
      } else {
        // Sortie par le côté le plus proche du polygone convexe
        let best = Infinity, n = null;
        sh.pts.forEach((v, j) => {
          const d = sh.nrm[j].x * (p.x - v.x) + sh.nrm[j].y * (p.y - v.y);
          if (d < best) { best = d; n = sh.nrm[j]; }
        });
        p = clampToBoard(b, p.x - n.x * (best + 1e-4), p.y - n.y * (best + 1e-4));
      }
      moved = true;
    }
    if (!moved) break;
  }
  return shapes.every(sh => !insideShape(p, sh)) ? p : null;
}

// ---- Course / Charge : ligne droite ------------------------------------------
// Le socle avance en ligne droite depuis son origine, dans la direction du pointeur : il s'arrête
// au contact du premier obstacle (socle, décor Impassable, ZoC ennemie en course), à la portée
// (Difficult compté double, +2" Ideal) ; aimantation de la distance tous les 0,5" le long de la ligne.
// Cloudwalk / Intangible : la ligne passe par-dessus tout, mais le socle recule sur la ligne
// jusqu'à une position libre (ne finit ni sur un socle ni sur un Impassable).
const STRAIGHT_TYPES = ['course', 'charge'];
const isStraight = () => STRAIGHT_TYPES.includes(moveTypeSelect.value);
function straightMove(b, target, snap) {
  const S = drag.start;
  const L = Math.hypot(target.x - S.x, target.y - S.y);
  if (L < 1e-9) return { x: S.x, y: S.y };
  const ux = (target.x - S.x) / L, uy = (target.y - S.y) / L;
  const at = t => ({ x: S.x + ux * t, y: S.y + uy * t });
  // Premier contact le long de la ligne (formes contenant déjà l'origine ignorées : socles au contact)
  const shapes = shapesFor(b).filter(sh => !insideShape(S, sh, 1e-6));
  let tMax = L;
  const hit = sweep(S, target, shapes);
  if (hit.normal) tMax = Math.max(0, L * hit.s - 1e-4);
  let t = tMax;
  const costAt = u => { const sp = shortestPath(b, S, at(u)); return sp || null; };
  // Aimantation de la distance comptée (sauf contre un bord)
  if (snap && t > 1e-6 && !touchesEdge(b, at(t))) {
    const sp = costAt(t);
    if (sp) {
      const goal = Math.round(sp.length / SNAP_STEP) * SNAP_STEP;
      if (goal > 0 && Math.abs(sp.length - goal) <= SNAP_TOL) {
        const inDifficult = terrainEffects(b) && terrainFootprints('Difficult', b.r).some(f => insideShape(at(t), f, 0));
        t = Math.max(0, Math.min(tMax, t + (goal - sp.length) / (inDifficult ? 2 : 1)));
      }
    }
  }
  // Portée
  const max = maxMove(b);
  if (max) {
    const fits = u => { const sp = costAt(u); return !!sp && sp.length <= max + idealBonus(b, sp.ideal) + 1e-6; };
    if (!fits(t)) {
      let lo = 0, hi = t;
      for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
      t = lo;
    }
  }
  // Cloudwalk / Intangible : recule sur la ligne jusqu'à une position libre
  if (passesThrough(b)) {
    const blocking = blockingShapesFor(b).filter(sh => !insideShape(S, sh, 1e-6));
    while (t > 0 && blocking.some(sh => insideShape(at(t), sh, 1e-6))) t = Math.max(0, t - 0.02);
  }
  return at(t);
}

function moveDrag(e) {
  if (drag.deploy) return moveDeployDrag(e);
  const w = toWorld(screenPoint(e));
  const b = drag.base;
  // Pointeur sur la section Flank de sa réserve : la figurine y partira au lâcher (elle reste sur la
  // table en attendant ; un fantôme suit le pointeur)
  drag.toFlank = flankDropOk(b, w);
  setFlankHover(drag.toFlank ? playerOfList(b.list) : null);
  drawDeployGhost(b, drag.toFlank ? { x: w.x + drag.offX, y: w.y + drag.offY } : null);
  if (drag.toFlank) return;
  let p;
  if (isPlacement()) {
    p = placementMove(b, clampToBoard(b, w.x + drag.offX, w.y + drag.offY), !e.altKey);
  } else if (isStraight()) {
    p = straightMove(b, clampToBoard(b, w.x + drag.offX, w.y + drag.offY), !e.altKey);
  } else {
    p = constrainedMove(b, clampToBoard(b, w.x + drag.offX, w.y + drag.offY));
    if (!e.altKey) p = snapLeg(b, p);
    p = limitToRange(b, p);
    if (passesThrough(b)) {
      // Cloudwalk : passe par-dessus tout, mais ne peut pas finir sur un autre socle.
      // Si la position libre la plus proche dépasse la portée, le socle reste où il est.
      const q = resolveOverlap(b, p);
      const lq = q && limitToRange(b, q);
      p = q && Math.hypot(lq.x - q.x, lq.y - q.y) < 1e-6 ? q : { x: b.x, y: b.y };
    }
  }
  drag.path += Math.hypot(p.x - drag.prev.x, p.y - drag.prev.y);
  drag.prev = p;
  if (!isPlacement() && ORIENT_TYPES.includes(moveTypeSelect.value)) orientAlongMove(b, p);
  b.x = p.x; b.y = p.y;
  placeBase(b);
  lastMove.end = { x: p.x, y: p.y };
  lastMove.path = drag.path;
  renderMeasure();
}

function endDrag() {
  if (drag.deploy) return endDeployDrag();
  const d = drag;
  drag = null;
  if (d.toFlank) {
    // Lâchée sur la section Flank : déplacement annulé, la figurine part en Flank
    deployGhostLayer.replaceChildren();
    setFlankHover(null);
    d.base.x = d.start.x; d.base.y = d.start.y; d.base.angle = d.startAngle;
    pending = null;
    closePending();
    sendToFlank(d.base);
    return;
  }
  if (d.path > 1e-6) {
    pending = { base: d.base, start: d.start, startAngle: d.startAngle, waypoints: d.waypoints, path: d.path };
    confirmBox.classList.add('visible');
    updateStepButton();
    positionConfirm();
  } else if (!pending) {
    lastMove = null;
    renderMeasure();
  }
}
