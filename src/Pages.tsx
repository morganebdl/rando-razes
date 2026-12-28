import { useState } from 'preact/hooks';
import { bilanParMois, casesDuMois, decalerMois } from '../shared/calendrier';
import { peutModifier } from '../shared/droits';
import { arrondi, kmParAdherent } from '../shared/km';
import { listerPresents } from '../shared/mail';
import { nomComplet } from '../shared/noms';
import { ecrireNombre } from '../shared/nombres';
import { saisonDe } from '../shared/saison';
import type { Accueil as Donnees, Rando } from '../shared/types';
import type { ErreurApi } from './api';
import type { Appel, Fini } from './Formulaire';
import { Graphique } from './Graphique';
import { aujourdhui, dateLongue, nbPresents, pluriel } from './outils';

const recentes = (randos: Rando[]) =>
  randos.filter((r) => r.statut === 'terminée').sort((a, b) => b.date.localeCompare(a.date));
const nomGuide = (d: Donnees, r: Rando) => {
  const g = d.membres.find((m) => m.id === r.idGuide);
  return g ? nomComplet(g) : r.guideExterieur || 'Sans guide';
};

function Carte({ donnees, r }: { donnees: Donnees; r: Rando }) {
  const jour = r.date ? new Date(`${r.date}T12:00:00`) : null;
  const cejour = r.statut === 'préparée' && r.date === aujourdhui();
  return (
    <a class={`carte rando ${cejour ? 'cejour' : ''}`} href={`#/rando/${r.id}`}>
      <span class="date" aria-hidden="true">
        <b>{jour ? jour.getDate() : '?'}</b>
        {jour?.toLocaleDateString('fr-FR', { month: 'short' })}
      </span>
      <span class="infos">
        <span class="invisible">{dateLongue(r.date)}</span>
        {cejour && <span>Aujourd’hui</span>}
        <strong>{r.lieu}</strong>
        <span>
          {r.distance !== null && `${ecrireNombre(r.distance)} km · `}
          {pluriel(nbPresents(r), r.statut === 'préparée' ? 'participant' : 'présent')}
          {r.statut === 'préparée' && ' · Brouillon'}
        </span>
        <span>{nomGuide(donnees, r)}</span>
      </span>
    </a>
  );
}

export function Accueil({ donnees, avis, quitter }: { donnees: Donnees; avis: string; quitter: () => void }) {
  // Ceux que je guide, et ceux que j'ai créés pour un autre guide.
  const brouillons = donnees.randos
    .filter((r) => r.statut === 'préparée' && peutModifier(r, donnees.guide))
    .sort((a, b) => a.date.localeCompare(b.date));
  const miennes = recentes(donnees.randos).filter((r) => r.idGuide === donnees.guide.id);
  return (
    <>
      <main>
        <h1>Bonjour {donnees.guide.prenom}</h1>
        <p role="status" class={avis ? 'avis' : ''}>
          {avis}
        </p>
        <h2>Mes brouillons</h2>
        {brouillons.length === 0 && <p>Vous n’avez aucun brouillon.</p>}
        {brouillons.map((r) => (
          <Carte key={r.id} donnees={donnees} r={r} />
        ))}
        <h2>Mes dernières randos</h2>
        {miennes.length === 0 && <p>Vous n’avez pas encore guidé de rando.</p>}
        {miennes.slice(0, 3).map((r) => (
          <Carte key={r.id} donnees={donnees} r={r} />
        ))}
        <nav class="raccourcis">
          <a href="#/randos">Toutes les randos</a>
          <a href="#/km">Kilomètres du club</a>
        </nav>
        <button class="lien" onClick={quitter}>
          Se déconnecter
        </button>
      </main>
      <footer class="actions">
        <a class="bouton" href="#/nouvelle">
          Nouvelle rando
        </a>
      </footer>
    </>
  );
}

