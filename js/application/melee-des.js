// Mêlée (choix secret des dés d'attaque / défense), fenêtre de lancer de dés et résultat de l'échange.
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Mêlée : choix secret des dés --------------------------------------------------
// « ⚔ Mêlée » ouvre un bloc en haut de la fiche de chaque joueur : figurine engagée (son Melee est
// affiché comme repère), dés d'attaque et de défense, puis « J'ai choisi » (chiffres masqués).
// Quand les deux ont choisi, les choix sont révélés et recopiés dans le simulateur de dés (pools,
// techniques, valeurs Preordain), sans lancer ; « 🎲 Lancer les dés » (bloc ou fenêtre) lance ensuite.
// En ligne : chacun règle son bloc sur son poste (même sans la main) ; les choix passent par des
// messages « melee » ; le joueur qui a la main révèle et lance (sa synchronisation transmet les dés) ;
// l'autre peut demander le lancer (message « roll »).
// Techniques spéciales (techniques.js) : une attaque et une défense spéciales au choix, « Bluff » par
// défaut (aucune) ; révélées avec les dés et recopiées dans la fenêtre de dés. Aucune règle appliquée
// (coût en dés, une seule technique par échange : simple avertissement).
// État éphémère, non enregistré (le simulateur de dés, lui, est enregistré).
// pre : valeur Preordain du joueur placée dans un pool ({ i, v, cible: att | def | advAtt | advDef }, ou null),
// réservée (barrée dans la colonne) dès le choix, appliquée au lancer de la révélation.
// figKata : figurine de l'échange précédent (case Kata gardée si c'est encore elle) ; actif : joueur actif.
let melee = null; // { j1: { fig, att, def, attSpe, defSpe, pre, ready, figKata }, j2: …, revealed, rolled, actif }
const figKey = b => (b ? String(bases.indexOf(b)) : '');
const figOf = k => { const b = k === '' || k == null ? null : bases[Number(k)]; return b && !b.elsewhere && !b.reserve && !b.retire ? b : null; };
const poolOf = b => { const v = parseInt(b && b.stats ? b.stats.melee : '', 10); return Number.isNaN(v) ? null : v; };
const meleeSplit = b => { const n = poolOf(b); return n === null ? { att: 3, def: 2 } : { att: Math.ceil(n / 2), def: Math.floor(n / 2) }; };
const meleeSide = b => ({ fig: figKey(b), ...meleeSplit(b), attSpe: '', defSpe: '', pre: null, ready: false });
const PRE_TARGETS = [['att', 'mon attaque'], ['def', 'ma défense'], ['advAtt', 'l\'attaque adverse'], ['advDef', 'la défense adverse']];
const preTargetLabel = c => (PRE_TARGETS.find(t => t[0] === c) || PRE_TARGETS[0])[1];
// Mêlée terminée sans lancer : les valeurs Preordain réservées par ce poste sont rendues (avant la
// révélation, dans le choix secret ; après, dans les pools de dés pas encore lancés)
function releaseMeleePre() {
  if (!melee || melee.rolled) return;
  if (!melee.revealed) {
    for (const k of ['j1', 'j2']) if (melee[k] && melee[k].pre && colEditable(k)) setPreordainUsed(k, melee[k].pre.i, false);
    return;
  }
  for (const k of ['j1', 'j2']) {
    for (const pool of ['att', 'def']) {
      for (const o of dice[k].pre[pool]) if (colEditable(o.k)) setPreordainUsed(o.k, o.i, false);
      dice[k].pre[pool] = [];
    }
  }
}

// ---- Techniques spéciales ----------------------------------------------------------
const TECHNIQUES = window.TECHNIQUES || { attaques: [], defenses: [] };
const BLUFF = 'Bluff';
const techList = pool => (pool === 'att' ? TECHNIQUES.attaques : TECHNIQUES.defenses) || [];
const techName = v => v || BLUFF;
// Texte d'effet (anglais, comme les cartes) ; vide pour Bluff
function techEffect(pool, nom) {
  const t = nom && techList(pool).find(x => x.nom === nom);
  if (!t) return '';
  return t.effet + (t.degats ? ` Damage: ${t.degats}.` : '');
}
// Liste déroulante (Bluff, techniques communes, exceptionnelles) suivie de la ligne d'effet
function techPicker(pool, value, onChange) {
  const opt = t => elh('option', { value: t.nom, textContent: t.nom });
  const list = techList(pool);
  const sel = elh('select', { className: 'tech-select', title: pool === 'att' ? 'Attaque spéciale (Bluff = aucune)' : 'Défense spéciale (Bluff = aucune)' }, [
    elh('option', { value: '', textContent: BLUFF }),
    ...list.filter(t => !t.exceptionnelle).map(opt),
    elh('optgroup', { label: 'Exceptionnelles' }, list.filter(t => t.exceptionnelle).map(opt)),
  ]);
  if (value && !list.some(t => t.nom === value)) sel.append(elh('option', { value, textContent: value })); // inconnue : gardée
  sel.value = value || '';
  sel.addEventListener('change', () => { sel.blur(); onChange(sel.value); });
  const fx = techEffect(pool, value);
  return [sel, fx ? elh('div', { className: 'tech-effect', textContent: fx }) : ''];
}
const techLabel = pool => (pool === 'att' ? 'Attaque spéciale' : 'Défense spéciale');
const bothTechs = s => !!(s.attSpe && s.defSpe);
const BOTH_TECHS_WARN = 'Une seule technique spéciale par échange (attaque ou défense)';
function netMsg(obj) {
  if (!net.active || !net.connected || !net.conn) return;
  try { net.conn.send(obj); } catch (e) { netError('Envoi impossible : ' + e.message); }
}

