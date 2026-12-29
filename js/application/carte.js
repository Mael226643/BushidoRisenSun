// Carte (fiche) affichée à côté du plateau : figurine sélectionnée, thème, Events, terrains de bande,
// cartes communales ; place réservée à la carte de chaque côté du plateau.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Carte de la figurine sélectionnée --------------------------------------------
// Fiche au format du constructeur (fiche.js) d'après cartes.js : le socle retrouve son modèle dans
// la bande (srcIndex, ou invIdx pour une invocation), puis la carte par carteId, sinon par nom
// (de préférence dans la faction de la bande). Affichée contre le bord du plateau du côté du
// joueur (J1 à gauche, J2 à droite) ; ✕ la masque, « 🂠 Carte » la réactive (préférence du navigateur).
const CARD_PREF_KEY = 'bushido-carte-visible';
const cardPanel = document.getElementById('cardPanel');
const cardBtn = document.getElementById('cardBtn');
const CARD_DB = (window.CARTES && window.CARTES.cartes) || {};
let cardShown = true;
try { cardShown = localStorage.getItem(CARD_PREF_KEY) !== '0'; } catch { /* stockage indisponible */ }
let cardPanelKey = null; // évite de reconstruire (et de perdre le défilement) sans changement
let cardByName = null;
function cardsNamed(nom) {
  if (!cardByName) {
    cardByName = new Map();
    for (const c of Object.values(CARD_DB)) {
      const k = String(c.nom).toLowerCase();
      if (!cardByName.has(k)) cardByName.set(k, []);
      cardByName.get(k).push(c);
    }
  }
  return cardByName.get(String(nom || '').toLowerCase()) || [];
}
// Carte d'un nom, parmi les genres voulus, de préférence dans la faction de la bande
function findCard(nom, genres, band) {
  const list = cardsNamed(nom).filter(c => genres.includes(c.genre));
  if (list.length < 2) return list[0] || null;
  const fac = ((window.CARTES && window.CARTES.factions) || []).find(f => band && f.nom === band.faction);
  return (fac && list.find(c => fac.cartes.includes(c.id))) || list[0];
}
function bandModelOf(b) {
  const band = bandOf(playerOfList(b.list));
  if (!band) return { band: null, m: null };
  const m = b.invoque ? (band.invocations || [])[b.invIdx] : band.modeles[b.srcIndex];
  return { band, m: m || null };
}
function cardOfBase(b) {
  const { band, m } = bandModelOf(b);
  if (!m) return null;
  const byId = m.carteId && CARD_DB[m.carteId];
  return byId || (m.carte ? findCard(m.carte, ['profil', 'invocation'], band) : null);
}

// Carte affichée sans figurine : thème, Event, terrain de bande ou carte communale d'un joueur
// ({ key: 'j1' | 'j2', kind: 'theme' | 'evenement' | 'terrain' | 'communale' | 'modele', idx }), ou
// figurine retirée du plateau (kind 'modele', idx = rang dans bases). Locale.
let cardFocus = null;
function focusInfo(f) {
  if (f && f.kind === 'modele') { // figurine retirée du plateau
    const b = bases[f.idx];
    if (!b || !b.retire) return null;
    const c = cardOfBase(b);
    return { c, nom: b.name || (c && c.nom) || BASE_SIZES[b.sizeMm], label: 'Retirée du plateau',
      texte: c ? '' : (statsText(b.stats, b.move) || 'Pas de carte pour cette figurine') };
  }
  const band = f && bandOf(f.key);
  if (!band) return null;
  if (f.kind === 'theme') {
    if (!band.theme) return null;
    const byId = band.constructeur && CARD_DB[band.constructeur.theme];
    return { c: byId && byId.genre === 'theme' ? byId : findCard(band.theme, ['theme'], band), nom: band.theme, label: 'Thème', texte: '' };
  }
  if (f.kind === 'evenement') {
    const ev = band.evenements[f.idx];
    return ev ? { c: findCard(ev.nom, ['evenement', 'autre'], band), nom: ev.nom, label: 'Event', texte: ev.texte || '', cout: ev.cout, x: ev.x } : null;
  }
  if (f.kind === 'terrain') {
    const t = band.terrains[f.idx];
    return t ? { c: findCard(t.nom, ['terrain'], band), nom: t.nom, label: 'Terrain',
      texte: [`${decorTraits(t)} — ${decorDims(t)}`, t.texte].filter(Boolean).join('\n') } : null;
  }
  if (f.kind === 'communale') {
    const n = band.communales[f.idx];
    return n ? { c: findCard(n, ['communale'], band), nom: n, label: 'Carte communale', texte: '' } : null;
  }
  return null;
}
const hasFocusCard = f => { const i = focusInfo(f); return !!(i && (i.c || i.texte)); };
const sameFocus = (a, b) => !!a && !!b && a.key === b.key && a.kind === b.kind && a.idx === b.idx;
// Clic sur un nom : affiche la carte (un second clic sur le même nom la ferme)
function showCardFocus(f, { toggle = true } = {}) {
  if (!hasFocusCard(f)) return;
  const close = toggle && sameFocus(cardFocus, f);
  if (selected) select(null);
  cardFocus = close ? null : f;
  if (!close && !cardShown) { setCardShown(true); return; }
  renderCardPanel();
  renderTracker(); // nom en surbrillance dans la colonne
}
const cardSide = () => (cardFocus ? cardFocus.key : selected ? playerOfList(selected.list) : null);
const anyBandCards = () => ['j1', 'j2'].some(k => {
  const band = bandOf(k);
  return !!band && !!(band.theme || band.evenements.length || band.terrains.length || band.communales.length);
});

