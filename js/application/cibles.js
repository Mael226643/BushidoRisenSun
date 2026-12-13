// Cibles d'une mêlée ou d'une charge (Ticket 18) : liste à cocher « 🎯 Cibles » de la barre du haut ;
// seules les zones de contrôle des cibles sont ignorées, celles des autres ennemis bloquent.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// cibles = { fig, liste } : figurine qui attaque et ses cibles (socles). Propre à une figurine : une autre
// figurine n'a pas de cible tant qu'on ne lui en choisit pas. Gardées par « Revenir », effacées par
// « Valider ». En ligne, envoyées avec l'état (rangs dans bases : mêmes tracés et repères chez
// l'adversaire) ; ignorées au chargement d'un fichier, comme le mouvement en cours.
const CIBLE_TYPES = ['melee', 'charge'];
const isCibleMode = () => CIBLE_TYPES.includes(moveTypeSelect.value);
let cibles = { fig: null, liste: [] };
const cibleBtn = document.getElementById('cibleBtn');
const cibleList = document.getElementById('cibleList');

const ciblesDe = b => (b && cibles.fig === b ? cibles.liste.filter(o => onTable().includes(o)) : []);
// Figurine dont on choisit les cibles : celle du déplacement en attente, sinon la sélection
const cibleFig = () => {
  const b = pending ? pending.base : selected;
  return b && onTable().includes(b) ? b : null;
};
const ecartSocles = (a, b) => Math.max(0, Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r);
const ennemisDe = b => onTable().filter(o => o.list !== b.list).sort((x, y) => ecartSocles(b, x) - ecartSocles(b, y));
const nomSocle = b => b.name || BASE_SIZES[b.sizeMm];

// La zone de contrôle de l'ennemi o bloque-t-elle la figurine b ? (shapesFor)
const zoneBloque = (b, o) => moveTypeSelect.value !== 'move' && !(isCibleMode() && ciblesDe(b).includes(o));

function setCible(b, o, on) {
  const l = ciblesDe(b).filter(x => x !== o);
  cibles = { fig: b, liste: on ? [...l, o] : l };
  renderMeasure();
}
function clearCibles() { cibles = { fig: null, liste: [] }; }

function ciblesForSync() {
  const l = ciblesDe(cibles.fig);
  return l.length ? { fig: bases.indexOf(cibles.fig), liste: l.map(o => bases.indexOf(o)) } : null;
}
function ciblesFromSync(c) {
  const fig = c && bases[Number(c.fig)];
  cibles = fig && Array.isArray(c.liste) ? { fig, liste: c.liste.map(i => bases[Number(i)]).filter(Boolean) } : { fig: null, liste: [] };
}

// ---- Bouton et liste à cocher ------------------------------------------------------------------
function refreshCibles() {
  document.getElementById('cibleGroup').hidden = !isCibleMode();
  if (!isCibleMode()) { cibleList.hidden = true; return; }
  const b = cibleFig(), l = ciblesDe(b), ennemis = b ? ennemisDe(b) : [];
  cibleBtn.disabled = !ennemis.length;
  cibleBtn.classList.toggle('manque', ennemis.length > 0 && !l.length);
  cibleBtn.textContent = '🎯 ' + (!b ? 'Cibles' : l.length > 1 ? `${l.length} cibles` : l.length ? nomSocle(l[0]) : 'Choisir une cible') + ' ▾';
  cibleBtn.title = !b ? 'Sélectionnez d\'abord une figurine sur la table'
    : l.length ? `Cibles de ${nomSocle(b)} : ${l.map(nomSocle).join(', ')} (leurs zones de contrôle sont ignorées)`
      : 'Sans cible, toutes les zones de contrôle ennemies bloquent';
  if (!ennemis.length) cibleList.hidden = true;
  if (cibleList.hidden) return;
  cibleList.replaceChildren(...ennemis.map(o => {
    const cb = elh('input', { type: 'checkbox', checked: l.includes(o) });
    cb.addEventListener('change', () => { cb.blur(); setCible(b, o, cb.checked); });
    return elh('label', {}, [cb, elh('span', { className: 'cnom', textContent: nomSocle(o) }),
      elh('span', { className: 'cdist', textContent: `${ecartSocles(b, o).toFixed(1)}"` })]);
  }));
}
function openCibles(on) {
  cibleList.hidden = !on;
  refreshCibles();
}

// Sur le plateau : cibles entourées (renderMeasure) ; rappel sans cible pendant un déplacement
function drawCibles() {
  refreshCibles();
  if (!isCibleMode()) return;
  const b = netLocked() ? cibles.fig : cibleFig();
  for (const o of ciblesDe(b)) {
    el('circle', { class: 'cible-ring', cx: o.x, cy: o.y, r: o.r + 0.14, fill: 'none', stroke: '#ffb020', 'stroke-width': 3,
      'stroke-dasharray': '7 4', 'vector-effect': 'non-scaling-stroke', 'pointer-events': 'none' }, trailLayer);
    const c = toScreen(o);
    const t = el('text', { class: 'measure-text', x: c.x + o.r * view.scale, y: c.y - o.r * view.scale, 'text-anchor': 'middle' }, overlay);
    t.textContent = '🎯';
  }
  if (netLocked() || !lastMove || lastMove.path < 1e-6 || ciblesDe(lastMove.base).length) return;
  const m = lastMove.base;
  if (m.evasive || passesThrough(m) || !ennemisDe(m).length) return;
  const c = toScreen(lastMove.end);
  const t = el('text', { class: 'measure-text', x: c.x, y: c.y - m.r * view.scale - 12, 'text-anchor': 'middle' }, overlay);
  t.textContent = '🎯 Choisissez une cible : les zones de contrôle ennemies bloquent';
}

cibleBtn.addEventListener('click', e => { e.currentTarget.blur(); openCibles(cibleList.hidden); });
// Clic ailleurs : liste refermée
document.addEventListener('pointerdown', e => {
  if (!cibleList.hidden && !document.getElementById('cibleGroup').contains(e.target)) cibleList.hidden = true;
}, true);
