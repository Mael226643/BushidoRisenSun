// Marqueurs d'état et jetons posés sur les figurines : jetons sur le plateau, palette, éditeur.
// Fichier de l'application index.html, chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Marqueurs d'état ---------------------------------------------------------------
// Catalogue : etats.js (window.ETATS : id, nom, nomEn (affiché : la communauté joue en anglais), icone,
// type presence | nombre | valeurs, jeton (pas un état, ex. Virtue),
// rappel). b.etats = { id: true | n | [valeurs] }. Aucune règle appliquée : les joueurs posent et
// retirent les marqueurs. Jetons dessinés à droite de chaque socle sur la table (#stateOverlay,
// taille constante), palette à glisser sous le bandeau de partie, éditeur #stateEditor.
const STATE_DEFS = Array.isArray(window.ETATS) ? window.ETATS : [];
const STATE_BY_ID = Object.fromEntries(STATE_DEFS.map(d => [d.id, d]));
const STATE_MAX = 10; // nombre et valeur maximum d'un marqueur
const clampState = v => Math.max(1, Math.min(STATE_MAX, Math.round(Number(v) || 1)));
const maxOf = d => Math.min(STATE_MAX, Number(d.max) || STATE_MAX); // ex. Blood of Orochi : 2
// Données d'états (sauvegarde, création) → objet propre ; identifiants inconnus ignorés
function normEtats(src) {
  const out = {};
  if (!src || typeof src !== 'object') return out;
  for (const [id, v] of Object.entries(src)) {
    const d = STATE_BY_ID[id];
    if (!d) continue;
    if (d.type === 'presence') { if (v) out[id] = true; }
    else if (d.type === 'nombre') { if (Number(v) > 0) out[id] = Math.min(maxOf(d), clampState(v)); }
    else if (Array.isArray(v)) { const vals = v.filter(x => Number(x) > 0).map(clampState); if (vals.length) out[id] = vals; }
  }
  return out;
}
// États actifs d'un socle, dans l'ordre du catalogue : [[déf, valeur], …]
const stateList = b => STATE_DEFS.filter(d => b.etats && b.etats[d.id] !== undefined).map(d => [d, b.etats[d.id]]);
const sortedVals = v => [...v].sort((a, c) => c - a);
function stateLabel(d, v) {
  if (d.type === 'nombre') return v > 1 ? `${d.icone} ×${v}` : d.icone;
  if (d.type === 'valeurs') return `${d.icone} ${sortedVals(v).join('·')}`;
  return d.icone;
}
function stateDetail(d, v) {
  const head = `${d.icone} ${d.nomEn}`;
  if (d.type === 'nombre') return `${head} — ${v} marqueur${v > 1 ? 's' : ''}`;
  if (d.type === 'valeurs') return `${head} — ${v.length} marqueur${v.length > 1 ? 's' : ''} : ${sortedVals(v).join(', ')}`;
  return head;
}

function statesChanged(b) {
  renderStates();
  renderTracker();
  if (stateEdit) renderStateEditor();
}
// Pose : présence → active ; nombre → +1 ; valeurs → count marqueurs de valeur value
function addState(b, id, { count = 1, value = 1 } = {}) {
  const d = STATE_BY_ID[id];
  if (!b || !d || !colEditable(playerOfList(b.list))) return;
  const cur = b.etats[id];
  if (d.type === 'presence') b.etats[id] = true;
  else if (d.type === 'nombre') b.etats[id] = Math.min(maxOf(d), (cur || 0) + 1);
  else {
    const vals = Array.isArray(cur) ? cur.slice() : [];
    for (let i = 0; i < clampState(count) && vals.length < STATE_MAX * 2; i++) vals.push(clampState(value));
    b.etats[id] = vals;
  }
  statesChanged(b);
}
// Retrait : présence → retirée ; nombre → -1 ; valeurs → la valeur de rang idx (triée), ou toutes
function removeState(b, id, idx = null) {
  const d = STATE_BY_ID[id];
  if (!b || !d || b.etats[id] === undefined || !colEditable(playerOfList(b.list))) return;
  if (d.type === 'nombre' && idx !== 'all') {
    if (b.etats[id] > 1) b.etats[id]--; else delete b.etats[id];
  } else if (d.type === 'valeurs' && idx !== null && idx !== 'all') {
    const vals = sortedVals(b.etats[id]);
    vals.splice(idx, 1);
    if (vals.length) b.etats[id] = vals; else delete b.etats[id];
  } else delete b.etats[id];
  statesChanged(b);
}

