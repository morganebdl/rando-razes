import { ecrireNombre } from './nombres';
import { ErreurClaire } from './tableau';
import type { Rando } from './types';

export const VARIABLES = [
  'type', 'date', 'lieu', 'commune', 'circuit', 'difficulte', 'distance', 'denivele', 'guide', 'nb_presents', 'presents', 'invites', 'commentaires',
] as const;

export const dateFr = (iso: string) => iso.split('-').reverse().join('/');

/** Le guide figure toujours dans les présents, une seule fois. */
export function listerPresents(r: Rando, nomDe: (id: string) => string): { presents: string[]; invites: string[]; guide: string } {
  const guide = r.idGuide ? nomDe(r.idGuide) : r.guideExterieur;
  const adherents = new Map(r.presences.filter((p) => p.idAdherent).map((p) => [p.idAdherent, p.nom]));
  if (r.idGuide) adherents.set(r.idGuide, guide);
  const presents = [...adherents.values()];
  if (!r.idGuide && guide) presents.push(guide);
  const tri = (a: string, b: string) => a.localeCompare(b, 'fr');
  return { guide, presents: presents.sort(tri), invites: r.presences.filter((p) => !p.idAdherent).map((p) => p.nom).sort(tri) };
}

export function valeursMail(r: Rando, nomDe: (id: string) => string): Record<string, string> {
  const l = listerPresents(r, nomDe);
  return {
    type: r.type,
    date: dateFr(r.date),
    // « lieu » réunit les deux : les modèles déjà écrits montrent le circuit sans être modifiés.
    lieu: r.circuit ? `${r.lieu} (${r.circuit})` : r.lieu,
    commune: r.lieu,
    circuit: r.circuit || 'non renseigné',
    difficulte: r.difficulte || 'non renseignée',
    distance: r.distance === null ? 'non renseigné' : ecrireNombre(r.distance),
    denivele: r.denivele === null ? 'non renseigné' : ecrireNombre(r.denivele),
    guide: l.guide,
    nb_presents: String(l.presents.length + l.invites.length),
    presents: l.presents.join('\n'),
    invites: l.invites.join('\n') || 'Aucun',
    commentaires: r.commentaires || 'Pas de commentaire ajouté',
  };
}

export function remplirModele(modele: string, valeurs: Record<string, string>): string {
  const inconnues = [...modele.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)].map((m) => m[1]!).filter((v) => !(v in valeurs));
  if (inconnues.length > 0) {
    throw new ErreurClaire(
      `Le modèle du mail contient ${inconnues.map((v) => `{{${v}}}`).join(', ')}, qui n’existe pas. ` +
        `Mots possibles : ${VARIABLES.map((v) => `{{${v}}}`).join(', ')}.`,
    );
  }
  // Un seul passage : une valeur saisie contenant {{…}} n'est jamais remplacée à son tour.
  return modele.replace(/\{\{\s*([^{}]*?)\s*\}\}/g, (_, v: string) => valeurs[v]!);
}
