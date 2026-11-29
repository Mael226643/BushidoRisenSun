// « Mes bandes » (bibliothèque du constructeur) et brouillon, enregistrés dans le navigateur.
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// ---- Mes bandes : bibliothèque du constructeur (localStorage, par navigateur) ------------------
const LIB_KEY = 'bushido-constructeur-bandes';
function loadLib() {
  try { const l = JSON.parse(localStorage.getItem(LIB_KEY) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
}
function saveLib(list) {
  try { localStorage.setItem(LIB_KEY, JSON.stringify(list)); return true; }
  catch { alert('Impossible d\'enregistrer dans le navigateur : utilisez « Exporter la bande ».'); return false; }
}
const libEntry = () => loadLib().find(b => b.constructeur && b.constructeur.appId === state.appId);
const isDirty = () => { const e = libEntry(); return !e || JSON.stringify(e) !== JSON.stringify(exportData()); };
function libSave() {
  const list = loadLib().filter(b => !(b.constructeur && b.constructeur.appId === state.appId));
  list.push(exportData());
  list.sort((a, b) => String(a.nom).localeCompare(String(b.nom)));
  if (saveLib(list)) renderLibrary();
}
function libSwitch(appId) {
  if (state.items.length && isDirty() && confirm('Enregistrer les modifications de la bande en cours avant de changer ?')) libSave();
  const e = loadLib().find(b => b.constructeur && b.constructeur.appId === appId);
  if (e && restore(e)) changed(); else renderLibrary();
}
function libDuplicate() {
  state.appId = newAppId();
  state.nom = `${state.nom} (copie)`;
  libSave();
  changed();
}
function libDelete() {
  if (!libEntry()) { alert('Cette bande n\'est pas enregistrée dans « Mes bandes ».'); return; }
  if (!confirm(`Supprimer « ${state.nom} » de « Mes bandes » ?`)) return;
  saveLib(loadLib().filter(b => !(b.constructeur && b.constructeur.appId === state.appId)));
  const f = state.faction;
  state = blankState(); state.faction = f;
  changed();
}
function renderLibrary() {
  const sel = $('library'), list = loadLib();
  sel.textContent = '';
  const cur = libEntry();
  if (!cur) sel.append(h('option', { value: '', text: `${state.nom || 'Bande'} (non enregistrée)` }));
  for (const b of list) {
    const id = b.constructeur && b.constructeur.appId;
    if (!id) continue;
    sel.append(h('option', { value: id, text: `${b.nom} — ${b.faction || '?'} · ${b.coutTotal ?? '?'} riz` }));
  }
  sel.value = cur ? state.appId : '';
  $('libState').textContent = !cur ? 'Pas encore enregistrée.' : isDirty() ? 'Modifiée depuis le dernier enregistrement.' : 'Enregistrée.';
  $('libDel').disabled = !cur;
}

// ---- Brouillon (confort, par navigateur) ------------------------------------------------
const DRAFT_KEY = 'bushido-constructeur-brouillon';
function saveDraft() {
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(exportData())); } catch { /* stockage indisponible */ }
}
function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) restore(JSON.parse(raw));
  } catch { /* brouillon illisible : on repart de zéro */ }
}
