import { useEffect, useRef, useState } from 'preact/hooks';
import { casesDuMois, decalerMois } from '../shared/calendrier';
import { estMienne, peutModifier } from '../shared/droits';
import { EXTERIEUR, filtrerRandos, SANS_FILTRE, type Filtre } from '../shared/filtre';
import { arrondi, kmParAdherent } from '../shared/km';
import { listerPresents } from '../shared/mail';
import { sansMajuscules } from '../shared/noms';
import { ecrireNombre } from '../shared/nombres';
import { saisonDe } from '../shared/saison';
import { parCommune, randosDe } from '../shared/stats';
import { DIFFICULTES, TYPES, type Accueil as Donnees, type Rando } from '../shared/types';
import type { ErreurApi } from './api';
import type { Appel, Fini } from './Formulaire';
import { Graphique } from './Graphique';
import { Icone } from './Icone';
import { Repli } from './Repli';
import { Segments } from './Segments';
import { aujourdhui, dateLongue, nbPresents, nomAffiche, pluriel } from './outils';

const recentes = (randos: Rando[]) =>
  randos.filter((r) => r.statut === 'terminée').sort((a, b) => b.date.localeCompare(a.date));
const nomGuide = (d: Donnees, r: Rando) => {
  const g = d.membres.find((m) => m.id === r.idGuide);
  return g ? nomAffiche(g) : r.guideExterieur || 'Sans guide';
};

function Carte({ donnees, r }: { donnees: Donnees; r: Rando }) {
  const jour = r.date ? new Date(`${r.date}T12:00:00`) : null;
  const brouillon = r.statut === 'préparée';
  const cejour = brouillon && r.date === aujourdhui();
  const chiffres = [
    r.distance !== null && `${ecrireNombre(r.distance)} km`,
    r.difficulte,
    pluriel(nbPresents(r), brouillon ? 'participant' : 'présent'),
  ];
  return (
    <a class={`carte rando ${cejour ? 'cejour' : ''}`} href={`#/rando/${r.id}`}>
      <span class="date" aria-hidden="true">
        <b>{jour ? jour.getDate() : '?'}</b>
        {jour?.toLocaleDateString('fr-FR', { month: 'short' })}
      </span>
      <span class="infos">
        <span class="invisible">{dateLongue(r.date)}</span>
        <span class="haut">
          <strong>{r.lieu}</strong>
          {r.type !== 'Rando' && <em>{r.type}</em>}
          {brouillon && <em>{cejour ? 'Aujourd’hui' : 'Brouillon'}</em>}
        </span>
        <span>{[r.circuit, nomGuide(donnees, r)].filter(Boolean).join(' · ')}</span>
        <span>{chiffres.filter(Boolean).join(' · ')}</span>
      </span>
    </a>
  );
}

