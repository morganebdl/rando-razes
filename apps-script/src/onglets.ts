/** Structure des nouveaux onglets. */
export const COLONNES = {
  Adhérents: [
    'ID', 'Nom', 'Prénom', 'Licence en cours', 'Téléphone', 'Urgence nom', 'Urgence lien', 'Urgence téléphone',
    'Alias WhatsApp', 'Est guide', 'Mail', 'Actif',
  ],
  Randos: [
    'ID', 'Statut', 'Date', 'Commune', 'Circuit', 'Difficulté', 'Distance km', 'D+', 'D-', 'ID guide', 'Guide extérieur', 'Commentaires',
    'Présents', 'Nb présents', 'Saisi par', 'Modifié le', 'Mail envoyé le',
  ],
  Présences: ['ID rando', 'ID adhérent ou nom d’invité', 'Type', 'Nom affiché'],
  Paramètres: ['Réglage', 'Valeur', 'Explication'],
  Journal: ['Date', 'Qui', 'Action', 'Détail'],
} as const;

export type Onglet = keyof typeof COLONNES;

/** Colonnes gardées en texte, pour ne pas perdre le 0 des téléphones. */
export const EN_TEXTE = ['ID', 'Téléphone', 'Urgence téléphone', 'ID guide', 'ID rando', 'ID adhérent ou nom d’invité'];
export const CASES = ['Est guide', 'Actif'];

const VARIABLES =
  '{{date}}, {{lieu}} (commune et circuit), {{commune}}, {{circuit}}, {{difficulte}}, {{distance}}, {{denivele}}, {{guide}}, {{nb_presents}}, {{presents}}, {{invites}}, {{commentaires}}';

export const PARAMETRES: [string, string, string][] = [
  ['Envoi activé', 'non', 'Écrivez « oui » pour que les mails de rando partent. Laissez « non » pendant les essais.'],
  ['Destinataires', '', 'Adresses qui reçoivent chaque compte rendu, séparées par des virgules.'],
  ['Copies', '', 'Adresses en copie, séparées par des virgules. Peut rester vide.'],
  ['Guide en copie', 'oui', '« oui » : le guide de la rando reçoit aussi le mail.'],
  ['Nom de l’expéditeur', 'Les Randonneurs du Razès et du Limouxin', 'Nom affiché dans la boîte mail de ceux qui reçoivent.'],
  ['Objet', 'Rapport de rando du {{date}}', `Objet du mail. Mots remplacés automatiquement : ${VARIABLES}`],
  [
    'Corps du mail',
    `Liste des personnes présentes à la rando du {{date}} à {{lieu}}

👣 Animateur : {{guide}}

📅 Date : {{date}}
📍 Lieu : {{lieu}}
🚶 Distance : {{distance}} km
⛰️ Dénivelé : +/- {{denivele}} m
🥾 Difficulté : {{difficulte}}

Commentaires : {{commentaires}}

👥 Présents ({{nb_presents}}) :
{{presents}}

Invités :
{{invites}}`,
    `Texte du mail. Mots remplacés automatiquement : ${VARIABLES}`,
  ],
  ['Début de saison', '01/09', 'Jour et mois où commence une saison. Sert à classer les randos dans l’historique.'],
];
