import { get, set } from 'idb-keyval';
import type { Chargement } from '../types';
import type { Bases, Fichiers, MessagePhp, ReponseHttp } from './php.worker';
import PhpWorker from './php.worker?worker';

export type { Fichiers, ReponseHttp };

export const CLE_BASES = 'mysql-simule/bases';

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

/** Pilote le worker PHP : requêtes HTTP simulées et serveur MySQL simulé. */
export class MoteurPhp {
  private worker: Worker | null = null;
  private chargement: Promise<void> | null = null;
  private surProgression?: (c: Chargement) => void;
  private prochainId = 1;
  private enAttente = new Map<number, (m: MessagePhp) => void>();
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
      worker.onmessage = (event: MessageEvent<MessagePhp>) => {
        const m = event.data;
        if (m.type === 'progression') this.surProgression?.({ etape: m.etape, progression: m.progression });
        else if (m.type === 'pret') resoudre();
        else if (m.type === 'echec-chargement') {
          this.chargement = null;
          rejeter(new Error(m.message));
        } else if (m.type === 'bases') {
          set(CLE_BASES, m.bases).catch(() => {});
          this.surChangementBases?.();
        } else if (m.type === 'reponse' || m.type === 'resultat') {
          this.enAttente.get(m.id)?.(m);
          this.enAttente.delete(m.id);
        }
      };
      worker.onerror = (e) => {
        this.chargement = null;
        rejeter(new Error(e.message || 'Le moteur PHP ne répond plus.'));
      };
      worker.postMessage({ type: 'init', bases });
    });
  }

  private async demander<T extends MessagePhp>(message: Record<string, unknown>): Promise<T> {
    await this.charger();
    const id = this.prochainId++;
    return new Promise((resoudre) => {
      this.enAttente.set(id, (m) => resoudre(m as T));
      this.worker!.postMessage({ ...message, id });
    });
  }

  async requete(fichiers: Fichiers, methode: 'GET' | 'POST', url: string, corps?: string): Promise<ReponseHttp> {
    const m = await this.demander<Extract<MessagePhp, { type: 'reponse' }>>({ type: 'requete', fichiers, methode, url, corps });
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
    this.worker?.postMessage({ type: 'nouvelle-session' });
  }

  /** Coupe un script bloqué (boucle infinie) en redémarrant PHP. Les bases sont conservées. */
  redemarrer(): void {
    this.worker?.terminate();
    this.worker = null;
    this.chargement = null;
    for (const [id, resoudre] of this.enAttente) {
      resoudre({
        type: 'reponse',
        id,
        reponse: { statut: 0, typeContenu: 'text/plain', corps: '', erreurs: 'Script arrêté.', url: '' },
      });
    }
    this.enAttente.clear();
  }

  /** Supprime toutes les bases de données simulées. */
  async viderBases(): Promise<void> {
    await set(CLE_BASES, {});
    this.redemarrer();
    await this.charger();
    this.surChangementBases?.();
  }
}
