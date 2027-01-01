// Socles des figurines : création, affichage, sélection, suppression ; noms sous les socles ;
// compteurs PV / Ki / activations.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Socles ---------------------------------------------------------------
// Traits des modèles (booléens dans socles.js, ex. `evasive: true`) :
//  - cloudwalk  : pendant le mouvement, ignore terrain, figurines et ZoC ; peut finir dans une ZoC
//                 ennemie ; ne peut finir ni sur un Impassable ni sur une figurine ; ne sort pas
//                 d'une mêlée sans Agile.
//  - intangible : pendant le mouvement, ignore ZoC, figurines et terrain (comme Cloudwalk) ; ignore le
//                 BtB en déclarant une action et peut sortir du BtB librement.
//  - evasive    : ignore les ZoC ennemies pendant le mouvement et en déclarant une action.
//  - agile      : peut ignorer les ennemis en BtB en déclarant une action et sortir du BtB sans Disengage.
//  - splitAttack: en mêlée / charge, peut aller au contact de 2 ennemis ou plus en ignorant leurs ZoC
//                 (déjà le cas ici : les ZoC ne bloquent pas en mêlée / charge).
//  - aware      : ligne de vue à 360°.
//  - flank      : peut rester Elsewhere au déploiement (pour information : toute figurine peut aller en Flank).
const TRAITS = [
  { key: 'cloudwalk', label: 'Cloudwalk' }, { key: 'intangible', label: 'Intangible' },
  { key: 'evasive', label: 'Evasive' }, { key: 'agile', label: 'Agile' },
  { key: 'splitAttack', label: 'Split Attack' }, { key: 'aware', label: 'Aware' },
  { key: 'flank', label: 'Flank' },
];
const traitsOf = b => TRAITS.filter(t => b[t.key]).map(t => t.label);
// Traversent tout pendant le mouvement (terrain, figurines, ZoC)
const passesThrough = b => b.cloudwalk || b.intangible || crossMode() !== 'normale';
const traitFlags = o => Object.fromEntries(TRAITS.map(t => [t.key, o[t.key] === true]));

