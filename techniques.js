// Techniques spéciales de mêlée (Special Attacks / Special Defences) proposées dans le choix secret
// « ⚔ Mêlée » et dans la fenêtre « Dés de mêlée ». Textes d'effet en anglais, repris du fichier local
// « Special Techniques » (règles + errata). « Bluff » (aucune technique) est ajouté par l'application.
// Données seulement : aucune règle n'est appliquée (coût en dés, une seule technique par échange…).
'use strict';
window.TECHNIQUES = {
  attaques: [
    { nom: 'Combo', effet: 'After the Damage Roll, subtract 2 from the Success Level (SL). While the SL is still 0 or more, roll damage again. If the starting SL was 0 or 1, make one extra roll at SL 0. "When damage is caused" effects trigger on each roll.', degats: 'Multiple rolls' },
    { nom: 'Critical', effet: 'If every die in the Damage Roll shows the same number, the Defender is removed from play.', degats: 'Normal, plus possible removal' },
    { nom: 'Drag', effet: 'The Attacker moves 1" directly away from the Defender, then the Defender moves 1" directly towards the Attacker.', degats: 'None' },
    { nom: 'Dual', effet: 'Make one extra Damage Roll at the same SL.', degats: '2 rolls' },
    { nom: 'Forceback', effet: 'The Defender moves 1" directly away, then the Attacker follows 1".', degats: 'Half Wounds (the errata text is unclear: possibly no Damage Roll)' },
    { nom: 'Grapple', effet: 'The Defender gets a Held marker and can\'t attack for the rest of this exchange.', degats: 'None' },
    { nom: 'Powerful', effet: '+3 to the Damage Roll.', degats: 'Increased' },
    { nom: 'Push', effet: 'The Defender moves directly away until it leaves the Attacker\'s ZoC.', degats: 'None' },
    { nom: 'Sidestep', effet: 'The Attacker may leave BtB and move away until it leaves the Defender\'s ZoC.', degats: 'None' },
    { nom: 'Slam', effet: 'The Defender moves D3" directly away (it was a flat 3" before the errata) and becomes Prone.', degats: 'Half Wounds' },
    { nom: 'Stun', effet: 'The Defender gets a Stunned marker after the Damage Roll.', degats: 'Normal' },
    { nom: 'Sweep', effet: 'The Defender becomes Prone.', degats: 'Half Wounds' },
    { nom: 'Throw', effet: 'The Defender moves D2" in a straight line (a flat 2" before the errata) and becomes Prone.', degats: 'Half Wounds' },
    { nom: 'Ivory Prison', exceptionnelle: true, effet: 'Removes a target that is neither Insignificant nor Soulless from play and puts a Prone, non-unique Kairai under your control in its place.' },
    { nom: 'Gokusatsu', exceptionnelle: true, effet: 'Removes both the Attacker and the Defender from play. It does nothing if the enemy model also has this attack.' },
  ],
  defenses: [
    { nom: 'Counterstrike', effet: 'Only works if the Attacker put at least one die into Attack. Subtract 2 from the Defence\'s SL; if the result is 0 or more, make a Damage Roll against the Attacker at that SL.' },
    { nom: 'Drag', effet: 'The Defender moves 1" directly away from the Attacker, then the Attacker is moved into BtB with the Defender.' },
    { nom: 'Forceback', effet: 'The Attacker moves 1" directly away from the Defender, then the Defender moves into BtB with it.' },
    { nom: 'Grapple', effet: 'The Attacker gets a Held marker (added by the errata).' },
    { nom: 'Push', effet: 'The Attacker moves directly away until it leaves the Defender\'s ZoC.' },
    { nom: 'Sidestep', effet: 'The Defender may leave BtB and move away until it leaves the Attacker\'s ZoC.' },
    { nom: 'Sweep', effet: 'The Attacker becomes Prone.' },
    { nom: 'Throw', effet: 'The Attacker moves D2" in a straight line (a flat 2" before the errata) and becomes Prone.' },
    { nom: 'Eagle\'s Flight', exceptionnelle: true, effet: 'After the exchange, the model may move 3".' },
    { nom: 'Web', exceptionnelle: true, effet: 'The enemy model can\'t move until the end of the current activation.' },
  ],
};
