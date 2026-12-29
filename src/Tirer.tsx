import { useEffect, useRef, useState } from 'preact/hooks';

const SEUIL = 56;

/** Tirer la page vers le bas, depuis le haut, la met à jour. */
export function Tirer({ actualiser }: { actualiser: () => Promise<void> }) {
  const [tire, setTire] = useState(0);
  const [message, setMessage] = useState('');
  const enCours = useRef(false);

  useEffect(() => {
    let depart: { x: number; y: number } | null = null;
    let distance = 0;
    let minuterie = 0;
    let present = true;
    const bouger = (d: number) => setTire((distance = d));
    const debut = (e: TouchEvent) => {
      const t = e.touches[0]!;
      depart = e.touches.length === 1 && window.scrollY <= 0 && !enCours.current ? { x: t.clientX, y: t.clientY } : null;
    };
    const mouvement = (e: TouchEvent) => {
      if (!depart) return;
      const y = e.touches[0]!.clientY - depart.y;
      const x = Math.abs(e.touches[0]!.clientX - depart.x);
      if (e.touches.length > 1 || window.scrollY > 0 || (distance === 0 && x > Math.abs(y))) {
        depart = null;
        return bouger(0);
      }
      bouger(Math.max(0, Math.min((y - 10) / 2, 80)));
    };
    const fin = async () => {
      const assez = depart && distance >= SEUIL;
      depart = null;
      bouger(0);
      if (!assez) return;
      enCours.current = true;
      clearTimeout(minuterie);
      setMessage('Mise à jour…');
      const resultat = await actualiser().then(
        () => 'C’est à jour.',
        (e: Error) => e.message,
      );
      enCours.current = false;
      if (!present) return;
      setMessage(resultat);
      minuterie = window.setTimeout(() => setMessage(''), 3000);
    };
    const abandon = () => {
      depart = null;
      bouger(0);
    };
    // Sans cela, le navigateur ferait en plus son propre rechargement.
    document.documentElement.style.overscrollBehaviorY = 'none';
    window.addEventListener('touchstart', debut, { passive: true });
    window.addEventListener('touchmove', mouvement, { passive: true });
    window.addEventListener('touchend', fin);
    window.addEventListener('touchcancel', abandon);
    return () => {
      present = false;
      clearTimeout(minuterie);
      document.documentElement.style.overscrollBehaviorY = '';
      window.removeEventListener('touchstart', debut);
      window.removeEventListener('touchmove', mouvement);
      window.removeEventListener('touchend', fin);
      window.removeEventListener('touchcancel', abandon);
    };
  }, [actualiser]);

  return (
    <>
      <div class="tirer" aria-hidden="true" style={{ height: `${tire}px` }}>
        {tire >= SEUIL ? 'Relâchez pour mettre à jour' : 'Tirez pour mettre à jour'}
      </div>
      <p role="status" class="tirer">{message}</p>
    </>
  );
}
