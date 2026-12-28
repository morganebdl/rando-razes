/**
 * Reprise de l'historique : lit les anciennes données et prépare les nouvelles, sans rien écrire.
 * Tout ce qui n'est pas certain devient un « cas » avec une proposition.
 */
import { arrondi, kmParAdherent, type PresenceKm, type RandoKm } from './km';
import { cleNom, nomComplet, normaliser, rapprocher, type Personne } from './noms';
import { ecrireNombre, lireDeniveleAncien, lireDistanceAncienne, lireNombre } from './nombres';

export interface AncienAdherent {
  affiche: string;
  nom: string;
  prenom: string;
  licence: string;
  nomKm: string;
  kmAvant: number | null;
}
export interface AncienGuide {
  formulaire: string;
  correspondance: string;
  nom: string;
  prenom: string;
  mail: string;
}
export interface AncienneReponse {
  ligne: number;
  /** AAAAMMJJhhmmss, ou vide. */
  horodateur: string;
  /** AAAA-MM-JJ, ou vide si illisible. */
  date: string;
  dateBrute: string;
  lieu: string;
  distance: string;
  denivele: string;
  presents: string;
  guide: string;
  commentaires: string;
}

export interface AdherentRepris extends Personne {
  licence: string;
  estGuide: boolean;
  mail: string;
  nomKm: string;
  kmAvant: number | null;
}

export interface Cas {
  /** Stable d'un rapport à l'autre : c'est elle qui rattache la décision au cas. */
  cle: string;
  type: string;
  lignes: number[];
  ecrit: string;
  proposition: string;
  explication: string;
  decision: string;
  /** Vrai : pour information, aucune décision attendue. */
  certain: boolean;
}

export interface RandoReprise extends RandoKm {
  ligne: number;
  date: string;
  lieu: string;
  denivele: number | null;
  descente: number | null;
  guideExterieur: string;
  commentaires: string;
}
export interface PresenceReprise extends PresenceKm {
  nomAffiche: string;
}
export interface LigneKm {
  id: string;
  nom: string;
  avant: number | null;
  apres: number;
  ecart: number | null;
  explication: string;
}
export type Decisions = Map<string, string>;

class Registre {
  private cas = new Map<string, Cas>();
  constructor(private decisions: Decisions) {}

  /** Enregistre le cas et renvoie la décision déjà prise, s'il y en a une. */
  noter(c: Omit<Cas, 'cle' | 'decision' | 'lignes' | 'certain'> & { ligne?: number; certain?: boolean; cle?: string }): string {
    const cle = `${c.type}|${c.cle ?? c.ecrit}`;
    const decision = (this.decisions.get(cle) ?? '').trim();
    const deja = this.cas.get(cle);
    if (deja) {
      if (c.ligne && !deja.lignes.includes(c.ligne)) deja.lignes.push(c.ligne);
    } else {
      this.cas.set(cle, {
        cle,
        type: c.type,
        lignes: c.ligne ? [c.ligne] : [],
        ecrit: c.ecrit,
        proposition: c.proposition,
        explication: c.explication,
        decision,
        certain: c.certain ?? false,
      });
    }
    return decision;
  }

  /** Adhérent nommé dans une décision. Une décision incomprise est signalée, jamais ignorée en silence. */
  choisir(decision: string, adherents: Personne[], ligne?: number): Personne | null {
    if (!decision || ['invite', 'exterieur', 'sans guide', 'ignorer', 'non'].includes(normaliser(decision))) return null;
    const choix = rapprocher(decision, adherents);
    if (choix.statut === 'exact' || choix.statut === 'variante') return choix.personne;
    this.noter({
      type: 'Décision non comprise',
      ecrit: decision,
      proposition: 'Écrire le prénom et le nom d’un adhérent, « ok » ou « invité »',
      explication: 'Cette décision n’a pas été appliquée',
      ligne,
    });
    return null;
  }

  liste(): Cas[] {
    return [...this.cas.values()].sort(
      (a, b) => Number(a.certain) - Number(b.certain) || a.type.localeCompare(b.type, 'fr'),
    );
  }
}

