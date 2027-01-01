// Bibliothèque des bandes (enregistrées dans le navigateur, une liste par joueur) ;
// bande choisie par chaque joueur, nom et couleur du joueur.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Bandes ----------------------------------------------------------------
// Bibliothèque de bandes : bandes importées, créées dans l'éditeur ou envoyées par le constructeur,
// enregistrées dans le navigateur (localStorage) et exportables en .json. Pas de bande d'exemple.
// Chaque bande appartient à un joueur (joueur: 'j1' | 'j2') et n'apparaît que dans sa liste ;
// sans joueur (bandes enregistrées avant les listes par joueur) : dans les deux listes.
// Bande : { id, nom, couleur, joueur?, modeles: [{ nom, taille, deplacement, vie, ki, traits: {…} }] }
const BAND_STORE_KEY = 'bushido-bandes';
const DEFAULT_COLORS = { j1: '#4a78c2', j2: '#b04a4a' };
let bandLibrary = [];
const chosenBand = { j1: null, j2: null }; // id de la bande jouée par chaque joueur
const newBandId = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// Bandes de la liste d'un joueur (+ sa bande choisie, même si elle appartient à l'autre joueur)
const bandsFor = key => bandLibrary.filter(b => !b.joueur || b.joueur === key || b.id === chosenBand[key]);
// Première bande de la liste d'un joueur, si possible autre que celle de l'adversaire
const firstBandFor = key => {
  const list = bandLibrary.filter(b => !b.joueur || b.joueur === key);
  return (list.find(b => b.id !== chosenBand[otherPlayer(key)]) || list[0] || {}).id || null;
};

// Nettoie une bande (fichier importé, sauvegarde, ancien format socles.js)
// Caractéristiques du constructeur (affichage seulement) : Mêlée, Tir, Ki généré, coûts de Ki Boost
function normStats(st) {
  const b = st && typeof st.boosts === 'object' && st.boosts ? st.boosts : {};
  return { melee: String(st.melee ?? ''), tir: String(st.tir ?? ''), kiStat: Number(st.kiStat) || 0,
    boosts: Object.fromEntries(['melee', 'tir', 'mv', 'ki'].filter(k => b[k] !== undefined && String(b[k]).trim()).map(k => [k, String(b[k])])) };
}
// Ligne de caractéristiques (liste des modèles, info-bulle) : chaque Ki Boost collé à sa caractéristique,
// « Mêlée 2 (boost 3) » ; Mv (déplacement mv) seulement s'il a un boost
function statsText(st, mv) {
  if (!st) return '';
  const bo = st.boosts || {}, boosted = (txt, k) => (bo[k] ? `${txt} (boost ${bo[k]})` : txt);
  const parts = [boosted(`Mêlée ${st.melee || '—'}`, 'melee'), boosted(`Tir ${st.tir || '—'}`, 'tir')];
  if (bo.mv) parts.push(boosted(`Mv ${mv || '—'}`, 'mv'));
  parts.push(boosted(`Ki +${st.kiStat}/tour`, 'ki'));
  return parts.join(' · ');
}

