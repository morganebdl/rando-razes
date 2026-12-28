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

/** Un bilan par mois, du premier au dernier mois de rando, mois sans rando compris. */
export function bilanParMois(randos: { date: string; distance: number | null }[]): BilanMois[] {
  const datees = randos.filter((r) => r.date);
  const mois = datees.map((r) => r.date.slice(0, 7)).sort();
  const bilans: BilanMois[] = [];
  for (let m = mois[0]; m !== undefined && m <= mois[mois.length - 1]!; m = decalerMois(m, 1)) {
    const siennes = datees.filter((r) => r.date.startsWith(m!));
    const km = siennes.reduce((s, r) => s + (r.distance ?? 0), 0);
    bilans.push({ mois: m, randos: siennes.length, km: Math.round(km * 100) / 100 });
  }
  return bilans;
}

/** Graduations rondes, de 0 jusqu'au maximum sans le dépasser : la plus haute barre remplit le graphique. */
export function graduations(max: number): number[] {
  const m = Math.max(max, 1);
  const base = 10 ** Math.floor(Math.log10(m));
  const pas = Math.max(1, [0.2, 0.5, 1, 2].map((n) => n * base).find((n) => m / n < 5)!);
  return Array.from({ length: Math.floor(m / pas) + 1 }, (_, i) => i * pas);
}
