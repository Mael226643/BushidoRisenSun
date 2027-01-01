// Colonne de la bande : profils et figurines, rattachements, Events, terrains, réserve (tournoi).
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

const TRAIT_LABELS = { cloudwalk: 'Cloudwalk', intangible: 'Intangible', evasive: 'Evasive', agile: 'Agile',
  splitAttack: 'Split Attack', aware: 'Aware', flank: 'Flank' };
let showAllTargets = false; // liste « rattacher à » : toutes les figurines, même non valides

function removeBtn(uid) {
  const it = state.items.find(x => x.uid === uid);
  const res = Number(state.reserveLimite) > 0 && it && !it.reserve
    ? h('button', { class: 'small', title: 'Mettre en réserve (sideboard)', onclick: () => toReserve(uid, true) }, '↓') : null;
  return [res, h('button', { class: 'small', title: 'Retirer de la bande', onclick: () => removeItem(uid) }, '✕')];
}
function toReserve(uid, on) {
  const it = state.items.find(x => x.uid === uid);
  if (!it) return;
  it.reserve = on;
  if (on && isFigCard(card(it.id))) for (const u of state.items) if (u.cible && u.cible.startsWith(uid + ':')) u.cible = '';
  if (on) it.cible = it.cible && genreOf(it) !== 'profil' ? '' : it.cible;
  changed();
}
function renderReserve() {
  const on = Number(state.reserveLimite) > 0 || reserveItems().length > 0;
  $('reserveBox').hidden = !on;
  if (!on) return;
  const rt = reserveCost(), lim = Number(state.reserveLimite);
  $('reserveTotal').textContent = `${rt} / ${lim || '—'} riz — non comptée dans la bande ; la bande avec et sans réserve doit rester valide.`;
  const box = $('bandReserve');
  box.textContent = '';
  if (!reserveItems().length) box.append(h('div', { class: 'empty', text: 'Utilisez ↓ sur une carte de la bande pour la mettre en réserve.' }));
  for (const it of reserveItems()) {
    const c = card(it.id);
    box.append(h('div', { class: 'bitem' }, h('div', { class: 'bhead' },
      h('span', { class: 'name' }, c.nom, h('span', { class: 'tag', text: GENRE_LABEL[c.genre] })),
      h('span', { class: 'cost', text: itemCost(it) }),
      h('button', { class: 'small', title: 'Remettre dans la bande', onclick: () => toReserve(it.uid, false) }, '↑'),
      h('button', { class: 'small', title: 'Retirer', onclick: () => removeItem(it.uid) }, '✕'))));
  }
}

// Choix d'une figurine d'une carte à plusieurs figurines : non prise, recrutée (son coût) ou invoquée
// (hors du total) ; une carte de référence d'invocation n'a pas de choix « recrutée »
function slotChoice(it, c, f, i) {
  const opts = [['', 'non prise'], ...(c.genre === 'profil' ? [['rec', `recrutée · ${f.cout} riz`]] : []), ['inv', 'invoquée']];
  const sel = h('select', { class: 'slotsel' + (it.slots[i] ? '' : ' off'), title: 'Figurine prise dans la bande : recrutée (riz), invoquée en partie (hors du total), ou non prise',
    onchange: e => setSlotChoice(it, c, i, e.target.value) },
    opts.map(([v, t]) => h('option', { value: v, text: t })));
  sel.value = !it.slots[i] ? '' : invSlot(it, i) ? 'inv' : 'rec';
  return sel;
}
function setSlotChoice(it, c, i, v) {
  it.slots[i] = v !== '';
  if (!it.slots[i]) detach(`${it.uid}:${i}`);
  if (c.genre === 'profil') setInvSlot(it, i, v === 'inv'); // appelle changed()
  else changed();
}

