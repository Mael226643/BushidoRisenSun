// Colonne de chaque joueur : fiche (Pass Tokens, SP, VP…), liste des modèles, cartes de la bande ;
// colonne modifiable sans la main en ligne (colState / applyCol).
// Fichier de l'application (index.html), chargé par une balise <script> (voir l'ordre dans index.html) :
// tous les fichiers js/application/ partagent les mêmes noms (constantes, fonctions, état).
'use strict';

// ---- Colonne de chaque joueur (partie en ligne) ----
// Chaque joueur modifie sa colonne (compteurs) même sans la main, jamais celle de l'adversaire ;
// les actions qui touchent au plateau restent réservées au joueur qui a la main. Hors ligne : tout.
const colEditable = k => !net.active || net.seat === k;
const boardActOk = k => !netLocked() && colEditable(k);
// Identifiant de la partie en cours : change à chaque Nouvelle partie / Chargement / remise à zéro
// des SP par l'adversaire, pour ne pas réappliquer une colonne périmée
const newGen = () => Math.random().toString(36).slice(2, 8);
let gameGen = newGen();
// Compteurs de la colonne k (copie)
function colState(k) {
  return JSON.parse(JSON.stringify({
    gen: gameGen,
    models: bases.filter(b => b.list === listOfPlayer(k)).map(b => ({ vie: b.vie, ki: b.ki, act: b.act, etats: b.etats, ajouts: b.equipAjout })),
    passTokens: passTokens[k], events: eventsPlayed[k], kiCommun: kiCommun[k] || {}, preordain: preordain[k],
    notes: notesSecretes[k],
    player: scen ? scen.players[k] : null,
  }));
}
// Applique les compteurs d'une colonne (mêmes figurines dans le même ordre, sinon rien)
function applyCol(k, c) {
  const mine = bases.filter(b => b.list === listOfPlayer(k));
  if (!c || !Array.isArray(c.models) || c.models.length !== mine.length) return false;
  const clamp = (v, max) => Math.max(0, Math.min(max, Number(v) || 0));
  mine.forEach((b, i) => {
    const m = c.models[i] || {};
    b.vie = clamp(m.vie, b.vieMax); b.ki = clamp(m.ki, b.kiMax); b.act = clamp(m.act, ACT_LIMIT);
    b.etats = normEtats(m.etats);
    if (Array.isArray(m.ajouts)) b.equipAjout = normEquipAjout(m.ajouts); // équipements ajoutés en partie
    b.g.classList.toggle('ko', b.vie === 0);
    drawActivations(b);
  });
  passTokens[k] = clamp(c.passTokens, PASS_MAX);
  eventsPlayed[k] = Array.isArray(c.events) ? c.events.map(Number) : [];
  kiCommun[k] = { ...(c.kiCommun || {}) };
  if ('preordain' in c) preordain[k] = normalizePreordain(c.preordain);
  if ('notes' in c) notesSecretes[k] = normalizeNotes(c.notes);
  if (scen && c.player && scen.players[k]) Object.assign(scen.players[k], c.player);
  scheduleNames();
  renderStates();
  renderTracker();
  if (stateEdit) renderStateEditor();
  return true;
}

// Cartes du constructeur sous la liste des modèles : thème, Events, communales (pour information)
// et terrains de bande (Poser / Retirer)
// Nom de carte : bouton qui affiche la carte (ou simple texte si la carte est introuvable)
function cardLink(key, kind, idx, text, extraClass = '') {
  const f = { key, kind, idx };
  if (!hasFocusCard(f)) return elh('span', { className: extraClass, textContent: text });
  return elh('button', { className: `cardlink ${extraClass}` + (sameFocus(cardFocus, f) ? ' on' : ''), textContent: text,
    title: 'Afficher la carte', onclick: e => { e.currentTarget.blur(); showCardFocus(f); } });
}