export function Detail({ donnees, rando: r, appel, fini }: { donnees: Donnees; rando: Rando; appel: Appel; fini: Fini }) {
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState('');
  const l = listerPresents(r, (id) => {
    const m = donnees.membres.find((x) => x.id === id);
    return m ? nomComplet(m) : '';
  });
  const aVenir = r.statut === 'préparée';
  const modifiable = peutModifier(r, donnees.guide);
  const annuler = async () => {
    if (!confirm(`Annuler la rando « ${r.lieu} » ?`)) return;
    setEnCours(true);
    try {
      const x = await appel<{ rando: Rando }>('enregistrer_rando', { rando: { ...r, statut: 'annulée' } });
      fini(x.rando, 'La rando est annulée.');
    } catch (e) {
      setErreur((e as ErreurApi).message);
      setEnCours(false);
    }
  };
  return (
    <>
      <main>
        <p class="surtitre">{dateLongue(r.date)}</p>
        <h1>{r.lieu}</h1>
        <p>
          Guide : <strong>{nomGuide(donnees, r)}</strong>
        </p>
        {r.distance !== null && (
          <dl class="chiffres">
            <div>
              <dt>Distance</dt>
              <dd>{ecrireNombre(r.distance)} km</dd>
            </div>
            {r.denivele !== null && (
              <div>
                <dt>Montée</dt>
                <dd>{ecrireNombre(r.denivele)} m</dd>
              </div>
            )}
          </dl>
        )}
        {r.commentaires && <p class="texte">{r.commentaires}</p>}
        <a class="bouton urgence" href={`#/contacts/${r.id}`}>
          Contacts d’urgence
        </a>
        <h2>{pluriel(nbPresents(r), aVenir ? 'participant' : 'présent')}</h2>
        <ul class="groupe">
          {l.presents.map((n) => (
            <li key={n}>{n}</li>
          ))}
          {l.invites.map((n) => (
            <li key={`i${n}`}>{n} (invité)</li>
          ))}
        </ul>
        {erreur && <p class="avis" role="alert">{erreur}</p>}
        {!modifiable && <p>Seul le guide de cette rando peut la modifier.</p>}
        {aVenir && modifiable && (
          <button class="lien" onClick={annuler} disabled={enCours}>
            Annuler cette rando
          </button>
        )}
      </main>
      {modifiable && (
        <footer class="actions">
          <a class={`bouton ${aVenir ? '' : 'secondaire'}`} href={`#/modifier/${r.id}`}>
            {aVenir ? 'Compléter ou valider' : 'Modifier'}
          </a>
        </footer>
      )}
    </>
  );
}

function ChoixSaison({ donnees, valeur, changer }: { donnees: Donnees; valeur: string; changer: (s: string) => void }) {
  const saisons = [...new Set(recentes(donnees.randos).filter((r) => r.date).map((r) => saisonDe(r.date, donnees.debutSaison)))];
  return (
    <>
      <label for="saison">Période</label>
      <select id="saison" value={valeur} onChange={(e) => changer(e.currentTarget.value)}>
        <option value="">Depuis le début</option>
        {saisons.map((s) => (
          <option key={s} value={s}>
            Saison {s}
          </option>
        ))}
      </select>
    </>
  );
}
const filtrer = (d: Donnees, saison: string) =>
  recentes(d.randos).filter((r) => !saison || (r.date && saisonDe(r.date, d.debutSaison) === saison));

const JOURS = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];