function renderBand() {
  const tot = totalCost();
  const lim = Number(state.limite);
  $('riceTotal').textContent = tot;
  $('riceTotal').className = 'big' + (lim > 0 && tot > lim ? ' over' : '');
  $('riceLimit').textContent = lim > 0 ? `/ ${lim} riz` : 'riz (limite libre)';
  const models = chosenModels();
  $('modelCount').textContent = models.length;
  $('modelCount').className = 'big' + (models.length > MAX_MODELS ? ' over' : '');

  // Profils
  const pbox = $('bandProfiles');
  pbox.textContent = '';
  const profs = itemsOf('profil', 'invocation');
  const summoned = summonModels();
  if (!profs.length) pbox.append(h('div', { class: 'empty', text: 'Ajoutez des profils depuis le catalogue.' }));
  for (const it of profs) {
    const c = card(it.id);
    const box = h('div', { class: 'bitem' + (it.slots.some(Boolean) && allowed(it.id) ? '' : ' warn') },
      h('div', { class: 'bhead' }, h('span', { class: 'name' }, c.nom, outsider(c) ? h('span', { class: 'tag ronin', text: 'Ronin' }) : null,
        c.genre === 'invocation' ? h('span', { class: 'tag inv', text: 'Invocation', title: 'Carte de référence : figurines invoquées seulement' }) : null,
        vimOk(c) ? h('span', { class: 'tag vim', text: 'VIM' }) : null),
        h('span', { class: 'cost', text: itemCost(it), title: themeDiscount(it) ? `dont −${themeDiscount(it)} riz (thème)` : null },
          themeDiscount(it) ? h('span', { class: 'note', text: ` (−${themeDiscount(it)} thème)` }) : null), removeBtn(it.uid)));
    c.figurines.forEach((f, i) => {
      const multi = c.figurines.length > 1;
      const sizeSel = f.tailles.length > 1
        ? h('select', { title: 'Socle', onchange: e => { it.tailles[i] = Number(e.target.value); changed(); } },
          f.tailles.map(t => { const o = h('option', { value: t, text: t + ' mm' }); if (t === it.tailles[i]) o.selected = true; return o; }))
        : h('span', { class: 'note', text: f.tailles[0] + ' mm' });
      const flags = Object.keys(f.traits || {}).map(k => TRAIT_LABELS[k]).filter(Boolean).join(', ');
      // Carte à plusieurs figurines : un seul choix par figurine (non prise / recrutée / invoquée)
      const cb = multi ? slotChoice(it, c, f, i) : null;
      // Nom sur la table (facultatif) : remplace le nom de la carte / figurine à l'export
      const nameIn = h('input', { type: 'text', class: 'rename', maxlength: 40, value: (it.noms || {})[i] || '',
        placeholder: multi ? f.nom : c.nom, title: 'Nom de la figurine sur la table (facultatif)' });
      nameIn.addEventListener('change', () => { it.noms = { ...(it.noms || {}), [i]: nameIn.value.trim() }; if (!it.noms[i]) delete it.noms[i]; changed(); });
      // Invocation : figurine hors du total et de la limite de 15, à poser en partie depuis la réserve
      const invCb = c.genre === 'profil' && !multi ? h('label', { class: 'invflag', title: 'Figurine invoquée en partie : hors du total de riz et de la limite de 15 ; ses Enhancements / Equipment coûtent 0' },
        h('input', { type: 'checkbox', checked: invSlot(it, i), onchange: e => setInvSlot(it, i, e.target.checked) }), ' invocation') : null;
      // Effets permanents du thème sur cette figurine (si elle est choisie)
      const m = it.slots[i] ? [...models, ...summoned].find(x => x.key === `${it.uid}:${i}`) : null;
      const fx = m ? themeEffectsFor(m) : null;
      box.append(h('div', { class: 'slot' }, cb,
        h('span', { class: 'sname', text: (multi ? '' : `Mv ${f.deplacement}${fx && fx.move ? '+' + fx.move : ''} · Ki ${f.kiStat}/${f.ki} · PV ${f.vie}`) + (flags ? `${multi ? '' : ' · '}${flags}` : '') }),
        nameIn, sizeSel, f.gabarit ? h('span', { class: 'note', text: f.gabarit, title: 'Taille de la figurine (ligne de vue)' }) : null, invCb,
        fx && fx.textes.length ? h('div', { class: 'seffet', text: '🏯 Thème : ' + fx.textes.join(' · ') }) : null));
    });
    pbox.append(box);
  }

  // Enhancements & Equipment
  const ubox = $('bandUpgrades');
  ubox.textContent = '';
  const ups = itemsOf('amelioration', 'equipement');
  if (!ups.length) ubox.append(h('div', { class: 'empty', text: 'Aucune.' }));
  else ubox.append(h('label', { class: 'note', title: 'Proposer aussi les figurines qui ne respectent pas les Requirement / Exclusion' },
    h('input', { type: 'checkbox', checked: showAllTargets, onchange: e => { showAllTargets = e.target.checked; renderBand(); } }), ' proposer toutes les figurines'));
  for (const it of ups) {
    const c = card(it.id);
    const targets = attachModels(); // figurines recrutées puis invoquées (coût 0)
    // Figurines invoquées : toujours proposées, sans contrôle (le joueur se débrouille)
    const problems = m => (m.summon ? [] : upgradeProblems(c, m));
    const options = targets.filter(m => showAllTargets || m.summon || m.key === it.cible || !problems(m).length);
    const sel = h('select', { onchange: e => { it.cible = e.target.value; changed(); } },
      h('option', { value: '', text: options.length ? '— rattacher à… —' : '— aucune figurine valide —' }),
      options.map(m => {
        const bad = problems(m).length > 0;
        const o = h('option', { value: m.key, text: (bad ? '⚠ ' : '') + m.label }); if (m.key === it.cible) o.selected = true; return o;
      }));
    const target = targets.find(m => m.key === it.cible);
    const ok = !!target && !problems(target).length;
    ubox.append(h('div', { class: 'bitem' + (ok ? '' : ' warn') },
      h('div', { class: 'bhead' }, h('span', { class: 'name' }, c.nom, h('span', { class: 'tag', text: GENRE_LABEL[c.genre] })),
        h('span', { class: 'cost', text: c.cout == null ? '—' : itemCost(it), title: isSummonKey(it.cible) ? 'Rattaché à une figurine invoquée : 0 riz' : null }), removeBtn(it.uid)),
      h('div', { class: 'bsub' }, 'Figurine :', sel), xInput(it)));
  }

  // Events
  simpleList($('bandEvents'), itemsOf('evenement', 'autre'));
  // Terrains
  const tbox = $('bandTerrains');
  tbox.textContent = '';
  const ters = itemsOf('terrain');
  if (!ters.length) tbox.append(h('div', { class: 'empty', text: 'Aucun.' }));
  for (const it of ters) {
    const c = card(it.id);
    tbox.append(h('div', { class: 'bitem' },
      h('div', { class: 'bhead' }, h('span', { class: 'name', text: c.nom }), h('span', { class: 'cost', text: fmtCost(c.cout) }), removeBtn(it.uid)),
      h('label', { class: 'bsub' }, h('input', { type: 'checkbox', checked: it.auDeploiement,
        onchange: e => { it.auDeploiement = e.target.checked; changed(); } }),
        'poser sur la table au déploiement (sinon : bouton « Poser » en partie)'),
      // Conditions de pose écrites sur la carte (contrôlées sur la table de l'application)
      poseLine(c)));
  }
  simpleList($('bandCommunal'), itemsOf('communale'));
  renderReserve();
}

