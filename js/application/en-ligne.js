// Partie en ligne (PeerJS) : connexion, main, synchronisation de l'état.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Partie en ligne (PeerJS : connexion directe entre les deux navigateurs) ----------
// L'hôte (Joueur 1) crée la partie et obtient un code ; l'invité (Joueur 2) le saisit.
// Seul le joueur qui a la main joue : son poste envoie l'état complet (serializeGame) dès qu'il
// change (vérifié toutes les NET_TICK ms) ; l'autre poste l'applique (loadGame remote) et reste
// en lecture seule. « Passer la main ➜ » donne la main à l'adversaire.
const NET_TICK = 400;
const netEl = id => document.getElementById(id);
const netSeatName = s => s === 'j1' ? 'Joueur 1' : 'Joueur 2';

function refreshNetUi() {
  document.body.classList.toggle('net-locked', netLocked());
  if (phase === 'jeu') { renderTracker(); renderMeasure(); } // colonnes en lecture seule, lignes de tir selon le poste
  if (phase === 'bandes') renderBandSection(); // cadre de l'adversaire grisé, « · vous » sur le sien
  const status = netEl('netStatus');
  status.hidden = !net.active;
  refreshPassButton();
  if (net.active) {
    const who = `🌐 ${netSeatName(net.seat)} · `;
    if (!net.connected) { status.textContent = who + (net.seat === 'j1' ? 'en attente de l\'adversaire' : 'connexion…'); status.className = 'off'; }
    else if (netLocked()) { status.textContent = who + 'tour de l\'adversaire'; status.className = 'theirs'; }
    else { status.textContent = who + 'à vous de jouer'; status.className = 'mine'; }
  }
  netEl('netIdle').hidden = net.active;
  netEl('netActive').hidden = !net.active;
  netEl('netCodeBox').hidden = !(net.active && net.seat === 'j1');
  netEl('netCodeShow').textContent = net.code;
  netEl('netInfo').textContent = !net.active ? ''
    : net.connected ? `Connecté : vous jouez le ${netSeatName(net.seat)}.`
    : net.seat === 'j1' ? 'Envoyez ce code à votre adversaire, puis attendez qu\'il rejoigne :'
    : 'Connexion à la partie…';
}

// « Passer la main ➜ » de la barre du haut : seulement pendant la mise en place ; en partie, le bouton
// est dans la fiche du joueur qui a la main (renderPlayerCard)
function refreshPassButton() {
  netEl('netPassBtn').hidden = !(net.active && net.connected && !netLocked() && phase !== 'jeu');
}

const netError = msg => { netEl('netError').textContent = msg || ''; };

// Envoie l'état complet de la partie à l'adversaire
function netSendState(data) {
  // Secrets de ce poste non révélés : scellés (secrets.js)
  try { net.conn.send({ type: 'state', data: sealGame(data) }); } catch (e) { netError('Envoi impossible : ' + e.message); }
}

function netSend(force = false) {
  if (!net.connected || !net.conn || netLocked()) return;
  const data = serializeGame({ withDate: false });
  const txt = JSON.stringify(data);
  if (!force && txt === net.lastSent) return;
  net.lastSent = txt;
  netSendState(data);
}

function netReceive(msg) {
  if (msg && msg.type === 'melee') { meleeReceive(msg); return; } // choix de mêlée (hors main)
  if (msg && msg.type === 'band') { bandReceive(msg); return; } // bande choisie par l'adversaire (étape Bandes, hors main)
  if (msg && msg.type === 'jet') { jetReceive(msg); return; } // jet de dés simple (lancé par l'un ou l'autre)
  if (msg && msg.type === 'tact') { tactReceive(msg); return; } // jet de tactique (chacun sa colonne)
  if (msg && msg.type === 'preordain') { preordainReceive(msg); return; } // valeurs Preordain de l'adversaire
  if (msg && msg.type === 'degats') { degReceive(msg); return; } // jet de dégâts
  if (msg && msg.type === 'regle') { rulerReceive(msg); return; } // règle « Mesurer » de l'adversaire
  if (msg && msg.type === 'histo') { histoClearReceive(msg); return; } // historique des lancers effacé
  if (msg && msg.type === 'col') { // compteurs de la colonne de l'adversaire (modifiés sans la main)
    if (msg.seat !== net.seat && (msg.seat === 'j1' || msg.seat === 'j2') && phase === 'jeu'
      && msg.col && msg.col.gen === gameGen) applyCol(msg.seat, msg.col);
    return;
  }
  if (!msg || msg.type !== 'state' || !msg.data) return;
  if (pending) cancelMove(); // ne devrait pas arriver : seul le joueur qui a la main joue
  // Ce poste fait foi pour sa propre colonne : on la garde, sauf si la partie a changé
  const mine = phase === 'jeu' && net.seat ? colState(net.seat) : null;
  const myPre = net.seat ? { gen: gameGen, p: preordain[net.seat] } : null; // Preordain : aussi avant la partie
  // Sélection locale (carte affichée) : conservée si la même figurine existe toujours
  const sel = selected ? { i: bases.indexOf(selected), list: selected.list, name: selected.name } : null;
  const focus = cardFocus;
  loadGame(msg.data, { remote: true });
  if (myPre && myPre.gen === gameGen && JSON.stringify(myPre.p) !== JSON.stringify(preordain[net.seat])) { putPreordain(net.seat, myPre.p); preordainChanged(); }
  if (focus && !sel && hasFocusCard(focus)) { cardFocus = focus; renderCardPanel(); renderTracker(); }
  if (sel) {
    const nb = bases[sel.i];
    if (nb && nb.list === sel.list && nb.name === sel.name && !nb.elsewhere && !nb.retire) select(nb);
  }
  net.lastSent = JSON.stringify(serializeGame({ withDate: false }));
  if (mine && phase === 'jeu' && mine.gen === gameGen) applyCol(net.seat, mine);
  refreshNetUi();
}

