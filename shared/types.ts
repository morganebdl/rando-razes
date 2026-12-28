export type Statut = 'préparée' | 'terminée' | 'annulée';

export interface Presence {
  type: 'adhérent' | 'invité';
  /** Vide pour un invité. */
  idAdherent: string;
  nom: string;
}

export interface Rando {
  id: string;
  statut: Statut;
  /** AAAA-MM-JJ */
  date: string;
  lieu: string;
  distance: number | null;
  denivele: number | null;
  idGuide: string;
  guideExterieur: string;
  commentaires: string;
  presences: Presence[];
  saisiPar: string;
  mailEnvoyeLe: string;
}

/** Ce que tous les guides reçoivent : ni téléphone, ni mail, ni contact d'urgence. */
export interface Membre {
  id: string;
  prenom: string;
  nom: string;
  licence: boolean;
  estGuide: boolean;
  actif: boolean;
}

export interface Contact {
  nom: string;
  urgenceNom: string;
  urgenceLien: string;
  urgenceTel: string;
}

export interface Accueil {
  guide: { id: string; prenom: string; nom: string };
  membres: Membre[];
  randos: Rando[];
  /** JJ/MM */
  debutSaison: string;
}

export type EtatMail = 'envoyé' | 'désactivé' | 'échec' | 'non demandé';