function startMelee() {
  if (netLocked()) return;
  if (pending) { flashConfirm(); return; }
  // Figurines pré-choisies : la figurine sélectionnée et l'ennemi à son contact
  const figs = { j1: null, j2: null };
  if (selected && !selected.reserve && !selected.elsewhere && !selected.retire) {
    figs[playerOfList(selected.list)] = selected;
    const o = contactOf(selected);
    if (o && o.list !== selected.list) figs[playerOfList(o.list)] = o;
  }
  releaseMeleePre();
  // Joueur actif : en ligne, celui qui a la main ; sinon celui de la figurine sélectionnée
  const actif = net.active ? net.hand : figs.j2 && figs.j2 === selected ? 'j2' : 'j1';
  melee = { j1: meleeSide(figs.j1), j2: meleeSide(figs.j2), revealed: false, rolled: false, actif };
  netMsg({ type: 'melee', op: 'start', melee });
  renderTracker();
}

function endMelee() {
  if (netLocked()) return;
  releaseMeleePre();
  melee = null;
  netMsg({ type: 'melee', op: 'end' });
  renderTracker();
}

// Nouvel échange : mêmes figurines et mêmes dés proposés, choix à refaire
function meleeAgain() {
  if (netLocked() || !melee) return;
  for (const k of ['j1', 'j2']) Object.assign(melee[k], { ready: false, attSpe: '', defSpe: '', pre: null });
  melee.revealed = false; melee.rolled = false;
  netMsg({ type: 'melee', op: 'again' });
  renderTracker();
}

// Modification du choix d'un joueur (son poste)
function setMeleeChoice(k, patch) {
  if (!melee || !colEditable(k) || melee.revealed) return;
  Object.assign(melee[k], patch);
  netMsg({ type: 'melee', op: 'choice', seat: k, side: melee[k] });
  checkMeleeReveal();
  renderTracker();
}

// Les deux ont choisi : le poste qui a la main (ou l'unique poste) révèle les choix et remplit les pools
// (résultats précédents effacés) ; les dés ne sont pas lancés
function checkMeleeReveal() {
  if (!melee || melee.revealed || !melee.j1.ready || !melee.j2.ready) return;
  if (net.active && netLocked()) return; // l'adversaire (qui a la main) révèle et envoie les pools
  for (const k of ['j1', 'j2']) Object.assign(dice[k], { att: melee[k].att, def: melee[k].def, attSpe: melee[k].attSpe || '', defSpe: melee[k].defSpe || '',
    pre: { att: [], def: [] }, res: { att: [], def: [] },
    bonus: { att: 0, def: 0 }, kata: melee[k].figKata === melee[k].fig && dice[k].kata }); // Kata : gardé avec la même figurine
  for (const k of ['j1', 'j2']) melee[k].figKata = melee[k].fig;
  diceActif = melee.actif || '';
  // Valeurs Preordain choisies : dés fixés dans le pool visé (le sien ou celui de l'adversaire)
  for (const k of ['j1', 'j2']) {
    const p = melee[k].pre;
    if (!p) continue;
    const t = p.cible.startsWith('adv') ? otherPlayer(k) : k, pool = /att$/i.test(p.cible) ? 'att' : 'def';
    dice[t].pre[pool].push({ k, i: p.i, v: p.v });
  }
  melee.revealed = true; melee.rolled = false;
  preMenu = null;
  diceSeq++; // l'adversaire ouvre aussi la fenêtre à l'état reçu
  netMsg({ type: 'melee', op: 'reveal', melee, dice: { j1: dice.j1, j2: dice.j2 }, actif: diceActif });
  renderDice();
  openModal(document.getElementById('diceModal'));
}

