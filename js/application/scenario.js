// Scénario : liste des scénarios, objectifs (décors fixes) et zones, alignements (Friendly / Neutral).
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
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
