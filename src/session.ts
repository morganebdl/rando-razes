export interface Guide {
  id: string;
  prenom: string;
  nom: string;
}
export interface Session {
  jeton: string;
  guide: Guide;
}
const CLE = 'rando.session';

export function lireSession(): Session | null {
  try {
    return JSON.parse(localStorage.getItem(CLE) ?? 'null') as Session | null;
  } catch {
    return null;
  }
}
export const garderSession = (s: Session) => localStorage.setItem(CLE, JSON.stringify(s));

/** Efface tout ce que l'application garde sur le téléphone. */
export function toutEffacer(): void {
  for (const cle of Object.keys(localStorage)) if (cle.startsWith('rando.')) localStorage.removeItem(cle);
}
