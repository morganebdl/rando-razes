import { useEffect, useState } from 'preact/hooks';
import type { Contact, Rando } from '../shared/types';
import { sansMajuscules } from '../shared/noms';
import { lireTelephone } from '../shared/telephone';
import type { ErreurApi } from './api';
import type { Appel } from './Formulaire';
import { Icone } from './Icone';
import { formulaire } from './outils';

const appelDemo = (numero: string) => (e: Event) => {
  if (!import.meta.env.DEV) return;
  e.preventDefault();
  alert(`Démo : ce bouton appellerait le ${numero}.`);
};
const lien = (numero: string) => `tel:${numero.replace(/[^\d+]/g, '')}`;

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
      <div class="cote">
        <button type="button" class="secondaire" disabled={enCours} onClick={fermer}>
          Annuler
        </button>
        <button disabled={enCours}>{enCours ? 'Enregistrement…' : 'Enregistrer'}</button>
      </div>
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
      <h1>Contacts d’urgence</h1>
      <a class="bouton urgence" href="tel:112" onClick={appelDemo('112')}>
        <Icone nom="telephone" />
        Appeler les secours : 112
      </a>
      {!contacts && !erreur && <p role="status">Chargement des contacts…</p>}
      {erreur && (
        <>
          <p role="alert" class="avis">{erreur}</p>
          <button onClick={charger}>Réessayer</button>
        </>
      )}
      {contacts && (
        <ul class="groupe contacts">
          {contacts.map((c) => {
            const nom = sansMajuscules(c.nom);
            const enSaisie = ouvert !== '' && ouvert === c.idAdherent;
            return (
              <li key={c.idAdherent || c.nom}>
                <div class="contact">
                  <div>
                    <strong>{nom}</strong>
                    {c.urgenceTel ? (
                      <>
                        <span>
                          {sansMajuscules(c.urgenceNom)}
                          {c.urgenceLien && ` (${sansMajuscules(c.urgenceLien).toLowerCase()})`}
                        </span>
                        <span>{lireTelephone(c.urgenceTel) ?? c.urgenceTel}</span>
                      </>
                    ) : (
                      <span>Pas de contact</span>
                    )}
                  </div>
                  {c.urgenceTel && (
                    <a class="rond appel" href={lien(c.urgenceTel)} aria-label={`Appeler le contact de ${nom}`} onClick={appelDemo(c.urgenceTel)}>
                      <Icone nom="telephone" />
                    </a>
                  )}
                  {c.idAdherent && (
                    <button
                      class="rond"
                      aria-label={`${c.urgenceTel ? 'Modifier' : 'Ajouter'} le contact de ${nom}`}
                      aria-expanded={enSaisie}
                      onClick={() => ouvrir(enSaisie ? '' : c.idAdherent)}
                    >
                      <Icone nom="crayon" />
                    </button>
                  )}
                </div>
                {enSaisie && <Saisie key={ouvert} contact={c} rando={rando} appel={appel} fini={enregistre} fermer={() => ouvrir('')} />}
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
