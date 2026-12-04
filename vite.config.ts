import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

// SharedArrayBuffer (utilisé pour que input() / scanf() attendent la saisie de l'élève)
// exige l'« isolation cross-origin ». Ces en-têtes sont repris dans public/_headers
// pour l'hébergement (Cloudflare Pages / Netlify).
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

export default defineConfig({
  // GitHub Pages publie le site dans un sous-dossier (/codex_/) : voir .github/workflows/deploy.yml.
  base: process.env.CODEX_BASE ?? '/',
  plugins: [react(), retirerExtensionIntl(), wasmPhpCommeUrl()],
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
