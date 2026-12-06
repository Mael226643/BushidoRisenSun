// Étape « Bandes » de la mise en place et éditeur de bande (fenêtre ✎ Éditer / ＋ Nouvelle bande).
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Bandes : étape de mise en place et éditeur ---------------------------
// Étape « Bandes » : un cadre par joueur — sa liste déroulante (ses bandes seulement), aperçu,
// ✎ Éditer, 📂 Importer et ＋ Nouvelle bande. En ligne, chacun ne modifie que son cadre (même sans la main).
const bandEditable = key => !net.active || net.seat === key;
function renderBandSection() {
  const box = document.getElementById('bandChoices');
  box.replaceChildren(...['j1', 'j2'].map(key => {
    const band = bandOf(key), list = bandsFor(key), ro = !bandEditable(key);
    const sel = elh('select', { disabled: ro || !list.length });
    if (!band) sel.append(elh('option', { value: '', selected: true, disabled: true,
      textContent: list.length ? '— choisir une bande —' : '— aucune bande —' }));
    for (const b of list) sel.append(elh('option', { value: b.id, selected: b.id === chosenBand[key], textContent: b.nom }));
    sel.addEventListener('change', () => { sel.blur(); setPlayerBand(key, sel.value); });
    const btn = (text, title, fn, off = false) => elh('button', { textContent: text, title, disabled: ro || off,
      onclick: e => { e.currentTarget.blur(); fn(); } });
    const card = elh('div', { className: 'band-pick' + (ro ? ' ro' : '') }, [
      elh('div', { className: 'bp-title', textContent: `Joueur ${key === 'j1' ? 1 : 2} (${sideLabel(key)})`
        + (net.active && net.seat === key ? ' · vous' : '') }),
      sel,
      elh('div', { className: 'bp-info' }, [elh('span', { className: 'bp-dot' }),
        elh('span', { textContent: band ? `${band.modeles.length} modèle(s)` : 'aucune bande' }),
        btn('✎ Éditer', 'Modifier cette bande', () => openBandEditor(band, key), !band)]),
      band && bandCardsSummary(band) ? elh('div', { className: 'bp-cards', textContent: bandCardsSummary(band) }) : '',
      !list.length ? elh('div', { className: 'bp-empty', textContent: ro ? 'En attente de la bande de l\'adversaire.'
        : 'Importez la bande de ce joueur (fichier du Constructeur) ou créez-la.' }) : '',
      elh('div', { className: 'bp-acts' }, [
        btn('📂 Importer', `Importer une bande (.json) dans la liste du Joueur ${key === 'j1' ? 1 : 2}`, () => {
          importFor = key; bandFile.value = ''; bandFile.click(); }),
        btn('＋ Nouvelle bande', `Créer une bande pour le Joueur ${key === 'j1' ? 1 : 2}`, () => openBandEditor(null, key))]),
    ]);
    card.style.setProperty('--pc', alignColor(key));
    return card;
  }));
  // Il faut une bande à chaque joueur pour passer à l'étape suivante (rien à déployer sinon)
  if (phase === 'bandes') {
    const next = document.getElementById('setupNext'), ok = !!(bandOf('j1') && bandOf('j2'));
    next.disabled = !ok;
    next.title = ok ? '' : 'Chaque joueur doit d\'abord choisir sa bande';
  }
}

// Bande choisie par un joueur (id, ou null : aucune). En ligne sans la main, le choix est envoyé
// au joueur qui a la main, qui l'applique et renvoie l'état de la partie.
function setPlayerBand(key, id) {
  if (net.active && net.connected && netLocked()) {
    netMsg({ type: 'band', seat: key, band: bandLibrary.find(b => b.id === id) || null });
    renderBandSection(); // la liste reprend l'ancien choix jusqu'à l'état renvoyé
    return;
  }
  chosenBand[key] = id || null;
  bandChanged();
}

