/** Points d'entrée Apps Script : application web et menu « Rando ». */
import { nomComplet } from '../../shared/noms';
import { traiter, type Env, type Reponse } from './api';
import { ecrireContact, ecrireRando, feuille, journal, lireAdherents, lireParametres, lireRandos } from './sheet';
import { sousVerrou } from './verrou';

const NOM_CLUB = 'Les Randonneurs du Razès et du Limouxin';

function environnement(): Env {
  const p = PropertiesService.getScriptProperties();
  let adherents: ReturnType<typeof lireAdherents> | undefined;
  return {
    maintenant: () => Date.now(),
    aleatoire: () => Utilities.getUuid().replace(/-/g, ''),
    sha256: (t) =>
      Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, t, Utilities.Charset.UTF_8)
        .map((o) => (o & 255).toString(16).padStart(2, '0'))
        .join(''),
    magasin: {
      lire: (c) => p.getProperty(c),
      ecrire: (c, v) => void p.setProperty(c, v),
      supprimer: (c) => void p.deleteProperty(c),
      cles: () => p.getKeys(),
    },
    exclusif: sousVerrou,
    adherents: () => (adherents ??= lireAdherents()),
    randos: lireRandos,
    ecrireRando,
    ecrireContact,
    parametres: lireParametres,
    envoyerMail: ({ a, cc, objet, corps, nom }) =>
      MailApp.sendEmail({ to: a, ...(cc ? { cc } : {}), subject: objet, body: corps, name: nom || NOM_CLUB }),
    journal,
  };
}

const enJson = (r: Reponse) =>
  ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);

export function doPost(e: GoogleAppsScript.Events.DoPost) {
  return enJson(traiter(environnement(), e?.postData?.contents ?? ''));
}

export function doGet() {
  return ContentService.createTextOutput('Le service des guides fonctionne.');
}

export function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Rando')
    .addItem('Vérifier les réglages', 'menuVerifier')
    .addToUi();
}

function dire(titre: string, message: string): void {
  const ui = SpreadsheetApp.getUi();
  ui.alert(titre, message, ui.ButtonSet.OK);
}

/** Montre les erreurs en français. Ne prend pas de verrou : une fenêtre peut rester ouverte longtemps. */
function proteger(titre: string, action: () => void): void {
  try {
    action();
  } catch (e) {
    dire(titre, e instanceof Error ? e.message : String(e));
  }
}

export function menuVerifier() {
  proteger('Vérifier les réglages', () => {
    const problemes: string[] = [];
    // Un onglet ou une colonne manquante arrête ici, avec un message qui dit lequel.
    lireRandos();
    feuille('Journal');
    const adherents = lireAdherents();
    const guides = adherents.filter((a) => a.estGuide && a.actif);
    if (guides.length === 0) problemes.push('Aucun guide actif : cochez « Est guide » et « Actif » dans « Adhérents ».');
    for (const g of guides) {
      if (!g.mail) problemes.push(`${nomComplet(g)} est guide mais n’a pas de mail.`);
      else if (!adresseValide(g.mail)) problemes.push(`Le mail de ${nomComplet(g)} semble faux : ${g.mail}`);
    }
    const ids = adherents.map((a) => a.id);
    for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) problemes.push(`L’ID ${id} est utilisé deux fois.`);
    const p = lireParametres();
    for (const reglage of ['destinataires', 'copies']) {
      for (const a of (p.get(reglage) ?? '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean)) {
        if (!adresseValide(a)) problemes.push(`Dans « Paramètres », l’adresse « ${a} » semble fausse.`);
      }
    }
    if (!p.get('destinataires')) problemes.push('Dans « Paramètres », aucun destinataire n’est indiqué.');
    dire('Vérifier les réglages', problemes.length ? problemes.map((x) => `- ${x}`).join('\n') : 'Tout est en ordre.');
  });
}

const adresseValide = (a: string) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(a);
