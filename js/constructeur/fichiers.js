// Export de la bande (.json), envoi à l'application, réouverture d'un fichier exporté.
// Fichier du constructeur de bande (constructeur.html), chargé par une balise <script> (voir l'ordre
// dans constructeur.html) : tous les fichiers js/constructeur/ partagent les mêmes noms.
'use strict';

const APP_STORE_KEY = 'bushido-bandes'; // bibliothèque de l'application (index.html, même navigateur)

// ---- Export / ouverture -----------------------------------------------------------------
function exportData() {
  const models = chosenModels();
  const equips = key => state.items.filter(it => ['amelioration', 'equipement'].includes(genreOf(it)) && it.cible === key)
    .map(it => card(it.id).nom);
  const terrainOf = it => {
    const c = card(it.id);
    const t = { nom: c.nom, passage: c.passage, visibilite: c.visibilite, taille: c.taille, forme: c.forme,
      texte: c.texte || '', destructible: !!c.destructible, auDeploiement: !!it.auDeploiement };
    if (c.forme === 'rond') t.diametreMm = c.diametreMm; else { t.largeur = c.largeur; t.profondeur = c.profondeur; }
    return t;
  };
  return {
    format: 'bushido-bande',
    nom: state.nom.trim() || 'Bande sans nom',
    couleur: state.couleur,
    faction: faction().nom,
    limiteRiz: Number(state.limite) || null,
    coutTotal: totalCost(),
    theme: state.theme && card(state.theme) ? card(state.theme).nom : '',
    // Effets permanents du thème : bonus de Move ajouté, traits connus (Flank…), textes affichés
    modeles: models.map(m => {
      const fx = themeEffectsFor(m);
      const md = {
        nom: m.nom, taille: m.taille, deplacement: fx.move ? (Number(m.f.deplacement) || 0) + fx.move : m.f.deplacement, vie: m.f.vie, ki: m.f.ki, vim: vimOk(m.c, m.f),
        stats: statsOf(m.f), kami: isKami(m.f),
        traits: { ...(m.f.traits || {}), ...fx.traits }, carte: m.c.nom, carteId: m.c.id, equipements: equips(m.key),
      };
      for (const [k, v] of Object.entries(fx.traits)) if (!v) delete md.traits[k]; // « lose Flank »
      if (fx.textes.length) md.effetsTheme = fx.textes;
      return md;
    }),
    // Coût variable : coût réel et valeur de X
    evenements: itemsOf('evenement', 'autre').map(it => ({ nom: card(it.id).nom, cout: card(it.id).coutX ? itemCost(it) : card(it.id).cout,
      ...(card(it.id).coutX ? { x: itemX(it) } : {}), texte: card(it.id).texte || '' })),
    communales: itemsOf('communale').map(it => card(it.id).nom),
    invocations: summonExport(),
    terrains: itemsOf('terrain').map(terrainOf),
    reserve: reserveItems().map(it => ({ nom: card(it.id).nom, genre: card(it.id).genre, cout: itemCost(it) })),
    constructeur: { version: 1, appId: state.appId, reserveLimite: Number(state.reserveLimite) || 0, hiredSwords: !!state.hiredSwords,
      faction: state.faction, limite: Number(state.limite), theme: state.theme,
      items: state.items.map(({ uid, ...rest }) => ({ uid, ...rest })) },
  };
}

function exportBand() {
  const w = warnings();
  if (w.length && !confirm(`La bande a ${w.length} avertissement(s) :\n\n- ${w.slice(0, 8).join('\n- ')}${w.length > 8 ? '\n…' : ''}\n\nExporter quand même ?`)) return;
  const data = exportData();
  const slug = data.nom.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase().replace(/^-|-$/g, '');
  downloadJson(data, `bande-${slug || 'sans-nom'}.json`);
  window.trackEvent('bande-exportee', 'Bande exportée (constructeur)');
}

// Envoi direct : la bande (format d'export) est écrite dans la bibliothèque de l'application
// (localStorage partagé par les pages du même site), dans la liste du joueur key ('j1' | 'j2') ;
// l'application ouverte la relit aussitôt. Un envoi au même joueur met à jour la même entrée.
function sendToApp(key) {
  const w = warnings();
  if (w.length && !confirm(`La bande a ${w.length} avertissement(s). L'envoyer quand même ?`)) return false;
  const data = { ...exportData(), id: `${state.appId}-${key}`, joueur: key };
  delete data.format;
  let lib = [];
  try { lib = JSON.parse(localStorage.getItem(APP_STORE_KEY) || '[]'); } catch { lib = []; }
  if (!Array.isArray(lib)) lib = [];
  const i = lib.findIndex(b => b && b.id === data.id);
  if (i >= 0) lib[i] = data; else lib.push(data);
  try { localStorage.setItem(APP_STORE_KEY, JSON.stringify(lib)); }
  catch { alert('Impossible d\'écrire dans le stockage du navigateur : utilisez « Exporter la bande ».'); return false; }
  window.trackEvent('bande-envoyee', "Bande envoyée à l'application (constructeur)");
  alert(`« ${data.nom} » ${i >= 0 ? 'mise à jour' : 'ajoutée'} dans la liste du Joueur ${key === 'j1' ? 1 : 2} de l'application : choisissez-la à l'étape Bandes.`);
  return true;
}

function restore(data) {
  const k = data.constructeur;
  if (!k || !Array.isArray(k.items)) return false;
  state = {
    nom: String(data.nom || 'Bande'), couleur: /^#[0-9a-f]{6}$/i.test(data.couleur) ? data.couleur : '#4a78c2',
    faction: DATA.factions.some(f => f.id === k.faction) ? k.faction : state.faction,
    limite: Number.isFinite(Number(k.limite)) ? Number(k.limite) : 100,
    theme: k.theme && card(k.theme) ? k.theme : '',
    items: [],
    appId: typeof k.appId === 'string' && k.appId ? k.appId : newAppId(),
    reserveLimite: Number(k.reserveLimite) || 0,
    hiredSwords: k.hiredSwords === true,
  };
  nextUid = 1;
  const uidMap = {};
  for (const old of k.items) {
    const src = migrateSummonItem(old);
    const c = src && card(src.id);
    if (!c) continue;
    const it = { ...src, uid: nextUid++ };
    uidMap[src.uid] = it.uid;
    if (isFigCard(c)) {
      // Figurine cochée « invocation » sans être prise (deux cases avant le 26/12/2026) : invoquée
      it.slots = c.figurines.map((f, i) => !!(src.slots || [])[i] || !!(src.inv && src.inv[i]));
      it.tailles = c.figurines.map((f, i) => f.tailles.includes((src.tailles || [])[i]) ? src.tailles[i] : f.tailles[0]);
    }
    state.items.push(it);
  }
  for (const it of state.items) {
    if (it.cible) { // ancienne clé « s:… » (section Invocations du 10/12/2026) : perdue
      const [u, i] = String(it.cible).split(':');
      it.cible = uidMap[u] ? `${uidMap[u]}:${i}` : '';
    }
  }
  return true;
}

function openFile(text) {
  let data;
  try { data = JSON.parse(text); } catch { alert('Fichier illisible (JSON invalide).'); return; }
  if (!restore(data)) { alert('Ce fichier n\'a pas été créé par le constructeur : il ne peut pas être rouvert ici (importez-le directement dans l\'application).'); return; }
  changed();
}
