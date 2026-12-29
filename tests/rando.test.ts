import { describe, expect, it } from 'vitest';
import { traiter } from '../apps-script/src/api';
import { remplirModele } from '../shared/mail';
import { saisonDe } from '../shared/saison';
import { lireTelephone } from '../shared/telephone';
import { fauxEnv } from './faux-env';

const RANDO = {
  id: 'rando-0001', statut: 'terminée', date: '2026-12-20', lieu: 'Villefictive', circuit: 'Bois Fictif', difficulte: 'Moyen', distance: 8.5, denivele: 150, idGuide: 'A001',
  guideExterieur: '', commentaires: '', presences: [
    { idAdherent: 'A001', nom: '' }, { idAdherent: 'A004', nom: 'nom truqué' }, { idAdherent: 'A004', nom: '' }, { idAdherent: '', nom: 'Basile Fictif' },
  ],
};
function pret() {
  const f = fauxEnv();
  const appel = (c: object) => traiter(f.env, JSON.stringify(c));
  const v = appel({ action: 'connexion', mail: 'odile@exemple.fr' });
  const jeton = (v.data as { jeton: string }).jeton;
  return { ...f, avec: (action: string, c: object = {}) => appel({ action, jeton, ...c }) as { ok: boolean; data: any; error: any } };
}

describe('enregistrer une rando', () => {
  it('envoie un seul mail, même si l’envoi est répété', () => {
    const f = pret();
    expect(f.avec('enregistrer_rando', { rando: RANDO }).data.mail).toBe('envoyé');
    expect(f.avec('enregistrer_rando', { rando: RANDO }).data.mail).toBe('non demandé');
    expect(f.randos).toHaveLength(1);
    expect(f.mails).toHaveLength(1);
    expect(f.mails[0]).toMatchObject({ a: 'secretariat@exemple.fr', cc: 'odile@exemple.fr', objet: 'Rapport de rando du 20/12/2026' });
    expect(f.mails[0]!.corps).toContain('Présents (3) :\nGaston Ravinel\nOdile Sapinette\n');
    expect(f.mails[0]!.corps).toContain('Distance : 8,5 km');
    expect(f.mails[0]!.corps).toContain('📍 Lieu : Villefictive (Bois Fictif)');
    expect(f.mails[0]!.corps).toContain('Difficulté : Moyen');
  });
  it('renvoie une correction seulement sur demande', () => {
    const f = pret();
    f.avec('enregistrer_rando', { rando: RANDO });
    f.avec('enregistrer_rando', { rando: { ...RANDO, distance: 9 }, renvoyerMail: true });
    expect(f.mails[1]!.objet).toBe('Correction : Rapport de rando du 20/12/2026');
  });
  it('refuse de modifier la rando d’un autre guide, sauf si on l’a saisie', () => {
    const f = pret();
    const autre = { ...RANDO, id: 'rando-0002', idGuide: 'A002', saisiPar: 'Firmin Belcaillou', mailEnvoyeLe: 'x', distance: 5 } as never;
    f.randos.push(autre);
    for (const statut of ['terminée', 'annulée']) {
      const r = f.avec('enregistrer_rando', { rando: { ...RANDO, id: 'rando-0002', statut, saisiPar: 'Odile Sapinette' }, renvoyerMail: true });
      expect(r).toMatchObject({ ok: false, error: { code: 'interdit' } });
    }
    expect(f.randos).toEqual([autre]);
    expect(f.mails).toHaveLength(0);

    const exterieure = { ...RANDO, idGuide: '', guideExterieur: 'Guide Voisin' };
    expect(f.avec('enregistrer_rando', { rando: exterieure }).ok).toBe(true);
    expect(f.avec('enregistrer_rando', { rando: { ...exterieure, distance: 9 } }).ok).toBe(true);
  });
  it('accepte un brouillon futur, et une validation le jour même', () => {
    const f = pret();
    expect(f.avec('enregistrer_rando', { rando: { ...RANDO, statut: 'préparée', date: '2027-01-15', distance: null } }).ok).toBe(true);
    expect(f.avec('enregistrer_rando', { rando: { ...RANDO, date: '2026-12-28' } }).data.mail).toBe('envoyé');
  });
  it('n’envoie rien pour une rando préparée, ni si l’envoi est désactivé', () => {
    const f = pret();
    f.avec('enregistrer_rando', { rando: { ...RANDO, statut: 'préparée' } });
    f.parametres.set('envoi active', 'non');
    expect(f.avec('enregistrer_rando', { rando: RANDO }).data.mail).toBe('désactivé');
    expect(f.mails).toHaveLength(0);
  });
  it('garde la rando si le mail échoue, et prévient', () => {
    const f = pret();
    f.parametres.set('objet', 'Rando {{dat}}');
    const r = f.avec('enregistrer_rando', { rando: RANDO });
    expect(r.data).toMatchObject({ mail: 'échec', message: expect.stringContaining('{{dat}}') });
    expect(f.randos).toHaveLength(1);
  });
  it.each([
    [{ date: '2026-02-31' }], [{ date: '2026-12-29' }], [{ lieu: ' ' }], [{ difficulte: 'Extrême' }], [{ type: 'Vélo' }], [{ idGuide: 'A999' }], [{ idGuide: '' }], [{ distance: null }], [{ distance: '8' }],
    [{ distance: -1 }], [{ id: '=1' }], [{ statut: 'x' }], [{ presences: [{ idAdherent: 'A999' }] }],
  ])('refuse %o', (faux) => {
    const f = pret();
    expect(f.avec('enregistrer_rando', { rando: { ...RANDO, ...faux } })).toMatchObject({ ok: false, error: { code: 'saisie' } });
    expect(f.randos).toHaveLength(0);
  });
});

