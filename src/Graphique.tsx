import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { graduations, type BilanMois } from '../shared/calendrier';
import { pluriel } from './outils';

const nomMois = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
const km = (n: number) => `${n.toLocaleString('fr-FR')} km`;

export function Graphique({ bilans }: { bilans: BilanMois[] }) {
  const [choisi, setChoisi] = useState('');
  const [place, setPlace] = useState({ gauche: 0, haut: 0 });
  const cadre = useRef<HTMLDivElement>(null);
  const defilement = useRef<HTMLDivElement>(null);
  const bulle = useRef<HTMLDivElement>(null);
  const haut = Math.max(1, ...bilans.map((b) => b.km));
  const reperes = graduations(haut);
  const bilan = bilans.find((b) => b.mois === choisi);

  // Sur plusieurs années, le graphique défile : on ouvre sur les mois récents.
  useLayoutEffect(() => {
    setChoisi('');
    if (defilement.current) defilement.current.scrollLeft = defilement.current.scrollWidth;
  }, [bilans.length, bilans[0]?.mois]);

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

  if (bilans.length === 0) return null;
  return (
    <section class="graphique">
      <h2>Km par mois</h2>
      <p>Touchez un mois pour voir le détail.</p>
      <div class="cadre" ref={cadre}>
        <div class="axe" aria-hidden="true">
          {reperes.map((v) => (
            <span key={v} style={{ bottom: `${(v / haut) * 100}%` }}>
              {v.toLocaleString('fr-FR')}
            </span>
          ))}
        </div>
        <div class="defilement" ref={defilement} onScroll={() => setChoisi('')}>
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
        </div>
        {bilan && (
          <div class="bulle" role="status" ref={bulle} style={{ left: `${place.gauche}px`, top: `${place.haut}px` }}>
            <span>{nomMois(bilan.mois)}</span>
            <strong>{km(bilan.km)}</strong>
            <span>{pluriel(bilan.randos, 'rando')}</span>
          </div>
        )}
      </div>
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