export function Calendrier({ donnees, mois: demande }: { donnees: Donnees; mois: string }) {
  const [jour, setJour] = useState('');
  const visibles = donnees.randos.filter((r) => r.statut !== 'annulée');
  const datees = visibles.filter((r) => r.date).sort((a, b) => a.date.localeCompare(b.date));
  const sansDate = visibles.filter((r) => !r.date);
  const cejour = aujourdhui();
  const actuel = cejour.slice(0, 7);
  const bornes = [actuel, ...datees.map((r) => r.date.slice(0, 7))].sort();
  const mois = /^\d{4}-(0[1-9]|1[0-2])$/.test(demande) ? demande : actuel;
  // Le mois est dans l'adresse : on le retrouve en revenant d'une rando.
  const changer = (n: number) => {
    setJour('');
    location.replace(`#/randos/${decalerMois(mois, n)}`);
  };
  const duMois = datees.filter((r) => r.date.startsWith(mois));
  const affichees = jour ? duMois.filter((r) => r.date === jour) : duMois;
  const nomMois = new Date(`${mois}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  return (
    <main>
      <h1>Toutes les randos</h1>
      <section class="calendrier">
        <h2 class="surtitre" aria-live="polite">
          {nomMois}
        </h2>
        <div class="semaine" aria-hidden="true">
          {JOURS.map((j) => (
            <span key={j}>{j}</span>
          ))}
        </div>
        <div class="semaine">
          {casesDuMois(mois).map((d, i) => {
            if (!d) return <span key={`v${i}`} />;
            const randos = duMois.filter((r) => r.date === d);
            const numero = Number(d.slice(8));
            const classe = d === cejour ? 'maintenant' : '';
            if (randos.length === 0) {
              return (
                <span key={d} class={classe}>
                  {numero}
                </span>
              );
            }
            return (
              <button
                key={d}
                class={`${classe} ${randos.every((r) => r.statut === 'préparée') ? 'brouillon' : ''}`}
                aria-pressed={jour === d}
                aria-label={`${dateLongue(d)}, ${pluriel(randos.length, 'rando')}`}
                onClick={() => setJour(jour === d ? '' : d)}
              >
                {numero}
                {randos.length > 1 && (
                  <span class="points" aria-hidden="true">
                    {randos.map((r) => (
                      <i key={r.id} />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div class="mois">
          <button class="secondaire" disabled={mois <= bornes[0]!} onClick={() => changer(-1)}>
            <span aria-hidden="true">←</span> {nomCourt(decalerMois(mois, -1))}
          </button>
          <button class="secondaire" disabled={mois >= bornes.at(-1)!} onClick={() => changer(1)}>
            {nomCourt(decalerMois(mois, 1))} <span aria-hidden="true">→</span>
          </button>
        </div>
      </section>
      <p>
        {duMois.length === 0
          ? `Aucune rando en ${nomMois}.`
          : jour
            ? dateLongue(jour)
            : `${pluriel(duMois.length, 'rando')} en ${nomMois}`}
      </p>
      {affichees.map((r) => (
        <Carte key={r.id} donnees={donnees} r={r} />
      ))}
      {jour && (
        <button class="lien" onClick={() => setJour('')}>
          Voir tout le mois
        </button>
      )}
      {sansDate.length > 0 && <h2>Sans date</h2>}
      {sansDate.map((r) => (
        <Carte key={r.id} donnees={donnees} r={r} />
      ))}
    </main>
  );
}
const nomCourt = (mois: string) => new Date(`${mois}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long' });

export function Kilometres({ donnees }: { donnees: Donnees }) {
  const [saison, setSaison] = useState('');
  const randos = filtrer(donnees, saison);
  const presences = randos.flatMap((r) => r.presences.map((p) => ({ ...p, idRando: r.id })));
  const km = kmParAdherent(randos, presences);
  const lignes = donnees.membres
    .map((m) => ({ m, km: km.get(m.id) ?? 0 }))
    .filter((x) => x.km > 0)
    .sort((a, b) => b.km - a.km || nomComplet(a.m).localeCompare(nomComplet(b.m), 'fr'));
  const total = arrondi(randos.reduce((s, r) => s + (r.distance ?? 0), 0));
  const montee = randos.reduce((s, r) => s + (r.denivele ?? 0), 0);
  const lieux = new Map<string, number>();
  for (const r of randos) lieux.set(r.lieu, (lieux.get(r.lieu) ?? 0) + 1);
  const favori = [...lieux].sort((a, b) => b[1] - a[1])[0];
  const moyenne = randos.length ? Math.round(randos.reduce((s, r) => s + nbPresents(r), 0) / randos.length) : 0;
  return (
    <main>
      <h1>Kilomètres du club</h1>
      <ChoixSaison donnees={donnees} valeur={saison} changer={setSaison} />
      <dl class="chiffres">
        <div>
          <dt>Randos</dt>
          <dd>{randos.length}</dd>
        </div>
        <div>
          <dt>Km parcourus</dt>
          <dd>{total.toLocaleString('fr-FR')}</dd>
        </div>
        <div>
          <dt>Mètres de montée</dt>
          <dd>{montee.toLocaleString('fr-FR')}</dd>
        </div>
        <div>
          <dt>Présents en moyenne</dt>
          <dd>{moyenne}</dd>
        </div>
      </dl>
      {favori && favori[1] > 1 && (
        <p>
          Lieu le plus visité : <strong>{favori[0]}</strong> ({favori[1]} fois)
        </p>
      )}
      <Graphique bilans={bilanParMois(randos)} />
      <h2>Par adhérent</h2>
      <ol class="groupe classement">
        {lignes.map((x) => (
          <li key={x.m.id}>
            <span>{nomComplet(x.m)}</span>
            <strong>{x.km.toLocaleString('fr-FR')} km</strong>
          </li>
        ))}
      </ol>
    </main>
  );
}