// Jetons du plateau : colonne à droite du socle (à l'écran), centrée sur lui
const stateOverlay = document.getElementById('stateOverlay');
const TOK_H = 18, TOK_GAP = 3;
function renderStates() {
  stateOverlay.replaceChildren();
  for (const b of onTable()) {
    const list = stateList(b);
    if (!list.length) continue;
    const c = toScreen(b), off = b.r * view.scale;
    let y = c.y - (list.length * TOK_H + (list.length - 1) * TOK_GAP) / 2;
    for (const [d, v] of list) {
      const g = el('g', { class: 'state-tok', transform: `translate(${c.x + off + 5} ${y})` }, stateOverlay);
      const rect = el('rect', { x: 0, y: 0, height: TOK_H, rx: 9, stroke: b.color }, g);
      const t = el('text', { x: 6, y: TOK_H / 2 + 1, 'dominant-baseline': 'middle' }, g);
      t.textContent = stateLabel(d, v);
      rect.setAttribute('width', Math.max(TOK_H, t.getComputedTextLength() + 12));
      g.addEventListener('pointerdown', e => { e.stopPropagation(); e.preventDefault(); });
      g.addEventListener('click', e => { e.stopPropagation(); hideTooltip(); openStateEditor(b, d.id); });
      g.addEventListener('pointerenter', e => showStateTooltip(d, v, e));
      g.addEventListener('pointermove', e => { if (hovered && hovered.stateTok) moveTooltip(e); });
      g.addEventListener('pointerleave', () => { if (hovered && hovered.stateTok) hideTooltip(); });
      y += TOK_H + TOK_GAP;
    }
  }
}
function showStateTooltip(d, v, e) {
  hovered = { stateTok: true };
  tooltip.textContent = (v === undefined ? `${d.icone} ${d.nomEn}` : stateDetail(d, v)) + (d.rappel ? '\n' + d.rappel : '');
  tooltip.classList.add('visible', 'wrap');
  moveTooltip(e);
}

// Figurine sur la table sous un point écran (relatif au SVG) : la plus proche, socle + 0,2"
function baseAt(p) {
  const w = toWorld(p);
  let best = null, bestD = Infinity;
  for (const b of onTable()) {
    const dist = Math.hypot(b.x - w.x, b.y - w.y);
    if (dist <= b.r + 0.2 && dist < bestD) { best = b; bestD = dist; }
  }
  return best;
}

