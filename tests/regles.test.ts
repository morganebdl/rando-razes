import { describe, expect, it } from 'vitest';
import { bilanAnnee, casesDuMois, decalerMois, graduations } from '../shared/calendrier';
import { estMienne } from '../shared/droits';
import { EXTERIEUR, filtrerRandos, SANS_FILTRE } from '../shared/filtre';
import { kmParAdherent } from '../shared/km';
import { normaliser, sansMajuscules } from '../shared/noms';
import { lireNombre } from '../shared/nombres';
import { parCommune, randosDe } from '../shared/stats';
import { estOui, indexColonnes, neutraliser } from '../shared/tableau';

describe('nombres', () => {
  it.each([['8,5', 8.5], ['8.5', 8.5], [' 12 ', 12], ['09', 9], ['', null], ['8km', null], ['-3', null], ['1e3', null], ['8,', null]])(
    'saisie « %s »', (t, v) => expect(lireNombre(t)).toBe(v),
  );
});

it('compare les noms sans accents, casse ni tirets', () => {
  expect(normaliser('  Jean-NOËL  d’Œuf ')).toBe('jean noel d oeuf');
});

it.each([['ALAIN DUPONT-FICTIF', 'Alain Dupont-Fictif'], ['Zoé BELCAILLOU', 'Zoé Belcaillou'], ["ÉLODIE D'ARC", "Élodie D'Arc"], ['Odile McFictif', 'Odile McFictif']])(
  'affiche %s sans majuscules',
  (a, b) => expect(sansMajuscules(a)).toBe(b),
);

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
  it('donne les douze mois d’une année, sans les autres années', () => {
    const r = (date: string, distance: number | null) => ({ date, distance });
    const b = bilanAnnee([r('2026-01-05', 10.1), r('2026-01-20', 5.2), r('2025-01-20', 50), r('2026-12-31', null), r('', 9)], 2026);
    expect(b).toHaveLength(12);
    expect(b[0]).toEqual({ mois: '2026-01', randos: 2, km: 15.3 });
    expect(b[1]).toEqual({ mois: '2026-02', randos: 0, km: 0 });
    expect(b[11]).toEqual({ mois: '2026-12', randos: 1, km: 0 });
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

describe('statistiques', () => {
  const r = (id: string, lieu: string, idGuide = '', ...ids: string[]) =>
    ({ id, lieu, idGuide, presences: ids.map((idAdherent) => ({ idAdherent })) }) as never;
  it('retrouve les randos d’un adhérent, présent ou guide, une seule fois', () => {
    const randos = [r('1', 'x', 'a', 'a', 'b'), r('2', 'x', 'a'), r('3', 'x', 'b', 'c')];
    expect(randosDe(randos, 'a').map((x) => x.id)).toEqual(['1', '2']);
    expect(randosDe(randos, 'c').map((x) => x.id)).toEqual(['3']);
  });
  it('groupe les communes écrites autrement, les plus visitées d’abord', () => {
    const c = parCommune([r('1', 'Bois'), r('2', 'Saint-Exemple'), r('3', 'saint exemple '), r('4', 'Aubois')]);
    expect(c.map((x) => [x.nom, x.randos.length])).toEqual([['Saint-Exemple', 2], ['Aubois', 1], ['Bois', 1]]);
  });
});

describe('filtre des randos', () => {
  const r = (id: string, x: object) => ({
    id, type: 'Rando', statut: 'terminée', date: '2026-10-01', lieu: 'Villefictive', circuit: '', difficulte: 'Facile', distance: 5, denivele: null,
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
