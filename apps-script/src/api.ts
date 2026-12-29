/**
 * Cœur de l'API, sans aucun appel à Google : tout passe par `Env`, ce qui permet de le tester.
 */
import { nomComplet } from '../../shared/noms';
import { peutModifier } from '../../shared/droits';
import { remplirModele, valeursMail } from '../../shared/mail';
import { ErreurClaire } from '../../shared/tableau';
import { lireTelephone } from '../../shared/telephone';
import { DIFFICULTES, TYPES, type Accueil, type Contact, type Difficulte, type EtatMail, type Presence, type Rando, type TypeRando } from '../../shared/types';

export interface Adherent {
  id: string;
  nom: string;
  prenom: string;
  mail: string;
  estGuide: boolean;
  actif: boolean;
  urgenceNom: string;
  urgenceLien: string;
  urgenceTel: string;
}

export type Urgence = Pick<Contact, 'urgenceNom' | 'urgenceLien' | 'urgenceTel'>;

export interface Env {
  maintenant(): number;
  /** Texte hexadécimal imprévisible d'au moins 32 caractères. */
  aleatoire(): string;
  sha256(texte: string): string;
  magasin: {
    lire(cle: string): string | null;
    ecrire(cle: string, valeur: string): void;
    supprimer(cle: string): void;
    cles(): string[];
  };
  /** Exécute une écriture sans qu'une autre puisse s'y mêler. */
  exclusif<T>(action: () => T): T;
  adherents(): Adherent[];
  randos(): Rando[];
  /** Crée la rando, ou remplace celle qui a le même ID. */
  ecrireRando(r: Rando): void;
  ecrireContact(idAdherent: string, c: Urgence): void;
  /** Réglages de l'onglet « Paramètres », clés normalisées. */
  parametres(): Map<string, string>;
  envoyerMail(m: { a: string; cc?: string; objet: string; corps: string; nom?: string }): void;
  journal(qui: string, action: string, detail: string): void;
}

export type Reponse =
  | { ok: true; data: unknown; error: null }
  | { ok: false; data: null; error: { code: string; message: string } };

type Corps = Record<string, unknown>;
interface Route {
  /** Absent : une session valide est exigée. C'est donc le cas par défaut. */
  publique?: true;
  executer(env: Env, corps: Corps, guide: Adherent): unknown;
}

const JOUR = 24 * 60 * 60_000;
export const REGLES = { dureeSession: 90 * JOUR, refusNotesParJour: 20 };

