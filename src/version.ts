const fichier = (html: string) => html.match(/assets\/[\w.-]+\.js/)?.[0];

/** Vrai si une version plus récente du site est en ligne. Sans réseau, on garde celle qui est ouverte. */
export async function nouvelleVersion(): Promise<boolean> {
  try {
    // « reload » remplace aussi la page gardée par le téléphone : le rechargement qui suit prend la nouvelle.
    const r = await fetch('./', { cache: 'reload' });
    const enLigne = r.ok ? fichier(await r.text()) : undefined;
    const ouvert = fichier(document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src ?? '');
    return Boolean(enLigne && ouvert && enLigne !== ouvert);
  } catch {
    return false;
  }
}
