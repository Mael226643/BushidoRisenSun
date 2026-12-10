// Conditions de pose écrites sur les cartes de terrain de bande (Ticket 9) : lecture du texte anglais
// des cartes, libellés français. Partagé par l'application et le constructeur :
// window.TerrainRegles = { regles(texte) → [{ type, n? }], libelle(regle) → texte }.
// Types : centre (à n" au plus de la ligne centrale), bord (pas à moins de n" d'un bord), moitie (dans
// sa moitié de table), deploiement (entièrement à n" au plus de sa zone de déploiement), zoneNon /
// zonePasEntier / zoneSeul (zones de scénario), pasImpassable, ecart (aucun décor à moins de n"),
// max (n au plus en jeu). Seules les conditions écrites sur les cartes : les règles générales des
// décors ne s'appliquent pas aux terrains de bande (choix de l'utilisateur, 10/12/2026).
'use strict';

window.TerrainRegles = (() => {
  const NOMBRES = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
  const num = s => NOMBRES[String(s).toLowerCase()] || Number(s);
  const cache = new Map();
  function regles(texte) {
    const t = String(texte || '').replace(/\s+/g, ' ');
    if (cache.has(t)) return cache.get(t);
    const out = [];
    let m;
    if ((m = t.match(/within (\d+)" of the cent(?:re|er) ?line/i))) out.push({ type: 'centre', n: num(m[1]) });
    if ((m = t.match(/not (?:be )?(?:deployed |placed )?within (\d+)" of (?:a|an|the|any) (?:(?:table|board|battlefield) )?edge/i))) out.push({ type: 'bord', n: num(m[1]) });
    if (/(?:on|within|in) your (?:own )?half of the (?:table|battlefield|board)/i.test(t)) out.push({ type: 'moitie' });
    if ((m = t.match(/completely within (\d+)" of your deployment (?:zone|area)/i))) out.push({ type: 'deploiement', n: num(m[1]) });
    if (/(?:not (?:be )?(?:deployed )?|\bor )completely within a scenario zone/i.test(t)) out.push({ type: 'zonePasEntier' });
    else if (/not in a scenario zone/i.test(t)) out.push({ type: 'zoneNon' });
    if (/only in a scenario zone/i.test(t)) out.push({ type: 'zoneSeul' });
    if (/never overlap impassable/i.test(t)) out.push({ type: 'pasImpassable' });
    if ((m = t.match(/no terrain may be (?:deployed|placed) within (\d+)" of this terrain/i))) out.push({ type: 'ecart', n: num(m[1]) });
    if ((m = t.match(/(?:\bmax(?:imum)?(?: of)?|can be only) (\d+|one|two|three|four|five|six)\b[^.]*?\bin play/i))) out.push({ type: 'max', n: num(m[1]) });
    cache.set(t, out);
    return out;
  }
  function libelle(r) {
    switch (r.type) {
      case 'centre': return `à ${r.n}" au plus de la ligne centrale`;
      case 'bord': return `pas à moins de ${r.n}" d'un bord de table`;
      case 'moitie': return 'dans sa moitié de table';
      case 'deploiement': return `entièrement à ${r.n}" au plus de sa zone de déploiement`;
      case 'zoneNon': return 'pas dans une zone de scénario';
      case 'zonePasEntier': return 'pas entièrement dans une zone de scénario';
      case 'zoneSeul': return 'seulement dans une zone de scénario';
      case 'pasImpassable': return 'ne chevauche aucun décor Impassable';
      case 'ecart': return `aucun décor à moins de ${r.n}"`;
      case 'max': return `${r.n} au plus en jeu`;
      default: return r.type;
    }
  }
  return { regles, libelle };
})();
