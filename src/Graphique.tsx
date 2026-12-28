import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { bilanAnnee, graduations } from '../shared/calendrier';
import { arrondi } from '../shared/km';
import { pluriel } from './outils';

const nomMois = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
const km = (n: number) => `${n.toLocaleString('fr-FR')} km`;

export function Graphique({ randos }: { randos: { date: string; distance: number | null }[] }) {
  const annees = randos.filter((r) => r.date).map((r) => Number(r.date.slice(0, 4)));
  const premiere = Math.min(...annees);
  const derniere = Math.max(...annees);
  const [annee, setAnnee] = useState(derniere);
  const [choisi, setChoisi] = useState('');
  const [place, setPlace] = useState({ gauche: 0, haut: 0 });
  const cadre = useRef<HTMLDivElement>(null);
  const bulle = useRef<HTMLDivElement>(null);
  const bilans = bilanAnnee(randos, annee);
  // Même échelle pour toutes les années, pour pouvoir les comparer d'un coup d'œil.
  const toutes = [...new Set(annees)].flatMap((a) => bilanAnnee(randos, a).map((b) => b.km));
  const haut = Math.max(1, ...toutes);
  const reperes = graduations(haut);
  const bilan = bilans.find((b) => b.mois === choisi);

  // La bulle se pose au-dessus de la barre, sans sortir de l'écran.
  useLayoutEffect(() => {
    const barre = cadre.current?.querySelector('[aria-pressed="true"] i')?.getBoundingClientRect();
    if (!barre || !cadre.current || !bulle.current) return;
    const c = cadre.current.getBoundingClientRect();
    const large = bulle.current.offsetWidth;
    const ideal = barre.left + barre.width / 2 - c.left - large / 2;
    setPlace({
      gauche: Math.max(0, Math.min(ideal, c.width - large)),
      haut: Math.max(0, barre.top - c.top - bulle.current.offsetHeight - 8),
    });
  }, [choisi]);

  useEffect(() => {
    const fermer = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest?.('.barres button')) setChoisi('');
    };
    document.addEventListener('click', fermer);
    document.addEventListener('keydown', fermer);
    return () => {
      document.removeEventListener('click', fermer);
      document.removeEventListener('keydown', fermer);
    };
  }, []);

  if (annees.length === 0) return null;
  const aller = (a: number) => {
    setChoisi('');
    setAnnee(a);
  };
  const total = arrondi(bilans.reduce((s, b) => s + b.km, 0));
  return (
    <section class="graphique">
      <h2 aria-live="polite">Km par mois en {annee}</h2>
      <p>
        {pluriel(bilans.reduce((s, b) => s + b.randos, 0), 'rando')}, {km(total)}. Touchez un mois pour voir le détail.
      </p>
      <div class="cadre" ref={cadre}>
        <div class="axe" aria-hidden="true">
          {reperes.map((v) => (
            <span key={v} style={{ bottom: `${(v / haut) * 100}%` }}>
              {v.toLocaleString('fr-FR')}
            </span>
          ))}
        </div>
        <div class={`barres ${choisi ? 'choix' : ''}`}>
          <div class="reperes" aria-hidden="true">
            {reperes.slice(1).map((v) => (
              <span key={v} style={{ bottom: `${(v / haut) * 100}%` }} />
            ))}
          </div>
          {bilans.map((b) => (
            <button
              key={b.mois}
              aria-pressed={choisi === b.mois}
              aria-label={`${nomMois(b.mois)} : ${km(b.km)}, ${pluriel(b.randos, 'rando')}`}
              onClick={() => setChoisi(choisi === b.mois ? '' : b.mois)}
            >
              <span class="colonne">
                <i style={{ height: `${(b.km / haut) * 100}%` }} />
              </span>
              <span>{nomMois(b.mois).charAt(0).toUpperCase()}</span>
            </button>
          ))}
        </div>
        {bilan && (
          <div class="bulle" role="status" ref={bulle} style={{ left: `${place.gauche}px`, top: `${place.haut}px` }}>
            <span>{nomMois(bilan.mois)}</span>
            <strong>{km(bilan.km)}</strong>
            <span>{pluriel(bilan.randos, 'rando')}</span>
          </div>
        )}
      </div>
      {premiere < derniere && (
        <div class="mois">
          <button class="secondaire" disabled={annee <= premiere} onClick={() => aller(annee - 1)}>
            <span aria-hidden="true">←</span> {annee - 1}
          </button>
          <button class="secondaire" disabled={annee >= derniere} onClick={() => aller(annee + 1)}>
            {annee + 1} <span aria-hidden="true">→</span>
          </button>
        </div>
      )}
      <details>
        <summary>Voir tous les chiffres</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Mois</th>
              <th scope="col">Km</th>
              <th scope="col">Randos</th>
            </tr>
          </thead>
          <tbody>
            {bilans.map((b) => (
              <tr key={b.mois}>
                <th scope="row">{nomMois(b.mois)}</th>
                <td>{b.km.toLocaleString('fr-FR')}</td>
                <td>{b.randos}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
