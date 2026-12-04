import { defineConfig, runnerImport, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// SharedArrayBuffer (utilisé pour que input() / scanf() attendent la saisie de l'élève)
// exige l'« isolation cross-origin ». Ces en-têtes sont repris dans public/_headers
// pour l'hébergement (Cloudflare, Netlify).
const isolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
};

// @php-wasm/web embarque toutes les versions de PHP (5.2 → 8.5). On ne garde que la 8.4 :
// les autres sont remplacées par un module vide pour ne pas publier ~300 Mo de fichiers.
const phpVersionsNonUtilisees = ['5-2', '7-4', '8-0', '8-1', '8-2', '8-3', '8-5'];
const stubVersionPhp = fileURLToPath(new URL('./src/runtimes/php/version-stub.ts', import.meta.url));

// L'extension PHP « intl » (icu.dat = 30 Mo, intl.so) n'est jamais chargée : on la remplace
// par un module vide, sinon le fichier dépasserait la limite de 25 Mo des hébergeurs gratuits.
function retirerExtensionIntl(): Plugin {
  const id = '\0php-intl-vide';
  return {
    name: 'retirer-extension-intl',
    enforce: 'pre',
    resolveId(source) {
      if (/icu\.dat$/.test(source) || /intl\.so(\?url)?$/.test(source)) return id;
      return null;
    },
    load(loadedId) {
      return loadedId === id ? 'export default "";' : null;
    },
  };
}

// php-wasm écrit `import fichier from './php_8_4.wasm'` et attend une URL.
// Vite 8 traite les .wasm comme des modules : on force l'import « ?url ».
function wasmPhpCommeUrl(): Plugin {
  return {
    name: 'wasm-php-comme-url',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!source.endsWith('.wasm') || !importer?.includes('@php-wasm')) return null;
      const resolu = await this.resolve(source, importer, { ...options, skipSelf: true });
      return resolu ? `${resolu.id}?url` : null;
    },
  };
}

// L'accueil, la table des matières et le tableau de bord n'ont besoin que du plan des cours (chapitres, titres,
// nombre d'étapes), pas du texte des leçons ni des vérificateurs. « virtual:plans-des-cours » le leur donne :
// - à la construction, le contenu (src/cours/contenu.ts) est exécuté ici, et seul le plan, en JSON, va dans le site ;
//   le contenu d'un parcours n'est téléchargé qu'à l'ouverture d'une de ses pages (chargerCours, src/cours/index.ts) ;
// - en développement, le plan est calculé dans le navigateur et suit chaque modification des leçons.
function plansDesCours(): Plugin {
  const id = 'virtual:plans-des-cours';
  const idResolu = `\0${id}`;
  const racine = fileURLToPath(new URL('.', import.meta.url));
  const contenu = fileURLToPath(new URL('./src/cours/contenu.ts', import.meta.url));
  let construction = true;
  return {
    name: 'plans-des-cours',
    configResolved(config) {
      construction = config.command === 'build';
    },
    resolveId(source) {
      return source === id ? idResolu : null;
    },
    async load(chargeId) {
      if (chargeId !== idResolu) return null;
      if (!construction) return "export { PLANS as default } from '/src/cours/contenu.ts';";
      const { module, dependencies } = await runnerImport<{ PLANS: unknown }>(contenu, { root: racine, logLevel: 'error' });
      for (const fichier of [contenu, ...dependencies]) this.addWatchFile(fichier);
      return `export default ${JSON.stringify(module.PLANS)};`;
    },
  };
}

export default defineConfig({
  // Publication dans un sous-dossier (GitHub Pages…) : CODEX_BASE=/nom-du-dossier/ npm run build.
  base: process.env.CODEX_BASE ?? '/',
  plugins: [react(), retirerExtensionIntl(), wasmPhpCommeUrl(), plansDesCours()],
  resolve: {
    alias: phpVersionsNonUtilisees.map((v) => ({
      find: new RegExp(`^@php-wasm/web-${v}$`),
      replacement: stubVersionPhp,
    })),
  },
  assetsInclude: [/\.wasm$/, /\.dat$/, /\.so$/, /\.la$/],
  optimizeDeps: {
    exclude: ['@php-wasm/web', '@php-wasm/universal', '@php-wasm/web-8-4'],
    // Dépendance CommonJS de php-wasm : elle doit être convertie par Vite en mode développement.
    include: ['@php-wasm/universal > ini'],
  },
  worker: { format: 'es', plugins: () => [retirerExtensionIntl(), wasmPhpCommeUrl()] },
  server: { headers: isolationHeaders },
  preview: { headers: isolationHeaders },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 },
});
