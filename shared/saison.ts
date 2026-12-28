/** Saison d'une date : « 2026/2027 » à partir du 1er septembre 2026, par exemple. */
export function saisonDe(iso: string, debut = '01/09'): string {
  const [jour = '01', mois = '09'] = /^\d{1,2}\/\d{1,2}$/.test(debut) ? debut.split('/') : [];
  const seuil = `${mois.padStart(2, '0')}-${jour.padStart(2, '0')}`;
  const an = Number(iso.slice(0, 4)) - (iso.slice(5) < seuil ? 1 : 0);
  return `${an}/${an + 1}`;
}
