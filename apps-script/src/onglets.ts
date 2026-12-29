/** Onglets du Sheet lus et écrits par le site, avec leurs colonnes. */
export const COLONNES = {
  Adhérents: [
    'ID', 'Nom', 'Prénom', 'Licence en cours', 'Téléphone', 'Urgence nom', 'Urgence lien', 'Urgence téléphone',
    'Alias WhatsApp', 'Est guide', 'Mail', 'Actif',
  ],
  Randos: [
    'ID', 'Type', 'Statut', 'Date', 'Commune', 'Circuit', 'Difficulté', 'Distance km', 'D+', 'ID guide', 'Guide extérieur', 'Commentaires',
    'Présents', 'Nb présents', 'Saisi par', 'Modifié le', 'Mail envoyé le',
  ],
  Présences: ['ID rando', 'ID adhérent ou nom d’invité', 'Type', 'Nom affiché'],
  Paramètres: ['Réglage', 'Valeur', 'Explication'],
  Journal: ['Date', 'Qui', 'Action', 'Détail'],
} as const;

export type Onglet = keyof typeof COLONNES;