// « 🎲 Lancer les dés » après la révélation : par l'un ou l'autre joueur ; en ligne sans la main, la
// demande est envoyée au joueur qui a la main, qui lance et transmet les dés
function meleeRoll() {
  if (!melee || !melee.revealed || melee.rolled) return;
  if (net.active && netLocked()) { netMsg({ type: 'melee', op: 'roll' }); return; }
  melee.rolled = true; // avant rollDice : la fenêtre reprend son bouton « Lancer » ordinaire
  const h = rollDice();
  netMsg({ type: 'melee', op: 'rolled', melee, dice: { j1: dice.j1, j2: dice.j2 }, actif: diceActif, histo: h, hgen: histo.gen });
  renderTracker();
  openModal(document.getElementById('diceModal'));
}
const meleeAwaitingRoll = () => !!(melee && melee.revealed && !melee.rolled);

function meleeReceive(msg) {
  if (msg.op === 'start') { releaseMeleePre(); melee = msg.melee; }
  else if (msg.op === 'end') { releaseMeleePre(); melee = null; }
  else if (msg.op === 'again' && melee) { for (const k of ['j1', 'j2']) Object.assign(melee[k], { ready: false, attSpe: '', defSpe: '', pre: null }); melee.revealed = false; melee.rolled = false; }
  else if (msg.op === 'roll') { if (!netLocked()) meleeRoll(); return; } // demande de l'adversaire sans la main
  else if (msg.op === 'mods') { // bonus / Kata de l'adversaire sans la main (transmis ensuite par l'état complet)
    if (msg.seat !== net.seat && (msg.seat === 'j1' || msg.seat === 'j2')) applyDiceMods(msg.seat, msg);
    return;
  } else if (msg.op === 'choice' && (msg.seat === 'j1' || msg.seat === 'j2')) {
    if (!melee) melee = { j1: meleeSide(null), j2: meleeSide(null), revealed: false };
    if (msg.seat !== net.seat) melee[msg.seat] = msg.side; // jamais le bloc de ce poste
    checkMeleeReveal();
  } else if ((msg.op === 'reveal' || msg.op === 'rolled') && msg.dice) {
    melee = msg.melee;
    for (const k of ['j1', 'j2']) if (msg.dice[k]) dice[k] = normalizeDiceSide(msg.dice[k]);
    diceActif = normalizeActif(msg.actif);
    if (msg.histo) histoReceive(msg.histo, msg.hgen);
    renderDice();
    openModal(document.getElementById('diceModal'));
  }
  renderTracker();
}

