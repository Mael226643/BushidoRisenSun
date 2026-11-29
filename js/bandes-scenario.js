// Bibliothèque des bandes (bandes d'exemple + bandes enregistrées) et mise en place d'un scénario (objectifs, zones).
// Fichier de l'application index.html, chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Scénarios ------------------------------------------------------------
// Liste déroulante (Scenario/scenarios.js) : place les objectifs (décors ronds
// [Impassable, Blocking, Small/Large], fixes) et les zones, et alimente le panneau de suivi
// à droite (tour, SP, VP, prières, VIM, alignements).
const SCENARIO_LIST = Array.isArray(window.SCENARIOS) ? window.SCENARIOS : [];
const OBJ_SIZES_MM = { Small: 30, Large: 50 };
const NEUTRAL_COLOR = '#e6c84a';
const MAX_TURN_VARIABLE = 7;
const scenarioLayer = document.getElementById('scenarioLayer');
const scenarioSelect = document.getElementById('scenarioSelect');
const objSizeSelect = document.getElementById('objSize');
let scenarioZones = [];   // { x, y, r, align, suit, g, circle }
let scen = null;          // état du scénario en cours (voir newScenarioState)

// ---- Bandes ----------------------------------------------------------------
// Bibliothèque de bandes : les 2 bandes d'exemple (socles.js, lecture seule) + les bandes créées
// dans l'éditeur, enregistrées dans le navigateur (localStorage) et exportables en .json.
// Bande : { id, nom, couleur, exemple?, modeles: [{ nom, taille, deplacement, vie, ki, traits: {…} }] }
const BAND_STORE_KEY = 'bushido-bandes';
const DEFAULT_COLORS = { j1: '#4a78c2', j2: '#b04a4a' };
let bandLibrary = [];
const chosenBand = { j1: null, j2: null }; // id de la bande jouée par chaque joueur
const newBandId = () => 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const userBands = () => bandLibrary.filter(b => !b.exemple);

