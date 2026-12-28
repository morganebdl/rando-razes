import type { AncienneReponse } from './reprise';
import { ErreurClaire } from './tableau';

/** Corrections décidées à la main. Clé : date et heure de la réponse, AAAAMMJJhhmm. */
export type Corrections = Record<
  string,
  Partial<Pick<AncienneReponse, 'date' | 'lieu' | 'distance' | 'guide' | 'commentaires'>> & {
    remplacer?: Record<string, string>;
    ajouter?: string[];
  }
>;

export function corriger(reponses: AncienneReponse[], corrections: Corrections): AncienneReponse[] {
  const restantes = new Set(Object.keys(corrections));
  const resultat = reponses.map((r) => {
    const cle = r.horodateur.slice(0, 12);
    const c = corrections[cle];
    if (!c) return r;
    restantes.delete(cle);
    const { remplacer = {}, ajouter = [], ...champs } = c;
    const noms = r.presents.split(',').map((n) => n.trim()).filter(Boolean).map((n) => remplacer[n] ?? n);
    return {
      ...r,
      ...champs,
      dateBrute: champs.date ? champs.date.split('-').reverse().join('/') : r.dateBrute,
      presents: [...new Set([...noms, ...ajouter])].join(', '),
    };
  });
  if (restantes.size > 0) {
    throw new ErreurClaire(`Des corrections ne correspondent à aucune réponse : ${[...restantes].join(', ')}. Rien n’a été écrit.`);
  }
  return resultat;
}