// Haut de la colonne (au-dessus des figurines) : faction · thème, puis les cartes communales et
// leur réserve de Ki (à portée de main pendant la partie)
function bandTopList(key) {
  const band = bandOf(key);
  const box = elh('div', { className: 'bandcards bandtop' });
  if (!band) return box;
  if (band.theme || band.faction) {
    const info = elh('div', { className: 'bcinfo' }, [band.faction || '']);
    if (band.theme) info.append(band.faction ? ' · Thème : ' : 'Thème : ', cardLink(key, 'theme', 0, band.theme));
    box.append(info);
  }
  if (band.communales.length) {
    box.append(elh('h3', { textContent: 'Cartes communales' }));
    band.communales.forEach((n, i) => {
      // Réserve de Ki commune de la carte (Ki des modèles de la communauté)
      const v = (kiCommun[key] || {})[n] || 0;
      const set = d => { if (!colEditable(key)) return; kiCommun[key] = { ...(kiCommun[key] || {}), [n]: Math.max(0, v + d) }; renderTracker(); };
      box.append(elh('div', { className: 'bcrow', title: 'Ki de la réserve commune de la carte' }, [
        cardLink(key, 'communale', i, n, 'bcname'),
        elh('button', { textContent: '−', disabled: v <= 0, onclick: () => set(-1) }),
        elh('span', { className: 'bccost', textContent: `Ki ${v}` }),
        elh('button', { textContent: '+', onclick: () => set(1) })]));
    });
  }
  return box;
}

function bandCardsList(key) {
  const band = bandOf(key);
  const box = elh('div', { className: 'bandcards' });
  if (!band) return box;
  if (band.terrains.length) {
    box.append(elh('h3', { textContent: 'Terrains de bande' }));
    band.terrains.forEach((t, i) => {
      const onTable = decors.find(d => d.bande && d.owner === key && d.bandIdx === i && !d.reserve);
      const btn = onTable
        ? elh('button', { className: 'board-act', textContent: 'Retirer', title: t.auDeploiement ? 'Remettre ce terrain dans la réserve' : 'Retirer ce terrain de la table',
          onclick: e => {
            e.currentTarget.blur(); if (!boardActOk(key)) return; if (pending) { flashConfirm(); return; }
            if (t.auDeploiement) { onTable.reserve = true; onTable.fixe = false; applyDecorLock(); layoutReserve(); } else removeDecor(onTable);
            renderTracker(); renderMeasure();
          } })
        : elh('button', { className: 'board-act', textContent: 'Poser', title: 'Poser ce terrain au centre de la vue',
          onclick: e => { e.currentTarget.blur(); if (boardActOk(key)) placeBandTerrain(key, i); } });
      // Conditions de pose de la carte non respectées sur la table (avertissement, Ticket 9)
      const issues = onTable ? bandTerrainIssues(onTable) : [];
      const pose = window.TerrainRegles.regles(t.texte).map(window.TerrainRegles.libelle);
      box.append(elh('div', { className: 'bcrow', title: `${t.nom} ${decorTraits(t)} — ${decorDims(t)}${pose.length ? '\nPose : ' + pose.join(', ') : ''}${t.texte ? '\n' + t.texte : ''}` },
        [cardLink(key, 'terrain', i, t.nom, 'bcname'),
          issues.length ? elh('span', { className: 'bcwarn', textContent: '⚠', title: 'Pose : ' + issues.join(', ') }) : null, btn].filter(Boolean)));
    });
  }
  if (band.invocations.length) {
    const listKey = listOfPlayer(key);
    box.append(elh('h3', { textContent: 'Invocations' }));
    band.invocations.forEach((inv, i) => {
      // Sur la table / maximum ; « Poser » sort la prochaine figurine de la réserve « Invocations »
      const mine = bases.filter(b => b.list === listKey && b.invoque && b.invIdx === i);
      const n = mine.filter(b => !b.reserve).length, waiting = mine.some(b => b.reserve);
      box.append(elh('div', { className: 'bcrow', title: `${inv.nom} (${inv.carte}) — socle ${inv.taille} mm · Mv ${inv.deplacement} · PV ${inv.vie} · Ki ${inv.ki}` }, [
        elh('span', { className: 'bcname', textContent: inv.nom }),
        elh('span', { className: 'bccost', textContent: `${n}/${inv.max}`, title: 'Figurines invoquées sur la table / nombre de la bande' }),
        elh('button', { className: 'board-act', textContent: 'Poser', disabled: !waiting && mine.length >= inv.max,
          title: 'Invoquer : poser la figurine au centre de la vue (ou la glisser depuis la réserve « Invocations »)',
          onclick: e => { e.currentTarget.blur(); if (boardActOk(key)) summonBase(key, i); } })]));
    });
  }
  if (band.evenements.length) {
    box.append(elh('h3', { textContent: 'Events' }));
    band.evenements.forEach((ev, i) => {
      // Case « joué » (pour mémoire, aucun effet)
      const played = eventsPlayed[key].includes(i);
      const cb = elh('input', { type: 'checkbox', checked: played, title: 'Event joué' });
      cb.addEventListener('change', () => {
        if (!colEditable(key)) { cb.checked = played; return; }
        eventsPlayed[key] = cb.checked ? [...new Set([...eventsPlayed[key], i])] : eventsPlayed[key].filter(x => x !== i);
        renderTracker();
      });
      box.append(elh('div', { className: 'bcrow' + (played ? ' played' : ''), title: ev.texte || ev.nom },
        [cb, cardLink(key, 'evenement', i, ev.nom, 'bcname'), elh('span', { className: 'bccost', textContent: (Number.isFinite(ev.x) ? `X = ${ev.x} · ` : '') + (ev.cout ?? '') })]));
      if (i === preordainIdx(key)) box.append(preordainRow(key));
    });
  }
  return box;
}

