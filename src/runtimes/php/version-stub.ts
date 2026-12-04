// Remplace les versions de PHP non publiées (voir vite.config.ts). Seule PHP 8.4 est incluse.
const absente = async (): Promise<never> => {
  throw new Error("Cette version de PHP n'est pas incluse dans Ligne de code (seule PHP 8.4 l'est).");
};

export const getPHPLoaderModule = absente;
export const getIntlExtensionPath = absente;
export const jspi = async () => false;
