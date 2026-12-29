import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { listerPresents } from '../shared/mail';
import { normaliser, sansMajuscules } from '../shared/noms';
import { ecrireNombre, lireNombre } from '../shared/nombres';
import { DIFFICULTES, TYPES, type Accueil, type Difficulte, type EtatMail, type Membre, type Presence, type Rando, type TypeRando } from '../shared/types';
import type { ErreurApi } from './api';
import { Segments } from './Segments';
import { aujourdhui, dateLongue, formulaire, nbPresents, nomAffiche, nouvelId, pluriel } from './outils';

export type Appel = <T>(action: string, corps?: Record<string, unknown>) => Promise<T>;
export type Fini = (r: Rando, message: string) => void;

interface Props {
  donnees: Accueil;
  rando?: Rando;
  appel: Appel;
  fini: Fini;
}

const EXTERIEUR = 'exterieur';

export function Formulaire({ donnees, rando, appel, fini }: Props) {
  const [id] = useState(() => rando?.id ?? nouvelId());
  const [type, setType] = useState<TypeRando>(rando?.type ?? 'Rando');
  const [date, setDate] = useState(rando?.date ?? aujourdhui());
  const [lieu, setLieu] = useState(rando?.lieu ?? '');
  const [circuit, setCircuit] = useState(rando?.circuit ?? '');
  const [difficulte, setDifficulte] = useState<Difficulte>(rando?.difficulte ?? '');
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

  // La liste et le résumé ajoutent une étape à l'historique : le retour du téléphone ramène ici, sans rien perdre.
  const position = useRef(0);
  const ouvrir = (e: 'presents' | 'resume') => {
    position.current = window.scrollY;
    history.pushState(null, '');
    setEcran(e);
  };
  const revenir = () => history.back();
  useEffect(() => {
    formulaire.modifie = false;
    const retour = () => setEcran('saisie');
    window.addEventListener('popstate', retour);
    return () => {
      formulaire.modifie = false;
      window.removeEventListener('popstate', retour);
    };
  }, []);
  useLayoutEffect(() => window.scrollTo(0, ecran === 'saisie' ? position.current : 0), [ecran]);

  const guides = donnees.membres.filter((m) => (m.estGuide && m.actif) || m.id === rando?.idGuide);
  const dejaValidee = rando?.statut === 'terminée';
  const future = date > aujourdhui();
  const saisie: Rando = {
    id,
    type,
    statut: 'terminée',
    date,
    lieu: lieu.trim(),
    circuit: circuit.trim(),
    difficulte,
    distance: lireNombre(distance),
    denivele: lireNombre(denivele),
    idGuide: idGuide === EXTERIEUR ? '' : idGuide,
    guideExterieur: idGuide === EXTERIEUR ? guideExterieur.trim() : '',
    commentaires: commentaires.trim(),
    presences,
    saisiPar: rando?.saisiPar ?? '',
    mailEnvoyeLe: rando?.mailEnvoyeLe ?? '',
  };

  const verifier = (valider: boolean): boolean => {
    const b = saisie;
    const probleme = !b.date
      ? 'Indiquez la date.'
      : !b.lieu
        ? 'Indiquez la commune.'
        : !b.idGuide && !b.guideExterieur
          ? 'Indiquez le nom du guide.'
          : valider && future
            ? 'Cette rando n’a pas encore eu lieu : enregistrez-la en brouillon.'
          : (valider && !b.distance) || (distance.trim() && b.distance === null)
            ? 'Indiquez la distance, avec des chiffres seulement. Par exemple : 8,5'
            : denivele.trim() && b.denivele === null
              ? 'Pour la montée, écrivez des chiffres seulement. Par exemple : 250'
              : valider && !b.difficulte
                ? 'Choisissez la difficulté.'
                : '';
    setErreur(probleme);
    if (probleme) return false;
    if ((b.distance ?? 0) > 40 && !confirm(`${distance} km, c’est beaucoup. Est-ce bien la bonne distance ?`)) return false;
    if ((b.denivele ?? 0) > 2000 && !confirm(`${denivele} m de montée, c’est beaucoup. Est-ce bien le bon chiffre ?`)) return false;
    const double = donnees.randos.find(
      (r) => r.id !== id && r.statut !== 'annulée' && r.date === b.date && r.idGuide === b.idGuide && r.guideExterieur === b.guideExterieur,
    );
    return !double || confirm(`Une rando existe déjà ce jour-là avec ce guide : « ${double.lieu} ». Continuer quand même ?`);
  };

  const enregistrer = async (statut: 'préparée' | 'terminée') => {
    formulaire.modifie = true;
    setEnCours(true);
    setErreur('');
    try {
      const r = await appel<{ rando: Rando; mail: EtatMail; message: string }>('enregistrer_rando', {
        rando: { ...saisie, statut },
        renvoyerMail: renvoyer,
      });
      const messages: Record<EtatMail, string> = {
        envoyé: 'La rando est enregistrée et le mail est envoyé.',
        désactivé: 'La rando est enregistrée. L’envoi des mails est coupé dans les réglages du club.',
        échec: `La rando est enregistrée, mais le mail n’est pas parti. ${r.message}`,
        'non demandé': statut === 'préparée' ? 'Le brouillon est enregistré.' : 'La rando est enregistrée.',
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
        idGuide={saisie.idGuide}
        presences={presences}
        changer={(f) => {
          formulaire.modifie = true;
          setPresences(f);
        }}
        fermer={revenir}
      />
    );
  }

  const alerte = erreur && (
    <p role="alert" class="avis">
      {erreur}
    </p>
  );
  const total = nbPresents(saisie);

  if (ecran === 'resume') {
    const l = listerPresents(saisie, (x) => {
      const m = donnees.membres.find((y) => y.id === x);
      return m ? nomAffiche(m) : '';
    });
    const dejaEnvoye = !!rando?.mailEnvoyeLe;
    const avecMail = type === 'Rando' && (!dejaEnvoye || renvoyer);
    return (
      <>
        <main class="sans-retour">
          <h1>Tout est juste ?</h1>
          <section class="carte recap">
          <p>
            <strong>{saisie.lieu}</strong>
            <br />
            {type !== 'Rando' && (
              <>
                Type : {type}
                <br />
              </>
            )}
            {saisie.circuit && (
              <>
                Circuit : {saisie.circuit}
                <br />
              </>
            )}
            {dateLongue(date)}
            <br />
            Guide : {sansMajuscules(l.guide)}
          </p>
          <p>
            {ecrireNombre(saisie.distance ?? 0)} km
            {saisie.denivele !== null && `, ${ecrireNombre(saisie.denivele)} m de montée`}
            <br />
            Difficulté : {saisie.difficulte}
          </p>
          {saisie.commentaires && <p class="texte">{saisie.commentaires}</p>}
          <h2>{pluriel(total, 'présent')}</h2>
          <p>{sansMajuscules(l.presents.join(', '))}{l.invites.map((n) => `, ${sansMajuscules(n)} (invité)`)}</p>
          </section>
          {type !== 'Rando' && <p>Pas de mail pour ce type de sortie.</p>}
          {type === 'Rando' && dejaEnvoye && (
            <label class="case">
              <input type="checkbox" checked={renvoyer} onChange={(e) => setRenvoyer(e.currentTarget.checked)} />
              <span>Renvoyer le mail, avec la mention « Correction »</span>
            </label>
          )}
        </main>
        <footer class="actions">
          {alerte}
          <button onClick={() => enregistrer('terminée')} disabled={enCours}>
            {enCours ? 'Enregistrement…' : avecMail ? 'Valider et envoyer le mail' : dejaValidee ? 'Enregistrer' : 'Valider'}
          </button>
          <button class="secondaire" onClick={revenir} disabled={enCours}>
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
      onInput={() => {
        formulaire.modifie = true;
        setErreur('');
      }}
      onSubmit={(e) => {
        e.preventDefault();
        if (!enCours && verifier(true)) ouvrir('resume');
      }}
    >
      <main>
        <h1>{!rando ? 'Nouvelle rando' : dejaValidee ? 'Modifier la rando' : 'Compléter la rando'}</h1>
        <Segments titre="Type" visible options={TYPES.map((t) => ({ valeur: t, texte: t }))} valeur={type} changer={setType} />
        <label for="date">Date</label>
        <input id="date" type="date" value={date} onInput={(e) => setDate(e.currentTarget.value)} />
        <label for="lieu">Commune</label>
        <input id="lieu" autocomplete="off" value={lieu} onInput={(e) => setLieu(e.currentTarget.value)} />
        <label for="circuit">Circuit (facultatif)</label>
        <input id="circuit" autocomplete="off" value={circuit} onInput={(e) => setCircuit(e.currentTarget.value)} />
        <label for="guide">Guide</label>
        <select id="guide" value={idGuide} onChange={(e) => setIdGuide(e.currentTarget.value)}>
          {guides.map((g) => (
            <option key={g.id} value={g.id}>
              {nomAffiche(g)}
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
        <span class="titre">Participants ({pluriel(total, 'sélectionné')})</span>
        <button type="button" class="secondaire" onClick={() => { setErreur(''); ouvrir('presents'); }}>
          Mettre à jour la liste
        </button>
        <div class="filtres">
          <div>
        <label for="distance">Distance en km</label>
        <input id="distance" inputMode="decimal" autocomplete="off" placeholder="Ex. : 8,5" value={distance} onInput={(e) => setDistance(e.currentTarget.value)} />
          </div>
          <div>
        <label for="denivele">Montée (D+) en m</label>
        <input id="denivele" inputMode="decimal" autocomplete="off" placeholder="Ex. : 250" value={denivele} onInput={(e) => setDenivele(e.currentTarget.value)} />
          </div>
        </div>
        <Segments
          titre="Difficulté"
          visible
          options={DIFFICULTES.map((d) => ({ valeur: d, texte: d }))}
          valeur={difficulte}
          changer={setDifficulte}
        />
        <label for="commentaires">Commentaires (facultatif)</label>
        <textarea id="commentaires" rows={3} value={commentaires} onInput={(e) => setCommentaires(e.currentTarget.value)} />
      </main>
      <footer class="actions">
        {alerte}
        <button disabled={enCours || future}>
          {future
            ? `Validation possible le ${new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`
            : dejaValidee
              ? 'Continuer'
              : 'Valider la rando'}
        </button>
        {!dejaValidee && (
          <button
            type="button"
            class={future ? '' : 'secondaire'}
            disabled={enCours}
            onClick={() => verifier(false) && void enregistrer('préparée')}
          >
            {enCours ? 'Enregistrement…' : 'Enregistrer en brouillon'}
          </button>
        )}
      </footer>
    </form>
  );
}

function ChoixPresents(p: {
  donnees: Accueil;
  idGuide: string;
  presences: Presence[];
  changer: (f: (l: Presence[]) => Presence[]) => void;
  fermer: () => void;
}) {
  const [recherche, setRecherche] = useState('');
  const [invite, setInvite] = useState('');
  // Par prénom. La liste ne bouge pas pendant qu'on coche.
  const membres = useMemo(() => {
    const coches = new Set(p.presences.map((x) => x.idAdherent));
    return p.donnees.membres
      .filter((m) => (m.actif || coches.has(m.id)) && m.id !== p.idGuide)
      .sort((a, b) => nomAffiche(a).localeCompare(nomAffiche(b), 'fr'));
  }, []);
  const guide = p.donnees.membres.find((m) => m.id === p.idGuide);
  const coches = new Set(p.presences.map((x) => x.idAdherent));
  const invites = p.presences.filter((x) => !x.idAdherent);
  const mots = normaliser(recherche).split(' ');
  const visibles = membres.filter((m) => mots.every((mot) => normaliser(nomAffiche(m)).includes(mot)));
  const total = p.presences.filter((x) => x.idAdherent !== p.idGuide || !x.idAdherent).length + (p.idGuide ? 1 : 0);

  const basculer = (m: Membre) =>
    p.changer((l) =>
      l.some((x) => x.idAdherent === m.id)
        ? l.filter((x) => x.idAdherent !== m.id)
        : [...l, { type: 'adhérent', idAdherent: m.id, nom: nomAffiche(m) }],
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
      <main class="sans-retour">
        <h1>Qui participe ?</h1>
        <div class="compteur">
          <p role="status">
            <strong>{pluriel(total, 'participant')}</strong>
            {invites.length > 0 && `, dont ${pluriel(invites.length, 'invité')}`}
          </p>
        </div>
        <input aria-label="Chercher un nom" placeholder="Chercher un nom" type="search" autocomplete="off" value={recherche} onInput={(e) => setRecherche(e.currentTarget.value)} />
        {guide && !recherche && <p>{nomAffiche(guide)}, guide, est déjà compté.</p>}
        <div class="groupe liste">
          {visibles.map((m) => (
            <label class="case" key={m.id}>
              <input type="checkbox" checked={coches.has(m.id)} onChange={() => basculer(m)} />
              <span>{nomAffiche(m)}</span>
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
          Valider les participants
        </button>
      </footer>
    </>
  );
}