export function Accueil({ donnees, avis }: { donnees: Donnees; avis: string }) {
  const brouillons = donnees.randos
    .filter((r) => r.statut === 'préparée' && estMienne(r, donnees.guide))
    .sort((a, b) => a.date.localeCompare(b.date));
  const miennes = recentes(donnees.randos).filter((r) => estMienne(r, donnees.guide));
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
          <a href="#/randos">Liste des randos</a>
          <a href="#/km" onClick={() => (dernieresStats = STATS_FERMEES)}>
            Statistiques
          </a>
        </nav>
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
    return m ? nomAffiche(m) : '';
  });
  const aVenir = r.statut === 'préparée';
  const modifiable = peutModifier(r, donnees.guide);
  const annuler = async () => {
    if (!confirm(`Supprimer le brouillon « ${r.lieu} » ?`)) return;
    setEnCours(true);
    try {
      const x = await appel<{ rando: Rando }>('enregistrer_rando', { rando: { ...r, statut: 'annulée' } });
      fini(x.rando, 'Le brouillon est supprimé.');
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
          {r.type !== 'Rando' && (
            <>
              Type : <strong>{r.type}</strong>
              <br />
            </>
          )}
          {r.circuit && (
            <>
              Circuit : <strong>{r.circuit}</strong>
              <br />
            </>
          )}
          Guide : <strong>{nomGuide(donnees, r)}</strong>
        </p>
        {(r.distance !== null || r.denivele !== null || r.difficulte) && (
          <dl class="chiffres">
            {r.distance !== null && (
              <div>
                <dt>Distance</dt>
                <dd>{ecrireNombre(r.distance)} km</dd>
              </div>
            )}
            {r.denivele !== null && (
              <div>
                <dt>Montée</dt>
                <dd>{ecrireNombre(r.denivele)} m</dd>
              </div>
            )}
            {r.difficulte && (
              <div>
                <dt>Difficulté</dt>
                <dd>{r.difficulte}</dd>
              </div>
            )}
          </dl>
        )}
        {r.commentaires && <p class="texte">{r.commentaires}</p>}
        <a class="bouton urgence doux" href={`#/contacts/${r.id}`}>
          <Icone nom="telephone" />
          Contacts d’urgence
        </a>
        <h2>{pluriel(nbPresents(r), aVenir ? 'participant' : 'présent')}</h2>
        <ul class="noms">
          {l.presents.map((n) => (
            <li key={n}>{sansMajuscules(n)}</li>
          ))}
          {l.invites.map((n) => (
            <li key={`i${n}`}>{sansMajuscules(n)} (invité)</li>
          ))}
        </ul>
        {!modifiable && <p>Seul le guide de cette rando peut la modifier.</p>}
      </main>
      {modifiable && (
        <footer class="actions">
          {erreur && <p class="avis" role="alert">{erreur}</p>}
          <a class={`bouton ${aVenir ? '' : 'secondaire'}`} href={`#/modifier/${r.id}`}>
            {aVenir ? 'Modifier ou valider' : 'Modifier'}
          </a>
          {aVenir && (
            <button class="danger" onClick={annuler} disabled={enCours}>
              {enCours ? 'Annulation…' : 'Supprimer le brouillon'}
            </button>
          )}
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

/** Gardé en mémoire : on retrouve sa recherche en revenant d'une rando. */
let dernierFiltre = SANS_FILTRE;

function Vues({ vue }: { vue: 'randos' | 'calendrier' }) {
  return (
    <>
      <h1>Liste des randos</h1>
      <Segments
        titre="Affichage"
        options={[
          { valeur: 'randos', texte: 'Liste' },
          { valeur: 'calendrier', texte: 'Calendrier' },
        ]}
        valeur={vue}
        changer={(v) => location.replace(`#/${v}`)}
      />
    </>
  );
}

export function Liste({ donnees }: { donnees: Donnees }) {
  const [filtre, setFiltre] = useState(dernierFiltre);
  const [ouvert, setOuvert] = useState(false);
  const changer = (f: Partial<Filtre>) => {
    dernierFiltre = { ...filtre, ...f };
    setFiltre(dernierFiltre);
  };
  const randos = filtrerRandos(donnees.randos, filtre, donnees.debutSaison, (r) => nomGuide(donnees, r));
  const toutes = donnees.randos.filter((r) => r.statut !== 'annulée');
  const guides = donnees.membres
    .filter((m) => m.id !== donnees.guide.id && toutes.some((r) => r.idGuide === m.id))
    .sort((a, b) => nomAffiche(a).localeCompare(nomAffiche(b), 'fr'));
  // Un brouillon n'a pas encore eu lieu : ses km ne comptent pas.
  const km = arrondi(recentes(randos).reduce((s, r) => s + (r.distance ?? 0), 0));
  const nbFiltres = [filtre.guide, filtre.difficulte, filtre.saison].filter(Boolean).length;
  return (
    <main>
      <Vues vue="randos" />
      <div class="recherche">
      <input
        aria-label="Chercher"
        type="search"
        autocomplete="off"
        placeholder="Commune, circuit ou personne"
        value={filtre.texte}
        onInput={(e) => changer({ texte: e.currentTarget.value })}
      />
        <button class="secondaire" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
          {nbFiltres ? `Filtrer (${nbFiltres})` : 'Filtrer'}
        </button>
      </div>
      {ouvert && (
        <div class="panneau">
          <div class="filtres">
            <div>
              <label for="f-guide">Guide</label>
              <select id="f-guide" value={filtre.guide} onChange={(e) => changer({ guide: e.currentTarget.value })}>
                <option value="">Tous</option>
                <option value={donnees.guide.id}>Moi</option>
                {guides.map((g) => (
                  <option key={g.id} value={g.id}>
                    {nomAffiche(g)}
                  </option>
                ))}
                {toutes.some((r) => !r.idGuide) && <option value={EXTERIEUR}>Extérieur au club</option>}
              </select>
            </div>
            <div>
              <label for="f-difficulte">Difficulté</label>
              <select id="f-difficulte" value={filtre.difficulte} onChange={(e) => changer({ difficulte: e.currentTarget.value })}>
                <option value="">Toutes</option>
                {DIFFICULTES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <ChoixSaison donnees={donnees} valeur={filtre.saison} changer={(saison) => changer({ saison })} />
        </div>
      )}
      <div class="bilan">
        <p role="status">
          {randos.length === 0
            ? 'Aucune rando ne correspond.'
            : `${pluriel(randos.length, 'rando')}, ${km.toLocaleString('fr-FR')} km`}
        </p>
        {nbFiltres > 0 && (
          <button class="lien" onClick={() => changer({ ...SANS_FILTRE, texte: filtre.texte })}>
            Effacer les filtres
          </button>
        )}
      </div>
      {randos.map((r) => (
        <Carte key={r.id} donnees={donnees} r={r} />
      ))}
    </main>
  );
}

let dernierChoix: 'toutes' | 'miennes' = 'toutes';
const JOURS = ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.'];

export function Calendrier({ donnees, mois: demande }: { donnees: Donnees; mois: string }) {
  const [jour, setJour] = useState('');
  const [quelles, setQuelles] = useState(dernierChoix);
  const visibles = donnees.randos.filter(
    (r) => r.statut !== 'annulée' && (quelles === 'toutes' || estMienne(r, donnees.guide)),
  );
  const datees = visibles.filter((r) => r.date).sort((a, b) => a.date.localeCompare(b.date));
  const sansDate = visibles.filter((r) => !r.date);
  const cejour = aujourdhui();
  const actuel = cejour.slice(0, 7);
  const bornes = [actuel, ...donnees.randos.filter((r) => r.date).map((r) => r.date.slice(0, 7))].sort();
  const mois = /^\d{4}-(0[1-9]|1[0-2])$/.test(demande) ? demande : actuel;
  // Le mois est dans l'adresse : on le retrouve en revenant d'une rando.
  const changer = (n: number) => {
    setJour('');
    location.replace(`#/calendrier/${decalerMois(mois, n)}`);
  };
  const duMois = datees.filter((r) => r.date.startsWith(mois));
  const affichees = jour ? duMois.filter((r) => r.date === jour) : duMois;
  const nomMois = new Date(`${mois}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  return (
    <main>
      <Vues vue="calendrier" />
      <Segments
        titre="Randos affichées"
        discret
        options={[
          { valeur: 'toutes', texte: 'Toutes' },
          { valeur: 'miennes', texte: 'Les miennes' },
        ]}
        valeur={quelles}
        changer={(v) => {
          dernierChoix = v;
          setJour('');
          setQuelles(v);
        }}
      />
      <section class="calendrier">
        <div class="defile">
          <button aria-label={nomCourt(decalerMois(mois, -1))} disabled={mois <= bornes[0]!} onClick={() => changer(-1)}>
            <Icone nom="gauche" />
          </button>
          <h2 class="surtitre" aria-live="polite">
            {nomMois}
          </h2>
          <button aria-label={nomCourt(decalerMois(mois, 1))} disabled={mois >= bornes.at(-1)!} onClick={() => changer(1)}>
            <Icone nom="droite" />
          </button>
        </div>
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

const STATS_FERMEES = { type: '', saison: '', adherents: false, communes: false, ligne: '' };
/** Gardé en mémoire : on retrouve ce qu'on avait ouvert en revenant d'une rando. */
let dernieresStats = STATS_FERMEES;

function LignesRandos({ randos, titre }: { randos: Rando[]; titre: (r: Rando) => string }) {
  return (
    <ul class="lignes-randos">
      {randos.map((r) => (
        <li key={r.id}>
          <a href={`#/rando/${r.id}`}>
            <span>
              {r.date ? new Date(`${r.date}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Sans date'}
              <b>{titre(r)}</b>
            </span>
            <span>{ecrireNombre(r.distance ?? 0)} km</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Kilometres({ donnees }: { donnees: Donnees }) {
  const [vue, setVue] = useState(dernieresStats);
  const changer = (v: Partial<typeof STATS_FERMEES>) => {
    dernieresStats = { ...vue, ...v };
    setVue(dernieresStats);
  };
  const ouverte = useRef<HTMLLIElement>(null);
  useEffect(() => ouverte.current?.scrollIntoView(), []);
  const ligne = (cle: string) => ({
    ouvert: vue.ligne === cle,
    basculer: () => changer({ ligne: vue.ligne === cle ? '' : cle }),
    classe: 'ligne',
  });

  const duType = { ...donnees, randos: donnees.randos.filter((r) => !vue.type || r.type === vue.type) };
  const randos = filtrer(duType, vue.saison);
  const presences = randos.flatMap((r) => r.presences.map((p) => ({ ...p, idRando: r.id })));
  const km = kmParAdherent(randos, presences);
  const adherents = donnees.membres
    .map((m) => ({ m, km: km.get(m.id) ?? 0 }))
    .filter((x) => x.km > 0)
    .sort((a, b) => b.km - a.km || nomAffiche(a.m).localeCompare(nomAffiche(b.m), 'fr'));
  const communes = parCommune(randos);
  const total = arrondi(randos.reduce((s, r) => s + (r.distance ?? 0), 0));
  const montee = randos.reduce((s, r) => s + (r.denivele ?? 0), 0);
  const moyenne = randos.length ? Math.round(randos.reduce((s, r) => s + nbPresents(r), 0) / randos.length) : 0;
  return (
    <main>
      <h1>Statistiques</h1>
      <div class="reglage">
      <label for="type-stats">Type</label>
      <select id="type-stats" value={vue.type} onChange={(e) => changer({ type: e.currentTarget.value })}>
        <option value="">Tous les types</option>
        {TYPES.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
      </div>
      <Graphique key={vue.type} randos={recentes(duType.randos)} />
      <div class="reglage">
        <ChoixSaison donnees={donnees} valeur={vue.saison} changer={(saison) => changer({ saison })} />
      </div>
      <dl class="chiffres deux">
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
      <section class="groupe repli">
        <Repli
          classe="tete"
          titre="Par adhérent"
          valeur={String(adherents.length)}
          ouvert={vue.adherents}
          basculer={() => changer({ adherents: !vue.adherents })}
        >
          <ol class="classement">
            {adherents.map(({ m, km }) => {
              const siennes = randosDe(randos, m.id);
              const guidees = siennes.filter((r) => r.idGuide === m.id).length;
              const l = ligne(`a ${m.id}`);
              return (
                <li key={m.id} ref={l.ouvert ? ouverte : undefined}>
                  <Repli {...l} titre={nomAffiche(m)} valeur={`${km.toLocaleString('fr-FR')} km`}>
                    <p>
                      {pluriel(siennes.length, 'rando')}
                      {guidees > 0 && `, dont ${guidees} comme guide`}
                    </p>
                    <LignesRandos randos={siennes} titre={(r) => r.lieu} />
                  </Repli>
                </li>
              );
            })}
          </ol>
        </Repli>
      </section>
      <section class="groupe repli">
        <Repli
          classe="tete"
          titre="Par commune"
          valeur={String(communes.length)}
          ouvert={vue.communes}
          basculer={() => changer({ communes: !vue.communes })}
        >
          <ol class="classement">
            {communes.map((c) => {
              const l = ligne(`c ${c.cle}`);
              return (
                <li key={c.cle} ref={l.ouvert ? ouverte : undefined}>
                  <Repli {...l} titre={c.nom} valeur={pluriel(c.randos.length, 'rando')}>
                    <p>{arrondi(c.randos.reduce((s, r) => s + (r.distance ?? 0), 0)).toLocaleString('fr-FR')} km en tout</p>
                    <LignesRandos randos={c.randos} titre={(r) => r.circuit || nomGuide(donnees, r)} />
                  </Repli>
                </li>
              );
            })}
          </ol>
        </Repli>
      </section>
    </main>
  );
}
