import { normaliser } from './noms';
import type { Rando } from './types';

/** Randos où l'adhérent était présent ou guide. */
export function randosDe(randos: Rando[], idAdherent: string): Rando[] {
  return randos.filter((r) => r.idGuide === idAdherent || r.presences.some((p) => p.idAdherent === idAdherent));
}

export interface Commune {
  cle: string;
  nom: string;
  randos: Rando[];
}

/** Randos groupées par commune, les plus visitées d'abord. « saint lary » et « Saint-Lary » ne font qu'une. */
export function parCommune(randos: Rando[]): Commune[] {
  const communes = new Map<string, Commune>();
  for (const r of randos) {
    const cle = normaliser(r.lieu);
    const c = communes.get(cle) ?? { cle, nom: r.lieu, randos: [] };
    c.randos.push(r);
    communes.set(cle, c);
  }
  return [...communes.values()].sort((a, b) => b.randos.length - a.randos.length || a.nom.localeCompare(b.nom, 'fr'));
}
