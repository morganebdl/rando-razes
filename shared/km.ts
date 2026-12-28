export interface RandoKm {
  id: string;
  statut: 'préparée' | 'terminée' | 'annulée';
  distance: number | null;
  idGuide: string;
}
export interface PresenceKm {
  idRando: string;
  type: 'adhérent' | 'invité';
  idAdherent: string;
}

/** Km par adhérent. Le guide compte une seule fois, même s'il est aussi présent. */
export function kmParAdherent(randos: RandoKm[], presences: PresenceKm[]): Map<string, number> {
  const parRando = new Map<string, Set<string>>();
  for (const p of presences) {
    if (p.type !== 'adhérent' || !p.idAdherent) continue;
    const s = parRando.get(p.idRando) ?? new Set<string>();
    s.add(p.idAdherent);
    parRando.set(p.idRando, s);
  }
  const total = new Map<string, number>();
  for (const r of randos) {
    if (r.statut !== 'terminée' || !r.distance) continue;
    const ids = new Set(parRando.get(r.id));
    if (r.idGuide) ids.add(r.idGuide);
    for (const id of ids) total.set(id, arrondi((total.get(id) ?? 0) + r.distance));
  }
  return total;
}

export const arrondi = (n: number) => Math.round(n * 100) / 100;
