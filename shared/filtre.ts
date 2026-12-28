import { normaliser } from './noms';
import { saisonDe } from './saison';
import type { Rando } from './types';

export interface Filtre {
  texte: string;
  saison: string;
  /** ID d'un guide, ou EXTERIEUR. */
  guide: string;
  difficulte: string;
}
export const EXTERIEUR = 'exterieur';
export const SANS_FILTRE: Filtre = { texte: '', saison: '', guide: '', difficulte: '' };

/** Randos faites et brouillons, les plus récents d'abord. Chaque mot cherché doit être trouvé quelque part. */
export function filtrerRandos(randos: Rando[], f: Filtre, debutSaison: string, nomGuide: (r: Rando) => string): Rando[] {
  const mots = normaliser(f.texte).split(' ').filter(Boolean);
  return randos
    .filter((r) => {
      if (r.statut === 'annulée') return false;
      if (f.saison && (!r.date || saisonDe(r.date, debutSaison) !== f.saison)) return false;
      if (f.guide && (f.guide === EXTERIEUR ? r.idGuide !== '' : r.idGuide !== f.guide)) return false;
      if (f.difficulte && r.difficulte !== f.difficulte) return false;
      if (mots.length === 0) return true;
      const contenu = normaliser([r.lieu, r.circuit, nomGuide(r), r.commentaires, ...r.presences.map((p) => p.nom)].join(' '));
      return mots.every((m) => contenu.includes(m));
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}
