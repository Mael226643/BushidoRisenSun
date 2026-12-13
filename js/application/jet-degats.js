// Jet de dégâts (bouton « 💥 Dégâts », Ticket 19) : niveau de succès, modificateur total, dés ; le joueur
// garde 2 dés et la fenêtre lit les blessures dans la table. Les PV sont retirés à la main.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// Table des dégâts (fournie par l'utilisateur, 13/12/2026) : blessures = SL + décalage du total 2D6, jamais
// moins de 0. Total modifié hors table : moins de 2 compte comme 2, plus de 12 comme 12.
const DEG_DECALAGE = { 2: -3, 3: -2, 4: -1, 5: -1, 6: 0, 7: 0, 8: 0, 9: 1, 10: 1, 11: 2, 12: 3 };
const DEG_SL_MAX = 10, DEG_MOD_MAX = 20, DEG_DES_MAX = 8;
const degBlessures = (total, sl) => Math.max(0, sl + DEG_DECALAGE[total]);

// deg = { round, by ('j1' | 'j2'), sl, mod, n (dés), res: [{ v, rerolled, pre }] (ordre fixe une fois lancés,
// vide : pas lancé), garde: [indices gardés, 2 au plus], pre: [{ k, i, v }] (Preordain réservé, dés fixés
// pre: 'jX-i') }. round : numéro du jet, croissant, identifiant dans l'historique (comme jet-tactique.js).
// En ligne : les deux joueurs agissent, même sans la main ; chaque changement part en entier (message
// « degats »). Enregistré dans la sauvegarde (degats, v38).
const newDeg = () => ({ round: Date.now(), by: 'j1', sl: 0, mod: 0, n: 2, res: [], garde: [], pre: [] });
let deg = newDeg();
const degModal = document.getElementById('degModal');
const degPlayerSel = document.getElementById('degPlayer');

function normalizeDeg(d) {
  const int = (v, min, max, def) => (Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.round(Number(v)))) : def);
  const s = d || {}, res = (Array.isArray(s.res) ? s.res : []).slice(0, DEG_DES_MAX).map(x => ({ v: int(x && x.v, 1, 6, 1),
    rerolled: !!(x && x.rerolled), ...(x && /^j[12]-[01]$/.test(x.pre) ? { pre: x.pre } : {}) }));
  const garde = [...new Set(Array.isArray(s.garde) ? s.garde : [])].filter(i => Number.isInteger(i) && i >= 0 && i < res.length).slice(0, 2);
  return { round: Number(s.round) || Date.now(), by: s.by === 'j2' ? 'j2' : 'j1', sl: int(s.sl, 0, DEG_SL_MAX, 0),
    mod: int(s.mod, -DEG_MOD_MAX, DEG_MOD_MAX, 0), n: int(s.n, 2, DEG_DES_MAX, 2), res, garde, pre: normalizePreList(s.pre) };
}

// Résultat : null tant que 2 dés ne sont pas gardés ; brut = somme modifiée, total = ligne de la table
function degResult(values, mod, sl) {
  if (values.length !== 2) return null;
  const brut = values[0] + values[1] + mod, total = Math.max(2, Math.min(12, brut));
  return { brut, total, blessures: degBlessures(total, sl) };
}
const degCurrent = () => degResult(deg.garde.map(i => deg.res[i].v), deg.mod, deg.sl);
function degDetail(values, mod, sl) {
  const r = degResult(values, mod, sl);
  if (!r) return '';
  return `${values.join(' + ')}${mod ? ` ${mod > 0 ? '+' : '−'} ${Math.abs(mod)} (modificateur)` : ''} = ${r.brut}`
    + `${r.brut !== r.total ? ` (compte comme ${r.total})` : ''}, SL ${sl}`;
}
const degTexte = n => `${n} blessure${n > 1 ? 's' : ''}`;

