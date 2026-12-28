/** Rapprochement des noms écrits à la main avec la liste des adhérents. */

export interface Personne {
  id: string;
  nom: string;
  prenom: string;
  /** Écriture exacte utilisée dans l'ancien formulaire, si elle existe. */
  affiche?: string;
}

export type Rapprochement =
  | { statut: 'exact' | 'variante' | 'proche'; personne: Personne; raison: string }
  | { statut: 'ambigu'; candidats: Personne[]; raison: string }
  | { statut: 'inconnu'; raison: string };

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

/** Même clé pour « Jean Dupont » et « DUPONT Jean ». */
export function cleNom(texte: string): string {
  return normaliser(texte).split(' ').sort().join(' ');
}

export function nomComplet(p: { prenom: string; nom: string }): string {
  return `${p.prenom} ${p.nom}`.trim();
}

export function distanceEdition(a: string, b: string): number {
  let avant = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const ligne = [i];
    for (let j = 1; j <= b.length; j++) {
      ligne[j] = Math.min(
        avant[j]! + 1,
        ligne[j - 1]! + 1,
        avant[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    avant = ligne;
  }
  return avant[b.length]!;
}

export function ressemblance(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  return max === 0 ? 0 : 1 - distanceEdition(a, b) / max;
}

const SEUIL_PROCHE = 0.75;
/** En dessous de cet écart, deux candidats sont jugés impossibles à départager. */
const ECART_MINIMAL = 0.1;

export function rapprocher(texte: string, personnes: Personne[]): Rapprochement {
  const net = texte.trim();
  const cle = cleNom(net);
  if (!cle) return { statut: 'inconnu', raison: 'Nom vide' };

  const identiques = personnes.filter((p) => (p.affiche ?? nomComplet(p)).trim() === net);
  if (identiques.length === 1) {
    return { statut: 'exact', personne: identiques[0]!, raison: 'Écriture identique' };
  }

  const memes = personnes.filter(
    (p) => cleNom(nomComplet(p)) === cle || (p.affiche !== undefined && cleNom(p.affiche) === cle),
  );
  if (memes.length === 1) {
    return {
      statut: 'variante',
      personne: memes[0]!,
      raison: 'Même nom, écrit autrement (accents, majuscules, tirets ou ordre)',
    };
  }
  if (memes.length > 1) {
    return { statut: 'ambigu', candidats: memes, raison: 'Plusieurs adhérents portent ce nom' };
  }

  const mots = normaliser(net);
  if (!mots.includes(' ')) {
    const parMot = personnes.filter((p) => normaliser(p.prenom) === mots || normaliser(p.nom) === mots);
    if (parMot.length === 1) {
      return { statut: 'proche', personne: parMot[0]!, raison: 'Un seul adhérent a ce prénom ou ce nom' };
    }
    if (parMot.length > 1) {
      return { statut: 'ambigu', candidats: parMot, raison: 'Plusieurs adhérents ont ce prénom ou ce nom' };
    }
  }

  const notes = personnes
    .map((p) => {
      const nom = normaliser(p.nom);
      const memeNom = nom !== '' && ` ${mots} `.includes(` ${nom} `);
      const note = ressemblance(cle, cleNom(nomComplet(p)));
      return { p, memeNom, note: memeNom ? Math.max(note, 0.8) : note };
    })
    .filter((n) => n.note >= SEUIL_PROCHE)
    .sort((a, b) => b.note - a.note);

  const premier = notes[0];
  if (!premier) return { statut: 'inconnu', raison: 'Aucun adhérent ne ressemble à ce nom' };
  const rivaux = notes.filter((n) => premier.note - n.note < ECART_MINIMAL);
  if (rivaux.length > 1) {
    return {
      statut: 'ambigu',
      candidats: rivaux.map((n) => n.p),
      raison: 'Plusieurs adhérents ressemblent à ce nom',
    };
  }
  return {
    statut: 'proche',
    personne: premier.p,
    raison: premier.memeNom
      ? 'Même nom de famille, prénom différent : prénom d’usage, ou une autre personne de la famille ?'
      : 'Écriture très proche',
  };
}
