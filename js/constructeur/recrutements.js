// Recrutements liés écrits sur les profils (Hatred, « may only be recruited… », cartes débloquées).
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// ---- Recrutements liés (texte des profils) -----------------------------------------------
// Texte d'un profil : traits + Unique Effects (carte et figurines), découpé en phrases
const textCache = new Map();
function sentences(c) {
  if (textCache.has(c.id)) return textCache.get(c.id);
  const parts = [...(c.effets || []).map(e => e.texte), ...(c.figurines || []).flatMap(f => [f.traitsTexte || '', ...(f.effets || []).map(e => e.texte)])];
  const out = parts.join('\n').replace(/[   ]/g, ' ').split(/(?<=[.!])\s+|\n/)
    .map(x => x.replace(/[ \t]+/g, ' ').trim()).filter(Boolean);
  textCache.set(c.id, out);
  return out;
}
const modelOf = c => ({ c, f: c.figurines[0], nom: c.nom });
// Une figurine de la bande (hors carte c) satisfait-elle le terme ?
function editDist(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  }
  return d[a.length][b.length];
}
// Noms approchés tolérés (coquilles des données, ex. « Shenziqi » / « Shenzhiqi »)
const bandHas = (term, except) => chosenModels().some(m => m.c !== except
  && (termTrue(term, m) === true || (norm(term).length > 5 && editDist(norm(term), norm(m.c.nom)) <= 2)));
// Alternatives « A or B », « A, B and C » (toutes requises si « all »)
const splitNames = t => t.replace(/[\[\]]/g, '').split(/\s*,\s*|\s+or\s+|\s+and\s+/i).map(x => x.replace(/^(and|or)\s+/i, '').replace(/^(a|an|the)\s+/i, '').trim()).filter(Boolean);
// Cartes de la bande qui débloquent c (« may be recruited into any Warband that has recruited X »,
// « you may also recruit Ronin X models » écrit sur une autre carte)
function unlockedBy(c) {
  if (!c || c.genre !== 'profil') return [];
  const out = [];
  for (const sen of sentences(c)) {
    const m = sen.match(/may be recruited into any warband that (?:has recruited|includes|contains) (?:an? )?([^.]+)/i);
    if (m && bandHas(m[1].replace(/\s+model$/i, ''), c)) out.push(m[1]);
  }
  for (const it of itemsOf('profil')) {
    const o = card(it.id);
    if (o === c) continue;
    for (const sen of sentences(o)) {
      const m = sen.match(/you may also recruit (?:ronin )?(.+?)(?:\s+models?)?\.?$/i);
      if (m && termTrue(m[1], modelOf(c)) === true) out.push(o.nom);
    }
  }
  return out;
}
// Autorisation de thème écrite sur le profil : true (permis), 'faction' (traité comme faction), null
function profileThemeClause(c) {
  for (const sen of sentences(c)) {
    if (/as if it were a faction model/i.test(sen)) return 'faction';
    if (/may be recruited into any .*theme that does not (?:specifically )?restrict it/i.test(sen)) return 'faction';
    const m = sen.match(/may be recruited into (?:the )?(?:following faction themes )?\(?(.+?)\)?\s*themes?\b/i);
    if (m && !/warband/i.test(m[1]) && splitNames(m[1]).some(t => themeMatches(t))) return true;
  }
  return null;
}
// Problèmes de recrutement liés à la carte de profil c dans la bande
function linkProblems(c) {
  const out = [];
  for (const sen of sentences(c)) {
    // Hatred [X, Y] (dans les traits)
    const hm = sen.match(/Hatred \[([^\]]+)\]/);
    if (hm) {
      const foes = chosenModels().filter(m => m.c !== c && hm[1].split(',').some(t => termTrue(t.trim(), m) === true));
      if (foes.length) out.push(`Hatred [${hm[1]}] : ${[...new Set(foes.map(m => m.c.nom))].join(', ')} dans la bande`);
    }
    // « may only be recruited into … »
    const om = sen.match(/(?:may|can) only be recruited (?:into|by) (?:any |a |the )?(?:warbands? )?(?:that )?(?:has |have )?(recruited|recruiting|using|containing|that includes|includes|contains|that contains)?\s*(?:all three [^:]*:\s*)?(?:an? |the )?(.+?)\.?$/i);
    if (om && !/^\s*$/.test(om[2])) {
      const what = om[2];
      if (/\btheme/i.test(what) || /\bthemes?\b/i.test(sen)) {
        const names = splitNames(what.replace(/\bthemes?\b/gi, ''));
        const label = what.replace(/^.*?\b(?:recruiting|using|recruited|has recruited)\s+(?:the\s+)?/i, '').replace(/\s*themes?(\s+card)?\s*$/i, '');
        if (!names.some(t => themeMatches(t))) out.push(`recrutable seulement avec le thème ${label}`);
      } else {
        const all = /all three|all of/i.test(sen);
        const names = splitNames(what.replace(/\bmodel\b/gi, '').replace(/\[([^\]]+)\]/, '$1'));
        const ok = all ? names.every(t => bandHas(t, c)) : names.some(t => bandHas(t.replace(/ & /g, ' '), c) || (t.includes('&') && chosenModels().some(m => m.c !== c && t.split('&').every(x => termTrue(x.trim(), m) === true))));
        if (!ok) out.push(`recrutable seulement avec ${what}`);
      }
    }
    // « cannot be recruited into the same Warband as A or B »
    const cm = sen.match(/cannot be recruited into the same warband as (.+?)\.?$/i);
    if (cm) {
      const names = splitNames(cm[1]);
      const foes = chosenModels().filter(m => m.c !== c && names.some(t => norm(m.c.nom) === norm(t)));
      if (foes.length) out.push(`ne peut pas être recruté avec ${foes.map(m => m.c.nom).join(', ')}`);
    }
    // « A and B are considered the same model when creating a Warband »
    if (/considered the same model when creating a warband/i.test(sen)) {
      const head = norm(sen.split(/\s+(?:are|is)\s+considered/i)[0]);
      const first = norm(c.nom).split(/[ ,&]+/)[0];
      const twins = itemsOf('profil').map(it => card(it.id)).filter(o => o !== c && (head.includes(norm(o.nom)) || norm(o.nom).split(/[ ,&]+/)[0] === first));
      if (twins.length) out.push(`même modèle que ${twins.map(o => o.nom).join(', ')} (une seule carte)`);
    }
  }
  return [...new Set(out)];
}