function renderMelee() {
  for (const k of ['j1', 'j2']) {
    const box = document.getElementById(k === 'j1' ? 'meleeJ1' : 'meleeJ2');
    box.hidden = !melee || phase !== 'jeu';
    if (box.hidden) { box.replaceChildren(); continue; }
    box.style.setProperty('--pc', alignColor(k));
    const m = melee[k], fig = figOf(m.fig), edit = colEditable(k);
    const kids = [elh('h3', { textContent: `⚔ Mêlée — ${playerName(k)}` })];
    const figName = fig ? (fig.name || BASE_SIZES[fig.sizeMm]) : '—';
    if (melee.revealed) {
      kids.push(elh('div', { className: 'mlrow ' + (melee.rolled ? 'mldone' : 'mlwait'), textContent: melee.rolled ? '🎲 Dés lancés' : 'Choix révélés — dés pas encore lancés' }),
        elh('div', { className: 'mlrow' }, [elh('span', { className: 'lbl', textContent: 'Figurine' }), elh('b', { textContent: figName })]),
        elh('div', { className: 'mlrow' }, [`Attaque `, elh('b', { textContent: m.att }), ` · Défense `, elh('b', { textContent: m.def })]),
        ...['att', 'def'].map(p => elh('div', { className: 'mlrow' }, [`${techLabel(p)} : `, elh('b', { textContent: techName(m[p + 'Spe']) })])),
        m.pre ? elh('div', { className: 'mlrow' }, ['★ Preordain : ', elh('b', { textContent: m.pre.v }), ` → ${preTargetLabel(m.pre.cible)}`]) : '');
    } else if (m.ready) {
      kids.push(elh('div', { className: 'mlrow mldone', textContent: edit ? '✔ Choix fait — en attente de l\'adversaire' : '✔ a choisi' }));
      if (edit) kids.push(elh('div', { className: 'mlrow' }, [elh('button', { textContent: 'Modifier', title: 'Changer son choix (tant que l\'adversaire n\'a pas choisi)',
        onclick: e => { e.currentTarget.blur(); setMeleeChoice(k, { ready: false }); } })]));
      if (melee.j1.ready && melee.j2.ready) kids.push(elh('div', { className: 'mlrow mlwait', textContent: 'Révélation…' }));
    } else if (!edit) {
      kids.push(elh('div', { className: 'mlrow mlwait', textContent: 'en train de choisir…' }));
    } else {
      // Figurine engagée (sur la table) : son Melee sert de repère
      const listKey = listOfPlayer(k);
      const sel = elh('select', { title: 'Figurine engagée dans la mêlée' }, [elh('option', { value: '', textContent: '— figurine —' }),
        ...onTable().filter(b => b.list === listKey).map(b => elh('option', { value: figKey(b), textContent: b.name || BASE_SIZES[b.sizeMm] }))]);
      sel.value = fig ? m.fig : '';
      sel.addEventListener('change', () => { const b = figOf(sel.value); setMeleeChoice(k, { fig: sel.value, ...meleeSplit(b) }); });
      const pool = poolOf(fig);
      kids.push(elh('div', { className: 'mlrow' }, [sel, elh('span', { textContent: pool === null ? 'Melee —' : `Melee ${pool}`, style: 'color: var(--muted)' })]));
      for (const [key, label] of [['att', 'Attaque'], ['def', 'Défense']]) {
        const set = n => setMeleeChoice(k, { [key]: Math.max(0, Math.min(MAX_DICE, n)) });
        kids.push(elh('div', { className: 'mlrow' }, [elh('span', { className: 'lbl', textContent: label }),
          elh('button', { textContent: '−', disabled: m[key] <= 0, onclick: () => set(m[key] - 1) }),
          elh('span', { className: 'val', textContent: m[key] }),
          elh('button', { textContent: '+', disabled: m[key] >= MAX_DICE, onclick: () => set(m[key] + 1) }),
          elh('span', { textContent: 'dés', style: 'color: var(--muted)' })]));
      }
      // Techniques spéciales (choix secret, révélé avec les dés)
      for (const p of ['att', 'def']) {
        const [sel, fx] = techPicker(p, m[p + 'Spe'], v => setMeleeChoice(k, { [p + 'Spe']: v }));
        kids.push(elh('div', { className: 'mlrow' }, [elh('span', { className: 'lbl tech-lbl', textContent: techLabel(p) }), sel]));
        if (fx) kids.push(fx);
      }
      if (bothTechs(m)) kids.push(elh('div', { className: 'mlwarn', textContent: BOTH_TECHS_WARN }));
      // Preordain : une valeur à fixer dans un pool (le sien ou celui de l'adversaire)
      if (canUsePreordain(k) && (m.pre || preordainLeft(k).length)) {
        const vals = [...(m.pre ? [{ i: m.pre.i, v: m.pre.v }] : []), ...preordainLeft(k)];
        const valSel = elh('select', { className: 'pre-select', title: 'Preordain : remplacer un dé par une de vos valeurs notées' }, [
          elh('option', { value: '', textContent: 'aucun' }), ...vals.map(o => elh('option', { value: String(o.i), textContent: `[${o.v}]` }))]);
        valSel.value = m.pre ? String(m.pre.i) : '';
        const cibleSel = elh('select', { className: 'pre-select', title: 'Pool qui reçoit le dé fixé' },
          PRE_TARGETS.map(([v, l]) => elh('option', { value: v, textContent: l })));
        cibleSel.value = m.pre ? m.pre.cible : 'att';
        cibleSel.disabled = !m.pre;
        const apply = () => {
          const old = m.pre, i = valSel.value === '' ? null : Number(valSel.value);
          if (old && old.i !== i) setPreordainUsed(k, old.i, false);
          if (i !== null && (!old || old.i !== i)) setPreordainUsed(k, i, true);
          setMeleeChoice(k, { pre: i === null ? null : { i, v: preordain[k].v[i], cible: cibleSel.value } });
        };
        valSel.addEventListener('change', () => { valSel.blur(); apply(); });
        cibleSel.addEventListener('change', () => { cibleSel.blur(); apply(); });
        kids.push(elh('div', { className: 'mlrow' }, [elh('span', { className: 'lbl tech-lbl', textContent: '★ Preordain' }), valSel, cibleSel]));
      }
      if (pool !== null && m.att + m.def > pool) kids.push(elh('div', { className: 'mlwarn', textContent: `Total ${m.att + m.def} supérieur au Melee (${pool}) : bonus ?` }));
      kids.push(elh('div', { className: 'mlrow' }, [elh('button', { className: 'primary', textContent: '✔ J\'ai choisi', disabled: m.att + m.def === 0,
        title: 'Valider en secret ; les dés sont révélés quand les deux joueurs ont choisi',
        onclick: e => { e.currentTarget.blur(); setMeleeChoice(k, { ready: true }); } })]));
    }
    // Lancer : les deux joueurs (en ligne, celui sans la main envoie la demande)
    if (meleeAwaitingRoll()) kids.push(elh('div', { className: 'mlrow' }, [elh('button', { className: 'primary mlroll', textContent: '🎲 Lancer les dés',
      title: 'Lancer les dés d\'attaque et de défense des deux joueurs (valeurs Preordain fixées)',
      onclick: e => { e.currentTarget.blur(); meleeRoll(); } })]));
    // Actions communes (le joueur qui a la main en ligne)
    const locked = netLocked();
    kids.push(elh('div', { className: 'mlrow' }, [
      melee.rolled ? elh('button', { textContent: '↻ Nouvel échange', disabled: locked, onclick: e => { e.currentTarget.blur(); meleeAgain(); } }) : '',
      elh('button', { textContent: melee.rolled ? 'Terminer' : 'Annuler la mêlée', disabled: locked, onclick: e => { e.currentTarget.blur(); endMelee(); } }),
      melee.revealed ? elh('button', { textContent: '🎲 Voir les dés', onclick: e => { e.currentTarget.blur(); renderDice(); openModal(document.getElementById('diceModal')); } }) : '']));
    box.replaceChildren(...kids);
  }
}

