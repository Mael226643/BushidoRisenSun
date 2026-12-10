// Constantes, état de la bande (state), raccourci $, coûts en riz, ajout / retrait de cartes.
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

const DATA = window.CARTES || { factions: [], cartes: {} };
const CARDS = DATA.cartes;
const MAX_MODELS = 15;
const GENRE_LABEL = { amelioration: 'Enhancement', equipement: 'Equipment', evenement: 'Event', autre: 'Autre',
  terrain: 'Terrain', communale: 'Communale', theme: 'Thème', profil: 'Profil', invocation: 'Invocation' };

// ---- État ---------------------------------------------------------------------------
// items : cartes choisies — { uid, id, slots?: [bool], tailles?: [mm], inv?: { i: true } (figurine i invoquée),
// cible?: 'uid:slot', auDeploiement?, x? (coût variable) }
// Identifiant de la bande dans la bibliothèque de l'application (stable : un nouvel envoi la met à jour)
const newAppId = () => 'cb-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);

let state = blankState();
let nextUid = 1;

function blankState() {
  return { nom: 'Nouvelle bande', couleur: '#4a78c2', faction: (DATA.factions[0] || {}).id || '',
    limite: 100, theme: '', items: [], appId: newAppId(), reserveLimite: 0, hiredSwords: false };
}

const $ = id => document.getElementById(id);

const card = id => CARDS[id];
const faction = () => DATA.factions.find(f => f.id === state.faction) || { cartes: [], nom: '?' };
// Cartes de la faction ; les cartes « conditionnelles » (masquées par défaut dans les données, ex.
// Hiroto avec le thème Brotherhood) sont autorisées quand le thème choisi les permet
const conditional = id => (faction().conditionnelles || []).includes(id);
const allowed = id => faction().cartes.includes(id)
  || (conditional(id) && ((!!themeRules() && cardPermitted(card(id)) === true) || unlockedBy(card(id)).length > 0));
const genreOf = it => (card(it.id) || {}).genre;
// Cartes de la bande (hors réserve de tournoi)
const mainItems = () => state.items.filter(it => !it.reserve);
const reserveItems = () => state.items.filter(it => it.reserve);
const itemsOf = (...genres) => mainItems().filter(it => genres.includes(genreOf(it)));
const isRonin = c => c.faction === 'Ronin';
// Bande Ronin (faction « Ronin » du convertisseur, Ticket 7) : les Ronin y sont chez eux
const roninBand = () => state.faction === 'ronin';
// Ronin venu d'ailleurs : figurine Ronin dans une bande d'une autre faction
const outsider = c => isRonin(c) && !roninBand();
// Cartes de figurines : profils et cartes de référence d'invocation (sans coût)
const isFigCard = c => !!c && (c.genre === 'profil' || c.genre === 'invocation');
// Figurine i d'une carte de la bande cochée « invocation » (toujours pour une carte de référence) :
// hors du total de riz, de la limite de 15 et des avertissements de recrutement (choix de l'utilisateur)
const invSlot = (it, i) => genreOf(it) === 'invocation' || !!(it.inv && it.inv[i]);
const recSlot = (it, i) => !!(it.slots && it.slots[i]) && !invSlot(it, i);
// Carte dont toutes les figurines choisies sont invoquées : pas recrutée
const summonOnly = it => isFigCard(card(it.id)) && !!it.slots && it.slots.some(Boolean) && !it.slots.some((s, i) => recSlot(it, i));
// Cartes de la bibliothèque Ronin des données officielles autres que profils / thèmes / invocations
// (Events, Enhancements, Equipment, terrains) : communes à toutes les factions, affichées « Multi-factions »
const isMulti = c => isRonin(c) && !['profil', 'theme', 'invocation'].includes(c.genre);
// Caractéristiques affichées en jeu : Mêlée, Tir, Ki généré, coûts de Ki Boost
// Trait Kami : le Ki sert de points de vie (KAMI Wounds)
const isKami = f => /(^|[ ,])Kami\b(?!\s*\])/.test(f.traitsTexte || '');
const statsOf = f => ({ melee: f.melee || '', tir: f.tir || '', kiStat: f.kiStat ?? 0, boosts: { ...(f.boosts || {}) } });
// VIM (scénarios) : figurine Unique, ni Insignificant, ni Animal, ni Abomination
const vimOk = (c, f) => c.genre === 'profil' && !!c.unique
  && !(c.types || []).some(t => t === 'Animal' || t === 'Abomination')
  && !(f ? [f] : c.figurines).some(x => /\bInsignificant\b/.test(x.traitsTexte || ''));
const fmtCost = v => (v === null || v === undefined ? '—' : String(v));

