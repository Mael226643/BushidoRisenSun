// Enregistrer / charger une partie (fichier .json), nouvelle partie.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Enregistrer / charger une partie ----------------------------------------
// Fichier JSON téléchargé : état complet des socles et des décors (position, orientation,
// attributs), du scénario (objectifs = décors marqués objectif, zones, compteurs) et réglages.
// Version 1 : sans décors ; 2 : sans scénario ; 3 : sans déploiement (Baseline) ; 4 : sans étape de
// mise en place (chargée directement en partie) ; 5 : sans distance de Move (3") ;
// 6 : sans trait Aware ; 7 : sans PV / Ki ; 8 : sans activations ; 9 : sans traits Evasive /
// Intangible / Agile / Split Attack ; 10 : sans Flank ; 11 : sans bandes (bandes d'exemple) —
// 12 : sans main / dés (partie en ligne) ; 13 : sans VP de début de tour (Decreasing) —
// toutes lisibles (absents = false / null).
const SAVE_FORMAT = 'bushido-plateau';
const SAVE_VERSION = 41; // v41 : taille des figurines (socle gabarit ; bandes modeles / invocations gabarit) ; v40 : équipements ajoutés en partie (socle equipAjout) ; v39 : résultat de mêlée (des.jX.bonus / kata, des.actif ; mêmes champs dans les entrées d'historique k: 'melee') ; v38 : dernier jet de dégâts (degats : { round, by, sl, mod, n, res, garde, pre }) et ses entrées d'historique (k: 'deg') ; v37 : terrains de bande fixes en partie (décor fixe) ; v36 : Preordain dans le jet de tactique (tactique.jX.pre : valeurs réservées, dés fixés pre) ; v35 : dernier jet de tactique (tactique : { round, j1, j2 }) et ses entrées d'historique (k: 'tact') ; v34 : historique des lancers de dés (historique : { gen, liste }) ; v33 : section Flank de la réserve (socle elsewhere + reserve ; tour / bord / arrivée Flank supprimés) ; v32 : informations cachées (notesSecretes, socles flankRevele / flankCache (abandonnés en v33), scenario.joueurs.jX.vimRevele / vimTour / vimCache) ; v31 : invocations en réserve (socles invoque + reserve), bandes.jX.invocations[].equipements / effetsTheme ; v30 : valeur de X des Events à coût variable (bandes.jX.evenements[].x) ; v29 : effets permanents du thème sur les figurines (socle effetsTheme, modeles[].effetsTheme des bandes) ; v28 : bandes par joueur (bandes.jX.joueur, plus de champ exemple) ; v27 : Preordain (preordain ; dés fixés pre dans des et jet) ; v26 : figurines retirées du plateau (socle retire) ; v25 : techniques spéciales des dés de mêlée (des.jX.attSpe / defSpe) ; v24 : jet de dés simple (jet) ; v23 : traversée choisie (traversee) ; v22 : terrains de bande en réserve (décor reserve)