// ---- Simulateur de dés -------------------------------------------------------
// Chaque joueur a un pool d'attaque et un pool de défense (D6). « Lancer » tire tous les dés ;
// on peut ensuite sélectionner des dés (clic) et les relancer. Le résultat de l'échange est calculé sous les dés.
// Pools et résultats enregistrés dans la sauvegarde (des) ; en ligne, ils suivent l'état du joueur qui
// a la main, et chaque lancer / relance (compteur diceSeq) ouvre la fenêtre chez l'adversaire.
const MAX_DICE = 10;
let diceSeq = 0;
let diceRemoteSeen = false; // un état a déjà été reçu de l'adversaire (pas d'ouverture à la connexion)
// pre : valeurs Preordain réservées pour le prochain lancer de chaque pool ([{ k, i, v }], v27) ; dans
// les résultats, un dé Preordain porte pre: true (fixé, ne se relance pas)
// bonus : total des modificateurs de chaque lancer ; kata : les 1 comptent (trait Kata) (v39, Ticket 20)
const newDiceSide = () => ({ att: 3, def: 2, attSpe: '', defSpe: '', pre: { att: [], def: [] }, res: { att: [], def: [] }, bonus: { att: 0, def: 0 }, kata: false });
const dice = { j1: newDiceSide(), j2: newDiceSide() };
// Joueur actif de l'échange (attaque en premier, gagne les dernières égalités) ; '' = pas encore choisi
let diceActif = '';
const normalizeActif = v => (v === 'j1' || v === 'j2' ? v : '');
const actifDe = () => diceActif || (net.active ? net.hand : 'j1');
const BONUS_MAX = 20;
const normalizeBonus = b => Object.fromEntries(['att', 'def'].map(p => [p, Math.max(-BONUS_MAX, Math.min(BONUS_MAX, Math.round(Number(b && b[p])) || 0))]));
let preMenu = null; // pool dont la liste Preordain est ouverte dans la fenêtre ('j1-att'…), sur ce poste
// Côté de dés lu d'une sauvegarde (techniques absentes avant la version 25 : Bluff ; Preordain avant v27)
const normalizeDiceSide = d => ({ ...newDiceSide(), ...d, attSpe: typeof d.attSpe === 'string' ? d.attSpe : '',
  defSpe: typeof d.defSpe === 'string' ? d.defSpe : '',
  pre: { att: normalizePreList(d.pre && d.pre.att), def: normalizePreList(d.pre && d.pre.def) },
  bonus: normalizeBonus(d.bonus), kata: !!d.kata });
const d6 = () => 1 + Math.floor(Math.random() * 6);
const allDice = () => ['j1', 'j2'].flatMap(k => [...dice[k].res.att, ...dice[k].res.def]);

function rollDice() {
  for (const k of ['j1', 'j2']) {
    for (const pool of ['att', 'def']) {
      // Valeurs Preordain réservées : dés fixés à la place d'autant de dés lancés
      const fixed = dice[k].pre[pool].slice(0, dice[k][pool]).map(o => ({ v: o.v, sel: false, rerolled: false, pre: true }));
      dice[k].res[pool] = [...fixed, ...Array.from({ length: dice[k][pool] - fixed.length }, () => ({ v: d6(), sel: false, rerolled: false }))];
      dice[k].pre[pool] = [];
    }
  }
  preMenu = null;
  diceActif = actifDe();
  diceSeq++;
  renderDice();
  return histoMelee(0); // historique (historique-des.js)
}

