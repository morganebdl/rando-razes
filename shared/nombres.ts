/** Saisie d'un guide : chiffres, avec une virgule ou un point. Sinon null. */
export function lireNombre(saisie: string): number | null {
  const net = saisie.trim();
  return /^\d+([.,]\d+)?$/.test(net) ? Number(net.replace(',', '.')) : null;
}

/** 8.5 devient « 8,5 ». */
export function ecrireNombre(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}
