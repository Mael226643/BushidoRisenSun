// Affichage : réglages de la bande (nom, faction, limite, thème…) et liste des avertissements.
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// ---- Rendu ----------------------------------------------------------------------------
function renderSettings() {
  $('bandName').value = state.nom;
  $('bandColor').value = state.couleur;
  $('limit').value = String(state.limite);
  $('reserveLimit').value = String(state.reserveLimite || 0);
  $('hiredSwords').checked = !!state.hiredSwords;
  const fsel = $('faction');
  if (!fsel.options.length) {
    for (const f of DATA.factions) fsel.append(h('option', { value: f.id, text: f.nom }));
  }
  fsel.value = state.faction;
  const tsel = $('theme');
  tsel.textContent = '';
  tsel.append(h('option', { value: '', text: '(aucun)' }));
  const themes = faction().cartes.map(card).filter(c => c && c.genre === 'theme')
    .sort((a, b) => (isRonin(a) - isRonin(b)) || a.nom.localeCompare(b.nom));
  for (const c of themes) tsel.append(h('option', { value: c.id, text: c.nom + (outsider(c) ? ' (Ronin)' : '') }));
  if (state.theme && !themes.some(c => c.id === state.theme) && card(state.theme)) {
    tsel.append(h('option', { value: state.theme, text: card(state.theme).nom + ' (hors faction)' }));
  }
  tsel.value = state.theme || '';
  const tt = $('themeText');
  const th = state.theme && card(state.theme);
  tt.hidden = !th;
  tt.textContent = th ? (th.texte || '(pas de texte)') : '';
  // Effets permanents reconnus dans le texte du thème (reportés sur les figurines à l'export)
  const fx = $('themeEffects');
  const ef = th ? themeEffects() : [];
  fx.hidden = !ef.length;
  fx.textContent = '';
  if (ef.length) fx.append(h('b', { text: 'Effets du thème sur les figurines' }),
    h('span', { class: 'note', text: ' (permanents, reportés dans l\'application ; les autres effets restent sur la carte du thème)' }),
    h('ul', {}, ef.map(e => h('li', { text: e.ligne }))));
}

function renderWarnings() {
  const w = warnings();
  const box = $('warnings');
  box.textContent = '';
  if (!w.length) box.append(h('div', { class: 'none', text: '✔ Aucun problème détecté.' }));
  else box.append(h('ul', {}, w.map(t => h('li', { text: t }))));
}

