import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';

// Après une nouvelle publication, un onglet resté ouvert réclame des fichiers qui n'existent plus.
// On recharge alors la page une fois pour récupérer la nouvelle version (sans boucle si l'échec persiste).
// Un téléchargement interrompu parce que l'élève quitte ou recharge la page n'est pas une erreur.
let depart = false;
window.addEventListener('beforeunload', () => {
  depart = true;
});
window.addEventListener('vite:preloadError', (e) => {
  if (depart || sessionStorage.getItem('codex-recharge')) return;
  sessionStorage.setItem('codex-recharge', '1');
  e.preventDefault();
  location.reload();
});
window.addEventListener('load', () => setTimeout(() => sessionStorage.removeItem('codex-recharge'), 10000));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
