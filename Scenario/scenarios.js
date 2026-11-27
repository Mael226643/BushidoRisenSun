// Les 12 scénarios du Tournament & Scenario Pack (voir Scenario.md et regles_scenario.md).
//
// Repère : plateau 24" × 24", x de gauche à droite, y du HAUT (bord du Joueur 2) vers le BAS
// (bord du Joueur 1). « Ton bord » des schémas = bord bas = Joueur 1.
//
// Alignement initial, du point de vue des joueurs :
//   'j1'     : Friendly pour le Joueur 1 (Enemy pour le Joueur 2)
//   'neutre' : Neutral
//   'j2'     : Friendly pour le Joueur 2 (Enemy pour le Joueur 1)
//
// objectifs : { x, y, align } — position du CENTRE de l'objectif
// zones     : { x, y, diametre, align, suitObjectif? } — centre de la zone ; suitObjectif = index de
//             l'objectif dont la zone prend l'alignement (Õsatsu)
// tailleObjectifs : 'Small' | 'Large' | 'choix' (Small ou Large, choisi dans le panneau)
// duree     : { type: 'fixed' | 'variable', tours }
// prieres   : jetons de prière par joueur (0 = pas de Prayer)
// vp        : [{ tour: n | 'dernier', texte }]
// resetSP / resetAlignement : tours au début desquels la remise à zéro a lieu

