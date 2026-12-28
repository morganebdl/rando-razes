import { ErreurClaire } from '../../shared/tableau';

let tenu = false;

/**
 * Une seule écriture à la fois. À garder court : ne jamais y ouvrir de fenêtre dans le Sheet,
 * sinon tout le monde attend qu'elle soit fermée. Les lectures n'en ont pas besoin.
 */
export function sousVerrou<T>(action: () => T): T {
  if (tenu) return action();
  const verrou = LockService.getScriptLock();
  if (!verrou.tryLock(20_000)) {
    throw new ErreurClaire('Un autre enregistrement est en cours. Réessayez dans un instant.', 'occupe');
  }
  tenu = true;
  try {
    const resultat = action();
    SpreadsheetApp.flush();
    return resultat;
  } finally {
    tenu = false;
    verrou.releaseLock();
  }
}
