<?php
/**
 * Ligne de code : simulation d'un serveur MySQL.
 *
 * Un navigateur ne peut pas faire tourner un vrai serveur MySQL. On simule donc :
 *  - chaque base de données est un fichier SQLite dans /data/mysql ;
 *  - le SQL écrit « façon MySQL » est traduit à la volée (AUTO_INCREMENT, ENGINE=…, SHOW TABLES…) ;
 *  - les erreurs sont présentées exactement comme celles de MySQL (SQLSTATE, codes 1146, 1062…) ;
 *  - la connexion se fait comme avec XAMPP / Laragon : hôte localhost, utilisateur root, mot de passe vide.
 *
 * L'élève écrit du PDO classique :
 *     $pdo = new PDO('mysql:host=localhost;dbname=boutique;charset=utf8mb4', 'root', '');
 * La plateforme remplace « new PDO( » par « new \MySQL_Simule\PDO( » avant l'exécution.
 */

namespace MySQL_Simule;

const DOSSIER = '/data/mysql';
const UTILISATEUR = 'root';
const MOT_DE_PASSE = '';
const HOTES = ['localhost', '127.0.0.1', '::1', 'mysql', 'db'];
const PORT = '3306';
const VERSION_SERVEUR = '8.0.36 (simulation Ligne de code)';

function cheminBase(string $nom): string
{
    return DOSSIER . '/' . $nom . '.sqlite';
}

function baseExiste(string $nom): bool
{
    return nomValide($nom) && is_file(cheminBase($nom));
}

function nomValide(string $nom): bool
{
    return (bool) preg_match('/^[A-Za-z0-9_]{1,64}$/', $nom);
}

/** @return string[] */
function listerBases(): array
{
    $bases = [];
    foreach (glob(DOSSIER . '/*.sqlite') ?: [] as $fichier) {
        $bases[] = basename($fichier, '.sqlite');
    }
    sort($bases);
    return $bases;
}

function creerBase(string $nom): void
{
    if (!is_dir(DOSSIER)) {
        mkdir(DOSSIER, 0777, true);
    }
    // Un fichier vide est une base SQLite valide (et vide).
    touch(cheminBase($nom));
}

/* ------------------------------------------------------------------------- */
/*  Lecture du SQL                                                           */
/* ------------------------------------------------------------------------- */

final class Lexique
{
    /**
     * Réécrit les littéraux au format SQLite et retire les commentaires :
     *   'l\'été' → 'l''été'    "texte" → 'texte'    # commentaire → (supprimé)
     */
    public static function normaliser(string $sql): string
    {
        $sortie = '';
        $n = strlen($sql);
        $i = 0;
        while ($i < $n) {
            $c = $sql[$i];
            if ($c === "'" || $c === '"') {
                [$valeur, $i] = self::lireChaine($sql, $i, $c);
                $sortie .= "'" . str_replace("'", "''", $valeur) . "'";
                continue;
            }
            if ($c === '`') {
                $fin = strpos($sql, '`', $i + 1);
                $fin = $fin === false ? $n - 1 : $fin;
                $sortie .= substr($sql, $i, $fin - $i + 1);
                $i = $fin + 1;
                continue;
            }
            $commentaireLigne = $c === '#'
                || ($c === '-' && ($sql[$i + 1] ?? '') === '-' && ($i + 2 >= $n || ctype_space($sql[$i + 2])));
            if ($commentaireLigne) {
                $fin = strpos($sql, "\n", $i);
                $i = $fin === false ? $n : $fin;
                continue;
            }
            if ($c === '/' && ($sql[$i + 1] ?? '') === '*') {
                $fin = strpos($sql, '*/', $i + 2);
                $i = $fin === false ? $n : $fin + 2;
                $sortie .= ' ';
                continue;
            }
            $sortie .= $c;
            $i++;
        }
        return $sortie;
    }

    /** @return array{0: string, 1: int} valeur décodée et position après la chaîne */
    private static function lireChaine(string $sql, int $i, string $guillemet): array
    {
        static $echappements = ['0' => "\0", 'n' => "\n", 'r' => "\r", 't' => "\t", 'Z' => "\x1A", 'b' => "\x08"];
        $n = strlen($sql);
        $i++;
        $valeur = '';
        while ($i < $n) {
            $c = $sql[$i];
            if ($c === '\\' && $i + 1 < $n) {
                $suivant = $sql[$i + 1];
                $valeur .= $echappements[$suivant] ?? (($suivant === '%' || $suivant === '_') ? '\\' . $suivant : $suivant);
                $i += 2;
                continue;
            }
            if ($c === $guillemet) {
                if (($sql[$i + 1] ?? '') === $guillemet) {
                    $valeur .= $guillemet;
                    $i += 2;
                    continue;
                }
                return [$valeur, $i + 1];
            }
            $valeur .= $c;
            $i++;
        }
        return [$valeur, $n];
    }