function saveGame() {
  if (pending) { flashConfirm(); return; } // valider ou annuler le déplacement d'abord
  const data = serializeGame();
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const fname = `partie-bushido-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    + `-${pad(d.getHours())}h${pad(d.getMinutes())}.json`;
  downloadJson(data, fname);
}

// État complet de la partie (fichier de sauvegarde et synchronisation en ligne)
function serializeGame({ withDate = true } = {}) {
  return {
    format: SAVE_FORMAT, version: SAVE_VERSION, date: withDate ? new Date().toISOString() : null,
    main: net.hand, // joueur qui a la main (partie en ligne)
    partie: gameGen, // identifiant de partie (colonnes en ligne ; ignoré au chargement d'un fichier)
    mouvement: moveForSync(), // mouvement en cours, affiché chez l'adversaire (ignoré au chargement d'un fichier)
    cibles: ciblesForSync(), // cibles de la mêlée / charge en cours (ignorées au chargement d'un fichier)
    tireur: selected && bases.includes(selected) ? bases.indexOf(selected) : null, // figurine sélectionnée par le joueur actif (lignes de tir chez l'adversaire)
    des: { j1: dice.j1, j2: dice.j2, n: diceSeq, actif: diceActif }, // pools, résultats et techniques spéciales des dés de mêlée (n = compteur de lancers, v24 ; attSpe / defSpe, v25 ; bonus, kata et joueur actif, v39)
    jet, // dernier jet de dés simple (v24)
    tactique: tact, // dernier jet de tactique (v35)
    degats: deg, // dernier jet de dégâts (v38)
    historique: histo, // historique des lancers de dés : { gen, liste } (v34)
    evenementsJoues: { j1: eventsPlayed.j1, j2: eventsPlayed.j2 }, // Events cochés « joué » (v17)
    kiCommun: { j1: kiCommun.j1, j2: kiCommun.j2 }, // Ki des cartes communales (v17)
    preordain: { j1: preordain.j1, j2: preordain.j2 }, // valeurs Preordain notées et utilisées (v27)
    notesSecretes: { j1: notesSecretes.j1, j2: notesSecretes.j2 }, // notes secrètes (v32 ; en ligne, celles de l'adversaire scellées)
    passTokens: { j1: passTokens.j1, j2: passTokens.j2 }, // Pass Tokens des joueurs (v21)
    moveType: moveTypeSelect.value, placeDist: placeDistSelect.value, moveDist: moveDistSelect.value,
    traversee: crossSelect.value, // Normale / Cloudwalk / Intangible (v23)
    deploiement: deploySelect.value,
    bordsInverses: edgesSwapped, // Joueur 1 au bord haut (v19)
    etape: phase,
    bandes: { j1: bandOf('j1'), j2: bandOf('j2') }, // bandes jouées (noms, couleurs, modèles)
    socles: bases.map(b => ({
      nom: b.name, liste: b.list, taille: b.sizeMm, couleur: b.color,
      x: b.x, y: b.y, angle: b.angle,
      deplacement: b.move, ...traitFlags(b), impassable: b.impassable,
      vie: b.vie, vieMax: b.vieMax, ki: b.ki, kiMax: b.kiMax, act: b.act,
      elsewhere: b.elsewhere, // en Flank (section Flank de la réserve, avec reserve : true depuis v33)
      srcIndex: b.srcIndex, ...(b.gabarit ? { gabarit: b.gabarit } : {}), equipements: b.equipements, ...(b.equipAjout.length ? { equipAjout: b.equipAjout } : {}), ...(b.effetsTheme.length ? { effetsTheme: b.effetsTheme } : {}), ...(b.stats ? { stats: b.stats } : {}), ...(b.kami ? { kami: true } : {}), ...(b.invoque ? { invoque: true, invIdx: b.invIdx } : {}),
      ...(b.reserve ? { reserve: true } : {}), // en réserve (v18) ; position recalculée au chargement
      ...(b.retire ? { retire: true } : {}), // retirée du plateau (v26) ; x / y / angle = sa dernière place
      ...(Object.keys(b.etats).length ? { etats: b.etats } : {}), // marqueurs d'état (v20)
    })),
    decorsVerrouilles: decorLock.checked,
    decors: decors.map(d => ({
      nom: d.nom, passage: d.passage, visibilite: d.visibilite, taille: d.taille,
      forme: d.forme, largeur: d.largeur, profondeur: d.profondeur, diametre: d.diametre,
      couleur: d.couleur, role: d.role, restreint: d.restreint, x: d.x, y: d.y, angle: d.angle,
      ...(d.objectif ? { objectif: true, align: d.align, objNum: d.objNum } : {}),
      ...(d.bande ? { bande: true, owner: d.owner, bandIdx: d.bandIdx, texte: d.texte, destructible: d.destructible === true,
        ...(d.reserve ? { reserve: true } : {}), ...(d.fixe ? { fixe: true } : {}) } : {}), // en réserve (v22), fixe en partie (v37)
    })),
    scenario: scen ? {
      id: scen.id, tailleObjectifs: objSizeSelect.value, tour: scen.tour, lastTurn: scen.lastTurn,
      roll: scen.roll, notes: scen.notes, joueurs: scen.players, vpDebut: scen.vpStart,
      zones: scenarioZones.map(z => z.align),
    } : null,
  };
}

// Vide le plateau (socles, décors, déplacement en attente, mesures)
// Mouvement en cours (mesure, portée, tracé) transmis à l'adversaire en ligne : il est redessiné
// chez lui à l'identique par renderMeasure() (même état de partie, même type de mouvement)
const ptOf = q => ({ x: Number(q.x) || 0, y: Number(q.y) || 0 });
function moveForSync() {
  if (!lastMove || !bases.includes(lastMove.base)) return null;
  return { fig: bases.indexOf(lastMove.base), start: ptOf(lastMove.start), waypoints: (lastMove.waypoints || []).map(ptOf),
    end: ptOf(lastMove.end), path: Number(lastMove.path) || 0 };
}
function moveFromSync(m) {
  const base = m && bases[Number(m.fig)];
  if (!base || !m.start || !m.end) return null;
  return { base, start: ptOf(m.start), waypoints: Array.isArray(m.waypoints) ? m.waypoints.map(ptOf) : [],
    end: ptOf(m.end), path: Number(m.path) || 0, remote: true };
}

function clearBoard() {
  if (pending) cancelMove();
  eventsPlayed = { j1: [], j2: [] }; // nouvelle partie / chargement
  kiCommun = { j1: {}, j2: {} };
  preordain = { j1: null, j2: null };
  notesSecretes = { j1: [], j2: [] };
  passTokens = { j1: 0, j2: 0 };
  gameGen = newGen(); // nouvelle partie / chargement
  lastMove = null;
  clearCibles();
  ruler = null;
  select(null);
  selectDecor(null);
  hideTooltip();
  for (const b of bases.slice()) removeBase(b);
  for (const d of decors.slice()) removeDecor(d);
  clearScenarioElements();
  scen = null;
  scenarioSelect.value = '';
  renderTracker();
  nextId = 1;
  nextDecorId = 1;
  renderMeasure();
  renderRuler();
}

// remote = état reçu de l'adversaire (partie en ligne) : pas d'alerte, la vue (zoom) et la
// mesure en cours restent celles du joueur
function loadGame(data, { remote = false } = {}) {
  if (!data || data.format !== SAVE_FORMAT || !Array.isArray(data.socles)) {
    if (!remote) alert("Ce fichier n'est pas une partie enregistrée par cette application.");
    return;
  }
  const keepRuler = String(data.partie) === gameGen ? ruler : null; // nouvelle partie : règles effacées
  if (!remote) { melee = null; clearPicked(); } // mêlée en cours : éphémère (gardée lors d'une synchronisation en ligne) ; ordre de la liste « Modèles »
  clearBoard();
  if (remote) { ruler = keepRuler; renderRuler(); }
  // Dés et main (partie en ligne)
  if (data.des) for (const k of ['j1', 'j2']) if (data.des[k]) dice[k] = normalizeDiceSide(data.des[k]);
  if (data.des) diceActif = normalizeActif(data.des.actif);
  // Dés de mêlée lancés / relancés par l'adversaire : fenêtre ouverte ici aussi (pas au premier état reçu)
  const dn = data.des && Number.isFinite(data.des.n) ? data.des.n : 0;
  const diceNew = remote && diceRemoteSeen && dn !== diceSeq;
  diceSeq = dn;
  if (remote) diceRemoteSeen = true;
  // Jet de dés simple : par fichier seulement (en ligne, il passe par ses propres messages)
  if (!remote) { jet = normalizeJet(data.jet); jetSel = new Set(); }
  // Historique des lancers (absent avant v34 : vide) ; en ligne, fusionné avec celui de ce poste
  if (remote) histoMerge(data.historique); else histo = normalizeHisto(data.historique);
  // Jet de tactique (absent avant v35 : aucun jet) : par fichier seulement, l'adversaire en ligne le reprend
  if (!remote) tactReplace(data.tactique ? normalizeTact(data.tactique) : newTact());
  if (!remote) degReplace(data.degats ? normalizeDeg(data.degats) : newDeg()); // absent avant v38
  const po = data.preordain || {}; // absent avant v27 : pas lancé
  preordain = { j1: normalizePreordain(po.j1), j2: normalizePreordain(po.j2) };
  const ns = data.notesSecretes || {}; // absent avant v32 : aucune note
  notesSecretes = { j1: normalizeNotes(ns.j1), j2: normalizeNotes(ns.j2) };
  const ej = data.evenementsJoues || {}; // absent avant v17
  eventsPlayed = { j1: Array.isArray(ej.j1) ? ej.j1.map(Number) : [], j2: Array.isArray(ej.j2) ? ej.j2.map(Number) : [] };
  const pt = data.passTokens || {}; // absent avant v21 : 0
  passTokens = { j1: Math.max(0, Math.min(PASS_MAX, Number(pt.j1) || 0)), j2: Math.max(0, Math.min(PASS_MAX, Number(pt.j2) || 0)) };
  const kc = data.kiCommun || {};
  kiCommun = { j1: { ...(kc.j1 || {}) }, j2: { ...(kc.j2 || {}) } };
  if (remote && (data.main === 'j1' || data.main === 'j2')) net.hand = data.main;
  if (remote && data.partie) gameGen = String(data.partie); // même partie que l'adversaire
  restoreBands(data.bandes);
  const perList = {};
  for (const s of data.socles) {
    if (BASE_SIZES[s.taille] === undefined) continue;
    // 15 modèles maximum par liste (les figurines invoquées ne comptent pas)
    if (s.invoque !== true) {
      perList[s.liste] = (perList[s.liste] || 0) + 1;
      if (perList[s.liste] > MAX_MODELS_PER_LIST) continue;
    }
    const b = createBase(s.taille, Number(s.x), Number(s.y), {
      color: s.couleur, angle: Number(s.angle) || 0, name: s.nom || '', list: s.liste || null,
      move: Number(s.deplacement) || 0, ...traitFlags(s),
      // PV / Ki absents avant la version 8 : PV pleins, Ki à 0
      vieMax: Number(s.vieMax) > 0 ? Number(s.vieMax) : DEFAULT_VIE,
      kiMax: s.kiMax !== undefined && Number(s.kiMax) >= 0 ? Number(s.kiMax) : DEFAULT_KI, // Ki max 0 permis
      vie: Number.isFinite(Number(s.vie)) && s.vie !== undefined ? Number(s.vie) : null,
      ki: Number(s.ki) || 0,
      act: Number.isFinite(Number(s.act)) && s.act !== undefined ? Number(s.act) : MAX_ACTIVATIONS, // absent avant v9
      srcIndex: s.srcIndex ?? null,
      equipements: s.equipements, // absent avant v15
      gabarit: s.gabarit, // taille de la carte (absent avant v41 : déduite du socle)
      equipAjout: s.equipAjout, // ajoutés en partie (absent avant v40 : aucun)
      effetsTheme: s.effetsTheme, // absent avant v29
      stats: s.stats || null, // absent avant v17 (aucune caractéristique affichée)
      kami: s.kami === true,
      invoque: s.invoque === true, invIdx: Number.isInteger(s.invIdx) ? s.invIdx : null, // absent avant v16
      // absent avant v18 : sur la table ; Elsewhere (Flank) : dans la section Flank de la réserve (avant v33 :
      // cachée hors de la table, tour / bord d'arrivée ignorés ; une arrivée en cours reste sur la table)
      reserve: s.reserve === true || s.elsewhere === true,
      etats: s.etats, // marqueurs d'état (absent avant v20 : aucun)
    });
    b.impassable = s.impassable !== false;
    if (s.elsewhere === true) { b.elsewhere = true; b.act = 0; drawActivations(b); } // en Flank
    else if (s.retire === true && !b.reserve) showRetired(b, true); // retirée du plateau (absent avant v26)
  }
  layoutReserve();
  // Déploiement (absent avant la version 4 : Baseline)
  deploySelect.value = ['baseline', 'cornerSquare', 'cornerEdge'].includes(data.deploiement)
    ? data.deploiement : 'baseline';
  edgesSwapped = data.bordsInverses === true; // absent avant v19 : bords normaux
  renderDeployment();
  // Scénario (absent avant la version 3) : zones et compteurs ; les objectifs suivent avec les décors
  const sc = data.scenario;
  if (sc && scenarioDef(sc.id)) {
    scenarioSelect.value = sc.id;
    if (OBJ_SIZES_MM[sc.tailleObjectifs]) objSizeSelect.value = sc.tailleObjectifs;
    applyScenario(sc.id, { withObjectives: false, zoneAligns: Array.isArray(sc.zones) ? sc.zones : null });
    scen.tour = Number(sc.tour) || 1;
    scen.lastTurn = sc.lastTurn ?? null;
    scen.roll = sc.roll ?? null;
    scen.notes = Array.isArray(sc.notes) ? sc.notes : [];
    for (const k of ['j1', 'j2']) Object.assign(scen.players[k], (sc.joueurs || {})[k] || {});
    // VP au début du tour (absent avant v14 : VP actuels, pour ne pas déclencher de Decreasing)
    scen.vpStart = sc.vpDebut || { j1: scen.players.j1.vp, j2: scen.players.j2.vp };
  }
  // Décors (absents des sauvegardes en version 1)
  decorLock.checked = data.decorsVerrouilles === true;
  for (const s of Array.isArray(data.decors) ? data.decors : []) {
    // diametre est déjà en pouces dans la sauvegarde
    const src = normalizeDecor({ ...s, diametreMm: undefined });
    const extra = s.objectif ? { objectif: true, align: s.align || 'neutre', objNum: Number(s.objNum) || 1 }
      : s.bande && (s.owner === 'j1' || s.owner === 'j2') // terrain de bande (absent avant v15)
        ? { bande: true, owner: s.owner, bandIdx: Number(s.bandIdx) || 0, destructible: s.destructible === true,
          ...(s.reserve === true ? { reserve: true } : {}), ...(s.fixe === true ? { fixe: true } : {}) } : {}; // en réserve : absent avant v22 → sur la table
    const d = createDecor({ ...src, ...extra }, Number(s.x) || 0, Number(s.y) || 0, Number(s.angle) || 0);
    // Partie commencée avant la v37 : les terrains « au déploiement » déjà posés sont fixes
    if (d.bande && !d.reserve && !(Number(data.version) >= 37) && (data.etape || 'jeu') === 'jeu' && isDeployTerrain(d)) d.fixe = true;
  }
  layoutReserve(); // terrains de bande en réserve rangés sous les figurines
  applyDecorLock();
  refreshAlignments();
  renderTracker();
  if (MOVE_TYPES[data.moveType] !== undefined) moveTypeSelect.value = data.moveType;
  if (data.placeDist) placeDistSelect.value = String(data.placeDist);
  moveDistSelect.value = String(data.moveDist || 3); // absent avant la version 6
  crossSelect.value = CROSS_MODES.includes(data.traversee) ? data.traversee : 'normale'; // absent avant v23
  if (remote) ciblesFromSync(data.cibles); // avant le tracé du mouvement
  refreshMoveOptions();
  if (remote) lastMove = moveFromSync(data.mouvement); // mouvement en cours de l'adversaire
  remoteShooter = remote && Number.isInteger(data.tireur) ? bases[data.tireur] || null : null; // tireur de l'adversaire
  // Étape de mise en place (absente avant la version 5 : partie déjà en cours)
  setPhase(PHASES.includes(data.etape) ? data.etape : 'jeu', { keepView: remote });
  if (remote) renderMeasure();
  if (diceNew) openModal(document.getElementById('diceModal'));
  if (!document.getElementById('diceModal').hidden) renderDice();
  if (!jetModal.hidden) renderJet();
  if (!tactModal.hidden) renderTact();
  if (!degModal.hidden) renderDeg();
  refreshNetUi();
}

const loadFile = document.getElementById('loadFile');
document.getElementById('saveBtn').addEventListener('click', e => { saveGame(); e.currentTarget.blur(); });
document.getElementById('loadBtn').addEventListener('click', e => {
  if (pending) { flashConfirm(); return; }
  e.currentTarget.blur();
  loadFile.value = '';
  loadFile.click();
});
loadFile.addEventListener('change', () => {
  const f = loadFile.files[0];
  if (!f) return;
  f.text().then(t => {
    let data;
    try { data = JSON.parse(t); } catch { alert('Fichier illisible (JSON invalide).'); return; }
    loadGame(data);
  });
});
document.getElementById('newBtn').addEventListener('click', e => {
  e.currentTarget.blur();
  if (!confirm('Recommencer une nouvelle partie ? Les positions actuelles seront perdues si elles ne sont pas enregistrées.')) return;
  const scenarioId = scen ? scen.id : '';
  melee = null;
  clearPicked();
  clearBoard();
  tactReplace(newTact());
  degReplace(newDeg());
  histoClear(); // historique des lancers vidé (chez l'adversaire aussi)
  edgesSwapped = false; // bords normaux
  renderDeployment();
  loadLists();
  // Le scénario choisi est remis en place, compteurs à zéro
  if (scenarioId) { scenarioSelect.value = scenarioId; applyScenario(scenarioId); }
  setPhase('bandes'); // la mise en place recommence
});
