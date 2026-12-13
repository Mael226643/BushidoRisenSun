// Historique des lancers de dés (bouton « 📜 Historique ») : jets simples, de tactique, de dégâts et dés de mêlée,
// relances comprises, les plus récents en haut ; « Effacer » vide la liste.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// histo = { gen, liste } : liste des HISTO_MAX derniers lancers, du plus ancien au plus récent.
// Entrée : { id (unique : poste + compteur), t (date, ms), tour (null hors partie), relance (nombre de
// dés relancés, 0 = lancer), k: 'jet' | 'melee' | 'tact' | 'deg' } ;
//  - jet   : by ('j1' | 'j2'), d: [{ v, r? (relancé), p? (Preordain) }] (dés triés) ;
//  - melee : c: { j1: { fig (nom ou ''), att: [dés], def: [dés], attSpe, defSpe, bonus: { att, def }, kata }, j2: … },
//    actif ('' : pas de résultat ; entrées d'avant la v39) ; mise à jour si un bonus change (histoMeleeMaj) ;
//  - tact  : c: { j1: { d: [dés], bonus }, j2: … }, win: 'j1' | 'j2' | 'egalite' ; une seule entrée par
//    jet de tactique (id tiré de son numéro, le même sur les deux postes), mise à jour (histoTact) ;
//  - deg   : by, sl, mod, d: [{ v, r?, p?, g? (gardé) }] ; une seule entrée par jet aussi (histoDeg).
// En ligne : chaque poste ajoute ses propres lancers et ceux qu'il reçoit (message « jet », état complet
// du joueur qui a la main : fusion par id) ; gen = nombre d'effacements : un gen plus grand reçu
// remplace la liste (« Effacer », Nouvelle partie). Enregistré dans la sauvegarde (v34).
const HISTO_MAX = 100;
let histo = { gen: 0, liste: [] };
let histoN = 0; // compteur des lancers de ce poste (id)
const histoModal = document.getElementById('histoModal');

const histoTour = () => (phase === 'jeu' && scen ? scen.tour : null);
const histoDie = d => ({ v: Math.max(1, Math.min(6, Math.round(Number(d && d.v)) || 1)),
  ...(d && (d.r || d.rerolled) ? { r: true } : {}), ...(d && (d.p || d.pre) ? { p: true } : {}) });
const histoDice = l => (Array.isArray(l) ? l : []).slice(0, 40).map(histoDie);

function normalizeHistoEntry(e) {
  if (!e || typeof e !== 'object' || typeof e.id !== 'string' || !['jet', 'melee', 'tact', 'deg'].includes(e.k)) return null;
  const base = { id: e.id.slice(0, 40), t: Number(e.t) || 0, tour: Number.isFinite(Number(e.tour)) && e.tour !== null ? Number(e.tour) : null,
    relance: Math.max(0, Math.round(Number(e.relance)) || 0), k: e.k };
  if (e.k === 'jet') return { ...base, by: e.by === 'j2' ? 'j2' : 'j1', d: histoDice(e.d) };
  if (e.k === 'deg') {
    const int = (v, min, max) => Math.max(min, Math.min(max, Math.round(Number(v)) || 0));
    return { ...base, by: e.by === 'j2' ? 'j2' : 'j1', sl: int(e.sl, 0, 10), mod: int(e.mod, -99, 99),
      d: (Array.isArray(e.d) ? e.d : []).slice(0, 40).map(d => ({ ...histoDie(d), ...(d && d.g ? { g: true } : {}) })) };
  }
  if (e.k === 'tact') {
    const ts = s => ({ d: histoDice(s && s.d), bonus: Math.max(-99, Math.min(99, Math.round(Number(s && s.bonus)) || 0)) });
    return { ...base, c: { j1: ts(e.c && e.c.j1), j2: ts(e.c && e.c.j2) }, win: ['j1', 'j2'].includes(e.win) ? e.win : 'egalite' };
  }
  const side = s => ({ fig: String((s && s.fig) || '').slice(0, 60), att: histoDice(s && s.att), def: histoDice(s && s.def),
    attSpe: String((s && s.attSpe) || '').slice(0, 60), defSpe: String((s && s.defSpe) || '').slice(0, 60),
    bonus: normalizeBonus(s && s.bonus), kata: !!(s && s.kata) });
  return { ...base, c: { j1: side(e.c && e.c.j1), j2: side(e.c && e.c.j2) }, actif: normalizeActif(e.actif) };
}
function normalizeHisto(h) {
  const liste = (h && Array.isArray(h.liste) ? h.liste : []).map(normalizeHistoEntry).filter(Boolean);
  return { gen: Math.max(0, Math.round(Number(h && h.gen)) || 0), liste: liste.slice(-HISTO_MAX) };
}

