// Partage par lien : constructeur.html#b=<données compressées>.
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

// ---- Partage par lien : constructeur.html#b=<données> ----------------------------------------
// Données compactes de la bande, compressées (deflate-raw) si le navigateur le permet, en base64url.
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = str => Uint8Array.from(atob(str.replace(/-/g, '+').replace(/_/g, '/')), ch => ch.charCodeAt(0));
function shareData() {
  return { v: 1, n: state.nom, c: state.couleur, f: state.faction, l: Number(state.limite), t: state.theme || '',
    r: Number(state.reserveLimite) || 0, h: state.hiredSwords ? 1 : 0,
    i: state.items.map(it => {
      const o = { id: it.id };
      if (it.slots) o.s = it.slots.map(Number).join('');
      if (it.tailles && card(it.id) && it.tailles.some((t, k) => t !== card(it.id).figurines[k].tailles[0])) o.ta = it.tailles;
      if (it.cible) o.ci = it.cible; if (it.reserve) o.re = 1; if (it.auDeploiement === false) o.ad = 0;
      if (it.noms && Object.keys(it.noms).length) o.no = it.noms;
      if (Number.isFinite(it.x)) o.x = it.x; // coût variable
      if (it.inv) o.iv = Object.keys(it.inv).join(','); // figurines invoquées
      o.u = it.uid;
      return o;
    }) };
}
async function deflate(bytes) {
  const cs = new CompressionStream('deflate-raw');
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(cs)).arrayBuffer());
}
async function inflate(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer());
}
async function shareLink() {
  const raw = new TextEncoder().encode(JSON.stringify(shareData()));
  let code;
  try { code = 'z' + b64url(await deflate(raw)); } catch { code = 'j' + b64url(raw); }
  return location.href.split('#')[0] + '#b=' + code;
}
async function decodeShare(code) {
  const kind = code[0], bytes = unb64url(code.slice(1));
  const json = new TextDecoder().decode(kind === 'z' ? await inflate(bytes) : bytes);
  const d = JSON.parse(json);
  return {
    nom: d.n, couleur: d.c,
    constructeur: { version: 1, appId: newAppId(), faction: d.f, limite: d.l, theme: d.t, reserveLimite: d.r, hiredSwords: d.h === 1,
      items: (d.i || []).map(o => ({ uid: o.u, id: o.id,
        ...(o.s !== undefined ? { slots: [...o.s].map(x => x === '1') } : {}),
        ...(o.ta ? { tailles: o.ta } : {}), ...(o.ci ? { cible: o.ci } : {}), ...(o.re ? { reserve: true } : {}),
        ...(o.ad === 0 ? { auDeploiement: false } : (card(o.id) || {}).genre === 'terrain' ? { auDeploiement: true } : {}),
        ...(o.no ? { noms: o.no } : {}), ...(Number.isFinite(o.x) ? { x: o.x } : {}),
        // o.iv : figurines invoquées « 0,2 » ; 1 / 2 = ancienne section Invocations (ajoutée / détectée)
        ...(typeof o.iv === 'string' ? { inv: Object.fromEntries(o.iv.split(',').map(i => [i, true])) }
          : o.iv ? { invoc: true, ...(o.iv === 2 ? { auto: true } : {}) } : {}) })) },
  };
}
async function copyShareLink() {
  const url = await shareLink();
  try { await navigator.clipboard.writeText(url); alert('Lien copié : il ouvre cette bande dans le constructeur.'); }
  catch { prompt('Lien de la bande (à copier) :', url); }
  return url;
}
async function openFromHash() {
  const m = location.hash.match(/^#b=([A-Za-z0-9_-]+)$/);
  if (!m) return false;
  try {
    const data = await decodeShare(m[1]);
    if (state.items.length && !confirm('Ouvrir la bande reçue par lien ? La bande en cours (si elle n\'est pas enregistrée dans « Mes bandes ») sera remplacée.')) return false;
    if (!restore(data)) throw new Error('format');
    try { window.history.replaceState(null, '', location.href.split('#')[0]); } catch { /* adresse inchangée */ }
    changed();
    return true;
  } catch { alert('Lien de bande illisible.'); return false; }
}