    /**
     * Découpe du SQL déjà normalisé sur un séparateur, en ignorant ceux qui sont
     * dans des parenthèses, des chaînes ou des identifiants.
     * @return string[]
     */
    public static function decouper(string $sql, string $separateur): array
    {
        $parties = [];
        $courant = '';
        $profondeur = 0;
        $n = strlen($sql);
        for ($i = 0; $i < $n; $i++) {
            $c = $sql[$i];
            if ($c === "'") {
                $j = $i + 1;
                while ($j < $n) {
                    if ($sql[$j] === "'") {
                        if (($sql[$j + 1] ?? '') === "'") {
                            $j += 2;
                            continue;
                        }
                        break;
                    }
                    $j++;
                }
                $courant .= substr($sql, $i, $j - $i + 1);
                $i = $j;
                continue;
            }
            if ($c === '`') {
                $j = strpos($sql, '`', $i + 1);
                $j = $j === false ? $n - 1 : $j;
                $courant .= substr($sql, $i, $j - $i + 1);
                $i = $j;
                continue;
            }
            if ($c === '(') {
                $profondeur++;
            } elseif ($c === ')') {
                $profondeur--;
            } elseif ($c === $separateur && $profondeur === 0) {
                if (trim($courant) !== '') {
                    $parties[] = trim($courant);
                }
                $courant = '';
                continue;
            }
            $courant .= $c;
        }
        if (trim($courant) !== '') {
            $parties[] = trim($courant);
        }
        return $parties;
    }
}

/* ------------------------------------------------------------------------- */
/*  Traduction MySQL → SQLite                                                */
/* ------------------------------------------------------------------------- */

final class Traduction
{
    /**
     * @param string|null $sql requête SQLite à exécuter (null : rien à exécuter)
     * @param array<string|\Closure> $apres requêtes ou actions à lancer après la requête
     * @param \Closure|null $avant vérification ou action à lancer avant la requête
     */
    public function __construct(
        public ?string $sql,
        public array $apres = [],
        public ?\Closure $avant = null,
    ) {
    }
}

final class Traducteur
{
    private const ID = '`?([A-Za-z0-9_$]+)`?';

    /** Traduit UNE instruction déjà normalisée par Lexique::normaliser(). */
    public static function traduire(string $sql, PDO $cx): Traduction
    {
        $sql = rtrim(trim($sql), "; \t\n\r");
        $id = self::ID;
        if ($sql === '') {
            return new Traduction(null);
        }

        $exigerBase = function () use ($cx): void {
            if ($cx->baseCourante() === null) {
                throw Erreurs::creer('3D000', 1046, 'No database selected');
            }
        };
        $exigerTable = function (string $table) use ($cx, $exigerBase): \Closure {
            return function () use ($table, $cx, $exigerBase): void {
                $exigerBase();
                if (!$cx->tableExiste($table)) {
                    throw Erreurs::creer('42S02', 1146, "Table '{$cx->baseCourante()}.$table' doesn't exist");
                }
            };
        };

        // --- Bases de données ---------------------------------------------
        if (preg_match("/^CREATE\s+(?:DATABASE|SCHEMA)\s+(IF\s+NOT\s+EXISTS\s+)?$id/i", $sql, $m)) {
            $nom = $m[2];
            $siAbsente = $m[1] !== '';
            return new Traduction(null, [], function () use ($nom, $siAbsente): void {
                if (!nomValide($nom)) {
                    throw Erreurs::creer('42000', 1102, "Incorrect database name '$nom'");
                }
                if (baseExiste($nom)) {
                    if (!$siAbsente) {
                        throw Erreurs::creer('HY000', 1007, "Can't create database '$nom'; database exists");
                    }
                    return;
                }
                creerBase($nom);
            });
        }
        if (preg_match("/^DROP\s+(?:DATABASE|SCHEMA)\s+(IF\s+EXISTS\s+)?$id/i", $sql, $m)) {
            $nom = $m[2];
            $siPresente = $m[1] !== '';
            return new Traduction(null, [], function () use ($nom, $siPresente): void {
                if (!baseExiste($nom)) {
                    if (!$siPresente) {
                        throw Erreurs::creer('HY000', 1008, "Can't drop database '$nom'; database doesn't exist");
                    }
                    return;
                }
                unlink(cheminBase($nom));
            });
        }
        if (preg_match("/^USE\s+$id$/i", $sql, $m)) {
            $nom = $m[1];
            return new Traduction(null, [], function () use ($nom, $cx): void {
                if (!baseExiste($nom)) {
                    throw Erreurs::creer('42000', 1049, "Unknown database '$nom'");
                }
                if ($cx->baseCourante() !== $nom) {
                    throw Erreurs::creer('HY000', 0, "Simulation : USE ne peut pas changer la base d'une connexion déjà ouverte. "
                        . "Indique la base à la connexion : new PDO('mysql:host=localhost;dbname=$nom', 'root', '')");
                }
            });
        }
        if (preg_match('/^SHOW\s+(?:DATABASES|SCHEMAS)$/i', $sql)) {
            $lignes = array_map(fn (string $b) => "SELECT '$b' AS `Database`", listerBases());
            return new Traduction($lignes ? implode(' UNION ALL ', $lignes) : 'SELECT NULL AS `Database` WHERE 0');
        }

        // --- Introspection ------------------------------------------------
        if (preg_match('/^SHOW\s+(?:FULL\s+)?TABLES$/i', $sql)) {
            $colonne = 'Tables_in_' . ($cx->baseCourante() ?? '');
            return new Traduction(
                "SELECT name AS `$colonne` FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
                [],
                $exigerBase,
            );
        }
        if (preg_match("/^(?:DESCRIBE|DESC|EXPLAIN)\s+$id$/i", $sql, $m)
            || preg_match("/^SHOW\s+(?:FULL\s+)?(?:COLUMNS|FIELDS)\s+FROM\s+$id$/i", $sql, $m)) {
            return new Traduction(Structure::requeteDescription($m[1]), [], $exigerTable($m[1]));
        }
        if (preg_match("/^SHOW\s+CREATE\s+TABLE\s+$id$/i", $sql, $m)) {
            $t = $m[1];
            return new Traduction(
                "SELECT '$t' AS `Table`, sql AS `Create Table` FROM sqlite_master WHERE type = 'table' AND name = '$t'",
                [],
                $exigerTable($t),
            );
        }

        // --- Tables -------------------------------------------------------
        if (preg_match("/^CREATE\s+(TEMPORARY\s+)?TABLE\s+(IF\s+NOT\s+EXISTS\s+)?$id\s*\((.*)\)([^)]*)$/is", $sql, $m)) {
            $traduction = self::creerTable($m[1] !== '', $m[2] !== '', $m[3], $m[4]);
            $traduction->avant = $exigerBase;
            return $traduction;
        }
        if (preg_match("/^ALTER\s+TABLE\s+$id\s+(.*)$/is", $sql, $m)) {
            $traduction = self::modifierTable($m[1], trim($m[2]));
            $traduction->avant = $exigerTable($m[1]);
            return $traduction;
        }
        if (preg_match("/^TRUNCATE\s+(?:TABLE\s+)?$id$/i", $sql, $m)) {
            $t = $m[1];
            return new Traduction("DELETE FROM `$t`", [function () use ($cx, $t): void {
                if ($cx->tableExiste('sqlite_sequence')) {
                    $cx->executerInterne("DELETE FROM sqlite_sequence WHERE name = '$t'");
                }
            }], $exigerTable($t));
        }

        // --- Réglages de session : sans effet dans la simulation ----------------
        if (preg_match('/^SET\s+FOREIGN_KEY_CHECKS\s*=\s*([01])$/i', $sql, $m)) {
            return new Traduction('PRAGMA foreign_keys = ' . ($m[1] === '1' ? 'ON' : 'OFF'));
        }
        if (preg_match('/^(SET\s+(NAMES|CHARACTER\s+SET|CHARSET|SESSION|GLOBAL|time_zone|sql_mode|AUTOCOMMIT|@@)|LOCK\s+TABLES|UNLOCK\s+TABLES)\b/i', $sql)) {
            return new Traduction(null);
        }
        if (preg_match('/^START\s+TRANSACTION$/i', $sql)) {
            return new Traduction('BEGIN');
        }

        // --- Écriture de données ------------------------------------------
        $sql = preg_replace('/^INSERT\s+IGNORE\b/i', 'INSERT OR IGNORE', $sql);
        if (preg_match('/\bON\s+DUPLICATE\s+KEY\s+UPDATE\b/i', $sql, $m, PREG_OFFSET_CAPTURE)) {
            $position = $m[0][1];
            $suite = substr($sql, $position + strlen($m[0][0]));
            $suite = preg_replace('/\bVALUES\s*\(\s*(`?\w+`?)\s*\)/i', 'excluded.$1', $suite);
            $sql = substr($sql, 0, $position) . 'ON CONFLICT DO UPDATE SET' . $suite;
        }
        return new Traduction($sql);
    }

