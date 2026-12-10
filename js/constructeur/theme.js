// Thème : Permitted / Exclusion, réductions de coût, prix de groupe, recrutements obligatoires.
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// ---- Thème : Permitted / Exclusion, réductions de coût, recrutements obligatoires -----------
const themeCache = new Map();
function themeRules() {
  const th = state.theme && card(state.theme);
  if (!th) return null;
  if (themeCache.has(th.id)) return themeCache.get(th.id);
  const txt = String(th.texte || '');
  const list = kw => {
    const m = txt.match(new RegExp(`\\b${kw}\\b\\s*:?\\s*[\\[\\(]([^\\]\\)]*)[\\]\\)]`, 'i'));
    return m ? m[1].split(',').map(x => x.trim()).filter(Boolean) : null;
  };
  const reductions = [];
  for (const line of txt.split('\n')) {
    const m = line.match(/^\s*-?\s*(?:all\s+)?(.+?)\s+(?:recruited into (?:this|the) warband\s+)?cost\s*(?:-\s*1|1 fewer)\s*(?:rice|rc)\b/i);
    if (m && !/event/i.test(m[1])) reductions.push(m[1].replace(/\b(models?|recruited into (this|the) warband)\b/gi, '').trim());
  }
  const must = [...txt.matchAll(/must recruit (?:an? )?([^.\n]+)/gi)].map(m => m[1].replace(/\s+into the warband/i, '').trim());
  // « … and 28 Rice for both Haiatake Guard » : prix de la carte quand toutes ses figurines sont prises
  const groupes = [...txt.matchAll(/(\d+)\s*Rice for both\s+([^.\n]+)/gi)].map(m => ({ prix: Number(m[1]), term: m[2].trim() }));
  const rules = { nom: th.nom, ronin: isRonin(th), permitted: list('Permitted'), exclusion: list('Exclu(?:sion|ded)') || [], reductions, must, groupes };
  themeCache.set(th.id, rules);
  return rules;
}
// Terme de thème pour une figurine : « Ronin X » (Ronin seulement), « Jung models » (faction), pluriels
function themeTerm(term, m) {
  let t = norm(term).replace(/^any\s+/, '').replace(/^up to \d+\s+/, '');
  const ronin = /^ronin\b/.test(t);
  if (ronin) t = t.replace(/^ronin\s*/, '');
  if (ronin && !isRonin(m.c)) return false;
  const core = t.replace(/\b(models?|profiles?)\b/g, '').replace(/\s+/g, ' ').trim();
  if (!core) return ronin ? isRonin(m.c) : null;
  // Limite en nombre (« more than 1 Kurama model ») : contrôlée sur la bande dans warnings()
  if (/^more than \d+\b/.test(core)) return null;
  const fac = norm(faction().nom);
  const fcore = core.replace(/\bfaction\b/, '').trim(); // « Shiho Faction Models »
  if (fcore && (fac.includes(fcore) || fcore.split(' ').every(w => fac.includes(w)))) return !outsider(m.c);
  // « Other Kancho or Juhin than those listed » : noms listés en tête du thème (« Kancho: Jung Mari »)
  let o = core.match(/^other (.+?) than those listed$/);
  if (o) {
    const types = o[1].split(/\s+or\s+/).map(x => x.trim());
    if (!types.some(x => nameOrType(m, x))) return false;
    // tolérant aux fautes de frappe des données (« Fijiwaro » pour « Fujiwaro Ran »)
    const words = [m.c.nom, m.f.nom].flatMap(x => norm(x).split(/[ ,]+/));
    return !themeListed(types).some(n => nameOrType(m, n) || n.split(' ').every(p => words.some(w => p.length > 3 && editDist(p, w) <= 2)));
  }
  // « Juhin other than Tora »
  o = core.match(/^(.+?) other than (.+)$/);
  if (o) return nameOrType(m, o[1].trim()) && !nameOrType(m, norm(o[2]));
  // « Non-Unknown Samurai »
  o = core.match(/^non-(\S+) (.+)$/);
  if (o) { const r = themeTerm(o[2], m); return r === true ? !nameOrType(m, o[1]) : r; }
  // Taille de figurine : « Small Tengu »
  o = core.match(/^(tiny|small|medium|large|huge) (.+)$/);
  if (o && m.f.gabarit) return norm(m.f.gabarit) === o[1] && themeTerm(o[2], m) === true;
  // « Models with a Move Boost », « Tengu with Melee Pool 3+ », « Shatei without the Command Trait »
  o = core.match(/^(.*?)\s*\bwith(out)?\b(?: an?| the)?\s+(.+)$/);
  if (o) {
    const head = o[1].trim() ? themeTerm(o[1], m) : true;
    let cond = statCond(o[3], m);
    if (o[2] && cond !== null) cond = !cond;
    if (head === false || cond === false) return false;
    return head === true && cond === true ? true : null;
  }
  if (/\d\+|\bboost\b|\bwithout\b|\bother\b|\bthan\b/.test(core)) { // « Mother of the Pearl » n'est pas « other »
    const w = core.match(/^(.*?)\s+with(?:out)?\b/);
    return w ? (termTrue(w[1], m) === false ? false : null) : null;
  }
  for (const v of [core, core.replace(/men$/, 'man'), core.replace(/ies$/, 'y'), core.replace(/s$/, '')]) {
    const r = termTrue(v, m);
    if (r === true) return true;
  }
  return termTrue(core.replace(/s$/, ''), m);
}
// Condition après « with » : Ki Boost (« a Move Boost »), réserve de dés (« Melee Pool 3+ ») ou trait
function statCond(x, m) {
  const t = norm(x).replace(/\s+trait$/, '').trim();
  let o = t.match(/^(melee|ranged|move|ki) boost$/);
  if (o) return !!String((m.f.boosts || {})[{ melee: 'melee', ranged: 'tir', move: 'mv', ki: 'ki' }[o[1]]] || '').trim();
  o = t.match(/^(melee|ranged) pool (\d+)\+$/);
  if (o) {
    const v = parseInt(o[1] === 'melee' ? m.f.melee : m.f.tir, 10);
    return Number.isNaN(v) ? false : v >= Number(o[2]);
  }
  return traitHas(m, t);
}
// Noms listés en tête du texte du thème pour ces types (« Kancho: Jung Mari », « Juhin: Fijiwaro »)
function themeListed(types) {
  const th = state.theme && card(state.theme);
  const out = [];
  for (const line of String(th?.texte || '').split('\n')) {
    const o = line.match(/^\s*([A-Za-z]+)\s*:\s*(.+?)\s*$/);
    if (o && types.includes(norm(o[1]))) out.push(...o[2].split(/,|&|\band\b/).map(norm).filter(Boolean));
  }
  return out;
}
// Limites en nombre du thème : Exclusion [more than N X], Permitted [up to N X]
function themeCountLimits(rules) {
  const out = [];
  for (const t of rules.exclusion) { const o = norm(t).match(/^more than (\d+) (.+)$/); if (o) out.push({ max: Number(o[1]), term: o[2], txt: t }); }
  for (const t of rules.permitted || []) { const o = norm(t).match(/^up to (\d+) (.+)$/); if (o) out.push({ max: Number(o[1]), term: o[2], txt: t }); }
  return out;
}
// Figurine m permise par le thème ? true / false / null (non interprétable : pas d'avertissement)
function themePermits(m) {
  const rules = themeRules();
  if (!rules) return true;
  for (const t of rules.exclusion) if (themeTerm(t, m) === true) return false;
  if (!rules.permitted) return outsider(m.c) ? rules.ronin : true;
  let unknown = false;
  for (const t of rules.permitted) {
    const r = themeTerm(t, m);
    // Thème de faction : un Ronin n'est permis que par un terme « Ronin … »
    if (r === true && outsider(m.c) && !rules.ronin && !/\bronin\b/i.test(t)) continue;
    if (r === true) return true;
    if (r === null) unknown = true;
  }
  return unknown ? null : false;
}
// Carte de profil permise (au moins une figurine) ?
function cardPermitted(c) {
  const rules = themeRules();
  if (rules && c.genre === 'terrain' && rules.exclusion.some(t => /^terrains?$/i.test(t.trim()))) return false; // Exclusion [Terrain]
  if (!rules || c.genre !== 'profil') return true;
  const clause = profileThemeClause(c);
  if (clause === true) return true;
  if (clause === 'faction') {
    const fake = { ...c, faction: faction().nom }; // traité comme un modèle de la faction
    const vals = c.figurines.map(f => themePermits({ c: fake, f, nom: c.nom }));
    return vals.includes(true) ? true : vals.includes(null) ? null : false;
  }
  const vals = c.figurines.map(f => themePermits({ c, f, nom: c.figurines.length > 1 ? f.nom : c.nom }));
  return vals.includes(true) ? true : vals.includes(null) ? null : false;
}