function normalizeBand(src, id) {
  const raw = Array.isArray(src.modeles) ? src.modeles : Array.isArray(src.socles) ? src.socles : [];
  const num = (v, d) => (Number(v) > 0 ? Number(v) : d);
  const num0 = (v, d) => (v !== undefined && v !== null && v !== '' && Number(v) >= 0 ? Number(v) : d); // 0 permis
  const strs = a => (Array.isArray(a) ? a.map(String) : []);
  return {
    id: id || src.id || newBandId(),
    nom: String(src.nom || 'Bande sans nom'),
    couleur: /^#[0-9a-f]{6}$/i.test(src.couleur) ? src.couleur : '#888888',
    ...(src.joueur === 'j1' || src.joueur === 'j2' ? { joueur: src.joueur } : {}),
    modeles: raw.filter(m => BASE_SIZES[m.taille] !== undefined).slice(0, MAX_MODELS_PER_LIST).map(m => ({
      nom: String(m.nom || ''), taille: Number(m.taille), ...(normGabarit(m.gabarit) ? { gabarit: m.gabarit } : {}), // taille (constructeur)
      deplacement: num0(m.deplacement, 4), vie: num(m.vie, DEFAULT_VIE), ki: num0(m.ki, DEFAULT_KI),
      traits: traitFlags(m.traits || m), // nouveau format (traits: {…}) ou ancien (booléens à plat)
      ...(m.carte ? { carte: String(m.carte) } : {}),
      ...(m.carteId ? { carteId: String(m.carteId) } : {}), // identifiant exact (cartes.js)
      ...(m.vim === true ? { vim: true } : {}), // éligible VIM (constructeur)
      equipements: strs(m.equipements), // Enhancements / Equipment (constructeur) : affichés seulement
      ...(Array.isArray(m.effetsTheme) && m.effetsTheme.length ? { effetsTheme: strs(m.effetsTheme) } : {}), // effets permanents du thème (affichés)
      ...(m.stats ? { stats: normStats(m.stats) } : {}),
      ...(m.kami === true ? { kami: true } : {}), // trait Kami : Ki = PV
    })),
    // Constructeur de bande : informations sans effet en jeu, et terrains de bande posés sur la table
    faction: src.faction ? String(src.faction) : '',
    theme: src.theme ? String(src.theme) : '',
    limiteRiz: Number(src.limiteRiz) || null,
    coutTotal: Number.isFinite(Number(src.coutTotal)) && src.coutTotal !== null ? Number(src.coutTotal) : null,
    evenements: (Array.isArray(src.evenements) ? src.evenements : [])
      .map(e => ({ nom: String(e.nom || '?'), cout: e.cout ?? null, ...(Number.isFinite(e.x) ? { x: e.x } : {}), texte: String(e.texte || '') })), // x : valeur de X (coût variable)
    communales: strs(src.communales),
    // Figurines invocables (constructeur) : max figurines par invocation, dans la réserve « Invocations » ;
    // equipements[n] = Enhancements / Equipment de la n-ième figurine, effetsTheme = effets du thème
    invocations: (Array.isArray(src.invocations) ? src.invocations : []).filter(m => BASE_SIZES[m.taille] !== undefined).map(m => ({
      nom: String(m.nom || '?'), carte: String(m.carte || ''), ...(m.carteId ? { carteId: String(m.carteId) } : {}), taille: Number(m.taille),
      ...(normGabarit(m.gabarit) ? { gabarit: m.gabarit } : {}),
      deplacement: num0(m.deplacement, 4), vie: num(m.vie, DEFAULT_VIE), ki: num0(m.ki, DEFAULT_KI),
      traits: traitFlags(m.traits || {}), max: Math.max(1, Number(m.max) || 1), ...(m.stats ? { stats: normStats(m.stats) } : {}),
      ...(m.kami === true ? { kami: true } : {}),
      ...(Array.isArray(m.equipements) ? { equipements: m.equipements.map(x => strs(Array.isArray(x) ? x : [])) } : {}),
      ...(Array.isArray(m.effetsTheme) && m.effetsTheme.length ? { effetsTheme: strs(m.effetsTheme) } : {}) })),
    terrains: (Array.isArray(src.terrains) ? src.terrains : []).map(t => ({
      ...normalizeDecor(t), // diametreMm (constructeur) ou diametre en pouces (bande déjà normalisée)
      auDeploiement: t.auDeploiement !== false, destructible: t.destructible === true })),
    ...(src.constructeur ? { constructeur: src.constructeur } : {}),
  };
}

// pick : un joueur sans bande prend la première de sa liste (pas en ligne : le choix passe par la main)
function loadBandLibrary({ pick = true } = {}) {
  let stored = [];
  try { stored = JSON.parse(localStorage.getItem(BAND_STORE_KEY) || '[]'); } catch { stored = []; }
  bandLibrary = (Array.isArray(stored) ? stored : []).filter(b => b && typeof b === 'object').map(b => normalizeBand(b));
  for (const key of ['j1', 'j2']) {
    if (!bandOf(key)) chosenBand[key] = pick ? firstBandFor(key) : null;
  }
}

// Bandes ajoutées / mises à jour depuis un autre onglet (constructeur : « Envoyer à l'application ») :
// relecture de la bibliothèque ; une bande choisie modifiée est replacée à l'étape Bandes
function syncBandsFromStorage() {
  const before = JSON.stringify([bandOf('j1'), bandOf('j2')]);
  loadBandLibrary({ pick: !net.active });
  const changed = JSON.stringify([bandOf('j1'), bandOf('j2')]) !== before;
  if (changed && phase === 'bandes' && !pending) bandChanged(); else renderBandSection();
}
window.addEventListener('storage', e => { if (e.key === BAND_STORE_KEY) syncBandsFromStorage(); });

function persistBands() {
  try { localStorage.setItem(BAND_STORE_KEY, JSON.stringify(bandLibrary)); }
  catch { alert('Impossible d\'enregistrer dans le navigateur : exportez la bande dans un fichier.'); }
}

function bandOf(key) { return bandLibrary.find(b => b.id === chosenBand[key]) || null; }

const playerName = key => (bandOf(key) || {}).nom || (key === 'j1' ? 'Joueur 1' : 'Joueur 2');
// Couleur de la bande ; si les deux bandes ont la même, le Joueur 2 prend une couleur de secours
function playerColor(key) {
  const c1 = (bandOf('j1') || {}).couleur || DEFAULT_COLORS.j1;
  if (key === 'j1') return c1;
  const c2 = (bandOf('j2') || {}).couleur || DEFAULT_COLORS.j2;
  return c2.toLowerCase() !== c1.toLowerCase() ? c2
    : (c1.toLowerCase() === DEFAULT_COLORS.j2 ? DEFAULT_COLORS.j1 : DEFAULT_COLORS.j2);
}
