// Invocations : figurines invocables (manuelles ou détectées dans le texte des cartes), sous-partie
// de la bande : nombre de figurines par invocation, Enhancements / Equipment rattachés (coût 0).
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// ---- Invocations -----------------------------------------------------------------------------
// Phrases « Summon … » d'une liste de cartes (profils, Ki Feats, Enhancements, Events, terrains) :
// [{ id (carte qui invoque), s (phrase normalisée) }] ; « Small Swarm of Rats » = « Small Rat Swarm »
function summonSentencesOf(cards) {
  const out = [];
  for (const c of cards) {
    if (!c || c.genre === 'invocation') continue;
    const texts = [c.texte || '', ...(c.kiFeats || []).map(k => k.texte || ''), ...(c.effets || []).map(e => e.texte),
      ...(c.figurines || []).flatMap(f => [...(f.kiFeats || []).map(k => k.texte || ''), ...(f.effets || []).map(e => e.texte)])];
    for (const t of texts) for (const sen of String(t).split(/(?<=[.!])\s+|\n/)) {
      if (/summon/i.test(sen)) out.push({ id: c.id, s: norm(sen).replace(/\bswarms? of (\w+?)s\b/g, '$1 swarm') });
    }
  }
  return out;
}
// Phrases « Summon » des cartes de la bande
const summonSentences = () => summonSentencesOf(mainItems().filter(it => genreOf(it) !== 'invocation').map(it => card(it.id)));
const baseName = n => String(n).replace(/\s+([A-Z]|\d+)$/, '');
// Carte (invocation ou profil) citée dans une des phrases d'une autre carte ? (Gendo « … in BtB with
// Gendo » ne s'invoque pas lui-même)
function citedIn(c, sens) {
  const names = [...new Set([c.nom, ...c.figurines.map(f => baseName(f.nom))].map(norm))].filter(n => n.length > 3);
  return names.some(n => sens.some(x => x.id !== c.id && (x.s.includes(n) || (n.endsWith('s') && x.s.includes(n.slice(0, -1))))));
}
const factionPool = () => [...faction().cartes, ...(faction().conditionnelles || [])].map(card)
  .filter(c => c && (c.genre === 'invocation' || c.genre === 'profil') && c.figurines && c.figurines.length);
