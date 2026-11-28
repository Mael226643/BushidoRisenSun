// Fiche complète d'une carte Bushido (format du constructeur de bande) : caractéristiques, Ki Boost,
// traits, armes, Ki Feats, Unique Effects. Partagé par constructeur.html et index.html (carte de la
// figurine sélectionnée). Styles : classes .fiche, .fsec, .ftitle, .fig, .fline, .fmeta, .ftext, .elem.
(() => {
  function h(tag, attrs = {}, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k === 'text') e.textContent = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k);
    return e;
  }

  const BOOST_LABELS = { melee: 'Mêlée', tir: 'Tir', mv: 'Mv', ki: 'Ki' };
  function ficheArmes(armes) {
    return armes.map(a => h('div', { class: 'fline' },
      h('b', { text: a.nom }), ` (${a.type === 'tir' ? 'tir' : 'mêlée'} ${a.force || ''}${a.portee ? ', ' + a.portee + '"' : ''})`,
      a.traits ? h('span', { class: 'fmeta', text: ' · ' + a.traits }) : null,
      a.speciaux ? h('span', { class: 'fmeta', text: ' · ' + a.speciaux }) : null,
      a.effets ? h('div', { class: 'ftext', text: a.effets }) : null));
  }
  function ficheFeats(feats) {
    return feats.map(k => h('div', { class: 'fline' },
      h('b', { text: k.nom }), h('span', { class: 'fmeta', text: ` · ${k.cout ?? '?'} Ki · ${k.timing || ''}${k.sujet ? ' · ' + k.sujet : ''}${k.limite ? ' · ' + k.limite : ''}` }),
      k.arme ? h('span', { class: 'fmeta', text: ` · attaque ${k.arme.force} ${k.arme.portee}"${k.arme.traits ? ' ' + k.arme.traits : ''}` }) : null,
      k.texte ? h('div', { class: 'ftext', text: k.texte }) : null));
  }
  function ficheEffets(effets) {
    return effets.map(u => h('div', { class: 'fline' }, h('b', { text: u.nom + ' : ' }), h('span', { class: 'ftext', text: u.texte })));
  }
  function ficheBlocks(o) {
    const out = [];
    if (o.armes && o.armes.length) out.push(h('div', { class: 'fsec' }, h('div', { class: 'ftitle', text: 'Armes' }), ficheArmes(o.armes)));
    if (o.kiFeats && o.kiFeats.length) out.push(h('div', { class: 'fsec' }, h('div', { class: 'ftitle', text: 'Ki Feats' }), ficheFeats(o.kiFeats)));
    if (o.effets && o.effets.length) out.push(h('div', { class: 'fsec' }, h('div', { class: 'ftitle', text: 'Unique Effects' }), ficheEffets(o.effets)));
    return out;
  }
  function figHeader(c, f) {
    const boosts = Object.entries(f.boosts || {}).map(([k, v]) => `${BOOST_LABELS[k]} ${v}`).join(', ');
    return [
      c.figurines.length > 1 ? h('div', { class: 'fig', text: `${f.nom} — ${f.cout} riz` }) : null,
      h('div', { class: 'fline' }, `Mêlée ${f.melee || '—'} · Tir ${f.tir || '—'} · Mv ${f.deplacement} · Ki ${f.kiStat}/${f.ki} · PV ${f.vie} · socle ${f.tailles.join('/')} mm`,
        boosts ? h('span', { class: 'fmeta', text: ` · Ki Boost : ${boosts}` }) : null),
      h('div', { class: 'fline' }, h('b', { text: 'Traits : ' }), f.traitsTexte || '—'),
    ];
  }
  function ficheOf(c) {
    const box = h('div', { class: 'fiche' });
    if (c.genre === 'profil') {
      if (c.elements && c.elements.length) box.append(h('div', { class: 'elem', text: 'Éléments : ' + c.elements.join(', ') }));
      // Figurines identiques (cartes multi-figurines) : une seule fiche
      const seen = new Set();
      for (const f of c.figurines) {
        const key = JSON.stringify({ ...f, nom: '', cout: 0, obligatoire: 0 });
        if (seen.has(key)) continue;
        seen.add(key);
        box.append(...figHeader(c, f).filter(Boolean), ...ficheBlocks(f));
      }
      box.append(...ficheBlocks(c));
      return box;
    }
    if (c.genre === 'terrain' && c.traitsTerrain) box.append(h('div', { class: 'fline', text: 'Traits : ' + c.traitsTerrain }));
    box.append(h('div', { class: 'ftext', style: 'margin-left:0', text: c.texte || '(pas de texte)' }));
    box.append(...ficheBlocks(c));
    if (c.reserveA) box.append(h('div', { class: 'fline', text: 'Réservé à : ' + c.reserveA.join(', ') }));
    return box;
  }

  window.Fiche = { ficheOf, ficheBlocks };
})();