const accepte = (d: string) => ['ok', 'oui', 'd accord'].includes(normaliser(d));
const veutIgnorer = (d: string) => ['ignorer', 'non', 'supprimer'].includes(normaliser(d));

/** Étape 1 : la liste des adhérents, guides compris. */
export function reprendreAdherents(
  anciens: AncienAdherent[],
  guides: AncienGuide[],
  /** Adhérents déjà copiés : leur ID ne change jamais. */
  existants: Personne[],
  decisions: Decisions,
): { adherents: AdherentRepris[]; cas: Cas[] } {
  const registre = new Registre(decisions);
  const libres = new Map<string, string[]>();
  let dernier = 0;
  for (const p of existants) {
    const cle = cleNom(nomComplet(p));
    libres.set(cle, [...(libres.get(cle) ?? []), p.id]);
    dernier = Math.max(dernier, Number(p.id.match(/^A(\d+)$/)?.[1] ?? 0));
  }
  const idPour = (nom: string) => libres.get(cleNom(nom))?.shift() ?? `A${String(++dernier).padStart(3, '0')}`;

  const adherents: AdherentRepris[] = [];
  const vus = new Set<string>();
  for (const a of anciens) {
    const complet = nomComplet(a) || a.affiche;
    if (!complet) continue;
    const cle = cleNom(complet);
    if (vus.has(cle)) {
      registre.noter({
        type: 'Adhérent en double',
        ecrit: complet,
        proposition: 'Garder les deux',
        explication: 'Ce nom figure deux fois dans la liste des licenciés : homonymes, ou doublon à supprimer ?',
      });
    }
    vus.add(cle);
    adherents.push({
      id: idPour(complet),
      nom: a.nom || a.affiche,
      prenom: a.prenom,
      affiche: a.affiche,
      licence: a.licence,
      estGuide: false,
      mail: '',
      nomKm: a.nomKm,
      kmAvant: a.kmAvant,
    });
  }

  for (const g of guides) {
    const ecrit = g.correspondance || nomComplet(g) || g.formulaire;
    if (!ecrit) continue;
    const r = rapprocher(ecrit, adherents);
    let trouve: Personne | undefined;
    if (r.statut === 'exact' || r.statut === 'variante') {
      trouve = r.personne;
    } else {
      const proposition =
        r.statut === 'proche'
          ? nomComplet(r.personne)
          : r.statut === 'ambigu'
            ? `À choisir : ${r.candidats.map(nomComplet).join(' ou ')}`
            : 'Ajouter comme adhérent';
      const d = registre.noter({ type: 'Guide à relier à un adhérent', ecrit, proposition, explication: r.raison });
      if (accepte(d) && r.statut === 'proche') trouve = r.personne;
      else if ((accepte(d) && r.statut === 'inconnu') || normaliser(d) === 'ajouter') {
        const nouveau: AdherentRepris = {
          id: idPour(nomComplet(g) || ecrit),
          nom: g.nom || ecrit,
          prenom: g.prenom,
          affiche: ecrit,
          licence: '',
          estGuide: false,
          mail: '',
          nomKm: g.formulaire,
          kmAvant: null,
        };
        adherents.push(nouveau);
        trouve = nouveau;
      } else if (!accepte(d)) trouve = registre.choisir(d, adherents) ?? undefined;
    }
    const fiche = trouve && adherents.find((a) => a.id === trouve.id);
    if (fiche) {
      fiche.estGuide = true;
      fiche.mail = fiche.mail || g.mail.trim();
      if (!g.mail.trim()) {
        registre.noter({
          type: 'Guide sans mail',
          ecrit,
          proposition: 'Compléter la colonne « Mail »',
          explication: 'Sans adresse, ce guide ne pourra pas se connecter',
        });
      }
    }
  }
  return { adherents, cas: registre.liste() };
}

const separer = (texte: string) => texte.split(',').map((n) => n.trim()).filter(Boolean);
const estEssai = (t: string) => /^(test|essai)s?\b/.test(normaliser(t));
const estInviteNumerote = (t: string) => /^(invitee?|inv|essai|visiteur|visiteuse)s?( n)?( ?\d+)?$/.test(normaliser(t));