// Fiche d'un joueur (panneau latéral de son côté)
function renderPlayerCard(key, container, def) {
  const card = elh('div', { className: 'pcard' });
  card.style.setProperty('--pc', alignColor(key));
  card.append(elh('div', { className: 'pname', textContent: playerName(key) }));
  // En ligne : « ✋ A la main » dans la colonne du joueur qui a la main, avec « Passer la main ➜ » dans la
  // sienne (même action que le bouton de la barre du haut, masqué en partie)
  if (net.active && net.connected && net.hand === key) {
    card.append(elh('div', { className: 'hand-row' }, [
      elh('span', { className: 'hand-badge', textContent: '✋ A la main' }),
      key === net.seat ? elh('button', { className: 'net-pass', textContent: 'Passer la main ➜',
        title: `Donner la main à ${playerName(otherPlayer(key))}`, onclick: e => { e.currentTarget.blur(); netPassHand(); } }) : '',
    ]));
  }
  container.classList.toggle('col-ro', !colEditable(key)); // en ligne : colonne adverse en lecture seule
  container.replaceChildren(card, bandTopList(key), modelList(key), bandCardsList(key));
  // Pass Tokens du joueur (aussi en partie libre) : simple compteur, géré par les joueurs
  const pt = passTokens[key];
  const setPt = n => { if (!colEditable(key)) return; passTokens[key] = Math.max(0, Math.min(PASS_MAX, n)); renderTracker(); };
  card.append(elh('div', { className: 'counter pass-tokens', title: 'Pass Tokens : nombre calculé en Starting Phase, défaussés en End Phase (à régler par les joueurs)' }, [
    elh('span', { className: 'lbl', textContent: 'Pass Tokens' }),
    elh('button', { textContent: '−', disabled: pt <= 0, onclick: () => setPt(pt - 1) }),
    elh('span', { className: 'val', textContent: pt }),
    elh('button', { textContent: '+', disabled: pt >= PASS_MAX, onclick: () => setPt(pt + 1) }),
    elh('span', { className: 'pt-discs', textContent: '●'.repeat(pt) }),
    pt ? elh('button', { textContent: '✕', title: 'Défausser tous les Pass Tokens', onclick: () => setPt(0) }) : '',
  ]));
  if (phase === 'jeu') card.append(secretNotesBox(key)); // notes secrètes (Ticket 10)
  if (!def) { card.append(elh('div', { textContent: 'Partie libre', style: 'color: var(--muted)' })); return; }
  const pl = scen.players[key];
  const counter = (label, value, onMinus, onPlus, extra = []) => elh('div', { className: 'counter' }, [
    elh('span', { className: 'lbl', textContent: label }),
    elh('button', { textContent: '−', onclick: onMinus }),
    elh('span', { className: 'val', textContent: value }),
    elh('button', { textContent: '+', onclick: onPlus }), ...extra,
  ]);
  const upd = fn => () => { if (!colEditable(key)) return; fn(); renderTracker(); };
  // SP : boutons rapides selon l'alignement (Friendly 1, Neutral 2, Enemy 3)
  card.append(counter('SP', pl.sp, upd(() => { pl.sp = Math.max(0, pl.sp - 1); }), upd(() => { pl.sp++; }),
    [2, 3].map(n => elh('button', { textContent: `+${n}`, title: n === 2 ? 'Neutral' : 'Enemy',
      onclick: upd(() => { pl.sp += n; }) }))));
  card.append(counter('VP', pl.vp, upd(() => { pl.vp = Math.max(0, pl.vp - 1); }),
    upd(() => { pl.vp = Math.min(3, pl.vp + 1); })));
  if (def.prieres) {
    card.append(counter('Prières', `${pl.prieres}/${def.prieres}`,
      upd(() => { pl.prieres = Math.max(0, pl.prieres - 1); }),
      upd(() => { pl.prieres = Math.min(def.prieres, pl.prieres + 1); })));
  }
  if (def.objectifs.length) {
    const n = scenarioObjectives().filter(d => d.align === key).length;
    card.append(elh('div', { className: 'counter' }, [
      elh('span', { className: 'lbl', textContent: 'Objectifs' }),
      elh('span', { className: 'val', textContent: n }),
      elh('span', { textContent: 'Friendly', style: 'color: var(--muted)' })]));
  }
  if (def.vim) {
    // En ligne : VIM secret tant qu'il n'est pas révélé (« 🔒 caché » chez l'adversaire)
    const when = pl.vimRevele ? ` (révélé${pl.vimTour ? ' au tour ' + pl.vimTour : ''})` : '';
    if (hiddenFor(key) || pl.vimRevele) {
      const txt = pl.vimRevele ? (pl.vim || '—') + when : pl.vimCache ? '🔒 caché' : '— (pas encore choisi)';
      card.append(elh('div', { className: 'counter' }, [elh('span', { className: 'lbl', textContent: 'VIM' }),
        elh('span', { className: 'vim-shown' + (pl.vimRevele ? '' : ' sn-hidden'), textContent: txt })]));
      return;
    }
    const input = elh('input', { type: 'text', value: pl.vim, placeholder: secretsOnline() ? 'Nom du VIM (secret)' : 'Nom du VIM' });
    // Figurines éligibles (bande du constructeur) proposées dans la liste
    const vims = (bandOf(key)?.modeles || []).filter(m => m.vim).map(m => m.nom);
    if (vims.length) {
      const dl = elh('datalist', { id: `vimList-${key}` }, vims.map(n => elh('option', { value: n })));
      input.setAttribute('list', dl.id);
      input.title = 'Éligibles : ' + vims.join(', ');
      card.append(dl);
    }
    input.disabled = !colEditable(key);
    input.addEventListener('input', () => { if (colEditable(key)) pl.vim = input.value; });
    const reveal = secretsOnline() && colEditable(key) ? elh('button', { textContent: 'Révéler', title: 'Montrer le VIM à l\'adversaire (il reste caché jusque-là)',
      onclick: e => { e.currentTarget.blur(); revealVim(key); } }) : '';
    card.append(elh('div', { className: 'counter' }, [elh('span', { className: 'lbl', textContent: secretsOnline() ? 'VIM 🔒' : 'VIM' }), input, reveal]));
  }
}