// ---- Palette (sous le bandeau de partie) : glisser un jeton sur une figurine, ou cliquer pour
// le poser sur la figurine sélectionnée
const STATE_PALETTE_KEY = 'bushido-palette-etats';
const statePaletteEl = document.getElementById('statePalette');
let paletteShown = true;
try { paletteShown = localStorage.getItem(STATE_PALETTE_KEY) !== '0'; } catch { /* stockage indisponible */ }
function fillStatePalette() {
  // Deux lignes : les états, puis les jetons qui ne sont pas des états (Virtue, Ammo…)
  const rowStates = elh('div', { className: 'sp-row' }, [elh('span', { className: 'sp-hint', textContent: 'États',
    title: 'Glisser un marqueur sur une figurine (ou cliquer : figurine sélectionnée)' })]);
  const rowTokens = elh('div', { className: 'sp-row' }, [elh('span', { className: 'sp-hint', textContent: 'Jetons',
    title: 'Jetons qui ne sont pas des états : glisser sur une figurine (ou cliquer : figurine sélectionnée)' })]);
  statePaletteEl.replaceChildren(rowStates, rowTokens);
  for (const d of STATE_DEFS) {
    const chip = elh('button', { className: 'sp-chip', textContent: `${d.icone} ${d.nomEn}` });
    chip.addEventListener('pointerenter', e => {
      const r = svg.getBoundingClientRect();
      showStateTooltip(d, undefined, e);
      tooltip.style.left = (e.clientX - r.left + 10) + 'px';
      tooltip.style.top = '6px';
    });
    chip.addEventListener('pointerleave', () => { if (hovered && hovered.stateTok) hideTooltip(); });
    chip.addEventListener('pointerdown', e => startPaletteDrag(e, d));
    (d.jeton ? rowTokens : rowStates).append(chip);
  }
  document.getElementById('statesBtn').classList.toggle('active', paletteShown);
}
function setPaletteShown(on) {
  paletteShown = on;
  try { localStorage.setItem(STATE_PALETTE_KEY, on ? '1' : '0'); } catch { /* stockage indisponible */ }
  statePaletteEl.hidden = phase !== 'jeu' || !on;
  document.getElementById('statesBtn').classList.toggle('active', on);
  applyView(); // la hauteur du plateau a changé
}
// Pose d'un état sur b depuis la palette : un état à valeurs ouvre l'éditeur (nombre et valeur)
function dropState(b, d) {
  if (d.type === 'valeurs') openStateEditor(b, d.id);
  else addState(b, d.id);
}
function startPaletteDrag(e, d) {
  if (e.button !== 0) return;
  e.preventDefault();
  hideTooltip();
  const mineOnly = b => (b && colEditable(playerOfList(b.list)) ? b : null); // en ligne : ses figurines seulement
  const ghost = elh('div', { className: 'state-ghost', textContent: d.icone });
  let target = null, moved = false;
  const sx = e.clientX, sy = e.clientY;
  const place = ev => { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; };
  const setTarget = b => {
    if (target === b) return;
    if (target) target.g.classList.remove('state-target');
    target = b;
    if (b) b.g.classList.add('state-target');
  };
  const onMove = ev => {
    if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
    if (!moved) { moved = true; document.body.append(ghost); }
    place(ev);
    setTarget(mineOnly(baseAt(screenPoint(ev))));
  };
  const onUp = ev => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    ghost.remove();
    const raw = moved ? baseAt(screenPoint(ev)) : selected; // simple clic : figurine sélectionnée
    const b = mineOnly(raw);
    setTarget(null);
    if (b) dropState(b, d);
    else if (raw) alert('Vous ne pouvez poser des marqueurs que sur vos propres figurines.');
    else if (!moved) alert('Sélectionnez une figurine, ou glissez le jeton sur elle.');
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

// ---- Éditeur d'états d'une figurine ----
const stateEditorEl = document.getElementById('stateEditor');
let stateEdit = null; // { b, focus: id de l'état dont la ligne d'ajout est ouverte, addN, addV }
function openStateEditor(b, focus = null) {
  if (!b) return;
  stateEdit = { b, focus, addN: 1, addV: 1 };
  renderStateEditor();
}
function closeStateEditor() {
  stateEdit = null;
  stateEditorEl.hidden = true;
}
function renderStateEditor() {
  const ed = stateEdit;
  if (!ed || !bases.includes(ed.b)) { closeStateEditor(); return; }
  const b = ed.b;
  const ro = !colEditable(playerOfList(b.list)); // figurine adverse (partie en ligne)
  stateEditorEl.classList.toggle('ro', ro);
  stateEditorEl.style.setProperty('--pc', b.color);
  const rows = [];
  const ids = stateList(b).map(([d]) => d.id);
  if (ed.focus && !ids.includes(ed.focus)) ids.push(ed.focus); // état à valeurs en cours d'ajout
  const num = (val, set) => {
    const sel = elh('select');
    for (let i = 1; i <= STATE_MAX; i++) sel.append(elh('option', { value: i, textContent: i, selected: i === val }));
    sel.addEventListener('change', () => set(Number(sel.value)));
    return sel;
  };
  for (const id of ids) {
    const d = STATE_BY_ID[id], v = b.etats[id];
    const line = elh('div', { className: 'se-line' }, [
      elh('span', { textContent: d.icone }), elh('span', { className: 'se-name', textContent: d.nomEn, title: d.rappel })]);
    const row = elh('div', { className: 'se-row' }, [line]);
    if (d.type === 'presence') {
      line.append(elh('button', { textContent: 'Retirer', onclick: () => removeState(b, id) }));
    } else if (d.type === 'nombre') {
      line.append(elh('button', { textContent: '−', onclick: () => removeState(b, id) }),
        elh('span', { textContent: String(v) }),
        elh('button', { textContent: '+', disabled: v >= maxOf(d), onclick: () => addState(b, id) }),
        elh('button', { textContent: '✕', title: 'Retirer tous les marqueurs', onclick: () => removeState(b, id, 'all') }));
    } else {
      if (v) line.append(elh('button', { textContent: '✕', title: 'Retirer tous les marqueurs', onclick: () => removeState(b, id, 'all') }));
      if (v) row.append(elh('div', { className: 'se-vals' }, sortedVals(v).map((x, i) =>
        elh('span', { className: 'se-val' }, [String(x), elh('button', { textContent: '✕', title: 'Retirer ce marqueur',
          onclick: () => removeState(b, id, i) })]))));
      const n = ed.focus === id ? ed.addN : 1, val = ed.focus === id ? ed.addV : 1;
      row.append(elh('div', { className: 'se-add' }, [
        'Ajouter', num(n, x => { ed.focus = id; ed.addN = x; }), '× valeur', num(val, x => { ed.focus = id; ed.addV = x; }),
        elh('button', { textContent: 'OK', onclick: () => {
          const cnt = ed.focus === id ? ed.addN : 1, value = ed.focus === id ? ed.addV : 1;
          ed.focus = null; ed.addN = 1; ed.addV = 1;
          addState(b, id, { count: cnt, value });
        } })]));
    }
    rows.push(row);
  }
  const pick = elh('select');
  pick.append(elh('option', { value: '', textContent: '＋ Ajouter un marqueur…' }));
  for (const [label, tok] of [['États', false], ['Jetons', true]]) {
    const grp = elh('optgroup', { label });
    for (const d of STATE_DEFS.filter(x => !!x.jeton === tok)) grp.append(elh('option', { value: d.id, textContent: `${d.icone} ${d.nomEn}` }));
    pick.append(grp);
  }
  pick.addEventListener('change', () => {
    const d = STATE_BY_ID[pick.value];
    if (!d) return;
    if (d.type === 'valeurs') { ed.focus = d.id; ed.addN = 1; ed.addV = 1; renderStateEditor(); }
    else addState(b, d.id);
  });
  stateEditorEl.replaceChildren(
    elh('div', { className: 'se-head' }, [elh('span', { textContent: `États — ${b.name || BASE_SIZES[b.sizeMm]}` }),
      elh('button', { textContent: '✕', title: 'Fermer (Échap)', onclick: closeStateEditor })]),
    ...(rows.length ? rows : [elh('div', { className: 'se-empty', textContent: 'Aucun marqueur.' })]),
    ro ? elh('div', { className: 'se-ro', textContent: 'Figurine adverse : lecture seule.' }) : elh('div', { className: 'se-new' }, [pick]));
  stateEditorEl.hidden = false;
  positionStateEditor();
}
// À droite des jetons du socle (ou au centre de la zone si la figurine n'est pas sur la table)
function positionStateEditor() {
  if (!stateEdit || stateEditorEl.hidden) return;
  const b = stateEdit.b, r = svg.getBoundingClientRect();
  const w = stateEditorEl.offsetWidth, h = stateEditorEl.offsetHeight;
  let x = r.width / 2 - w / 2, y = r.height / 2 - h / 2;
  if (onTable().includes(b)) {
    const c = toScreen(b);
    x = c.x + b.r * view.scale + 90;
    y = c.y - 40;
    if (x + w > r.width - 8) x = c.x - b.r * view.scale - w - 12; // pas de place à droite : à gauche
  }
  stateEditorEl.style.left = Math.max(8, Math.min(r.width - w - 8, x)) + 'px';
  stateEditorEl.style.top = Math.max(8, Math.min(r.height - h - 8, y)) + 'px';
}
// Clic ailleurs : fermeture (sauf sur un jeton, une ligne de modèle ou la palette, qui le rouvrent)
document.addEventListener('pointerdown', e => {
  if (!stateEdit) return;
  const t = e.target;
  if (stateEditorEl.contains(t) || statePaletteEl.contains(t) || (t.closest && (t.closest('.state-tok') || t.closest('.mstates')))) return;
  closeStateEditor();
}, true);

// Pixels réservés de chaque côté du plateau pour la carte (largeur minimale 240 + marges)
const CARD_ROOM = 262;
const cardRoom = () => (cardShown && (bases.some(b => cardOfBase(b)) || anyBandCards()) ? CARD_ROOM : 0);
