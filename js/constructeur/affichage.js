// Affichage : réglages de la bande, avertissements, libellés des cartes (statistiques, coût).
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
  for (const c of themes) tsel.append(h('option', { value: c.id, text: c.nom + (isRonin(c) ? ' (Ronin)' : '') }));
  if (state.theme && !themes.some(c => c.id === state.theme) && card(state.theme)) {
    tsel.append(h('option', { value: state.theme, text: card(state.theme).nom + ' (hors faction)' }));
  }
  tsel.value = state.theme || '';
  const tt = $('themeText');
  const th = state.theme && card(state.theme);
  tt.hidden = !th;
  tt.textContent = th ? (th.texte || '(pas de texte)') : '';
}

function renderWarnings() {
  const w = warnings();
  const box = $('warnings');
  box.textContent = '';
  if (!w.length) box.append(h('div', { class: 'none', text: '✔ Aucun problème détecté.' }));
  else box.append(h('ul', {}, w.map(t => h('li', { text: t }))));
}

function matches(c, q) {
  if (!q) return true;
  const hay = [c.nom, c.texte, (c.types || []).join(' '), ...(c.figurines || []).map(f => f.nom + ' ' + (f.traitsTexte || ''))]
    .join(' ').toLowerCase();
  return q.split(/\s+/).every(w => hay.includes(w));
}

function statsLine(c) {
  if (c.genre === 'profil') {
    const f = c.figurines[0];
    const tailles = [...new Set(c.figurines.flatMap(x => x.tailles))].map(t => t + ' mm').join(' / ');
    return h('div', { class: 'stats' },
      `Socle ${tailles} · Mv `, h('b', { text: f.deplacement }), ' · Ki ', h('b', { text: `${f.kiStat}/${f.ki}` }),
      ' · PV ', h('b', { text: f.vie }), ` · Mêlée ${f.melee || '—'} · Tir ${f.tir || '—'}`);
  }
  if (c.genre === 'terrain') {
    const dims = c.forme === 'rond' ? `socle ${c.diametreMm} mm` : `gabarit ${c.largeur}" × ${c.profondeur}"`;
    return h('div', { class: 'stats', text: `[${c.passage}, ${c.visibilite}, ${c.taille}]${c.destructible ? ' [Destructible]' : ''} · ${dims} · Max ${c.max || 1}` });
  }
  return h('div', { class: 'stats', text: `${GENRE_LABEL[c.genre] || c.genre} · Max ${c.max || 1}` });
}

function costLabel(c) {
  if (c.genre === 'profil' && c.figurines.length > 1) {
    const costs = [...new Set(c.figurines.map(f => f.cout))];
    const base = Number(c.cout) || 0;
    const all = groupCost(c, { slots: c.figurines.map(() => true) }); // prix groupé (« 30 for Both »)
    return (base ? `${base} + ` : '') + (costs.length === 1 ? `${costs[0]} / fig. (×${c.figurines.length})` : costs.join(' / ') + ' / fig.')
      + (all !== null ? ` · ${all} ${c.figurines.length === 2 ? 'les deux' : 'toutes'}` : '');
  }
  return fmtCost(c.cout);
}
