/** Accès au Google Sheet. */
import { normaliser } from '../../shared/noms';
import { lireNombre } from '../../shared/nombres';
import { ErreurClaire, estOui, indexColonnes, neutraliser } from '../../shared/tableau';
import { listerPresents } from '../../shared/mail';
import type { Difficulte, Presence, Rando, Statut } from '../../shared/types';
import type { Adherent } from './api';
import { sousVerrou } from './verrou';
import { CASES, COLONNES, EN_TEXTE, PARAMETRES, type Onglet } from './onglets';

type Feuille = GoogleAppsScript.Spreadsheet.Sheet;
export interface Ligne {
  numero: number;
  valeurs: Record<string, unknown>;
  textes: Record<string, string>;
}

export const classeur = () => SpreadsheetApp.getActiveSpreadsheet();

export function feuille(nom: string): Feuille {
  const f = classeur().getSheetByName(nom);
  if (!f) throw new ErreurClaire(`L’onglet « ${nom} » est introuvable. A-t-il été renommé ?`, 'colonne');
  return f;
}

export function lireFeuille(f: Feuille, colonnes: readonly string[]): { index: Record<string, number>; lignes: Ligne[] } {
  const plage = f.getDataRange();
  const valeurs = plage.getValues();
  const textes = plage.getDisplayValues();
  const index = indexColonnes(valeurs[0] ?? [], [...colonnes], f.getName());
  const lignes = valeurs.slice(1).map((v, i) => ({
    numero: i + 2,
    valeurs: Object.fromEntries(colonnes.map((c) => [c, v[index[c]!]])),
    textes: Object.fromEntries(colonnes.map((c) => [c, String(textes[i + 1]![index[c]!] ?? '').trim()])),
  }));
  return { index, lignes };
}

/** Ajoute des lignes après la dernière ligne remplie, colonnes repérées par en-tête. */
export function ajouter(nom: Onglet, objets: Record<string, unknown>[], colonneCle: string): void {
  if (objets.length === 0) return;
  const f = feuille(nom);
  const { index, lignes } = lireFeuille(f, COLONNES[nom]);
  // Les cases à cocher vides comptent comme du contenu : on se fie à la colonne clé.
  const derniere = Math.max(1, ...lignes.filter((l) => l.textes[colonneCle]).map((l) => l.numero));
  const manque = derniere + objets.length - f.getMaxRows();
  if (manque > 0) f.insertRowsAfter(f.getMaxRows(), manque);
  for (const c of COLONNES[nom]) {
    if (!objets.some((o) => c in o)) continue;
    f.getRange(derniere + 1, index[c]! + 1, objets.length, 1).setValues(objets.map((o) => [neutraliser(o[c] ?? '')]));
  }
}

export function journal(qui: string, action: string, detail: string): void {
  feuille('Journal').appendRow([new Date(), neutraliser(qui), action, neutraliser(detail.slice(0, 500))]);
}

/** Crée les onglets absents. Ne touche jamais à un onglet qui existe déjà. */
export function creerOnglets(): string[] {
  const crees: string[] = [];
  for (const nom of Object.keys(COLONNES) as Onglet[]) {
    if (classeur().getSheetByName(nom)) continue;
    const f = classeur().insertSheet(nom, classeur().getNumSheets());
    const colonnes: readonly string[] = COLONNES[nom];
    const hauteur = f.getMaxRows() - 1;
    colonnes.forEach((c, i) => {
      const plage = f.getRange(2, i + 1, hauteur, 1);
      if (EN_TEXTE.includes(c)) plage.setNumberFormat('@');
      if (CASES.includes(c)) f.getRange(2, i + 1, Math.min(hauteur, 300), 1).insertCheckboxes();
      if (c === 'Date') plage.setNumberFormat(nom === 'Journal' ? 'dd/mm/yyyy hh:mm' : 'dd/mm/yyyy');
    });
    f.getRange(1, 1, 1, colonnes.length)
      .setValues([[...colonnes]])
      .setFontWeight('bold')
      .setBackground('#084626')
      .setFontColor('#ffffff');
    f.setFrozenRows(1);
    if (nom === 'Paramètres') {
      f.getRange(2, 1, PARAMETRES.length, 3).setNumberFormat('@').setValues(PARAMETRES).setWrap(true).setVerticalAlignment('top');
      f.setColumnWidth(1, 180).setColumnWidth(2, 460).setColumnWidth(3, 420);
    }
    crees.push(nom);
  }
  return crees;
}