const texte = (v: unknown, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const guidesActifs = (env: Env) => env.adherents().filter((a) => a.estGuide && a.actif && a.mail && a.id);

function lireJson<T>(env: Env, cle: string, defaut: T): T {
  const brut = env.magasin.lire(cle);
  return brut ? (JSON.parse(brut) as T) : defaut;
}

/** Note les adresses refusées, pour aider un guide qui s'est trompé. Limité, pour ne pas remplir le journal. */
function noterRefus(env: Env, mail: string): void {
  const t = env.maintenant();
  const refus = lireJson<number[]>(env, 'refus', []).filter((d) => t - d < JOUR);
  if (refus.length >= REGLES.refusNotesParJour) return;
  env.magasin.ecrire('refus', JSON.stringify([...refus, t]));
  env.journal('', 'Connexion refusée', mail);
}

function nettoyer(env: Env): void {
  const t = env.maintenant();
  for (const cle of env.magasin.cles()) {
    if (!cle.startsWith('session:')) continue;
    if (lireJson(env, cle, { fin: 0 }).fin < t) env.magasin.supprimer(cle);
  }
}

export const ROUTES: Record<string, Route> = {
  // Choix du club : le mail suffit, sans code. Qui connaît le mail d'un guide peut donc entrer.
  connexion: {
    publique: true,
    executer(env, corps) {
      const mail = texte(corps.mail).toLowerCase();
      if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(mail)) {
        throw new ErreurClaire('Cette adresse mail semble incomplète. Vérifiez-la, puis réessayez.', 'mail');
      }
      const guides = guidesActifs(env).filter((g) => g.mail === mail);
      if (guides.length === 0) {
        noterRefus(env, mail);
        throw new ErreurClaire('Cette adresse n’est pas celle d’un guide du club. Vérifiez-la, ou demandez au responsable du club.', 'mail');
      }
      // Deux guides peuvent partager une adresse, par exemple un couple.
      const guide = guides.length > 1 ? guides.find((g) => g.id === corps.idGuide) : guides[0];
      if (!guide) return { choix: guides.map((g) => ({ id: g.id, nom: nomComplet(g) })) };

      nettoyer(env);
      const jeton = env.aleatoire() + env.aleatoire();
      env.magasin.ecrire(
        `session:${env.sha256(jeton)}`,
        JSON.stringify({ id: guide.id, fin: env.maintenant() + REGLES.dureeSession }),
      );
      env.journal(nomComplet(guide), 'Connexion', '');
      return { jeton, guide: profil(guide) };
    },
  },

  accueil: {
    executer: (env, _corps, guide): Accueil => ({
      guide: profil(guide),
      membres: env.adherents().map(({ id, prenom, nom, estGuide, actif }) => ({ id, prenom, nom, estGuide, actif })),
      randos: env.randos(),
      debutSaison: env.parametres().get('debut de saison') || '01/09',
    }),
  },

  enregistrer_rando: {
    executer: (env, corps, guide) => env.exclusif((): { rando: Rando; mail: EtatMail; message: string } => {
      const ancienne = env.randos().find((r) => r.id === (corps.rando as Corps | undefined)?.id);
      if (ancienne && !peutModifier(ancienne, guide)) {
        throw new ErreurClaire('Cette rando est celle d’un autre guide. Lui seul peut la modifier.', 'interdit');
      }
      const rando = lireRando(env, corps.rando, ancienne, guide);
      env.ecrireRando(rando);
      const correction = ancienne?.mailEnvoyeLe ? true : false;
      // Pas de compte rendu pour un balisage ou une reconnaissance.
      if (rando.type !== 'Rando' || rando.statut !== 'terminée' || (correction && corps.renvoyerMail !== true)) {
        return { rando, mail: 'non demandé', message: '' };
      }
      // La rando est déjà enregistrée : un mail en échec ne fait rien perdre.
      try {
        if (!envoyerCompteRendu(env, rando, correction)) return { rando, mail: 'désactivé', message: '' };
      } catch (e) {
        env.journal(nomComplet(guide), 'Erreur', `Mail de la rando ${rando.id} : ${e instanceof Error ? e.message : String(e)}`);
        return { rando, mail: 'échec', message: e instanceof ErreurClaire ? e.message : 'Prévenez le responsable du club.' };
      }
      const envoyee = { ...rando, mailEnvoyeLe: new Date(env.maintenant()).toISOString() };
      env.ecrireRando(envoyee);
      env.journal(nomComplet(guide), 'Mail envoyé', rando.id);
      return { rando: envoyee, mail: 'envoyé', message: '' };
    }),
  },

  contacts: {
    executer(env, corps, guide): { contacts: Contact[] } {
      const { rando, ids } = participants(env, corps.idRando);
      env.journal(nomComplet(guide), 'Contacts d’urgence consultés', `Rando ${rando.id}`);
      const contacts = env
        .adherents()
        .filter((a) => ids.has(a.id))
        .map((a) => ({ idAdherent: a.id, nom: nomComplet(a), urgenceNom: a.urgenceNom, urgenceLien: a.urgenceLien, urgenceTel: a.urgenceTel }));
      const invites = rando.presences
        .filter((p) => !p.idAdherent)
        .map((p) => ({ idAdherent: '', nom: `${p.nom} (invité)`, urgenceNom: '', urgenceLien: '', urgenceTel: '' }));
      return { contacts: [...contacts, ...invites].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')) };
    },
  },

  // Même périmètre que la lecture : seulement les adhérents d'une rando précise.
  enregistrer_contact: {
    executer: (env, corps, guide) => env.exclusif((): { contact: Contact } => {
      const { rando, ids } = participants(env, corps.idRando);
      const adherent = env.adherents().find((a) => a.id === corps.idAdherent && ids.has(a.id));
      if (!adherent) throw new ErreurClaire('Cette personne ne fait pas partie des adhérents de cette rando.', 'introuvable');
      const urgenceNom = texte(corps.nom, 80);
      if (!urgenceNom) throw new ErreurClaire('Indiquez le nom de la personne à prévenir.', 'saisie');
      const urgenceTel = lireTelephone(texte(corps.tel, 40));
      if (!urgenceTel) throw new ErreurClaire('Le numéro semble faux. Il doit avoir 10 chiffres.', 'saisie');
      const urgence = { urgenceNom, urgenceLien: texte(corps.lien, 40), urgenceTel };
      env.ecrireContact(adherent.id, urgence);
      // Ni le nom ni le numéro du proche dans le journal.
      env.journal(nomComplet(guide), 'Contact d’urgence enregistré', `Rando ${rando.id}, adhérent ${adherent.id}`);
      return { contact: { idAdherent: adherent.id, nom: nomComplet(adherent), ...urgence } };
    }),
  },

  deconnexion: {
    executer(env, corps, guide) {
      env.magasin.supprimer(`session:${env.sha256(texte(corps.jeton))}`);
      env.journal(nomComplet(guide), 'Déconnexion', '');
      return {};
    },
  },
};

function participants(env: Env, idRando: unknown): { rando: Rando; ids: Set<string> } {
  const rando = env.randos().find((r) => r.id === idRando);
  if (!rando) throw new ErreurClaire('Cette rando est introuvable. Revenez à l’accueil.', 'introuvable');
  const ids = new Set(rando.presences.map((p) => p.idAdherent).filter(Boolean));
  if (rando.idGuide) ids.add(rando.idGuide);
  return { rando, ids };
}

const profil = (g: Adherent) => ({ id: g.id, prenom: g.prenom, nom: g.nom });

function nombre(v: unknown, nom: string): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100_000) {
    throw new ErreurClaire(`${nom} : écrivez seulement un nombre.`, 'saisie');
  }
  return v;
}

