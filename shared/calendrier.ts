/** Les mois s'écrivent AAAA-MM, les jours AAAA-MM-JJ. */

export function decalerMois(mois: string, n: number): string {
  return new Date(Date.UTC(Number(mois.slice(0, 4)), Number(mois.slice(5, 7)) - 1 + n, 1)).toISOString().slice(0, 7);
}

/** Jours du mois, précédés de cases vides pour que la première colonne soit un lundi. */
export function casesDuMois(mois: string): (string | null)[] {
  const premier = new Date(`${mois}-01T00:00:00Z`);
  const vides = (premier.getUTCDay() + 6) % 7;
  const nb = new Date(Date.UTC(premier.getUTCFullYear(), premier.getUTCMonth() + 1, 0)).getUTCDate();
  return [
    ...Array<null>(vides).fill(null),
    ...Array.from({ length: nb }, (_, i) => `${mois}-${String(i + 1).padStart(2, '0')}`),
  ];
}

export interface BilanMois {
  mois: string;
  randos: number;
  km: number;
}

/** Les douze mois d'une année, mois sans rando compris. */
export function bilanAnnee(randos: { date: string; distance: number | null }[], annee: number): BilanMois[] {
  return Array.from({ length: 12 }, (_, i) => {
    const mois = `${annee}-${String(i + 1).padStart(2, '0')}`;
    const siennes = randos.filter((r) => r.date.startsWith(mois));
    const km = siennes.reduce((s, r) => s + (r.distance ?? 0), 0);
    return { mois, randos: siennes.length, km: Math.round(km * 100) / 100 };
  });
}

/** Graduations rondes, de 0 jusqu'au maximum sans le dépasser : la plus haute barre remplit le graphique. */
export function graduations(max: number): number[] {
  const m = Math.max(max, 1);
  const base = 10 ** Math.floor(Math.log10(m));
  const pas = Math.max(1, [0.2, 0.5, 1, 2].map((n) => n * base).find((n) => m / n < 5)!);
  return Array.from({ length: Math.floor(m / pas) + 1 }, (_, i) => i * pas);
}