it('garde le type choisi, « Rando » par défaut, même si une page ancienne ne l’envoie pas', () => {
  const f = pret();
  const type = (r: object) => f.avec('enregistrer_rando', { rando: { ...RANDO, ...r } }).data.rando.type;
  expect(type({})).toBe('Rando');
  expect(type({ type: 'Balisage' })).toBe('Balisage');
  expect(type({})).toBe('Balisage');
  expect(type({ type: 'Reconnaissance' })).toBe('Reconnaissance');
});

it('n’envoie le mail que pour les randos', () => {
  const f = pret();
  for (const type of ['Balisage', 'Reconnaissance']) {
    const r = f.avec('enregistrer_rando', { rando: { ...RANDO, id: `essai-${type}`, type }, renvoyerMail: true });
    expect(r.data).toMatchObject({ mail: 'non demandé', rando: { statut: 'terminée', mailEnvoyeLe: '' } });
  }
  expect(f.mails).toHaveLength(0);
  // Type corrigé après coup : le compte rendu part.
  expect(f.avec('enregistrer_rando', { rando: { ...RANDO, id: 'essai-Balisage', type: 'Rando' } }).data.mail).toBe('envoyé');
});

describe('contacts d’urgence', () => {
  it('ne donne que les participants de la rando, et le note', () => {
    const f = pret();
    f.avec('enregistrer_rando', { rando: RANDO });
    const r = f.avec('contacts', { idRando: RANDO.id });
    expect(r.data.contacts.map((c: { nom: string }) => c.nom)).toEqual(['Basile Fictif (invité)', 'Gaston Ravinel', 'Odile Sapinette']);
    expect(f.journal.at(-1)).toEqual(['Odile Sapinette', 'Contacts d’urgence consultés', 'Rando rando-0001']);
    expect(f.avec('contacts', { idRando: 'autre' }).ok).toBe(false);
  });
  it('enregistre le contact d’un participant, sans rien écrire de personnel au journal', () => {
    const f = pret();
    f.avec('enregistrer_rando', { rando: RANDO });
    const saisie = { idRando: RANDO.id, idAdherent: 'A004', nom: ' Dominique Fictif ', tel: '06.39.98.00.02', lien: '' };
    const attendu = { urgenceNom: 'Dominique Fictif', urgenceLien: '', urgenceTel: '06 39 98 00 02' };
    expect(f.avec('enregistrer_contact', saisie).data.contact).toEqual({ idAdherent: 'A004', nom: 'Gaston Ravinel', ...attendu });
    expect(f.adherents.find((a) => a.id === 'A004')).toMatchObject(attendu);
    expect(f.journal.at(-1)).toEqual(['Odile Sapinette', 'Contact d’urgence enregistré', 'Rando rando-0001, adhérent A004']);
  });
  it.each([[{ nom: ' ' }], [{ tel: '' }], [{ tel: '06 39' }], [{ idAdherent: 'A002' }], [{ idAdherent: '' }], [{ idRando: 'autre' }], [{ jeton: 'faux' }]])(
    'refuse le contact %o',
    (faux) => {
      const f = pret();
      f.avec('enregistrer_rando', { rando: RANDO });
      const avant = structuredClone(f.adherents);
      expect(f.avec('enregistrer_contact', { idRando: RANDO.id, idAdherent: 'A004', nom: 'Dominique', tel: '0639980002', ...faux }).ok).toBe(false);
      expect(f.adherents).toEqual(avant);
    },
  );
  it.each([['0639980001', '06 39 98 00 01'], ['+33 (0)6 39 98 00 01', '+33639980001'], ['0034 600 000 000', '+34600000000'], ['1234567890', null], ['=1+1', null]])(
    'lit le numéro %s',
    (saisi, lu) => expect(lireTelephone(saisi)).toBe(lu),
  );
  it('l’accueil ne contient ni mail ni contact', () => {
    const t = JSON.stringify(pret().avec('accueil'));
    expect(t).not.toMatch(/@exemple|06 39|Proche/);
  });
});

it('le modèle de mail ne remplace pas deux fois', () => {
  expect(remplirModele('{{lieu}} {{ date }}', { lieu: '{{date}} $&', date: 'x' })).toBe('{{date}} $& x');
});
it.each([['2026-08-31', '2025/2026'], ['2026-09-01', '2026/2027'], ['2027-01-05', '2026/2027']])('saison du %s', (d, s) =>
  expect(saisonDe(d)).toBe(s));
