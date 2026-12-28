/** Lecture des nombres : stricte pour la saisie, prudente pour l'historique. */

/** Saisie d'un guide : chiffres, avec une virgule ou un point. Sinon null. */
export function lireNombre(saisie: string): number | null {
  const net = saisie.trim();
  return /^\d+([.,]\d+)?$/.test(net) ? Number(net.replace(',', '.')) : null;
}

export interface Lecture {
  valeur: number | null;
  /** Faux : à faire valider. */
  sur: boolean;
  raison: string;
}

export interface LectureDenivele extends Lecture {
  /** Descente, quand elle est écrite. */
  descente: number | null;
}

const versNombre = (t: string) => Number(t.replace(/\s/g, '').replace(',', '.'));

export function lireDistanceAncienne(texte: string): Lecture {
  const net = texte.trim();
  if (!net) return { valeur: null, sur: false, raison: 'Distance vide' };
  const nombres = net.match(/\d+(?:[.,]\d+)?/g) ?? [];
  if (nombres.length === 0) return { valeur: null, sur: false, raison: 'Aucun nombre dans la distance' };
  const valeur = versNombre(nombres[0]!);
  if (nombres.length > 1) {
    return { valeur, sur: false, raison: `${nombres.length} nombres dans le texte : le premier est proposé` };
  }
  if (!/^\d+(?:[.,]\d+)?\s*(?:kms?|kilom[eè]tres?)?\.?$/i.test(net)) {
    return { valeur, sur: false, raison: 'Texte autour du nombre' };
  }
  if (valeur === 0) return { valeur, sur: false, raison: 'Distance à zéro' };
  if (valeur > 40) return { valeur, sur: false, raison: 'Distance de plus de 40 km' };
  return { valeur, sur: true, raison: '' };
}

export function lireDeniveleAncien(texte: string): LectureDenivele {
  const net = texte.trim();
  if (!net) return { valeur: null, descente: null, sur: true, raison: 'Dénivelé non renseigné' };

  const n = String.raw`(\d{1,3}(?:\s\d{3})+|\d+(?:,\d+)?)\s*m?`;
  const deux = net.match(new RegExp(String.raw`^\+\s*${n}\s*[/;, ]?\s*[-–−]\s*${n}\.?$`, 'i'));
  if (deux) {
    return { valeur: versNombre(deux[1]!), descente: versNombre(deux[2]!), sur: true, raison: '' };
  }
  const un = net.match(new RegExp(String.raw`^(?:\+\s*/?\s*[-–−]|±|\+)?\s*${n}(?:[eè]tres?)?\.?$`, 'i'));
  if (un) {
    const valeur = versNombre(un[1]!);
    return valeur > 2000
      ? { valeur, descente: null, sur: false, raison: 'Dénivelé de plus de 2 000 m' }
      : { valeur, descente: null, sur: true, raison: '' };
  }
  const premier = net.match(/\d+/);
  return {
    valeur: premier ? Number(premier[0]) : null,
    descente: null,
    sur: false,
    raison: premier ? 'Dénivelé difficile à lire : le premier nombre est proposé' : 'Aucun nombre dans le dénivelé',
  };
}

/** 8.5 devient « 8,5 ». */
export function ecrireNombre(n: number): string {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}
