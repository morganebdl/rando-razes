import { useState } from 'preact/hooks';
import { appeler, ErreurApi } from './api';
import type { Guide, Session } from './session';

type Verification = { jeton: string; guide: Guide } | { choix: { id: string; nom: string }[] };

export function Connexion({ entrer, message }: { entrer: (s: Session) => void; message: string }) {
  const [etape, setEtape] = useState<'mail' | 'code' | 'choix'>('mail');
  const [mail, setMail] = useState('');
  const [code, setCode] = useState('');
  const [choix, setChoix] = useState<{ id: string; nom: string }[]>([]);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState(message);

  const tenter = async (action: () => Promise<void>) => {
    if (enCours) return;
    setEnCours(true);
    setErreur('');
    try {
      await action();
    } catch (e) {
      setErreur((e as ErreurApi).message);
    }
    setEnCours(false);
  };

  const demander = () =>
    tenter(async () => {
      await appeler('demander_code', { mail });
      setCode('');
      setEtape('code');
    });

  const verifier = (idGuide?: string) =>
    tenter(async () => {
      const r = await appeler<Verification>('verifier_code', { mail, code, idGuide });
      if ('choix' in r) {
        setChoix(r.choix);
        setEtape('choix');
      } else entrer(r);
    });

  const alerte = (
    <p role="alert" class={erreur ? 'avis' : ''}>
      {erreur}
    </p>
  );

  if (etape === 'choix') {
    return (
      <main class="connexion">
        <h1>Qui êtes-vous ?</h1>
        <p>Plusieurs guides utilisent cette adresse.</p>
        {alerte}
        {choix.map((c) => (
          <button key={c.id} disabled={enCours} onClick={() => verifier(c.id)}>
            {c.nom}
          </button>
        ))}
      </main>
    );
  }

  return (
    <main class="connexion">
      {etape === 'mail' && (
        <img src="./logo-480.jpg" alt="Les Randonneurs du Razès et du Limouxin" width="200" height="200" />
      )}
      {etape === 'mail' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void demander();
          }}
        >
          <h1>Espace des guides</h1>
          <label for="mail">Votre adresse mail</label>
          <input
            id="mail"
            type="email"
            inputMode="email"
            autocomplete="email"
            autocapitalize="none"
            required
            value={mail}
            onInput={(e) => setMail(e.currentTarget.value.trim())}
          />
          {alerte}
          <button disabled={enCours}>{enCours ? 'Envoi en cours…' : 'Recevoir mon code'}</button>
        </form>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void verifier();
          }}
        >
          <h1>Votre code</h1>
          <p>
            Si <strong>{mail}</strong> est l’adresse d’un guide du club, un code à 6 chiffres vient d’y être envoyé. Regardez
            aussi dans les indésirables.
          </p>
          <label for="code">Code à 6 chiffres</label>
          <input
            id="code"
            class="code"
            inputMode="numeric"
            autocomplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            title="Les 6 chiffres reçus par mail"
            maxLength={7}
            required
            value={code}
            onInput={(e) => setCode(e.currentTarget.value)}
          />
          {alerte}
          <button disabled={enCours}>{enCours ? 'Vérification…' : 'Me connecter'}</button>
          <button
            type="button"
            class="secondaire"
            disabled={enCours}
            onClick={() => {
              setErreur('');
              setEtape('mail');
            }}
          >
            Changer d’adresse ou redemander un code
          </button>
        </form>
      )}
    </main>
  );
}