// En ligne : bande choisie par l'adversaire sans la main (seulement à l'étape Bandes)
function bandReceive(msg) {
  const key = msg.seat;
  // Seulement la bande de l'adversaire : chacun ne choisit que la sienne
  if (phase !== 'bandes' || netLocked() || pending || !net.active || key !== otherPlayer(net.seat)) return;
  if (msg.band && typeof msg.band === 'object') {
    const band = normalizeBand({ ...msg.band, joueur: msg.band.joueur || key });
    const i = bandLibrary.findIndex(b => b.id === band.id);
    if (i >= 0) bandLibrary[i] = band; else bandLibrary.push(band);
    persistBands();
    chosenBand[key] = band.id;
  } else chosenBand[key] = null;
  bandChanged();
}

// Résumé des cartes du constructeur : faction, riz, terrains, Events
function bandCardsSummary(band) {
  const parts = [];
  if (band.faction) parts.push(band.faction);
  if (band.coutTotal !== null && band.coutTotal !== undefined) parts.push(`${band.coutTotal}${band.limiteRiz ? '/' + band.limiteRiz : ''} riz`);
  if (band.terrains.length) parts.push(`${band.terrains.length} terrain(s)`);
  if (band.evenements.length) parts.push(`${band.evenements.length} event(s)`);
  return parts.join(' · ');
}

// Chargement d'une partie : les bandes jouées redeviennent les bandes choisies (ajoutées à la
// bibliothèque si besoin, dans la liste de leur joueur) ; sauvegarde sans bandes (avant v12) → aucune
function restoreBands(saved) {
  let added = false;
  for (const key of ['j1', 'j2']) {
    const src = saved && saved[key];
    if (!src) { chosenBand[key] = null; continue; }
    const band = normalizeBand(src);
    if (!bandLibrary.some(b => b.id === band.id)) { bandLibrary.push({ ...band, joueur: band.joueur || key }); added = true; }
    chosenBand[key] = band.id;
  }
  if (added) persistBands();
}

// Une bande choisie / modifiée : les choix Flank liés à l'ancienne liste ne valent plus
function bandChanged() {
  eventsPlayed = { j1: [], j2: [] };
  kiCommun = { j1: {}, j2: {} };
  redeployAll();
  renderBandSection();
}

// Éditeur : on travaille sur une copie (editBand) ; editFor = joueur qui a ouvert l'éditeur
let editBand = null, editFor = null;
const blankModel = () => ({ nom: '', taille: 30, deplacement: 4, vie: DEFAULT_VIE, ki: DEFAULT_KI, traits: traitFlags({}) });

function openBandEditor(band, forKey = null) {
  editBand = band ? JSON.parse(JSON.stringify(band))
    : { id: null, nom: '', couleur: '#3f8f5a', modeles: [blankModel()] };
  editFor = forKey;
  renderBandEditor();
  openModal(document.getElementById('bandModal'));
  document.getElementById('bandName').focus();
}

