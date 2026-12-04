import { useCallback, useEffect, useState, type KeyboardEvent } from 'react';
import type { BaseApercu, MoteurPhp, ResultatInstruction } from '../runtimes/php/moteur-php';
import { useEtatMemorise } from '../stockage';
import { BoutonConfirme } from './Commun';

/** Panneau « Base de données » : le serveur MySQL simulé, façon phpMyAdmin. */

function Valeur({ valeur }: { valeur: unknown }) {
  if (valeur === null || valeur === undefined) return <span className="valeur-null">NULL</span>;
  return <>{String(valeur)}</>;
}

function GrilleDonnees({ colonnes, lignes }: { colonnes: string[]; lignes: Record<string, unknown>[] }) {
  return (
    <div className="grille-donnees">
      <table>
        <thead>
          <tr>
            {colonnes.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map((ligne, i) => (
            <tr key={i}>
              {colonnes.map((c) => (
                <td key={c} title={ligne[c] === null ? 'NULL' : String(ligne[c])}>
                  <Valeur valeur={ligne[c]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IconeBase() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <ellipse cx="8" cy="3.5" rx="6" ry="2.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M2 3.5v9c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-9M2 8c0 1.4 2.7 2.5 6 2.5S14 9.4 14 8" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function ResultatSql({ r }: { r: ResultatInstruction }) {
  return (
    <div className="resultat-sql">
      {r.sql && <code>{r.sql}</code>}
      {r.erreur ? (
        <p className="resultat-sql__erreur">{r.erreur}</p>
      ) : r.colonnes.length > 0 ? (
        r.lignes.length > 0 ? (
          <GrilleDonnees colonnes={r.colonnes} lignes={r.lignes} />
        ) : (
          <p className="resultat-sql__info">Aucune ligne.</p>
        )
      ) : (
        <p className="resultat-sql__info">
          OK{r.affectees ? `, ${r.affectees} ligne${r.affectees > 1 ? 's' : ''} affectée${r.affectees > 1 ? 's' : ''}` : ''}.
        </p>
      )}
    </div>
  );
}

export function PanneauBases({ moteur, version, pret }: { moteur: MoteurPhp; version: number; pret: boolean }) {
  const [bases, setBases] = useState<BaseApercu[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [selection, setSelection] = useState<{ base: string; table: string } | null>(null);
  const [vue, setVue] = useState<'contenu' | 'structure'>('contenu');
  const [sql, setSql] = useEtatMemorise('bac-a-sable/php/sql', 'SHOW DATABASES;');
  const [baseSql, setBaseSql] = useState('');
  const [resultats, setResultats] = useState<ResultatInstruction[] | null>(null);
  const [execution, setExecution] = useState(false);

  const rafraichir = useCallback(async () => {
    try {
      setBases(await moteur.apercuBases());
      setErreur(null);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e));
    }
  }, [moteur]);

  useEffect(() => {
    if (pret) rafraichir();
  }, [rafraichir, version, pret]);

  useEffect(() => {
    if (!bases) return;
    if (baseSql && !bases.some((b) => b.nom === baseSql)) setBaseSql('');
    if (selection && !bases.some((b) => b.nom === selection.base && b.tables.some((t) => t.nom === selection.table))) {
      setSelection(null);
    }
    if (!selection) {
      const premiere = bases.find((b) => b.tables.length > 0);
      if (premiere) setSelection({ base: premiere.nom, table: premiere.tables[0].nom });
    }
  }, [bases, baseSql, selection]);

  const table = selection ? bases?.find((b) => b.nom === selection.base)?.tables.find((t) => t.nom === selection.table) : undefined;

  async function lancerSql() {
    if (!sql.trim() || execution) return;
    setExecution(true);
    try {
      const r = await moteur.executerSql(baseSql || null, sql);
      setResultats(r.resultats);
      if (r.base) setBaseSql(r.base);
      await rafraichir();
    } catch (e) {
      setResultats([{ sql: '', colonnes: [], lignes: [], affectees: null, erreur: e instanceof Error ? e.message : String(e) }]);
    } finally {
      setExecution(false);
    }
  }

  function raccourci(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      lancerSql();
    }
  }

  return (
    <div className="bdd">
      <nav className="bdd__arbre" aria-label="Bases de données">
        <h2>Serveur MySQL simulé</h2>
        {erreur && <p className="resultat-sql__erreur">{erreur}</p>}
        {bases && bases.length === 0 && <p className="bdd__aucune">Aucune base pour l'instant.</p>}
        <ul>
          {bases?.map((b) => (
            <li key={b.nom} className="bdd__base">
              <span className="bdd__base-nom">
                <IconeBase />
                {b.nom}
              </span>
              <ul>
                {b.tables.length === 0 && <li className="bdd__aucune">Aucune table</li>}
                {b.tables.map((t) => (
                  <li key={t.nom}>
                    <button
                      type="button"
                      className="bdd__table"
                      aria-current={selection?.base === b.nom && selection.table === t.nom ? 'true' : undefined}
                      onClick={() => setSelection({ base: b.nom, table: t.nom })}
                    >
                      {t.nom}
                      <small>{t.total}</small>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </nav>

      <div className="bdd__vue">
        {table && selection ? (
          <>
            <div className="bdd__vue-entete">
              <h2>
                {selection.base}.{table.nom}
              </h2>
              <span className="etat-moteur">
                {table.total} ligne{table.total > 1 ? 's' : ''}
                {table.total > table.lignes.length ? ` (${table.lignes.length} affichées)` : ''}
              </span>
              <div className="bascule" role="tablist" aria-label="Vue de la table">
                <button type="button" role="tab" aria-selected={vue === 'contenu'} onClick={() => setVue('contenu')}>
                  Contenu
                </button>
                <button type="button" role="tab" aria-selected={vue === 'structure'} onClick={() => setVue('structure')}>
                  Structure
                </button>
              </div>
            </div>
            {vue === 'contenu' ? (
              table.lignes.length > 0 ? (
                <GrilleDonnees colonnes={table.colonnes.map((c) => c.Field)} lignes={table.lignes} />
              ) : (
                <p className="bdd__vide">La table est vide. Ajoutez des lignes avec INSERT INTO, depuis votre code ou la console SQL.</p>
              )
            ) : (
              <GrilleDonnees
                colonnes={['Field', 'Type', 'Null', 'Key', 'Default', 'Extra']}
                lignes={table.colonnes as unknown as Record<string, unknown>[]}
              />
            )}
          </>
        ) : (
          <div className="bdd__vide">
            <p>
              Ce panneau affiche vos bases de données, comme phpMyAdmin. Créez-en une depuis votre code PHP (<code>CREATE DATABASE</code>) ou
              avec la console SQL ci-dessous.
            </p>
            <p>
              Pour vous connecter en PHP : hôte <code>localhost</code>, utilisateur <code>root</code>, mot de passe vide. Ce sont les
              réglages par défaut de XAMPP et de Laragon.
            </p>
          </div>
        )}
      </div>

      <div className="bdd__sql">
        <div className="bdd__sql-entete">
          <label htmlFor="console-sql">Console SQL</label>
          <select value={baseSql} onChange={(e) => setBaseSql(e.target.value)} aria-label="Base utilisée">
            <option value="">Aucune base sélectionnée</option>
            {bases?.map((b) => (
              <option key={b.nom} value={b.nom}>
                {b.nom}
              </option>
            ))}
          </select>
        </div>
        <textarea
          id="console-sql"
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          onKeyDown={raccourci}
          spellCheck={false}
          placeholder="SELECT * FROM messages;"
        />
        <div className="bdd__sql-actions">
          <button type="button" className="bouton" onClick={lancerSql} disabled={execution || !pret}>
            Exécuter le SQL <kbd>Ctrl+Entrée</kbd>
          </button>
          <BoutonConfirme
            libelle="Supprimer toutes les bases"
            confirmation="Tout supprimer ?"
            desactive={!pret}
            surConfirmer={async () => {
              setResultats(null);
              setSelection(null);
              await moteur.viderBases();
              await rafraichir();
            }}
          />
        </div>
        {resultats?.map((r, i) => (
          <ResultatSql key={i} r={r} />
        ))}
      </div>
    </div>
  );
}
