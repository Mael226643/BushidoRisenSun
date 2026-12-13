// Tours de jeu (tour suivant / précédent, durée variable, Decreasing) et étapes de mise en place.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Tours, remises à zéro, durée variable ----
function isLastTurn() {
  const def = scenarioDef(scen.id);
  if (def.duree.type === 'fixed') return scen.tour === def.duree.tours;
  return scen.lastTurn === scen.tour || scen.tour === MAX_TURN_VARIABLE;
}
const gameOver = () => {
  const def = scenarioDef(scen.id);
  return def.duree.type === 'fixed' ? scen.tour > def.duree.tours
    : (scen.lastTurn !== null && scen.tour > scen.lastTurn) || scen.tour > MAX_TURN_VARIABLE;
};

function nextTurn() {
  if (!scen || gameOver()) return;
  const def = scenarioDef(scen.id);
  // Phase de fin du tour qui s'achève : qui a marqué un VP ce tour-ci ? (Decreasing)
  const endedTurn = scen.tour;
  const start = scen.vpStart || { j1: 0, j2: 0 };
  const scorers = ['j1', 'j2'].filter(k => scen.players[k].vp > (start[k] || 0));
  const vpDueEnded = def.vp.some(v => v.tour === endedTurn || (v.tour === 'dernier' && isLastTurn()));
  scen.tour++;
  scen.notes = [];
  scen.roll = null;
  scen.vpStart = { j1: scen.players.j1.vp, j2: scen.players.j2.vp };
  if (gameOver()) { scen.notes.push('Partie terminée.'); renderTracker(); return; }
  if (def.resetSP.includes(scen.tour)) {
    scen.players.j1.sp = 0; scen.players.j2.sp = 0;
    gameGen = newGen(); // en ligne : la colonne adverse en attente ne doit pas annuler la remise à 0
    scen.notes.push(`Début du tour ${scen.tour} : les SP des deux joueurs sont remis à 0.`);
  }
  if (def.resetAlignement.includes(scen.tour)) {
    for (const d of scenarioObjectives()) d.align = 'neutre';
    refreshAlignments();
    scen.notes.push(`Début du tour ${scen.tour} : tous les objectifs redeviennent Neutral.`);
  }
  if (def.duree.type === 'variable' && scen.tour >= def.duree.tours && scen.lastTurn === null) {
    if (scen.tour === MAX_TURN_VARIABLE) scen.notes.push(`Tour ${MAX_TURN_VARIABLE} : dernier tour automatique.`);
    else scen.notes.push(`Début du tour ${scen.tour} : lancez 1D6 — sur 4+, la partie s'arrête à la fin de ce tour.`);
  }
  if (isLastTurn()) scen.notes.push('Dernier tour.');
  // Flank : révélation des figurines qui arrivent ce tour-ci (à déployer depuis la liste des modèles)
  for (const b of bases) {
    if (b.elsewhere && b.flankTurn === scen.tour) {
      // En ligne, bord pas encore révélé : il reste secret dans la note (partagée)
      scen.notes.push(`Flank : ${b.name || BASE_SIZES[b.sizeMm]} (${playerName(playerOfList(b.list))}) `
        + (secretsOnline() && !b.flankRevele ? 'peut arriver ce tour' : `arrive par le ${edgeLabel(b.flankEdge)}`)
        + ' — bouton « Déployer » dans la liste des modèles.');
    }
  }
  // Decreasing : si un seul joueur a marqué un VP au tour qui s'achève, l'autre peut retirer un objectif
  if (def.decreasing && scenarioObjectives().length) {
    if (scorers.length === 1) {
      const chooser = otherPlayer(scorers[0]);
      scen.notes.push(`Decreasing (fin du tour ${endedTurn}) : ${playerName(scorers[0])} a marqué un VP, `
        + `${playerName(chooser)} peut retirer un objectif.`);
      renderTracker();
      openDecreasing(chooser, endedTurn);
      return;
    }
    if (scorers.length === 2) {
      scen.notes.push(`Decreasing (fin du tour ${endedTurn}) : les deux joueurs ont marqué, pas de retrait.`);
    } else if (vpDueEnded) {
      scen.notes.push(`Decreasing : aucun VP noté à la fin du tour ${endedTurn}. Si un VP a été marqué, `
        + 'ajoutez-le puis retirez l\'objectif avec ✕ (📋 Scénario).');
    }
  }
  renderTracker();
}

