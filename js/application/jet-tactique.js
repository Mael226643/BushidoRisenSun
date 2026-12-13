// Jet de tactique (bouton « 🎯 Jet de tactique », Ticket 15) : jet opposé des deux joueurs, au
// déploiement et pendant la partie. Chacun indique ses dés et son bonus, la fenêtre donne le gagnant.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// tact = { round, j1: { n, bonus, res: [{ v, rerolled }] }, j2: … } : n dés (1 à TACT_MAX), bonus ajouté
// au résultat, res trié du plus haut au plus bas (vide : pas encore lancé). round : numéro du jet, toujours
// croissant (heure du « Nouveau jet »), il sert d'identifiant dans l'historique.
// Résultat (test opposé, sans joueur actif) : les 1 sont retirés ; dé le plus haut + bonus + 1 par dé de
// soutien (2 au plus) ; égalité : le plus de dés restants gagne, sinon égalité parfaite. Que des 1 : aucun
// résultat, même avec un bonus. Rien d'autre n'est appliqué (traits, joueur actif : aux joueurs).
// En ligne, chacun ne modifie que sa colonne, même sans la main ; tout passe par le message « tact »
// (l'état complet de la partie n'y touche pas). Enregistré dans la sauvegarde (v35).
// Preordain (Event) : jX.pre = [{ i, v, cible }], valeurs du joueur X réservées pour le prochain lancer de
// « cible » ('j1' | 'j2' : son jet ou celui de l'adversaire) ; au lancer, chacune remplace un dé, qui porte
// pre: 'jX-i' (doré, jamais relancé). La réservation est dans la colonne de son propriétaire, qui seul la
// modifie ; lancer et réservation croisés en ligne : tactReconcile() rend la valeur si elle n'a pas servi.
const TACT_MAX = 10, TACT_BONUS = 10;
const newTactSide = () => ({ n: 1, bonus: 0, res: [], pre: [] });
const newTact = () => ({ round: Date.now(), j1: newTactSide(), j2: newTactSide() });
let tact = newTact();
let tactSel = { j1: new Set(), j2: new Set() }; // dés sélectionnés pour la relance, sur ce poste
const tactModal = document.getElementById('tactModal');

function normalizeTact(t) {
  const int = (v, min, max, def) => (Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.round(Number(v)))) : def);
  const side = s => ({ n: int(s && s.n, 1, TACT_MAX, 1), bonus: int(s && s.bonus, -TACT_BONUS, TACT_BONUS, 0),
    res: (s && Array.isArray(s.res) ? s.res : []).slice(0, TACT_MAX)
      .map(d => ({ v: int(d && d.v, 1, 6, 1), rerolled: !!(d && d.rerolled),
        ...(d && /^j[12]-[01]$/.test(d.pre) ? { pre: d.pre } : {}) })).sort((a, b) => b.v - a.v),
    pre: (s && Array.isArray(s.pre) ? s.pre : []).filter(o => o && (o.i === 0 || o.i === 1) && (o.cible === 'j1' || o.cible === 'j2'))
      .slice(0, 2).map(o => ({ i: o.i, v: int(o.v, 1, 6, 1), cible: o.cible })) }); // absent avant v36
  return { round: Number(t && t.round) || Date.now(), j1: side(t && t.j1), j2: side(t && t.j2) };
}

// Résultat d'un joueur : null (pas lancé), sinon { garde (dés hors 1), haut, soutien, total (null : que des 1) }
function tactResult(values, bonus) {
  if (!values.length) return null;
  const k = values.filter(v => v > 1), haut = Math.max(0, ...k), soutien = Math.max(0, Math.min(2, k.length - 1));
  return { garde: k.length, haut, soutien, total: k.length ? haut + bonus + soutien : null };
}
// Gagnant : 'j1' | 'j2' | 'egalite' ; null tant que les deux joueurs n'ont pas lancé
function tactWinner(a, b) {
  if (!a || !b) return null;
  const x = a.total === null ? -Infinity : a.total, y = b.total === null ? -Infinity : b.total;
  if (x !== y) return x > y ? 'j1' : 'j2';
  return a.garde === b.garde ? 'egalite' : a.garde > b.garde ? 'j1' : 'j2';
}
const tactSideResult = k => tactResult(tact[k].res.map(d => d.v), tact[k].bonus);

