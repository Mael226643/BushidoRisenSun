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
const TACT_MAX = 10, TACT_BONUS = 10;
const newTactSide = () => ({ n: 1, bonus: 0, res: [] });
const newTact = () => ({ round: Date.now(), j1: newTactSide(), j2: newTactSide() });
let tact = newTact();
let tactSel = { j1: new Set(), j2: new Set() }; // dés sélectionnés pour la relance, sur ce poste
const tactModal = document.getElementById('tactModal');

function normalizeTact(t) {
  const int = (v, min, max, def) => (Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.round(Number(v)))) : def);
  const side = s => ({ n: int(s && s.n, 1, TACT_MAX, 1), bonus: int(s && s.bonus, -TACT_BONUS, TACT_BONUS, 0),
    res: (s && Array.isArray(s.res) ? s.res : []).slice(0, TACT_MAX)
      .map(d => ({ v: int(d && d.v, 1, 6, 1), rerolled: !!(d && d.rerolled) })).sort((a, b) => b.v - a.v) });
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
  tact[k].res = Array.from({ length: tact[k].n }, () => ({ v: d6(), rerolled: false })).sort((a, b) => b.v - a.v);
  tactChanged({ roll: true });
}
function tactReroll(k) {
  if (!colEditable(k) || !tactSel[k].size) return;
  tact[k].res.forEach((d, i) => { if (tactSel[k].has(i)) { d.v = d6(); d.rerolled = true; } });
  tact[k].res.sort((a, b) => b.v - a.v);
  tactSel[k] = new Set();
  tactChanged({ roll: true });
}
function tactSet(k, patch) {
  if (!colEditable(k)) return;
  Object.assign(tact[k], patch);
  tactChanged();
}
// Nouveau jet : dés effacés des deux côtés, nombres de dés et bonus gardés
function tactNext() {
  tact = { round: Math.max(tact.round + 1, Date.now()), j1: { ...tact.j1, res: [] }, j2: { ...tact.j2, res: [] } };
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
  const r = normalizeTact(msg.tact);
  if (msg.force || r.round > tact.round) {
    tact = r;
    tactSel = { j1: new Set(), j2: new Set() };
  } else if (r.round === tact.round) {
    if (msg.by === net.seat) return;
    tact[msg.by] = r[msg.by];
  } else { tactSend(); return; }
  if (!msg.force) tactHisto();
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
      line('Dés', s.n, () => tactSet(k, { n: s.n - 1 }), () => tactSet(k, { n: s.n + 1 }), !rolled && s.n > 1, !rolled && s.n < TACT_MAX,
        rolled ? 'Dés déjà lancés : « Nouveau jet » pour changer leur nombre' : 'Nombre de dés à lancer'),
      line('Bonus', signed(s.bonus), () => tactSet(k, { bonus: s.bonus - 1 }), () => tactSet(k, { bonus: s.bonus + 1 }),
        s.bonus > -TACT_BONUS, s.bonus < TACT_BONUS, 'Bonus ajouté au résultat')]),
    elh('div', { className: 'dice-row' }, rolled ? s.res.map((d, i) => elh('button', {
      className: 'die' + (d.v === 1 ? ' out' : '') + (tactSel[k].has(i) ? ' sel' : '') + (d.rerolled ? ' rerolled' : ''), textContent: d.v,
      disabled: !mine, title: (d.v === 1 ? 'Les 1 sont retirés. ' : '') + (mine ? 'Cliquer pour sélectionner (relance)' : ''),
      onclick: e => { e.currentTarget.blur(); if (tactSel[k].has(i)) tactSel[k].delete(i); else tactSel[k].add(i); renderTact(); },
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