    private static function creerTable(bool $temporaire, bool $siAbsente, string $table, string $corps): Traduction
    {
        $definitions = [];
        $apres = [];
        $auto = null;
        $clePrimaire = null;
        foreach (Lexique::decouper($corps, ',') as $partie) {
            if (preg_match('/^PRIMARY\s+KEY\s*(?:`?\w+`?\s*)?\((.*)\)$/is', $partie, $m)) {
                $clePrimaire = $m[1];
            } elseif (preg_match('/^UNIQUE\s+(?:KEY|INDEX)?\s*(?:`?\w+`?)?\s*\((.*)\)$/is', $partie, $m)) {
                $definitions[] = 'UNIQUE (' . self::colonnesIndex($m[1]) . ')';
            } elseif (preg_match('/^(?:KEY|INDEX)\s*(`?\w+`?)?\s*\((.*)\)$/is', $partie, $m)) {
                $nom = trim($m[1] ?: 'idx', '`');
                $apres[] = "CREATE INDEX IF NOT EXISTS `{$table}_$nom` ON `$table` (" . self::colonnesIndex($m[2]) . ')';
            } elseif (preg_match('/^(?:FULLTEXT|SPATIAL)\b/i', $partie)) {
                continue;
            } elseif (preg_match('/^(?:CONSTRAINT\s+`?\w+`?\s+)?(?:FOREIGN\s+KEY|CHECK|UNIQUE)\b/i', $partie)) {
                $definitions[] = preg_replace('/^(CONSTRAINT\s+`?\w+`?\s+)?FOREIGN\s+KEY\s+`?\w+`?\s*\(/i', '$1FOREIGN KEY (', $partie);
            } else {
                $definitions[] = self::colonne($partie, $auto);
            }
        }
        if ($clePrimaire !== null) {
            $colonnes = array_map(fn (string $c) => trim($c, " `\t\n"), explode(',', $clePrimaire));
            $dejaPortee = $auto !== null && count($colonnes) === 1 && $colonnes[0] === $auto;
            if (!$dejaPortee) {
                $definitions[] = 'PRIMARY KEY (' . self::colonnesIndex($clePrimaire) . ')';
            }
        }
        $sql = 'CREATE ' . ($temporaire ? 'TEMPORARY ' : '') . 'TABLE ' . ($siAbsente ? 'IF NOT EXISTS ' : '')
            . "`$table` (\n  " . implode(",\n  ", $definitions) . "\n)";
        return new Traduction($sql, $apres);
    }