function lignesAdherents() {
  const { index, lignes } = lireFeuille(feuille('Adhérents'), COLONNES.Adhérents);
  return { index, remplies: lignes.filter((l) => l.textes.Nom || l.textes.Prénom) };
}

function completerIds(): Ligne[] {
  const { index, remplies } = lignesAdherents();
  let dernier = Math.max(0, ...remplies.map((l) => Number(l.textes.ID!.match(/^A(\d+)$/)?.[1] ?? 0)));
  for (const l of remplies) {
    if (l.textes.ID) continue;
    l.textes.ID = `A${String(++dernier).padStart(3, '0')}`;
    feuille('Adhérents').getRange(l.numero, index.ID! + 1).setValue(l.textes.ID);
  }
  return remplies;
}

export function lireAdherents(): Adherent[] {
  let remplies = lignesAdherents().remplies;
  // Une personne ajoutée à la main n'a pas d'ID : on lui en donne un.
  if (remplies.some((l) => !l.textes.ID)) remplies = sousVerrou(completerIds);
  return remplies.map((l) => ({
    id: l.textes.ID!,
    nom: l.textes.Nom!,
    prenom: l.textes.Prénom!,
    mail: l.textes.Mail!.toLowerCase(),
    estGuide: estOui(l.valeurs['Est guide']),
    actif: estOui(l.valeurs.Actif),
    urgenceNom: l.textes['Urgence nom']!,
    urgenceLien: l.textes['Urgence lien']!,
    urgenceTel: l.textes['Urgence téléphone']!,
  }));
}

export function lireParametres(): Map<string, string> {
  const { lignes } = lireFeuille(feuille('Paramètres'), COLONNES.Paramètres);
  return new Map(lignes.map((l) => [normaliser(l.textes.Réglage!), l.textes.Valeur!]));
}

const CLE_PRESENCE = 'ID adhérent ou nom d’invité';
const enIso = (v: unknown, format: string) =>
  v instanceof Date ? Utilities.formatDate(v, classeur().getSpreadsheetTimeZone(), format) : '';
const enNombre = (v: unknown) => (typeof v === 'number' ? v : lireNombre(String(v ?? '')));

/** Lit « Randos », en ajoutant d'abord les colonnes apparues depuis la création de l'onglet. */
function lireOngletRandos() {
  const f = feuille('Randos');
  try {
    return lireFeuille(f, COLONNES.Randos);
  } catch (e) {
    if (!(e instanceof ErreurClaire)) throw e;
    sousVerrou(() => {
      const entetes = () => (f.getRange(1, 1, 1, Math.max(1, f.getLastColumn())).getDisplayValues()[0] ?? []).map(normaliser);
      const ancienne = entetes().indexOf('lieu');
      if (ancienne >= 0 && !entetes().includes('commune')) f.getRange(1, ancienne + 1).setValue('Commune');
      for (const c of ['Circuit', 'Difficulté']) {
        if (entetes().includes(normaliser(c))) continue;
        f.getRange(1, f.getLastColumn() + 1).setValue(c).setFontWeight('bold').setBackground('#084626').setFontColor('#ffffff');
      }
    });
    return lireFeuille(f, COLONNES.Randos);
  }
}

export function lireRandos(): Rando[] {
  const presences = new Map<string, Presence[]>();
  for (const { textes: t } of lireFeuille(feuille('Présences'), COLONNES.Présences).lignes) {
    const id = t['ID rando']!;
    if (!id) continue;
    const invite = normaliser(t.Type!) === 'invite';
    const p: Presence = invite
      ? { type: 'invité', idAdherent: '', nom: t['Nom affiché']! }
      : { type: 'adhérent', idAdherent: t[CLE_PRESENCE]!, nom: t['Nom affiché']! };
    presences.set(id, [...(presences.get(id) ?? []), p]);
  }
  return lireOngletRandos()
    .lignes.filter((l) => l.textes.ID)
    .map(({ textes: t, valeurs: v }) => ({
      id: t.ID!,
      statut: t.Statut as Statut,
      date: enIso(v.Date, 'yyyy-MM-dd'),
      lieu: t.Commune!,
      circuit: t.Circuit!,
      difficulte: t.Difficulté as Difficulte,
      distance: enNombre(v['Distance km']),
      denivele: enNombre(v['D+']),
      idGuide: t['ID guide']!,
      guideExterieur: t['Guide extérieur']!,
      commentaires: t.Commentaires!,
      presences: presences.get(t.ID!) ?? [],
      saisiPar: t['Saisi par']!,
      mailEnvoyeLe: enIso(v['Mail envoyé le'], "yyyy-MM-dd'T'HH:mm:ss"),
    }));
}

