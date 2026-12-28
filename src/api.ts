export class ErreurApi extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

const URL_API: string = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? '/api' : '');

export async function appeler<T>(action: string, corps: Record<string, unknown> = {}): Promise<T> {
  if (!URL_API) throw new ErreurApi('reglage', 'Le site n’est pas encore relié au fichier du club.');
  let lu: { ok: boolean; data: T; error: { code: string; message: string } | null };
  try {
    // text/plain : évite une vérification préalable du navigateur qu'Apps Script ne sait pas traiter.
    const r = await fetch(URL_API, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...corps, action }),
      signal: AbortSignal.timeout(45_000),
    });
    lu = await r.json();
  } catch {
    throw navigator.onLine
      ? new ErreurApi('reseau', 'Le site ne répond pas. Réessayez dans un instant.')
      : new ErreurApi('reseau', 'Pas de réseau. Réessayez quand vous en aurez.');
  }
  if (!lu.ok) throw new ErreurApi(lu.error?.code ?? 'interne', lu.error?.message ?? 'Le site a rencontré un problème.');
  return lu.data;
}
