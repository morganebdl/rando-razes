export type Statut = 'préparée' | 'terminée' | 'annulée';

export const TYPES = ['Rando', 'Balisage', 'Reconnaissance'] as const;
export type TypeRando = (typeof TYPES)[number];

export const DIFFICULTES = ['Facile', 'Moyen', 'Difficile'] as const;
/** Vide : non renseignée (brouillons, randos d'avant le site). */
export type Difficulte = (typeof DIFFICULTES)[number] | '';

export interface Presence {
  type: 'adhérent' | 'invité';
  /** Vide pour un invité. */
  idAdherent: string;
  nom: string;
}

export interface Rando {
  id: string;
  type: TypeRando;
  statut: Statut;
  /** AAAA-MM-JJ */
  date: string;
  /** La commune. */
  lieu: string;
  /** Facultatif. */
  circuit: string;
  difficulte: Difficulte;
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
  estGuide: boolean;
  actif: boolean;
}

export interface Contact {
  /** Vide pour un invité : son contact ne peut pas être enregistré. */
  idAdherent: string;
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