// Fenêtre « Scénario » : fiche, conditions de VP, notes, objectifs et zones. Ouvrable par les deux
// joueurs, même sans la main (bandeau de partie, ou bouton du panneau pendant la mise en place) ;
// pendant la mise en place : fiche et conditions de VP seulement
function renderScenarioDetails(def) {
  if (!def) { closeModal(document.getElementById('scenarioModal')); return; }
  const setup = phase !== 'jeu';
  document.getElementById('scenarioModalTitle').textContent = `${def.nom} — ${def.niveau}`;
  document.getElementById('scenarioInfo').replaceChildren(...scenarioSheet(def));
  document.getElementById('vpList').replaceChildren(...def.vp.map(v => {
    const when = v.tour === 'dernier' ? 'fin du dernier tour' : `fin du tour ${v.tour}`;
    const done = gameOver() || (typeof v.tour === 'number' && v.tour < scen.tour);
    return elh('li', { textContent: `${v.texte}, ${when}`, className: setup ? '' : vpDue(def, v) ? 'due' : done ? 'done' : '' });
  }));
  document.getElementById('turnNotes').replaceChildren(...(setup ? [] : scen.notes.map(n => elh('div', { textContent: n }))));
  if (setup) {
    document.getElementById('objSection').hidden = true;
    document.getElementById('zoneSection').hidden = true;
    return;
  }

  // Objectifs : alignement (Influence) et retrait (Decreasing)
  const objs = scenarioObjectives();
  document.getElementById('objSection').hidden = !def.objectifs.length;
  const alignSelect = (value, onChange) => {
    const s = elh('select');
    for (const a of ['j1', 'neutre', 'j2']) {
      s.append(elh('option', { value: a, textContent: a === 'neutre' ? 'Neutral' : playerName(a), selected: a === value }));
    }
    s.addEventListener('change', () => { onChange(s.value); s.blur(); });
    return s;
  };
  document.getElementById('objList').replaceChildren(...(objs.length ? objs.map(d => {
    const dot = elh('span', { className: 'dot' });
    dot.style.background = alignColor(d.align);
    const row = elh('div', { className: 'orow' }, [dot, elh('span', { className: 'oname', textContent: d.nom }),
      alignSelect(d.align, a => { d.align = a; refreshAlignments(); renderTracker(); })]);
    if (def.decreasing) row.append(elh('button', { textContent: '✕', title: 'Retirer (Decreasing)',
      onclick: () => { if (confirm(`Retirer ${d.nom} ?`)) { removeDecor(d); refreshAlignments(); renderTracker(); renderMeasure(); } } }));
    return row;
  }) : [elh('div', { textContent: 'Aucun objectif restant.', style: 'color: var(--muted)' })]));

  // Zones : alignement (fixe, ou suit l'objectif central)
  document.getElementById('zoneSection').hidden = !scenarioZones.length;
  document.getElementById('zoneList').replaceChildren(...scenarioZones.map((z, i) => {
    const dot = elh('span', { className: 'dot' });
    dot.style.background = alignColor(z.align);
    const name = elh('span', { className: 'oname', textContent: `Zone ${i + 1} (${z.diametre}")` });
    const ctl = z.suit !== undefined
      ? elh('span', { textContent: `suit l'objectif ${z.suit + 1}`, style: 'color: var(--muted)' })
      : alignSelect(z.align, a => { z.align = a; refreshAlignments(); renderTracker(); });
    return elh('div', { className: 'orow' }, [dot, name, ctl]);
  }));
}

