// Décors posés sur la table : catalogue, création, affichage, glisser / tourner / supprimer.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Décors ---------------------------------------------------------------
// Catalogue chargé depuis Decors/decors.js ; le joueur pose les décors de son choix sur la table,
// les déplace (clic gauche) et les tourne (clic droit) tant qu'ils ne sont pas verrouillés.
const decorLayer = document.getElementById('decorLayer');
const decorCatalog = document.getElementById('decorCatalog');
const decorInfo = document.getElementById('decorInfo');
const decorLock = document.getElementById('decorLock');
const PASSAGE_COLORS = { Impassable: '#6b5b4e', Difficult: '#4d7fa6', Normal: '#9c8a5a', Ideal: '#c9b98f' };
const VIS_OPACITY = { Blocking: 0.95, Obscuring: 0.75, Enhancing: 0.8, Clear: 0.5 };
let nextDecorId = 1;
let selectedDecor = null;
let decorDrag = null;   // { d, pointerId, offX, offY }
let decorRot = null;    // { d, pointerId, startAngle, startPointer }

const DECOR_MAX_DEFAULT = 2; // pool limité : décors du même type au maximum sur la table
// Décor du catalogue → objet normalisé (dimensions en pouces)
function normalizeDecor(src) {
  const forme = src.forme === 'rond' ? 'rond' : 'rect';
  return {
    nom: src.nom || 'Décor',
    passage: src.passage || 'Normal',
    visibilite: src.visibilite || 'Clear',
    taille: src.taille || 'Zero',
    forme,
    largeur: forme === 'rect' ? Number(src.largeur) || 1 : 0,
    profondeur: forme === 'rect' ? Number(src.profondeur) || 1 : 0,
    diametre: forme === 'rond'
      ? (src.diametreMm ? Number(src.diametreMm) / MM_PER_INCH : Number(src.diametre) || 1) : 0,
    couleur: src.couleur || PASSAGE_COLORS[src.passage] || '#888',
    role: src.role || '',
    // restreint : une figurine ne peut pas y finir son mouvement (mur, Void Rift…) ; les
    // décors Impassable sont toujours restreints
    restreint: src.restreint === true,
    max: Number(src.max) > 0 ? Number(src.max) : DECOR_MAX_DEFAULT, // pool limité par type
    texte: src.texte ? String(src.texte) : '', // texte de la carte (terrains de bande)
  };
}

const decorCatalogList = (Array.isArray(window.DECORS) ? window.DECORS : []).map(normalizeDecor);

// Pool de décors limité : nombre de décors d'un type (même nom) posés sur la table, pour les deux
// joueurs ensemble ; les objectifs de scénario et les terrains de bande ne comptent pas
const decorCount = nom => decors.filter(d => !d.objectif && !d.bande && d.nom === nom).length;

// Met à jour « Rocher (1/2) » dans la liste et le bouton « Poser sur la table »
function refreshCatalogCounts() {
  if (!decorCatalogList.length) return;
  decorCatalogList.forEach((d, i) => {
    const o = decorCatalog.options[i];
    if (!o) return;
    const n = decorCount(d.nom);
    o.textContent = `${d.nom} (${n}/${d.max})`;
    o.disabled = n >= d.max && String(i) !== decorCatalog.value;
    o.style.color = n > d.max ? '#ff3b30' : '';
  });
  const cur = decorCatalogList[decorCatalog.value];
  document.getElementById('decorPlace').disabled = !cur || decorCount(cur.nom) >= cur.max;
  showCatalogInfo();
}

const decorDims = d => d.forme === 'rond'
  ? `rond, ${Math.round(d.diametre * MM_PER_INCH)} mm`
  : `${d.largeur}" × ${d.profondeur}"`;
const decorTraits = d => `[${d.passage}, ${d.visibilite}, ${d.taille}]`;

function fillCatalog() {
  decorCatalog.replaceChildren();
  decorCatalogList.forEach((d, i) => {
    const o = document.createElement('option');
    o.value = i;
    o.textContent = d.nom;
    decorCatalog.appendChild(o);
  });
  if (!decorCatalogList.length) {
    const o = document.createElement('option');
    o.textContent = 'Decors/decors.js introuvable ou vide';
    decorCatalog.appendChild(o);
    document.getElementById('decorPlace').disabled = true;
  }
  refreshCatalogCounts();
}

function showCatalogInfo() {
  const d = decorCatalogList[decorCatalog.value];
  decorInfo.innerHTML = '';
  if (!d) return;
  const add = (label, value) => {
    const line = document.createElement('div');
    line.innerHTML = `${label} : <b></b>`;
    line.querySelector('b').textContent = value;
    decorInfo.appendChild(line);
  };
  add('Traits', decorTraits(d));
  add('Taille', decorDims(d));
  if (d.role) add('Rôle', d.role);
  const n = decorCount(d.nom);
  add('Sur la table', `${n} / ${d.max}` + (n >= d.max ? ' (maximum atteint)' : ''));
  if (n > d.max) decorInfo.lastChild.querySelector('b').style.color = '#ff3b30';
}

