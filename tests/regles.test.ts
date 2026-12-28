import { describe, expect, it } from 'vitest';
import { bilanParMois, casesDuMois, decalerMois, graduations } from '../shared/calendrier';
import { estMienne } from '../shared/droits';
import { EXTERIEUR, filtrerRandos, SANS_FILTRE } from '../shared/filtre';
import { kmParAdherent } from '../shared/km';
import { cleNom, normaliser, rapprocher } from '../shared/noms';
import { lireDeniveleAncien, lireDistanceAncienne, lireNombre } from '../shared/nombres';
import { estOui, indexColonnes, neutraliser } from '../shared/tableau';

describe('nombres', () => {
  it.each([['8,5', 8.5], ['8.5', 8.5], [' 12 ', 12], ['09', 9], ['', null], ['8km', null], ['-3', null], ['1e3', null], ['8,', null]])(
    'saisie « %s »', (t, v) => expect(lireNombre(t)).toBe(v),
  );
  it.each([
    ['09', 9, true], ['8km', 8, true], ['8,5 km', 8.5, true], ['12.3', 12.3, true],
    ['8 km le matin et 5 l’après-midi', 8, false], ['environ 10', 10, false], ['120', 120, false],
    ['', null, false], ['beaucoup', null, false], ['0', 0, false],
  ])('distance « %s »', (t, valeur, sur) => expect(lireDistanceAncienne(t)).toMatchObject({ valeur, sur }));
  it.each([
    ['150m', 150, null, true], ['+257 / -601', 257, 601, true], ['+/- 300 m', 300, null, true], ['1 200', 1200, null, true],
    ['+ 1 050 m / - 980 m', 1050, 980, true], ['', null, null, true], ['300-400', 300, null, false],
    ['1.200', 1, null, false], ['2500', 2500, null, false], ['plat', null, null, false],
  ])('dénivelé « %s »', (t, valeur, descente, sur) => expect(lireDeniveleAncien(t)).toMatchObject({ valeur, descente, sur }));
});

describe('noms', () => {
  const p = [
    { id: '1', prenom: 'Jean-Noël', nom: 'Ravinel' },
    { id: '2', prenom: 'Odile', nom: 'Sapinette' },
    { id: '3', prenom: 'Odile', nom: 'Montclair' },
    { id: '4', prenom: 'Firmin', nom: 'Belcaillou' },
  ];
  it('ignore accents, casse, tirets et ordre', () => {
    expect(normaliser('  Jean-NOËL  d’Œuf ')).toBe('jean noel d oeuf');
    expect(cleNom('RAVINEL jean noel')).toBe(cleNom('Jean-Noël Ravinel'));
  });
  it.each([
    ['Jean-Noël Ravinel', 'exact', '1'], ['ravinel JEAN NOEL', 'variante', '1'], ['Odile Sapinete', 'proche', '2'],
    ['Firmin', 'proche', '4'], ['Bernard Belcaillou', 'proche', '4'], ['Odile', 'ambigu', undefined],
    ['Totalement Inconnu', 'inconnu', undefined], ['', 'inconnu', undefined],
  ])('« %s » est %s', (t, statut, id) => {
    const r = rapprocher(t, p);
    expect(r.statut).toBe(statut);
    if ('personne' in r) expect(r.personne.id).toBe(id);
  });
  it('ne tranche pas entre deux homonymes', () => {
    expect(rapprocher('Odile Sapinette', [...p, { id: '5', prenom: 'Odile', nom: 'Sapinette' }]).statut).toBe('ambigu');
  });
});

describe('km', () => {
  const pres = (idRando: string, ...ids: string[]) =>
    ids.map((idAdherent) => ({ idRando, type: 'adhérent' as const, idAdherent }));
  it('compte le guide une seule fois, et seulement les randos terminées', () => {
    const km = kmParAdherent(
      [
        { id: 'r1', statut: 'terminée', distance: 10.1, idGuide: 'g' },
        { id: 'r2', statut: 'terminée', distance: 5.2, idGuide: 'g' },
        { id: 'r3', statut: 'préparée', distance: 99, idGuide: 'g' },
        { id: 'r4', statut: 'annulée', distance: 99, idGuide: 'g' },
        { id: 'r5', statut: 'terminée', distance: 3, idGuide: '' },
      ],
      [...pres('r1', 'g', 'a', 'a'), ...pres('r2', 'a'), ...pres('r3', 'a'), ...pres('r5', 'b'),
        { idRando: 'r1', type: 'invité', idAdherent: 'b' }],
    );
    expect(Object.fromEntries(km)).toEqual({ g: 15.3, a: 15.3, b: 3 });
  });
});