// ---- Actions ----------------------------------------------------------------------------------
function degSend({ roll = false, force = false } = {}) {
  netMsg({ type: 'degats', deg, by: net.seat, roll, force });
}
function degChanged(opts) {
  degSend(opts);
  if (deg.res.length) histoDeg(deg);
  renderDeg();
}
function degSet(patch) {
  Object.assign(deg, patch);
  degChanged();
}
// Lancer : les valeurs Preordain réservées remplacent autant de dés ; avec 2 dés, les deux sont gardés
function degRoll() {
  if (deg.res.length) return;
  const fixed = deg.pre.slice(0, deg.n).map(o => ({ v: o.v, rerolled: false, pre: `${o.k}-${o.i}` }));
  deg.res = [...fixed, ...Array.from({ length: deg.n - fixed.length }, () => ({ v: d6(), rerolled: false }))].sort((a, b) => b.v - a.v);
  deg.pre = [];
  deg.garde = deg.n === 2 ? [0, 1] : [];
  deg.by = net.active && net.seat ? net.seat : degPlayerSel.value === 'j2' ? 'j2' : 'j1';
  degChanged({ roll: true });
}
// Garder ou non un dé (plus de 2 dés) : un 3e choix remplace le plus ancien
function degKeep(i) {
  if (deg.res.length <= 2) return;
  deg.garde = deg.garde.includes(i) ? deg.garde.filter(x => x !== i) : [...deg.garde, i].slice(-2);
  degChanged();
}
function degReroll(i) {
  const d = deg.res[i];
  if (!d || d.pre) return;
  d.v = d6(); d.rerolled = true;
  degChanged();
}
// Nouveau jet : dés effacés, niveau de succès, modificateur et nombre de dés gardés
function degNext() {
  deg = { ...deg, round: Math.max(deg.round + 1, Date.now()), res: [], garde: [], pre: [] };
  degChanged();
}
// Nouvelle partie, partie chargée : l'autre poste reprend tout
function degReplace(d) {
  deg = d;
  degSend({ force: true });
  if (!degModal.hidden) renderDeg();
}
// Preordain : réserver une valeur pour ce lancer, ou annuler
function degTogglePre(k, i) {
  if (deg.res.length) return;
  const at = deg.pre.findIndex(o => o.k === k && o.i === i);
  if (at >= 0) { if (!setPreordainUsed(k, i, false)) return; deg.pre.splice(at, 1); }
  else { if (deg.pre.length >= deg.n || !setPreordainUsed(k, i, true)) return; deg.pre.push({ k, i, v: preordain[k].v[i] }); }
  degChanged();
}

// Message de l'adversaire : même jet ou plus récent → repris ; plus ancien → ignoré, le jet en cours lui est renvoyé
function degReceive(msg) {
  if (!msg.deg) return;
  const r = normalizeDeg(msg.deg);
  if (!msg.force && r.round < deg.round) { degSend(); return; }
  const me = net.seat, mine = msg.force || !me ? [] : deg.pre.filter(o => o.k === me);
  deg = r;
  // Ma valeur Preordain réservée au moment où l'adversaire lançait sans elle : rendue
  for (const o of mine) if (!r.pre.some(p => p.k === me && p.i === o.i) && !r.res.some(d => d.pre === `${me}-${o.i}`)) setPreordainUsed(me, o.i, false);
  if (!msg.force && deg.res.length) histoDeg(deg);
  if (msg.roll) { renderDeg(); openModal(degModal); } else if (!degModal.hidden) renderDeg();
}

