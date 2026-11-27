// Liste des décors disponibles (catalogue), chargée au démarrage du plateau.
// Le joueur choisit ensuite quels décors poser sur la table, et où (panneau « Décors »).
//
// Pour chaque décor :
//   nom        : nom affiché
//   passage    : 'Impassable' | 'Difficult' | 'Normal' | 'Ideal'
//   visibilite : 'Clear' | 'Blocking' | 'Obscuring' | 'Enhancing'
//   taille     : 'Zero' | 'Tiny' | 'Small' | 'Medium' | 'Large' | 'Huge'
//   forme      : 'rect' (largeur × profondeur, en pouces) ou 'rond' (diametreMm, en mm)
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
  { nom: 'Maison / temple', passage: 'Impassable', visibilite: 'Blocking', taille: 'Huge',
    forme: 'rect', largeur: 6, profondeur: 5, couleur: '#7a5638', role: 'Gros bloqueur de vue' },
  { nom: 'Rocher', passage: 'Impassable', visibilite: 'Blocking', taille: 'Large',
    forme: 'rect', largeur: 3, profondeur: 3, couleur: '#7d7d78', role: 'Deuxième bloqueur, plus petit' },
  { nom: 'Mare ou rizière', passage: 'Difficult', visibilite: 'Clear', taille: 'Zero',
    forme: 'rect', largeur: 6, profondeur: 4, couleur: '#3f7fb0', role: 'Ralentit sans cacher' },
  { nom: 'Bosquet de bambous', passage: 'Difficult', visibilite: 'Obscuring', taille: 'Large',
    forme: 'rect', largeur: 5, profondeur: 4, couleur: '#3d7a3a', role: 'Couvert contre le tir' },
  { nom: 'Colline', passage: 'Normal', visibilite: 'Enhancing', taille: 'Large',
    forme: 'rect', largeur: 7, profondeur: 5, couleur: '#a08a52',
    role: 'Hauteur : Reach en mêlée, vue au-dessus des petits éléments' },
  { nom: 'Haie basse ou muret', passage: 'Difficult', visibilite: 'Blocking', taille: 'Tiny',
    forme: 'rect', largeur: 5, profondeur: 1, couleur: '#2f5a2c', role: 'Couvert sans bloquer la vue' },
  { nom: 'Statue ou lanterne de pierre', passage: 'Impassable', visibilite: 'Blocking', taille: 'Medium',
    forme: 'rond', diametreMm: 40, couleur: '#9a9a94', role: 'Petit obstacle, utile près du centre' },
  { nom: 'Chemin pavé', passage: 'Ideal', visibilite: 'Clear', taille: 'Zero',
    forme: 'rect', largeur: 8, profondeur: 2, couleur: '#c8b88e', role: '+2" au mouvement, facultatif' },
];
