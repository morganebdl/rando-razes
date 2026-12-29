import { useEffect, useState } from 'preact/hooks';
import type { Contact, Rando } from '../shared/types';
import { lireTelephone } from '../shared/telephone';
import type { ErreurApi } from './api';
import type { Appel } from './Formulaire';
import { formulaire } from './outils';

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

interface PropsSaisie {
  contact: Contact;
  rando: Rando;
  appel: Appel;
  fini: (c: Contact) => void;
  fermer: () => void;
}
function Saisie({ contact: c, rando, appel, fini, fermer }: PropsSaisie) {
  const [nom, setNom] = useState(c.urgenceNom);
  const [tel, setTel] = useState(c.urgenceTel);
  const [lien, setLien] = useState(c.urgenceLien);
  const [erreur, setErreur] = useState('');
  const [enCours, setEnCours] = useState(false);
  useEffect(
    () => () => {
      formulaire.modifie = false;
    },
    [],
  );
  const envoyer = async (e: Event) => {
    e.preventDefault();
    if (!nom.trim()) return setErreur('Indiquez le nom de la personne à prévenir.');
    if (!lireTelephone(tel)) return setErreur('Le numéro semble faux. Il doit avoir 10 chiffres.');
    setErreur('');
    setEnCours(true);
    try {
      const r = await appel<{ contact: Contact }>('enregistrer_contact', { idRando: rando.id, idAdherent: c.idAdherent, nom, tel, lien });
      formulaire.modifie = false;
      fini(r.contact);
    } catch (x) {
      setErreur((x as ErreurApi).message);
      setEnCours(false);
    }
  };
  return (
    <form onSubmit={envoyer} onInput={() => void (formulaire.modifie = true)} noValidate>
      <label for="urgence-nom">Personne à prévenir</label>
      <input id="urgence-nom" autocomplete="off" value={nom} onInput={(e) => setNom(e.currentTarget.value)} />
      <label for="urgence-tel">Son numéro de téléphone</label>
      <input id="urgence-tel" type="tel" autocomplete="off" value={tel} onInput={(e) => setTel(e.currentTarget.value)} />
      <label for="urgence-lien">Lien (facultatif)</label>
      <input id="urgence-lien" autocomplete="off" placeholder="Exemple : conjoint, fille" value={lien} onInput={(e) => setLien(e.currentTarget.value)} />
      {erreur && <p role="alert" class="avis">{erreur}</p>}
      <button disabled={enCours}>{enCours ? 'Enregistrement…' : 'Enregistrer le contact'}</button>
      <button type="button" class="secondaire" disabled={enCours} onClick={fermer}>
        Annuler
      </button>
    </form>
  );
}

export function Contacts({ rando, appel }: { rando: Rando; appel: Appel }) {
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const [erreur, setErreur] = useState('');
  const [ouvert, setOuvert] = useState('');
  const charger = () => {
    setErreur('');
    appel<{ contacts: Contact[] }>('contacts', { idRando: rando.id })
      .then((r) => setContacts(r.contacts))
      .catch((e: ErreurApi) => setErreur(e.message));
  };
  useEffect(charger, []);
  const ouvrir = (id: string) => {
    if (formulaire.modifie && !confirm('Abandonner le contact en cours de saisie ?')) return;
    formulaire.modifie = false;
    setOuvert(id);
  };
  const enregistre = (c: Contact) => {
    setContacts((tous) => tous!.map((x) => (x.idAdherent === c.idAdherent ? c : x)));
    setOuvert('');
  };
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
        <section class="carte" key={c.idAdherent || c.nom}>
          <strong>{c.nom}</strong>
          {ouvert && ouvert === c.idAdherent ? (
            <Saisie key={ouvert} contact={c} rando={rando} appel={appel} fini={enregistre} fermer={() => ouvrir('')} />
          ) : c.urgenceTel ? (
            <>
              <span>
                {c.urgenceNom}
                {c.urgenceLien && ` (${c.urgenceLien})`}
              </span>
              <Appeler doux numero={c.urgenceTel} texte={`Appeler le ${c.urgenceTel}`} />
              <button class="lien" onClick={() => ouvrir(c.idAdherent)}>
                Corriger ce contact
              </button>
            </>
          ) : (
            <>
              <span class="manque">Contact manquant</span>
              {c.idAdherent && (
                <button class="secondaire" onClick={() => ouvrir(c.idAdherent)}>
                  Ajouter un contact
                </button>
              )}
            </>
          )}
        </section>
      ))}
    </main>
  );
}
