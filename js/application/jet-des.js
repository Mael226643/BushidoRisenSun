// Jet de dés simple (bouton « 🎲 Jet de dés ») : nombre de D6 au choix, lancer, relance des dés
// sélectionnés, dés rangés du plus haut au plus bas, sans aucun calcul.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// Visible par les deux joueurs : en ligne, chacun peut lancer ou relancer à tout moment, même sans
// la main ; chaque lancer part en message « jet » et ouvre la fenêtre chez l'adversaire (chacun la
// ferme quand il veut). La sélection des dés à relancer reste propre à chaque poste.
// Dernier jet : { n (nombre de dés choisi), by ('j1' | 'j2' : qui a lancé ou relancé), relance (la
// dernière action est une relance), res: [{ v, rerolled }] trié du plus haut au plus bas, seq
// (compteur de lancers) }. Enregistré dans la sauvegarde (v24, absent → aucun jet).
const JET_MAX = 20;
const newJet = () => ({ n: 1, by: 'j1', relance: false, res: [], seq: 0 });
let jet = newJet();
let jetSel = new Set(); // indices (dans jet.res) des dés sélectionnés pour la relance, sur ce poste
const jetModal = document.getElementById('jetModal');
const jetPlayerSel = document.getElementById('jetPlayer');

// Jet reçu (adversaire ou fichier) : valeurs vérifiées, dés triés
function normalizeJet(j) {
  if (!j || !Array.isArray(j.res)) return newJet();
  const res = j.res.map(d => ({ v: Math.max(1, Math.min(6, Math.round(Number(d && d.v)) || 1)), rerolled: !!(d && d.rerolled) }))
    .slice(0, JET_MAX).sort((a, b) => b.v - a.v);
  return { n: Math.max(1, Math.min(JET_MAX, Math.round(Number(j.n)) || 1)), by: j.by === 'j2' ? 'j2' : 'j1',
    relance: !!j.relance, res, seq: Number.isFinite(Number(j.seq)) ? Number(j.seq) : 0 };
}

// Joueur qui lance : son poste en ligne, sinon le choix « Pour » de la fenêtre
const jetRoller = () => (net.active && net.seat ? net.seat : jetPlayerSel.value === 'j2' ? 'j2' : 'j1');

// Après un lancer / une relance : tri, partage avec l'adversaire, affichage
function jetChanged(relance) {
  jet.res.sort((a, b) => b.v - a.v);
  jet.by = jetRoller();
  jet.relance = relance;
  jet.seq++;
  jetSel = new Set();
  netMsg({ type: 'jet', jet });
  renderJet();
}

function jetRoll() {
  jet.res = Array.from({ length: jet.n }, () => ({ v: d6(), rerolled: false }));
  jetChanged(false);
}

function jetReroll() {
  if (!jetSel.size) return;
  jet.res.forEach((d, i) => { if (jetSel.has(i)) { d.v = d6(); d.rerolled = true; } });
  jetChanged(true);
}

// Message « jet » de l'adversaire : son lancer s'affiche ici aussi
function jetReceive(msg) {
  if (!msg.jet || !Array.isArray(msg.jet.res)) return;
  jet = normalizeJet(msg.jet);
  jetSel = new Set();
  renderJet();
  openModal(jetModal);
}

function openJet() {
  renderJet();
  openModal(jetModal);
}

function renderJet() {
  // Choix « Pour » (un seul écran) : noms des bandes ; en ligne, c'est le poste qui lance
  document.getElementById('jetFor').hidden = net.active;
  for (const o of jetPlayerSel.options) o.textContent = playerName(o.value);
  document.getElementById('jetCount').textContent = jet.n;
  document.getElementById('jetMinus').disabled = jet.n <= 1;
  document.getElementById('jetPlus').disabled = jet.n >= JET_MAX;
  const who = document.getElementById('jetWho');
  who.replaceChildren();
  if (jet.res.length) {
    const name = elh('b', { textContent: playerName(jet.by) });
    name.style.color = alignColor(jet.by);
    who.append(jet.relance ? 'Relancé par ' : 'Lancé par ', name, ` · ${jet.res.length} dé${jet.res.length > 1 ? 's' : ''}`);
  }
  document.getElementById('jetDice').replaceChildren(...(jet.res.length ? jet.res.map((d, i) => elh('button', {
    className: 'die' + (jetSel.has(i) ? ' sel' : '') + (d.rerolled ? ' rerolled' : ''), textContent: d.v,
    title: jetSel.has(i) ? 'Sélectionné pour la relance' : 'Cliquer pour sélectionner',
    onclick: e => { e.currentTarget.blur(); if (jetSel.has(i)) jetSel.delete(i); else jetSel.add(i); renderJet(); },
  })) : [elh('span', { className: 'dice-empty', textContent: 'pas encore lancé' })]));
  const reroll = document.getElementById('jetRerollBtn');
  reroll.disabled = jetSel.size === 0;
  reroll.textContent = `↻ Relancer la sélection${jetSel.size ? ` (${jetSel.size})` : ''}`;
}

// Nombre de dés : propre à ce poste jusqu'au lancer (les résultats affichés restent)
const setJetCount = n => { jet.n = Math.max(1, Math.min(JET_MAX, n)); renderJet(); };
document.getElementById('jetMinus').addEventListener('click', e => { e.currentTarget.blur(); setJetCount(jet.n - 1); });
document.getElementById('jetPlus').addEventListener('click', e => { e.currentTarget.blur(); setJetCount(jet.n + 1); });
document.getElementById('jetRollBtn').addEventListener('click', e => { e.currentTarget.blur(); jetRoll(); });
document.getElementById('jetRerollBtn').addEventListener('click', e => { e.currentTarget.blur(); jetReroll(); });
