// Liste lisible de la bande (copier, imprimer).
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// ---- Liste lisible ------------------------------------------------------------------------------
function listText() {
  const d = exportData();
  const L = [];
  const lim = Number(state.limite);
  L.push(`${d.nom} — ${d.faction}${d.theme ? ` — thème ${d.theme}` : ''}`);
  L.push(`${totalCost()}${lim ? ' / ' + lim : ''} riz · ${chosenModels().length} figurine(s)`);
  L.push('');
  L.push('PROFILS');
  for (const it of itemsOf('profil')) {
    const c = card(it.id);
    const ms = chosenModels().filter(m => m.it === it);
    const simple = ms.length === 1 && c.figurines.length === 1 && ms[0].nom === c.nom;
    L.push(simple ? `- ${c.nom} — ${itemCost(it)} riz (${ms[0].taille} mm)`
      : `- ${c.nom} — ${itemCost(it)} riz : ${ms.map(m => `${m.nom} (${m.taille} mm)`).join(', ') || 'aucune figurine'}`);
    for (const m of ms) {
      for (const u of itemsOf('amelioration', 'equipement').filter(u => u.cible === m.key)) {
        L.push(`    + ${card(u.id).nom}${card(u.id).coutX ? ` (X = ${itemX(u)})` : ''} (${GENRE_LABEL[card(u.id).genre]}, ${itemCost(u)} riz)${ms.length > 1 ? ' sur ' + m.nom : ''}`);
      }
    }
  }
  const loose = itemsOf('amelioration', 'equipement').filter(u => !attachModels().some(m => m.key === u.cible));
  for (const u of loose) L.push(`    + ${card(u.id).nom} (non rattaché, ${itemCost(u)} riz)`);
  const section = (title, items) => {
    if (!items.length) return;
    L.push('', title);
    for (const it of items) L.push(`- ${card(it.id).nom}${card(it.id).coutX ? ` (X = ${itemX(it)})` : ''} — ${itemCost(it)} riz${it.auDeploiement === false ? ' (posé en partie)' : ''}`);
  };
  section('EVENTS', itemsOf('evenement', 'autre'));
  section('TERRAINS DE BANDE', itemsOf('terrain'));
  section('CARTES COMMUNALES', itemsOf('communale'));
  // Invocations : nombre de figurines par invocation, rattachements (0 riz)
  const sm = summonModels();
  if (sm.length) {
    L.push('', 'INVOCATIONS (hors du total)');
    for (const entry of summonables()) {
      const parts = summonGroups(entry.c).map((g, gi) => `${g.nom} ×${summonCount(entry, gi)}`);
      L.push(`- ${entry.c.nom} : ${parts.join(', ')}`);
      for (const m of sm.filter(x => x.c === entry.c)) {
        for (const u of itemsOf('amelioration', 'equipement').filter(u => u.cible === m.key)) {
          L.push(`    + ${card(u.id).nom} (${GENRE_LABEL[card(u.id).genre]}, 0 riz) sur ${m.nom}`);
        }
      }
    }
  }
  if (reserveItems().length) {
    L.push('', `RÉSERVE (${reserveCost()} / ${state.reserveLimite || '—'} riz)`);
    for (const it of reserveItems()) L.push(`- ${card(it.id).nom} — ${itemCost(it)} riz`);
  }
  const w = warnings();
  if (w.length) { L.push('', 'AVERTISSEMENTS'); for (const x of w) L.push(`! ${x}`); }
  return L.join('\n');
}
function openList() {
  $('listText').textContent = listText();
  $('listModal').hidden = false;
}
