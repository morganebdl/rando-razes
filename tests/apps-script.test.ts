/** Fait tourner le vrai code Apps Script sur un faux Google Sheet en mémoire. */
import { createHash, randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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
  setFrozenRows = () => undefined;
  hideColumns = () => undefined;
  deleteRow = (l: number) => void this.cases.splice(l - 1, 1);
  deleteRows = (l: number, n: number) => void this.cases.splice(l - 1, n);
  setColumnWidth = () => this;
  setColumnWidths = () => this;
  clearContents = () => void (this.cases = []);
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
      insertCheckboxes: () => (ecrire(Array.from({ length: h }, () => Array(w).fill(false))), plage),
    };
    for (const m of ['setNumberFormat', 'setFontWeight', 'setBackground', 'setFontColor', 'setWrap', 'setVerticalAlignment']) {
      plage[m] = () => plage;
    }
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

const jour = (d: number, h = 0) => new Date(Date.UTC(2026, 9, d, h));
let feuilles: Feuille[];
let alertes: string[];
/** Faux : quelqu'un d'autre écrit. */
let libre: boolean;
let tenu: boolean;
let mails: { to: string; subject: string }[];
const onglet = (n: string) => feuilles.find((f) => f.nom === n)!;

beforeEach(() => {
  feuilles = [
    new Feuille('Liste des licenciés', [
      ['Prénom / Nom', 'Nom', 'Prénom', 'Licence 2025/2026', 'Nom / Prénom Guide pour km', 'Kilomètres parcourus'],
      ['Odile Sapinette', 'Sapinette', 'Odile', 'oui', 'Odile', 18.5],
      ['Firmin Belcaillou', 'Belcaillou', 'Firmin', '', '', 10],
    ]),
    new Feuille('Liste des guides', [
      ['Nom / Prénom Formulaire', 'Nom / Prénom (correspondance)', 'Nom', 'Prénom', 'Mail Guide'],
      ['Odile', 'Odile Sapinette', 'Sapinette', 'Odile', 'Odile@exemple.fr'],
    ]),
    new Feuille('Réponses au formulaire 1', [
      ['Horodateur', 'Date', 'Lieu', 'Distance (en km)', 'Dénivelé (en m)', 'Liste des adhérents présents ?', 'Guide', "Commentaires de l'animateur"],
      [jour(3, 18), jour(3), 'Bois Fictif', 10, '150m', 'Firmin Belcaillou, Invité 1', 'Odile', '=1+1'],
      [jour(10, 18), jour(10), 'Lac Imaginaire', '8,5', '+257 / -601', 'BELCAILOU Firmin', 'Odile', ''],
      ['', '', '', 18.5, '', '', '', ''],
    ]),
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
      getSheets: () => feuilles,
      getNumSheets: () => feuilles.length,
      getSpreadsheetTimeZone: () => 'Europe/Paris',
      insertSheet: (n: string) => {
        const f = new Feuille(n);
        feuilles.push(f);
        return f;
      },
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

async function installer() {
  const m = await import('../apps-script/src/main');
  m.menuCreerOnglets();
  m.menuCopierAdherents();
  return m;
}

describe('Apps Script sur un faux Sheet', () => {
  it('enregistre une rando, la relit à l’identique et la modifie sans doublon', async () => {
    await installer();
    const { ecrireRando, lireRandos } = await import('../apps-script/src/sheet');
    const r = {
      id: 'essai-1234', statut: 'terminée' as const, date: '2026-10-03', lieu: '=Bois', circuit: 'Grand Tour', difficulte: 'Facile' as const, distance: 8.5, denivele: null, idGuide: 'A001',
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

  it('installe, puis relance sans doublon ni changement des anciens onglets', async () => {
    const avant = JSON.stringify(feuilles.slice(0, 3).map((f) => f.cases));
    const m = await installer();
    expect(onglet('Adhérents').cases[1]!.slice(0, 3)).toEqual(['A001', 'Sapinette', 'Odile']);
    expect(onglet('Adhérents').cases[1]!.slice(9)).toEqual([true, 'Odile@exemple.fr', true]);
    const apres = JSON.stringify(onglet('Adhérents').cases);
    m.menuCreerOnglets();
    m.menuCopierAdherents();
    m.menuRapport();
    m.menuRapport();
    expect(JSON.stringify(onglet('Adhérents').cases)).toBe(apres);
    expect(JSON.stringify(feuilles.slice(0, 3).map((f) => f.cases))).toBe(avant);
    expect(onglet('Randos').getLastRow()).toBe(1);
    expect(onglet('Présences').getLastRow()).toBe(1);
  });

  it('écrit le rapport, puis garde et applique les décisions', async () => {
    const m = await installer();
    m.menuRapport();
    expect(alertes.at(-1)).toContain('2 randos et 3 présences');
    const rapport = onglet('Reprise - à vérifier');
    const i = rapport.cases.findIndex((l) => l[2] === 'BELCAILOU Firmin');
    expect(rapport.cases[i]).toMatchObject(['Présent non reconnu', '3', 'BELCAILOU Firmin', 'Firmin Belcaillou', '', expect.any(String), expect.any(String)]);
    rapport.cases[i]![4] = 'invité';
    m.menuRapport();
    expect(rapport.cases.find((l) => l[2] === 'BELCAILOU Firmin')![4]).toBe('invité');
    expect(onglet('Reprise - km').cases.find((l) => l[1] === 'Firmin Belcaillou')!.slice(2, 5)).toEqual([10, 10, 0]);
  });

  it.each(['Commentaire(s) :', 'Commentaires de l’animateur (facultatif)'])('accepte l’en-tête « %s »', async (entete) => {
    const m = await installer();
    onglet('Réponses au formulaire 1').cases[0]![7] = entete;
    m.menuRapport();
    expect(alertes.at(-1)).toContain('2 randos et 3 présences');
    expect(JSON.stringify(onglet('Reprise - à vérifier').cases)).toContain('=1+1');
  });

  it('refuse de choisir entre deux colonnes de commentaires, et montre les en-têtes', async () => {
    const m = await installer();
    const l = onglet('Réponses au formulaire 1').cases[0]!;
    l[7] = 'Commentaire A';
    l[8] = 'Commentaire B';
    m.menuRapport();
    expect(alertes.at(-1)).toMatch(/En-têtes trouvés : .*Commentaire A \| Commentaire B/);
  });

  it('reprend les anciennes randos, se relance sans doublon et respecte les modifications du site', async () => {
    const m = await installer();
    const { ecrireRando, lireRandos } = await import('../apps-script/src/sheet');
    const anciens = JSON.stringify(feuilles.slice(0, 3).map((f) => f.cases));
    const saisie = { ...lireRandos()[0]!, id: 'site-0001', statut: 'préparée' as const, date: '2026-12-30', lieu: 'Site', circuit: '', difficulte: '' as const, distance: null,
      denivele: null, idGuide: 'A001', guideExterieur: '', commentaires: '', saisiPar: 'Odile Sapinette', mailEnvoyeLe: '',
      presences: [{ type: 'adhérent' as const, idAdherent: 'A002', nom: 'Firmin Belcaillou' }] };
    ecrireRando(saisie);
    m.menuReprise();
    expect(alertes.at(-1)).toContain('2 randos et 3 présences');
    const un = lireRandos();
    expect(un).toHaveLength(3);
    expect(un[1]).toMatchObject({ date: '2026-10-03', distance: 10, denivele: 150, idGuide: 'A001', commentaires: '=1+1', saisiPar: 'Ancien formulaire' });
    expect(un[1]!.mailEnvoyeLe).not.toBe('');
    expect(un[1]!.presences.map((p) => p.type)).toEqual(['adhérent', 'invité']);
    expect(un[2]!.presences[0]!.idAdherent).toBe('A002');

    m.menuReprise();
    expect(lireRandos()).toEqual(un);

    const corrigee = { ...un[1]!, lieu: 'Corrigé sur le site', presences: [] };
    ecrireRando(corrigee);
    m.menuReprise();
    expect(alertes.at(-1)).toContain('1 randos déjà modifiées');
    expect(lireRandos()).toHaveLength(3);
    expect(lireRandos()).toContainEqual(corrigee);
    expect(lireRandos()).toContainEqual(saisie);
    expect(JSON.stringify(feuilles.slice(0, 3).map((f) => f.cases))).toBe(anciens);
  });

  it('ajoute les nouvelles colonnes à un onglet plus ancien, sans rien perdre', async () => {
    const m = await installer();
    const { lireRandos } = await import('../apps-script/src/sheet');
    m.menuReprise();
    const f = onglet('Randos');
    const attendu = lireRandos();
    // Remet l'onglet dans son état d'avant : « Lieu », sans « Circuit » ni « Difficulté ».
    f.cases = f.cases.map((l) => Array.from({ length: 17 }, (_, i) => l[i] ?? '').filter((_, i) => i !== 4 && i !== 5));
    f.cases[0]![3] = 'Lieu';
    expect(lireRandos()).toEqual(attendu);
    expect(f.cases[0]!.slice(3, 5)).toEqual(['Commune', 'Distance km']);
    expect(f.cases[0]!.slice(-2)).toEqual(['Circuit', 'Difficulté']);
    f.cases[1]![16] = 'Moyen';
    m.menuReprise();
    expect(lireRandos()[0]!.difficulte).toBe('Moyen');
    expect(lireRandos()).toHaveLength(2);
  });

  it('demande de copier les adhérents avant de reprendre les randos', async () => {
    const m = await import('../apps-script/src/main');
    m.menuCreerOnglets();
    m.menuReprise();
    expect(alertes.at(-1)).toContain('Installation 2');
    expect(onglet('Randos').getLastRow()).toBe(1);
  });

  it('connecte un guide de bout en bout et le note au journal', async () => {
    const m = await installer();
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
    const m = await installer();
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
    const m = await installer();
    const f = onglet('Adhérents');
    f.cases[3]![1] = 'Montclair';
    f.cases[3]![2] = 'Lucette';
    m.menuVerifier();
    expect(f.cases[3]![0]).toBe('A003');
  });

  it('explique clairement qu’une colonne manque', async () => {
    const m = await installer();
    onglet('Adhérents').cases[0]![10] = 'Courriel';
    m.menuVerifier();
    expect(alertes.at(-1)).toMatch(/« Adhérents ».*« Mail »/);
  });
});