// Dernière figurine sélectionnée de chaque joueur (Ticket 14) : en tête de sa liste « Modèles », même
// après la désélection, jusqu'à la sélection d'une autre figurine de ce joueur. Propre à ce poste (non
// enregistrée) ; repérée par son rang et son nom, car les socles sont recréés à chaque état reçu en ligne
const lastPicked = { j1: null, j2: null };
function notePicked(b) {
  if (b && b.list && bases.includes(b)) lastPicked[playerOfList(b.list)] = { i: bases.indexOf(b), name: b.name, list: b.list };
}
function pickedBase(key) {
  const p = lastPicked[key], b = p && bases[p.i];
  return b && b.list === p.list && b.name === p.name ? b : null;
}
const clearPicked = () => { lastPicked.j1 = null; lastPicked.j2 = null; };

// Liste des modèles d'un joueur : nom (clic = sélection), PV et Ki avec − / +
function modelList(key) {
  const listKey = listOfPlayer(key);
  const mine = bases.filter(b => b.list === listKey);
  const recruited = mine.filter(b => !b.invoque).length;
  const summoned = mine.filter(b => b.invoque && !b.reserve).length; // invocations sur la table
  const box = elh('div', { className: 'models' }, [
    elh('h3', { textContent: `Modèles (${recruited}/${MAX_MODELS_PER_LIST})` + (summoned ? ` + ${summoned} invoqué(s)` : '') }),
    elh('button', { className: 'actReset', textContent: `↺ Activations à ${MAX_ACTIVATIONS}`,
      title: 'Remettre toutes les figurines de ce joueur à 2 activations',
      onclick: e => { e.currentTarget.blur(); resetActivations(listKey); } })]);
  // Dernière figurine sélectionnée en tête (sauf retirée du plateau) ; figurines à 0 PV puis retirées en bas de la liste
  // (ordre d'origine sinon) ; invocations en attente dans la réserve tout en bas
  const top = pickedBase(key);
  const rank = b => (b === top && !b.retire ? -1 : b.invoque && b.reserve ? 3 : b.retire ? 2 : b.vie === 0 ? 1 : 0);
  for (const b of mine.slice().sort((a, c) => rank(a) - rank(c))) {
    const stat = (label, stat, max) => elh('span', { className: 'stat' }, [
      elh('span', { className: 'slbl', textContent: label }),
      elh('button', { textContent: '−', disabled: b[stat] <= 0, onclick: () => adjustStat(b, stat, -1) }),
      elh('span', { className: 'sval', textContent: stat === 'act' ? String(b[stat]) : `${b[stat]}/${max}` }), // Act : nombre seul (jusqu'à 3)
      elh('button', { textContent: '+', disabled: b[stat] >= max, onclick: () => adjustStat(b, stat, 1) }),
    ]);
    // Retirée du plateau : le nom affiche sa carte (comme un thème ou un Event)
    const focus = { key, kind: 'modele', idx: bases.indexOf(b) };
    const name = elh('button', { className: 'mname' + (b.retire && sameFocus(cardFocus, focus) ? ' on' : ''),
      textContent: b.name || BASE_SIZES[b.sizeMm],
      title: b.elsewhere ? 'En Flank (hors de la table) : sélectionner dans la réserve' : b.retire ? 'Retirée du plateau : afficher sa carte' : 'Sélectionner sur le plateau',
      onclick: e => { e.currentTarget.blur(); if (b.retire) showCardFocus(focus); else select(b); } });
    // Tag : Flank / réserve / hors de combat ; bouton d'action à droite (invocation : ↩ Réserve)
    let tag = '', action = '';
    if (b.elsewhere) {
      tag = elh('span', { className: 'flTag', textContent: 'en Flank',
        title: 'Elsewhere, hors de la table : glisser la figurine de la section Flank de la réserve sur la table pour la faire arriver' });
    } else if (b.retire) {
      tag = elh('span', { className: 'koTag', textContent: 'retirée du plateau' + (b.vie === 0 ? ' · 0 PV' : '') });
    } else if (b.reserve && b.invoque) {
      tag = elh('span', { className: 'flTag', textContent: 'invocation en réserve' });
    } else if (b.reserve) {
      tag = elh('span', { className: 'flTag', textContent: 'en réserve' });
    } else if (b.invoque) {
      tag = elh('span', { className: b.vie === 0 ? 'koTag' : 'flTag', textContent: b.vie === 0 ? 'invoqué · hors de combat' : 'invoqué' });
      // Tuée : retour dans la réserve « Invocations », invocable de nouveau
      action = elh('button', { className: 'flBtn board-act', textContent: '↩ Réserve',
        title: 'Remettre la figurine invoquée dans la réserve « Invocations » (PV, Ki, activations et états remis à neuf) : elle pourra être invoquée de nouveau',
        onclick: e => { e.currentTarget.blur(); if (boardActOk(key)) summonBack(b); } });
    } else {
      if (b.vie === 0) tag = elh('span', { className: 'koTag', textContent: 'hors de combat' });
    }
    const actStat = b.elsewhere
      ? elh('span', { className: 'stat' }, [elh('span', { className: 'slbl', textContent: 'Act' }),
        elh('span', { className: 'sval', textContent: '—', title: 'Pas d\'activation Elsewhere' })])
      : stat('Act', 'act', ACT_LIMIT);
    // Case « Retirée » : retire la figurine du plateau / l'y remet (à sa dernière place)
    const canRetire = phase === 'jeu' && !b.reserve && !b.invoque; // invocation : ↩ Réserve
    const retireBox = canRetire ? elh('label', { className: 'retireBox board-act',
      title: b.retire ? 'Décocher pour remettre la figurine sur le plateau, à sa dernière place' : 'Retirer la figurine du plateau (morte) ; sa fiche reste ici' }, [
      elh('input', { type: 'checkbox', checked: b.retire, onchange: e => { e.currentTarget.blur(); setRetired(b, e.currentTarget.checked); } }),
      'Retirée']) : '';
    const row = elh('div', { className: 'mrow' + (b.vie === 0 || b.retire ? ' ko' : '') + (b === selected ? ' sel' : '')
      + (b.elsewhere ? ' elsewhere' : '') + (b.retire ? ' retired' : '') }, [
      elh('div', { className: 'mhead' }, [name, tag, phase === 'jeu' ? action : '', retireBox]),
      traitsOf(b).length ? elh('div', { className: 'mtraits', textContent: traitsOf(b).join(' · ') }) : '',
      elh('div', { className: 'mstatsline', textContent: [sizeOf(b), statsText(b.stats, b.move)].filter(Boolean).join(' · '),
        title: b.gabarit ? 'Taille de la figurine (ligne de vue), puis ses caractéristiques' : 'Taille déduite du socle (bande d\'avant le 01/01/2027 : la renvoyer depuis le constructeur pour la taille de la carte)' }),
      b.equipements.length ? elh('div', { className: 'mequip', textContent: '⚙ ' + b.equipements.join(' · '),
        title: 'Enhancements / Equipment (pour information, sans effet dans l\'application)' }) : '',
      b.effetsTheme.length ? elh('div', { className: 'mequip mtheme', textContent: '🏯 Thème : ' + b.effetsTheme.join(' · '),
        title: 'Effets permanents du thème de la bande (pour information ; un bonus de Move est déjà compté)' }) : '',
      phase === 'jeu' ? equipRow(b, key) : '',
      phase === 'jeu' ? elh('div', { className: 'mstates' }, [
        elh('span', { textContent: stateList(b).map(([d, v]) => stateLabel(d, v)).join('  ') }),
        elh('button', { textContent: '＋ États', title: 'Poser / retirer des marqueurs d\'état sur cette figurine',
          onclick: e => { e.currentTarget.blur(); openStateEditor(b); } })]) : '',
      elh('div', { className: 'mstats' }, b.kami ? [stat('Ki = PV', 'ki', b.kiMax), actStat]
        : [stat('PV', 'vie', b.vieMax), stat('Ki', 'ki', b.kiMax), actStat]),
    ]);
    box.append(row);
  }
  return box;
}