function renderBandEditor() {
  const b = editBand;
  const who = editFor ? ` — Joueur ${editFor === 'j1' ? 1 : 2}` : '';
  document.getElementById('bandModalTitle').textContent = (b.id ? 'Modifier la bande' : 'Nouvelle bande') + who;
  const nameIn = document.getElementById('bandName'), colorIn = document.getElementById('bandColor');
  nameIn.value = b.nom; colorIn.value = b.couleur;
  nameIn.oninput = () => { b.nom = nameIn.value; };
  colorIn.oninput = () => { b.couleur = colorIn.value; };
  document.getElementById('bandCount').textContent = `${b.modeles.length}/${MAX_MODELS_PER_LIST} modèles`;
  document.getElementById('bandNote').textContent = b.id && !b.joueur
    ? 'Bande présente dans les listes des deux joueurs (enregistrée avant les listes par joueur).' : '';
  document.getElementById('bandRows').replaceChildren(...b.modeles.map((m, i) => {
    const num = (field, min = field === 'vie' ? 1 : 0) => {
      const inp = elh('input', { type: 'number', min, step: 1, value: m[field] });
      inp.addEventListener('input', () => { m[field] = Number(inp.value); });
      return inp;
    };
    const name = elh('input', { type: 'text', value: m.nom, placeholder: `Modèle ${i + 1}`, maxLength: 40 });
    name.addEventListener('input', () => { m.nom = name.value; });
    const size = elh('select');
    for (const mm of Object.keys(BASE_SIZES)) {
      size.append(elh('option', { value: mm, textContent: `${mm} mm`, selected: Number(mm) === m.taille }));
    }
    size.addEventListener('change', () => { m.taille = Number(size.value); });
    const traits = elh('div', { className: 'traits' }, TRAITS.map(t => {
      const cb = elh('input', { type: 'checkbox', checked: !!m.traits[t.key] });
      cb.addEventListener('change', () => { m.traits[t.key] = cb.checked; });
      return elh('label', {}, [cb, t.label]);
    }));
    const full = b.modeles.length >= MAX_MODELS_PER_LIST;
    return elh('tr', {}, [
      elh('td', {}, [name]), elh('td', {}, [size]), elh('td', {}, [num('deplacement')]),
      elh('td', {}, [num('vie')]), elh('td', {}, [num('ki')]), elh('td', {}, [traits]),
      elh('td', { className: 'acts' }, [
        elh('button', { textContent: '⧉', title: 'Dupliquer ce modèle', disabled: full,
          onclick: () => { b.modeles.splice(i + 1, 0, JSON.parse(JSON.stringify(m))); renderBandEditor(); } }),
        elh('button', { textContent: '✕', title: 'Supprimer ce modèle',
          onclick: () => { b.modeles.splice(i, 1); renderBandEditor(); } }),
      ]),
    ]);
  }));
  document.getElementById('bandAddRow').disabled = b.modeles.length >= MAX_MODELS_PER_LIST;
  document.getElementById('bandDelete').disabled = !b.id;
  document.getElementById('bandDup').disabled = !b.id;
}

// Validation : nom, au moins 1 modèle, PV > 0, déplacement et Ki ≥ 0
function bandErrors(b) {
  const errs = [];
  if (!b.nom.trim()) errs.push('donnez un nom à la bande');
  if (!b.modeles.length) errs.push('ajoutez au moins un modèle');
  b.modeles.forEach((m, i) => {
    for (const f of ['deplacement', 'vie', 'ki']) {
      if (!(Number(m[f]) > 0) && !(f !== 'vie' && Number(m[f]) === 0)) errs.push(`modèle ${i + 1} : ${f === 'deplacement' ? 'déplacement' : f.toUpperCase() === 'VIE' ? 'PV' : 'Ki'} invalide`);
    }
  });
  return errs;
}

function saveBandFromEditor() {
  const errs = bandErrors(editBand);
  if (errs.length) { alert('Impossible d\'enregistrer : ' + errs.join(' ; ') + '.'); return; }
  const isCopy = !editBand.id;
  const saved = normalizeBand({ ...editBand, nom: editBand.nom.trim(), joueur: isCopy ? editFor || editBand.joueur : editBand.joueur,
    modeles: editBand.modeles.map((m, i) => ({ ...m, nom: m.nom.trim() || `Modèle ${i + 1}` })) },
  isCopy ? newBandId() : editBand.id);
  const idx = bandLibrary.findIndex(x => x.id === saved.id);
  if (idx >= 0) bandLibrary[idx] = saved; else bandLibrary.push(saved);
  persistBands();
  // La bande éditée par un joueur devient sa bande ; une bande déjà jouée est remise à jour
  closeModal(document.getElementById('bandModal'));
  const inPlay = chosenBand.j1 === saved.id || chosenBand.j2 === saved.id;
  if (editFor && phase !== 'jeu') setPlayerBand(editFor, saved.id);
  else if (inPlay && phase !== 'jeu') bandChanged(); else renderBandSection();
}