// Crée et dessine un décor posé (x, y = centre, angle en degrés)
function createDecor(src, x, y, angle = 0) {
  const d = { ...src, id: nextDecorId++, x, y, angle, impassable: src.passage === 'Impassable' };
  const g = el('g', { class: 'decor' + (decorLock.checked && !d.bande ? ' locked' : '') + (d.bande ? ' band-terrain' : '') }, decorLayer);
  const op = VIS_OPACITY[d.visibilite] ?? 0.6;
  const shape = (attrs) => d.forme === 'rond'
    ? el('circle', { r: d.diametre / 2, ...attrs }, g)
    : el('rect', { x: -d.largeur / 2, y: -d.profondeur / 2, width: d.largeur, height: d.profondeur,
        rx: 0.1, ...attrs }, g);
  d.fillEl = shape({ fill: d.objectif ? alignColor(d.align) : d.couleur, 'fill-opacity': op });
  if (d.visibilite === 'Obscuring') shape({ fill: 'url(#hatch)' });
  if (d.visibilite === 'Enhancing') {
    // Double contour : décor surélevé
    if (d.forme === 'rond') el('circle', { r: Math.max(0, d.diametre / 2 - 0.25), fill: 'none',
      stroke: '#fff', 'stroke-opacity': 0.6, 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }, g);
    else el('rect', { x: -d.largeur / 2 + 0.25, y: -d.profondeur / 2 + 0.25,
      width: Math.max(0, d.largeur - 0.5), height: Math.max(0, d.profondeur - 0.5), rx: 0.1, fill: 'none',
      stroke: '#fff', 'stroke-opacity': 0.6, 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke' }, g);
  }
  // Contour selon le passage : plein épais (Impassable), tirets (Difficult), pointillés (Ideal)
  const dash = { Difficult: '6 4', Ideal: '2 3' }[d.passage] || 'none';
  shape({ class: 'decor-outline', fill: 'none', stroke: d.passage === 'Impassable' ? '#1a1a1a' : '#000',
    'stroke-opacity': 0.8, 'stroke-width': d.passage === 'Impassable' ? 3 : 1.5,
    'stroke-dasharray': dash, 'vector-effect': 'non-scaling-stroke' });
  // Terrain de bande : liseré de la couleur du joueur
  if (d.bande) d.ownerEl = shape({ fill: 'none', stroke: playerColor(d.owner), 'stroke-width': 3,
    'stroke-opacity': 0.9, 'stroke-dasharray': '2 2', 'vector-effect': 'non-scaling-stroke' });
  const label = el('text', { class: 'decor-label', 'text-anchor': 'middle', 'dominant-baseline': 'middle',
    'font-size': 0.38 }, g);
  label.textContent = d.objectif ? String(d.objNum) : d.nom; // objectif : numéro seulement

  d.g = g;
  g.addEventListener('pointerdown', e => startDecorPointer(e, d));
  g.addEventListener('pointerenter', e => showDecorTooltip(d, e));
  g.addEventListener('pointermove', e => { if (hovered === d) moveTooltip(e); });
  g.addEventListener('pointerleave', () => { if (hovered === d) hideTooltip(); });
  decors.push(d);
  placeDecor(d);
  refreshCatalogCounts();
  return d;
}

function placeDecor(d) {
  d.g.setAttribute('transform', `translate(${d.x} ${d.y}) rotate(${d.angle})`);
}

// Le centre du décor reste sur le plateau
const clampDecor = (x, y) => ({
  x: Math.min(BOARD_SIZE, Math.max(0, x)), y: Math.min(BOARD_SIZE, Math.max(0, y)),
});

function selectDecor(d) {
  if (selectedDecor) selectedDecor.g.classList.remove('selected');
  selectedDecor = d;
  if (d) { d.g.classList.add('selected'); select(null); }
  // Terrain de bande : sa carte s'affiche, comme pour une figurine
  if (d && d.bande && d.owner) showCardFocus({ key: d.owner, kind: 'terrain', idx: d.bandIdx }, { toggle: false });
}

function removeDecor(d) {
  const i = decors.indexOf(d);
  if (i < 0) return;
  decors.splice(i, 1);
  d.g.remove();
  if (selectedDecor === d) selectedDecor = null;
  if (hovered === d) hideTooltip();
  refreshDecorWarnings();
  refreshCatalogCounts();
}
