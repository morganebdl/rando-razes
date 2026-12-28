import { describe, expect, it } from 'vitest';
import { REGLES, ROUTES, traiter } from '../apps-script/src/api';
import { FICTIFS, fauxEnv } from './faux-env';

const PUBLIQUES = ['connexion'];
type Faux = ReturnType<typeof fauxEnv>;
const appel = (f: Faux, corps: object) => traiter(f.env, JSON.stringify(corps));
const connecter = (f: Faux, mail = 'odile@exemple.fr') =>
  (appel(f, { action: 'connexion', mail }).data as { jeton: string }).jeton;

describe('sans session valide', () => {
  it('seule la connexion est publique', () => {
    expect(Object.keys(ROUTES).filter((a) => ROUTES[a]!.publique).sort()).toEqual(PUBLIQUES);
  });

  const jetons = [undefined, null, '', 'x', 0, {}, [], true, 'a'.repeat(64), '__proto__'];
  const protegees = Object.keys(ROUTES).filter((a) => !PUBLIQUES.includes(a));
  it.each(protegees)('« %s » ne renvoie aucune donnée', (action) => {
    const f = fauxEnv();
    connecter(f);
    for (const jeton of jetons) {
      expect(appel(f, { action, jeton })).toMatchObject({ ok: false, data: null, error: { code: 'session' } });
    }
  });

  it.each(['toString', '__proto__', 'constructor', '', 'inconnue'])('l’action « %s » est refusée', (action) => {
    expect(appel(fauxEnv(), { action })).toMatchObject({ ok: false, data: null });
  });

  it.each(['', 'null', '[]', '3', '{', '"a"'])('la demande mal formée %s est refusée', (brut) => {
    expect(traiter(fauxEnv().env, brut)).toMatchObject({ ok: false, data: null });
  });
});

describe('connexion', () => {
  it('laisse entrer un guide actif, même avec des majuscules et des espaces', () => {
    const f = fauxEnv();
    const jeton = connecter(f, ' Odile@Exemple.fr ');
    expect(appel(f, { action: 'accueil', jeton })).toMatchObject({ ok: true, data: { guide: { id: 'A001', prenom: 'Odile' } } });
    expect(JSON.stringify([...f.donnees]) + JSON.stringify(f.journal)).not.toContain(jeton);
    expect(f.mails).toHaveLength(0);
  });

  it.each(['personne@exemple.fr', 'gaston@exemple.fr', 'lucette@exemple.fr', '', 'odile', 'odile@exemple.fr,x@exemple.fr'])(
    'refuse « %s »', (mail) => {
      const f = fauxEnv();
      expect(appel(f, { action: 'connexion', mail })).toMatchObject({ ok: false, data: null, error: { code: 'mail' } });
      expect(f.donnees.size).toBeLessThanOrEqual(1);
    });

  it('refuse un guide sans mail dans le Sheet', () => {
    const f = fauxEnv([{ ...FICTIFS[0]!, mail: '' }]);
    expect(appel(f, { action: 'connexion', mail: '' }).ok).toBe(false);
  });

  it('note les refus sans remplir le journal', () => {
    const f = fauxEnv();
    for (let i = 0; i < 50; i++) appel(f, { action: 'connexion', mail: `x${i}@exemple.fr` });
    expect(f.journal).toHaveLength(REGLES.refusNotesParJour);
  });

  it('demande qui se connecte quand deux guides partagent une adresse', () => {
    const f = fauxEnv();
    const mail = 'couple@exemple.fr';
    expect(appel(f, { action: 'connexion', mail }).data).toEqual({ choix: [{ id: 'A002', nom: 'Firmin Belcaillou' }, { id: 'A003', nom: 'Zoé Belcaillou' }] });
    expect(appel(f, { action: 'connexion', mail, idGuide: 'A001' }).data).toHaveProperty('choix');
    expect(appel(f, { action: 'connexion', mail, idGuide: 'A003' }).data).toMatchObject({ guide: { prenom: 'Zoé' } });
  });

  it('la session s’arrête après 90 jours, à la déconnexion, ou si le guide est retiré', () => {
    const f = fauxEnv();
    const a = connecter(f);
    appel(f, { action: 'deconnexion', jeton: a });
    expect(appel(f, { action: 'accueil', jeton: a }).ok).toBe(false);

    const b = connecter(f);
    f.adherents[0]!.actif = false;
    expect(appel(f, { action: 'accueil', jeton: b }).ok).toBe(false);
    f.adherents[0]!.actif = true;
    expect(appel(f, { action: 'accueil', jeton: b }).ok).toBe(true);
    f.adherents[0]!.estGuide = false;
    expect(appel(f, { action: 'accueil', jeton: b }).ok).toBe(false);
    f.adherents[0]!.estGuide = true;
    f.horloge.t += REGLES.dureeSession + 1;
    expect(appel(f, { action: 'accueil', jeton: b }).ok).toBe(false);
  });

  it('une panne interne ne montre aucun détail au guide', () => {
    const f = fauxEnv();
    const jeton = connecter(f);
    f.env.adherents = () => {
      throw new Error('détail secret');
    };
    expect(JSON.stringify(appel(f, { action: 'accueil', jeton }))).not.toContain('secret');
    expect(f.journal.at(-1)![2]).toContain('détail secret');
  });
});
