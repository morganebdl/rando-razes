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

/** Haut de l'axe : une valeur ronde juste au-dessus du maximum, facile à couper en deux. */
export function hautAxe(max: number): number {
  const base = 10 ** Math.floor(Math.log10(Math.max(max, 1)));
  return [1, 2, 4, 6, 8, 10].map((n) => n * base).find((n) => n >= max) ?? 10 * base;
}
