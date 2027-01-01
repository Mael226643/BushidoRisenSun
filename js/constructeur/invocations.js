// Invocations : figurines de la bande cochées « invocation » (case sur la figurine, it.inv[i]) et
// cartes de référence d'invocation ; aucune détection automatique (choix de l'utilisateur : le joueur
// met ce qu'il veut dans les invocations). Hors du total de riz et de la limite de 15 ; leurs
// Enhancements / Equipment coûtent 0.
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// Figurines invoquées : { key: 'uid:i', it, c, f, i, taille, nom, label, summon: true }
function summonModels() {
  const out = [];
  for (const it of itemsOf('profil', 'invocation')) {
    const c = card(it.id);
    c.figurines.forEach((f, i) => {
      if (!it.slots || !it.slots[i] || !invSlot(it, i)) return;
      const custom = it.noms && String(it.noms[i] || '').trim();
      const nom = custom || (c.figurines.length > 1 ? f.nom : c.nom);
      out.push({ key: `${it.uid}:${i}`, it, c, f, i, taille: it.tailles[i] || f.tailles[0], nom, label: `${nom} (invocation)`, summon: true });
    });
  }
  return out;
}
// Figurines auxquelles on peut rattacher un Enhancement / Equipment : recrutées puis invoquées
const attachModels = () => [...chosenModels(), ...summonModels()];
const isSummonKey = key => !!key && summonModels().some(m => m.key === key);
// Case « invocation » d'une figurine de la bande
function setInvSlot(it, i, on) {
  it.inv = { ...(it.inv || {}), [i]: on };
  if (!on) delete it.inv[i];
  if (!Object.keys(it.inv).length) delete it.inv;
  changed();
}

// Export : figurines invoquées identiques (même carte, figurine, socle et nom) regroupées, max =
// leur nombre ; Enhancements / Equipment par exemplaire (equipements[n]) ; effets permanents du thème
function summonExport() {
  const equips = key => state.items.filter(it => ['amelioration', 'equipement'].includes(genreOf(it)) && it.cible === key)
    .map(it => card(it.id).nom);
  const groups = new Map();
  for (const m of summonModels()) {
    const k = [m.c.id, m.i, m.taille, m.nom].join('|');
    if (!groups.has(k)) groups.set(k, { m, keys: [] });
    groups.get(k).keys.push(m.key);
  }
  return [...groups.values()].map(({ m, keys }) => {
    const fx = themeEffectsFor(m);
    const traits = { ...(m.f.traits || {}), ...fx.traits };
    for (const [t, v] of Object.entries(fx.traits)) if (!v) delete traits[t];
    const eq = keys.map(equips);
    return { nom: m.nom, carte: m.c.nom, carteId: m.c.id, taille: m.taille, ...(m.f.gabarit ? { gabarit: m.f.gabarit } : {}),
      deplacement: fx.move ? (Number(m.f.deplacement) || 0) + fx.move : m.f.deplacement,
      vie: m.f.vie, ki: m.f.ki, traits, max: keys.length, stats: statsOf(m.f), kami: isKami(m.f),
      ...(eq.some(x => x.length) ? { equipements: eq } : {}), ...(fx.textes.length ? { effetsTheme: fx.textes } : {}) };
  });
}

// Bandes enregistrées avec l'ancienne section Invocations (10/12/2026) : invocation ajoutée à la main
// → carte avec toutes ses figurines cochées « invocation » ; invocation détectée → retirée
function migrateSummonItem(src) {
  if (!src.invoc) return src;
  if (src.auto) return null;
  const c = card(src.id);
  const { invoc, auto, nb, ...it } = src;
  if (c && isFigCard(c)) {
    it.slots = c.figurines.map(() => true);
    if (c.genre === 'profil') it.inv = Object.fromEntries(c.figurines.map((f, i) => [i, true]));
  }
  return it;
}
