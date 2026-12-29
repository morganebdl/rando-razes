import { createHash, randomBytes } from 'node:crypto';
import type { Adherent, Env } from '../apps-script/src/api';
import { normaliser } from '../shared/noms';
import type { Rando } from '../shared/types';

/** Réglages comme dans l'onglet « Paramètres ». */
const VARIABLES =
  '{{type}}, {{date}}, {{lieu}} (commune et circuit), {{commune}}, {{circuit}}, {{difficulte}}, {{distance}}, {{denivele}}, {{guide}}, {{nb_presents}}, {{presents}}, {{invites}}, {{commentaires}}';

const PARAMETRES: [string, string, string][] = [
  ['Envoi activé', 'non', 'Écrivez « oui » pour que les mails de rando partent. Laissez « non » pendant les essais.'],
  ['Destinataires', '', 'Adresses qui reçoivent chaque compte rendu, séparées par des virgules.'],
  ['Copies', '', 'Adresses en copie, séparées par des virgules. Peut rester vide.'],
  ['Guide en copie', 'oui', '« oui » : le guide de la rando reçoit aussi le mail.'],
  ['Nom de l’expéditeur', 'Les Randonneurs du Razès et du Limouxin', 'Nom affiché dans la boîte mail de ceux qui reçoivent.'],
  ['Objet', 'Rapport de rando du {{date}}', `Objet du mail. Mots remplacés automatiquement : ${VARIABLES}`],
  [
    'Corps du mail',
    `Liste des personnes présentes à la rando du {{date}} à {{lieu}}

👣 Animateur : {{guide}}

📅 Date : {{date}}
📍 Lieu : {{lieu}}
🚶 Distance : {{distance}} km
⛰️ Dénivelé : +/- {{denivele}} m
🥾 Difficulté : {{difficulte}}

Commentaires : {{commentaires}}

👥 Présents ({{nb_presents}}) :
{{presents}}

Invités :
{{invites}}`,
    `Texte du mail. Mots remplacés automatiquement : ${VARIABLES}`,
  ],
  ['Début de saison', '01/09', 'Jour et mois où commence une saison. Sert à classer les randos dans l’historique.'],
];

/** Adhérents entièrement fictifs. */
export const FICTIFS: Adherent[] = [
  { id: 'A001', prenom: 'Odile', nom: 'Sapinette', mail: 'odile@exemple.fr', estGuide: true, actif: true },
  { id: 'A002', prenom: 'Firmin', nom: 'Belcaillou', mail: 'couple@exemple.fr', estGuide: true, actif: true },
  { id: 'A003', prenom: 'Zoé', nom: 'Belcaillou', mail: 'couple@exemple.fr', estGuide: true, actif: true },
  { id: 'A004', prenom: 'Gaston', nom: 'Ravinel', mail: 'gaston@exemple.fr', estGuide: false, actif: true },
  { id: 'A005', prenom: 'Lucette', nom: 'Montclair', mail: 'lucette@exemple.fr', estGuide: true, actif: false },
].map((a) => ({ ...a, urgenceNom: 'Proche Fictif', urgenceLien: 'Ami', urgenceTel: '06 39 98 00 01' }));

export function fauxEnv(adherents: Adherent[] = FICTIFS.map((a) => ({ ...a })), randos: Rando[] = []) {
  const parametres = new Map(PARAMETRES.map(([cle, valeur]) => [normaliser(cle), valeur]));
  parametres.set('envoi active', 'oui');
  parametres.set('destinataires', 'secretariat@exemple.fr');
  const donnees = new Map<string, string>();
  const mails: Parameters<Env['envoyerMail']>[0][] = [];
  const journal: string[][] = [];
  const horloge = { t: Date.UTC(2026, 11, 28, 8) };
  const env: Env = {
    maintenant: () => horloge.t,
    aleatoire: () => randomBytes(16).toString('hex'),
    sha256: (t) => createHash('sha256').update(t).digest('hex'),
    magasin: {
      lire: (c) => donnees.get(c) ?? null,
      ecrire: (c, v) => void donnees.set(c, v),
      supprimer: (c) => void donnees.delete(c),
      cles: () => [...donnees.keys()],
    },
    exclusif: (action) => action(),
    adherents: () => adherents,
    randos: () => structuredClone(randos),
    ecrireRando: (r) => {
      const i = randos.findIndex((x) => x.id === r.id);
      if (i < 0) randos.push(r);
      else randos[i] = r;
    },
    ecrireContact: (id, c) => void Object.assign(adherents.find((a) => a.id === id)!, c),
    parametres: () => parametres,
    envoyerMail: (m) => void mails.push(m),
    journal: (...l) => void journal.push(l),
  };
  return { env, adherents, randos, parametres, donnees, mails, journal, horloge };
}
