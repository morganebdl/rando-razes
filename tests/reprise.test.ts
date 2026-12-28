import { describe, expect, it } from 'vitest';
import { reprendreAdherents, reprendreRandos, type AncienAdherent, type AncienGuide, type AncienneReponse } from '../shared/reprise';

const adh = (prenom: string, nom: string, kmAvant: number, nomKm = ''): AncienAdherent => ({
  affiche: `${prenom} ${nom}`, prenom, nom, licence: 'oui', nomKm, kmAvant,
});
const guide = (formulaire: string, correspondance: string, prenom: string, nom: string): AncienGuide => ({
  formulaire, correspondance, prenom, nom, mail: `${prenom.toLowerCase()}@exemple.fr`,
});
const ANCIENS = [
  adh('Odile', 'Sapinette', 10, 'Odile S'), adh('Odile', 'Montclair', 0, 'Odile M'), adh('Firmin', 'Belcaillou', 10),
  adh('Gaston', 'Ravinel', 0),
];
const GUIDES = [
  guide('Odile S', 'Odile Sapinette', 'Odile', 'Sapinette'), guide('Odile M', 'Odile Montclair', 'Odile', 'Montclair'),
];
let n = 0;
const rep = (r: Partial<AncienneReponse>): AncienneReponse => {
  n++;
  return {
    ligne: n + 1, horodateur: `202609${String(n).padStart(2, '0')}180000`, date: `2026-09-${String(n).padStart(2, '0')}`,
    dateBrute: `${String(n).padStart(2, '0')}/09/2026`, lieu: 'Bois Fictif', distance: '10', denivele: '150m', presents: '', guide: 'Odile S',
    commentaires: '', ...r,
  };
};
function lancer(reponses: AncienneReponse[], d: [string, string][] = [], existants: { id: string; prenom: string; nom: string }[] = []) {
  const decisions = new Map(d);
  const a = reprendreAdherents(ANCIENS, GUIDES, existants, decisions);
  return { ...a, ...reprendreRandos(reponses, GUIDES, a.adherents, decisions), casAdherents: a.cas };
}
const types = (r: { cas: { type: string }[] }) => r.cas.map((c) => c.type);

describe('reprise', () => {
  it('garde les mêmes ID en relançant, sans doublon', () => {
    n = 0;
    const lignes = [rep({ presents: 'Firmin Belcaillou' }), rep({})];
    const un = lancer(lignes);
    const deux = lancer(lignes, [], [...un.adherents].reverse());
    expect(deux.adherents.map((a) => a.id)).toEqual(un.adherents.map((a) => a.id));
    expect(deux.randos).toEqual(un.randos);
    expect(new Set(un.randos.map((r) => r.id)).size).toBe(2);
  });

  it('écarte la ligne d’essai et les totaux, en le disant', () => {
    n = 0;
    const r = lancer([rep({}), rep({ lieu: 'TEST' }), rep({ horodateur: '', date: '', dateBrute: '', lieu: '', distance: '250', guide: '' })]);
    expect(r.randos).toHaveLength(1);
    expect(types(r)).toEqual(expect.arrayContaining(['Ligne d’essai', 'Ligne qui n’est pas une rando']));
  });

  it('demande quel guide quand le prénom est partagé, puis applique la décision', () => {
    n = 0;
    const l = [rep({ guide: 'Odile' })];
    const avant = lancer(l);
    const cas = avant.cas.find((c) => c.type === 'Guide désigné par un prénom partagé')!;
    expect(cas.proposition).toContain('Odile Sapinette ou Odile Montclair');
    expect(avant.randos[0]!.idGuide).toBe('');
    const apres = lancer(l, [[cas.cle, 'Odile Montclair']]);
    expect(apres.randos[0]!.idGuide).toBe('A002');
  });

  it('signale une décision incomprise au lieu de l’appliquer en silence', () => {
    n = 0;
    const l = [rep({ guide: 'Odile' })];
    const cle = lancer(l).cas[0]!.cle;
    expect(types(lancer(l, [[cle, 'Machin Truc']]))).toContain('Décision non comprise');
  });

  it('garde les invités numérotés et montre le commentaire', () => {
    n = 0;
    const r = lancer([rep({ presents: 'Invité 1, Firmin Belcaillou', commentaires: 'Invité 1 = Basile Fictif' })]);
    expect(r.presences.map((p) => p.type)).toEqual(['invité', 'adhérent']);
    expect(r.cas[0]!.explication).toContain('Basile Fictif');
  });

  it('explique chaque écart de km', () => {
    n = 0;
    const r = lancer([
      rep({ presents: 'Firmin Belcaillou, Odile Sapinette' }),
      rep({ distance: '8km', presents: 'RAVINEL Gaston, Firmin Belcaillou' }),
    ]);
    const km = Object.fromEntries(r.km.map((k) => [k.nom, k]));
    expect(km['Firmin Belcaillou']).toMatchObject({ avant: 10, apres: 18, ecart: 8 });
    expect(km['Firmin Belcaillou']!.explication).toContain('distance mal lue avant');
    expect(km['Gaston Ravinel']!.explication).toContain('nom écrit autrement');
    expect(km['Odile Montclair']!.explication).toBe('Identique');
    expect(Object.values(km).some((k) => k.explication.includes('non expliqué'))).toBe(false);
  });

  it('admet quand un écart reste inexpliqué', () => {
    n = 0;
    const r = lancer([rep({})]);
    expect(r.km.find((k) => k.nom === 'Firmin Belcaillou')!.explication).toContain('non expliqué');
  });

  it('signale deux randos le même jour avec le même guide', () => {
    n = 0;
    const a = rep({});
    expect(types(lancer([a, { ...a, ligne: 9, horodateur: '20260901190000' }]))).toContain('Même date et même guide');
  });
});
