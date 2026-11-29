// Outils communs aux deux pages (index.html et constructeur.html), chargés en premier (dans <head>).
'use strict';

// Mesure d'audience GoatCounter (sans cookies, sans données personnelles), seulement sur le site
// publié (pas en local) — tableau de bord : https://bushido-mael.goatcounter.com
if (location.hostname.endsWith('github.io')) {
  const gc = document.createElement('script');
  gc.async = true;
  gc.src = 'https://gc.zgo.at/count.js';
  gc.dataset.goatcounter = 'https://bushido-mael.goatcounter.com/count';
  document.head.appendChild(gc);
}
// Événement compté (lancement d'une partie, partie en ligne, bande envoyée…) ; sans effet en local
window.trackEvent = (path, title) => {
  try { if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path, title, event: true }); }
  catch { /* mesure indisponible */ }
};

// Élément HTML : h('div', { class, text, title, onclick…, autres attributs }, enfants…)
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

// Téléchargement d'un objet en fichier .json (export de bande, sauvegarde de partie)
function downloadJson(obj, fname) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url; a.download = fname;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
