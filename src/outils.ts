import { nomComplet, sansMajuscules } from '../shared/noms';
import type { Rando } from '../shared/types';

export const aujourdhui = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** « samedi 3 octobre 2026 » */
export const dateLongue = (iso: string) =>
  iso
    ? new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    : 'Date inconnue';

/** Fonctionne aussi sur une adresse locale, où crypto.randomUUID n'existe pas. */
export const nouvelId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((o) => o.toString(16).padStart(2, '0')).join('');

export const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;

export const aller = (chemin: string) => {
  location.hash = chemin;
};

export function nbPresents(r: Rando): number {
  const guideEnPlus = r.idGuide ? !r.presences.some((p) => p.idAdherent === r.idGuide) : r.guideExterieur !== '';
  return r.presences.length + (guideEnPlus ? 1 : 0);
}

/** Vrai quand le formulaire contient une saisie pas encore enregistrée. */
export const formulaire = { modifie: false };

/** Nom tel qu'on le montre à l'écran. */
export const nomAffiche = (p: { prenom: string; nom: string }) => sansMajuscules(nomComplet(p));