function lireRando(env: Env, brut: unknown, ancienne: Rando | undefined, guide: Adherent): Rando {
  const c = (typeof brut === 'object' && brut !== null ? brut : {}) as Corps;
  const refus = (m: string) => new ErreurClaire(m, 'saisie');
  const adherents = new Map(env.adherents().map((a) => [a.id, a]));

  const id = texte(c.id, 80);
  if (!/^[\w-]{6,60}$/.test(id)) throw refus('Cette rando n’a pas pu être enregistrée. Revenez à l’accueil et recommencez.');
  // Absent : une page ouverte avant l'ajout de ce choix.
  const type = (texte(c.type) || ancienne?.type || 'Rando') as TypeRando;
  if (!TYPES.includes(type)) throw refus('Choisissez le type : rando, balisage ou reconnaissance.');
  const statut = c.statut;
  if (statut !== 'préparée' && statut !== 'terminée' && statut !== 'annulée') throw refus('L’état de la rando est inconnu.');
  const date = texte(c.date);
  const jour = new Date(`${date}T12:00:00Z`);
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || Number.isNaN(jour.getTime()) || jour.toISOString().slice(0, 10) !== date) {
    throw refus('Indiquez la date de la rando.');
  }
  // Deux heures d'avance sur l'heure universelle : jamais en retard sur l'heure française.
  if (statut === 'terminée' && date > new Date(env.maintenant() + 2 * 3_600_000).toISOString().slice(0, 10)) {
    throw refus('Cette rando n’a pas encore eu lieu : enregistrez-la en brouillon.');
  }
  const lieu = texte(c.lieu);
  if (!lieu) throw refus('Indiquez la commune de la rando.');
  const circuit = texte(c.circuit);
  const difficulte = texte(c.difficulte) as Difficulte;
  if (difficulte !== '' && !DIFFICULTES.includes(difficulte)) throw refus('Choisissez la difficulté : facile, moyen ou difficile.');
  const idGuide = texte(c.idGuide);
  const guideExterieur = idGuide ? '' : texte(c.guideExterieur);
  if (idGuide ? !adherents.has(idGuide) : !guideExterieur) throw refus('Indiquez le guide de la rando.');
  const distance = nombre(c.distance, 'Distance');
  if (statut === 'terminée' && !distance) throw refus('Indiquez la distance de la rando.');

  const presences = new Map<string, Presence>();
  for (const p of (Array.isArray(c.presences) ? c.presences.slice(0, 200) : []) as Corps[]) {
    const idAdherent = texte(p?.idAdherent);
    if (idAdherent) {
      const a = adherents.get(idAdherent);
      if (!a) throw refus('Un participant n’est plus dans la liste des adhérents. Rouvrez l’application.');
      presences.set(idAdherent, { type: 'adhérent', idAdherent, nom: nomComplet(a) });
    } else {
      const nom = texte(p?.nom, 80);
      if (nom) presences.set(`invité ${nom.toLowerCase()}`, { type: 'invité', idAdherent: '', nom });
    }
  }
  return {
    id, type, statut, date, lieu, circuit, difficulte, distance, idGuide, guideExterieur,
    denivele: nombre(c.denivele, 'Dénivelé'),
    commentaires: texte(c.commentaires, 3000),
    presences: [...presences.values()],
    saisiPar: ancienne?.saisiPar || nomComplet(guide),
    mailEnvoyeLe: ancienne?.mailEnvoyeLe ?? '',
  };
}