// Fenêtre Decreasing : le joueur qui n'a pas marqué choisit un objectif à retirer (ou aucun)
function openDecreasing(chooser, endedTurn) {
  document.getElementById('decTitle').textContent = `Decreasing — fin du tour ${endedTurn}`;
  document.getElementById('decText').textContent =
    `${playerName(otherPlayer(chooser))} a marqué un VP : ${playerName(chooser)} peut retirer un objectif.`;
  const pick = d => {
    if (d) {
      removeDecor(d);
      scen.notes.push(`Decreasing : ${playerName(chooser)} a retiré l'${d.nom.toLowerCase()}.`);
    } else {
      scen.notes.push(`Decreasing : ${playerName(chooser)} ne retire aucun objectif.`);
    }
    closeModal(document.getElementById('decModal'));
    refreshAlignments();
    renderTracker();
    renderMeasure();
  };
  document.getElementById('decList').replaceChildren(...scenarioObjectives().map(d => {
    const dot = elh('span', { className: 'dot' });
    dot.style.background = alignColor(d.align);
    return elh('div', { className: 'orow' }, [dot,
      elh('span', { className: 'oname', textContent: `${d.nom} — ${alignLabel(d.align)}` }),
      elh('button', { textContent: 'Retirer', onclick: e => { e.currentTarget.blur(); pick(d); } })]);
  }));
  document.getElementById('decNone').onclick = e => { e.currentTarget.blur(); pick(null); };
  openModal(document.getElementById('decModal'));
}

// Revenir au tour précédent (corrige une erreur ; les remises à zéro ne sont pas annulées)
function prevTurn() {
  if (!scen || scen.tour <= 1) return;
  scen.tour--;
  if (scen.lastTurn !== null && scen.lastTurn > scen.tour) { scen.lastTurn = null; scen.roll = null; }
  scen.notes = ['Retour au tour précédent : les remises à zéro déjà appliquées ne sont pas annulées.'];
  renderTracker();
}

function rollEnd() {
  const r = 1 + Math.floor(Math.random() * 6);
  scen.roll = r;
  if (r >= 4) { scen.lastTurn = scen.tour; scen.notes.push(`Dé : ${r} — la partie s'arrête à la fin de ce tour. Dernier tour.`); }
  else scen.notes.push(`Dé : ${r} — la partie continue (relancer au tour suivant).`);
  renderTracker();
}

// Change la taille des objectifs (Small / Large) sans toucher au reste de la partie
function resizeObjectives() {
  for (const d of scenarioObjectives()) {
    const o = { x: d.x, y: d.y, align: d.align }, num = d.objNum;
    removeDecor(d);
    createObjective(o, num, objSizeSelect.value);
  }
  refreshAlignments();
  renderTracker();
  renderMeasure();
}

// ---- Mise en place par étapes -----------------------------------------------
// deploiement → scenario → decors → jeu. Chaque étape n'affiche que son menu ; une fois la
// partie commencée (jeu), les menus de mise en place disparaissent et les décors sont verrouillés.
const PHASES = ['bandes', 'scenario', 'decors', 'deploiement', 'jeu'];
const SETUP_STEPS = PHASES.length - 1;
const PHASE_INFO = {
  bandes: { titre: 'Bandes', aide: 'Chaque joueur importe sa bande (📂 Importer : fichier du Constructeur) ou la crée (＋ Nouvelle bande), puis la choisit dans sa liste.', suite: 'Étape suivante ▶' },
  scenario: { titre: 'Scénario', aide: 'Choisissez le scénario (ses objectifs et ses zones sont posés sur la table) et le type de déploiement.', suite: 'Étape suivante ▶' },
  decors: { titre: 'Décors', aide: 'Posez les décors avec le panneau de gauche. Les zones hachurées en rouge sont interdites aux décors restreints.', suite: 'Étape suivante ▶' },
  deploiement: { titre: 'Déploiement', aide: 'Glissez les figurines de la réserve (à côté du plateau) dans votre zone de déploiement : elles se posent à la place libre la plus proche (silhouette verte). Lâchées hors de la zone, elles retournent en réserve.', suite: 'Commencer la partie ▶' },
};
let phase = 'bandes';

