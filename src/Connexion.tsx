import { useState } from 'preact/hooks';
import { appeler, ErreurApi } from './api';
import type { Session } from './session';

type Choix = { id: string; nom: string }[];

export function Connexion({ entrer, message }: { entrer: (s: Session) => void; message: string }) {
  const [mail, setMail] = useState('');
  const [choix, setChoix] = useState<Choix>([]);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState(message);

  const connecter = async (idGuide?: string) => {
    if (enCours) return;
    setEnCours(true);
    setErreur('');
    try {
      const r = await appeler<Session | { choix: Choix }>('connexion', { mail, idGuide });
      if (!('choix' in r)) return entrer(r);
      setChoix(r.choix);
    } catch (e) {
      setErreur((e as ErreurApi).message);
    }
    setEnCours(false);
  };

  const alerte = (
    <p role="alert" class={erreur ? 'avis' : ''}>
      {erreur}
    </p>
  );

  if (choix.length > 0) {
    return (
      <main class="connexion">
        <h1>Qui êtes-vous ?</h1>
        <p>Plusieurs guides utilisent cette adresse.</p>
        {alerte}
        {choix.map((c) => (
          <button key={c.id} disabled={enCours} onClick={() => connecter(c.id)}>
            {c.nom}
          </button>
        ))}
        <button class="secondaire" disabled={enCours} onClick={() => setChoix([])}>
          Changer d’adresse
        </button>
      </main>
    );
  }

  return (
    <main class="connexion">
      <img src="./logo-480.jpg" alt="Les Randonneurs du Razès et du Limouxin" width="200" height="200" />
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void connecter();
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
          value={mail}
          onInput={(e) => setMail(e.currentTarget.value.trim())}
        />
        {alerte}
        <button disabled={enCours}>{enCours ? 'Connexion…' : 'Entrer'}</button>
      </form>
    </main>
  );
}
