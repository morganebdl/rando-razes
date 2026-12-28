import { nomComplet } from './noms';
import type { Rando } from './types';

/** « Mes randos » : celles que je guide, et les brouillons que j'ai créés pour un autre guide. */
export function estMienne(r: Rando, guide: { id: string; prenom: string; nom: string }): boolean {
  return r.idGuide === guide.id || (r.statut === 'préparée' && peutModifier(r, guide));
}

/** Une rando se modifie par son guide, ou par le guide qui l'a saisie (utile pour un guide extérieur). */
export function peutModifier(r: Rando, guide: { id: string; prenom: string; nom: string }): boolean {
  return r.idGuide === guide.id || r.saisiPar === nomComplet(guide);
}