function rerollSelected() {
  const n = allDice().filter(d => d.sel && !d.pre).length;
  for (const d of allDice()) if (d.sel && !d.pre) { d.v = d6(); d.sel = false; d.rerolled = true; }
  diceSeq++;
  renderDice();
  if (n) histoMelee(n);
}

// ---- Résultat de l'échange (Ticket 20, règle donnée par l'utilisateur) -----------------------
// Lancer : dé le plus haut + 1 par dé de soutien (2 au plus) + bonus ; les 1 sont retirés, sauf avec Kata.
// Plus aucun dé : 0, bonus non compté.
function meleePool(values, bonus, kata) {
  const g = kata ? values : values.filter(v => v > 1);
  const haut = Math.max(0, ...g), soutien = Math.max(0, Math.min(2, g.length - 1));
  return { des: values.length, garde: g.length, haut, soutien, bonus, total: g.length ? haut + soutien + bonus : 0 };
}
// c = { j1: { att: [{ v }], def, bonus, kata }, j2: … } (dés ou entrée de l'historique). Deux comparaisons :
// attaque du joueur actif, puis riposte. Égalité : le plus de dés (attaque + défense, sans les 1), puis le joueur actif.
function meleeBilan(c, actif) {
  const r = {};
  for (const k of ['j1', 'j2']) {
    const p = pool => meleePool(c[k][pool].map(d => d.v), c[k].bonus[pool], c[k].kata);
    r[k] = { att: p('att'), def: p('def') };
    r[k].nb = r[k].att.garde + r[k].def.garde;
  }
  return [actif, otherPlayer(actif)].map(A => {
    const D = otherPlayer(A), a = r[A].att, d = r[D].def;
    if (!a.des) return { A, D, a, d, aucune: true };
    const ecart = a.total - d.total, egal = ecart ? '' : r[A].nb !== r[D].nb ? 'des' : 'actif';
    const reussie = ecart ? ecart > 0 : egal === 'des' ? r[A].nb > r[D].nb : A === actif;
    return { A, D, a, d, ecart: Math.abs(ecart), egal, nbA: r[A].nb, nbD: r[D].nb, reussie };
  });
}
function meleePoolTexte(p) {
  if (!p.garde) return `0 (${p.des ? 'que des 1' : 'aucun dé'})`;
  const parts = [String(p.haut)];
  if (p.soutien) parts.push(`+ ${p.soutien} soutien`);
  if (p.bonus) parts.push(`${p.bonus > 0 ? '+' : '−'} ${Math.abs(p.bonus)} bonus`);
  return parts.length > 1 ? `${p.total} (${parts.join(' ')})` : String(p.total);
}
const meleeCalcul = x => `attaque ${meleePoolTexte(x.a)} contre défense ${meleePoolTexte(x.d)}`;
function meleeIssue(x) {
  const egal = x.egal === 'des' ? ` · égalité : ${x.nbA} dé${x.nbA > 1 ? 's' : ''} contre ${x.nbD}`
    : x.egal === 'actif' ? ' · égalité, même nombre de dés : le joueur actif l\'emporte' : '';
  return (x.reussie ? `✔ Attaque réussie, SL ${x.ecart}` : `🛡 Défense réussie${x.ecart ? `, écart ${x.ecart}` : ''}`) + egal;
}
// Résultat affiché quand tous les dés demandés ont été lancés
const diceComplet = () => allDice().length > 0 && ['j1', 'j2'].every(k => ['att', 'def'].every(p => dice[k].res[p].length === dice[k][p]));
const diceBilan = () => (diceComplet() ? meleeBilan(Object.fromEntries(['j1', 'j2'].map(k => [k, { ...dice[k].res, bonus: dice[k].bonus, kata: dice[k].kata }])), actifDe()) : null);

