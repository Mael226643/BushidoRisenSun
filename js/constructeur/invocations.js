// Invocations : figurines invocables (manuelles ou détectées dans le texte des cartes).
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// ---- Invocations -----------------------------------------------------------------------------
// Phrases « Summon … » des cartes de la bande (profils, Ki Feats, Enhancements, Events, terrains)
function summonSentences() {
  const out = [];
  for (const it of mainItems()) {
    const c = card(it.id);
    if (!c || c.genre === 'invocation') continue;
    const texts = [c.texte || '', ...(c.kiFeats || []).map(k => k.texte || ''), ...(c.effets || []).map(e => e.texte),
      ...(c.figurines || []).flatMap(f => [...(f.kiFeats || []).map(k => k.texte || ''), ...(f.effets || []).map(e => e.texte)])];
    for (const t of texts) for (const sen of String(t).split(/(?<=[.!])\s+|\n/)) if (/summon/i.test(sen)) out.push(norm(sen));
  }
  return out;
}
const baseName = n => String(n).replace(/\s+([A-Z]|\d+)$/, '');
// Cartes invocables : détectées (invocation ou profil de la faction cité dans une phrase « Summon ») + ajout manuel
function summonables() {
  const sens = summonSentences();
  const pool = [...faction().cartes, ...(faction().conditionnelles || [])].map(card).filter(c => c && (c.genre === 'invocation' || c.genre === 'profil'));
  const auto = sens.length ? pool.filter(c => {
    const names = [...new Set([c.nom, ...c.figurines.map(f => baseName(f.nom))].map(norm))].filter(n => n.length > 3);
    return names.some(n => sens.some(sen => sen.includes(n) || (n.endsWith('s') && sen.includes(n.slice(0, -1)))));
  }) : [];
  const manual = itemsOf('invocation').map(it => card(it.id));
  const out = [];
  // Une seule fois par nom (une même figurine existe parfois en carte de référence et en profil)
  for (const c of [...manual, ...auto]) {
    if (out.some(o => o.c === c || norm(o.c.nom) === norm(c.nom))) continue;
    out.push({ c, auto: auto.includes(c) && !manual.includes(c), it: itemsOf('invocation').find(it => it.id === c.id) });
  }
  return out;
}
// Export : une entrée par figurine distincte, max = nombre de figurines identiques sur la carte
function summonExport() {
  const out = [];
  for (const { c } of summonables()) {
    const groups = new Map();
    for (const f of c.figurines) {
      const k = baseName(f.nom);
      if (!groups.has(k)) groups.set(k, { f, n: 0 });
      groups.get(k).n++;
    }
    for (const [nom, { f, n }] of groups) {
      out.push({ nom: c.figurines.length === 1 ? c.nom : nom, carte: c.nom, carteId: c.id, taille: f.tailles[0], deplacement: f.deplacement,
        vie: f.vie, ki: f.ki, traits: { ...(f.traits || {}) }, max: n, stats: statsOf(f), kami: isKami(f) });
    }
  }
  return out;
}
function renderSummons() {
  const box = $('bandSummons');
  box.textContent = '';
  const list = summonables();
  if (!list.length) box.append(h('div', { class: 'empty', text: 'Aucune.' }));
  for (const { c, auto, it } of list) {
    box.append(h('div', { class: 'bitem' }, h('div', { class: 'bhead' },
      h('span', { class: 'name' }, c.nom, h('span', { class: 'tag', text: auto ? 'auto' : 'ajoutée' }),
        h('span', { class: 'note', text: ` ${c.figurines.length} fig. · ${c.figurines[0].tailles[0]} mm · Mv ${c.figurines[0].deplacement} · PV ${c.figurines[0].vie}` })),
      it ? h('button', { class: 'small', title: 'Retirer', onclick: () => removeItem(it.uid) }, '✕') : null)));
  }
}
