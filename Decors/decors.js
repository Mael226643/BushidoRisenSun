// Liste des décors disponibles (catalogue), chargée au démarrage du plateau.
// Le joueur choisit ensuite quels décors poser sur la table, et où (panneau « Décors »).
//
// Pour chaque décor :
//   nom        : nom affiché (sert aussi à compter les décors du même type posés sur la table)
//   passage    : 'Impassable' | 'Difficult' | 'Normal' | 'Ideal'
//   visibilite : 'Clear' | 'Blocking' | 'Obscuring' | 'Enhancing'
//   taille     : 'Zero' | 'Tiny' | 'Small' | 'Medium' | 'Large' | 'Huge'
//   forme      : 'rect' (largeur × profondeur, en pouces) ou 'rond' (diametreMm, en mm)
//   max        : nombre maximum de décors de ce type sur la table (pool commun aux deux joueurs ;
//                objectifs de scénario et terrains de bande non comptés) ; 2 si absent
//   couleur    : couleur d'affichage (facultatif)
//   role       : description affichée au survol (facultatif)
//   restreint  : true si une figurine ne peut pas y finir son mouvement (mur, Void Rift…) ;
//                facultatif, les décors Impassable sont toujours restreints
//
// Règles de placement vérifiées sur la table :
//   - les décors sont à au moins 3" les uns des autres ;
//   - un décor restreint ne peut pas être dans une zone de scénario ni à moins de 3" d'un objectif.
//
// Effets appliqués sur le plateau (sauf pour les modèles Cloudwalk) :
//   Impassable : ne peut pas être traversé ni occupé
//   Difficult  : chaque pouce parcouru dedans compte double
//   Ideal      : le traverser en marche, course ou charge donne +2" au mouvement
// La visibilité et la taille sont enregistrées et affichées, leurs effets viendront plus tard.
window.DECORS = [
  { nom: 'Rocher', passage: 'Impassable', visibilite: 'Blocking', taille: 'Large',
    forme: 'rect', largeur: 1.5, profondeur: 2, max: 2, couleur: '#7d7d78', role: 'Bloqueur de vue' },
  { nom: 'Mare', passage: 'Difficult', visibilite: 'Clear', taille: 'Zero',
    forme: 'rect', largeur: 1, profondeur: 2, max: 2, couleur: '#3f7fb0', role: 'Ralentit sans cacher' },
  { nom: 'Bosquet de bambous', passage: 'Difficult', visibilite: 'Obscuring', taille: 'Large',
    forme: 'rect', largeur: 1, profondeur: 2, max: 2, couleur: '#3d7a3a', role: 'Couvert contre le tir' },
  { nom: 'Haie basse ou muret', passage: 'Difficult', visibilite: 'Blocking', taille: 'Tiny',
    forme: 'rect', largeur: 1, profondeur: 2, max: 2, couleur: '#2f5a2c', role: 'Couvert sans bloquer la vue' },
  { nom: 'Statue ou lanterne de pierre', passage: 'Impassable', visibilite: 'Blocking', taille: 'Medium',
    forme: 'rond', diametreMm: 40, max: 2, couleur: '#9a9a94', role: 'Petit obstacle, utile près du centre' },
];