/** Étape 2 : les randos, les présences et la comparaison des km. */
export function reprendreRandos(
  reponses: AncienneReponse[],
  guides: AncienGuide[],
  adherents: AdherentRepris[],
  decisions: Decisions,
): { randos: RandoReprise[]; presences: PresenceReprise[]; cas: Cas[]; km: LigneKm[] } {
  const registre = new Registre(decisions);
  const randos: RandoReprise[] = [];
  const presences: PresenceReprise[] = [];
  const ids = new Set<string>();
  const dejaVues = new Map<string, number>();
  const fichesGuides = adherents.filter((a) => a.estGuide);

  /** Renvoie l'adhérent retenu, ou null pour un invité ou un guide extérieur. */
  const resoudre = (ecrit: string, ligne: number, type: string, sinon: string, note = ''): Personne | null => {
    const r = rapprocher(ecrit, adherents);
    if (r.statut === 'exact') return r.personne;
    if (r.statut === 'variante') {
      registre.noter({
        type: 'Nom reconnu malgré l’écriture',
        ecrit,
        proposition: nomComplet(r.personne),
        explication: r.raison,
        ligne,
        certain: true,
      });
      return r.personne;
    }
    const proposition =
      r.statut === 'proche'
        ? nomComplet(r.personne)
        : r.statut === 'ambigu'
          ? `À choisir : ${r.candidats.map(nomComplet).join(' ou ')}`
          : sinon;
    const d = registre.noter({ type, ecrit, proposition, explication: r.raison + note, ligne });
    if (d && !accepte(d)) return registre.choisir(d, adherents, ligne);
    return r.statut === 'proche' ? r.personne : null;
  };

  const resoudreGuide = (r: AncienneReponse): Personne | null => {
    const cle = normaliser(r.guide);
    if (!cle) {
      const d = registre.noter({
        type: 'Guide manquant',
        ecrit: `(vide) ${r.dateBrute} ${r.lieu}`,
        proposition: 'Laisser sans guide',
        explication: 'Aucun guide indiqué',
        ligne: r.ligne,
      });
      return accepte(d) ? null : registre.choisir(d, adherents, r.ligne);
    }
    const homonymes = fichesGuides.filter((g) => normaliser(g.prenom) === cle);
    if (homonymes.length > 1) {
      // Une décision par ligne : le même prénom peut désigner l'un ou l'autre selon la rando.
      const d = registre.noter({
        type: 'Guide désigné par un prénom partagé',
        cle: `${r.horodateur}|${r.guide}`,
        ecrit: r.guide,
        proposition: `À choisir : ${homonymes.map(nomComplet).join(' ou ')}`,
        explication: `Rando du ${r.dateBrute} à ${r.lieu}`,
        ligne: r.ligne,
      });
      return accepte(d) ? null : registre.choisir(d, adherents, r.ligne);
    }
    const connu = guides.find((g) => normaliser(g.formulaire) === cle);
    if (connu?.correspondance) {
      const direct = rapprocher(connu.correspondance, adherents);
      if (direct.statut === 'exact' || direct.statut === 'variante') return direct.personne;
    }
    return resoudre(r.guide, r.ligne, 'Guide non reconnu', 'Guide extérieur au club');
  };

  for (const r of reponses) {
    const apercu = [r.dateBrute, r.lieu, r.distance, r.guide].filter(Boolean).join(' · ');
    if (!apercu && !r.presents) continue;

    // La ligne des totaux peut porter un nombre dans « Horodateur » : ce n'est pas une vraie date.
    if ((!r.date && !r.lieu) || (!r.horodateur && (!r.date || !r.lieu))) {
      const d = registre.noter({
        type: 'Ligne qui n’est pas une rando',
        cle: `${r.ligne}|${apercu}`,
        ecrit: apercu,
        proposition: 'Ignorer',
        explication: 'Ni date ni lieu : sans doute la ligne des totaux',
        ligne: r.ligne,
      });
      if (normaliser(d) !== 'garder') continue;
    } else if (estEssai(r.lieu) || estEssai(r.guide) || /^(test|essai)$/.test(normaliser(r.commentaires))) {
      const d = registre.noter({
        type: 'Ligne d’essai',
        cle: `${r.horodateur}|${apercu}`,
        ecrit: apercu,
        proposition: 'Ignorer',
        explication: 'Le lieu, le guide ou le commentaire indique un essai. Écrivez « garder » si c’est une vraie rando',
        ligne: r.ligne,
      });
      if (normaliser(d) !== 'garder') continue;
    }

    const cleRando = `${r.horodateur || `L${r.ligne}`}`;
    if (!r.date) {
      registre.noter({
        type: 'Date illisible',
        cle: cleRando,
        ecrit: r.dateBrute || '(vide)',
        proposition: 'À corriger dans l’ancien onglet de la copie',
        explication: `Rando à ${r.lieu}`,
        ligne: r.ligne,
      });
    }

    const guide = resoudreGuide(r);
    const cleDouble = `${r.date}|${guide?.id ?? normaliser(r.guide)}`;
    const premiere = r.date ? dejaVues.get(cleDouble) : undefined;
    if (premiere !== undefined) {
      const d = registre.noter({
        type: 'Même date et même guide',
        cle: cleRando,
        ecrit: apercu,
        proposition: 'Garder les deux',
        explication: `Déjà une rando ce jour-là avec ce guide, ligne ${premiere}. Écrivez « ignorer » si c’est un doublon`,
        ligne: r.ligne,
      });
      if (veutIgnorer(d)) continue;
    } else dejaVues.set(cleDouble, r.ligne);

    const lue = lireDistanceAncienne(r.distance);
    let distance = lue.valeur;
    if (!lue.sur) {
      const d = registre.noter({
        type: 'Distance à vérifier',
        cle: cleRando,
        ecrit: r.distance || '(vide)',
        proposition: distance === null ? 'Aucun km' : `${ecrireNombre(distance)} km`,
        explication: `${lue.raison}. Rando du ${r.dateBrute} à ${r.lieu}`,
        ligne: r.ligne,
      });
      if (d && !accepte(d)) distance = lireNombre(d.replace(/\s*km$/i, '')) ?? distance;
    }
    const den = lireDeniveleAncien(r.denivele);
    let denivele = den.valeur;
    if (!den.sur) {
      const d = registre.noter({
        type: 'Dénivelé à vérifier',
        cle: cleRando,
        ecrit: r.denivele,
        proposition: denivele === null ? 'Laisser vide' : `${ecrireNombre(denivele)} m`,
        explication: `${den.raison}. Rando du ${r.dateBrute} à ${r.lieu}`,
        ligne: r.ligne,
      });
      if (d && !accepte(d)) denivele = lireNombre(d.replace(/\s*m$/i, '')) ?? denivele;
    }

    // L'ID vient de l'horodateur : relancer la reprise retombe sur le même.
    let id = r.horodateur ? `F-${r.horodateur}` : `F-ligne-${r.ligne}`;
    for (let n = 2; ids.has(id); n++) id = `F-${r.horodateur}-${n}`;
    ids.add(id);

    const dejaPresents = new Set<string>();
    for (const ecrit of separer(r.presents)) {
      if (estInviteNumerote(ecrit)) {
        const d = registre.noter({
          type: 'Invité numéroté',
          cle: `${cleRando}|${ecrit}`,
          ecrit,
          proposition: `Garder « ${ecrit} »`,
          explication: `Commentaire de la rando du ${r.dateBrute} : ${r.commentaires || '(aucun)'}. Écrivez le vrai nom si vous le trouvez`,
          ligne: r.ligne,
        });
        presences.push({ idRando: id, type: 'invité', idAdherent: '', nomAffiche: d && !accepte(d) ? d : ecrit });
        continue;
      }
      const p = resoudre(ecrit, r.ligne, 'Présent non reconnu', 'Garder comme invité');
      if (!p) {
        presences.push({ idRando: id, type: 'invité', idAdherent: '', nomAffiche: ecrit });
      } else if (!dejaPresents.has(p.id)) {
        dejaPresents.add(p.id);
        presences.push({ idRando: id, type: 'adhérent', idAdherent: p.id, nomAffiche: nomComplet(p) });
      }
    }

    randos.push({
      id,
      ligne: r.ligne,
      statut: 'terminée',
      date: r.date,
      lieu: r.lieu,
      distance,
      denivele,
      descente: den.descente,
      idGuide: guide?.id ?? '',
      guideExterieur: guide ? '' : r.guide,
      commentaires: r.commentaires,
    });
  }

  return { randos, presences, cas: registre.liste(), km: comparerKm(reponses, randos, presences, adherents) };
}