// ---- Effets permanents du thème sur les figurines ---------------------------------------
// Lignes « <cible> gain(s) / lose(s) <effet> » sans condition de moment (phase, tour, « once per
// game », « while », « until »…) : ce sont des effets qui durent toute la partie. Les autres
// (ponctuels ou conditionnels) restent seulement dans le texte du thème.
// Résultat : [{ ligne, cible, verbe, effet, move (bonus de Move), traits ({ flank: true }…), armes }]
const THEME_TEMPORAL = /\b(once per game|phases?|turns?|until|when|whenever|while|if|after|before|generation|activations?|choose|chosen|nominate|may|declare|declaring|every time|deployment|tokens?|markers?|counters?|for each|this card)\b/i;
const THEME_TRAITS = { cloudwalk: 'cloudwalk', intangible: 'intangible', evasive: 'evasive', agile: 'agile',
  'split attack': 'splitAttack', aware: 'aware', flank: 'flank' };
const themeEffectCache = new Map();
function themeEffects() {
  const th = state.theme && card(state.theme);
  if (!th) return [];
  if (themeEffectCache.has(th.id)) return themeEffectCache.get(th.id);
  const out = [];
  for (const raw of String(th.texte || '').split('\n')) {
    if (/^\s+-/.test(raw)) continue; // sous-liste d'une ligne conditionnelle (« gains the following benefits: »)
    let line = raw.replace(/^\s*-\s*/, '').trim();
    // « During Deployment X gain +1 Move for the rest of the game » : effet durable malgré « Deployment »
    if (/for the rest of the game\.?$/i.test(line)) line = line.replace(/^during deployment,?\s*/i, '').replace(/\s*for the rest of the game(\.?)$/i, '$1');
    if (!line || THEME_TEMPORAL.test(line)) continue;
    const o = line.match(/^(.+?)\s+(gains?|loses?)\s+(.+?)\.?$/i);
    if (!o) continue;
    const cible = o[1].trim(), verbe = /^lose/i.test(o[2]) ? 'lose' : 'gain';
    if (/^(enemy|opponent|opposing|this|one|two|three|a|an|\d+)\b/i.test(cible)) continue;
    let effet = o[3].replace(/^the\s+/i, '').trim();
    if (!/,|\band\b/i.test(effet)) effet = effet.replace(/\s+trait$/i, ''); // « the Impetuous (0) trait »
    const e = { ligne: line, cible, verbe, effet, move: 0, traits: {}, armes: null };
    // Armes : « Shortbow Ranged Weapons », « Shortbow and Call Lightning Ranged Weapons on Tengu profiles »,
    // « Ranged Weapons in this Warband that have Strength Sp », « Melee Weapons »
    const w = cible.match(/^(.*?)\s*\b(ranged|melee)\s+weapons?\b(.*)$/i);
    if (w) {
      e.armes = { noms: w[1].trim() ? w[1].split(/\s+and\s+|,\s*/).map(norm).filter(Boolean) : [], type: norm(w[2]) === 'melee' ? 'melee' : 'tir',
        force: (w[3].match(/strength\s+(\S+)/i) || [])[1] || '' };
      e.cible = (w[3].match(/\bon\s+(.+?)\s+profiles?$/i) || [])[1] || '';
    } else {
      const mv = effet.match(/^\+\s*(\d+)\s+move(?:\s+statistic)?$/i);
      if (mv && verbe === 'gain') e.move = Number(mv[1]);
      for (const part of effet.split(/,\s*(?:and\s+)?|\s+and\s+/)) {
        const k = THEME_TRAITS[norm(part).replace(/\s+trait$/, '').replace(/\s*\(.*\)$/, '')];
        if (k) e.traits[k] = verbe === 'gain';
      }
    }
    out.push(e);
  }
  themeEffectCache.set(th.id, out);
  return out;
}
// La figurine m est-elle visée par la cible d'un effet du thème ?
function themeEffectTarget(cible, m) {
  let t = norm(cible).replace(/^all\s+/, '').replace(/^friendly,?\s+/, '')
    .replace(/\s+(in|of) (this|the) warband$/, '').replace(/\s+recruited into (this|the) warband$/, '');
  if (/\bfaction\b/.test(t)) { // « Friendly Faction Samurai » : pas les Ronin (sauf bande Ronin)
    if (outsider(m.c)) return false;
    t = t.replace(/\bfaction\b/, '').trim();
  }
  // « Minimoto Ashigaru » : nom de la faction (pas les Ronin) + type
  const facWords = norm(faction().nom).split(' ').filter(w => w.length > 3 && w !== 'clan' && w !== 'the');
  const w0 = t.split(' ')[0];
  if (facWords.includes(w0) && !nameOrType(m, w0)) {
    if (outsider(m.c)) return false;
    t = t.slice(w0.length).replace(/^\s*clan\b/, '');
  }
  t = t.replace(/\b(models?|profiles?)\b/g, '').replace(/\s+/g, ' ').trim();
  if (!t) return true;
  // « Tengu with both Cloudwalk and Move 5 », « with Leadership »
  const w = t.match(/^(.*?)\s*\bwith\s+(?:both\s+)?(.+)$/);
  let head = t;
  if (w) {
    head = w[1].trim();
    for (const c of w[2].split(/\s+and\s+/)) {
      const mv = c.match(/^move (\d+)$/);
      if (mv ? Number(m.f.deplacement) !== Number(mv[1]) : statCond(c, m) !== true) return false;
    }
    if (!head) return true;
  }
  return head.split(/\s*&\s*/).every(p => themeTerm(p, m) === true);
}
// Effets du thème qui s'appliquent à la figurine m : { textes: [...], move, traits }
function themeEffectsFor(m) {
  const res = { textes: [], move: 0, traits: {} };
  for (const e of themeEffects()) {
    if (e.cible && !themeEffectTarget(e.cible, m)) continue;
    if (e.armes) {
      const armes = (m.c.armes || []).filter(a => a.type === e.armes.type
        && (!e.armes.noms.length || e.armes.noms.some(n => norm(a.nom).includes(n)))
        && (!e.armes.force || norm(a.force) === norm(e.armes.force)));
      if (!armes.length) continue;
      res.textes.push(`${[...new Set(armes.map(a => a.nom))].join(', ')} : ${e.verbe === 'lose' ? 'lose ' : ''}${e.effet}`);
      continue;
    }
    res.textes.push((e.verbe === 'lose' ? 'lose ' : '') + e.effet);
    res.move += e.move;
    Object.assign(res.traits, e.traits);
  }
  return res;
}
