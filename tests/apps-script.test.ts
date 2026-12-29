/** Fait tourner le vrai code Apps Script sur un faux Google Sheet en mémoire. */
import { createHash, randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COLONNES } from '../apps-script/src/onglets';

class Feuille {
  cases: unknown[][];
  constructor(public nom: string, lignes: unknown[][] = [], private max = 1000) {
    this.cases = lignes.map((l) => [...l]);
  }
  getName = () => this.nom;
  getMaxRows = () => this.max;
  getLastRow = () => this.cases.reduce<number>((n, l, i) => (l.some((v) => v !== '' && v !== undefined) ? i + 1 : n), 0);
  getLastColumn = () => Math.max(0, ...this.cases.map((l) => l.length));
  getDataRange = () => this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn()));
  insertRowsAfter = (_: number, n: number) => void (this.max += n);
  deleteRows = (l: number, n: number) => void this.cases.splice(l - 1, n);
  appendRow = (l: unknown[]) => void (this.cases[this.getLastRow()] = l.map(stocker));
  getRange(l: number, c: number, h = 1, w = 1) {
    if (l + h - 1 > this.max) throw new Error('Hors limites');
    const lire = () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => this.cases[l - 1 + i]?.[c - 1 + j] ?? ''));
    const ecrire = (v: unknown[][]) => {
      if (v.length !== h || v.some((x) => x.length !== w)) throw new Error('Dimensions incorrectes');
      v.forEach((x, i) => x.forEach((y, j) => ((this.cases[l - 1 + i] ??= [])[c - 1 + j] = stocker(y))));
    };
    const plage: Record<string, unknown> = {
      getValues: lire,
      getDisplayValues: () => lire().map((x) => x.map(afficher)),
      setValues: (v: unknown[][]) => (ecrire(v), plage),
      setValue: (v: unknown) => (ecrire([[v]]), plage),
    };
    return plage;
  }
}
const stocker = (v: unknown) => {
  if (typeof v === 'string' && v.startsWith('=')) throw new Error(`Formule écrite : ${v}`);
  return typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v;
};
const afficher = (v: unknown) =>
  v instanceof Date
    ? `${String(v.getUTCDate()).padStart(2, '0')}/${String(v.getUTCMonth() + 1).padStart(2, '0')}/${v.getUTCFullYear()}`
    : typeof v === 'boolean' ? String(v).toUpperCase() : String(v ?? '').replace('.', typeof v === 'number' ? ',' : '.');

let feuilles: Feuille[];
let alertes: string[];
/** Faux : quelqu'un d'autre écrit. */
let libre: boolean;
let tenu: boolean;
let mails: { to: string; subject: string }[];
const onglet = (n: string) => feuilles.find((f) => f.nom === n)!;

