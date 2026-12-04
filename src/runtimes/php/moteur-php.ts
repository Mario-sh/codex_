import { get, set } from 'idb-keyval';
import { DELAI_EXECUTION_MS, demarrageImpossible, type Chargement } from '../types';
import type { Bases, Fichiers, MessagePhp, ReponseHttp } from './php.worker';
import PhpWorker from './php.worker?worker';

export type { Fichiers, ReponseHttp };

import { CLE_BASES } from './cles';
export { CLE_BASES };

export interface ColonneTable {
  Field: string;
  Type: string;
  Null: string;
  Key: string;
  Default: string | null;
  Extra: string;
}
export interface TableApercu {
  nom: string;
  colonnes: ColonneTable[];
  total: number;
  lignes: Record<string, unknown>[];
}
export interface BaseApercu {
  nom: string;
  tables: TableApercu[];
}
export interface ResultatInstruction {
  sql: string;
  colonnes: string[];
  lignes: Record<string, unknown>[];
  affectees: number | null;
  erreur: string | null;
}
export interface ResultatScript {
  base: string | null;
  resultats: ResultatInstruction[];
}

/** Au-delà, le script PHP est arrêté : il tourne sans doute en rond. */
const DELAI_PHP_MS = DELAI_EXECUTION_MS;

/** Affiché dans « Messages de PHP » quand un script dépasse le délai. La première ligne se suffit à elle-même. */
export const MESSAGE_TROP_LONG = `Le script ne s'est pas terminé en ${DELAI_PHP_MS / 1000} secondes : PHP l'a arrêté. Y aurait-il une boucle infinie ?
PHP a redémarré : la session est remise à zéro. Les bases de données retrouvent leur état d'avant ce script.`;

/** Erreur levée quand une requête cachée (vérification) dépasse le délai. */
export class ScriptTropLong extends Error {
  constructor(methode: 'GET' | 'POST', url: string) {
    const page = methode === 'POST' ? `\`${url}\` (formulaire envoyé en POST)` : `\`${url}\``;
    super(`la page ${page} ne s'est pas terminée en ${DELAI_PHP_MS / 1000} secondes. Y aurait-il une boucle infinie ?`);
    this.name = 'ScriptTropLong';
  }
}

export interface OptionsRequete {
  /**
   * La réponse s'affiche dans le navigateur simulé : un script trop long y donne une réponse 500
   * (`tropLong`, `MESSAGE_TROP_LONG`). Sans cette option (vérifications), il lève `ScriptTropLong`,
   * dont le message parvient à l'élève quel que soit le vérificateur.
   */
  visible?: boolean;
}

/** Ce que la page demande au worker (l'identifiant est ajouté à l'envoi). */
type Demande =
  | { type: 'requete'; fichiers: Fichiers; methode: 'GET' | 'POST'; url: string; corps?: string }
  | { type: 'apercu-bases' }
  | { type: 'sql'; base: string | null; sql: string };

interface DemandeEnCours {
  demande: Demande;
  resoudre: (m: MessagePhp) => void;
}

/** Pilote le worker PHP : requêtes HTTP simulées et serveur MySQL simulé. */
export class MoteurPhp {
  private worker: Worker | null = null;
  private chargement: Promise<void> | null = null;
  private surProgression?: (c: Chargement) => void;
  private prochainId = 1;
  private enAttente = new Map<number, DemandeEnCours>();
  /** Les demandes partent une à une : le délai d'un script ne compte que sa propre exécution. */
  private file: Promise<unknown> = Promise.resolve();
  /** Appelé quand le contenu d'une base change (pour rafraîchir le panneau). */
  surChangementBases?: () => void;

  charger(surProgression?: (c: Chargement) => void): Promise<void> {
    if (surProgression) this.surProgression = surProgression;
    this.chargement ??= this.demarrer();
    return this.chargement;
  }

  private async demarrer(): Promise<void> {
    const bases = ((await get(CLE_BASES).catch(() => undefined)) as Bases | undefined) ?? {};
    return new Promise((resoudre, rejeter) => {
      const worker = new PhpWorker();
      this.worker = worker;
      let pret = false;
      worker.onmessage = (event: MessageEvent<MessagePhp>) => {
        // Un worker arrêté n'a plus rien à dire.
        if (this.worker !== worker) return;
        const m = event.data;
        if (m.type === 'progression') this.surProgression?.({ etape: m.etape, progression: m.progression });
        else if (m.type === 'pret') {
          pret = true;
          resoudre();
        } else if (m.type === 'echec-chargement') {
          this.chargement = null;
          rejeter(new Error(m.message));
        } else if (m.type === 'bases') {
          set(CLE_BASES, m.bases).catch(() => {});
          this.surChangementBases?.();
        } else if (m.type === 'reponse' || m.type === 'resultat') {
          const enCours = this.enAttente.get(m.id);
          this.enAttente.delete(m.id);
          enCours?.resoudre(m);
        }
      };
      worker.onerror = (e) => {
        this.chargement = null;
        rejeter(new Error(e.message || (pret ? 'Le moteur PHP ne répond plus.' : demarrageImpossible('Le moteur PHP'))));
      };
      worker.postMessage({ type: 'init', bases });
    });
  }