function createBase(sizeMm, x, y, opts = {}) {
  const { color = '#888', angle = 0, name = '', list = null, move = 0,
    vieMax = DEFAULT_VIE, kiMax = DEFAULT_KI, vie = null, ki = 0, act = MAX_ACTIVATIONS } = opts;
  const r = sizeMm / MM_PER_INCH / 2;
  // angle en degrés (0 = avant vers le haut) ; impassable : bloque le passage des autres socles ;
  // move : portée de déplacement en pouces (0 = non définie) ; traits : voir TRAITS
  // vie / ki : compteurs courants, bornés par vieMax / kiMax (PV pleins et Ki à 0 au départ)
  const base = { id: nextId++, sizeMm, r, x, y, angle, impassable: true, name, list, move, color,
    vieMax, kiMax, vie: vie === null ? vieMax : Math.max(0, Math.min(vieMax, vie)), ki: Math.max(0, Math.min(kiMax, ki)),
    act: Math.max(0, Math.min(ACT_LIMIT, act)) };
  for (const t of TRAITS) base[t.key] = opts[t.key] === true;
  // elsewhere = en Flank (dans la section Flank de la réserve, avec reserve : voir flank.js) ;
  // srcIndex = rang dans la liste de socles.js ; retire = retirée du plateau (morte, peut revenir) : voir setRetired()
  Object.assign(base, { elsewhere: false, retire: false, srcIndex: opts.srcIndex ?? null });
  // Enhancements / Equipment choisis dans le constructeur : affichés seulement (aucun effet)
  base.equipements = Array.isArray(opts.equipements) ? opts.equipements.map(String) : [];
  base.gabarit = normGabarit(opts.gabarit); // taille de la carte (null : déduite du socle, sizeOf)
  // Enhancements / Equipment / armes ajoutés en partie (colonne du joueur, Ticket 10 du 29/12/2026) : affichés seulement
  base.equipAjout = normEquipAjout(opts.equipAjout);
  // Effets permanents du thème de la bande (lus par le constructeur) : affichés seulement ; le bonus
  // de Move éventuel est déjà compris dans move
  base.effetsTheme = Array.isArray(opts.effetsTheme) ? opts.effetsTheme.map(String) : [];
  base.stats = opts.stats ? normStats(opts.stats) : null; // Mêlée / Tir / Ki généré / Ki Boost (affichage)
  // Trait Kami : le Ki tient lieu de points de vie (un seul compteur « Ki = PV », hors de combat à 0)
  base.kami = opts.kami === true && base.kiMax > 0;
  if (base.kami) { base.vieMax = base.kiMax; base.vie = base.ki; }
  // Figurine invoquée en partie (réserve « Invocations ») : hors limite de 15, invIdx = rang dans band.invocations
  base.invoque = opts.invoque === true;
  base.invIdx = Number.isInteger(opts.invIdx) ? opts.invIdx : null;
  // En réserve (à côté du plateau, avant d'être déployée) : hors de la table
  base.reserve = opts.reserve === true;
  // Marqueurs d'état posés par les joueurs (aucune règle appliquée) : { id: true | n | [valeurs] }
  base.etats = normEtats(opts.etats);

  const g = el('g', { class: 'base' }, baseLayer);
  // Anneau rouge à l'extérieur du socle, visible au contact d'une figurine ennemie (.engaged, refreshContacts)
  el('circle', { class: 'contact-ring', r: r + 0.07, fill: 'none', stroke: '#ff2d2d', 'stroke-width': 0.1 }, g);
  el('circle', { class: 'body', r, fill: color, 'fill-opacity': 0.85 }, g);
  // Bord complet (arrière)
  el('circle', { class: 'rim', r: r - 0.02, fill: 'none', stroke: '#111', 'stroke-width': 0.04 }, g);
  // Moitié avant du bord, marquée (orientée vers le haut du plateau)
  const fr = r - 0.09;
  el('path', { d: `M ${-fr} 0 A ${fr} ${fr} 0 0 1 ${fr} 0`, fill: 'none',
    stroke: 'var(--accent)', 'stroke-width': 0.18, 'stroke-linecap': 'round' }, g);
  // Trait au milieu de l'arc avant (direction exacte de l'avant)
  el('line', { x1: 0, y1: -r * 0.45, x2: 0, y2: -r, stroke: 'var(--accent)',
    'stroke-width': 0.08, 'stroke-linecap': 'round' }, g);
  // Point central
  el('circle', { r: 0.05, fill: '#fff', stroke: '#000', 'stroke-width': 0.015 }, g);

  base.g = g;
  g.classList.toggle('ko', base.vie === 0); // 0 PV : hors de combat (grisé)
  base.actG = el('g', { 'pointer-events': 'none' }, g); // pastilles d'activation
  drawActivations(base);
  // Zone de contrôle : demi-anneau de FRONT_ZONE pouces devant la moitié avant du socle.
  // Dans un calque sous les socles pour ne pas les masquer ; suit position et rotation.
  const R = r + FRONT_ZONE;
  base.zone = el('path', {
    d: `M ${-R} 0 A ${R} ${R} 0 0 1 ${R} 0 L ${r} 0 A ${r} ${r} 0 0 0 ${-r} 0 Z`,
    // Remplissage plus dense + contour clair : lisible sur le vert du plateau
    fill: color, 'fill-opacity': 0.45, stroke: '#fff', 'stroke-opacity': 0.9, 'stroke-width': 1.5,
    'stroke-dasharray': '5 3', 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none',
  }, zoneLayer);
  if (base.reserve) base.zone.style.display = 'none'; // pas de zone de contrôle en réserve
  g.addEventListener('pointerdown', e => startDrag(e, base));
  // Nom du modèle au survol
  g.addEventListener('pointerenter', e => showTooltip(base, e));
  g.addEventListener('pointermove', e => { if (hovered === base) moveTooltip(e); });
  g.addEventListener('pointerleave', () => { if (hovered === base) hideTooltip(); });
  bases.push(base);
  placeBase(base);
  return base;
}

