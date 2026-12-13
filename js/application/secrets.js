// Informations cachées (Ticket 10) : VIM, Flank (tour et bord d'arrivée), notes secrètes libres.
// En ligne seulement (choix de l'utilisateur : rien n'est masqué sur un seul écran) : une information
// non révélée n'est jamais envoyée à l'adversaire — elle part « scellée » (valeur vide + cache: true)
// et ce poste garde la sienne (colState / applyCol, en-ligne.js) ; son propriétaire la révèle quand il
// veut (« Révéler », noté avec le tour) ; le Flank est révélé à l'arrivée de la figurine.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// Notes secrètes de chaque joueur : [{ texte, revele, tour, cache? }] (cache = reçue scellée)
let notesSecretes = { j1: [], j2: [] };
const NOTE_MAX = 300;

// Partie en ligne : les informations cachées le sont vraiment
const secretsOnline = () => net.active && !!net.seat;
// Information du joueur k cachée à ce poste (en ligne, colonne adverse)
const hiddenFor = k => secretsOnline() && net.seat !== k;

function normalizeNotes(a) {
  return (Array.isArray(a) ? a : []).filter(n => n && typeof n === 'object').slice(0, 20).map(n => ({
    texte: String(n.texte || '').slice(0, NOTE_MAX), revele: n.revele === true,
    tour: Number.isFinite(Number(n.tour)) && n.tour !== null ? Number(n.tour) : null, ...(n.cache === true ? { cache: true } : {}) }));
}

// ---- Scellés (avant l'envoi à l'adversaire) ---------------------------------------------------
function sealPlayerInfo(p) {
  if (p && p.vim && !p.vimRevele) { p.vim = ''; p.vimCache = true; }
}
const sealNotes = a => (a || []).map(n => (n.revele || n.cache ? n : { texte: '', revele: false, tour: null, cache: true }));
// Socle sérialisé (s : flankTurn / flankEdge) ou entrée de colonne (fl : { t, e, r })
function sealFlankSocle(s) {
  if (s.elsewhere && !s.flankRevele && (s.flankTurn !== null || s.flankEdge !== null)) {
    s.flankTurn = null; s.flankEdge = null; s.flankCache = true;
  }
}
// État complet sérialisé envoyé par ce poste : ses propres secrets non révélés sont scellés
function sealGame(data) {
  const k = net.seat;
  if (!secretsOnline()) return data;
  const d = JSON.parse(JSON.stringify(data));
  if (d.scenario && d.scenario.joueurs) sealPlayerInfo(d.scenario.joueurs[k]);
  if (d.notesSecretes) d.notesSecretes[k] = sealNotes(d.notesSecretes[k]);
  const list = listOfPlayer(k);
  for (const s of d.socles || []) if (s.liste === list) sealFlankSocle(s);
  return d;
}
// Compteurs de colonne envoyés par ce poste (colState)
function sealCol(c) {
  if (!secretsOnline()) return c;
  const d = JSON.parse(JSON.stringify(c));
  sealPlayerInfo(d.player);
  d.notes = sealNotes(d.notes);
  for (const m of d.models || []) {
    if (m.fl && m.fl.x && !m.fl.r && (m.fl.t !== null || m.fl.e !== null)) m.fl = { x: true, t: null, e: null, r: false, c: true };
  }
  return d;
}
// Flank d'un socle pour colState / applyCol (x = Elsewhere)
const flankOf = b => ({ x: !!b.elsewhere, t: b.flankTurn, e: b.flankEdge, r: !!b.flankRevele, c: !!b.flankCache });
function applyFlankOf(b, fl) {
  if (!fl || typeof fl !== 'object') return;
  b.flankTurn = fl.t ?? null; b.flankEdge = fl.e ?? null; b.flankRevele = fl.r === true; b.flankCache = fl.c === true;
}

// ---- Révélations ----------------------------------------------------------------------------
const tourNow = () => (scen ? scen.tour : null);
function revealVim(k) {
  const pl = scen && scen.players[k];
  if (!pl || !colEditable(k) || !pl.vim) return;
  pl.vimRevele = true; pl.vimTour = tourNow();
  renderTracker();
}
function revealFlank(b) {
  if (!colEditable(playerOfList(b.list))) return;
  b.flankRevele = true;
  renderTracker();
}
function revealNote(k, i) {
  const n = notesSecretes[k][i];
  if (!n || !colEditable(k)) return;
  n.revele = true; n.tour = tourNow();
  renderTracker();
}

// ---- Fiche du joueur : notes secrètes ----------------------------------------------------------
function secretNotesBox(key) {
  const box = elh('div', { className: 'secret-notes' });
  const notes = notesSecretes[key];
  const mine = colEditable(key);
  if (!notes.length && !mine) return box;
  box.append(elh('div', { className: 'sn-title', textContent: '🔒 Notes secrètes',
    title: secretsOnline() ? 'Invisibles pour l\'adversaire tant qu\'elles ne sont pas révélées' : 'Partie sur un seul écran : rien n\'est masqué' }));
  notes.forEach((n, i) => {
    const when = n.revele ? ` (révélée${n.tour ? ' au tour ' + n.tour : ''})` : '';
    if (hiddenFor(key) && !n.revele) { box.append(elh('div', { className: 'sn-row sn-hidden', textContent: '🔒 note cachée' })); return; }
    if (!mine || n.revele) { box.append(elh('div', { className: 'sn-row', textContent: (n.texte || '—') + when })); return; }
    const input = elh('input', { type: 'text', value: n.texte, maxLength: NOTE_MAX, placeholder: 'ex. entrée de Hidden Eyrie, choix secret…' });
    input.addEventListener('input', () => { if (colEditable(key)) n.texte = input.value; });
    box.append(elh('div', { className: 'sn-row' }, [input,
      secretsOnline() ? elh('button', { textContent: 'Révéler', title: 'Montrer cette note à l\'adversaire', onclick: e => { e.currentTarget.blur(); revealNote(key, i); } }) : '',
      elh('button', { textContent: '✕', title: 'Supprimer la note', onclick: e => { e.currentTarget.blur(); notesSecretes[key].splice(i, 1); renderTracker(); } })]));
  });
  if (mine && notes.length < 20) {
    box.append(elh('button', { className: 'sn-add', textContent: '+ Note secrète',
      onclick: e => { e.currentTarget.blur(); notesSecretes[key].push({ texte: '', revele: false, tour: null }); renderTracker(); } }));
  }
  return box;
}