  private demander<T extends MessagePhp>(demande: Demande): Promise<T> {
    const tache = this.file.then(() => this.envoyer<T>(demande));
    this.file = tache.catch(() => undefined);
    return tache;
  }

  private async envoyer<T extends MessagePhp>(demande: Demande): Promise<T> {
    await this.charger();
    const id = this.prochainId++;
    return new Promise((resoudre) => {
      // PHP ne peut pas être interrompu de l'intérieur : passé le délai, le worker est remplacé.
      const minuterie = setTimeout(() => this.couper(id), DELAI_PHP_MS);
      this.enAttente.set(id, {
        demande,
        resoudre: (m) => {
          clearTimeout(minuterie);
          resoudre(m as T);
        },
      });
      this.worker!.postMessage({ ...demande, id });
    });
  }

  /** Envoie une requête au serveur simulé. Un script qui dépasse le délai est arrêté (voir `OptionsRequete`). */
  async requete(
    fichiers: Fichiers,
    methode: 'GET' | 'POST',
    url: string,
    corps?: string,
    { visible = false }: OptionsRequete = {},
  ): Promise<ReponseHttp> {
    const m = await this.demander<Extract<MessagePhp, { type: 'reponse' }>>({ type: 'requete', fichiers, methode, url, corps });
    if (m.reponse.tropLong && !visible) throw new ScriptTropLong(methode, url);
    return m.reponse;
  }

  async apercuBases(): Promise<BaseApercu[]> {
    const m = await this.demander<Extract<MessagePhp, { type: 'resultat' }>>({ type: 'apercu-bases' });
    const donnees = JSON.parse(m.json || '[]');
    if (!Array.isArray(donnees)) throw new Error(donnees.erreurInterne ?? 'Réponse inattendue du serveur MySQL simulé.');
    return donnees;
  }

  async executerSql(base: string | null, sql: string): Promise<ResultatScript> {
    const m = await this.demander<Extract<MessagePhp, { type: 'resultat' }>>({ type: 'sql', base, sql });
    const donnees = JSON.parse(m.json || '{}');
    if (donnees.erreurInterne) throw new Error(donnees.erreurInterne);
    return donnees;
  }

  /** Oublie les cookies et la session (comme fermer le navigateur). */
  nouvelleSession(): void {
    // Dans la file : les requêtes déjà demandées gardent leur session.
    this.file = this.file.then(() => this.worker?.postMessage({ type: 'nouvelle-session' }));
  }

  /** Coupe un script bloqué (boucle infinie) en redémarrant PHP. Les bases sont conservées. */
  redemarrer(): void {
    this.couper(null);
  }

  /**
   * Remplace le worker. Les demandes en cours reçoivent une réponse :
   * « trop long » pour celle qui a dépassé le délai (`depassee`), « arrêté » pour les autres.
   * Les bases sont rechargées depuis IndexedDB ; les modifications du script coupé sont perdues.
   */
  private couper(depassee: number | null): void {
    this.worker?.terminate();
    this.worker = null;
    this.chargement = null;
    // Le redémarrage se fait sans bruit : la page reste « prête » et la prochaine demande attend PHP.
    this.surProgression = undefined;
    const enAttente = [...this.enAttente];
    this.enAttente.clear();
    for (const [id, { demande, resoudre }] of enAttente) {
      const tropLong = id === depassee;
      if (demande.type === 'requete') {
        const reponse: ReponseHttp = tropLong
          ? { statut: 500, typeContenu: 'text/html', corps: '', erreurs: MESSAGE_TROP_LONG, url: demande.url, tropLong: true }
          : { statut: 0, typeContenu: 'text/plain', corps: '', erreurs: 'Script arrêté.', url: '' };
        resoudre({ type: 'reponse', id, reponse });
      } else {
        const erreurInterne = tropLong
          ? `La requête ne s'est pas terminée en ${DELAI_PHP_MS / 1000} secondes : elle a été arrêtée.`
          : 'Requête arrêtée.';
        resoudre({ type: 'resultat', id, json: JSON.stringify({ erreurInterne }) });
      }
    }
    // Après un dépassement, PHP redémarre tout de suite : la prochaine exécution n'attend pas.
    if (depassee !== null) this.charger().catch(() => {});
  }

  /** Supprime toutes les bases de données simulées. */
  async viderBases(): Promise<void> {
    await set(CLE_BASES, {});
    this.redemarrer();
    await this.charger();
    this.surChangementBases?.();
  }
}
