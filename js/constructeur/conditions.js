// Requirement / Exclusion lus dans le texte des cartes ; règles de rattachement des Enhancements.
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// ---- Requirement / Exclusion (lus dans le texte des cartes) ------------------------------
// « Requirement [A, B & C] » : A ou (B et C). Termes reconnus : thème (« … Theme »), trait
// (« model with the X trait », « with X »), élément (« Element[Void] », « Void Element »), type ou
// nom de figurine. Une condition non interprétable (« Warband without any Kami »…) n'est pas
// contrôlée (résultat null). Résultat d'un terme : true / false / null (inconnu).
const ELEMENTS = ['Earth', 'Water', 'Fire', 'Metal', 'Air', 'Wind', 'Void'];
// (accents retirés : « Sōhei » = « Sohei »)
const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim();
const condCache = new Map();
function conditionsOf(c) {
  if (condCache.has(c.id)) return condCache.get(c.id);
  const out = { requis: [], exclus: [] };
  const rx = /\b(Requirement|Required|Requires|Restriction|Restricted|Exclusion|Excluded)\b\s*:?\s*[\[\(\|]([^\]\)\}\n]*)[\]\)\}]?/gi;
  for (const m of String(c.texte || '').matchAll(rx)) {
    if (/warband/i.test(m[2]) && !/highest rice cost/i.test(m[2])) continue; // condition sur la bande entière : non contrôlée
    const kind = /^excl/i.test(m[1]) ? 'exclus' : 'requis';
    const alts = m[2].split(/,|\bor\b/i).map(a => a.split('&').map(x => x.trim()).filter(Boolean)).filter(a => a.length);
    if (alts.length) out[kind].push(alts);
  }
  condCache.set(c.id, out);
  return out;
}
const themeName = () => (state.theme && card(state.theme) ? norm(card(state.theme).nom) : '');
const stripTheme = t => norm(t).replace(/\btheme( card)?\b/g, '').replace(/^the /, '').replace(/[^a-z0-9!' ]/g, '').trim();
function themeMatches(term) {
  const want = stripTheme(term), have = stripTheme(themeName());
  return !!have && (have.includes(want) || want.includes(have));
}
// Un terme est-il vrai pour la figurine m (null = non interprétable) ?
function termTrue(term, m) {
  const t = norm(term);
  if (/\btheme\b/.test(t)) {
    const theme = themeMatches(t.replace(/^.*?\bin\b\s*/, ''));
    // « Kabuki model in Path of a Thousand Names Theme » : type + thème
    const before = t.match(/^(.*?)\bmodels?\b.*\bin\b/);
    if (before && m) return theme && termTrue(before[1], m) !== false;
    return theme;
  }
  if (/warband|highest|lowest|recruited/.test(t)) return t.includes('highest rice cost') && m ? highestCost(m) : null;
  if (!m) return null;
  // Élément
  const el = ELEMENTS.find(e => new RegExp(`element\\s*[:\\[]?\\s*${e.toLowerCase()}|${e.toLowerCase()}\\s+element`).test(t));
  if (el) return (m.c.elements || []).some(x => norm(x) === norm(el) || (el === 'Air' && norm(x) === 'wind') || (el === 'Wind' && norm(x) === 'air'));
  // « Samurai with the Armour trait », « model with Peacock's Pride », « Tengu with Cloudwalk »
  const w = t.match(/^(.*?)\s*\bwith(?: the)?\s+(.+?)(?:\s+trait)?$/);
  if (w) {
    const head = w[1].replace(/\b(a|any|models?)\b/g, '').trim();
    const traitOk = traitHas(m, w[2]);
    return head ? traitOk && termTrue(head, m) !== false : traitOk;
  }
  // « Ronin Falconer », « Horde Bakemono », « Kurama Tengu » : tous les mots doivent correspondre
  const clean = t.replace(/\bmodels?\b/g, '').trim();
  if (!clean) return null;
  if (nameOrType(m, clean)) return true;
  const words = clean.split(' ').filter(x => x.length > 2 && x !== 'the');
  if (words.length > 1 && words.every(x => x === 'ronin' ? isRonin(m.c) : nameOrType(m, x))) return true;
  return false;
}
function nameOrType(m, t) {
  const names = [m.c.nom, m.f.nom, m.nom].map(norm);
  if ((m.c.types || []).some(x => norm(x) === t)) return true;
  if (names.some(n => n === t || n.split(/[ ,]+/).includes(t) || (t.length > 4 && n.includes(t)))) return true;
  // Faute de frappe dans les données officielles (« Requirement [Taka Toshifluki] » pour Taka
  // Toshiyuki) : nom complet à 2 lettres près, seulement pour les noms assez longs
  if (t.length >= 10 && names.some(n => Math.abs(n.length - t.length) <= 2 && editDist(n, t) <= 2)) return true;
  if (t === 'unique') return !!m.c.unique;
  return traitHas(m, t) && /^(insignificant|cavalry|construct|kami|swarm|soulless|flank|cloudwalk)$/.test(t);
}
const traitHas = (m, t) => new RegExp(`(^|[ ,(])${norm(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(norm(m.f.traitsTexte));
function highestCost(m) {
  const cost = x => (Number(x.c.cout) || 0) + (Number(x.f.cout) || 0);
  return chosenModels().every(o => o.c === m.c || cost(o) < cost(m));
}
// Évalue une liste d'alternatives : true / false / null
function altsTrue(alts, m) {
  let unknown = false;
  for (const alt of alts) {
    const vals = alt.map(t => termTrue(t, m));
    if (vals.every(v => v === true)) return true;
    if (!vals.includes(false)) unknown = true;
  }
  return unknown ? null : false;
}
const PROTECTED_TYPES = ['Animal', 'Construct', 'Kami', 'Swarm'];
// Problèmes d'un Enhancement / Equipment c rattaché à la figurine m (liste vide = valide)
function upgradeProblems(c, m) {
  const out = [];
  const cond = conditionsOf(c);
  if (/\bInsignificant\b/.test(m.f.traitsTexte || '')) out.push('figurine Insignificant (aucun Enhancement)');
  const prot = PROTECTED_TYPES.filter(t => (m.c.types || []).includes(t) || new RegExp(`\\b${t}\\b`).test(m.f.traitsTexte || ''));
  if (prot.length) {
    const named = cond.requis.some(alts => altsTrue(alts, m) === true) || [m.c.nom, ...(m.c.types || [])].some(x => x && !PROTECTED_TYPES.includes(x) && norm(c.texte).includes(norm(x)));
    if (!named) out.push(`figurine ${prot.join('/')} : seulement un Enhancement qui la nomme`);
  }
  if (isRonin(m.c) && !isRonin(c)) out.push('figurine Ronin : seulement des Enhancements Multi-factions');
  for (const alts of cond.requis) if (altsTrue(alts, m) === false) out.push(`Requirement [${alts.map(a => a.join(' & ')).join(', ')}]`);
  for (const alts of cond.exclus) if (altsTrue(alts, m) === true) out.push(`Exclusion [${alts.map(a => a.join(' & ')).join(', ')}]`);
  if (c.reserveA && !c.reserveA.includes(m.c.nom)) out.push(`réservé à ${c.reserveA.join(', ')}`);
  return out;
}
// Requirement d'une carte non rattachée (Event, terrain…) : satisfait par le thème ou une figurine
function cardProblems(c) {
  const out = [];
  const models = chosenModels();
  for (const alts of conditionsOf(c).requis) {
    const ok = models.length ? models.map(m => altsTrue(alts, m)) : [altsTrue(alts, null)];
    if (!ok.includes(true) && !ok.includes(null)) out.push(`Requirement [${alts.map(a => a.join(' & ')).join(', ')}]`);
  }
  for (const alts of conditionsOf(c).exclus) {
    if (alts.some(a => a.length === 1 && /theme/i.test(a[0]) && themeMatches(a[0]))) out.push(`Exclusion [${alts.map(a => a.join(' & ')).join(', ')}]`);
  }
  return out;
}