// Bonus et Kata : chaque joueur les siens, avant ou après les dés ; en ligne, même sans la main (message « mods »)
function applyDiceMods(k, m) {
  if (m.bonus) dice[k].bonus = normalizeBonus(m.bonus);
  if (typeof m.kata === 'boolean') dice[k].kata = m.kata;
  if (!netLocked()) histoMeleeMaj();
  if (!document.getElementById('diceModal').hidden) renderDice();
}
function setDiceMods(k, m) {
  if (!colEditable(k)) return;
  applyDiceMods(k, m);
  if (netLocked()) netMsg({ type: 'melee', op: 'mods', seat: k, bonus: dice[k].bonus, kata: dice[k].kata });
}
function setDiceActif(k) {
  if (netLocked()) return;
  diceActif = k;
  if (melee) melee.actif = k;
  histoMeleeMaj();
  renderDice();
}
function bonusRow(k, pool) {
  const v = dice[k].bonus[pool], mine = colEditable(k);
  const set = n => setDiceMods(k, { bonus: { ...dice[k].bonus, [pool]: n } });
  return elh('div', { className: 'bonus-row', title: 'Total des bonus et malus de ce lancer (compté s\'il reste au moins un dé)' }, [elh('span', { className: 'lbl', textContent: 'Bonus' }),
    elh('button', { textContent: '−', disabled: !mine || v <= -BONUS_MAX, onclick: () => set(v - 1) }),
    elh('span', { className: 'val', textContent: signed(v) }),
    elh('button', { textContent: '+', disabled: !mine || v >= BONUS_MAX, onclick: () => set(v + 1) })]);
}
function kataBox(k) {
  const box = elh('input', { type: 'checkbox', checked: dice[k].kata, disabled: !colEditable(k) });
  box.addEventListener('change', () => { box.blur(); setDiceMods(k, { kata: box.checked }); });
  return elh('label', { className: 'kata-box', title: 'Trait Kata : les 1 ne sont pas retirés (dé le plus haut, soutien, nombre de dés en cas d\'égalité)' }, [box, ' Kata']);
}
// Bloc sous les dés : joueur actif, puis l'attaque et la riposte
function renderDiceResult() {
  const sel = elh('select', { id: 'diceActif', disabled: netLocked(), title: 'Attaque en premier et gagne les dernières égalités' },
    ['j1', 'j2'].map(k => elh('option', { value: k, textContent: playerName(k) })));
  sel.value = actifDe();
  sel.addEventListener('change', () => { sel.blur(); setDiceActif(sel.value); });
  const who = k => { const b = elh('b', { textContent: playerName(k) }); b.style.color = alignColor(k); return b; };
  const rows = (diceBilan() || []).map((x, i) => {
    const head = elh('div', { className: 'mr-head' }, [i ? 'Riposte de ' : 'Attaque de ', who(x.A), ' contre ', who(x.D)]);
    if (x.aucune) return elh('div', { className: 'mr-row' }, [head, elh('div', { className: 'mr-none', textContent: 'Pas d\'attaque (aucun dé d\'attaque)' })]);
    // Technique spéciale du vainqueur, s'il avait au moins un dé dans ce lancer
    const pool = x.reussie ? 'att' : 'def', nom = (x.reussie ? x.a : x.d).des ? dice[x.reussie ? x.A : x.D][pool + 'Spe'] : '';
    return elh('div', { className: 'mr-row' }, [head,
      elh('div', { className: 'mr-calc', textContent: meleeCalcul(x) }),
      elh('div', { className: 'mr-issue' + (x.reussie ? ' ok' : '') }, [elh('span', { textContent: meleeIssue(x) }),
        x.reussie && phase === 'jeu' ? elh('button', { className: 'mr-deg', textContent: `💥 Dégâts (SL ${x.ecart})`, title: 'Nouveau jet de dégâts avec ce niveau de succès',
          onclick: e => { e.currentTarget.blur(); degDeMelee(x.A, x.ecart); } }) : '']),
      nom ? elh('div', { className: 'mr-tech', title: techEffect(pool, nom) }, [`${techLabel(pool)} : `, elh('b', { textContent: nom })]) : '']);
  });
  document.getElementById('diceResult').replaceChildren(
    elh('div', { className: 'mr-actif' }, [elh('label', { htmlFor: 'diceActif', textContent: 'Joueur actif :' }), ' ', sel]), ...rows);
}