// Ajout d'une entrée (de ce poste ou reçue) : sans doublon, triée par date, limitée
function histoPut(e) {
  if (!e || histo.liste.some(x => x.id === e.id)) return;
  histo.liste.push(e);
  histo.liste.sort((a, b) => a.t - b.t); // tri stable : ordre d'arrivée à date égale
  if (histo.liste.length > HISTO_MAX) histo.liste.splice(0, histo.liste.length - HISTO_MAX);
  if (!histoModal.hidden) renderHisto();
}
function histoNew(fields) {
  let id;
  do id = `${net.active && net.seat ? net.seat : 'l'}-${Date.now().toString(36)}-${++histoN}`;
  while (histo.liste.some(x => x.id === id)); // partie rechargée : compteur repris de zéro
  const e = normalizeHistoEntry({ id, t: Date.now(), tour: histoTour(), ...fields }); // même forme qu'au chargement
  histoPut(e);
  return e;
}
// Jet de dés simple (jetChanged) : lancer ou relance de n dés
const histoJet = (j, relance) => histoNew({ k: 'jet', by: j.by, relance, d: histoDice(j.res) });
// Dés de mêlée (rollDice / rerollSelected) : les deux joueurs, figurines de la mêlée en cours
function histoMelee(relance) {
  const side = k => {
    const b = melee ? figOf(melee[k].fig) : null;
    return { fig: b ? (b.name || BASE_SIZES[b.sizeMm]) : '', att: histoDice(dice[k].res.att), def: histoDice(dice[k].res.def),
      attSpe: dice[k].attSpe || '', defSpe: dice[k].defSpe || '', bonus: { ...dice[k].bonus }, kata: dice[k].kata };
  };
  return histoNew({ k: 'melee', relance, c: { j1: side('j1'), j2: side('j2') }, actif: diceComplet() ? actifDe() : '' });
}
// Bonus, Kata, joueur actif ou technique changés après les dés : dernière entrée de mêlée corrigée, si ce
// sont bien les dés affichés (en ligne : par le joueur qui a la main, l'autre la reçoit avec l'état)
function histoMeleeMaj() {
  if (!diceComplet()) return;
  const i = histo.liste.findLastIndex(x => x.k === 'melee'), e = histo.liste[i];
  const des = k => JSON.stringify([histoDice(dice[k].res.att), histoDice(dice[k].res.def)]);
  if (!e || ['j1', 'j2'].some(k => JSON.stringify([e.c[k].att, e.c[k].def]) !== des(k))) return;
  const side = k => ({ ...e.c[k], attSpe: dice[k].attSpe, defSpe: dice[k].defSpe, bonus: { ...dice[k].bonus }, kata: dice[k].kata });
  histo.liste[i] = normalizeHistoEntry({ ...e, c: { j1: side('j1'), j2: side('j2') }, actif: actifDe() });
  if (!histoModal.hidden) renderHisto();
}
// Jet de tactique terminé (jet-tactique.js) : entrée ajoutée, ou remplacée si elle existe (relance, bonus)
function histoTact(t, win) {
  const side = s => ({ d: histoDice(s.res), bonus: s.bonus });
  histoReplace(`tact-${t.round}`, { k: 'tact', c: { j1: side(t.j1), j2: side(t.j2) }, win });
}
// Jet de dégâts lancé (jet-degats.js) : même principe (dés gardés, relances, modificateur)
function histoDeg(d) {
  histoReplace(`deg-${d.round}`, { k: 'deg', by: d.by, sl: d.sl, mod: d.mod, d: d.res.map((x, i) => ({ ...x, g: d.garde.includes(i) })) });
}
function histoReplace(id, fields) {
  const i = histo.liste.findIndex(x => x.id === id), old = histo.liste[i];
  const e = normalizeHistoEntry({ id, t: old ? old.t : Date.now(), tour: old ? old.tour : histoTour(), relance: 0, ...fields });
  if (!old) { histoPut(e); return; }
  histo.liste[i] = e;
  if (!histoModal.hidden) renderHisto();
}
// Entrée reçue avec un message (jet, mêlée) : même génération seulement
function histoReceive(e, gen) {
  const n = normalizeHistoEntry(e);
  if (!n) return;
  if (Number(gen) > histo.gen) histo = { gen: Number(gen), liste: [] };
  if (Number(gen) === histo.gen) histoPut(n);
}
// État reçu du joueur qui a la main : fusion (ou remplacement s'il a effacé depuis)
function histoMerge(h) {
  const r = normalizeHisto(h);
  if (r.gen > histo.gen) histo = r;
  else if (r.gen === histo.gen) for (const e of r.liste) {
    const i = e.k === 'melee' ? histo.liste.findIndex(x => x.id === e.id) : -1;
    if (i >= 0) histo.liste[i] = e; else histoPut(e); // mêlée : bonus corrigés par le joueur qui a la main
  }
  if (!histoModal.hidden) renderHisto();
}
// Effacer (bouton, Nouvelle partie) : nouvelle génération, partagée en ligne
function histoClear() {
  histo = { gen: histo.gen + 1, liste: [] };
  netMsg({ type: 'histo', gen: histo.gen });
  renderHisto();
}
function histoClearReceive(msg) {
  const g = Number(msg && msg.gen);
  if (Number.isFinite(g) && g > histo.gen) { histo = { gen: g, liste: [] }; renderHisto(); }
}

