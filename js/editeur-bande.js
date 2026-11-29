// Étape « Bandes » de la mise en place et éditeur de bande ; raccourcis clavier.
// Fichier de l'application index.html, chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Bandes : étape de mise en place et éditeur ---------------------------
// Étape « Bandes » : une liste déroulante par joueur, aperçu, bouton ✎ Éditer
function renderBandSection() {
  const box = document.getElementById('bandChoices');
  box.replaceChildren(...['j1', 'j2'].map(key => {
    const band = bandOf(key);
    const sel = elh('select');
    for (const b of bandLibrary) {
      sel.append(elh('option', { value: b.id, selected: b.id === chosenBand[key],
        textContent: b.nom + (b.exemple ? ' (exemple)' : '') }));
    }
    sel.addEventListener('change', () => { chosenBand[key] = sel.value; sel.blur(); bandChanged(); });
    const card = elh('div', { className: 'band-pick' }, [
      elh('div', { className: 'bp-title', textContent: `Joueur ${key === 'j1' ? 1 : 2} (${sideLabel(key)})` }),
      sel,
      elh('div', { className: 'bp-info' }, [elh('span', { className: 'bp-dot' }),
        elh('span', { textContent: band ? `${band.modeles.length} modèle(s)` : 'aucune bande' }),
        elh('button', { textContent: '✎ Éditer', disabled: !band,
          onclick: e => { e.currentTarget.blur(); openBandEditor(band, key); } })]),
      band && bandCardsSummary(band) ? elh('div', { className: 'bp-cards', textContent: bandCardsSummary(band) }) : '',
    ]);
    card.style.setProperty('--pc', alignColor(key));
    return card;
  }));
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
// bibliothèque si besoin) ; sauvegarde sans bandes (avant v12) → bandes d'exemple
function restoreBands(saved) {
  let added = false;
  for (const key of ['j1', 'j2']) {
    const src = saved && saved[key];
    if (!src) { chosenBand[key] = (bandLibrary.find(b => b.id === `exemple-liste${key === 'j1' ? 1 : 2}`) || bandLibrary[0] || {}).id; continue; }
    const band = normalizeBand(src);
    if (!bandLibrary.some(b => b.id === band.id)) { bandLibrary.push({ ...band, exemple: false }); added = true; }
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
    : { id: null, nom: '', couleur: '#3f8f5a', exemple: false, modeles: [blankModel()] };
  editFor = forKey;
  renderBandEditor();
  openModal(document.getElementById('bandModal'));
  document.getElementById('bandName').focus();
}

function renderBandEditor() {
  const b = editBand;
  document.getElementById('bandModalTitle').textContent = b.id ? (b.exemple ? 'Bande d\'exemple' : 'Modifier la bande') : 'Nouvelle bande';
  const nameIn = document.getElementById('bandName'), colorIn = document.getElementById('bandColor');
  nameIn.value = b.nom; colorIn.value = b.couleur;
  nameIn.oninput = () => { b.nom = nameIn.value; };
  colorIn.oninput = () => { b.couleur = colorIn.value; };
  document.getElementById('bandCount').textContent = `${b.modeles.length}/${MAX_MODELS_PER_LIST} modèles`;
  document.getElementById('bandNote').textContent = b.exemple
    ? 'Bande d\'exemple (socles.js) : elle ne peut pas être modifiée, « Enregistrer » crée une copie.' : '';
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
  document.getElementById('bandSave').textContent = b.exemple ? '💾 Enregistrer une copie' : '💾 Enregistrer';
  document.getElementById('bandDelete').disabled = !b.id || b.exemple;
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
  const isCopy = editBand.exemple || !editBand.id;
  const saved = normalizeBand({ ...editBand, exemple: false, nom: editBand.nom.trim(),
    modeles: editBand.modeles.map((m, i) => ({ ...m, nom: m.nom.trim() || `Modèle ${i + 1}` })) },
  isCopy ? newBandId() : editBand.id);
  const idx = bandLibrary.findIndex(x => x.id === saved.id);
  if (idx >= 0) bandLibrary[idx] = saved; else bandLibrary.push(saved);
  persistBands();
  // La bande éditée par un joueur devient sa bande ; une bande déjà jouée est remise à jour
  if (editFor) chosenBand[editFor] = saved.id;
  closeModal(document.getElementById('bandModal'));
  const inPlay = chosenBand.j1 === saved.id || chosenBand.j2 === saved.id;
  if (inPlay && phase !== 'jeu') bandChanged(); else renderBandSection();
}

function duplicateBand() {
  editBand = { ...JSON.parse(JSON.stringify(editBand)), id: null, exemple: false, nom: `${editBand.nom} (copie)` };
  editFor = null;
  renderBandEditor();
}

function deleteBand() {
  const b = editBand;
  if (!b.id || b.exemple || !confirm(`Supprimer la bande « ${b.nom} » ?`)) return;
  bandLibrary = bandLibrary.filter(x => x.id !== b.id);
  persistBands();
  closeModal(document.getElementById('bandModal'));
  let changed = false;
  for (const key of ['j1', 'j2']) {
    if (chosenBand[key] === b.id) { chosenBand[key] = (bandLibrary[key === 'j1' ? 0 : 1] || bandLibrary[0]).id; changed = true; }
  }
  if (changed && phase !== 'jeu') bandChanged(); else renderBandSection();
}

function downloadJson(obj, fname) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = fname;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportBand() {
  const b = editBand;
  const slug = (b.nom || 'bande').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
  const { id, exemple, ...data } = b;
  downloadJson({ format: 'bushido-bande', ...data }, `bande-${slug || 'sans-nom'}.json`);
}

// Import d'un fichier .json : une bande, ou une liste de bandes
function importBands(text) {
  let data;
  try { data = JSON.parse(text); } catch { alert('Fichier illisible (JSON invalide).'); return; }
  const list = (Array.isArray(data) ? data : [data]).filter(x => x && (Array.isArray(x.modeles) || Array.isArray(x.socles)));
  if (!list.length) { alert('Ce fichier ne contient pas de bande.'); return; }
  for (const src of list) bandLibrary.push(normalizeBand({ ...src, exemple: false }, newBandId()));
  persistBands();
  renderBandSection();
  alert(`${list.length} bande(s) importée(s) : choisissez-la dans la liste d'un joueur.`);
}

document.getElementById('bandNew').addEventListener('click', e => { e.currentTarget.blur(); openBandEditor(null); });
document.getElementById('bandAddRow').addEventListener('click', e => {
  e.currentTarget.blur();
  if (editBand.modeles.length < MAX_MODELS_PER_LIST) { editBand.modeles.push(blankModel()); renderBandEditor(); }
});
document.getElementById('bandSave').addEventListener('click', e => { e.currentTarget.blur(); saveBandFromEditor(); });
document.getElementById('bandDup').addEventListener('click', e => { e.currentTarget.blur(); duplicateBand(); });
document.getElementById('bandDelete').addEventListener('click', e => { e.currentTarget.blur(); deleteBand(); });
document.getElementById('bandExport').addEventListener('click', e => { e.currentTarget.blur(); exportBand(); });
const bandFile = document.getElementById('bandFile');
document.getElementById('bandImport').addEventListener('click', e => { e.currentTarget.blur(); bandFile.value = ''; bandFile.click(); });
bandFile.addEventListener('change', () => { const f = bandFile.files[0]; if (f) f.text().then(importBands); });

document.getElementById('diceBtn').addEventListener('click', e => {
  e.currentTarget.blur();
  renderDice();
  openModal(document.getElementById('diceModal'));
});
document.getElementById('diceRoll').addEventListener('click', e => { e.currentTarget.blur(); rollDice(); });
document.getElementById('diceReroll').addEventListener('click', e => { e.currentTarget.blur(); rerollSelected(); });
document.getElementById('diceClear').addEventListener('click', e => {
  e.currentTarget.blur();
  for (const k of ['j1', 'j2']) dice[k].res = { att: [], def: [] };
  renderDice();
});

document.getElementById('helpBtn').addEventListener('click', e => {
  e.currentTarget.blur();
  openModal(document.getElementById('helpModal'));
});
document.getElementById('meleeBtn').addEventListener('click', e => { e.currentTarget.blur(); startMelee(); });
document.getElementById('scenarioBtn').addEventListener('click', e => {
  e.currentTarget.blur();
  openModal(document.getElementById('scenarioModal'));
});

window.addEventListener('keydown', e => {
  if (drag) return;
  // Fenêtre ouverte : Échap la ferme, les raccourcis du plateau sont ignorés
  const modal = openModalEl();
  if (modal) { if (e.key === 'Escape') closeModal(modal); return; }
  if (e.key === 'Escape' && stateEdit) { closeStateEditor(); return; }
  if (e.target instanceof HTMLSelectElement || e.target instanceof HTMLInputElement) return; // saisie en cours
  // Partie en ligne sans la main : seule la mesure (M / Échap) reste disponible
  if (netLocked() && !(e.key === 'm' || e.key === 'M' || (e.key === 'Escape' && measureMode))) return;
  if (e.key === 'm' || e.key === 'M') setMeasureMode(!measureMode);
  else if (e.key === 'Escape' && measureMode) setMeasureMode(false);
  else if ((e.key === 'Delete' || e.key === 'Backspace') && selected) removeBase(selected);
  else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedDecor && (!decorLock.checked || selectedDecor.bande)) {
    if (pending) flashConfirm(); else { const wasBand = selectedDecor.bande; removeDecor(selectedDecor); if (wasBand) renderTracker(); }
  }
  else if (e.key === 'Enter' && pending) { e.preventDefault(); if (!okButton.disabled) validateMove(); }
  else if (e.key === 'Escape' && pending) cancelMove();
});
window.addEventListener('resize', () => applyView());
