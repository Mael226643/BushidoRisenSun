// Bandes d'EXEMPLE (en lecture seule dans l'application).
//
// Les bandes se créent et se modifient désormais dans l'application : étape de mise en place
// « Bandes » → ＋ Nouvelle bande / ✎ Éditer. Elles sont enregistrées dans le navigateur et peuvent
// être exportées / importées en fichier .json.
//
// Ce fichier fournit seulement les deux bandes proposées par défaut : "liste1" devient la bande
// « Exemple Joueur 1 », "liste2" la bande « Exemple Joueur 2 » (couleur reprise de « couleur »).
//
// Pour chaque socle :
//   nom    : nom du modèle, affiché au survol (facultatif, indépendant de la taille)
//   taille : diamètre du socle en mm — 30 (Small), 40 (Medium), 50 (Large) ou 60 (Huge)
//   deplacement : portée de déplacement maximale en pouces (inch)
//   cloudwalk : true si le modèle a le trait Cloudwalk (facultatif, false par défaut) :
//               il ignore les autres modèles et les zones de contrôle pendant son mouvement,
//               mais ne peut pas finir sur un autre socle
//   aware  : true si le modèle a le trait Aware (facultatif, false par défaut) :
//            sa ligne de vue s'étend à 360° autour de son socle (mode Tir)
//   intangible  : true — pendant le mouvement, ignore figurines, terrain et zones de contrôle
//                 (ne peut finir ni sur une figurine ni sur un décor Impassable) ; peut quitter le
//                 contact librement et ignore le contact pour déclarer une action
//   evasive     : true — ignore les zones de contrôle ennemies (mouvement et déclaration d'action)
//   agile       : true — peut quitter le contact sans Disengage et ignorer le contact pour déclarer
//                 une action
//   splitAttack : true — trait Split Attack (en mêlée / charge, les zones de contrôle ne bloquent pas)
//   flank       : true — trait Flank : peut rester Elsewhere au déploiement et arriver plus tard
//                 par un bord neutre (choix à l'étape Déploiement)
//   (tous les traits sont facultatifs, false par défaut)
//   vie    : points de vie maximum (facultatif, 5 par défaut) — en partie, les PV partent pleins
//   ki     : Ki maximum (facultatif, 6 par défaut) — en partie, le Ki part à 0
//
// Une liste peut contenir jusqu'à 15 socles (les suivants sont ignorés), de tailles quelconques.
window.SOCLES = {
  liste1: {
    nom: 'Joueur 1',
    couleur: '#4a78c2',
    socles: [
      { nom: 'Modèle 1', taille: 30, deplacement: 4, vie: 5, ki: 6, cloudwalk: true },
      { nom: 'Modèle 2', taille: 40, deplacement: 4, vie: 5, ki: 6 },
      { nom: 'Modèle 3', taille: 50, deplacement: 4, vie: 5, ki: 6, flank: true },
      { nom: 'Modèle 4', taille: 60, deplacement: 4, vie: 5, ki: 6 },
    ],
  },
  liste2: {
    nom: 'Joueur 2',
    couleur: '#b04a4a',
    socles: [
      { nom: 'Modèle 1', taille: 30, deplacement: 4, vie: 5, ki: 6, cloudwalk: true },
      { nom: 'Modèle 2', taille: 40, deplacement: 4, vie: 5, ki: 6 },
      { nom: 'Modèle 3', taille: 50, deplacement: 4, vie: 5, ki: 6, flank: true },
      { nom: 'Modèle 4', taille: 60, deplacement: 4, vie: 5, ki: 6 },
    ],
  },
};
