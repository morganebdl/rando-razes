import { normaliser } from './noms';

/** Erreur dont le message peut être montré tel quel à l'utilisateur. */
export class ErreurClaire extends Error {
  constructor(message: string, public code = 'refus') {
    super(message);
  }
}

/** Repère chaque colonne par son en-tête, jamais par sa position. */
export function indexColonnes(entetes: unknown[], voulues: string[], onglet: string): Record<string, number> {
  const presents = entetes.map((e) => normaliser(String(e ?? '')));
  const index: Record<string, number> = {};
  const manquantes: string[] = [];
  for (const colonne of voulues) {
    // L'écriture exacte d'abord : sans leurs signes, « D+ » et « D- » se confondent.
    const exact = entetes.findIndex((e) => String(e ?? '').trim() === colonne);
    const i = exact >= 0 ? exact : presents.indexOf(normaliser(colonne));
    if (i < 0) manquantes.push(`« ${colonne} »`);
    else index[colonne] = i;
  }
  if (manquantes.length > 0) {
    throw new ErreurClaire(
      `Dans l’onglet « ${onglet} », il manque ${manquantes.length > 1 ? 'les colonnes' : 'la colonne'} ${manquantes.join(', ')}. ` +
        'Vérifiez que l’en-tête n’a pas été renommé ou supprimé.\n\n' +
        `En-têtes trouvés : ${entetes.map((e) => String(e ?? '').trim()).filter(Boolean).join(' | ')}`,
      'colonne',
    );
  }
  return index;
}

/** Empêche une valeur saisie d'être interprétée comme une formule par le Sheet. */
export function neutraliser<T>(valeur: T): T | string {
  return typeof valeur === 'string' && /^\s*[=+\-@]/.test(valeur) ? `'${valeur}` : valeur;
}

export function estOui(valeur: unknown): boolean {
  return valeur === true || ['oui', 'x', 'true', 'vrai', '1'].includes(normaliser(String(valeur ?? '')));
}