// Nettoie une bande (fichier importé, sauvegarde, ancien format socles.js)
// Caractéristiques du constructeur (affichage seulement) : Mêlée, Tir, Ki généré, coûts de Ki Boost
function normStats(st) {
  const b = st && typeof st.boosts === 'object' && st.boosts ? st.boosts : {};
  return { melee: String(st.melee ?? ''), tir: String(st.tir ?? ''), kiStat: Number(st.kiStat) || 0,
    boosts: Object.fromEntries(['melee', 'tir', 'mv', 'ki'].filter(k => b[k] !== undefined && String(b[k]).trim()).map(k => [k, String(b[k])])) };
}
const BOOST_NAMES = { melee: 'Mêlée', tir: 'Tir', mv: 'Mv', ki: 'Ki' };
function statsText(st) {
  if (!st) return '';
  const boosts = Object.entries(st.boosts || {}).map(([k, v]) => `${BOOST_NAMES[k]} ${v}`).join(', ');
  return `Mêlée ${st.melee || '—'} · Tir ${st.tir || '—'} · Ki +${st.kiStat}/tour` + (boosts ? ` · Boost : ${boosts}` : '');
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
    exemple: src.exemple === true,
    modeles: raw.filter(m => BASE_SIZES[m.taille] !== undefined).slice(0, MAX_MODELS_PER_LIST).map(m => ({
      nom: String(m.nom || ''), taille: Number(m.taille),
      deplacement: num0(m.deplacement, 4), vie: num(m.vie, DEFAULT_VIE), ki: num0(m.ki, DEFAULT_KI),
      traits: traitFlags(m.traits || m), // nouveau format (traits: {…}) ou ancien (booléens à plat)
      ...(m.carte ? { carte: String(m.carte) } : {}),
      ...(m.carteId ? { carteId: String(m.carteId) } : {}), // identifiant exact (cartes.js)
      ...(m.vim === true ? { vim: true } : {}), // éligible VIM (constructeur)
      equipements: strs(m.equipements), // Enhancements / Equipment (constructeur) : affichés seulement
      ...(m.stats ? { stats: normStats(m.stats) } : {}),
      ...(m.kami === true ? { kami: true } : {}), // trait Kami : Ki = PV
    })),
    // Constructeur de bande : informations sans effet en jeu, et terrains de bande posés sur la table
    faction: src.faction ? String(src.faction) : '',
    theme: src.theme ? String(src.theme) : '',
    limiteRiz: Number(src.limiteRiz) || null,
    coutTotal: Number.isFinite(Number(src.coutTotal)) && src.coutTotal !== null ? Number(src.coutTotal) : null,
    evenements: (Array.isArray(src.evenements) ? src.evenements : [])
      .map(e => ({ nom: String(e.nom || '?'), cout: e.cout ?? null, texte: String(e.texte || '') })),
    communales: strs(src.communales),
    // Figurines invocables (constructeur) : posées en partie depuis la fiche du joueur
    invocations: (Array.isArray(src.invocations) ? src.invocations : []).filter(m => BASE_SIZES[m.taille] !== undefined).map(m => ({
      nom: String(m.nom || '?'), carte: String(m.carte || ''), ...(m.carteId ? { carteId: String(m.carteId) } : {}), taille: Number(m.taille),
      deplacement: num0(m.deplacement, 4), vie: num(m.vie, DEFAULT_VIE), ki: num0(m.ki, DEFAULT_KI),
      traits: traitFlags(m.traits || {}), max: Math.max(1, Number(m.max) || 1), ...(m.stats ? { stats: normStats(m.stats) } : {}),
      ...(m.kami === true ? { kami: true } : {}) })),
    terrains: (Array.isArray(src.terrains) ? src.terrains : []).map(t => ({
      ...normalizeDecor(t), // diametreMm (constructeur) ou diametre en pouces (bande déjà normalisée)
      auDeploiement: t.auDeploiement !== false, destructible: t.destructible === true })),
    ...(src.constructeur ? { constructeur: src.constructeur } : {}),
  };
}

function loadBandLibrary() {
  const ex = window.SOCLES || {};
  const examples = [['liste1', 'Exemple Joueur 1'], ['liste2', 'Exemple Joueur 2']]
    .filter(([k]) => ex[k])
    .map(([k, label]) => normalizeBand({ ...ex[k], nom: label, exemple: true }, 'exemple-' + k));
  let stored = [];
  try { stored = JSON.parse(localStorage.getItem(BAND_STORE_KEY) || '[]'); } catch { stored = []; }
  bandLibrary = [...examples, ...(Array.isArray(stored) ? stored : []).map(b => normalizeBand({ ...b, exemple: false }))];
  if (!bandOf('j1')) chosenBand.j1 = (bandLibrary[0] || {}).id || null;
  if (!bandOf('j2')) chosenBand.j2 = (bandLibrary[1] || bandLibrary[0] || {}).id || null;
}

// Bandes ajoutées / mises à jour depuis un autre onglet (constructeur : « Envoyer à l'application ») :
// relecture de la bibliothèque ; une bande choisie modifiée est replacée à l'étape Bandes
function syncBandsFromStorage() {
  const before = JSON.stringify([bandOf('j1'), bandOf('j2')]);
  loadBandLibrary();
  const changed = JSON.stringify([bandOf('j1'), bandOf('j2')]) !== before;
  if (changed && phase === 'bandes' && !pending) bandChanged(); else renderBandSection();
}
window.addEventListener('storage', e => { if (e.key === BAND_STORE_KEY) syncBandsFromStorage(); });