// Conditions de pose d'un terrain de bande (js/commun/terrains-regles.js)
function poseLine(c) {
  const r = window.TerrainRegles.regles(c.texte).map(window.TerrainRegles.libelle);
  return r.length ? h('div', { class: 'bsub pose', text: '📐 Pose : ' + r.join(' · ') }) : null;
}

// Case « X = » d'une carte à coût variable (Ambush : 1 + X riz, X de 1 à 3)
function xInput(it) {
  const c = card(it.id);
  if (!c || !c.coutX) return null;
  const inp = h('input', { type: 'number', class: 'xval', min: c.coutX.min || 0, max: c.coutX.max || 99, step: 1, value: itemX(it),
    title: `Valeur de X (${c.coutX.nom}) : coût = ${fmtX(c)} riz` });
  inp.addEventListener('change', () => {
    const v = Math.round(Number(inp.value));
    it.x = Number.isFinite(v) ? v : defaultX(c);
    changed();
  });
  return h('label', { class: 'bsub xrow' }, 'X =', inp,
    h('span', { class: 'note', text: ` ${c.coutX.nom}${c.coutX.max ? ` (${c.coutX.min || 0} à ${c.coutX.max})` : ''} · coût ${fmtX(c)} = ${itemCost(it)} riz` }));
}

function simpleList(box, items) {
  box.textContent = '';
  if (!items.length) box.append(h('div', { class: 'empty', text: 'Aucune.' }));
  for (const it of items) {
    const c = card(it.id);
    box.append(h('div', { class: 'bitem' },
      h('div', { class: 'bhead' }, h('span', { class: 'name', text: c.nom }), h('span', { class: 'cost', text: c.coutX ? itemCost(it) : fmtCost(c.cout) }), removeBtn(it.uid)),
      xInput(it)));
  }
}

function detach(key) {
  for (const u of state.items) if (u.cible === key) u.cible = '';
}
