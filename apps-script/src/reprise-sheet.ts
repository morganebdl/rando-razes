/** Lecture des anciens onglets et écriture du rapport. Les anciens onglets ne sont jamais modifiés. */
import { normaliser } from '../../shared/noms';
import { lireNombre } from '../../shared/nombres';
import {
  reprendreAdherents,
  reprendreRandos,
  type AncienAdherent,
  type AncienGuide,
  type AncienneReponse,
  type Cas,
  type Decisions,
} from '../../shared/reprise';
import { ErreurClaire, neutraliser } from '../../shared/tableau';
import { corriger, type Corrections } from '../../shared/corrections';
import type { Rando } from '../../shared/types';
import { ajouter, classeur, ecrireReprise, feuille, lireAdherents, lireFeuille } from './sheet';

/** Fichier privé, ajouté à la construction s'il existe : il contient de vrais noms. */
declare const CORRECTIONS_REPRISE: Corrections | undefined;

export const ONGLET_RAPPORT = 'Reprise - à vérifier';
export const ONGLET_KM = 'Reprise - km';
const COLONNES_REPONSES = [
  'Horodateur', 'Date', 'Lieu', 'Distance (en km)', 'Dénivelé (en m)', 'Liste des adhérents présents ?', 'Guide',
];
const COLONNES_RAPPORT = ['Type', 'Ligne(s)', 'Ce qui est écrit', 'Proposition', 'Votre décision', 'Explication', 'Clé'];

function lireAnciensAdherents(): AncienAdherent[] {
  const f = feuille('Liste des licenciés');
  const entetes = f.getDataRange().getDisplayValues()[0] ?? [];
  // « Licence 2025/2026 » change de nom chaque année : on prend la première colonne « Licence ».
  const licence = entetes.find((e) => normaliser(e).startsWith('licence')) ?? 'Licence';
  const { lignes } = lireFeuille(f, [
    'Prénom / Nom', 'Nom', 'Prénom', licence, 'Nom / Prénom Guide pour km', 'Kilomètres parcourus',
  ]);
  return lignes.map(({ textes: t, valeurs: v }) => ({
    affiche: t['Prénom / Nom']!,
    nom: t.Nom!,
    prenom: t.Prénom!,
    licence: t[licence]!,
    nomKm: t['Nom / Prénom Guide pour km']!,
    kmAvant: typeof v['Kilomètres parcourus'] === 'number' ? v['Kilomètres parcourus'] : lireNombre(t['Kilomètres parcourus']!),
  }));
}

function lireAnciensGuides(): AncienGuide[] {
  const { lignes } = lireFeuille(feuille('Liste des guides'), [
    'Nom / Prénom Formulaire', 'Nom / Prénom (correspondance)', 'Nom', 'Prénom', 'Mail Guide',
  ]);
  return lignes.map(({ textes: t }) => ({
    formulaire: t['Nom / Prénom Formulaire']!,
    correspondance: t['Nom / Prénom (correspondance)']!,
    nom: t.Nom!,
    prenom: t.Prénom!,
    mail: t['Mail Guide']!,
  }));
}

