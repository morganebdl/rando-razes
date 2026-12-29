import { render } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import { peutModifier } from '../shared/droits';
import type { Accueil as Donnees, Rando } from '../shared/types';
import { appeler, ErreurApi } from './api';
import { Connexion } from './Connexion';
import { Contacts } from './Contacts';
import { Formulaire } from './Formulaire';
import { Accueil, Calendrier, Detail, Kilometres, Liste } from './Pages';
import { formulaire } from './outils';
import { garderSession, lireSession, toutEffacer, type Session } from './session';
import { Tirer } from './Tirer';
import { nouvelleVersion } from './version';
import '@fontsource-variable/figtree/index.css';
import './style.css';

function App() {
  const [session, setSession] = useState<Session | null>(lireSession);
  const [message, setMessage] = useState('');
  const [demo, setDemo] = useState(import.meta.env.DEV);

  const entrer = (s: Session) => {
    garderSession(s);
    setMessage('');
    setSession(s);
  };
  const sortir = (texte = '') => {
    toutEffacer();
    setMessage(texte);
    setSession(null);
    location.hash = '';
  };
  // Sur l'ordinateur de développement : club fictif, connexion automatique.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    fetch('/api/demo', { method: 'POST' })
      .then((r) => r.json())
      .then((r) => entrer(r.data))
      .finally(() => setDemo(false));
  }, []);

  if (demo) return <main>Ouverture de la démo…</main>;
  return (
    <>
      {import.meta.env.DEV && <p class="demo">Démo : club fictif, aucun mail envoyé</p>}
      {session ? <Site session={session} sortir={sortir} /> : <Connexion entrer={entrer} message={message} />}
    </>
  );
}

const lireChemin = () => location.hash.replace(/^#?\/?/, '').split('/');

function Site({ session, sortir }: { session: Session; sortir: (texte?: string) => void }) {
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [erreur, setErreur] = useState('');
  const [chemin, setChemin] = useState(lireChemin);
  const [avis, setAvis] = useState('');

  const appel = useCallback(
    async <T,>(action: string, corps: Record<string, unknown> = {}): Promise<T> => {
      try {
        return await appeler<T>(action, { ...corps, jeton: session.jeton });
      } catch (e) {
        if ((e as ErreurApi).code === 'session') sortir((e as ErreurApi).message);
        throw e;
      }
    },
    [session.jeton],
  );
  const charger = useCallback(async () => {
    setErreur('');
    try {
      setDonnees(await appel<Donnees>('accueil'));
    } catch (e) {
      setErreur((e as ErreurApi).message);
    }
  }, [appel]);

  // Une appli ouverte par son raccourci n'a pas de bouton pour recharger : on le fait quand on y revient.
  const enregistrements = useRef(0);
  const actualiser = useCallback(async () => {
    if (formulaire.modifie) return;
    const avant = enregistrements.current;
    if ((await nouvelleVersion()) && !formulaire.modifie) return location.reload();
    const lues = await appel<Donnees>('accueil');
    // Une rando enregistrée entre-temps manquerait dans cette réponse.
    if (avant === enregistrements.current) setDonnees(lues);
  }, [appel]);

  useEffect(() => {
    const retour = () => {
      if (document.visibilityState === 'visible') actualiser().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', retour);
    return () => document.removeEventListener('visibilitychange', retour);
  }, [actualiser]);

  useEffect(() => {
    void charger();
    const change = () => {
      setChemin(lireChemin());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', change);
    return () => window.removeEventListener('hashchange', change);
  }, []);
  useEffect(() => {
    if (chemin[0]) return;
    return () => setAvis('');
  }, [chemin[0]]);

  const quitter = async () => {
    if (!confirm('Se déconnecter de ce téléphone ? Il faudra redonner votre mail pour revenir.')) return;
    await appeler('deconnexion', { jeton: session.jeton }).catch(() => undefined);
    sortir();
  };

  const [page = '', id = ''] = chemin;
  const entete = (
    <header class="entete">
      {page ? (
        <a
          class="retour"
          href="#/"
          onClick={(e) => {
            if (formulaire.modifie && !confirm('Quitter sans enregistrer ? Ce que vous avez saisi sera perdu.')) e.preventDefault();
          }}
        >
          <span aria-hidden="true">←</span> Accueil
        </a>
      ) : (
        <>
          <img src="./logo-480.jpg" alt="" width="48" height="48" />
          <span>Randonneurs du Razès</span>
          <button class="deconnexion" onClick={quitter}>
            Déconnexion
          </button>
        </>
      )}
    </header>
  );

  if (!donnees) {
    return (
      <>
        {entete}
        <main>
          <p role="status" class={erreur ? 'avis' : ''}>
            {erreur || 'Chargement des randos…'}
          </p>
          {erreur && <button onClick={charger}>Réessayer</button>}
        </main>
      </>
    );
  }

  const rando = donnees.randos.find((r) => r.id === id);
  const modifiable = rando && peutModifier(rando, donnees.guide);
  const enregistre = (r: Rando, texte: string) => {
    enregistrements.current++;
    setDonnees({ ...donnees, randos: [...donnees.randos.filter((x) => x.id !== r.id), r] });
    setAvis(texte);
    location.hash = '#/';
  };

  let contenu;
  if (page === 'nouvelle') contenu = <Formulaire key="nouvelle" donnees={donnees} appel={appel} fini={enregistre} />;
  else if (page === 'modifier' && rando && modifiable) contenu = <Formulaire key={id} donnees={donnees} rando={rando} appel={appel} fini={enregistre} />;
  else if (page === 'contacts' && rando) contenu = <Contacts key={id} rando={rando} appel={appel} />;
  else if (page === 'rando' && rando) contenu = <Detail donnees={donnees} rando={rando} appel={appel} fini={enregistre} />;
  else if (page === 'calendrier') contenu = <Calendrier donnees={donnees} mois={id} />;
  else if (page === 'randos') contenu = <Liste donnees={donnees} />;
  else if (page === 'km') contenu = <Kilometres donnees={donnees} />;
  else contenu = <Accueil donnees={donnees} avis={avis} />;

  return (
    <>
      {entete}
      {!page && <Tirer actualiser={actualiser} />}
      {contenu}
    </>
  );
}

render(<App />, document.getElementById('app')!);