// ---- Preordain --------------------------------------------------------------------------------
// Valeurs réservées pour le prochain lancer du joueur k : [{ k (propriétaire), i, v }]
const tactPreFor = k => ['j1', 'j2'].flatMap(o => tact[o].pre.filter(p => p.cible === k).map(p => ({ k: o, i: p.i, v: p.v })));
// La valeur i du joueur k est dans des dés déjà lancés
const tactPlaced = (k, i) => ['j1', 'j2'].some(t => tact[t].res.some(d => d.pre === `${k}-${i}`));
// Réserver la valeur i du joueur k pour le lancer de « cible », ou annuler (tant que la cible n'a pas lancé)
function tactTogglePre(k, i, cible) {
  if (!canUsePreordain(k) || tact[cible].res.length) return;
  const at = tact[k].pre.findIndex(o => o.i === i && o.cible === cible);
  if (at >= 0) {
    if (!setPreordainUsed(k, i, false)) return;
    tact[k].pre.splice(at, 1);
  } else {
    if (tactPreFor(cible).length >= tact[cible].n || !setPreordainUsed(k, i, true)) return;
    tact[k].pre.push({ i, v: preordain[k].v[i], cible });
  }
  tactChanged();
}
// En ligne, après un message : mes valeurs réservées que le lancer de l'adversaire n'a pas prises sont
// rendues ; une valeur annulée trop tard (déjà dans ses dés) redevient utilisée
function tactReconcile() {
  const k = net.seat;
  tact[k].pre = tact[k].pre.filter(o => {
    if (!tact[o.cible].res.length || tactPlaced(k, o.i)) return true;
    setPreordainUsed(k, o.i, false);
    return false;
  });
  for (const cible of ['j1', 'j2']) for (const d of tact[cible].res) {
    const i = d.pre && d.pre.startsWith(k) ? Number(d.pre.slice(3)) : -1;
    if (i < 0 || tact[k].pre.some(o => o.i === i)) continue;
    setPreordainUsed(k, i, true);
    tact[k].pre.push({ i, v: d.v, cible });
  }
}

// ---- Actions ----------------------------------------------------------------------------------
function tactSend({ roll = false, force = false } = {}) {
  netMsg({ type: 'tact', tact, by: net.seat, roll, force });
}
// Historique : une ligne par jet, écrite quand les deux ont lancé puis mise à jour (relance, bonus)
function tactHisto() {
  const win = tactWinner(tactSideResult('j1'), tactSideResult('j2'));
  if (win) histoTact(tact, win);
}
function tactChanged(opts) {
  tactSend(opts);
  tactHisto();
  renderTact();
}
function tactRoll(k) {
  if (!colEditable(k) || tact[k].res.length) return;
  const fixed = tactPreFor(k).slice(0, tact[k].n).map(o => ({ v: o.v, rerolled: false, pre: `${o.k}-${o.i}` }));
  tact[k].res = [...fixed, ...Array.from({ length: tact[k].n - fixed.length }, () => ({ v: d6(), rerolled: false }))].sort((a, b) => b.v - a.v);
  tactChanged({ roll: true });
}
function tactReroll(k) {
  if (!colEditable(k) || !tactSel[k].size) return;
  tact[k].res.forEach((d, i) => { if (tactSel[k].has(i) && !d.pre) { d.v = d6(); d.rerolled = true; } });
  tact[k].res.sort((a, b) => b.v - a.v);
  tactSel[k] = new Set();
  tactChanged({ roll: true });
}
function tactSet(k, patch) {
  if (!colEditable(k)) return;
  Object.assign(tact[k], patch);
  tactChanged();
}
// Nouveau jet : dés effacés des deux côtés ; nombres de dés, bonus et valeurs Preordain pas encore lancées gardés
function tactNext() {
  const side = k => ({ ...tact[k], res: [], pre: tact[k].pre.filter(o => !tactPlaced(k, o.i)) });
  tact = { round: Math.max(tact.round + 1, Date.now()), j1: side('j1'), j2: side('j2') };
  tactSel = { j1: new Set(), j2: new Set() };
  tactChanged();
}
// Nouvelle partie, partie chargée, adversaire qui rejoint : l'autre poste reprend tout
function tactReplace(t) {
  tact = t;
  tactSel = { j1: new Set(), j2: new Set() };
  tactSend({ force: true });
  if (!tactModal.hidden) renderTact();
}

