import { useEffect, useMemo, useState } from 'preact/hooks';
import { listerPresents } from '../shared/mail';
import { nomComplet, normaliser } from '../shared/noms';
import { ecrireNombre, lireNombre } from '../shared/nombres';
import type { Accueil, EtatMail, Membre, Presence, Rando } from '../shared/types';
import type { ErreurApi } from './api';
import { aujourdhui, dateLongue, nbPresents, nouvelId, pluriel } from './outils';

export type Appel = <T>(action: string, corps?: Record<string, unknown>) => Promise<T>;
export type Fini = (r: Rando, message: string) => void;

interface Props {
  donnees: Accueil;
  rando?: Rando;
  terminer?: boolean;
  appel: Appel;
  fini: Fini;
}

const EXTERIEUR = 'exterieur';

export function Formulaire({ donnees, rando, terminer, appel, fini }: Props) {
  const [id] = useState(() => rando?.id ?? nouvelId());
  const [faite, setFaite] = useState(terminer || rando?.statut === 'terminée');
  const [date, setDate] = useState(rando?.date ?? aujourdhui());
  const [lieu, setLieu] = useState(rando?.lieu ?? '');
  const [idGuide, setIdGuide] = useState(rando ? rando.idGuide || EXTERIEUR : donnees.guide.id);
  const [guideExterieur, setGuideExterieur] = useState(rando?.guideExterieur ?? '');
  const [presences, setPresences] = useState<Presence[]>(rando?.presences ?? []);
  const [distance, setDistance] = useState(rando?.distance ? ecrireNombre(rando.distance) : '');
  const [denivele, setDenivele] = useState(rando?.denivele != null ? ecrireNombre(rando.denivele) : '');
  const [commentaires, setCommentaires] = useState(rando?.commentaires ?? '');
  const [renvoyer, setRenvoyer] = useState(false);
  const [ecran, setEcran] = useState<'saisie' | 'presents' | 'resume'>('saisie');
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');

  useEffect(() => window.scrollTo(0, 0), [ecran]);

  const guides = donnees.membres.filter((m) => (m.estGuide && m.actif) || m.id === rando?.idGuide);
  const lieux = [...new Set(donnees.randos.map((r) => r.lieu))].sort((a, b) => a.localeCompare(b, 'fr'));
  const brouillon: Rando = {
    id,
    statut: faite ? 'terminée' : 'préparée',
    date,
    lieu: lieu.trim(),
    distance: lireNombre(distance),
    denivele: lireNombre(denivele),
    idGuide: idGuide === EXTERIEUR ? '' : idGuide,
    guideExterieur: idGuide === EXTERIEUR ? guideExterieur.trim() : '',
    commentaires: commentaires.trim(),
    presences,
    saisiPar: rando?.saisiPar ?? '',
    mailEnvoyeLe: rando?.mailEnvoyeLe ?? '',
  };

  const verifier = (): boolean => {
    const b = brouillon;
    const probleme = !b.date
      ? 'Indiquez la date.'
      : !b.lieu
        ? 'Indiquez le lieu.'
        : !b.idGuide && !b.guideExterieur
          ? 'Indiquez le nom du guide.'
          : faite && !b.distance
            ? 'Indiquez la distance, avec des chiffres seulement. Par exemple : 8,5'
            : denivele.trim() && b.denivele === null
              ? 'Pour la montée, écrivez des chiffres seulement. Par exemple : 250'
              : '';
    setErreur(probleme);
    if (probleme) return false;
    if (faite && b.distance! > 40 && !confirm(`${distance} km, c’est beaucoup. Est-ce bien la bonne distance ?`)) return false;
    if (faite && (b.denivele ?? 0) > 2000 && !confirm(`${denivele} m de montée, c’est beaucoup. Est-ce bien le bon chiffre ?`)) return false;
    if (faite && b.date > aujourdhui() && !confirm('Cette date n’est pas encore passée. La rando est-elle vraiment terminée ?')) return false;
    const double = donnees.randos.find(
      (r) => r.id !== id && r.statut !== 'annulée' && r.date === b.date && r.idGuide === b.idGuide && r.guideExterieur === b.guideExterieur,
    );
    return !double || confirm(`Une rando existe déjà ce jour-là avec ce guide : « ${double.lieu} ». Continuer quand même ?`);
  };

  const enregistrer = async () => {
    if (rando && rando.idGuide !== donnees.guide.id && !terminer) {
      if (!confirm('Cette rando est celle d’un autre guide. Enregistrer vos changements ?')) return;
    }
    setEnCours(true);
    setErreur('');
    try {
      const r = await appel<{ rando: Rando; mail: EtatMail; message: string }>('enregistrer_rando', {
        rando: brouillon,
        renvoyerMail: renvoyer,
      });
      const messages: Record<EtatMail, string> = {
        envoyé: 'La rando est enregistrée et le mail est envoyé.',
        désactivé: 'La rando est enregistrée. L’envoi des mails est coupé dans les réglages du club.',
        échec: `La rando est enregistrée, mais le mail n’est pas parti. ${r.message}`,
        'non demandé': 'La rando est enregistrée.',
      };
      fini(r.rando, messages[r.mail]);
    } catch (e) {
      setErreur((e as ErreurApi).message);
      setEnCours(false);
    }
  };

  if (ecran === 'presents') {
    return (
      <ChoixPresents
        donnees={donnees}
        faite={faite}
        idGuide={brouillon.idGuide}
        presences={presences}
        changer={setPresences}
        fermer={() => setEcran('saisie')}
      />
    );
  }

  const alerte = erreur && (
    <p role="alert" class="avis">
      {erreur}
    </p>
  );
  const total = nbPresents(brouillon);

  if (ecran === 'resume') {
    const l = listerPresents(brouillon, (x) => {
      const m = donnees.membres.find((y) => y.id === x);
      return m ? nomComplet(m) : '';
    });
    const dejaEnvoye = !!rando?.mailEnvoyeLe;
    return (
      <>
        <main>
          <h1>Tout est juste ?</h1>
          <p>
            <strong>{brouillon.lieu}</strong>
            <br />
            {dateLongue(date)}
            <br />
            Guide : {l.guide}
          </p>
          <p>
            {ecrireNombre(brouillon.distance ?? 0)} km
            {brouillon.denivele !== null && `, ${ecrireNombre(brouillon.denivele)} m de montée`}
          </p>
          {brouillon.commentaires && <p class="texte">{brouillon.commentaires}</p>}
          <h2>{pluriel(total, 'présent')}</h2>
          <p>{[...l.presents, ...l.invites.map((n) => `${n} (invité)`)].join(', ')}</p>
          {dejaEnvoye && (
            <label class="case">
              <input type="checkbox" checked={renvoyer} onChange={(e) => setRenvoyer(e.currentTarget.checked)} />
              <span>Renvoyer le mail, avec la mention « Correction »</span>
            </label>
          )}
        </main>
        <footer class="actions">
          {alerte}
          <button onClick={enregistrer} disabled={enCours}>
            {enCours ? 'Enregistrement…' : dejaEnvoye && !renvoyer ? 'Enregistrer' : 'Valider et envoyer le mail'}
          </button>
          <button class="secondaire" onClick={() => setEcran('saisie')} disabled={enCours}>
            Corriger
          </button>
        </footer>
      </>
    );
  }

  return (
    <form
      class="page"
      noValidate
      onInput={() => setErreur('')}
      onSubmit={(e) => {
        e.preventDefault();
        if (enCours || !verifier()) return;
        if (faite) setEcran('resume');
        else void enregistrer();
      }}
    >
      <main>
        <h1>{terminer ? 'Terminer la rando' : rando ? 'Modifier la rando' : 'Nouvelle rando'}</h1>
        {!rando && (
          <fieldset class="deux">
            <legend>Cette rando est</legend>
            <label>
              <input type="radio" name="etat" checked={!faite} onChange={() => setFaite(false)} />
              <span>À venir</span>
            </label>
            <label>
              <input type="radio" name="etat" checked={faite} onChange={() => setFaite(true)} />
              <span>Déjà faite</span>
            </label>
          </fieldset>
        )}
        <label for="date">Date</label>
        <input id="date" type="date" value={date} onInput={(e) => setDate(e.currentTarget.value)} />
        <label for="lieu">Lieu</label>
        <input id="lieu" list="lieux" autocomplete="off" value={lieu} onInput={(e) => setLieu(e.currentTarget.value)} />
        <datalist id="lieux">
          {lieux.map((l) => (
            <option key={l} value={l} />
          ))}
        </datalist>
        <label for="guide">Guide</label>
        <select id="guide" value={idGuide} onChange={(e) => setIdGuide(e.currentTarget.value)}>
          {guides.map((g) => (
            <option key={g.id} value={g.id}>
              {nomComplet(g)}
            </option>
          ))}
          <option value={EXTERIEUR}>Un guide extérieur au club</option>
        </select>
        {idGuide === EXTERIEUR && (
          <>
            <label for="exterieur">Nom du guide extérieur</label>
            <input id="exterieur" value={guideExterieur} onInput={(e) => setGuideExterieur(e.currentTarget.value)} />
          </>
        )}
        <span class="titre">{faite ? 'Présents' : 'Participants (facultatif)'}</span>
        <button type="button" class="secondaire" onClick={() => { setErreur(''); setEcran('presents'); }}>
          {pluriel(total, faite ? 'présent' : 'inscrit')}, guide compris : {faite ? 'vérifier' : 'choisir'}
        </button>
        {faite && (
          <>
            <label for="distance">Distance en km</label>
            <input id="distance" inputMode="decimal" autocomplete="off" placeholder="Exemple : 8,5" value={distance} onInput={(e) => setDistance(e.currentTarget.value)} />
            <label for="denivele">Montée en mètres (D+)</label>
            <input id="denivele" inputMode="decimal" autocomplete="off" placeholder="Exemple : 250" value={denivele} onInput={(e) => setDenivele(e.currentTarget.value)} />
          </>
        )}
        <label for="commentaires">Commentaires (facultatif)</label>
        <textarea id="commentaires" rows={3} value={commentaires} onInput={(e) => setCommentaires(e.currentTarget.value)} />
      </main>
      <footer class="actions">
        {alerte}
        <button disabled={enCours}>{enCours ? 'Enregistrement…' : faite ? 'Continuer' : 'Enregistrer la préparation'}</button>
      </footer>
    </form>
  );
}