// ---- Fenêtre ----------------------------------------------------------------------------------
const histoDiceEls = l => (l.length ? l.map(d => elh('span', { className: 'hdie' + (d.r ? ' rerolled' : '') + (d.p ? ' pre' : '') + (d.g ? ' kept' : ''),
  textContent: d.v, title: d.p ? 'Preordain' : d.r ? 'Relancé' : '' })) : [elh('span', { className: 'hnone', textContent: '—' })]);
function histoRow(e) {
  const head = [e.tour !== null ? `Tour ${e.tour}` : 'Mise en place'];
  const kids = [];
  if (e.k === 'jet') {
    head.push(playerName(e.by), e.relance ? `relance de ${e.relance} dé${e.relance > 1 ? 's' : ''}` : `jet de ${e.d.length} dé${e.d.length > 1 ? 's' : ''}`);
    kids.push(elh('div', { className: 'hdice' }, histoDiceEls(e.d)));
  } else if (e.k === 'deg') {
    const gardes = e.d.filter(d => d.g).map(d => d.v), r = degResult(gardes, e.mod, e.sl);
    head.push(playerName(e.by), 'Jet de dégâts', r ? `💥 ${degTexte(r.blessures)}` : 'dés à garder');
    kids.push(elh('div', { className: 'hmelee' }, [...histoDiceEls(e.d), elh('span', { className: 'hlbl', textContent: degDetail(gardes, e.mod, e.sl) })]));
  } else if (e.k === 'tact') {
    head.push('Jet de tactique', e.win === 'egalite' ? 'égalité parfaite' : `🏆 ${playerName(e.win)}`);
    for (const k of ['j1', 'j2']) {
      const s = e.c[k], r = tactResult(s.d.map(d => d.v), s.bonus);
      const who = elh('span', { className: 'hwho', textContent: playerName(k) });
      who.style.color = alignColor(k);
      kids.push(elh('div', { className: 'hmelee' }, [who, ...histoDiceEls(s.d), elh('span', { className: 'hlbl', textContent: r ? tactDetail(r, s.bonus) : '' })]));
    }
  } else {
    head.push(e.relance ? `Dés de mêlée · relance de ${e.relance} dé${e.relance > 1 ? 's' : ''}` : 'Dés de mêlée');
    for (const k of ['j1', 'j2']) {
      const s = e.c[k];
      if (!s.att.length && !s.def.length) continue;
      const who = elh('span', { className: 'hwho', textContent: s.fig ? `${s.fig} (${playerName(k)})` : playerName(k) });
      who.style.color = alignColor(k);
      const tech = [s.attSpe, s.defSpe, s.kata ? 'Kata' : ''].filter(Boolean).join(' · ');
      kids.push(elh('div', { className: 'hmelee' }, [who,
        elh('span', { className: 'hlbl', textContent: 'att.' }), ...histoDiceEls(s.att),
        elh('span', { className: 'hlbl', textContent: 'déf.' }), ...histoDiceEls(s.def),
        tech ? elh('span', { className: 'htech', textContent: tech }) : '']));
    }
    if (e.actif) for (const x of meleeBilan(e.c, e.actif)) if (!x.aucune) kids.push(elh('div', { className: 'hres',
      textContent: `${playerName(x.A)} : ${meleeCalcul(x)} → ${meleeIssue(x)}` }));
  }
  const title = elh('div', { className: 'hhead', textContent: head.join(' · ') });
  return elh('div', { className: 'hrow' }, [title, ...kids]);
}
function renderHisto() {
  const list = document.getElementById('histoList');
  list.replaceChildren(...(histo.liste.length ? histo.liste.slice().reverse().map(histoRow)
    : [elh('div', { className: 'hnone', textContent: 'Aucun lancer pour l\'instant.' })]));
  document.getElementById('histoCount').textContent = histo.liste.length ? `${histo.liste.length} lancer(s) (au plus ${HISTO_MAX})` : '';
  document.getElementById('histoClear').disabled = !histo.liste.length;
}
function openHisto() {
  renderHisto();
  openModal(histoModal);
}

document.getElementById('histoBtn').addEventListener('click', e => { e.currentTarget.blur(); openHisto(); });
document.getElementById('histoClear').addEventListener('click', e => {
  e.currentTarget.blur();
  if (confirm('Effacer l\'historique des lancers (chez les deux joueurs en ligne) ?')) histoClear();
});