// Message de l'adversaire : jet plus récent → repris en entier ; même jet → sa colonne seulement ;
// jet plus ancien (il n'a pas encore reçu « Nouveau jet ») → ignoré, le jet en cours lui est renvoyé
function tactReceive(msg) {
  if (!msg.tact || (msg.by !== 'j1' && msg.by !== 'j2')) return;
  const r = normalizeTact(msg.tact), me = net.seat, vu = me && JSON.stringify(r[me].pre); // vu : mes réservations connues de l'adversaire
  if (msg.force || r.round > tact.round) {
    // Mes valeurs Preordain réservées entre-temps et pas encore lancées : gardées pour ce nouveau jet
    const mine = msg.force || !me ? null : tact[me].pre.filter(o => !tactPlaced(me, o.i));
    tact = r;
    if (mine) tact[me].pre = [...mine, ...r[me].pre.filter(o => !mine.some(x => x.i === o.i) && preordain[me] && preordain[me].used[o.i])];
    tactSel = { j1: new Set(), j2: new Set() };
  } else if (r.round === tact.round) {
    if (msg.by === net.seat) return;
    tact[msg.by] = r[msg.by];
  } else { tactSend(); return; }
  if (!msg.force) {
    if (me) { tactReconcile(); if (JSON.stringify(tact[me].pre) !== vu) tactSend(); }
    tactHisto();
  }
  renderTact();
  if (msg.roll) openModal(tactModal);
}