function setPhase(p, { keepView = false } = {}) {
  phase = PHASES.includes(p) ? p : 'bandes';
  const i = PHASES.indexOf(phase), setup = phase !== 'jeu';
  // Mise en place : étapes dans le panneau de gauche, panneau de droite masqué.
  // Partie : fiche du Joueur 1 à gauche, du Joueur 2 à droite, bandeau commun en haut.
  document.getElementById('setupBox').hidden = !setup;
  document.getElementById('playerCardJ1').hidden = setup;
  document.getElementById('rightPanel').hidden = setup;
  document.getElementById('gameBar').hidden = setup;
  statePaletteEl.hidden = setup || !paletteShown;
  if (setup) closeStateEditor();
  if (setup) {
    const info = PHASE_INFO[phase];
    document.getElementById('setupProgress').replaceChildren(...PHASES.slice(0, SETUP_STEPS).map((_, k) =>
      elh('span', { className: k < i ? 'done' : k === i ? 'current' : '' })));
    document.getElementById('setupTitle').textContent = `Mise en place ${i + 1}/${SETUP_STEPS} : ${info.titre}`;
    document.getElementById('setupHelp').textContent = info.aide;
    document.getElementById('setupNext').textContent = info.suite;
    document.getElementById('setupNext').disabled = false; // étape Bandes : grisé sans bande (renderBandSection)
    document.getElementById('setupNext').title = '';
    document.getElementById('setupPrev').disabled = i === 0;
    document.getElementById('bandSection').hidden = phase !== 'bandes';
    if (phase === 'bandes') renderBandSection();
    document.getElementById('deploySection').hidden = phase !== 'deploiement';
    if (phase === 'deploiement') renderEdgeInfo(); // noms des bandes à jour
    document.getElementById('scenarioSetup').hidden = phase !== 'scenario';
    closeModal(document.getElementById('scenarioModal'));
  }
  // Catalogue des décors : seulement pendant l'étape « Décors »
  document.getElementById('decorPanel').hidden = phase !== 'decors';
  // Les décors sont modifiables pendant l'étape « Décors », verrouillés sinon
  decorLock.checked = phase !== 'decors';
  applyDecorLock();
  renderTracker();
  refreshPassButton(); // en partie : « Passer la main » dans la fiche du joueur
  renderReserve(); // réserves visibles pendant la mise en place (et en partie s'il en reste)
  // La place disponible pour le plateau a changé ; un état reçu en ligne garde le zoom du joueur
  if (keepView) applyView(); else fitView();
}

function nextPhase() {
  if (pending) { flashConfirm(); return; }
  if (phase === 'bandes' && !(bandOf('j1') && bandOf('j2'))) return; // bouton grisé : il manque une bande
  if (phase === 'decors') {
    const bad = decors.filter(d => decorViolations(d).length);
    if (bad.length && !confirm(`${bad.length} décor(s) ne respectent pas les règles de placement (entourés en rouge). Continuer quand même ?`)) return;
  }
  if (phase === 'deploiement') {
    const left = bases.filter(b => b.reserve && !b.invoque).length; // invocations : attendent en réserve
    if (left && !confirm(`${left} figurine(s) sont encore en réserve. Commencer quand même ? (elles pourront être posées pendant la partie)`)) return;
    if (!confirm('Commencer la partie ? Les menus de mise en place ne seront plus accessibles.')) return;
    window.trackEvent('debut-de-partie', 'Début de partie' + (net.active ? ' (en ligne)' : ''));
  }
  setPhase(PHASES[Math.min(PHASES.indexOf(phase) + 1, PHASES.length - 1)]);
}

function prevPhase() {
  if (pending) { flashConfirm(); return; }
  const i = PHASES.indexOf(phase);
  if (i > 0 && phase !== 'jeu') setPhase(PHASES[i - 1]);
}
