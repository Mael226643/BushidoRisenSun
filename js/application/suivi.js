// Interface commune : fenêtres (ouvrir / fermer), info-bulle, suivi de partie (bandeau du haut,
// aperçu du scénario).
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Fenêtres (aide, scénario) --------------------------------------------
const openModal = m => { m.hidden = false; };
function closeModal(m) { m.hidden = true; }
const openModalEl = () => document.querySelector('.modal:not([hidden])');
for (const m of document.querySelectorAll('.modal')) {
  m.addEventListener('click', e => { if (e.target === m) closeModal(m); }); // clic sur le fond
  m.querySelector('.modal-close').addEventListener('click', () => closeModal(m));
}

// ---- Rendu du suivi de partie ---------------------------------------------
const elh = (tag, props = {}, children = []) => {
  const n = document.createElement(tag);
  Object.assign(n, props);
  for (const c of [].concat(children)) n.append(c);
  return n;
};

// Point d'entrée unique : aperçu de l'étape Scénario, bandeau, fiches joueurs, fenêtre Scénario
function renderTracker() {
  const def = scen && scenarioDef(scen.id);
  document.getElementById('objSizeRow').hidden = !(def && def.tailleObjectifs === 'choix');
  document.getElementById('scenarioPreview').replaceChildren(...scenarioSheet(def));
  document.getElementById('setupScenarioBtn').hidden = !def;
  if (phase !== 'jeu') { renderScenarioDetails(def); return; }
  renderGameBar(def);
  renderPlayerCard('j1', document.getElementById('playerCardJ1'), def);
  renderPlayerCard('j2', document.getElementById('playerCardJ2'), def);
  renderScenarioDetails(def);
  renderMelee();
}

// Fiche du scénario (type, durée, interactions, spécial)
function scenarioSheet(def) {
  if (!def) return [elh('div', { textContent: 'Partie libre : pas d\'objectifs ni de suivi de points.' })];
  const duree = def.duree.type === 'fixed' ? `Fixed (${def.duree.tours})`
    : `Variable (${def.duree.tours}), fin auto au tour ${MAX_TURN_VARIABLE}`;
  return [['Type', `${def.type} — ${def.niveau}`], ['Durée', duree], ['Interactions', def.interactions],
    ['Spécial', def.special || '–']].map(([k, v]) => elh('div', {}, [`${k} : `, elh('b', { textContent: v })]));
}

// Condition de VP marquée à la fin du tour en cours (ou null)
const vpDue = (def, v) => !gameOver() && (v.tour === 'dernier' ? isLastTurn() : v.tour === scen.tour);

// Bandeau commun : scénario, déploiement, tour, dé de fin, VP du tour, dernière note
function renderGameBar(def) {
  document.getElementById('gameTitle').textContent = def ? def.nom : 'Partie libre';
  document.getElementById('gameSubtitle').textContent =
    `Déploiement : ${deploySelect.options[deploySelect.selectedIndex].textContent}`;
  document.getElementById('gbTurn').hidden = !def;
  document.getElementById('scenarioBtn').hidden = !def;
  const vp = document.getElementById('gbVp'), note = document.getElementById('gbNote');
  if (!def) { vp.textContent = ''; note.hidden = true; return; }
  const maxT = def.duree.type === 'fixed' ? ` / ${def.duree.tours}` : '';
  document.getElementById('turnNum').textContent = gameOver() ? 'Partie terminée' : `Tour ${scen.tour}${maxT}`;
  document.getElementById('turnPrev').disabled = scen.tour <= 1;
  document.getElementById('turnNext').disabled = gameOver();
  const needRoll = def.duree.type === 'variable' && !gameOver() && scen.lastTurn === null
    && scen.tour >= def.duree.tours && scen.tour < MAX_TURN_VARIABLE && scen.roll === null;
  document.getElementById('rollD6').hidden = !needRoll;
  const due = def.vp.filter(v => vpDue(def, v));
  vp.textContent = due.length ? `VP fin de tour : ${due.map(v => v.texte).join(' ; ')}` : '';
  const last = scen.notes[scen.notes.length - 1];
  note.hidden = !last;
  note.textContent = last || '';
  note.title = scen.notes.join('\n');
}

// ---- Info-bulle : nom du modèle -------------------------------------------
let hovered = null;
function showTooltip(b, e) {
  if (!b.name) return; // pas de nom défini : pas d'info-bulle
  hovered = b;
  tooltip.textContent = b.name + ` — ${sizeOf(b)}` + traitsOf(b).map(t => ' — ' + t).join('')
    + (b.stats ? ` — ${statsText(b.stats, b.move)}` : '')
    + (b.equipements.length || b.equipAjout.length ? ` — ⚙ ${[...b.equipements, ...b.equipAjout].join(', ')}` : '')
    + (b.effetsTheme.length ? ` — 🏯 Thème : ${b.effetsTheme.join(', ')}` : '')
    + ` — PV ${b.vie}/${b.vieMax} · Ki ${b.ki}/${b.kiMax} · Act ${b.act}` + (b.vie === 0 ? ' — hors de combat' : '')
    + (stateList(b).length ? ' — États : ' + stateList(b).map(([d, v]) => stateLabel(d, v)).join(', ') : '');
  tooltip.classList.remove('wrap');
  tooltip.classList.add('visible');
  moveTooltip(e);
}
function moveTooltip(e) {
  const p = screenPoint(e);
  tooltip.style.left = (p.x + 14) + 'px';
  tooltip.style.top = (p.y + 16) + 'px';
}
function hideTooltip() {
  hovered = null;
  tooltip.classList.remove('visible');
}