(() => {
  // Dispositions qui reviennent
  const CENTRE = [
    { x: 6, y: 12, align: 'neutre' },
    { x: 12, y: 12, align: 'neutre' },
    { x: 18, y: 12, align: 'neutre' },
  ];
  const CIRCLE = [
    { x: 8, y: 18, align: 'j1' }, { x: 16, y: 18, align: 'j1' },
    { x: 6, y: 12, align: 'neutre' }, { x: 18, y: 12, align: 'neutre' },
    { x: 8, y: 6, align: 'j2' }, { x: 16, y: 6, align: 'j2' },
  ];
  const plusSP = t => ({ tour: t, texte: 'Le plus de SP' });
  const plusObj = t => ({ tour: t, texte: "Le plus d'objectifs" });

  window.SCENARIOS = [
    {
      id: 'depletion', nom: 'Depletion', niveau: 'Basique', type: 'Circle Objective',
      objectifs: CIRCLE, tailleObjectifs: 'choix', zones: [],
      duree: { type: 'variable', tours: 5 }, interactions: 'Prayer (5) – Simple', prieres: 5,
      vp: [plusSP(2), plusSP(3), plusSP('dernier')],
      special: 'Decreasing ; Reset Scenario Points (3, 4)', decreasing: true,
      resetSP: [3, 4], resetAlignement: [], vim: false,
    },
    {
      id: 'sacred-idols', nom: 'Sacred Idols', niveau: 'Basique', type: 'Centre Objective (Small)',
      objectifs: CENTRE, tailleObjectifs: 'Small', zones: [],
      duree: { type: 'fixed', tours: 6 }, interactions: 'Influence – Simple', prieres: 0,
      vp: [plusObj(4), plusObj(5), plusObj(6)],
      special: 'Decreasing', decreasing: true, resetSP: [], resetAlignement: [], vim: false,
    },
    {
      id: 'omaju', nom: 'Omaju', niveau: 'Basique', type: 'Centre Objective (Small)',
      objectifs: CENTRE, tailleObjectifs: 'Small', zones: [],
      duree: { type: 'fixed', tours: 6 }, interactions: 'Influence – Simple', prieres: 0,
      vp: [plusObj(2), plusObj(4), plusObj(6)],
      special: "Reset Alignment (3, 5) ; la première action Influence de la partie (tous joueurs confondus) est Complex",
      decreasing: false, resetSP: [], resetAlignement: [3, 5], vim: false,
    },
    {
      id: 'shin-keii', nom: 'Shin Keii', niveau: 'Basique', type: 'Circle Objective',
      objectifs: CIRCLE, tailleObjectifs: 'choix', zones: [],
      duree: { type: 'fixed', tours: 6 }, interactions: 'Prayer (5) – Simple', prieres: 5,
      vp: [plusSP(2), plusSP(4), plusSP(6)],
      special: 'Reset Scenario Points (3, 5)', decreasing: false,
      resetSP: [3, 5], resetAlignement: [], vim: false,
    },
    {
      id: 'ryodo', nom: 'Ryodo', niveau: 'Basique', type: 'Zone Control',
      objectifs: [], tailleObjectifs: 'Small',
      zones: [
        { x: 20, y: 16, diametre: 4, align: 'j1' },
        { x: 12, y: 12, diametre: 4, align: 'neutre' },
        { x: 4, y: 8, diametre: 4, align: 'j2' },
      ],
      duree: { type: 'fixed', tours: 6 }, interactions: '– (contrôle de zone)', prieres: 0,
      vp: [plusSP(2), plusSP(4), plusSP(6)],
      special: 'Reset Scenario Points (3, 5)', decreasing: false,
      resetSP: [3, 5], resetAlignement: [], vim: false,
    },
    {
      id: 'ryu-seikyuu', nom: 'Ryu-Seikyuu', niveau: 'Basique', type: 'Zone Control',
      objectifs: [], tailleObjectifs: 'Small',
      zones: [
        { x: 5, y: 12, diametre: 4, align: 'neutre' },
        { x: 12, y: 12, diametre: 4, align: 'neutre' },
        { x: 19, y: 12, diametre: 4, align: 'neutre' },
      ],
      duree: { type: 'fixed', tours: 6 }, interactions: '– (contrôle de zone)', prieres: 0,
      vp: [plusSP(2), plusSP(4), plusSP(6)],
      special: 'Reset Scenario Points (2, 4, 6)', decreasing: false,
      resetSP: [2, 4, 6], resetAlignement: [], vim: false,
    },
    {
      id: 'botoku', nom: 'Botokú', niveau: 'Avancé', type: 'Objectives & Zone Control',
      objectifs: [{ x: 6, y: 18, align: 'j1' }, { x: 18, y: 6, align: 'j2' }], tailleObjectifs: 'choix',
      zones: [{ x: 12, y: 12, diametre: 4, align: 'neutre' }],
      duree: { type: 'fixed', tours: 6 }, interactions: 'Prayer (6) – Simple (sur les objectifs)', prieres: 6,
      vp: [plusSP(4), plusSP(5), plusSP(6)],
      special: 'Decreasing ; SP des Prayer et du contrôle de la zone centrale en phase de fin',
      decreasing: true, resetSP: [], resetAlignement: [], vim: false,
    },
    {
      id: 'ichi-no-riten', nom: 'Ichi no Riten', niveau: 'Avancé', type: 'VIM & Zone Control',
      objectifs: [], tailleObjectifs: 'Small',
      zones: [
        { x: 7, y: 14, diametre: 8, align: 'j1' },
        { x: 17, y: 10, diametre: 8, align: 'j2' },
      ],
      duree: { type: 'variable', tours: 5 }, interactions: '– (contrôle de zone)', prieres: 0,
      vp: [plusSP(3), plusSP(5), { tour: 'dernier', texte: 'VIM le plus proche du bord de table adverse' }],
      special: 'Reset Scenario Points (4)', decreasing: false,
      resetSP: [4], resetAlignement: [], vim: true,
    },
    {
      id: 'muzukashi', nom: 'Muzukashí', niveau: 'Avancé', type: 'Circle Objective & VIM',
      objectifs: CIRCLE, tailleObjectifs: 'choix', zones: [],
      duree: { type: 'variable', tours: 5 }, interactions: 'Influence – Simple ; Prayer (5) – Simple', prieres: 5,
      vp: [plusObj(3), plusSP(5), { tour: 'dernier', texte: "VIM le plus proche d'un objectif" }],
      special: 'Decreasing', decreasing: true, resetSP: [], resetAlignement: [], vim: true,
    },
    {
      id: 'seigyo', nom: 'Seigyo', niveau: 'Avancé', type: 'Centre Objective (Small) & VIM',
      objectifs: CENTRE, tailleObjectifs: 'Small', zones: [],
      duree: { type: 'variable', tours: 5 }, interactions: 'Influence – Simple', prieres: 0,
      vp: [plusObj(3), plusObj(5), { tour: 'dernier', texte: 'VIM le plus proche du centre de la table' }],
      special: 'Decreasing', decreasing: true, resetSP: [], resetAlignement: [], vim: true,
    },
    {
      id: 'ninki', nom: 'Ninki', niveau: 'Avancé', type: 'Circle Objective',
      objectifs: CIRCLE, tailleObjectifs: 'choix', zones: [],
      duree: { type: 'fixed', tours: 6 }, interactions: 'Influence – Simple ; Prayer (5) – Simple', prieres: 5,
      vp: [plusObj(4), plusSP(5), plusSP(6)],
      special: 'Reset Scenario Points (6)', decreasing: false,
      resetSP: [6], resetAlignement: [], vim: false,
    },
    {
      id: 'osatsu', nom: 'Õsatsu', niveau: 'Avancé', type: 'Centre Objective (Small) & Zone Control',
      objectifs: CENTRE, tailleObjectifs: 'Small',
      zones: [
        { x: 6, y: 12, diametre: 8, align: 'neutre', suitObjectif: 0 },
        { x: 18, y: 12, diametre: 8, align: 'neutre', suitObjectif: 2 },
      ],
      duree: { type: 'fixed', tours: 6 }, interactions: 'Influence – Complex', prieres: 0,
      vp: [plusObj(4), plusSP(5), plusSP(6)],
      special: "Reset Scenario Points (5, 6) ; chaque zone prend l'alignement de l'objectif en son centre",
      decreasing: false, resetSP: [5, 6], resetAlignement: [], vim: false,
    },
  ];
})();