function duplicateBand() {
  editBand = { ...JSON.parse(JSON.stringify(editBand)), id: null, joueur: editFor || editBand.joueur, nom: `${editBand.nom} (copie)` };
  if (!editBand.joueur) delete editBand.joueur;
  editFor = null;
  renderBandEditor();
}

// Supprimer : une bande des deux listes (sans joueur) ouverte par un joueur quitte seulement sa
// liste et reste dans celle de l'adversaire ; sinon elle est supprimée du navigateur
function deleteBand() {
  const b = editBand, key = editFor, shared = key && !b.joueur;
  const other = key && otherPlayer(key);
  if (!b.id || !confirm(shared
    ? `Retirer la bande « ${b.nom} » de la liste du Joueur ${key === 'j1' ? 1 : 2} ? (elle reste dans celle du Joueur ${other === 'j1' ? 1 : 2})`
    : `Supprimer la bande « ${b.nom} » ?`)) return;
  const inLib = bandLibrary.find(x => x.id === b.id);
  if (shared && inLib) inLib.joueur = other;
  else bandLibrary = bandLibrary.filter(x => x.id !== b.id);
  persistBands();
  closeModal(document.getElementById('bandModal'));
  let changed = false;
  for (const k of ['j1', 'j2']) {
    if (chosenBand[k] !== b.id || (shared && k === other)) continue;
    chosenBand[k] = null;
    const next = firstBandFor(k);
    if (k === key && net.active && net.connected && netLocked()) { setPlayerBand(k, next); continue; }
    chosenBand[k] = next; changed = true;
  }
  if (changed && phase !== 'jeu') bandChanged(); else renderBandSection();
}

function exportBand() {
  const b = editBand;
  const slug = (b.nom || 'bande').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  const { id, joueur, ...data } = b;
  downloadJson({ format: 'bushido-bande', ...data }, `bande-${slug || 'sans-nom'}.json`);
}

// Import d'un fichier .json (une bande, ou une liste de bandes) dans la liste du joueur key ;
// la (première) bande importée devient sa bande
let importFor = 'j1';
function importBands(text, key = importFor) {
  let data;
  try { data = JSON.parse(text); } catch { alert('Fichier illisible (JSON invalide).'); return; }
  const list = (Array.isArray(data) ? data : [data]).filter(x => x && (Array.isArray(x.modeles) || Array.isArray(x.socles)));
  if (!list.length) { alert('Ce fichier ne contient pas de bande.'); return; }
  const added = list.map(src => normalizeBand({ ...src, joueur: key }, newBandId()));
  bandLibrary.push(...added);
  persistBands();
  setPlayerBand(key, added[0].id);
  alert(list.length > 1
    ? `${list.length} bandes importées dans la liste du Joueur ${key === 'j1' ? 1 : 2} : « ${added[0].nom} » est choisie.`
    : `« ${added[0].nom} » importée : c'est la bande du Joueur ${key === 'j1' ? 1 : 2}.`);
}

document.getElementById('bandAddRow').addEventListener('click', e => {
  e.currentTarget.blur();
  if (editBand.modeles.length < MAX_MODELS_PER_LIST) { editBand.modeles.push(blankModel()); renderBandEditor(); }
});
document.getElementById('bandSave').addEventListener('click', e => { e.currentTarget.blur(); saveBandFromEditor(); });
document.getElementById('bandDup').addEventListener('click', e => { e.currentTarget.blur(); duplicateBand(); });
document.getElementById('bandDelete').addEventListener('click', e => { e.currentTarget.blur(); deleteBand(); });
document.getElementById('bandExport').addEventListener('click', e => { e.currentTarget.blur(); exportBand(); });
const bandFile = document.getElementById('bandFile');
bandFile.addEventListener('change', () => { const f = bandFile.files[0]; if (f) f.text().then(importBands); });