function lireReponses(): AncienneReponse[] {
  const voulues = COLONNES_REPONSES.map(normaliser);
  const trouvees = classeur()
    .getSheets()
    .filter((f) => {
      if (f.getLastColumn() === 0) return false;
      const e = f.getRange(1, 1, 1, f.getLastColumn()).getDisplayValues()[0]!.map(normaliser);
      return e.includes('horodateur') && voulues.filter((c) => e.includes(c)).length >= 5;
    });
  if (trouvees.length !== 1) {
    throw new ErreurClaire(
      trouvees.length === 0
        ? 'Je ne trouve pas l’onglet des réponses au formulaire (avec les colonnes « Horodateur », « Lieu », « Guide »…).'
        : `Plusieurs onglets ressemblent aux réponses du formulaire : ${trouvees.map((f) => f.getName()).join(', ')}. N’en gardez qu’un dans la copie.`,
      'colonne',
    );
  }
  const fuseau = classeur().getSpreadsheetTimeZone();
  const f = trouvees[0]!;
  // L'intitulé exact de cette question varie : une seule colonne « Commentaire… » suffit.
  const possibles = f.getRange(1, 1, 1, f.getLastColumn()).getDisplayValues()[0]!.filter((e) => normaliser(e).startsWith('commentaire'));
  const commentaires = possibles.length === 1 ? possibles[0]! : 'Commentaires de l’animateur';
  const { lignes } = lireFeuille(f, [...COLONNES_REPONSES, commentaires]);
  const reponses = lignes.map(({ numero, textes: t, valeurs: v }) => ({
    ligne: numero,
    horodateur: v.Horodateur instanceof Date ? Utilities.formatDate(v.Horodateur, fuseau, 'yyyyMMddHHmmss') : t.Horodateur!.replace(/\D/g, ''),
    date: v.Date instanceof Date ? Utilities.formatDate(v.Date, fuseau, 'yyyy-MM-dd') : dateIso(t.Date!),
    dateBrute: t.Date!,
    lieu: t.Lieu!,
    distance: t['Distance (en km)']!,
    denivele: t['Dénivelé (en m)']!,
    presents: t['Liste des adhérents présents ?']!,
    guide: t.Guide!,
    commentaires: t[commentaires]!,
  }));
  return typeof CORRECTIONS_REPRISE === 'undefined' ? reponses : corriger(reponses, CORRECTIONS_REPRISE);
}