// Onglet Invocations du catalogue : cartes de référence + profils cités dans une phrase « Summon »
// de n'importe quelle carte de la faction (calculé une fois par faction)
const summonTabCache = new Map();
function summonTabIds() {
  if (summonTabCache.has(state.faction)) return summonTabCache.get(state.faction);
  const sens = summonSentencesOf(faction().cartes.map(card));
  const pool = factionPool().filter(c => c.genre === 'invocation' || citedIn(c, sens));
  // Même nom en carte de référence et en profil : la carte de référence seulement
  const ids = new Set(pool.filter(c => c.genre === 'invocation' || !pool.some(o => o !== c && o.genre === 'invocation' && norm(o.nom) === norm(c.nom))).map(c => c.id));
  summonTabCache.set(state.faction, ids);
  return ids;
}
// Cartes invocables de la bande : détectées (citées par une carte de la bande) + ajoutées (items
// « invocation » : carte de référence, ou profil ajouté depuis l'onglet Invocations avec invoc: true)
function summonables() {
  const sens = summonSentences();
  const auto = sens.length ? factionPool().filter(c => citedIn(c, sens))
    .sort((a, b) => (b.genre === 'invocation') - (a.genre === 'invocation')) : []; // carte de référence d'abord
  const items = itemsOf('invocation');
  const out = [];
  // Une seule fois par nom (une même figurine existe parfois en carte de référence et en profil)
  for (const c of [...items.map(it => card(it.id)), ...auto]) {
    if (!c || out.some(o => o.c === c || norm(o.c.nom) === norm(c.nom))) continue;
    const it = items.find(x => x.id === c.id);
    out.push({ c, auto: auto.includes(c) && !(it && !it.auto), it });
  }
  return out;
}
// Figurines distinctes d'une carte invocable : { nom, f, n } (n = figurines identiques sur la carte)
function summonGroups(c) {
  const groups = new Map();
  for (const f of c.figurines) {
    const k = baseName(f.nom);
    if (!groups.has(k)) groups.set(k, { nom: c.figurines.length === 1 ? c.nom : k, f, n: 0 });
    groups.get(k).n++;
  }
  return [...groups.values()];
}
// Nombre de figurines choisi pour le groupe g (index) d'une invocation : it.nb[g], sinon toutes celles de la carte
function summonCount(entry, g) {
  const v = entry.it && entry.it.nb ? Number(entry.it.nb[g]) : NaN;
  return Number.isFinite(v) && v >= 0 ? v : summonGroups(entry.c)[g].n;
}
// Figurines invoquées (pour les rattachements) : clé « s:<carte>:<groupe>:<n> »
function summonModels() {
  const out = [];
  for (const entry of summonables()) {
    summonGroups(entry.c).forEach((g, gi) => {
      const k = summonCount(entry, gi);
      for (let j = 0; j < k; j++) {
        const nom = k > 1 ? `${g.nom} ${j + 1}` : g.nom;
        out.push({ key: `s:${entry.c.id}:${gi}:${j}`, c: entry.c, f: g.f, i: 0, nom, label: `${nom} (invocation)`, taille: g.f.tailles[0], summon: true });
      }
    });
  }
  return out;
}
// Figurines auxquelles on peut rattacher un Enhancement / Equipment : recrutées puis invoquées
const attachModels = () => [...chosenModels(), ...summonModels()];
const isSummonKey = key => String(key || '').startsWith('s:');
// Nombre de figurines d'une invocation : crée l'item si l'invocation n'était que détectée
function setSummonCount(entry, g, v) {
  let it = entry.it;
  if (!it) {
    it = { uid: nextUid++, id: entry.c.id, invoc: true, auto: true };
    state.items.push(it);
  }
  it.nb = { ...(it.nb || {}), [g]: Math.max(0, Math.min(20, Math.round(Number(v) || 0))) };
  changed();
}
// Export : une entrée par figurine distincte, max = nombre choisi ; Enhancements / Equipment par
// figurine (equipements[n]) ; effets permanents du thème comme pour les figurines recrutées
function summonExport() {
  const out = [];
  const equips = key => state.items.filter(it => ['amelioration', 'equipement'].includes(genreOf(it)) && it.cible === key)
    .map(it => card(it.id).nom);
  for (const entry of summonables()) {
    summonGroups(entry.c).forEach((g, gi) => {
      const k = summonCount(entry, gi);
      if (!k) return;
      const fx = themeEffectsFor({ c: entry.c, f: g.f, nom: g.nom });
      const traits = { ...(g.f.traits || {}), ...fx.traits };
      for (const [t, v] of Object.entries(fx.traits)) if (!v) delete traits[t];
      const eq = Array.from({ length: k }, (_, j) => equips(`s:${entry.c.id}:${gi}:${j}`));
      out.push({ nom: g.nom, carte: entry.c.nom, carteId: entry.c.id, taille: g.f.tailles[0],
        deplacement: fx.move ? (Number(g.f.deplacement) || 0) + fx.move : g.f.deplacement,
        vie: g.f.vie, ki: g.f.ki, traits, max: k, stats: statsOf(g.f), kami: isKami(g.f),
        ...(eq.some(x => x.length) ? { equipements: eq } : {}), ...(fx.textes.length ? { effetsTheme: fx.textes } : {}) });
    });
  }
  return out;
}
function renderSummons() {
  const box = $('bandSummons');
  box.textContent = '';
  const list = summonables();
  if (!list.length) box.append(h('div', { class: 'empty', text: 'Aucune.' }));
  for (const entry of list) {
    const { c, auto, it } = entry;
    const rows = summonGroups(c).map((g, gi) => {
      const inp = h('input', { type: 'number', class: 'xval', min: 0, max: 20, step: 1, value: summonCount(entry, gi),
        title: 'Nombre de figurines que la bande peut invoquer' });
      inp.addEventListener('change', () => setSummonCount(entry, gi, inp.value));
      return h('label', { class: 'bsub xrow' }, `${g.nom} ×`, inp,
        h('span', { class: 'note', text: ` ${g.f.tailles[0]} mm · Mv ${g.f.deplacement} · PV ${g.f.vie}` }));
    });
    box.append(h('div', { class: 'bitem' }, h('div', { class: 'bhead' },
      h('span', { class: 'name' }, c.nom, h('span', { class: 'tag', text: auto ? 'auto' : 'ajoutée' })),
      h('span', { class: 'cost', text: '0' }),
      it && !auto ? h('button', { class: 'small', title: 'Retirer', onclick: () => removeItem(it.uid) }, '✕') : null), ...rows));
  }
}