beforeEach(() => {
  feuilles = [
    new Feuille('Adhérents', [
      [...COLONNES.Adhérents],
      ['A001', 'Sapinette', 'Odile', '', '', '', '', '', '', true, 'Odile@exemple.fr', true],
      ['A002', 'Belcaillou', 'Firmin', '', '', '', '', '', '', false, '', true],
      // Cases à cocher vides, comme dans un vrai Sheet.
      ...Array.from({ length: 5 }, () => ['', '', '', '', '', '', '', '', '', false, '', false]),
    ]),
    new Feuille('Randos', [[...COLONNES.Randos]]),
    new Feuille('Présences', [[...COLONNES.Présences]]),
    new Feuille('Paramètres', [[...COLONNES.Paramètres], ['Envoi activé', 'non', ''], ['Destinataires', 'club@exemple.fr', '']]),
    new Feuille('Journal', [[...COLONNES.Journal]]),
  ];
  alertes = [];
  mails = [];
  const proprietes = new Map<string, string>();
  libre = true;
  tenu = false;
  const verrou = { tryLock: () => libre && (tenu = true), releaseLock: () => void (tenu = false) };
  vi.stubGlobal('SpreadsheetApp', {
    flush: () => undefined,
    getActiveSpreadsheet: () => ({
      getSheetByName: (n: string) => feuilles.find((f) => f.nom === n) ?? null,
      getSpreadsheetTimeZone: () => 'Europe/Paris',
    }),
    getUi: () => ({ alert: (_: string, m: string) => {
        if (tenu) throw new Error('Fenêtre ouverte pendant une écriture : le site serait bloqué');
        alertes.push(m);
        return 'YES';
      }, ButtonSet: {}, Button: { YES: 'YES' } }),
  });
  vi.stubGlobal('LockService', { getScriptLock: () => verrou });
  vi.stubGlobal('MailApp', { sendEmail: (m: { to: string; subject: string }) => void mails.push(m) });
  vi.stubGlobal('ContentService', { MimeType: {}, createTextOutput: (t: string) => ({ setMimeType: () => t }) });
  vi.stubGlobal('PropertiesService', {
    getScriptProperties: () => ({
      getProperty: (c: string) => proprietes.get(c) ?? null,
      setProperty: (c: string, v: string) => proprietes.set(c, v),
      deleteProperty: (c: string) => proprietes.delete(c),
      getKeys: () => [...proprietes.keys()],
    }),
  });
  vi.stubGlobal('Utilities', {
    getUuid: randomUUID,
    sleep: () => undefined,
    DigestAlgorithm: {},
    Charset: {},
    // Apps Script renvoie des octets signés.
    computeDigest: (_: unknown, t: string) => [...new Int8Array(createHash('sha256').update(t).digest())],
    formatDate: (d: Date, _: string, f: string) =>
      f === 'yyyy-MM-dd'
        ? d.toISOString().slice(0, 10)
        : f.includes("'T'")
          ? new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 19)
          : d.toISOString().replace(/\D/g, '').slice(0, 14),
  });
});

const charger = () => import('../apps-script/src/main');