const nomsParId = () => new Map(lireAdherents().map((a) => [a.id, `${a.prenom} ${a.nom}`.trim()]));

function valeursRando(r: Rando, noms: Map<string, string>): Record<string, unknown> {
  const liste = listerPresents(r, (id) => noms.get(id) ?? '');
  const tous = [...liste.presents, ...liste.invites.map((n) => `${n} (invité)`)];
  const [an, mois, jour] = r.date.split('-').map(Number);
  return {
    ID: r.id,
    Statut: r.statut,
    Date: r.date ? new Date(an!, mois! - 1, jour!, 12) : '',
    Commune: r.lieu,
    Circuit: r.circuit,
    Difficulté: r.difficulte,
    'Distance km': r.distance ?? '',
    'D+': r.denivele ?? '',
    'ID guide': r.idGuide,
    'Guide extérieur': r.guideExterieur,
    Commentaires: r.commentaires,
    Présents: tous.join(', '),
    'Nb présents': tous.length,
    'Saisi par': r.saisiPar,
    'Modifié le': new Date(),
    'Mail envoyé le': r.mailEnvoyeLe ? new Date(r.mailEnvoyeLe) : '',
  };
}

const valeursPresences = (r: Rando) =>
  r.presences.map((x) => ({
    'ID rando': r.id,
    [CLE_PRESENCE]: x.idAdherent || x.nom,
    Type: x.type,
    'Nom affiché': x.nom,
  }));

export function ecrireRando(r: Rando): void {
  const valeurs = valeursRando(r, nomsParId());
  const f = feuille('Randos');
  const { index, lignes } = lireOngletRandos();
  const deja = lignes.find((l) => l.textes.ID === r.id);
  if (deja) {
    for (const [c, v] of Object.entries(valeurs)) f.getRange(deja.numero, index[c]! + 1).setValue(neutraliser(v));
  } else ajouter('Randos', [valeurs], 'ID');

  const p = feuille('Présences');
  const anciennes = lireFeuille(p, COLONNES.Présences).lignes.filter((l) => l.textes['ID rando'] === r.id);
  // Les nouvelles d'abord : une lecture au même moment ne trouve jamais la rando sans ses présents.
  ajouter('Présences', valeursPresences(r), 'ID rando');
  supprimerLignes(p, anciennes.map((l) => l.numero));
}

/** Supprime des lignes par blocs qui se suivent, en partant du bas. */
function supprimerLignes(f: Feuille, numeros: number[]): void {
  const restants = [...numeros].sort((a, b) => b - a);
  while (restants.length > 0) {
    const fin = restants.shift()!;
    let debut = fin;
    while (restants[0] === debut - 1) debut = restants.shift()!;
    f.deleteRows(debut, fin - debut + 1);
  }
}

/**
 * Écrit les randos reprises de l'ancien formulaire. Relançable : remplace les lignes déjà reprises,
 * sauf celles modifiées depuis sur le site (« Modifié le » rempli), qui ne sont jamais touchées.
 */
export function ecrireReprise(randos: Rando[]): { ecrites: Rando[]; gardees: number } {
  const noms = nomsParId();
  const f = feuille('Randos');
  const existantes = lireOngletRandos().lignes.filter((l) => l.textes.ID);
  // Absents de l'ancien formulaire : ce qui a été complété dans le Sheet est conservé.
  const complements = new Map(existantes.map((l) => [l.textes.ID!, { Circuit: l.textes.Circuit, Difficulté: l.textes.Difficulté }]));
  const modifiees = new Set(existantes.filter((l) => l.textes['Modifié le']).map((l) => l.textes.ID!));
  const ecrites = randos.filter((r) => !modifiees.has(r.id));
  const ids = new Set(ecrites.map((r) => r.id));
  const p = feuille('Présences');
  const presences = lireFeuille(p, COLONNES.Présences).lignes;

  supprimerLignes(f, existantes.filter((l) => ids.has(l.textes.ID!)).map((l) => l.numero));
  supprimerLignes(p, presences.filter((l) => ids.has(l.textes['ID rando']!)).map((l) => l.numero));
  ajouter('Randos', ecrites.map((r) => ({ ...valeursRando(r, noms), ...complements.get(r.id), 'Modifié le': '' })), 'ID');
  ajouter('Présences', ecrites.flatMap(valeursPresences), 'ID rando');
  return { ecrites, gardees: randos.length - ecrites.length };
}
