/** Club entièrement fictif, pour la démo. Numéros réservés à la fiction par l'Arcep (06 39 98). */
import type { Adherent } from '../apps-script/src/api';
import { DIFFICULTES, type Presence, type Rando } from '../shared/types';

const NOMS = `Odile Sapinette,Firmin Belcaillou,Zoé Belcaillou,Gaston Ravinel,Lucette Montclair,Jean-Noël Brindille,Colette Rocaille,
Marcel Tilleul,Ginette Fougère,Raymond Lavande,Suzette Genêt,Achille Combelle,Paulette Garrigue,Edmond Chênevert,Yvonne Pinède,
Hector Sentier,Josette Ruisseau,Bernard Clairbois,Odile Aubépine,Fernand Cresse,Mireille Buis,Anselme Causse,Régine Valombre,Léon Truffière`
  .split(',').map((n) => n.trim());
const GUIDES = [0, 1, 3, 7, 18];
const LIENS = ['Conjoint', 'Fille', 'Fils', 'Sœur', 'Voisin'];

export const CLUB: Adherent[] = NOMS.map((n, i) => {
  const [prenom = '', nom = ''] = n.split(' ');
  const sansContact = i === 8 || i === 15;
  return {
    id: `A${String(i + 1).padStart(3, '0')}`, prenom, nom,
    mail: GUIDES.includes(i) ? (i === 0 ? 'odile@exemple.fr' : `guide${i}@exemple.fr`) : '',
    estGuide: GUIDES.includes(i), actif: true,
    urgenceNom: sansContact ? '' : `${['Camille', 'Dominique', 'Claude', 'Maxime'][i % 4]} ${nom}`,
    urgenceLien: sansContact ? '' : LIENS[i % LIENS.length]!,
    urgenceTel: sansContact ? '' : `06 39 98 ${String(10 + i)} ${String(37 + i)}`,
  };
});

const COMMUNES = ['Villefictive', 'Roquebelle', 'Montfiction', 'Saint-Exemple', 'Pierremorte-le-Haut'];
const LIEUX = ['Bois des Hêtres', 'Lac du Héron', 'Crête des Vents', 'Moulin de Pierre', 'Col du Berger', 'Gorges du Loup Gris', 'Chapelle Saint-Fictif'];

export function randosDemo(maintenant: number): Rando[] {
  const jour = (d: number) => new Date(maintenant + d * 86_400_000).toISOString().slice(0, 10);
  const presents = (k: number, n: number): Presence[] =>
    CLUB.filter((_, i) => (i * 7 + k * 5) % 24 < n || (i < 6 && (i + k) % 4 !== 0))
      .map((a) => ({ type: 'adhérent', idAdherent: a.id, nom: `${a.prenom} ${a.nom}` }));
  const passees = Array.from({ length: 40 }, (_, k): Rando => ({
    id: `demo-passee-${k}`, type: k === 5 ? 'Balisage' : k === 10 ? 'Reconnaissance' : 'Rando', statut: 'terminée', date: jour(-3 - k * 14), lieu: COMMUNES[(k * 3) % 5]!, circuit: k % 3 ? LIEUX[(k * 3) % 7]! : '',
    difficulte: k > 20 ? '' : DIFFICULTES[k % 3]!,
    distance: 7 + ((k * 13) % 17) / 2, denivele: 120 + ((k * 97) % 600),
    idGuide: k === 4 ? '' : CLUB[GUIDES[k % GUIDES.length]!]!.id, guideExterieur: k === 4 ? 'Basile Fictif (club voisin)' : '',
    commentaires: k % 3 === 0 ? 'Beau temps, un peu de boue dans la descente.' : '',
    presences: [...presents(k, 8 + (k % 5)), ...(k % 4 === 1 ? [{ type: 'invité' as const, idAdherent: '', nom: 'Agathe Passagère' }] : [])],
    saisiPar: 'Odile Sapinette', mailEnvoyeLe: `${jour(-3 - k * 14)}T18:00:00Z`,
  }));
  const vide = { type: 'Rando' as const, statut: 'préparée' as const, distance: null, denivele: null, guideExterieur: '', commentaires: '', mailEnvoyeLe: '' };
  return [
    ...passees,
    { ...vide, id: 'demo-a-venir-1', date: jour(0), lieu: 'Montfiction', circuit: 'Crête des Vents', difficulte: 'Moyen', idGuide: 'A001', saisiPar: 'Odile Sapinette',
      presences: [...presents(2, 9), { type: 'invité', idAdherent: '', nom: 'Agathe Passagère' }] },
    { ...vide, id: 'demo-a-venir-2', date: jour(6), lieu: 'Roquebelle', circuit: 'Lac du Héron', difficulte: '', idGuide: 'A004', saisiPar: 'Gaston Ravinel', presences: [] },
  ];
}
