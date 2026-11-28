// États (marqueurs d'état) de Bushido Risen Sun, posés sur les figurines pendant la partie.
// Résumé fait à la main à partir de Etats/model_states.json (local, non publié). Noms affichés en
// anglais (nomEn), comme dans la communauté ; nom = nom français (non affiché). L'application
// n'applique aucune règle : les joueurs posent et retirent les marqueurs eux-mêmes ; le rappel est
// affiché au survol pour information.
//
//   type : 'presence' (actif ou non) | 'nombre' (n marqueurs) | 'valeurs' (plusieurs marqueurs,
//          chacun avec sa valeur, ex. Bleed X/Y = X marqueurs de valeur Y)
window.ETATS = [
  { id: 'berserk', nom: 'Berserk', nomEn: 'Berserk', icone: '😡', type: 'presence',
    rappel: "Gagne Aggressive (et 1 marqueur Impétueux). À l'activation : Melee sur l'ennemi le plus proche, sinon Charge, sinon Run vers lui. Retiré en fin de tour." },
  { id: 'bleeding', nom: 'Saignement', nomEn: 'Bleed', icone: '🩸', type: 'valeurs',
    rappel: "Valeur = blessures en fin de tour (le plus fort marqueur d'abord, jusqu'à n'en garder que 2). Soigner au moins une blessure retire tous les marqueurs." },
  { id: 'blind', nom: 'Aveuglé', nomEn: 'Blind', icone: '🙈', type: 'presence',
    rappel: '-1 Melee Pool. Pas de ligne de vue hors du contact socle à socle, ni Run ni Charge. Retiré en fin de tour.' },
  { id: 'controlled', nom: 'Contrôlé', nomEn: 'Controlled', icone: '🎭', type: 'nombre',
    rappel: "Change de bande tant qu'il a des marqueurs ; ne dépense aucun jeton ; avec 1 seul marqueur, pas d'action Complex. 1 marqueur retiré par Activation Counter retiré." },
  { id: 'death_sentence', nom: 'Condamné à mort', nomEn: 'Death Sentence', icone: '💀', type: 'nombre',
    rappel: "Les ennemis ont +1 en Melee Pool, Ranged Pool et jet de dégâts contre lui (quel que soit le nombre). Starting Phase : 3 Ki pour retirer 1 marqueur." },
  { id: 'diseased', nom: 'Malade', nomEn: 'Diseased', icone: '🤢', type: 'nombre',
    rappel: 'Starting Phase : retirer 1 marqueur et 1 Activation Counter.' },
  { id: 'disguised', nom: 'Déguisé', nomEn: 'Disguised', icone: '🥸', type: 'valeurs',
    rappel: "Valeur = seuil du Ki Challenge (la plus haute compte). Ennemis Ki ≤ 1 : ne peuvent ni le cibler ni venir au contact ; Ki ≥ 2 : test. Retiré s'il déclare Melee / Ranged / Charge / Scenario." },
  { id: 'frightened', nom: 'Effrayé', nomEn: 'Frightened', icone: '😱', type: 'presence',
    rappel: "-1 Melee Pool et Ranged Pool ; ne peut pas aller au contact d'un ennemi avec Fear. Fin de tour : nouveau test de Peur, réussi → retiré." },
  { id: 'held', nom: 'Agrippé', nomEn: 'Held', icone: '✋', type: 'presence',
    rappel: "-1 Melee Pool ; seulement Disengage, Ki Feats de mêlée, Stand Up ; ne peut pas être déplacé (sauf orientation). Retiré si celui qui agrippe n'est plus au contact." },
  { id: 'immobilised', nom: 'Immobilisé', nomEn: 'Immobilised', icone: '⛓️', type: 'presence',
    rappel: "Test de Size (6) avant toute action avec mouvement : raté = action résolue, réussi = retiré. Pas de Special Attack / Defence. Wait : retiré." },
  { id: 'impetuous', nom: 'Impétueux', nomEn: 'Impetuous', icone: '⚡', type: 'nombre',
    rappel: "Tant qu'un modèle de la bande a ce marqueur et des Activation Counters, les autres ne peuvent pas s'activer. -1 marqueur par action qui consomme des Activation Counters." },
  { id: 'on_fire', nom: 'En feu', nomEn: 'On Fire', icone: '🔥', type: 'valeurs',
    rappel: "Valeur = blessures en fin de tour (ignore Tough ; le plus fort d'abord, jusqu'à n'en garder que 2). Wait du modèle ou d'un ami au contact : retire 2 marqueurs." },
  { id: 'poisoned', nom: 'Empoisonné', nomEn: 'Poisoned', icone: '🧪', type: 'valeurs',
    rappel: "Valeur = blessures en fin de tour (le plus fort marqueur d'abord, jusqu'à n'en garder que 2)." },
  { id: 'prone', nom: 'À terre', nomEn: 'Prone', icone: '⤵️', type: 'presence',
    rappel: "-1 Melee Pool ; ne bloque pas les lignes de vue ; ZoC ignorable ; attaque en second. Seule action : Stand Up (retire le marqueur, peut pivoter)." },
  { id: 'reloading', nom: 'Rechargement', nomEn: 'Reloading', icone: '🔄', type: 'nombre',
    rappel: "Pas de tir avec une arme Reload. Wait : retire 1 marqueur." },
  { id: 'spirit_block', nom: 'Blocage spirituel', nomEn: 'Spirit Block', icone: '🚫', type: 'nombre',
    rappel: "Pas de génération de Ki ; 1 marqueur retiré à la fin de l'étape Ki Generation." },
  { id: 'stunned', nom: 'Étourdi', nomEn: 'Stunned', icone: '💫', type: 'nombre',
    rappel: "-1 Melee Pool et Ranged Pool (non cumulatif). Fin de tour : -1 marqueur ; Wait : tous retirés." },
  // Jetons qui ne sont pas des états (jeton: true), affichés de la même façon
  { id: 'virtue', nom: 'Vertu', nomEn: 'Virtue', icone: '🌸', type: 'presence', jeton: true,
    rappel: "Jeton de Vertu (pas un état) : un seul par modèle, dépensé comme un Instant Ki Feat." },
];