// Coût d'une carte choisie (profil : coût de la carte + figurines choisies)
// Coût variable écrit sur la carte : « X is equal to 3 per model bought on the Attached card »
const perModelCost = c => { const m = String(c.texte || '').match(/X is equal to (\d+) per model bought on the Attached card/i); return m ? Number(m[1]) : 0; };
// Coût variable des données officielles (c.coutX = { par, nom, min, max? }) : coût = cout + X × par,
// X choisi par le joueur dans la bande (it.x ; 1 par défaut, ou le minimum de la carte)
const defaultX = c => Math.max(1, Number(c.coutX && c.coutX.min) || 0);
const itemX = it => { const c = card(it.id); return Number.isFinite(it.x) ? it.x : c && c.coutX ? defaultX(c) : 0; };
// « 1 + X », « X », « X − 1 », « 2 + 2X »
function fmtX(c) {
  const b = Number(c.cout) || 0, p = Number(c.coutX.par) || 1, x = p === 1 ? 'X' : `${p}X`;
  return b > 0 ? `${b} + ${x}` : b < 0 ? `${x} − ${-b}` : x;
}
// Carte achetable une fois par figurine de la carte ciblée (Fresh, Ijimyo's Masks…)
const perModelMax = c => /as many models as there are Wound Tracks|bought for as many models/i.test(String(c.texte || ''));
// Figurines choisies sur la carte de profil de la figurine ciblée par un Enhancement
function targetCardCount(it) {
  const uid = String(it.cible || '').split(':')[0];
  const t = state.items.find(x => String(x.uid) === uid);
  return t && t.slots ? t.slots.filter(Boolean).length : 0;
}
// Modificateurs de coût répétés des données (Celestial : +1 par Celestial de la bande, Ton : -1 par Shamed)
function modsCost(c) {
  if (!c.coutMods) return 0;
  const models = chosenModels();
  return c.coutMods.reduce((s, m) => {
    const n = models.filter(x => termTrue(m.par, x) === true).length;
    return s + m.delta * Math.floor(n / (m.tous || 1));
  }, 0);
}
function itemCost(it) {
  const c = card(it.id);
  if (!c) return 0;
  if (genreOf(it) === 'invocation' || summonOnly(it)) return 0; // figurines invoquées : hors du total
  if (isSummonKey(it.cible)) return 0; // rattaché à une figurine invoquée : coût 0 (choix de l'utilisateur)
  if (c.genre !== 'profil') {
    if (c.coutX) return (Number(c.cout) || 0) + (Number(c.coutX.par) || 1) * itemX(it);
    const per = perModelCost(c);
    return per && it.cible ? per * Math.max(1, targetCardCount(it)) : Number(c.cout) || 0;
  }
  const raw = (Number(c.cout) || 0) + c.figurines.reduce((s, f, i) => s + (recSlot(it, i) ? Number(f.cout) || 0 : 0), 0);
  // Prix groupé quand toutes les figurines sont prises (« 30 for Both », thème « 28 Rice for both »)
  const group = groupCost(c, it);
  if (group !== null) return group + modsCost(c);
  const v = raw - themeDiscount(it) + modsCost(c);
  return raw > 0 ? Math.max(1, v) : v; // jamais sous 1 riz (une carte gratuite reste gratuite)
}
// Prix groupé d'une carte à plusieurs figurines, toutes prises : celui du thème s'il y en a un,
// sinon celui de la carte (coutGroupe) ; null = pas de prix groupé
function groupCost(c, it) {
  if (c.figurines.length < 2 || !it.slots || !c.figurines.every((f, i) => recSlot(it, i))) return null;
  const g = (themeRules()?.groupes || []).find(x => termTrue(x.term, modelOf(c)) === true);
  if (g) return g.prix;
  return c.coutGroupe ? Number(c.coutGroupe) : null;
}
// Réduction du thème (« X models cost -1 Rice ») : -1 par figurine concernée, sans descendre sous 1
function themeDiscount(it) {
  const rules = themeRules();
  const c = card(it.id);
  if (!rules || !rules.reductions.length || !c || c.genre !== 'profil') return 0;
  let d = 0;
  c.figurines.forEach((f, i) => {
    if (!recSlot(it, i)) return;
    const m = { c, f, nom: c.figurines.length > 1 ? f.nom : c.nom };
    const price = c.figurines.length > 1 ? Number(f.cout) || 0 : Number(c.cout) || 0;
    if (price > 1 && rules.reductions.some(x => termTrue(x, m) === true)) d += 1;
  });
  return d;
}
function totalCost() {
  let t = mainItems().reduce((s, it) => s + itemCost(it), 0);
  if (state.theme && card(state.theme)) t += Number(card(state.theme).cout) || 0;
  return t;
}

// Figurines recrutées (choisies, non invoquées) : { key: 'uid:i', it, c, f, i, taille, label }
function chosenModels() {
  const out = [];
  for (const it of itemsOf('profil')) {
    const c = card(it.id);
    c.figurines.forEach((f, i) => {
      if (!recSlot(it, i)) return;
      // Nom donné par le joueur (it.noms[i]), sinon nom de la carte / de la figurine
      const base = c.figurines.length > 1 ? f.nom : c.nom;
      const custom = it.noms && String(it.noms[i] || '').trim();
      const nom = custom || base;
      const label = c.figurines.length > 1 || custom ? `${nom} (${c.nom})` : c.nom;
      out.push({ key: `${it.uid}:${i}`, it, c, f, i, taille: it.tailles[i] || f.tailles[0], label, nom });
    });
  }
  return out;
}

// ---- Ajout / retrait ----------------------------------------------------------------
function addCard(id) {
  const c = card(id);
  if (!c) return;
  const it = { uid: nextUid++, id };
  if (isFigCard(c)) {
    let first = true;
    it.slots = c.figurines.map(f => { const on = f.obligatoire || first; first = false; return on; });
    it.tailles = c.figurines.map(f => f.tailles[0]);
  }
  if (c.genre === 'amelioration' || c.genre === 'equipement') it.cible = '';
  if (c.genre === 'terrain') it.auDeploiement = !c.enJeu;
  if (c.coutX) it.x = defaultX(c);
  state.items.push(it);
  changed();
}
function removeItem(uid) {
  const it = state.items.find(x => x.uid === uid);
  state.items = state.items.filter(x => x.uid !== uid);
  // Détache les Enhancements rattachés aux figurines de ce profil
  if (it && isFigCard(card(it.id))) {
    for (const u of state.items) if (u.cible && u.cible.startsWith(uid + ':')) u.cible = '';
  }
  changed();
}
