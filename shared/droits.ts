import { nomComplet } from './noms';
import type { Rando } from './types';

/** Une rando se modifie par son guide, ou par le guide qui l'a saisie (utile pour un guide extérieur). */
export function peutModifier(r: Rando, guide: { id: string; prenom: string; nom: string }): boolean {
  return r.idGuide === guide.id || r.saisiPar === nomComplet(guide);
}
