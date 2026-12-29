/** Minuscules, sans accents, tirets, apostrophes ni ponctuation. */
export function normaliser(texte: string): string {
  return texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/œ/gi, 'oe')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function nomComplet(p: { prenom: string; nom: string }): string {
  return `${p.prenom} ${p.nom}`.trim();
}

/** « ALAIN DUPONT-FICTIF » devient « Alain Dupont-Fictif » ; ce qui n'est pas tout en majuscules ne change pas. */
export function sansMajuscules(texte: string): string {
  return texte.replace(/\p{L}{2,}/gu, (m) => (m === m.toUpperCase() ? m[0]! + m.slice(1).toLowerCase() : m));
}
