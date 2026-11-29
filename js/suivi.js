// Fenêtres (aide, scénario) et suivi de partie : bandeau du haut, fiche du scénario.
// Fichier de l'application index.html, chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/ partagent les mêmes noms (constantes, fonctions, état).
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
  if (phase !== 'jeu') return;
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

// Liste des modèles d'un joueur : nom (clic = sélection), PV et Ki avec − / +
function modelList(key) {
  const listKey = key === 'j1' ? 'liste1' : 'liste2';
  const mine = bases.filter(b => b.list === listKey);
  const recruited = mine.filter(b => !b.invoque).length;
  const box = elh('div', { className: 'models' }, [
    elh('h3', { textContent: `Modèles (${recruited}/${MAX_MODELS_PER_LIST})` + (recruited < mine.length ? ` + ${mine.length - recruited} invoqué(s)` : '') }),
    elh('button', { className: 'actReset', textContent: `↺ Activations à ${MAX_ACTIVATIONS}`,
      title: 'Remettre toutes les figurines de ce joueur à 2 activations',
      onclick: e => { e.currentTarget.blur(); resetActivations(listKey); } })]);
  for (const b of mine) {
    const stat = (label, stat, max) => elh('span', { className: 'stat' }, [
      elh('span', { className: 'slbl', textContent: label }),
      elh('button', { textContent: '−', disabled: b[stat] <= 0, onclick: () => adjustStat(b, stat, -1) }),
      elh('span', { className: 'sval', textContent: `${b[stat]}/${max}` }),
      elh('button', { textContent: '+', disabled: b[stat] >= max, onclick: () => adjustStat(b, stat, 1) }),
    ]);
    const name = elh('button', { className: 'mname', textContent: b.name || BASE_SIZES[b.sizeMm],
      title: b.elsewhere ? 'Elsewhere (hors de la table)' : 'Sélectionner sur le plateau', disabled: b.elsewhere,
      onclick: e => { e.currentTarget.blur(); select(b); } });
    // Tag : Elsewhere / arrivée en cours / hors de combat ; bouton d'action Flank à droite
    let tag = '', action = '';
    if (b.elsewhere) {
      tag = elh('span', { className: 'flTag', textContent: 'Elsewhere · Flank' });
    } else if (b.arriving) {
      tag = elh('span', { className: 'flTag', textContent: 'arrivée par Flank' });
      action = elh('button', { className: 'flBtn board-act', textContent: '✔ Arrivée', title: 'Terminer l\'arrivée (la figurine reste où elle est)',
        onclick: e => { e.currentTarget.blur(); if (boardActOk(key)) finishFlankArrival(b); } });
    } else if (b.reserve) {
      tag = elh('span', { className: 'flTag', textContent: 'en réserve' });
      action = elh('button', { className: 'flBtn board-act', textContent: '⤴ Flank', title: 'Partir en Flank (Elsewhere)',
        onclick: e => { e.currentTarget.blur(); if (boardActOk(key)) openFlankModal(b); } });
    } else if (b.invoque) {
      tag = elh('span', { className: b.vie === 0 ? 'koTag' : 'flTag', textContent: b.vie === 0 ? 'invoqué · hors de combat' : 'invoqué' });
      action = elh('button', { className: 'flBtn board-act', textContent: '✕ Retirer', title: 'Retirer la figurine invoquée de la table',
        onclick: e => { e.currentTarget.blur(); if (!boardActOk(key)) return; if (pending) { flashConfirm(); return; } removeBase(b); renderTracker(); renderMeasure(); } });
    } else {
      if (b.vie === 0) tag = elh('span', { className: 'koTag', textContent: 'hors de combat' });
      action = elh('button', { className: 'flBtn board-act', textContent: '⤴ Flank', title: 'Partir en Flank (Elsewhere)',
        onclick: e => { e.currentTarget.blur(); if (boardActOk(key)) openFlankModal(b); } });
    }
    // Elsewhere : tour et bord d'arrivée affichés (on fait confiance aux joueurs) ; « Déployer »
    let flInfo = '';
    if (b.elsewhere) {
      const due = !scen || b.flankTurn === null || scen.tour >= b.flankTurn;
      flInfo = elh('div', { className: 'flInfo' }, [
        elh('span', { textContent: `tour ${b.flankTurn ?? '?'} · ${edgeLabel(b.flankEdge)}` }),
        elh('button', { className: 'flBtn board-act', textContent: 'Déployer', disabled: !due,
          title: due ? 'Poser la figurine contre son bord neutre' : `Arrivée au tour ${b.flankTurn}`,
          onclick: e => { e.currentTarget.blur(); if (boardActOk(key)) startFlankArrival(b); } })]);
    }
    const actStat = b.elsewhere
      ? elh('span', { className: 'stat' }, [elh('span', { className: 'slbl', textContent: 'Act' }),
        elh('span', { className: 'sval', textContent: '—', title: 'Pas d\'activation Elsewhere' })])
      : stat('Act', 'act', MAX_ACTIVATIONS);
    const row = elh('div', { className: 'mrow' + (b.vie === 0 ? ' ko' : '') + (b === selected ? ' sel' : '')
      + (b.elsewhere ? ' elsewhere' : '') }, [
      elh('div', { className: 'mhead' }, [name, tag, phase === 'jeu' ? action : '']),
      traitsOf(b).length ? elh('div', { className: 'mtraits', textContent: traitsOf(b).join(' · ') }) : '',
      b.stats ? elh('div', { className: 'mstatsline', textContent: statsText(b.stats) }) : '',
      b.equipements.length ? elh('div', { className: 'mequip', textContent: '⚙ ' + b.equipements.join(' · '),
        title: 'Enhancements / Equipment (pour information, sans effet dans l\'application)' }) : '',
      flInfo,
      phase === 'jeu' ? elh('div', { className: 'mstates' }, [
        elh('span', { textContent: stateList(b).map(([d, v]) => stateLabel(d, v)).join('  ') }),
        elh('button', { textContent: '＋ États', title: 'Poser / retirer des marqueurs d\'état sur cette figurine',
          onclick: e => { e.currentTarget.blur(); openStateEditor(b); } })]) : '',
      elh('div', { className: 'mstats' }, b.kami ? [stat('Ki = PV', 'ki', b.kiMax), actStat]
        : [stat('PV', 'vie', b.vieMax), stat('Ki', 'ki', b.kiMax), actStat]),
    ]);
    box.append(row);
  }
  return box;
}

// Events joués (rang dans band.evenements), par joueur : état de partie (sauvegardé)
let eventsPlayed = { j1: [], j2: [] };
// Ki de la réserve commune des cartes communales, par joueur : { j1: { nomCarte: n }, j2: … }
let kiCommun = { j1: {}, j2: {} };
// Pass Tokens de chaque joueur (compteur manuel, sauvegardé)
const PASS_MAX = 15;
let passTokens = { j1: 0, j2: 0 };