    /** Traduit la définition d'une colonne MySQL en colonne SQLite. */
    private static function colonne(string $definition, ?string &$auto): string
    {
        if (!preg_match('/^(`[^`]+`|[A-Za-z0-9_$]+)\s+(.*)$/s', trim($definition), $m)) {
            return $definition;
        }
        [$nom, $suite] = [$m[1], $m[2]];
        $nomNu = trim($nom, '`');
        $suite = preg_replace(
            [
                '/\b(?:UNSIGNED|ZEROFILL|SIGNED)\b/i',
                "/\bCOMMENT\s+'(?:[^']|'')*'/i",
                '/\b(?:CHARACTER\s+SET|CHARSET)\s+\w+/i',
                '/\bCOLLATE\s+\w+/i',
                '/\bON\s+UPDATE\s+CURRENT_TIMESTAMP(?:\s*\(\s*\d*\s*\))?/i',
                '/\bDEFAULT\s+(?:NOW|CURRENT_TIMESTAMP)\s*\(\s*\d*\s*\)/i',
                '/\b(?:AFTER\s+`?\w+`?|FIRST)\s*$/i',
            ],
            ['', '', '', '', '', 'DEFAULT CURRENT_TIMESTAMP', ''],
            $suite,
        );
        if (preg_match('/\bAUTO_INCREMENT\b/i', $suite)) {
            $auto = $nomNu;
            return "$nom INTEGER PRIMARY KEY AUTOINCREMENT";
        }
        if (preg_match('/^(ENUM|SET)\s*\((.*?)\)(.*)$/is', $suite, $e)) {
            $suite = 'TEXT' . $e[3];
            if (strtoupper($e[1]) === 'ENUM') {
                $suite .= " CONSTRAINT `enum_$nomNu` CHECK ($nom IN ({$e[2]}))";
            }
        }
        return $nom . ' ' . trim(preg_replace('/\s+/', ' ', $suite));
    }

    private static function colonnesIndex(string $colonnes): string
    {
        return preg_replace('/\(\s*\d+\s*\)/', '', $colonnes);
    }

    private static function modifierTable(string $table, string $action): Traduction
    {
        $nonGere = fn () => Erreurs::creer(
            '42000',
            1235,
            "Simulation : cette forme d'ALTER TABLE n'est pas prise en charge (MODIFY, CHANGE, DROP INDEX…). "
            . 'Tu peux ajouter (ADD), supprimer (DROP) ou renommer (RENAME) une colonne.',
        );
        if (preg_match('/^ADD\s+(UNIQUE\s+)?(?:INDEX|KEY)\s*(`?\w+`?)?\s*\((.*)\)$/is', $action, $m)) {
            $nom = trim($m[2] ?: 'idx', '`');
            $unique = $m[1] !== '' ? 'UNIQUE ' : '';
            return new Traduction("CREATE {$unique}INDEX `{$table}_$nom` ON `$table` (" . self::colonnesIndex($m[3]) . ')');
        }
        if (preg_match('/^ADD\s+(?:CONSTRAINT|PRIMARY|FOREIGN|UNIQUE|FULLTEXT)\b/i', $action)
            || preg_match('/^(?:MODIFY|CHANGE|ALTER)\b/i', $action)
            || preg_match('/^DROP\s+(?:INDEX|KEY|PRIMARY|FOREIGN|CONSTRAINT)\b/i', $action)) {
            throw $nonGere();
        }
        if (preg_match('/^ADD\s+(?:COLUMN\s+)?(.*)$/is', $action, $m)) {
            $auto = null;
            return new Traduction("ALTER TABLE `$table` ADD COLUMN " . self::colonne($m[1], $auto));
        }
        if (preg_match('/^DROP\s+(?:COLUMN\s+)?(`?\w+`?)$/i', $action, $m)) {
            return new Traduction("ALTER TABLE `$table` DROP COLUMN {$m[1]}");
        }
        if (preg_match('/^RENAME\s+COLUMN\s+(`?\w+`?)\s+TO\s+(`?\w+`?)$/i', $action, $m)) {
            return new Traduction("ALTER TABLE `$table` RENAME COLUMN {$m[1]} TO {$m[2]}");
        }
        if (preg_match('/^RENAME\s+(?:TO\s+|AS\s+)?(`?\w+`?)$/i', $action, $m)) {
            return new Traduction("ALTER TABLE `$table` RENAME TO {$m[1]}");
        }
        throw $nonGere();
    }
}

final class Structure
{
    /** Équivalent de DESCRIBE `table` à partir des métadonnées SQLite. */
    public static function requeteDescription(string $table): string
    {
        return "SELECT name AS `Field`, type AS `Type`,
                CASE WHEN \"notnull\" = 1 OR pk > 0 THEN 'NO' ELSE 'YES' END AS `Null`,
                CASE WHEN pk > 0 THEN 'PRI' ELSE '' END AS `Key`,
                dflt_value AS `Default`,
                CASE WHEN pk > 0 AND (SELECT sql FROM sqlite_master WHERE type = 'table' AND name = '$table') LIKE '%AUTOINCREMENT%'
                     THEN 'auto_increment' ELSE '' END AS `Extra`
            FROM pragma_table_info('$table')";
    }
}

/* ------------------------------------------------------------------------- */
/*  Fonctions SQL propres à MySQL                                            */
/* ------------------------------------------------------------------------- */