// Events joués (rang dans band.evenements), par joueur : état de partie (sauvegardé)
let eventsPlayed = { j1: [], j2: [] };
// ---- Preordain (Event Ronin) ----------------------------------------------------------------
// « Before Deployment, roll 2D6 and note down their values » : bouton « 🎲 Lancer 2D6 » sur la ligne de
// l'Event (une fois), et dans le panneau de l'étape Déploiement (renderPreSetup : colonnes masquées) ;
// valeurs publiques. Avant n'importe quel lancer (jet simple, de tactique, dés de mêlée, choix secret de
// mêlée), le propriétaire peut remplacer un dé par une valeur : le dé est fixé (doré, ne se
// relance pas) et la valeur est utilisée (barrée) ; les deux utilisées → Event coché « joué »
// (défaussée). Réserver une valeur la marque utilisée ; annuler avant le lancer la rend.
// État de la colonne du joueur (colState / applyCol), enregistré (preordain, v27). En ligne, envoyé aussi à
// chaque changement (message « preordain ») : le propriétaire agit sans la main, même avant la partie.
let preordain = { j1: null, j2: null }; // par joueur : null (pas lancé) ou { v: [a, b], used: [bool, bool] }
const preordainIdx = k => {
  const band = bandOf(k);
  return band ? band.evenements.findIndex(ev => String(ev.nom || '').trim().toLowerCase() === 'preordain') : -1;
};
const hasPreordain = k => preordainIdx(k) >= 0;
// Valeurs encore disponibles : [{ i, v }]
const preordainLeft = k => { const p = preordain[k]; return p && hasPreordain(k) ? p.v.map((v, i) => ({ i, v })).filter(o => !p.used[o.i]) : []; };
// Le propriétaire seul (en ligne : sa colonne, même sans la main)
const canUsePreordain = k => hasPreordain(k) && colEditable(k);
function normalizePreordain(p) {
  if (!p || !Array.isArray(p.v) || p.v.length !== 2) return null;
  const v = p.v.map(x => Math.max(1, Math.min(6, Math.round(Number(x)) || 1)));
  return { v, used: [0, 1].map(i => !!(Array.isArray(p.used) && p.used[i])) };
}
function rollPreordain(k) {
  if (!canUsePreordain(k) || preordain[k]) return;
  preordain[k] = { v: [d6(), d6()], used: [false, false] };
  preordainSend(k);
  preordainChanged();
}
// Nouvel état des valeurs du joueur k ; Event « joué » quand les deux sont utilisées (décoché si une est rendue)
function putPreordain(k, p) {
  const full = x => !!x && x.used.every(Boolean), wasAll = full(preordain[k]), idx = preordainIdx(k);
  preordain[k] = p;
  if (idx < 0 || full(p) === wasAll) return;
  eventsPlayed[k] = wasAll ? eventsPlayed[k].filter(x => x !== idx) : [...new Set([...eventsPlayed[k], idx])];
}
const preordainSend = k => netMsg({ type: 'preordain', seat: k, gen: gameGen, p: preordain[k] });
// Valeurs de l'adversaire (message) : même partie seulement
function preordainReceive(msg) {
  if ((msg.seat !== 'j1' && msg.seat !== 'j2') || msg.seat === net.seat || msg.gen !== gameGen) return;
  putPreordain(msg.seat, normalizePreordain(msg.p));
  preordainChanged();
}
// Marque une valeur utilisée (réservée pour un lancer) ou la rend
function setPreordainUsed(k, i, used) {
  const p = preordain[k];
  if (!p || !canUsePreordain(k) || p.used[i] === used) return false;
  putPreordain(k, { v: p.v, used: p.used.map((u, j) => (j === i ? used : u)) });
  preordainSend(k);
  preordainChanged();
  return true;
}
// Colonne et fenêtres de dés ouvertes redessinées
function preordainChanged() {
  renderTracker();
  if (!jetModal.hidden) renderJet();
  if (!document.getElementById('diceModal').hidden) renderDice();
  if (!tactModal.hidden) renderTact();
  if (!degModal.hidden) renderDeg();
  renderPreSetup();
}
// Petit dé de Preordain (doré ; barré une fois utilisé)
const preChip = (v, used, props = {}) => elh(props.onclick ? 'button' : 'span',
  { className: 'pre-chip' + (used ? ' used' : ''), textContent: v, ...props });