function renderDice() {
  const cols = ['j1', 'j2'].map(k => {
    const col = elh('div', { className: 'dice-col' }, [elh('div', { className: 'pname' }, [playerName(k), kataBox(k)])]);
    col.style.setProperty('--pc', alignColor(k));
    for (const [pool, label] of [['att', 'Attaque'], ['def', 'Défense']]) {
      // Changer le nombre de dés efface les résultats de ce pool
      // (jamais moins de dés que de valeurs Preordain réservées dans ce pool)
      const pre = dice[k].pre[pool];
      const setCount = n => { dice[k][pool] = Math.max(pre.length, Math.min(MAX_DICE, n)); dice[k].res[pool] = []; renderDice(); };
      const res = dice[k].res[pool];
      const row = elh('div', { className: 'dice-row lockable' }, res.length ? res.map(d => elh('button', {
        className: 'die' + (d.sel ? ' sel' : '') + (d.rerolled ? ' rerolled' : '') + (d.pre ? ' pre' : ''), textContent: d.v,
        title: d.pre ? 'Preordain : valeur fixée, ne se relance pas' : d.sel ? 'Sélectionné pour la relance' : 'Cliquer pour sélectionner',
        onclick: e => { e.currentTarget.blur(); if (d.pre) return; d.sel = !d.sel; renderDice(); },
      })) : [elh('span', { className: 'dice-empty', textContent: dice[k][pool] ? 'pas encore lancé' : 'aucun dé' })]);
      // Preordain : valeurs réservées pour le prochain lancer de ce pool (clic = annuler), et choix d'une valeur
      const mkey = `${k}-${pool}`;
      const owners = ['j1', 'j2'].filter(o => canUsePreordain(o) && preordainLeft(o).length);
      const preLine = elh('div', { className: 'pre-line lockable' }, [
        ...pre.map((o, j) => preChip(o.v, false, { className: 'pre-chip held', disabled: !canUsePreordain(o.k),
          title: `Preordain de ${playerName(o.k)} : dé fixé au prochain lancer (cliquer pour annuler)`,
          onclick: e => { e.currentTarget.blur(); if (setPreordainUsed(o.k, o.i, false)) { pre.splice(j, 1); renderDice(); } } })),
        ...(preMenu === mkey ? owners.flatMap(o => preordainLeft(o).map(x => preChip(x.v, false, {
          disabled: pre.length >= dice[k][pool], title: `Fixer un dé de ce pool à ${x.v} (Preordain de ${playerName(o)})`,
          onclick: e => { e.currentTarget.blur(); if (pre.length < dice[k][pool] && setPreordainUsed(o, x.i, true)) { pre.push({ k: o, i: x.i, v: x.v }); preMenu = null; renderDice(); } } }))) : []),
      ]);
      col.append(elh('div', { className: 'dice-pool' }, [
        elh('div', { className: 'ptitle lockable' }, [
          elh('span', { className: 'lbl', textContent: label }),
          elh('button', { textContent: '−', disabled: dice[k][pool] <= 0, onclick: () => setCount(dice[k][pool] - 1) }),
          elh('span', { className: 'val', textContent: dice[k][pool] }),
          elh('button', { textContent: '+', disabled: dice[k][pool] >= MAX_DICE, onclick: () => setCount(dice[k][pool] + 1) }),
          elh('span', { textContent: 'dés', style: 'color: var(--muted)' }),
          owners.length ? elh('button', { className: 'pre-btn' + (preMenu === mkey ? ' on' : ''), textContent: '★ Preordain',
            disabled: !dice[k][pool], title: 'Remplacer un dé de ce pool par une valeur Preordain (avant le lancer)',
            onclick: e => { e.currentTarget.blur(); preMenu = preMenu === mkey ? null : mkey; renderDice(); } }) : '',
        ]),
        pre.length || preMenu === mkey ? preLine : '',
        row,
        bonusRow(k, pool),
        // Technique spéciale de ce pool (Bluff par défaut) ; la changer n'efface pas les dés
        elh('div', { className: 'tech-row lockable' }, [elh('span', { className: 'lbl', textContent: techLabel(pool) }),
          ...techPicker(pool, dice[k][pool + 'Spe'], v => { dice[k][pool + 'Spe'] = v; histoMeleeMaj(); renderDice(); })]),
      ]));
    }
    if (bothTechs(dice[k])) col.append(elh('div', { className: 'mlwarn', textContent: BOTH_TECHS_WARN }));
    return col;
  });
  document.getElementById('diceCols').replaceChildren(...cols);
  renderDiceResult();
  document.getElementById('dicePre').replaceChildren(preordainHint());
  const nSel = allDice().filter(d => d.sel).length;
  const reroll = document.getElementById('diceReroll');
  reroll.disabled = nSel === 0;
  reroll.textContent = `↻ Relancer la sélection${nSel ? ` (${nSel})` : ''}`;
  // Mêlée révélée, pas encore lancée : « Lancer » est le lancer de la mêlée, permis aux deux joueurs
  const roll = document.getElementById('diceRoll'), wait = meleeAwaitingRoll();
  roll.classList.toggle('lockable', !wait);
  roll.textContent = wait ? '🎲 Lancer les dés de la mêlée' : '🎲 Lancer';
}

document.getElementById('diceRoll').addEventListener('click', e => { e.currentTarget.blur(); if (meleeAwaitingRoll()) meleeRoll(); else rollDice(); });
document.getElementById('diceReroll').addEventListener('click', e => { e.currentTarget.blur(); rerollSelected(); });
document.getElementById('diceClear').addEventListener('click', e => {
  e.currentTarget.blur();
  for (const k of ['j1', 'j2']) Object.assign(dice[k], { res: { att: [], def: [] }, bonus: { att: 0, def: 0 }, kata: false });
  if (!melee) diceActif = '';
  renderDice();
});