final class Fonctions
{
    public static function enregistrer(\PDO $pdo): void
    {
        $format = static function (?string $date, string $formatMysql): ?string {
            if ($date === null) {
                return null;
            }
            $t = strtotime($date);
            if ($t === false) {
                return null;
            }
            $correspondances = [
                '%Y' => 'Y', '%y' => 'y', '%m' => 'm', '%c' => 'n', '%d' => 'd', '%e' => 'j', '%H' => 'H',
                '%k' => 'G', '%h' => 'h', '%i' => 'i', '%s' => 's', '%S' => 's', '%p' => 'A', '%W' => 'l',
                '%a' => 'D', '%M' => 'F', '%b' => 'M', '%j' => 'z', '%T' => 'H:i:s', '%%' => '%',
            ];
            $resultat = '';
            foreach (preg_split('/(%.)/', $formatMysql, -1, PREG_SPLIT_DELIM_CAPTURE) as $morceau) {
                $resultat .= isset($correspondances[$morceau]) ? date($correspondances[$morceau], $t) : $morceau;
            }
            return $resultat;
        };
        $partieDate = static fn (string $f) => static fn (?string $d) => $d === null || strtotime($d) === false ? null : (int) date($f, strtotime($d));

        $fonctions = [
            ['NOW', static fn () => date('Y-m-d H:i:s'), 0],
            ['SYSDATE', static fn () => date('Y-m-d H:i:s'), 0],
            ['CURDATE', static fn () => date('Y-m-d'), 0],
            ['CURTIME', static fn () => date('H:i:s'), 0],
            ['UNIX_TIMESTAMP', static fn (?string $d = null) => $d === null ? time() : strtotime($d), -1],
            ['FROM_UNIXTIME', static fn ($t) => $t === null ? null : date('Y-m-d H:i:s', (int) $t), 1],
            ['YEAR', $partieDate('Y'), 1],
            ['MONTH', $partieDate('n'), 1],
            ['DAY', $partieDate('j'), 1],
            ['DAYOFMONTH', $partieDate('j'), 1],
            ['HOUR', $partieDate('G'), 1],
            ['MINUTE', static fn (?string $d) => $d === null ? null : (int) date('i', strtotime($d)), 1],
            ['SECOND', static fn (?string $d) => $d === null ? null : (int) date('s', strtotime($d)), 1],
            ['DATE_FORMAT', $format, 2],
            ['DATEDIFF', static fn ($a, $b) => $a === null || $b === null ? null
                : (int) round((strtotime(substr($a, 0, 10)) - strtotime(substr($b, 0, 10))) / 86400), 2],
            ['CONCAT', static fn (...$v) => in_array(null, $v, true) ? null : implode('', $v), -1],
            ['CONCAT_WS', static fn ($sep, ...$v) => implode((string) $sep, array_filter($v, fn ($x) => $x !== null)), -1],
            ['UCASE', static fn ($s) => $s === null ? null : mb_strtoupper($s), 1],
            ['LCASE', static fn ($s) => $s === null ? null : mb_strtolower($s), 1],
            ['CHAR_LENGTH', static fn ($s) => $s === null ? null : mb_strlen($s), 1],
            ['RAND', static fn () => mt_rand() / mt_getrandmax(), 0],
            ['FLOOR', static fn ($x) => $x === null ? null : (int) floor((float) $x), 1],
            ['CEIL', static fn ($x) => $x === null ? null : (int) ceil((float) $x), 1],
            ['CEILING', static fn ($x) => $x === null ? null : (int) ceil((float) $x), 1],
            ['POW', static fn ($x, $y) => $x === null || $y === null ? null : ((float) $x) ** ((float) $y), 2],
            ['POWER', static fn ($x, $y) => $x === null || $y === null ? null : ((float) $x) ** ((float) $y), 2],
            ['SQRT', static fn ($x) => $x === null ? null : sqrt((float) $x), 1],
            ['GREATEST', static fn (...$v) => in_array(null, $v, true) ? null : max($v), -1],
            ['LEAST', static fn (...$v) => in_array(null, $v, true) ? null : min($v), -1],
            ['MD5', static fn ($s) => $s === null ? null : md5((string) $s), 1],
            ['SHA1', static fn ($s) => $s === null ? null : sha1((string) $s), 1],
            ['SHA2', static fn ($s, $n) => $s === null ? null : hash('sha' . ((int) $n ?: 256), (string) $s), 2],
            ['UUID', static fn () => sprintf('%04x%04x-%04x-%04x-%04x-%04x%04x%04x', mt_rand(0, 0xffff), mt_rand(0, 0xffff),
                mt_rand(0, 0xffff), mt_rand(0, 0x0fff) | 0x4000, mt_rand(0, 0x3fff) | 0x8000, mt_rand(0, 0xffff),
                mt_rand(0, 0xffff), mt_rand(0, 0xffff)), 0],
        ];
        foreach ($fonctions as [$nom, $fonction, $arite]) {
            try {
                $pdo->sqliteCreateFunction($nom, $fonction, $arite);
            } catch (\Throwable) {
                // Fonction indisponible : la requête échouera avec une erreur claire.
            }
        }
    }
}

/* ------------------------------------------------------------------------- */
/*  Erreurs au format MySQL                                                  */
/* ------------------------------------------------------------------------- */

final class Erreurs
{
    private const LIBELLES = [
        '42S02' => 'Base table or view not found',
        '42S22' => 'Column not found',
        '42S01' => 'Base table or view already exists',
        '42S21' => 'Column already exists',
        '23000' => 'Integrity constraint violation',
        '42000' => 'Syntax error or access violation',
        '21S01' => 'Insert value list does not match column list',
        '3D000' => 'Invalid catalog name',
        '01000' => 'Warning',
        'HY000' => 'General error',
    ];

    /** @var \WeakMap<\PDOException, true>|null */
    private static ?\WeakMap $creees = null;

