import { describe, expect, it } from 'vitest';
import { REGLES, ROUTES, traiter } from '../apps-script/src/api';
import { FICTIFS, fauxEnv } from './faux-env';

const PUBLIQUES = ['demander_code', 'verifier_code'];
type Faux = ReturnType<typeof fauxEnv>;
const appel = (f: Faux, corps: object) => traiter(f.env, JSON.stringify(corps));
const codeRecu = (f: Faux) => f.mails.at(-1)!.objet.slice(0, 6);
function connecter(f: Faux, mail = 'odile@exemple.fr'): string {
  appel(f, { action: 'demander_code', mail });
  const r = appel(f, { action: 'verifier_code', mail, code: codeRecu(f) });
  return (r.data as { jeton: string }).jeton;
}

describe('sans session valide', () => {
  it('seules les deux actions de connexion sont publiques', () => {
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

describe('demande de code', () => {
  it('répond pareil pour un guide, un inconnu, un simple adhérent et un guide inactif', () => {
    const f = fauxEnv();
    const r = ['odile', 'personne', 'gaston', 'lucette'].map((n) =>
      appel(f, { action: 'demander_code', mail: `${n}@exemple.fr` }),
    );
    for (const x of r) expect(x).toEqual(r[0]);
    expect(f.mails.map((m) => m.a)).toEqual(['odile@exemple.fr']);
  });

  it('accepte les majuscules et les espaces', () => {
    const f = fauxEnv();
    appel(f, { action: 'demander_code', mail: ' Odile@Exemple.fr ' });
    expect(f.mails).toHaveLength(1);
  });

  it('limite les envois par adresse, puis par jour', () => {
    const f = fauxEnv();
    for (let i = 0; i < 10; i++) appel(f, { action: 'demander_code', mail: 'odile@exemple.fr' });
    expect(f.mails).toHaveLength(REGLES.codesParQuartHeure);
    for (let i = 0; i < 20; i++) {
      f.horloge.t += 16 * 60_000;
      appel(f, { action: 'demander_code', mail: 'odile@exemple.fr' });
    }
    expect(f.mails).toHaveLength(REGLES.codesParJour);
  });

  it('limite les envois au total', () => {
    const f = fauxEnv(
      Array.from({ length: 60 }, (_, i) => ({
        ...FICTIFS[0]!, id: `A${i}`, prenom: 'Guide', nom: `Fictif${i}`, mail: `g${i}@exemple.fr`, estGuide: true, actif: true,
      })),
    );
    for (let i = 0; i < 60; i++) appel(f, { action: 'demander_code', mail: `g${i}@exemple.fr` });
    expect(f.mails).toHaveLength(REGLES.codesTotalParJour);
  });

  it('ne révèle rien si le mail ne part pas, mais le note', () => {
    const f = fauxEnv();
    f.env.envoyerMail = () => {
      throw new Error('quota');
    };
    expect(appel(f, { action: 'demander_code', mail: 'odile@exemple.fr' }).ok).toBe(true);
    expect(f.journal.at(-1)![1]).toBe('Erreur');
  });
});

describe('connexion', () => {
  it('fonctionne, et ne garde ni code ni jeton en clair', () => {
    const f = fauxEnv();
    const jeton = connecter(f);
    expect(appel(f, { action: 'accueil', jeton })).toMatchObject({ ok: true, data: { guide: { id: 'A001', prenom: 'Odile' } } });
    const tout = JSON.stringify([...f.donnees]) + JSON.stringify(f.journal);
    expect(tout).not.toContain(jeton);
    expect(tout).not.toContain('odile@exemple.fr');
  });

  it('un code ne sert qu’une fois', () => {
    const f = fauxEnv();
    connecter(f);
    expect(appel(f, { action: 'verifier_code', mail: 'odile@exemple.fr', code: codeRecu(f) }).ok).toBe(false);
  });

  it('un code expire après 10 minutes', () => {
    const f = fauxEnv();
    appel(f, { action: 'demander_code', mail: 'odile@exemple.fr' });
    f.horloge.t += REGLES.dureeCode + 1;
    expect(appel(f, { action: 'verifier_code', mail: 'odile@exemple.fr', code: codeRecu(f) }).ok).toBe(false);
  });

  it('bloque après 5 essais, même avec le bon code', () => {
    const f = fauxEnv();
    appel(f, { action: 'demander_code', mail: 'odile@exemple.fr' });
    const bon = codeRecu(f);
    const faux = bon === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) appel(f, { action: 'verifier_code', mail: 'odile@exemple.fr', code: faux });
    expect(appel(f, { action: 'verifier_code', mail: 'odile@exemple.fr', code: bon }).ok).toBe(false);
  });

  it('demande qui se connecte quand deux guides partagent une adresse', () => {
    const f = fauxEnv();
    const mail = 'couple@exemple.fr';
    appel(f, { action: 'demander_code', mail });
    const code = codeRecu(f);
    expect(appel(f, { action: 'verifier_code', mail, code }).data).toMatchObject({ choix: [{ id: 'A002' }, { id: 'A003' }] });
    expect(appel(f, { action: 'verifier_code', mail, code, idGuide: 'A001' }).data).toHaveProperty('choix');
    expect(appel(f, { action: 'verifier_code', mail, code, idGuide: 'A003' }).data).toMatchObject({ guide: { prenom: 'Zoé' } });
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
