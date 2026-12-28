import { useEffect, useState } from 'preact/hooks';
import type { Contact, Rando } from '../shared/types';
import type { ErreurApi } from './api';
import type { Appel } from './Formulaire';

function Appeler({ numero, texte, doux }: { numero: string; texte: string; doux?: boolean }) {
  return (
    <a
      class={`bouton urgence ${doux ? 'doux' : ''}`}
      href={`tel:${numero.replace(/[^\d+]/g, '')}`}
      onClick={(e) => {
        if (!import.meta.env.DEV) return;
        e.preventDefault();
        alert(`Démo : ce bouton appellerait le ${numero}.`);
      }}
    >
      {texte}
    </a>
  );
}

export function Contacts({ rando, appel }: { rando: Rando; appel: Appel }) {
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [erreur, setErreur] = useState('');
  const charger = () => {
    setErreur('');
    appel<{ contacts: Contact[] }>('contacts', { idRando: rando.id })
      .then((r) => setContacts(r.contacts))
      .catch((e: ErreurApi) => setErreur(e.message));
  };
  useEffect(charger, []);
  return (
    <main>
      <Appeler numero="112" texte="Appeler les secours : 112" />
      <h1>Contacts d’urgence</h1>
      <p>{rando.lieu}</p>
      {!contacts && !erreur && <p role="status">Chargement des contacts…</p>}
      {erreur && (
        <>
          <p role="alert" class="avis">{erreur}</p>
          <button onClick={charger}>Réessayer</button>
        </>
      )}
      {contacts?.map((c) => (
        <section class="carte" key={c.nom}>
          <strong>{c.nom}</strong>
          {c.urgenceTel ? (
            <>
              <span>
                {c.urgenceNom}
                {c.urgenceLien && ` (${c.urgenceLien})`}
              </span>
              <Appeler doux numero={c.urgenceTel} texte={`Appeler le ${c.urgenceTel}`} />
            </>
          ) : (
            <span class="manque">Contact manquant</span>
          )}
        </section>
      ))}
    </main>
  );
}
