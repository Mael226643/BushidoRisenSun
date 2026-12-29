// Avertissements de la bande (règles de base, non bloquants).
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// ---- Rappel des cartes communales (29/12/2026, demande de l'utilisateur) ------------------
// Carte communale de la faction absente de la bande alors qu'elle vise des figurines de la bande : le texte
// de la carte nomme leur type (« a Bakemono model », « Friendly Satsui models », « a Yuta model »…).
function missingCommunals() {
  const have = new Set(mainItems().map(it => it.id));
  const types = [...new Set(attachModels().flatMap(m => m.c.types || []))];
  const out = [];
  for (const id of faction().cartes) {
    const c = card(id);
    if (!c || c.genre !== 'communale' || have.has(id)) continue;
    const t = types.filter(x => new RegExp(`\\b${x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} (?:models?|would)\\b`).test(c.texte || ''));
    if (t.length) out.push(`Rappel : la carte communale ${c.nom} n'est pas dans la bande, alors qu'elle concerne vos figurines ${t.join(' / ')} (onglet Communales).`);
  }
  return out;
}
// Fenêtre avant l'export / l'envoi : avertissements listés (rappels des cartes communales en tête)
function confirmWarnings(question) {
  const w = warnings();
  return !w.length || confirm(`La bande a ${w.length} avertissement(s) :\n\n- ${w.slice(0, 8).join('\n- ')}${w.length > 8 ? '\n…' : ''}\n\n${question}`);
}

// ---- Avertissements (règles de base) -------------------------------------------------
function warnings() {
  const w = missingCommunals();
  const lim = Number(state.limite);
  const tot = totalCost();
  if (lim > 0 && tot > lim) w.push(`Total de riz ${tot} supérieur à la limite (${lim}).`);
  const models = chosenModels();
  if (models.length > MAX_MODELS) w.push(`${models.length} figurines : 15 au plus (les suivantes seront ignorées par l'application).`);
  if (!models.length) w.push('Aucune figurine dans la bande.');
  // Chaque carte une fois (profils) / Max (cartes spéciales)
  const counts = {};
  for (const it of mainItems()) if (genreOf(it) !== 'invocation' && !summonOnly(it)) counts[it.id] = (counts[it.id] || 0) + 1;
  for (const [id, n] of Object.entries(counts)) {
    const c = card(id);
    if (!c) continue;
    if (perModelMax(c)) {
      // Une par figurine de la carte ciblée : pas deux sur la même figurine, pas plus que de figurines
      const its = mainItems().filter(x => x.id === id && x.cible);
      const keys = its.map(x => x.cible);
      if (new Set(keys).size < keys.length) w.push(`${c.nom} : deux exemplaires sur la même figurine.`);
      const byCard = {};
      for (const x of its) { const u = x.cible.split(':')[0]; byCard[u] = (byCard[u] || 0) + 1; }
      for (const [u, k] of Object.entries(byCard)) {
        const t = state.items.find(x => String(x.uid) === u);
        const slots = t && t.slots ? t.slots.filter(Boolean).length : 0;
        if (k > slots) w.push(`${c.nom} : ${k} exemplaires pour ${slots} figurine(s) de ${t ? card(t.id).nom : '?'}.`);
      }
      continue;
    }
    const max = c.genre === 'profil' ? 1 : (c.max || 1);
    if (n > max) w.push(`${c.nom} : ${n} exemplaires (Max ${max}).`);
  }
  for (const it of mainItems()) {
    const c = card(it.id);
    if (!c) { w.push(`Carte inconnue (${it.id}) : données mises à jour ?`); continue; }
    if (genreOf(it) === 'invocation' || summonOnly(it)) continue; // figurines invoquées : pas recrutées
    if (!allowed(it.id)) w.push(`${c.nom} n'est pas recrutable par ${faction().nom}${outsider(c) && !isMulti(c) ? ' (Ronin non autorisé)' : ''}.`);
    if (c.genre === 'profil' && !it.slots.some(Boolean)) w.push(`${c.nom} : aucune figurine choisie.`);
    if (c.genre === 'profil') for (const pb of linkProblems(c)) w.push(`${c.nom} : ${pb}.`);
    if ((c.genre === 'amelioration' || c.genre === 'equipement')) {
      const target = attachModels().find(m => m.key === it.cible);
      if (!target) w.push(`${c.nom} : à rattacher à une figurine.`);
      else if (!target.summon) for (const pb of upgradeProblems(c, target)) w.push(`${c.nom} sur ${target.label} : ${pb}.`);
    } else if (c.genre !== 'profil') {
      for (const pb of cardProblems(c)) w.push(`${c.nom} : ${pb}.`);
    }
    if (c.coutX) {
      const x = itemX(it), lo = c.coutX.min || 0, hi = c.coutX.max;
      if (x < lo || (hi && x > hi)) w.push(`${c.nom} : X = ${x} hors limites (${lo} à ${hi || '…'}).`);
    }
    if (c.cout === null || c.cout === undefined) w.push(`${c.nom} : pas de coût en riz (Su / Sp), non recrutable directement.`);
  }
  // Un Equipment par figurine recrutée (invoquées : pas de contrôle)
  for (const m of chosenModels()) {
    const eq = mainItems().filter(it => genreOf(it) === 'equipement' && it.cible === m.key);
    if (eq.length > 1) w.push(`${m.label} : ${eq.length} Equipment (1 au plus).`);
  }
  if (state.theme && !allowed(state.theme)) w.push(`Le thème ${card(state.theme).nom} n'est pas disponible pour ${faction().nom}.`);
  const rules = themeRules();
  if (rules) {
    let hired = 0;
    for (const it of itemsOf('profil')) {
      const c = card(it.id);
      if (summonOnly(it) || cardPermitted(c) !== false) continue;
      // Hired Swords : un Ronin hors thème toléré
      if (state.hiredSwords && isRonin(c) && hired === 0) { hired++; continue; }
      w.push(`${c.nom} n'est pas permis par le thème ${rules.nom}${state.hiredSwords && isRonin(c) ? ' (Hired Swords : un seul Ronin hors thème)' : ''}.`);
    }
    for (const it of itemsOf('terrain')) if (cardPermitted(card(it.id)) === false) w.push(`${card(it.id).nom} : terrain exclu par le thème ${rules.nom}.`);
    for (const lim of themeCountLimits(rules)) {
      const n = models.filter(m => themeTerm(lim.term, m) === true).length;
      if (n > lim.max) w.push(`Thème ${rules.nom} : ${lim.txt} (${n} dans la bande).`);
    }
    for (const x of rules.must) {
      const ok = /curse card/i.test(x) ? itemsOf('autre').length > 0
        : models.some(m => termTrue(x, m) === true);
      if (!ok) w.push(`Thème ${rules.nom} : doit recruter ${x}.`);
    }
  }
  if (Number(state.reserveLimite) > 0) {
    const rt = reserveCost();
    if (rt > Number(state.reserveLimite)) w.push(`Réserve : ${rt} riz, supérieure à ${state.reserveLimite}.`);
  } else if (reserveItems().length) w.push('Des cartes sont en réserve alors qu\'aucune réserve n\'est choisie.');
  return [...new Set(w)];
}
const reserveCost = () => reserveItems().reduce((s, it) => s + itemCost(it), 0);