function persistBands() {
  try { localStorage.setItem(BAND_STORE_KEY, JSON.stringify(userBands())); }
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
const alignColor = a => a === 'j1' || a === 'j2' ? playerColor(a) : NEUTRAL_COLOR;
const alignLabel = a => a === 'neutre' ? 'Neutral' : `Friendly ${playerName(a)}`;
const scenarioDef = id => SCENARIO_LIST.find(s => s.id === id) || null;
const scenarioObjectives = () => decors.filter(d => d.objectif).sort((a, b) => a.objNum - b.objNum);

function newScenarioState(def) {
  const p = () => ({ sp: 0, vp: 0, prieres: def.prieres || 0, vim: '' });
  // vpStart : VP de chaque joueur au début du tour (pour savoir qui a marqué ce tour-ci — Decreasing)
  return { id: def.id, tour: 1, lastTurn: null, roll: null, notes: [], players: { j1: p(), j2: p() },
    vpStart: { j1: 0, j2: 0 } };
}

function fillScenarioSelect() {
  for (const s of SCENARIO_LIST) {
    const o = document.createElement('option');
    o.value = s.id;
    o.textContent = `${s.nom} (${s.niveau})`;
    scenarioSelect.appendChild(o);
  }
}

// Retire objectifs et zones du scénario en cours
function clearScenarioElements() {
  for (const d of scenarioObjectives()) removeDecor(d);
  for (const z of scenarioZones) z.g.remove();
  scenarioZones = [];
}

function createObjective(o, num, size) {
  const src = normalizeDecor({
    nom: `Objectif ${num}`, passage: 'Impassable', visibilite: 'Blocking', taille: size,
    forme: 'rond', diametreMm: OBJ_SIZES_MM[size], role: 'Objectif de scénario',
  });
  return createDecor({ ...src, objectif: true, align: alignForSide(o.align), objNum: num }, o.x, o.y, 0);
}

function createZone(z) {
  const r = z.diametre / 2;
  const g = el('g', { 'pointer-events': 'none' }, scenarioLayer);
  const circle = el('circle', { cx: z.x, cy: z.y, r, 'fill-opacity': 0.18, 'stroke-width': 2,
    'stroke-dasharray': '7 4', 'vector-effect': 'non-scaling-stroke' }, g);
  const t = el('text', { class: 'decor-label', x: z.x, y: z.y - r + 0.45, 'text-anchor': 'middle',
    'font-size': 0.38 }, g);
  t.textContent = `Zone ${z.diametre}"`;
  const zone = { x: z.x, y: z.y, r, diametre: z.diametre, align: alignForSide(z.align), suit: z.suitObjectif, g, circle };
  scenarioZones.push(zone);
  return zone;
}

// Met à jour couleurs des objectifs et des zones (une zone « suiveuse » prend l'alignement
// de l'objectif placé en son centre)
function refreshAlignments() {
  const objs = scenarioObjectives();
  for (const d of objs) d.fillEl.setAttribute('fill', alignColor(d.align));
  for (const z of scenarioZones) {
    if (z.suit !== undefined) {
      const o = objs.find(d => d.objNum === z.suit + 1);
      if (o) z.align = o.align;
    }
    z.circle.setAttribute('fill', alignColor(z.align));
    z.circle.setAttribute('stroke', alignColor(z.align));
  }
  refreshDecorWarnings(); // objectifs / zones ont pu changer : décors restreints à revérifier
}

// Applique un scénario. withObjectives = false au chargement d'une sauvegarde (les objectifs
// reviennent avec les décors enregistrés).
function applyScenario(id, { withObjectives = true, zoneAligns = null } = {}) {
  if (pending) cancelMove();
  clearScenarioElements();
  const def = scenarioDef(id);
  scen = def ? newScenarioState(def) : null;
  if (def) {
    const size = def.tailleObjectifs === 'choix' ? objSizeSelect.value : def.tailleObjectifs;
    if (withObjectives) def.objectifs.forEach((o, i) => createObjective(o, i + 1, size));
    def.zones.forEach((z, i) => {
      const zone = createZone(z);
      if (zoneAligns && zoneAligns[i]) zone.align = zoneAligns[i];
    });
    refreshAlignments();
  }
  renderTracker();
  renderMeasure();
}
