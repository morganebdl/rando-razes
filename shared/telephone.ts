/** Numéro prêt à enregistrer (« 06 39 98 00 01 » ou « +34… »), ou null s'il semble faux. */
export function lireTelephone(saisie: string): string | null {
  const n = saisie.replace(/\(0\)/g, '').replace(/[\s.\-/()]/g, '').replace(/^00/, '+');
  if (/^0[1-9]\d{8}$/.test(n)) return n.replace(/(\d\d)(?=\d)/g, '$1 ');
  return /^\+[1-9]\d{7,14}$/.test(n) ? n : null;
}