function placeBase(b) {
  const t = `translate(${b.x} ${b.y}) rotate(${b.angle})`;
  b.g.setAttribute('transform', t);
  b.zone.setAttribute('transform', t);
  scheduleNames(); // nom sous le socle (couche écran)
  refreshContacts();
}

// ---- Contact socle à socle ----------------------------------------------------------------
const CONTACT_TOL = 0.02; // pouces : tolérance du contact socle à socle
const inContact = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r <= CONTACT_TOL;

// Indicateur permanent : toute figurine sur la table au contact d'une figurine ennemie porte un anneau
// rouge (classe .engaged). Recalculé à chaque placement (placeBase) et à chaque mesure (renderMeasure :
// réserve, Elsewhere, suppression). Pas enregistré : déduit des positions.
function refreshContacts() {
  const table = onTable(), on = new Set();
  for (let i = 0; i < table.length; i++) {
    for (let j = i + 1; j < table.length; j++) {
      const a = table[i], c = table[j];
      if (a.list !== c.list && inContact(a, c)) { on.add(a); on.add(c); }
    }
  }
  for (const b of bases) b.g.classList.toggle('engaged', on.has(b));
}

// ---- Noms des modèles sous les socles ------------------------------------------------
// Couche écran (#nameOverlay) : texte horizontal, taille constante quel que soit le zoom ;
// redessinée au plus une fois par image (scheduleNames) et à chaque changement de vue.
const NAME_MAX = 14;
let namesQueued = false;
function scheduleNames() {
  if (namesQueued) return;
  namesQueued = true;
  requestAnimationFrame(() => { namesQueued = false; renderNames(); renderStates(); });
}

function renderNames() {
  const layer = document.getElementById('nameOverlay');
  layer.replaceChildren();
  for (const b of bases) {
    if (b.retire) continue;
    const full = b.name || BASE_SIZES[b.sizeMm];
    const txt = full.length > NAME_MAX ? full.slice(0, NAME_MAX - 1).trimEnd() + '…' : full;
    // Nom du côté de l'arrière du socle (pas devant, sur l'arc avant / la zone de contrôle) :
    // au-dessus si l'avant regarde vers le bas de l'écran (ex. Joueur 2), en dessous sinon
    const c = toScreen(b), off = b.r * view.scale;
    const facesDown = -Math.cos(b.angle * Math.PI / 180) > 1e-6;
    el('text', { class: 'base-name' + (b.vie === 0 ? ' ko' : ''), x: c.x,
      y: facesDown ? c.y - off - 5 : c.y + off + 13, 'text-anchor': 'middle' }, layer).textContent = txt;
  }
}

// Le socle touche-t-il un bord du plateau (centre en p) ? Pas d'aimantation dans ce cas : il reste calé contre
const touchesEdge = (b, p) => p.x - b.r < 1e-6 || p.y - b.r < 1e-6
  || BOARD_SIZE - p.x - b.r < 1e-6 || BOARD_SIZE - p.y - b.r < 1e-6;

// ---- Figurines retirées du plateau (mortes, qui peuvent revenir) ---------------------------
// Case « Retirée » de la colonne du joueur (en partie, avec la main en ligne) : la figurine quitte le
// plateau (ni obstacle, ni ZoC, ni LdV, ni contact : onTable()) en gardant sa dernière place (x, y,
// angle) et ses compteurs ; décochée, elle revient à cette place, ou à la place libre la plus proche.
// Sa carte reste consultable (clic sur son nom). Enregistré (retire, v26).
function showRetired(b, on) { // affichage seul (chargement, mise en réserve)
  const show = (n, v) => { n.style.display = v ? '' : 'none'; if (!n.getAttribute('style')) n.removeAttribute('style'); };
  b.retire = on;
  show(b.g, !on);
  b.zone.style.display = on || b.reserve ? 'none' : '';
}
function setRetired(b, on) {
  if (!boardActOk(playerOfList(b.list)) || b.reserve || b.retire === on) { renderTracker(); return; }
  if (pending) { flashConfirm(); renderTracker(); return; }
  if (on) {
    if (selected === b) select(null);
    if (selected2 === b) setSelected2(null);
    if (hovered === b) hideTooltip();
    if (lastMove && lastMove.base === b) lastMove = null;
    showRetired(b, true);
  } else {
    showRetired(b, false);
    const p = freeSpotNear(b, b);
    if (p) { b.x = p.x; b.y = p.y; }
    placeBase(b);
  }
  scheduleNames();
  renderTracker();
  renderMeasure();
}
// Place libre la plus proche de p pour le socle b (hors des autres socles et des décors Impassable),
// en cercles de plus en plus grands (pas de 0,1") ; null si le plateau est plein
function freeSpotNear(b, p) {
  const shapes = blockingShapesFor(b);
  const free = q => shapes.every(sh => !insideShape(q, sh));
  const c = clampToBoard(b, p.x, p.y);
  if (free(c)) return c;
  for (let r = 0.1; r <= BOARD_SIZE * 1.5; r += 0.1) {
    const n = Math.max(12, Math.ceil(2 * Math.PI * r / 0.1));
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * i / n;
      const q = clampToBoard(b, c.x + r * Math.cos(a), c.y + r * Math.sin(a));
      if (free(q)) return q;
    }
  }
  return null;
}

