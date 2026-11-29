// Catalogue des cartes : onglets, recherche, filtres, tri, fiche dépliée (js/commun/fiche.js).
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// ---- Fiche complète d'une carte : fiche.js (partagé avec l'application) ----------------
const { ficheOf } = window.Fiche;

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
    const n = ids.filter(id => card(id) && t.genres.includes(card(id).genre)).length;
    tabsBox.append(h('button', { class: t.id === tab ? 'active' : '', onclick: () => { tab = t.id; renderCatalog(); } }, `${t.label} (${n})`));
  }
  const genres = TABS.find(t => t.id === tab).genres;
  const q = $('search').value.trim().toLowerCase();
  const ronin = $('showRonin').checked;
  const outTheme = $('showOutTheme').checked;
  // Filtres : socle, type, Unique, coût dans le riz restant ; tri
  const fSize = Number($('fSize').value), fType = $('fType').value;
  const fUnique = $('fUnique').checked, fNon = $('fNonUnique').checked, fFits = $('fFits').checked;
  const left = Number(state.limite) > 0 ? Number(state.limite) - totalCost() : Infinity;
  const minCost = c => c.genre === 'profil'
    ? (Number(c.cout) || 0) + Math.min(...c.figurines.map(f => Number(f.cout) || 0)) : Number(c.cout) || 0;
  const sizeOf = c => (c.genre === 'profil' ? Math.min(...c.figurines.flatMap(f => f.tailles)) : 0);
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
  const list = ids.map(card).filter(c => c && genres.includes(c.genre) && (ronin || !isRonin(c)) && matches(c, q)
    && (outTheme || cardPermitted(c) !== false) && keep(c))
    .sort((a, b) => (isRonin(a) - isRonin(b)) || sortFn(a, b));
  fillTypeFilter(ids);
  $('catCount').textContent = `${list.length} carte(s) — ${faction().nom}${ronin ? ' + Ronin' : ''}`;
  const box = $('catList');
  box.textContent = '';
  const inBand = new Set(state.items.map(it => it.id));
  for (const c of list) {
    const used = state.items.filter(it => it.id === c.id).length;
    const full = c.genre === 'profil' ? used >= 1 : perModelMax(c) ? false : used >= (c.max || 1);
    const open = expanded.has(c.id);
    const row = h('div', { class: 'card-row' + (inBand.has(c.id) ? ' in-band' : '') + (c.cout === null || c.cout === undefined ? ' blocked' : '') },
      h('div', { class: 'card-head' },
        h('span', { class: 'name', title: 'Afficher / masquer le détail', onclick: () => { open ? expanded.delete(c.id) : expanded.add(c.id); renderCatalog(); } },
          c.nom,
          c.unique ? h('span', { class: 'tag unique', text: 'Unique' }) : null,
          vimOk(c) ? h('span', { class: 'tag vim', text: 'VIM', title: 'Peut être VIM (scénarios) : Unique, ni Insignificant, ni Animal, ni Abomination' }) : null,
          isRonin(c) ? h('span', { class: 'tag ronin', text: 'Ronin' }) : null,
          c.genre === 'equipement' || c.genre === 'amelioration' ? h('span', { class: 'tag', text: GENRE_LABEL[c.genre] }) : null,
          c.genre === 'terrain' && c.enJeu ? h('span', { class: 'tag', text: 'posé en partie' }) : null,
          cardPermitted(c) === false ? h('span', { class: 'tag ronin', text: 'hors thème' }) : null),
        h('span', { class: 'cost', text: costLabel(c) }),
        h('button', { class: 'small', disabled: full, title: full ? 'Déjà dans la bande' : 'Ajouter à la bande', onclick: () => addCard(c.id) }, full ? '✓' : '＋')),
      statsLine(c),
      c.types && c.types.length ? h('div', { class: 'types', text: c.types.join(', ') }) : null,
      open ? ficheOf(c) : null);
    box.append(row);
  }
  if (!list.length) box.append(h('div', { class: 'empty', text: 'Aucune carte.' }));
}