/** Rejoue l'ancien calcul (nom exact, distance numérique) pour expliquer chaque écart. */
function comparerKm(
  reponses: AncienneReponse[],
  randos: RandoReprise[],
  presences: PresenceReprise[],
  adherents: AdherentRepris[],
): LigneKm[] {
  const apresParId = kmParAdherent(randos, presences);
  const parLigne = new Map(randos.map((r) => [r.ligne, r]));
  const presentsParRando = new Map<string, Set<string>>();
  for (const p of presences) {
    if (!p.idAdherent) continue;
    const s = presentsParRando.get(p.idRando) ?? new Set<string>();
    s.add(p.idAdherent);
    presentsParRando.set(p.idRando, s);
  }

  return adherents
    .map((a): LigneKm => {
      const apres = apresParId.get(a.id) ?? 0;
      const raisons = new Map<string, { km: number; lignes: number[] }>();
      let simule = 0;
      let doubles = 0;
      for (const r of reponses) {
        const present = separer(r.presents).includes((a.affiche ?? '').trim());
        const guidait = a.nomKm.trim() !== '' && r.guide.trim() === a.nomKm.trim();
        const km = lireNombre(r.distance) ?? 0;
        const ancien = present || guidait ? km : 0;
        if (present && guidait) doubles += km;
        simule += ancien;

        const rando = parLigne.get(r.ligne);
        const compte = !!rando && (rando.idGuide === a.id || !!presentsParRando.get(rando.id)?.has(a.id));
        const nouveau = compte ? (rando.distance ?? 0) : 0;
        const diff = arrondi(nouveau - ancien);
        if (diff === 0) continue;
        const raison = !rando
          ? 'ligne ignorée'
          : present || guidait
            ? compte ? 'distance mal lue avant' : 'nom attribué à quelqu’un d’autre'
            : rando.idGuide === a.id ? 'guide non reconnu avant' : 'nom écrit autrement';
        const e = raisons.get(raison) ?? { km: 0, lignes: [] };
        e.km = arrondi(e.km + diff);
        e.lignes.push(r.ligne);
        raisons.set(raison, e);
      }

      const signe = (n: number) => `${n > 0 ? '+' : '−'}${ecrireNombre(Math.abs(n))} km`;
      const textes = [...raisons].map(
        ([raison, e]) => `${signe(e.km)} : ${raison} (ligne${e.lignes.length > 1 ? 's' : ''} ${e.lignes.join(', ')})`,
      );
      if (a.kmAvant !== null) {
        const reste = arrondi(simule - a.kmAvant);
        if (reste !== 0 && arrondi(simule + doubles) === a.kmAvant) {
          textes.push(`${signe(-doubles)} : l’ancien calcul comptait deux fois les randos où il est guide et présent`);
        } else if (reste !== 0) {
          textes.push(`${signe(reste)} : écart non expliqué, à regarder ensemble`);
        }
      }
      return {
        id: a.id,
        nom: nomComplet(a),
        avant: a.kmAvant,
        apres,
        ecart: a.kmAvant === null ? null : arrondi(apres - a.kmAvant),
        explication: textes.join('\n') || (a.kmAvant === null ? 'Aucun km dans l’ancien onglet' : 'Identique'),
      };
    })
    .sort((x, y) => Math.abs(y.ecart ?? 0) - Math.abs(x.ecart ?? 0) || x.nom.localeCompare(y.nom, 'fr'));
}