function renderFocusCard() {
  const info = focusInfo(cardFocus);
  if (!info || !(info.c || info.texte)) { cardFocus = null; return false; }
  const c = info.c;
  const key = ['F', cardFocus.key, cardFocus.kind, cardFocus.idx, c ? c.id : info.nom].join('|');
  cardPanel.hidden = false;
  cardPanel.style.setProperty('--pc', alignColor(cardFocus.key));
  if (key !== cardPanelKey) {
    cardPanelKey = key;
    const title = cardPanel.querySelector('.cp-title');
    title.replaceChildren(info.nom);
    // Coût réel de la bande (coût variable : X choisi dans le constructeur), sinon celui de la carte
    const cout = Number.isFinite(info.x) ? info.cout : c ? c.cout : info.cout;
    const sub = [info.label, Number(cout) > 0 ? `${cout} riz` : '', Number.isFinite(info.x) ? `X = ${info.x}` : '',
      ((c && c.types) || []).join(', ')].filter(Boolean).join(' · ');
    title.append(elh('span', { className: 'cp-sub', textContent: sub }));
    const body = cardPanel.querySelector('.cp-body');
    body.replaceChildren(c ? window.Fiche.ficheOf(c) : elh('div', { className: 'fiche cp-text', textContent: info.texte }));
    body.scrollTop = 0;
  }
  positionCardPanel();
  positionConfirm();
  return true;
}

function renderCardPanel() {
  cardBtn.classList.toggle('active', cardShown);
  if (cardFocus && cardShown && renderFocusCard()) return;
  const b = selected;
  const c = b && cardShown ? cardOfBase(b) : null;
  if (!c) { cardPanel.hidden = true; cardPanelKey = null; positionConfirm(); return; }
  const { band } = bandModelOf(b);
  const ups = [...(b.equipements || []), ...(b.equipAjout || [])].map(n => ({ n, c: findCard(n, ['amelioration', 'equipement'], band) }));
  const key = [b.id, c.id, b.name, ...ups.map(u => u.n), ...b.effetsTheme].join('|');
  cardPanel.hidden = false;
  cardPanel.style.setProperty('--pc', b.color);
  if (key !== cardPanelKey) {
    cardPanelKey = key;
    const title = cardPanel.querySelector('.cp-title');
    title.replaceChildren(b.name || c.nom);
    const sub = [b.name && b.name !== c.nom ? c.nom : '', c.cout !== null && c.cout !== undefined ? `${c.cout} riz` : '',
      (c.types || []).join(', ')].filter(Boolean).join(' · ');
    if (sub) title.append(elh('span', { className: 'cp-sub', textContent: sub }));
    const body = cardPanel.querySelector('.cp-body');
    body.replaceChildren(window.Fiche.ficheOf(c));
    for (const u of ups) {
      const box = elh('div', { className: 'cp-up fiche' });
      box.append(elh('div', { className: 'fig', textContent: u.c
        ? `${u.c.genre === 'equipement' ? 'Equipment' : 'Enhancement'} : ${u.c.nom}${u.c.cout ? ` (${u.c.cout} riz)` : ''}` : u.n }));
      if (u.c) box.append(...window.Fiche.ficheOf(u.c).childNodes);
      body.append(box);
    }
    // Effets permanents du thème de la bande sur cette figurine
    if (b.effetsTheme.length) {
      body.append(elh('div', { className: 'cp-up fiche' }, [
        elh('div', { className: 'fig', textContent: 'Thème' + (band && band.theme ? ' : ' + band.theme : '') }),
        ...b.effetsTheme.map(t => elh('div', { textContent: t }))]));
    }
    body.scrollTop = 0;
  }
  positionCardPanel();
  positionConfirm();
}

// Contre le bord du plateau (au-delà de la réserve si elle est affichée), sans sortir de la zone
function positionCardPanel() {
  const side = cardSide();
  if (cardPanel.hidden || !side) return;
  const r = svg.getBoundingClientRect();
  const gap = 12;
  const out = reserveShown() ? RES_GAP + RES_W : 0;
  const left = side === 'j1';
  // Largeur adaptée à la place libre à côté du plateau (240 à 320 px) ; sinon la carte passe
  // par-dessus le bord du plateau
  const space = left ? view.tx - out * view.scale - gap - 8 : r.width - (view.tx + (BOARD_SIZE + out) * view.scale) - gap - 8;
  const w = Math.round(Math.max(240, Math.min(320, space)));
  cardPanel.style.width = w + 'px';
  let x = left ? view.tx - out * view.scale - w - gap : view.tx + (BOARD_SIZE + out) * view.scale + gap;
  x = Math.max(8, Math.min(r.width - w - 8, x));
  const y = Math.max(8, Math.min(r.height - 160, view.ty));
  cardPanel.style.left = x + 'px';
  cardPanel.style.top = y + 'px';
  cardPanel.style.maxHeight = Math.max(150, r.height - y - 8) + 'px';
}

function setCardShown(on) {
  cardShown = on;
  try { localStorage.setItem(CARD_PREF_KEY, on ? '1' : '0'); } catch { /* stockage indisponible */ }
  fitView(); // plateau réduit (ou agrandi) pour laisser la place à la carte
  renderCardPanel();
}

// Pixels réservés de chaque côté du plateau pour la carte (largeur minimale 240 + marges)
const CARD_ROOM = 262;
const cardRoom = () => (cardShown && (bases.some(b => cardOfBase(b)) || anyBandCards()) ? CARD_ROOM : 0);
