// Catalogue des cartes : onglets, recherche, filtres, tri, libellés (statistiques, coût), fiche dépliée
// (js/commun/fiche.js).
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// Onglets du catalogue, onglet affiché, cartes dont la fiche est dépliée
const TABS = [
  { id: 'profil', label: 'Profils', genres: ['profil', 'invocation'] },
  { id: 'upgrade', label: 'Enhancements & Equipment', genres: ['amelioration', 'equipement'] },
  { id: 'evenement', label: 'Events', genres: ['evenement', 'autre'] },
  { id: 'terrain', label: 'Terrains', genres: ['terrain'] },
  { id: 'communale', label: 'Communales', genres: ['communale'] },
];
let tab = 'profil';
// Carte affichée dans l'onglet t ? (Profils : aussi les cartes de référence d'invocation)
const inTab = (t, c) => t.genres.includes(c.genre);
let expanded = new Set();

// ---- Fiche complète d'une carte : fiche.js (partagé avec l'application) ----------------
const { ficheOf } = window.Fiche;

function matches(c, q) {
  if (!q) return true;
  const hay = [c.nom, c.texte, (c.types || []).join(' '), ...(c.figurines || []).map(f => f.nom + ' ' + (f.traitsTexte || ''))]
    .join(' ').toLowerCase();
  return q.split(/\s+/).every(w => hay.includes(w));
}

function statsLine(c) {
  if (isFigCard(c)) {
    const f = c.figurines[0];
    const tailles = [...new Set(c.figurines.flatMap(x => x.tailles))].map(t => t + ' mm').join(' / ');
    const gab = [...new Set(c.figurines.map(x => x.gabarit).filter(Boolean))].join(' / '); // taille (Tiny…Huge)
    return h('div', { class: 'stats' },
      `${gab ? `Taille ${gab} · ` : ''}Socle ${tailles} · Mv `, h('b', { text: f.deplacement }), ' · Ki ', h('b', { text: `${f.kiStat}/${f.ki}` }),
      ' · PV ', h('b', { text: f.vie }), ` · Mêlée ${f.melee || '—'} · Tir ${f.tir || '—'}`);
  }
  if (c.genre === 'terrain') {
    const dims = c.forme === 'rond' ? `socle ${c.diametreMm} mm` : `gabarit ${c.largeur}" × ${c.profondeur}"`;
    return h('div', { class: 'stats', text: `[${c.passage}, ${c.visibilite}, ${c.taille}]${c.destructible ? ' [Destructible]' : ''} · ${dims} · Max ${c.max || 1}` });
  }
  return h('div', { class: 'stats', text: `${GENRE_LABEL[c.genre] || c.genre} · Max ${c.max || 1}` });
}

function costLabel(c) {
  if (c.genre === 'invocation') return '0'; // carte de référence : figurines invoquées, hors du total
  if (c.genre === 'profil' && c.figurines.length > 1) {
    const costs = [...new Set(c.figurines.map(f => f.cout))];
    const base = Number(c.cout) || 0;
    const all = groupCost(c, { slots: c.figurines.map(() => true) }); // prix groupé (« 30 for Both »)
    return (base ? `${base} + ` : '') + (costs.length === 1 ? `${costs[0]} / fig. (×${c.figurines.length})` : costs.join(' / ') + ' / fig.')
      + (all !== null ? ` · ${all} ${c.figurines.length === 2 ? 'les deux' : 'toutes'}` : '');
  }
  if (c.coutX) return fmtX(c) + (c.coutX.max ? ` (X ≤ ${c.coutX.max})` : '');
  return fmtCost(c.cout);
}

// Liste des types de la faction (filtre « Type »), remplie quand la faction change
let typeFilterFor = null;
function fillTypeFilter(ids) {
  if (typeFilterFor === state.faction) return;
  typeFilterFor = state.faction;
  const sel = $('fType'), cur = sel.value;
  const types = [...new Set(ids.map(card).filter(c => c && c.genre === 'profil').flatMap(c => c.types || []))].sort();
  sel.textContent = '';
  sel.append(h('option', { value: '', text: 'tous' }), ...types.map(t => h('option', { value: t, text: t })));
  sel.value = types.includes(cur) ? cur : '';
}