// Garde le socle entièrement sur le plateau (les bords sont infranchissables)
function clampToBoard(b, x, y) {
  return {
    x: Math.min(BOARD_SIZE - b.r, Math.max(b.r, x)),
    y: Math.min(BOARD_SIZE - b.r, Math.max(b.r, y)),
  };
}

function select(b) {
  cardFocus = null; // carte de thème / Event / terrain / communale remplacée (ou fermée)
  if (b) selectDecor(null);
  if (selected) selected.g.classList.remove('selected');
  if (b !== selected || b === selected2) setSelected2(null); // autre figurine : la 2e sélection s'efface
  selected = b;
  if (b) b.g.classList.add('selected');
  notePicked(b); // en tête de la liste « Modèles » de son joueur (colonnes.js)
  updateFaceButton();
  if (isShootMode() || losShown || isCibleMode()) renderMeasure(); // distances de tir / ennemis qui voient (👁 LoS) / cibles
  renderTracker();                     // mise en évidence dans la liste des modèles
  renderCardPanel();
}

// ---- Suppression d'un socle, activations, compteurs PV / Ki ----------------------------
function removeBase(b) {
  const i = bases.indexOf(b);
  if (i < 0) return;
  bases.splice(i, 1);
  b.g.remove();
  b.zone.remove();
  scheduleNames();
  if (selected === b) selected = null;
  if (selected2 === b) setSelected2(null);
  if (cibles.fig === b) clearCibles();
  refreshContacts();
  if (pending && pending.base === b) closePending();
  if (hovered === b) hideTooltip();
  if (lastMove && lastMove.base === b) { lastMove = null; renderMeasure(); }
  renderTracker(); // liste des modèles du joueur
}

// Pastilles d'activation à l'arrière du socle (repère du socle : l'avant est vers -y) :
// pleine = activation disponible, vide = utilisée ; une 3e pastille seulement à 3 activations
function drawActivations(b) {
  b.actG.replaceChildren();
  const pr = Math.max(0.07, b.r * 0.16), y = b.r * 0.55, n = Math.max(MAX_ACTIVATIONS, b.act);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * pr * 2.6;
    el('circle', { cx: x, cy: y, r: pr, fill: i < b.act ? '#fff' : 'none', stroke: '#000',
      'stroke-width': 0.03 }, b.actG);
  }
}

// Remet toutes les figurines d'une liste à 2 activations (bouton manuel, jamais automatique)
function resetActivations(listKey) {
  if (!colEditable(playerOfList(listKey))) return;
  for (const b of bases) if (b.list === listKey && !b.elsewhere) { b.act = MAX_ACTIVATIONS; drawActivations(b); } // Flank : pas d'activation
  renderTracker();
}