function ChoixPresents(p: {
  donnees: Accueil;
  faite: boolean;
  idGuide: string;
  presences: Presence[];
  changer: (f: (l: Presence[]) => Presence[]) => void;
  fermer: () => void;
}) {
  const [recherche, setRecherche] = useState('');
  const [invite, setInvite] = useState('');
  // Les habitués d'abord. L'ordre ne bouge pas pendant qu'on coche.
  const membres = useMemo(() => {
    const venues = new Map<string, number>();
    for (const r of p.donnees.randos) {
      for (const x of r.presences) if (x.idAdherent) venues.set(x.idAdherent, (venues.get(x.idAdherent) ?? 0) + 1);
    }
    const coches = new Set(p.presences.map((x) => x.idAdherent));
    return p.donnees.membres
      .filter((m) => (m.actif || coches.has(m.id)) && m.id !== p.idGuide)
      .sort((a, b) => (venues.get(b.id) ?? 0) - (venues.get(a.id) ?? 0) || nomComplet(a).localeCompare(nomComplet(b), 'fr'));
  }, []);
  const guide = p.donnees.membres.find((m) => m.id === p.idGuide);
  const coches = new Set(p.presences.map((x) => x.idAdherent));
  const invites = p.presences.filter((x) => !x.idAdherent);
  const mots = normaliser(recherche).split(' ');
  const visibles = membres.filter((m) => mots.every((mot) => normaliser(nomComplet(m)).includes(mot)));
  const nb = p.presences.filter((x) => x.idAdherent !== p.idGuide || !x.idAdherent).length + (p.idGuide ? 1 : 0);

  const basculer = (m: Membre) =>
    p.changer((l) =>
      l.some((x) => x.idAdherent === m.id)
        ? l.filter((x) => x.idAdherent !== m.id)
        : [...l, { type: 'adhérent', idAdherent: m.id, nom: nomComplet(m) }],
    );
  const ajouter = () => {
    const nom = invite.trim();
    if (nom && !invites.some((x) => normaliser(x.nom) === normaliser(nom))) {
      p.changer((l) => [...l, { type: 'invité', idAdherent: '', nom }]);
    }
    setInvite('');
  };

  return (
    <>
      <main>
        <h1>{p.faite ? 'Qui était là ?' : 'Qui vient ?'}</h1>
        <label for="recherche">Chercher un nom</label>
        <input id="recherche" type="search" autocomplete="off" value={recherche} onInput={(e) => setRecherche(e.currentTarget.value)} />
        {guide && !recherche && <p>{nomComplet(guide)}, guide, est déjà compté.</p>}
        <div class="groupe liste">
          {visibles.map((m) => (
            <label class="case" key={m.id}>
              <input type="checkbox" checked={coches.has(m.id)} onChange={() => basculer(m)} />
              <span>
                {nomComplet(m)}
                {!m.licence && <small>Licence à vérifier</small>}
              </span>
            </label>
          ))}
        </div>
        {visibles.length === 0 && <p>Aucun adhérent ne porte ce nom. Vous pouvez l’ajouter comme invité.</p>}
        <h2>Invités</h2>
        {invites.map((x) => (
          <label class="case" key={x.nom}>
            <input type="checkbox" checked onChange={() => p.changer((l) => l.filter((y) => y !== x))} />
            <span>{x.nom}</span>
          </label>
        ))}
        <label for="invite">Prénom et nom de l’invité</label>
        <input id="invite" autocomplete="off" value={invite} onInput={(e) => setInvite(e.currentTarget.value)} />
        <button type="button" class="secondaire" onClick={ajouter} disabled={!invite.trim()}>
          Ajouter cet invité
        </button>
      </main>
      <footer class="actions">
        <button
          type="button"
          onClick={p.fermer}
        >
          Valider : {pluriel(nb, p.faite ? 'présent' : 'inscrit')}
        </button>
      </footer>
    </>
  );
}
