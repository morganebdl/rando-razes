import { describe, expect, it } from 'vitest';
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