// Sans la main : envoi des compteurs de sa colonne dès qu'ils changent
function netSendCol() {
  if (!net.connected || !net.conn || !netLocked() || phase !== 'jeu') return;
  const col = colState(net.seat);
  const txt = JSON.stringify(col);
  if (txt === net.lastCol) return;
  net.lastCol = txt;
  netMsg({ type: 'col', seat: net.seat, col: sealCol(col) });
}

function netAttach(conn) {
  net.conn = conn;
  conn.on('open', () => {
    net.connected = true;
    netError('');
    rulerNetReset();
    if (net.seat === 'j1') { tactSend({ force: true }); degSend({ force: true }); } // jets de tactique et de dégâts en cours
    if (net.seat === 'j1') netSend(true); // l'hôte transmet la partie en cours au nouvel arrivant
    else window.trackEvent('en-ligne-rejointe', 'Partie en ligne rejointe');
    if (net.seat === 'j1' && melee) netMsg({ type: 'melee', op: 'start', melee });
    refreshNetUi();
  });
  conn.on('data', netReceive);
  conn.on('close', () => { net.connected = false; net.conn = null; rulerNetReset(); netError('Connexion perdue.'); refreshNetUi(); });
  conn.on('error', e => netError('Erreur de connexion : ' + (e.message || e.type)));
}

function netPeer(id) {
  if (typeof window.Peer !== 'function') {
    netError('Module réseau indisponible (pas d\'accès Internet ?).');
    return null;
  }
  const peer = id ? new window.Peer(id) : new window.Peer();
  peer.on('error', e => {
    const msgs = { 'peer-unavailable': 'Code inconnu : vérifiez-le, ou demandez à l\'hôte de recréer la partie.',
      'unavailable-id': 'Code déjà utilisé, réessayez.', network: 'Réseau indisponible.',
      'server-error': 'Serveur de mise en relation indisponible.' };
    netError(msgs[e.type] || ('Erreur : ' + (e.message || e.type)));
    if (!net.connected) { netQuit(true); }
  });
  return peer;
}

function netHost() {
  netError('');
  const code = 'bushido-' + Math.random().toString(36).slice(2, 6);
  const peer = netPeer(code);
  if (!peer) return;
  Object.assign(net, { peer, seat: 'j1', hand: 'j1', active: true, connected: false, code, lastSent: '' });
  window.trackEvent('en-ligne-creee', 'Partie en ligne créée');
  peer.on('connection', conn => {
    if (net.conn) { conn.on('open', () => conn.close()); return; } // une seule adversaire
    netAttach(conn);
  });
  refreshNetUi();
}

function netJoin() {
  netError('');
  const code = netEl('netCode').value.trim().toLowerCase();
  if (!code) { netError('Saisissez le code reçu de l\'hôte.'); return; }
  const peer = netPeer(null);
  if (!peer) return;
  Object.assign(net, { peer, seat: 'j2', hand: 'j1', active: true, connected: false, code, lastSent: '' });
  peer.on('open', () => netAttach(peer.connect(code, { reliable: true })));
  refreshNetUi();
}

function netQuit(silent = false) {
  try { if (net.conn) net.conn.close(); } catch {}
  try { if (net.peer) net.peer.destroy(); } catch {}
  Object.assign(net, { peer: null, conn: null, seat: null, hand: 'j1', active: false, connected: false, code: '', lastSent: '' });
  rulerNetReset();
  if (!silent) netError('');
  refreshNetUi();
}

// « Passer la main ➜ » : la main passe à l'adversaire (pas pendant un déplacement à valider)
function netPassHand() {
  if (!net.connected || netLocked()) return;
  if (pending) { flashConfirm(); return; }
  net.hand = otherPlayer(net.seat);
  const data = serializeGame({ withDate: false });
  net.lastSent = JSON.stringify(data);
  netSendState(data);
  select(null);
  refreshNetUi();
}

netEl('netBtn').addEventListener('click', e => { e.currentTarget.blur(); refreshNetUi(); openModal(netEl('netModal')); });
netEl('netHost').addEventListener('click', e => { e.currentTarget.blur(); netHost(); });
netEl('netJoin').addEventListener('click', e => { e.currentTarget.blur(); netJoin(); });
netEl('netQuit').addEventListener('click', e => { e.currentTarget.blur(); netQuit(); });
netEl('netPassBtn').addEventListener('click', e => { e.currentTarget.blur(); netPassHand(); });
netEl('netCopy').addEventListener('click', e => {
  e.currentTarget.blur();
  try { navigator.clipboard.writeText(net.code); netError(''); } catch { /* copie manuelle */ }
});
setInterval(() => { netSend(false); netSendCol(); }, NET_TICK);
setInterval(netSendRuler, RULER_TICK); // règle suivie en direct
// Pendant un glisser / une rotation : synchronisation accélérée (mouvement suivi en direct)
const NET_TICK_FAST = 150;
setInterval(() => { if (drag || rot || decorDrag || decorRot) netSend(false); }, NET_TICK_FAST);