function dateIso(t: string): string {
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}` : '';
}

function lireDecisions(): Decisions {
  const f = classeur().getSheetByName(ONGLET_RAPPORT);
  if (!f) return new Map();
  const { lignes } = lireFeuille(f, COLONNES_RAPPORT);
  return new Map(lignes.filter((l) => l.textes['Votre décision']).map((l) => [l.textes.Clé!, l.textes['Votre décision']!]));
}

function calculer() {
  const guides = lireAnciensGuides();
  const decisions = lireDecisions();
  const existants = classeur().getSheetByName('Adhérents') ? lireAdherents() : [];
  const a = reprendreAdherents(lireAnciensAdherents(), guides, existants, decisions);
  return { guides, decisions, existants, ...a };
}

/** Les adhérents de l'ancienne liste qui ne sont pas encore dans « Adhérents ». */
export function adherentsACopier() {
  const { adherents, existants, cas } = calculer();
  const deja = new Set(existants.map((e) => e.id));
  return { nouveaux: adherents.filter((a) => !deja.has(a.id)), cas };
}

export function copierAdherents(nouveaux: ReturnType<typeof adherentsACopier>['nouveaux']): void {
  ajouter(
    'Adhérents',
    nouveaux.map((a) => ({
      ID: a.id,
      Nom: a.nom,
      Prénom: a.prenom,
      'Licence en cours': a.licence,
      'Est guide': a.estGuide,
      Mail: a.mail,
      Actif: true,
    })),
    'ID',
  );
}

/** Prépare toutes les randos de l'ancien formulaire, sans rien écrire. */
export function preparerReprise(): { randos: Rando[]; invites: number } {
  const { guides, decisions, adherents, existants } = calculer();
  const r = reprendreRandos(lireReponses(), guides, adherents, decisions);

  const connus = new Set(existants.map((e) => e.id));
  const utilises = new Set([...r.presences.map((p) => p.idAdherent), ...r.randos.map((x) => x.idGuide)].filter(Boolean));
  const absents = adherents.filter((a) => utilises.has(a.id) && !connus.has(a.id));
  if (absents.length > 0) {
    throw new ErreurClaire(
      `Ces personnes ne sont pas dans l’onglet « Adhérents » : ${absents.map((a) => `${a.prenom} ${a.nom}`).join(', ')}. ` +
        'Lancez d’abord « Installation 2 : copier les adhérents ».',
    );
  }
  return {
    invites: r.presences.filter((p) => p.type === 'invité').length,
    randos: r.randos.map((x) => {
      const h = x.id.match(/^F-(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)/);
      return {
        id: x.id, statut: x.statut, date: x.date, lieu: x.lieu, circuit: '', difficulte: '' as const, distance: x.distance, denivele: x.denivele,
        idGuide: x.idGuide, guideExterieur: x.guideExterieur, commentaires: x.commentaires,
        presences: r.presences
          .filter((p) => p.idRando === x.id)
          .map((p) => ({ type: p.type, idAdherent: p.idAdherent, nom: p.nomAffiche })),
        saisiPar: 'Ancien formulaire',
        // L'ancien script envoyait le mail dès la réponse : modifier la rando ne doit pas le renvoyer.
        mailEnvoyeLe: h ? `${h[1]}-${h[2]}-${h[3]}T${h[4]}:${h[5]}:${h[6]}` : '',
      };
    }),
  };
}

export { ecrireReprise };

/** Rapport à blanc : n'écrit que dans les deux onglets « Reprise ». */
export function ecrireRapport(): { aVerifier: number; decides: number; randos: number; presences: number; ecarts: number } {
  const { guides, decisions, adherents, cas: casAdherents } = calculer();
  const r = reprendreRandos(lireReponses(), guides, adherents, decisions);
  const cas = [...casAdherents, ...r.cas].sort((a, b) => Number(a.certain) - Number(b.certain));

  // Une décision dont le cas a disparu reste dans le rapport : rien de ce que vous avez écrit n'est perdu.
  const cles = new Set(cas.map((c) => c.cle));
  const orphelines: Cas[] = [...decisions]
    .filter(([cle]) => !cles.has(cle))
    .map(([cle, decision]) => ({
      cle, decision, type: 'Décision qui ne sert plus', lignes: [], ecrit: cle, proposition: '', explication: '', certain: true,
    }));

  remplir(ONGLET_RAPPORT, COLONNES_RAPPORT, [...cas, ...orphelines].map((c) => [
    c.type, c.lignes.join(', '), c.ecrit, c.proposition, c.decision,
    c.certain ? `${c.explication} (pour information)` : c.explication, c.cle,
  ]));
  remplir(ONGLET_KM, ['ID', 'Adhérent', 'Km avant', 'Km après', 'Écart', 'Explication'], r.km.map((k) => [
    k.id, k.nom, k.avant ?? '', k.apres, k.ecart ?? '', k.explication,
  ]));
  const attendus = cas.filter((c) => !c.certain);
  return {
    aVerifier: attendus.filter((c) => !c.decision).length,
    decides: attendus.filter((c) => c.decision).length,
    randos: r.randos.length,
    presences: r.presences.length,
    ecarts: r.km.filter((k) => k.ecart).length,
  };
}

function remplir(nom: string, entetes: string[], lignes: unknown[][]): void {
  const c = classeur();
  const f = c.getSheetByName(nom) ?? c.insertSheet(nom, c.getNumSheets());
  const tout = [entetes, ...lignes.map((l) => l.map(neutraliser))];
  const texte = nom === ONGLET_RAPPORT;
  const manque = tout.length - f.getMaxRows();
  if (manque > 0) f.insertRowsAfter(f.getMaxRows(), manque);
  f.clearContents();
  const plage = f.getRange(1, 1, tout.length, entetes.length);
  if (texte) plage.setNumberFormat('@');
  plage.setValues(tout).setWrap(true).setVerticalAlignment('top');
  f.getRange(1, 1, 1, entetes.length).setFontWeight('bold').setBackground('#084626').setFontColor('#ffffff');
  f.setFrozenRows(1);
  if (texte) f.hideColumns(entetes.length);
  f.setColumnWidths(1, entetes.length, 200);
}

