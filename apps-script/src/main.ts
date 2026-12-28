/** Points d'entrée Apps Script : application web et menu « Rando ». */
import { nomComplet } from '../../shared/noms';
import { traiter, type Env, type Reponse } from './api';
import { adherentsACopier, copierAdherents, ecrireRapport, ecrireReprise, ONGLET_KM, ONGLET_RAPPORT, preparerReprise } from './reprise-sheet';
import { creerOnglets, ecrireRando, journal, lireAdherents, lireParametres, lireRandos } from './sheet';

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
    adherents: () => (adherents ??= lireAdherents()),
    randos: lireRandos,
    ecrireRando,
    parametres: lireParametres,
    envoyerMail: ({ a, cc, objet, corps, nom }) =>
      MailApp.sendEmail({ to: a, ...(cc ? { cc } : {}), subject: objet, body: corps, name: nom || NOM_CLUB }),
    journal,
  };
}

const enJson = (r: Reponse) =>
  ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);

export function doPost(e: GoogleAppsScript.Events.DoPost) {
  const brut = e?.postData?.contents ?? '';
  const verrou = LockService.getScriptLock();
  if (!verrou.tryLock(20_000)) {
    return enJson({ ok: false, data: null, error: { code: 'occupe', message: 'Le site est très demandé. Réessayez dans un instant.' } });
  }
  let reponse: Reponse;
  try {
    reponse = traiter(environnement(), brut);
    SpreadsheetApp.flush();
  } finally {
    verrou.releaseLock();
  }
  return enJson(reponse);
}

export function doGet() {
  return ContentService.createTextOutput('Le service des guides fonctionne.');
}

export function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Rando')
    .addItem('Vérifier les réglages', 'menuVerifier')
    .addSeparator()
    .addItem('Installation 1 : créer les nouveaux onglets', 'menuCreerOnglets')
    .addItem('Installation 2 : copier les adhérents', 'menuCopierAdherents')
    .addItem('Installation 3 : rapport de reprise (à blanc)', 'menuRapport')
    .addItem('Installation 4 : reprendre les anciennes randos', 'menuReprise')
    .addToUi();
}

function dire(titre: string, message: string): void {
  const ui = SpreadsheetApp.getUi();
  ui.alert(titre, message, ui.ButtonSet.OK);
}

function proteger(titre: string, action: () => void): void {
  const verrou = LockService.getScriptLock();
  try {
    verrou.waitLock(20_000);
    action();
  } catch (e) {
    dire(titre, e instanceof Error ? e.message : String(e));
  } finally {
    verrou.releaseLock();
  }
}

export function menuCreerOnglets() {
  proteger('Nouveaux onglets', () => {
    const crees = creerOnglets();
    dire('Nouveaux onglets', crees.length ? `Créés : ${crees.join(', ')}.` : 'Tous les onglets existent déjà. Rien n’a changé.');
  });
}

export function menuCopierAdherents() {
  const titre = 'Copier les adhérents';
  proteger(titre, () => {
    const { nouveaux, cas } = adherentsACopier();
    if (nouveaux.length === 0) return dire(titre, 'Tous les adhérents sont déjà copiés. Rien n’a changé.');
    const ui = SpreadsheetApp.getUi();
    const guides = nouveaux.filter((a) => a.estGuide);
    const doutes = cas.length ? `\n\nÀ vérifier ensuite :\n${cas.map((c) => `- ${c.type} : ${c.ecrit}`).join('\n')}` : '';
    const reponse = ui.alert(
      titre,
      `${nouveaux.length} adhérents seront ajoutés à l’onglet « Adhérents », dont ${guides.length} guides : ${guides.map(nomComplet).join(', ')}.` +
        `${doutes}\n\nContinuer ?`,
      ui.ButtonSet.YES_NO,
    );
    if (reponse !== ui.Button.YES) return;
    copierAdherents(nouveaux);
    dire(titre, 'C’est fait. Relisez l’onglet « Adhérents », surtout les colonnes « Est guide » et « Mail ».');
  });
}

export function menuRapport() {
  proteger('Rapport de reprise', () => {
    const r = ecrireRapport();
    dire(
      'Rapport de reprise (à blanc)',
      `${r.randos} randos et ${r.presences} présences seraient reprises. Rien n’a été écrit dans « Randos » ni « Présences ».\n\n` +
        `${r.aVerifier} cas attendent votre décision dans « ${ONGLET_RAPPORT} » (${r.decides} déjà décidés).\n` +
        `${r.ecarts} adhérents ont un écart de km, expliqué dans « ${ONGLET_KM} ».\n\n` +
        'Dans la colonne « Votre décision », écrivez « ok » pour accepter la proposition, ou la bonne valeur. Puis relancez ce rapport.',
    );
  });
}

export function menuReprise() {
  const titre = 'Reprendre les anciennes randos';
  proteger(titre, () => {
    const { randos, invites } = preparerReprise();
    const ui = SpreadsheetApp.getUi();
    const reponse = ui.alert(
      titre,
      `${randos.length} randos vont être copiées dans « Randos » et « Présences ». Les anciens onglets ne changent pas.\n\n` +
        `Les noms mal écrits sont rattachés à l’adhérent le plus proche. Ceux qui restent incertains sont notés comme invités ` +
        `(${invites} invités en tout, sans km) : vous pourrez les corriger rando par rando.\n\nContinuer ?`,
      ui.ButtonSet.YES_NO,
    );
    if (reponse !== ui.Button.YES) return;
    const { ecrites, gardees } = ecrireReprise(randos);
    dire(
      titre,
      `C’est fait : ${ecrites.length} randos et ${ecrites.reduce((n, r) => n + r.presences.length, 0)} présences copiées.` +
        (gardees ? `\n${gardees} randos déjà modifiées sur le site n’ont pas été touchées.` : ''),
    );
  });
}

export function menuVerifier() {
  proteger('Vérifier les réglages', () => {
    const problemes: string[] = [];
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