function renderCatalog() {
  const tabsBox = $('tabs');
  tabsBox.textContent = '';
  const ids = [...faction().cartes, ...(faction().conditionnelles || []).filter(id => $('showOutTheme').checked || allowed(id))];
  for (const t of TABS) {
    const n = ids.filter(id => card(id) && inTab(t, card(id))).length;
    tabsBox.append(h('button', { class: t.id === tab ? 'active' : '', onclick: () => { tab = t.id; renderCatalog(); } }, `${t.label} (${n})`));
  }
  const genres = TABS.find(t => t.id === tab).genres;
  const q = $('search').value.trim().toLowerCase();
  // Bande Ronin : la case « Ronin » ne sert pas (toutes les cartes sont Ronin)
  const ronin = $('showRonin').checked || roninBand();
  $('showRonin').parentElement.hidden = roninBand();
  const outTheme = $('showOutTheme').checked;
  // Filtres : socle, type, Unique, coût dans le riz restant ; tri
  const fSize = Number($('fSize').value), fType = $('fType').value;
  const fUnique = $('fUnique').checked, fNon = $('fNonUnique').checked, fFits = $('fFits').checked;
  const left = Number(state.limite) > 0 ? Number(state.limite) - totalCost() : Infinity;
  const minCost = c => isFigCard(c)
    ? (Number(c.cout) || 0) + Math.min(...c.figurines.map(f => Number(f.cout) || 0))
    : (Number(c.cout) || 0) + (c.coutX ? (Number(c.coutX.par) || 1) * defaultX(c) : 0);
  const sizeOf = c => (isFigCard(c) ? Math.min(...c.figurines.flatMap(f => f.tailles)) : 0);
  // Socle et Type ne concernent que les cartes de figurines (profils, invocations) : ils ne
  // vident pas les onglets Enhancements, Events, Terrains… quand ils restent réglés
  const hasFigs = c => Array.isArray(c.figurines) && c.figurines.length > 0;
  const keep = c => (!fSize || !hasFigs(c) || c.figurines.some(f => f.tailles.includes(fSize)))
    && (!fType || !hasFigs(c) || (c.types || []).includes(fType))
    && (!fUnique || c.unique) && (!fNon || !c.unique)
    && (!fFits || minCost(c) <= left);
  const sorts = {
    nom: (a, b) => a.nom.localeCompare(b.nom),
    cout: (a, b) => minCost(a) - minCost(b) || a.nom.localeCompare(b.nom),
    coutDesc: (a, b) => minCost(b) - minCost(a) || a.nom.localeCompare(b.nom),
    socle: (a, b) => sizeOf(a) - sizeOf(b) || a.nom.localeCompare(b.nom),
  };
  const sortFn = sorts[$('sortBy').value] || sorts.nom;
  const list = ids.map(card).filter(c => c && inTab(TABS.find(t => t.id === tab), c) && (ronin || !isRonin(c) || isMulti(c)) && matches(c, q)
    && (outTheme || cardPermitted(c) !== false) && keep(c))
    .sort((a, b) => (isRonin(a) - isRonin(b)) || sortFn(a, b));
  fillTypeFilter(ids);
  $('catCount').textContent = `${list.length} carte(s) — ${faction().nom}${ronin && !roninBand() ? ' + Ronin' : ''}`;
  const box = $('catList');
  box.textContent = '';
  const inBand = new Set(state.items.map(it => it.id));
  for (const c of list) {
    // Profils et invocations : ajoutables plusieurs fois (exemplaires à invoquer)
    const used = state.items.filter(it => it.id === c.id).length;
    const again = isFigCard(c) && used > 0;
    const full = isFigCard(c) ? false : perModelMax(c) ? false : used >= (c.max || 1);
    const open = expanded.has(c.id);
    const row = h('div', { class: 'card-row' + (inBand.has(c.id) ? ' in-band' : '') + ((c.cout === null || c.cout === undefined) && c.genre !== 'invocation' ? ' blocked' : '') },
      h('div', { class: 'card-head' },
        h('span', { class: 'name', title: 'Afficher / masquer le détail', onclick: () => { open ? expanded.delete(c.id) : expanded.add(c.id); renderCatalog(); } },
          c.nom,
          c.unique ? h('span', { class: 'tag unique', text: 'Unique' }) : null,
          vimOk(c) ? h('span', { class: 'tag vim', text: 'VIM', title: 'Peut être VIM (scénarios) : Unique, ni Insignificant, ni Animal, ni Abomination' }) : null,
          isMulti(c) ? h('span', { class: 'tag multi', text: 'Multi-factions', title: 'Carte commune à toutes les factions' })
            : outsider(c) ? h('span', { class: 'tag ronin', text: 'Ronin' }) : null,
          c.genre === 'invocation' ? h('span', { class: 'tag inv', text: 'Invocation', title: 'Carte de référence : ses figurines sont invoquées (hors du total)' }) : null,
          c.genre === 'equipement' || c.genre === 'amelioration' ? h('span', { class: 'tag', text: GENRE_LABEL[c.genre] }) : null,
          c.genre === 'terrain' && c.enJeu ? h('span', { class: 'tag', text: 'posé en partie' }) : null,
          cardPermitted(c) === false ? h('span', { class: 'tag ronin', text: 'hors thème' }) : null),
        h('span', { class: 'cost', text: costLabel(c) }),
        h('button', { class: 'small', disabled: full, title: full ? 'Déjà dans la bande' : again ? 'Déjà dans la bande : ajouter un autre exemplaire (par ex. à invoquer)' : 'Ajouter à la bande',
          onclick: () => addCard(c.id) }, full ? '✓' : again ? '✓＋' : '＋')),
      statsLine(c),
      c.types && c.types.length ? h('div', { class: 'types', text: c.types.join(', ') }) : null,
      open ? ficheOf(c) : null);
    box.append(row);
  }
  if (!list.length) box.append(h('div', { class: 'empty', text: 'Aucune carte.' }));
}