const adresses = (t = '') => t.split(/[,;\n]/).map((a) => a.trim()).filter(Boolean);

/** Renvoie faux si l'envoi est désactivé dans les réglages. */
function envoyerCompteRendu(env: Env, rando: Rando, correction: boolean): boolean {
  const p = env.parametres();
  if (p.get('envoi active')?.toLowerCase() !== 'oui') return false;
  const a = adresses(p.get('destinataires'));
  if (a.length === 0) throw new ErreurClaire('Aucun destinataire n’est indiqué dans les réglages du club.');
  const adherents = env.adherents();
  const guide = adherents.find((x) => x.id === rando.idGuide);
  const cc = adresses(p.get('copies'));
  if (p.get('guide en copie')?.toLowerCase() === 'oui' && guide?.mail) cc.push(guide.mail);
  const valeurs = valeursMail(rando, (id) => {
    const x = adherents.find((y) => y.id === id);
    return x ? nomComplet(x) : '';
  });
  const objet = remplirModele(p.get('objet') ?? '', valeurs).replace(/\s+/g, ' ');
  env.envoyerMail({
    a: a.join(','),
    cc: cc.join(','),
    objet: correction ? `Correction : ${objet}` : objet,
    corps: remplirModele(p.get('corps du mail') ?? '', valeurs),
    nom: p.get('nom de l expediteur'),
  });
  return true;
}

function verifierSession(env: Env, corps: Corps): Adherent {
  const refus = new ErreurClaire('Votre connexion n’est plus valable. Connectez-vous à nouveau.', 'session');
  const jeton = texte(corps.jeton);
  if (!/^[0-9a-f]{64,}$/.test(jeton)) throw refus;
  const session = lireJson<{ id: string; fin: number } | null>(env, `session:${env.sha256(jeton)}`, null);
  if (!session || session.fin < env.maintenant()) throw refus;
  // Relu à chaque appel : retirer un guide dans le Sheet coupe son accès tout de suite.
  const guide = guidesActifs(env).find((g) => g.id === session.id);
  if (!guide) throw refus;
  return guide;
}

export function traiter(env: Env, brut: string): Reponse {
  const echec = (code: string, message: string): Reponse => ({ ok: false, data: null, error: { code, message } });
  let corps: Corps;
  try {
    const lu: unknown = JSON.parse(brut);
    if (typeof lu !== 'object' || lu === null || Array.isArray(lu)) throw new Error();
    corps = lu as Corps;
  } catch {
    return echec('demande', 'La demande n’a pas été comprise.');
  }
  const action = texte(corps.action);
  try {
    const route = Object.prototype.hasOwnProperty.call(ROUTES, action) ? ROUTES[action] : undefined;
    if (!route) throw new ErreurClaire('Cette action n’existe pas. Fermez puis rouvrez l’application.', 'action');
    const guide = route.publique ? (undefined as unknown as Adherent) : verifierSession(env, corps);
    return { ok: true, data: route.executer(env, corps, guide), error: null };
  } catch (e) {
    if (e instanceof ErreurClaire && e.code !== 'colonne') return echec(e.code, e.message);
    try {
      env.journal('', 'Erreur', `${action} : ${e instanceof Error ? e.message : String(e)}`);
    } catch {
      // Le journal lui-même est indisponible : la réponse part quand même.
    }
    return echec('interne', 'Le site a rencontré un problème. Réessayez, puis prévenez le responsable du club.');
  }
}