describe('Apps Script sur un faux Sheet', () => {
  it('enregistre une rando, la relit à l’identique et la modifie sans doublon', async () => {
    const { ecrireRando, lireRandos } = await import('../apps-script/src/sheet');
    const r = {
      id: 'essai-1234', type: 'Balisage' as const, statut: 'terminée' as const, date: '2026-10-03', lieu: '=Bois', circuit: 'Grand Tour', difficulte: 'Facile' as const, distance: 8.5, denivele: null, idGuide: 'A001',
      guideExterieur: '', commentaires: '+ belle vue', saisiPar: 'Odile Sapinette', mailEnvoyeLe: '',
      presences: [
        { type: 'adhérent' as const, idAdherent: 'A002', nom: 'Firmin Belcaillou' },
        { type: 'invité' as const, idAdherent: '', nom: 'Basile Fictif' },
      ],
    };
    ecrireRando(r);
    ecrireRando({ ...r, id: 'essai-5678' });
    expect(lireRandos()).toEqual([r, { ...r, id: 'essai-5678' }]);
    const modifiee = { ...r, lieu: 'Lac', presences: r.presences.slice(0, 1) };
    ecrireRando(modifiee);
    expect(lireRandos()).toEqual([modifiee, { ...r, id: 'essai-5678' }]);
    expect(onglet('Présences').getLastRow()).toBe(4);
    expect(onglet('Randos').cases[1]!.slice(12, 14)).toEqual(['Firmin Belcaillou, Odile Sapinette', 2]);
  });

  it('connecte un guide de bout en bout et le note au journal', async () => {
    const m = await charger();
    const appel = (corps: object) =>
      JSON.parse(m.doPost({ postData: { contents: JSON.stringify(corps) } } as never) as unknown as string);
    const r = appel({ action: 'connexion', mail: 'odile@exemple.fr' });
    expect(mails).toHaveLength(0);
    expect(appel({ action: 'accueil', jeton: r.data.jeton }).data.guide.prenom).toBe('Odile');
    expect(onglet('Journal').cases.at(-1)!.slice(1, 3)).toEqual(['Odile Sapinette', 'Connexion']);
    onglet('Adhérents').cases[1]![9] = false;
    expect(appel({ action: 'accueil', jeton: r.data.jeton })).toMatchObject({ ok: false, data: null });
  });

  it('laisse se connecter et lire pendant une écriture, et fait patienter seulement les enregistrements', async () => {
    const m = await charger();
    libre = false;
    const appel = (corps: object) =>
      JSON.parse(m.doPost({ postData: { contents: JSON.stringify(corps) } } as never) as unknown as string);
    const { jeton } = appel({ action: 'connexion', mail: 'odile@exemple.fr' }).data;
    expect(appel({ action: 'accueil', jeton }).ok).toBe(true);
    const rando = { id: 'essai-9999', statut: 'préparée', date: '2026-10-03', lieu: 'Bois', idGuide: 'A001', presences: [] };
    expect(appel({ action: 'enregistrer_rando', jeton, rando }).error.code).toBe('occupe');
    libre = true;
    expect(appel({ action: 'enregistrer_rando', jeton, rando }).ok).toBe(true);
    expect(tenu).toBe(false);
  });

  it('donne un ID à un adhérent ajouté à la main', async () => {
    const m = await charger();
    const f = onglet('Adhérents');
    f.cases[3]![1] = 'Montclair';
    f.cases[3]![2] = 'Lucette';
    m.menuVerifier();
    expect(f.cases[3]![0]).toBe('A003');
  });

  it('valide un Sheet complet, et signale un onglet mal nommé', async () => {
    const m = await charger();
    m.menuVerifier();
    expect(alertes.at(-1)).toBe('Tout est en ordre.');
    onglet('Randos').nom = 'Copie de Randos';
    m.menuVerifier();
    expect(alertes.at(-1)).toContain('« Randos » est introuvable');
  });

  it('suit les colonnes déplacées et ignore celles en trop', async () => {
    await charger();
    const { ecrireRando, lireRandos } = await import('../apps-script/src/sheet');
    onglet('Randos').cases = [['Difficulté', 'D-', ...COLONNES.Randos.filter((c) => c !== 'Difficulté' && c !== 'Circuit').reverse(), 'Circuit']];
    const r = {
      id: 'essai-1234', type: 'Balisage' as const, statut: 'préparée' as const, date: '2026-10-03', lieu: 'Bois', circuit: 'Tour', difficulte: 'Moyen' as const, distance: 9.5, denivele: 270, idGuide: 'A001',
      guideExterieur: '', commentaires: '', presences: [], saisiPar: 'Odile Sapinette', mailEnvoyeLe: '',
    };
    ecrireRando(r);
    ecrireRando({ ...r, distance: 10 });
    expect(lireRandos()).toEqual([{ ...r, distance: 10 }]);
    expect(onglet('Randos').cases[1]![1] ?? '').toBe('');
  });

  it('écrit un contact d’urgence sur la bonne ligne, en gardant le 0 du numéro', async () => {
    await charger();
    const { ecrireContact, lireAdherents } = await import('../apps-script/src/sheet');
    const f = onglet('Adhérents');
    const autre = [...f.cases[1]!];
    const c = { urgenceNom: '=Proche', urgenceLien: '', urgenceTel: '06 39 98 00 01' };
    ecrireContact('A002', c);
    expect(lireAdherents()[1]).toMatchObject({ id: 'A002', nom: 'Belcaillou', ...c });
    expect(f.cases[1]).toEqual(autre);
    expect(() => ecrireContact('A999', c)).toThrow();
  });

  it('explique clairement qu’une colonne manque', async () => {
    const m = await charger();
    onglet('Adhérents').cases[0]![10] = 'Courriel';
    m.menuVerifier();
    expect(alertes.at(-1)).toMatch(/« Adhérents ».*« Mail »/);
  });
});