// ---- Fenêtre ----------------------------------------------------------------------------------
const signed = n => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
function tactDetail(r, bonus) {
  if (r.total === null) return 'Que des 1 : aucun résultat';
  const parts = [String(r.haut)];
  if (bonus) parts.push(`${bonus > 0 ? '+' : '−'} ${Math.abs(bonus)} (bonus)`);
  if (r.soutien) parts.push(`+ ${r.soutien} (soutien)`);
  return `${parts.join(' ')} = ${r.total}`;
}
// Lignes Preordain de la colonne k, avant son lancer : valeurs à fixer dans ses dés (clic du propriétaire),
// ou bouton des 2D6 dans la colonne du propriétaire s'il ne les a pas encore lancés
function tactPreLines(k) {
  if (tact[k].res.length) return [];
  const full = tactPreFor(k).length >= tact[k].n;
  return ['j1', 'j2'].map(o => {
    const mine = canUsePreordain(o), name = elh('b', { textContent: playerName(o) });
    name.style.color = alignColor(o);
    if (hasPreordain(o) && !preordain[o]) return o !== k ? '' : elh('div', { className: 'pre-line' }, ['★ Preordain : ',
      elh('button', { className: 'tact-2d6', textContent: '🎲 Lancer 2D6', disabled: !mine,
        title: 'Avant le déploiement : lancer 2D6 et noter leurs valeurs (visibles des deux joueurs)',
        onclick: e => { e.currentTarget.blur(); rollPreordain(o); } })]);
    const held = tact[o].pre.filter(p => p.cible === k).map(p => ({ i: p.i, v: p.v, held: true }));
    const chips = [...held, ...preordainLeft(o)].sort((a, b) => a.i - b.i);
    if (!chips.length) return '';
    return elh('div', { className: 'pre-line' }, ['★ Preordain (', name, ') : ', ...chips.map(c => preChip(c.v, false, {
      className: 'pre-chip' + (c.held ? ' held' : ''), disabled: !mine || (!c.held && full),
      title: c.held ? 'Dé fixé au prochain lancer' + (mine ? ' (cliquer pour annuler)' : '')
        : !mine ? 'Valeur disponible (au choix de son propriétaire)'
          : full ? 'Tous les dés de ce lancer sont déjà fixés' : `Remplacer un dé de ${playerName(k)} par un ${c.v}`,
      onclick: e => { e.currentTarget.blur(); tactTogglePre(o, c.i, k); } })),
      held.length ? elh('span', { className: 'pre-done', textContent: held.length > 1 ? 'dés fixés' : 'dé fixé' }) : '']);
  });
}
function tactColumn(k, win) {
  const s = tact[k], mine = colEditable(k), rolled = s.res.length > 0, r = tactSideResult(k);
  const line = (label, value, minus, plus, canMinus, canPlus, title) => elh('div', { className: 'ptitle', title }, [
    elh('span', { className: 'lbl', textContent: label }),
    elh('button', { textContent: '−', disabled: !mine || !canMinus, onclick: minus }),
    elh('span', { className: 'val', textContent: value }),
    elh('button', { textContent: '+', disabled: !mine || !canPlus, onclick: plus })]);
  const col = elh('div', { className: 'dice-col' + (win === k ? ' tact-win' : '') }, [
    elh('div', { className: 'pname', textContent: playerName(k) }),
    elh('div', { className: 'dice-pool' }, [
      line('Dés', s.n, () => tactSet(k, { n: s.n - 1 }), () => tactSet(k, { n: s.n + 1 }), !rolled && s.n > Math.max(1, tactPreFor(k).length), !rolled && s.n < TACT_MAX,
        rolled ? 'Dés déjà lancés : « Nouveau jet » pour changer leur nombre' : 'Nombre de dés à lancer'),
      line('Bonus', signed(s.bonus), () => tactSet(k, { bonus: s.bonus - 1 }), () => tactSet(k, { bonus: s.bonus + 1 }),
        s.bonus > -TACT_BONUS, s.bonus < TACT_BONUS, 'Bonus ajouté au résultat'), ...tactPreLines(k)]),
    elh('div', { className: 'dice-row' }, rolled ? s.res.map((d, i) => elh('button', {
      className: 'die' + (d.v === 1 ? ' out' : '') + (tactSel[k].has(i) ? ' sel' : '') + (d.rerolled ? ' rerolled' : '') + (d.pre ? ' pre' : ''), textContent: d.v,
      disabled: !mine, title: (d.v === 1 ? 'Les 1 sont retirés. ' : '') + (d.pre ? 'Preordain : valeur fixée, ne se relance pas' : mine ? 'Cliquer pour sélectionner (relance)' : ''),
      onclick: e => { e.currentTarget.blur(); if (d.pre) return; if (tactSel[k].has(i)) tactSel[k].delete(i); else tactSel[k].add(i); renderTact(); },
    })) : [elh('span', { className: 'dice-empty', textContent: 'pas encore lancé' })]),
    elh('div', { className: 'tact-total', textContent: r ? tactDetail(r, s.bonus) : '' }),
    elh('div', { className: 'dice-actions' }, [
      elh('button', { className: 'primary tact-roll', textContent: '🎲 Lancer', disabled: !mine || rolled,
        onclick: e => { e.currentTarget.blur(); tactRoll(k); } }),
      elh('button', { className: 'tact-reroll', textContent: '↻ Relancer' + (tactSel[k].size ? ` (${tactSel[k].size})` : ''),
        disabled: !mine || !tactSel[k].size, title: 'Relancer les dés sélectionnés',
        onclick: e => { e.currentTarget.blur(); tactReroll(k); } })])]);
  col.style.setProperty('--pc', alignColor(k));
  return col;
}
function renderTact() {
  const a = tactSideResult('j1'), b = tactSideResult('j2'), win = tactWinner(a, b);
  document.getElementById('tactCols').replaceChildren(tactColumn('j1', win), tactColumn('j2', win));
  const out = document.getElementById('tactWinner');
  if (win === 'j1' || win === 'j2') {
    const name = elh('b', { textContent: playerName(win) });
    name.style.color = alignColor(win);
    out.replaceChildren('🏆 ', name, ' gagne le jet de tactique' + (a.total === b.total ? ' (égalité : plus de dés restants)' : ''));
  } else out.replaceChildren(win ? 'Égalité parfaite : relancez (Nouveau jet)' : '');
  document.getElementById('tactNew').disabled = !a && !b;
}
function openTact() {
  renderTact();
  openModal(tactModal);
}
// Bouton de la barre du haut : à l'étape Déploiement et pendant la partie (setPhase)
function refreshTactButton() {
  document.getElementById('tactBtn').hidden = phase !== 'deploiement' && phase !== 'jeu';
}

document.getElementById('tactBtn').addEventListener('click', e => { e.currentTarget.blur(); openTact(); });
document.getElementById('tactNew').addEventListener('click', e => { e.currentTarget.blur(); tactNext(); });