    public static function creer(string $etat, int $code, string $texte, ?\Throwable $precedente = null): \PDOException
    {
        $libelle = self::LIBELLES[$etat] ?? 'General error';
        $e = new \PDOException("SQLSTATE[$etat]: $libelle: $code $texte", 0, $precedente);
        return self::finaliser($e, $etat, [$etat, $code, $texte]);
    }

    /** Erreur de connexion : le format MySQL est « SQLSTATE[HY000] [1045] … ». */
    public static function connexion(int $code, string $texte): \PDOException
    {
        $e = new \PDOException("SQLSTATE[HY000] [$code] $texte");
        return self::finaliser($e, 'HY000', ['HY000', $code, $texte]);
    }

    /** Transforme une erreur SQLite en erreur au format MySQL. */
    public static function convertir(\PDOException $e, ?string $base): \PDOException
    {
        self::$creees ??= new \WeakMap();
        if (isset(self::$creees[$e])) {
            return $e;
        }
        $brut = (string) ($e->errorInfo[2] ?? $e->getMessage());
        if (($e->errorInfo[0] ?? '') === 'HY093' || str_starts_with($e->getMessage(), 'SQLSTATE[HY093]')) {
            return self::finaliser($e, 'HY093', $e->errorInfo ?? ['HY093', 0, $brut]);
        }
        $b = $base ?? '';
        $regles = [
            '/no such table: (?:\w+\.)?(\S+)/' => fn ($m) => $base === null
                ? ['3D000', 1046, 'No database selected']
                : ['42S02', 1146, "Table '$b.{$m[1]}' doesn't exist"],
            '/no such column: (\S+)/' => fn ($m) => ['42S22', 1054, "Unknown column '{$m[1]}' in 'field list'"],
            '/UNIQUE constraint failed: (\S+?)\.(\S+)/' => fn ($m) => ['23000', 1062, "Duplicate entry for key '{$m[1]}.{$m[2]}'"],
            '/NOT NULL constraint failed: \S+?\.(\S+)/' => fn ($m) => ['23000', 1048, "Column '{$m[1]}' cannot be null"],
            '/FOREIGN KEY constraint failed/' => fn () => ['23000', 1452, 'Cannot add or update a child row: a foreign key constraint fails'],
            '/CHECK constraint failed: enum_(\w+)/' => fn ($m) => ['01000', 1265, "Data truncated for column '{$m[1]}' at row 1"],
            '/CHECK constraint failed: (.*)/' => fn ($m) => ['HY000', 3819, "Check constraint '{$m[1]}' is violated."],
            '/table `?(\w+)`? already exists/' => fn ($m) => ['42S01', 1050, "Table '{$m[1]}' already exists"],
            '/duplicate column name: (\S+)/' => fn ($m) => ['42S21', 1060, "Duplicate column name '{$m[1]}'"],
            '/(?:\d+ values for \d+ columns|has \d+ columns but \d+ values were supplied)/' => fn () => ['21S01', 1136, "Column count doesn't match value count at row 1"],
            '/no such function: (\w+)/' => fn ($m) => ['42000', 1305, "FUNCTION $b.{$m[1]} does not exist"],
            '/near "(.*?)": syntax error/s' => fn ($m) => ['42000', 1064, "You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near '{$m[1]}' at line 1"],
            '/incomplete input/' => fn () => ['42000', 1064, "You have an error in your SQL syntax; check the manual that corresponds to your MySQL server version for the right syntax to use near '' at line 1"],
        ];
        foreach ($regles as $motif => $fabrique) {
            if (preg_match($motif, $brut, $m)) {
                [$etat, $code, $texte] = $fabrique($m);
                return self::creer($etat, $code, $texte, $e);
            }
        }
        return self::creer('HY000', 1105, $brut, $e);
    }

    /**
     * Donne au code, au fichier et à la trace de l'exception les valeurs qu'aurait
     * données un vrai PDO : l'erreur pointe vers la ligne de l'élève, pas vers ce fichier.
     */
    private static function finaliser(\PDOException $e, string $etat, array $info): \PDOException
    {
        self::$creees ??= new \WeakMap();
        self::$creees[$e] = true;
        $e->errorInfo = $info;
        (new \ReflectionProperty(\Exception::class, 'code'))->setValue($e, $etat);
        $trace = array_values(array_filter($e->getTrace(), fn ($f) => ($f['file'] ?? '') !== __FILE__));
        if (isset($trace[0]['file'])) {
            (new \ReflectionProperty(\Exception::class, 'file'))->setValue($e, $trace[0]['file']);
            (new \ReflectionProperty(\Exception::class, 'line'))->setValue($e, $trace[0]['line'] ?? 0);
        }
        (new \ReflectionProperty(\Exception::class, 'trace'))->setValue($e, $trace);
        return $e;
    }
}

/* ------------------------------------------------------------------------- */
/*  Connexion et requêtes                                                    */
/* ------------------------------------------------------------------------- */

class Requete extends \PDOStatement
{
    /** @var array<string|\Closure> */
    public array $apres = [];
    private PDO $cx;
    private ?array $parametres = null;
    /** @var array<int|string, array{0: mixed, 1: int}> */
    private array $liaisons = [];

    protected function __construct(PDO $cx)
    {
        $this->cx = $cx;
    }

    public function bindValue(int|string $param, mixed $value, int $type = \PDO::PARAM_STR): bool
    {
        $this->liaisons[$param] = [$value, $type];
        return parent::bindValue($param, $value, $type);
    }

    public function bindParam(int|string $param, mixed &$var, int $type = \PDO::PARAM_STR, int $maxLength = 0, mixed $driverOptions = null): bool
    {
        $this->liaisons[$param] = [&$var, $type];
        return parent::bindParam($param, $var, $type, $maxLength, $driverOptions);
    }