// Ajoute / retire des compteurs de PV, de Ki ou d'activation, sans dépasser le maximum ni descendre sous 0
// ---- Équipements ajoutés en partie (Ticket 10 du 29/12/2026) -------------------------------------
// Choix : Enhancements / Equipment de la faction de la bande et cartes multi-factions (Ronin), ou texte
// libre (arme, effet sans carte). Aucun contrôle (coût, maximum, conditions) ; retirés par ↩ Réserve.
const EQUIP_MAX = 12;
const normEquipAjout = l => (Array.isArray(l) ? l : []).map(x => String(x).trim().slice(0, 60)).filter(Boolean).slice(0, EQUIP_MAX);
const equipCache = new Map(); // faction → listes (calculées une fois)
function equipChoices(key) {
  const band = bandOf(key), nom = band ? String(band.faction || '') : '';
  if (equipCache.has(nom)) return equipCache.get(nom);
  const facs = (window.CARTES && window.CARTES.factions) || [], fac = facs.find(f => f.nom === nom);
  const own = new Set(fac ? fac.cartes : []);
  const names = g => [...new Set(Object.entries(CARD_DB).filter(([id, c]) => c.genre === g && (own.has(id) || c.faction === 'Ronin'))
    .map(([, c]) => c.nom))].sort((a, b) => a.localeCompare(b));
  const r = { ameliorations: names('amelioration'), equipements: names('equipement') };
  equipCache.set(nom, r);
  return r;
}
function equipChanged(b) {
  renderTracker();
  if (selected === b) renderCardPanel();
}
function addEquip(b, nom) {
  const n = String(nom || '').trim().slice(0, 60);
  if (!n || !colEditable(playerOfList(b.list)) || b.equipAjout.length >= EQUIP_MAX) return;
  b.equipAjout.push(n);
  equipChanged(b);
}
function removeEquip(b, i) {
  if (!colEditable(playerOfList(b.list))) return;
  b.equipAjout.splice(i, 1);
  equipChanged(b);
}
// Ligne de la liste des modèles : équipements ajoutés (✕ pour retirer) et liste « ＋ Équipement… »
function equipRow(b, key) {
  const sel = elh('select', { className: 'equip-add', title: 'Ajouter un Enhancement, un Equipment ou une arme à cette figurine (pour information)' });
  const opt = (v, t) => elh('option', { value: v, textContent: t });
  sel.append(opt('', '＋ Équipement…'));
  // Cartes ajoutées à la liste quand on l'ouvre (page plus légère : une liste par figurine)
  const fill = () => {
    if (sel.options.length > 1) return;
    const ch = equipChoices(key);
    sel.append(elh('optgroup', { label: 'Equipment' }, ch.equipements.map(n => opt('c:' + n, n))),
      elh('optgroup', { label: 'Enhancements' }, ch.ameliorations.map(n => opt('c:' + n, n))),
      opt('libre', 'Autre (texte libre)…'));
  };
  sel.addEventListener('pointerdown', fill);
  sel.addEventListener('focus', fill);
  sel.addEventListener('keydown', fill);
  sel.disabled = b.equipAjout.length >= EQUIP_MAX;
  sel.addEventListener('change', () => {
    const v = sel.value;
    sel.blur();
    if (v === 'libre') { const t = prompt('Nom de l\'équipement, de l\'arme ou de l\'effet :', ''); if (t) addEquip(b, t); else renderTracker(); }
    else if (v.startsWith('c:')) addEquip(b, v.slice(2));
  });
  return elh('div', { className: 'mequip madd' }, [
    ...b.equipAjout.map((n, i) => elh('span', { className: 'equip-chip', title: 'Ajouté en partie' }, ['⚙ ' + n,
      elh('button', { textContent: '✕', title: 'Retirer cet équipement', onclick: e => { e.currentTarget.blur(); removeEquip(b, i); } })])),
    sel]);
}

function adjustStat(b, stat, delta) {
  if (!colEditable(playerOfList(b.list))) return; // en ligne : seulement ses propres figurines
  const max = stat === 'vie' ? b.vieMax : stat === 'ki' ? b.kiMax : ACT_LIMIT;
  b[stat] = Math.max(0, Math.min(max, b[stat] + delta));
  if (b.kami && stat === 'ki') b.vie = b.ki; // Kami : le Ki sert de PV
  b.g.classList.toggle('ko', b.vie === 0);
  scheduleNames(); // nom grisé à 0 PV
  drawActivations(b);
  renderTracker();
}
