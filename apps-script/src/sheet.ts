/** Accès au Google Sheet. */
import { normaliser } from '../../shared/noms';
import { lireNombre } from '../../shared/nombres';
import { ErreurClaire, estOui, indexColonnes, neutraliser } from '../../shared/tableau';
import { listerPresents } from '../../shared/mail';
import { TYPES, type Difficulte, type Presence, type Rando, type Statut } from '../../shared/types';
import type { Adherent, Urgence } from './api';
import { sousVerrou } from './verrou';
import { COLONNES, type Onglet } from './onglets';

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

export function ecrireContact(idAdherent: string, c: Urgence): void {
  const { index, remplies } = lignesAdherents();
  const ligne = remplies.find((l) => l.textes.ID === idAdherent);
  if (!ligne) throw new ErreurClaire('Cet adhérent n’est plus dans la liste du club.', 'introuvable');
  const ecrire = (colonne: string, v: string) => feuille('Adhérents').getRange(ligne.numero, index[colonne]! + 1).setValue(v);
  ecrire('Urgence nom', String(neutraliser(c.urgenceNom)));
  ecrire('Urgence lien', String(neutraliser(c.urgenceLien)));
  // L'apostrophe garde le numéro en texte : sinon le Sheet enlève le 0 du début.
  ecrire('Urgence téléphone', `'${c.urgenceTel}`);
}

export function lireParametres(): Map<string, string> {
  const { lignes } = lireFeuille(feuille('Paramètres'), COLONNES.Paramètres);
  return new Map(lignes.map((l) => [normaliser(l.textes.Réglage!), l.textes.Valeur!]));
}

const CLE_PRESENCE = 'ID adhérent ou nom d’invité';
const enIso = (v: unknown, format: string) =>
  v instanceof Date ? Utilities.formatDate(v, classeur().getSpreadsheetTimeZone(), format) : '';
const enNombre = (v: unknown) => (typeof v === 'number' ? v : lireNombre(String(v ?? '')));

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
  return lireFeuille(feuille('Randos'), COLONNES.Randos)
    .lignes.filter((l) => l.textes.ID)
    .map(({ textes: t, valeurs: v }) => ({
      id: t.ID!,
      // Case vide : les randos d'avant ce choix.
      type: TYPES.find((x) => normaliser(x) === normaliser(t.Type!)) ?? 'Rando',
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
    Type: r.type,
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
  const { index, lignes } = lireFeuille(f, COLONNES.Randos);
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