// ---- Fenêtre ----------------------------------------------------------------------------------
function degPreRows() {
  if (deg.res.length) return [];
  return ['j1', 'j2'].filter(k => hasPreordain(k) && preordain[k]).map(k => {
    const p = preordain[k], mine = canUsePreordain(k), name = elh('b', { textContent: playerName(k) });
    name.style.color = alignColor(k);
    return elh('div', { className: 'pre-line' }, ['★ Preordain (', name, ') : ', ...p.v.map((v, i) => {
      const held = deg.pre.some(o => o.k === k && o.i === i);
      return preChip(v, p.used[i] && !held, { className: 'pre-chip' + (held ? ' held' : p.used[i] ? ' used' : ''),
        disabled: !mine || !(held || (!p.used[i] && deg.pre.length < deg.n)),
        title: held ? 'Dé fixé au prochain lancer (cliquer pour annuler)' : p.used[i] ? 'Valeur utilisée' : 'Remplacer un dé par cette valeur',
        onclick: e => { e.currentTarget.blur(); degTogglePre(k, i); } });
    })]);
  });
}
// Table des dégâts : colonne du niveau de succès et case obtenue en évidence
function degTable(r) {
  const cell = (tag, text, cls) => elh(tag, { textContent: text, className: cls });
  const sls = Array.from({ length: DEG_SL_MAX + 1 }, (_, s) => s);
  return [elh('tr', {}, [cell('th', '2D6 \\ SL', ''), ...sls.map(s => cell('th', s, s === deg.sl ? 'col' : ''))]),
    ...Object.keys(DEG_DECALAGE).map(Number).map(t => elh('tr', { className: r && r.total === t ? 'row' : '' },
      [cell('th', t, ''), ...sls.map(s => cell('td', degBlessures(t, s), s === deg.sl ? (r && r.total === t ? 'col hit' : 'col') : ''))]))];
}
function renderDeg() {
  const rolled = deg.res.length > 0, r = degCurrent();
  document.getElementById('degFor').hidden = net.active || rolled;
  for (const o of degPlayerSel.options) o.textContent = playerName(o.value);
  const line = (label, value, title, minus, plus, canMinus, canPlus) => elh('span', { className: 'deg-ctl', title }, [
    elh('span', { className: 'lbl', textContent: label }),
    elh('button', { textContent: '−', disabled: !canMinus, onclick: e => { e.currentTarget.blur(); minus(); } }),
    elh('span', { className: 'val', textContent: value }),
    elh('button', { textContent: '+', disabled: !canPlus, onclick: e => { e.currentTarget.blur(); plus(); } })]);
  document.getElementById('degCtl').replaceChildren(
    line('Niveau de succès (SL)', deg.sl, 'Niveau de succès de l\'attaque', () => degSet({ sl: deg.sl - 1 }), () => degSet({ sl: deg.sl + 1 }), deg.sl > 0, deg.sl < DEG_SL_MAX),
    line('Modificateur', signed(deg.mod), 'Total des modificateurs : arme, charge, armure…', () => degSet({ mod: deg.mod - 1 }), () => degSet({ mod: deg.mod + 1 }), deg.mod > -DEG_MOD_MAX, deg.mod < DEG_MOD_MAX),
    line('Dés', deg.n, rolled ? 'Dés déjà lancés : « Nouveau jet » pour changer leur nombre' : 'Nombre de dés lancés (2 gardés)',
      () => degSet({ n: deg.n - 1 }), () => degSet({ n: deg.n + 1 }), !rolled && deg.n > Math.max(2, deg.pre.length), !rolled && deg.n < DEG_DES_MAX));
  document.getElementById('degPre').replaceChildren(...degPreRows());
  const who = document.getElementById('degWho');
  who.replaceChildren();
  if (rolled) {
    const name = elh('b', { textContent: playerName(deg.by) });
    name.style.color = alignColor(deg.by);
    who.append('Lancé par ', name, deg.res.length > 2 && deg.garde.length < 2 ? ` · cliquez sur les 2 dés à garder (${deg.garde.length}/2)` : '');
  }
  document.getElementById('degDice').replaceChildren(...(rolled ? deg.res.map((d, i) => {
    const kept = deg.garde.includes(i);
    return elh('div', { className: 'deg-die' }, [
      elh('button', { className: 'die' + (kept ? ' kept' : deg.garde.length === 2 ? ' out' : '') + (d.rerolled ? ' rerolled' : '') + (d.pre ? ' pre' : ''), textContent: d.v,
        title: deg.res.length <= 2 ? 'Dé gardé' : kept ? 'Dé gardé (cliquer pour ne plus le garder)' : 'Cliquer pour garder ce dé',
        onclick: e => { e.currentTarget.blur(); degKeep(i); } }),
      elh('button', { className: 'deg-re', textContent: '↻', disabled: !!d.pre, title: d.pre ? 'Preordain : valeur fixée, ne se relance pas' : 'Relancer ce dé',
        onclick: e => { e.currentTarget.blur(); degReroll(i); } })]);
  }) : [elh('span', { className: 'dice-empty', textContent: 'pas encore lancé' })]));
  document.getElementById('degResult').replaceChildren(...(r ? [elh('span', { textContent: degDetail(deg.garde.map(i => deg.res[i].v), deg.mod, deg.sl) + ' → ' }),
    elh('b', { textContent: degTexte(r.blessures) })] : []));
  document.getElementById('degTable').replaceChildren(...degTable(r));
  document.getElementById('degRollBtn').disabled = rolled;
  document.getElementById('degNew').disabled = !rolled;
}
// « 💥 Dégâts (SL n) » sous le résultat de mêlée : nouveau jet, niveau de succès rempli (valeurs Preordain
// déjà réservées gardées)
function degDeMelee(k, sl) {
  const libre = !deg.res.length, pre = libre ? deg.pre : [];
  deg = { round: libre ? deg.round : Math.max(deg.round + 1, Date.now()), by: k, sl: Math.min(DEG_SL_MAX, sl), mod: 0, n: Math.max(2, pre.length), res: [], garde: [], pre };
  degPlayerSel.value = k;
  closeModal(document.getElementById('diceModal'));
  degChanged();
  openDeg();
}
function openDeg() {
  renderDeg();
  openModal(degModal);
}
// Boutons visibles pendant la partie seulement (setPhase)
function refreshDegButtons() {
  for (const id of ['degBtn', 'diceToDeg']) document.getElementById(id).hidden = phase !== 'jeu';
}

document.getElementById('degBtn').addEventListener('click', e => { e.currentTarget.blur(); openDeg(); });
document.getElementById('diceToDeg').addEventListener('click', e => {
  e.currentTarget.blur();
  closeModal(document.getElementById('diceModal'));
  if (deg.res.length) degNext(); // nouvel échange : dés du jet précédent effacés
  openDeg();
});
document.getElementById('degRollBtn').addEventListener('click', e => { e.currentTarget.blur(); degRoll(); });
document.getElementById('degNew').addEventListener('click', e => { e.currentTarget.blur(); degNext(); });