    public function execute(?array $params = null): bool
    {
        $this->parametres = $params;
        try {
            $ok = parent::execute($params);
        } catch (\PDOException $e) {
            throw Erreurs::convertir($e, $this->cx->baseCourante());
        }
        foreach ($this->apres as $action) {
            $this->cx->executerInterne($action);
        }
        return $ok;
    }

    /** MySQL renvoie le nombre de lignes d'un SELECT, SQLite non : on le calcule. */
    public function rowCount(): int
    {
        if (!preg_match('/^\s*(SELECT|WITH)\b/i', $this->queryString)) {
            return parent::rowCount();
        }
        return $this->cx->compterLignes($this->queryString, $this->parametres, $this->liaisons);
    }
}

class PDO extends \PDO
{
    private ?string $base = null;
    private bool $simule = false;

    public function __construct(string $dsn, ?string $username = null, #[\SensitiveParameter] ?string $password = null, ?array $options = null)
    {
        if (!preg_match('/^mysql:/i', $dsn)) {
            parent::__construct($dsn, $username, $password, $options);
            return;
        }
        $p = [];
        foreach (explode(';', substr($dsn, 6)) as $morceau) {
            if (str_contains($morceau, '=')) {
                [$cle, $valeur] = explode('=', $morceau, 2);
                $p[strtolower(trim($cle))] = trim($valeur);
            }
        }
        $hote = strtolower($p['host'] ?? 'localhost');
        if (!in_array($hote, HOTES, true)) {
            throw Erreurs::connexion(2002, "php_network_getaddresses: getaddrinfo for $hote failed: Name or service not known");
        }
        if (isset($p['port']) && $p['port'] !== PORT) {
            throw Erreurs::connexion(2002, 'Connection refused');
        }
        if ($username !== UTILISATEUR || ($password ?? '') !== MOT_DE_PASSE) {
            $avecMotDePasse = ($password ?? '') !== '' ? 'YES' : 'NO';
            throw Erreurs::connexion(1045, "Access denied for user '" . ($username ?? '') . "'@'localhost' (using password: $avecMotDePasse)");
        }
        $base = $p['dbname'] ?? null;
        if ($base !== null && $base !== '' && !baseExiste($base)) {
            throw Erreurs::connexion(1049, "Unknown database '$base'");
        }
        $this->base = ($base === null || $base === '') ? null : $base;

        $optionsSqlite = [];
        foreach ($options ?? [] as $cle => $valeur) {
            if (!self::attributIgnore((int) $cle)) {
                $optionsSqlite[$cle] = $valeur;
            }
        }
        parent::__construct('sqlite:' . ($this->base === null ? ':memory:' : cheminBase($this->base)), null, null, $optionsSqlite);
        $this->simule = true;
        parent::setAttribute(\PDO::ATTR_STATEMENT_CLASS, [Requete::class, [$this]]);
        parent::exec('PRAGMA foreign_keys = ON');
        parent::exec('PRAGMA journal_mode = MEMORY');
        Fonctions::enregistrer($this);
    }

    private static function attributIgnore(int $attribut): bool
    {
        // Options propres à MySQL (MYSQL_ATTR_*, ≥ 1000) ou sans objet dans la simulation.
        return $attribut >= 1000
            || $attribut === \PDO::ATTR_EMULATE_PREPARES
            || $attribut === \PDO::ATTR_PERSISTENT
            || $attribut === \PDO::ATTR_STATEMENT_CLASS;
    }

    public function baseCourante(): ?string
    {
        return $this->base;
    }

    public function setAttribute(int $attribute, mixed $value): bool
    {
        if ($this->simule && self::attributIgnore($attribute)) {
            return true;
        }
        return parent::setAttribute($attribute, $value);
    }

    public function getAttribute(int $attribute): mixed
    {
        if ($this->simule) {
            return match ($attribute) {
                \PDO::ATTR_DRIVER_NAME => 'mysql',
                \PDO::ATTR_SERVER_VERSION => VERSION_SERVEUR,
                \PDO::ATTR_EMULATE_PREPARES => true,
                default => parent::getAttribute($attribute),
            };
        }
        return parent::getAttribute($attribute);
    }

    public function quote(string $string, int $type = \PDO::PARAM_STR): string|false
    {
        if (!$this->simule) {
            return parent::quote($string, $type);
        }
        // Échappement façon MySQL (antislashs) : il sera relu par Lexique::normaliser().
        return "'" . strtr($string, ['\\' => '\\\\', "'" => "\\'", '"' => '\\"', "\0" => '\\0', "\n" => '\\n', "\r" => '\\r', "\x1A" => '\\Z']) . "'";
    }

    public function prepare(string $query, array $options = []): \PDOStatement|false
    {
        if (!$this->simule) {
            return parent::prepare($query, $options);
        }
        return $this->preparerNormalise(Lexique::normaliser($query), $options);
    }

    /** @internal Prépare une instruction déjà normalisée. */
    public function preparerNormalise(string $sql, array $options = []): \PDOStatement|false
    {
        $t = Traducteur::traduire($sql, $this);
        if ($t->avant) {
            ($t->avant)();
        }
        try {
            $requete = parent::prepare($t->sql ?? 'SELECT 1 WHERE 0', $options);
        } catch (\PDOException $e) {
            throw Erreurs::convertir($e, $this->base);
        }
        if ($requete instanceof Requete) {
            $requete->apres = $t->apres;
        }
        return $requete;
    }

    public function query(string $query, ?int $fetchMode = null, mixed ...$fetchModeArgs): \PDOStatement|false
    {
        if (!$this->simule) {
            return $fetchMode === null ? parent::query($query) : parent::query($query, $fetchMode, ...$fetchModeArgs);
        }
        $t = Traducteur::traduire(Lexique::normaliser($query), $this);
        if ($t->avant) {
            ($t->avant)();
        }
        try {
            $sql = $t->sql ?? 'SELECT 1 WHERE 0';
            $requete = $fetchMode === null ? parent::query($sql) : parent::query($sql, $fetchMode, ...$fetchModeArgs);
        } catch (\PDOException $e) {
            throw Erreurs::convertir($e, $this->base);
        }
        foreach ($t->apres as $action) {
            $this->executerInterne($action);
        }
        return $requete;
    }

    public function exec(string $statement): int|false
    {
        if (!$this->simule) {
            return parent::exec($statement);
        }
        $affectees = 0;
        foreach (Lexique::decouper(Lexique::normaliser($statement), ';') as $instruction) {
            $t = Traducteur::traduire($instruction, $this);
            if ($t->avant) {
                ($t->avant)();
            }
            if ($t->sql !== null) {
                try {
                    $affectees = parent::exec($t->sql);
                } catch (\PDOException $e) {
                    throw Erreurs::convertir($e, $this->base);
                }
            }
            foreach ($t->apres as $action) {
                $this->executerInterne($action);
            }
        }
        return $affectees;
    }

    /** @internal */
    public function executerInterne(string|\Closure $action): void
    {
        if ($action instanceof \Closure) {
            $action();
            return;
        }
        try {
            parent::exec($action);
        } catch (\PDOException $e) {
            throw Erreurs::convertir($e, $this->base);
        }
    }

    /** @internal */
    public function tableExiste(string $table): bool
    {
        $r = parent::query('SELECT 1 FROM sqlite_master WHERE type = \'table\' AND name = ' . parent::quote($table));
        return $r !== false && $r->fetchColumn() !== false;
    }

    /** @internal Requête SQLite brute (sans traduction), pour le panneau d'administration. */
    public function interne(string $sql): array
    {
        $r = parent::query($sql);
        return $r === false ? [] : $r->fetchAll(\PDO::FETCH_ASSOC);
    }

    /** @internal */
    public function compterLignes(string $sql, ?array $parametres, array $liaisons): int
    {
        $requete = parent::prepare("SELECT COUNT(*) FROM ($sql)");
        if ($requete === false) {
            return 0;
        }
        foreach ($liaisons as $param => [$valeur, $type]) {
            $requete->bindValue($param, $valeur, $type);
        }
        $requete->execute($parametres);
        return (int) $requete->fetchColumn();
    }
}

/* ------------------------------------------------------------------------- */
/*  Panneau « Base de données » de la plateforme (façon phpMyAdmin)          */
/* ------------------------------------------------------------------------- */

function panneauApercu(int $limiteLignes = 200): array
{
    $bases = [];
    foreach (listerBases() as $nom) {
        $cx = new PDO("mysql:host=localhost;dbname=$nom", UTILISATEUR, MOT_DE_PASSE);
        $tables = [];
        foreach ($cx->interne("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name") as $t) {
            $table = $t['name'];
            $tables[] = [
                'nom' => $table,
                'colonnes' => $cx->interne(Structure::requeteDescription($table)),
                'total' => (int) ($cx->interne("SELECT COUNT(*) AS n FROM `$table`")[0]['n'] ?? 0),
                'lignes' => $cx->interne("SELECT * FROM `$table` LIMIT $limiteLignes"),
            ];
        }
        $bases[] = ['nom' => $nom, 'tables' => $tables];
    }
    return $bases;
}

/** Exécute un script SQL (plusieurs instructions possibles) comme la console de phpMyAdmin. */
function panneauSql(?string $base, string $script): array
{
    $resultats = [];
    try {
        $cx = new PDO('mysql:host=localhost' . ($base ? ";dbname=$base" : ''), UTILISATEUR, MOT_DE_PASSE);
    } catch (\PDOException $e) {
        return ['base' => null, 'resultats' => [['sql' => '', 'erreur' => $e->getMessage()]]];
    }
    foreach (Lexique::decouper(Lexique::normaliser($script), ';') as $instruction) {
        $resultat = ['sql' => $instruction, 'colonnes' => [], 'lignes' => [], 'affectees' => null, 'erreur' => null];
        try {
            if (preg_match('/^USE\s+`?(\w+)`?$/i', trim($instruction), $m)) {
                if (!baseExiste($m[1])) {
                    throw Erreurs::creer('42000', 1049, "Unknown database '{$m[1]}'");
                }
                $base = $m[1];
                $cx = new PDO("mysql:host=localhost;dbname=$base", UTILISATEUR, MOT_DE_PASSE);
                $resultat['affectees'] = 0;
            } else {
                $requete = $cx->preparerNormalise($instruction);
                $requete->execute();
                if ($requete->columnCount() > 0) {
                    $resultat['lignes'] = $requete->fetchAll(\PDO::FETCH_ASSOC);
                    for ($i = 0; $i < $requete->columnCount(); $i++) {
                        $resultat['colonnes'][] = $requete->getColumnMeta($i)['name'] ?? "col$i";
                    }
                } else {
                    $resultat['affectees'] = $requete->rowCount();
                }
            }
        } catch (\Throwable $e) {
            $resultat['erreur'] = $e->getMessage();
            $resultats[] = $resultat;
            break;
        }
        $resultats[] = $resultat;
    }
    return ['base' => $base, 'resultats' => $resultats];
}