function preordainRow(key) {
  const p = preordain[key];
  const kids = [elh('span', { className: 'pre-lbl', textContent: 'Preordain' })];
  if (!p) kids.push(elh('button', { textContent: '🎲 Lancer 2D6', disabled: !canUsePreordain(key),
    title: 'Avant le déploiement : lancer 2D6 et noter leurs valeurs (visibles des deux joueurs)',
    onclick: e => { e.currentTarget.blur(); rollPreordain(key); } }));
  else {
    p.v.forEach((v, i) => kids.push(preChip(v, p.used[i], { title: p.used[i] ? 'Valeur utilisée' : 'Valeur disponible : à utiliser dans une fenêtre de dés, avant le lancer' })));
    if (p.used.every(Boolean)) kids.push(elh('span', { className: 'pre-done', textContent: 'défaussée' }));
  }
  return elh('div', { className: 'pre-row' }, kids);
}
// Étape Déploiement : une ligne par joueur qui a Preordain (bouton des 2D6, puis les deux valeurs)
function renderPreSetup() {
  const rows = ['j1', 'j2'].filter(hasPreordain).map(k => {
    const name = elh('b', { textContent: playerName(k) }), p = preordain[k];
    name.style.setProperty('--pc', alignColor(k));
    return elh('div', { className: 'pre-setup' }, [name, p
      ? elh('div', { className: 'pre-line' }, ['★ Preordain : ', ...p.v.map((v, i) => preChip(v, p.used[i], { title: p.used[i] ? 'Valeur utilisée' : 'Valeur disponible' }))])
      : elh('button', { className: 'full', textContent: '★ Preordain : 🎲 Lancer 2D6', disabled: !canUsePreordain(k),
        title: 'Lancer 2D6 et noter leurs valeurs (une seule fois, visibles des deux joueurs)',
        onclick: e => { e.currentTarget.blur(); rollPreordain(k); } })]);
  });
  const box = document.getElementById('preSetup');
  box.hidden = !rows.length;
  box.replaceChildren(...rows);
}
// Rappel en haut des fenêtres de dés : « Preordain disponible : 6, 2 »
function preordainHint() {
  const parts = ['j1', 'j2'].filter(k => preordainLeft(k).length)
    .map(k => `${playerName(k)} : ${preordainLeft(k).map(o => o.v).join(', ')}`);
  return parts.length ? elh('div', { className: 'pre-hint', textContent: `★ Preordain disponible — ${parts.join(' · ')}` }) : '';
}

// Ki de la réserve commune des cartes communales, par joueur : { j1: { nomCarte: n }, j2: … }
let kiCommun = { j1: {}, j2: {} };
// Pass Tokens de chaque joueur (compteur manuel, sauvegardé)
const PASS_MAX = 15;
let passTokens = { j1: 0, j2: 0 };