describe('Sheet', () => {
  it('repère les colonnes par leur nom et nomme celles qui manquent', () => {
    expect(indexColonnes(['x', ' MAIL ', 'Prenom'], ['Prénom', 'Mail'], 'T')).toEqual({ Prénom: 2, Mail: 1 });
    expect(() => indexColonnes(['Nom'], ['Nom', 'Mail'], 'Adhérents')).toThrow(/« Adhérents ».*« Mail »/);
  });
  it('neutralise les formules', () => {
    for (const v of ['=A1', '+336', '-1', '@x', ' =A1']) expect(neutraliser(v)).toBe(`'${v}`);
    expect(neutraliser('Limoux')).toBe('Limoux');
    expect(neutraliser(-4)).toBe(-4);
  });
  it('comprend les cases à cocher et les « oui »', () => {
    expect([true, 'Oui', 'x', 'TRUE'].every(estOui)).toBe(true);
    expect([false, '', 'non', null].some(estOui)).toBe(false);
  });
});

describe('calendrier', () => {
  it.each([['2026-12', 1, 31], ['2026-06', 0, 30], ['2026-02', 6, 28], ['2028-02', 1, 29]])('%s commence au bon jour', (mois, vides, nb) => {
    const c = casesDuMois(mois);
    expect(c.filter((x) => x === null)).toHaveLength(vides);
    expect(c.slice(vides)).toHaveLength(nb);
    expect(c.at(-1)).toBe(`${mois}-${nb}`);
  });
  it('change d’année', () => {
    expect([decalerMois('2026-12', 1), decalerMois('2026-01', -1)]).toEqual(['2027-01', '2025-12']);
  });
});

describe('bilan par mois', () => {
  it('additionne, garde les mois vides et change d’année', () => {
    expect(bilanParMois([
      { date: '2027-01-03', distance: 10.1 }, { date: '2026-11-05', distance: 5.2 }, { date: '2026-11-20', distance: 0.1 },
      { date: '2026-11-21', distance: null }, { date: '', distance: 99 },
    ])).toEqual([{ mois: '2026-11', randos: 3, km: 5.3 }, { mois: '2026-12', randos: 0, km: 0 }, { mois: '2027-01', randos: 1, km: 10.1 }]);
    expect(bilanParMois([])).toEqual([]);
  });
  it.each([
    [0, [0, 1]], [7.5, [0, 2, 4, 6]], [10, [0, 5, 10]], [41, [0, 10, 20, 30, 40]], [99, [0, 20, 40, 60, 80]],
    [101, [0, 50, 100]], [123, [0, 50, 100]], [420, [0, 100, 200, 300, 400]],
  ])('graduations pour %s km', (max, reperes) => expect(graduations(max)).toEqual(reperes));
});

it('« mes randos » : celles que je guide et mes brouillons pour d’autres', () => {
  const moi = { id: 'g1', prenom: 'Odile', nom: 'Sapinette' };
  const r = (x: object) => ({ idGuide: 'g2', statut: 'terminée', saisiPar: 'Odile Sapinette', ...x }) as never;
  expect(estMienne(r({ idGuide: 'g1' }), moi)).toBe(true);
  expect(estMienne(r({ statut: 'préparée' }), moi)).toBe(true);
  expect(estMienne(r({}), moi)).toBe(false);
  expect(estMienne(r({ statut: 'préparée', saisiPar: 'Autre' }), moi)).toBe(false);
});

describe('filtre des randos', () => {
  const r = (id: string, x: object) => ({
    id, statut: 'terminée', date: '2026-10-01', lieu: 'Villefictive', circuit: '', difficulte: 'Facile', distance: 5, denivele: null,
    idGuide: 'g1', guideExterieur: '', commentaires: '', presences: [], saisiPar: '', mailEnvoyeLe: '', ...x,
  }) as never;
  const randos = [
    r('a', { date: '2026-05-01', circuit: 'Forêt des Hêtres', difficulte: 'Moyen' }),
    r('b', { presences: [{ type: 'adhérent', idAdherent: 'x', nom: 'Zoé Belcaillou' }] }),
    r('c', { date: '2026-11-01', idGuide: '', guideExterieur: 'Basile Voisin', difficulte: '' }),
    r('d', { statut: 'préparée', date: '2026-12-30', lieu: 'Ailleurs', idGuide: 'g2', difficulte: '', saisiPar: 'Odile Sapinette' }), r('e', { statut: 'annulée' }),
  ];
  it.each([
    [{}, 'd c b a'], [{ texte: 'foret HETRES' }, 'a'], [{ texte: 'zoe villefictive' }, 'b'], [{ texte: 'basile' }, 'c'], [{ texte: 'rien' }, ''],
    [{ saison: '2025/2026' }, 'a'], [{ guide: 'g1' }, 'b a'], [{ guide: EXTERIEUR }, 'c'], [{ difficulte: 'Moyen' }, 'a'],
    [{ guide: 'g1', difficulte: 'Facile', texte: 'zoe' }, 'b'],
  ])('%o', (f, attendu) => {
    const l = filtrerRandos(randos, { ...SANS_FILTRE, ...f }, '01/09', (x) => x.guideExterieur || 'Odile Sapinette');
    expect(l.map((x) => x.id).join(' ')).toBe(attendu);
  });
});
