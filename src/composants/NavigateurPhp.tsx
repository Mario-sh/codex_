import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Fichiers, ReponseHttp } from '../runtimes/php/moteur-php';

/**
 * Faux navigateur : affiche la page produite par PHP dans une iframe isolée.
 * Un petit script injecté intercepte les liens et les formulaires et renvoie
 * la navigation au serveur PHP simulé.
 */

const SCRIPT_INTERCEPTION = `(function () {
  function envoyer(m) { m.__ligneDeCode = true; parent.postMessage(m, '*'); }
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || e.defaultPrevented) return;
    var href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#' || /^(javascript|mailto|tel):/i.test(href)) return;
    e.preventDefault();
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) && !/^https?:\\/\\/localhost(?=[\\/:?#]|$)/i.test(href)) {
      envoyer({ type: 'externe', url: href });
      return;
    }
    envoyer({ type: 'naviguer', methode: 'GET', url: href.replace(/^https?:\\/\\/localhost(:\\d+)?/i, '') || '/' });
  }, true);
  document.addEventListener('submit', function (e) {
    var f = e.target;
    if (!f || e.defaultPrevented) return;
    e.preventDefault();
    var donnees = e.submitter ? new FormData(f, e.submitter) : new FormData(f);
    var champs = [];
    donnees.forEach(function (v, k) { champs.push([k, typeof v === 'string' ? v : v.name]); });
    var methode = (f.getAttribute('method') || 'GET').toUpperCase() === 'POST' ? 'POST' : 'GET';
    envoyer({ type: 'naviguer', methode: methode, url: f.getAttribute('action') || '', champs: champs, formulaire: true });
  }, true);
})();`;

type MessageApercu =
  | { __ligneDeCode: true; type: 'externe'; url: string }
  | { __ligneDeCode: true; type: 'naviguer'; methode: 'GET' | 'POST'; url: string; champs?: [string, string][]; formulaire?: boolean };

function echapper(texte: string): string {
  return texte.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
}

function cheminFichier(href: string, urlCourante: string): string | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) return null;
  try {
    return new URL(href, `http://localhost${urlCourante}`).pathname.replace(/^\/+/, '');
  } catch {
    return null;
  }
}

/** Prépare le HTML pour l'iframe : feuilles de style et scripts du projet intégrés, interception ajoutée. */
function construireDocument(reponse: ReponseHttp, fichiers: Fichiers): string {
  if (!/html/i.test(reponse.typeContenu)) {
    return `<!doctype html><meta charset="utf-8"><pre style="margin:16px;font:14px/1.5 ui-monospace,Consolas,monospace;white-space:pre-wrap">${echapper(reponse.corps)}</pre>`;
  }
  let html = reponse.corps;
  html = html.replace(/<link\b[^>]*>/gi, (balise) => {
    if (!/rel\s*=\s*["']?stylesheet/i.test(balise)) return balise;
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(balise)?.[1];
    const chemin = href ? cheminFichier(href, reponse.url) : null;
    return chemin !== null && fichiers[chemin] !== undefined ? `<style>${fichiers[chemin]}</style>` : balise;
  });
  html = html.replace(/<script\b([^>]*)\bsrc\s*=\s*["']([^"']+)["']([^>]*)>\s*<\/script>/gi, (balise, _avant, src: string) => {
    const chemin = cheminFichier(src, reponse.url);
    return chemin !== null && fichiers[chemin] !== undefined
      ? `<script>${fichiers[chemin].replace(/<\/script/gi, '<\\/script')}</script>`
      : balise;
  });
  const script = `<script>${SCRIPT_INTERCEPTION}</script>`;
  const tete = /<head\b[^>]*>/i.exec(html);
  if (tete) return html.slice(0, tete.index + tete[0].length) + script + html.slice(tete.index + tete[0].length);
  return script + html;
}

interface Props {
  reponse: ReponseHttp | null;
  url: string;
  chargement: boolean;
  fichiers: Fichiers;
  peutReculer: boolean;
  surNaviguer: (methode: 'GET' | 'POST', url: string, corps?: string) => void;
  surReculer: () => void;
  surRecharger: () => void;
}

export function NavigateurPhp({ reponse, url, chargement, fichiers, peutReculer, surNaviguer, surReculer, surRecharger }: Props) {
  const cadre = useRef<HTMLIFrameElement>(null);
  const [adresse, setAdresse] = useState(url.replace(/^\//, ''));
  const [erreursOuvertes, setErreursOuvertes] = useState(true);

  useEffect(() => setAdresse(url.replace(/^\//, '')), [url]);

  const rappels = useRef({ surNaviguer, url });
  rappels.current = { surNaviguer, url };

  useEffect(() => {
    function recevoir(e: MessageEvent) {
      if (e.source !== cadre.current?.contentWindow) return;
      const m = e.data as MessageApercu;
      if (!m || m.__ligneDeCode !== true) return;
      if (m.type === 'externe') {
        window.open(m.url, '_blank', 'noopener,noreferrer');
        return;
      }
      const base = `http://localhost${rappels.current.url}`;
      let cible: URL;
      try {
        cible = new URL(m.url || '', base);
      } catch {
        return;
      }
      const champs = new URLSearchParams(m.champs ?? []);
      if (m.methode === 'GET') {
        if (m.formulaire) cible.search = champs.toString();
        rappels.current.surNaviguer('GET', cible.pathname + cible.search);
      } else {
        rappels.current.surNaviguer('POST', cible.pathname + cible.search, champs.toString());
      }
    }
    window.addEventListener('message', recevoir);
    return () => window.removeEventListener('message', recevoir);
  }, []);

  const documentHtml = useMemo(() => (reponse ? construireDocument(reponse, fichiers) : ''), [reponse, fichiers]);

  function allerA(e: FormEvent) {
    e.preventDefault();
    surNaviguer('GET', `/${adresse.trim().replace(/^\/+/, '')}`);
  }

  const erreurs = reponse?.erreurs.trim() ?? '';

  return (
    <div className="navigateur">
      <div className="navigateur__barre">
        <button type="button" className="icone-bouton" onClick={surReculer} disabled={!peutReculer || chargement} aria-label="Page précédente">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M12 4 6 10l6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <button type="button" className="icone-bouton" onClick={surRecharger} disabled={chargement} aria-label="Recharger la page">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M16 10a6 6 0 1 1-1.8-4.3M16 3v4h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <form onSubmit={allerA}>
          <label className="navigateur__adresse">
            <span>localhost/</span>
            <input
              value={adresse}
              onChange={(e) => setAdresse(e.target.value)}
              aria-label="Adresse de la page"
              spellCheck={false}
              autoComplete="off"
            />
          </label>
        </form>
      </div>

      {reponse ? (
        <iframe
          ref={cadre}
          title="Aperçu de votre site"
          // allow-forms : sans lui, le navigateur bloque l'envoi des formulaires avant même l'événement « submit »
          // que le script injecté intercepte. L'envoi est ensuite détourné vers le serveur PHP simulé.
          sandbox="allow-scripts allow-forms allow-modals"
          srcDoc={documentHtml}
        />
      ) : (
        <div className="navigateur__vide">
          <p>{chargement ? 'Chargement de la page…' : 'Cliquez sur « Exécuter » pour afficher votre site.'}</p>
        </div>
      )}

      {erreurs && (
        <>
          <div className="navigateur__statut">
            <span>Messages de PHP</span>
            <button type="button" className="bouton bouton--discret" onClick={() => setErreursOuvertes((o) => !o)} aria-expanded={erreursOuvertes}>
              {erreursOuvertes ? 'Masquer' : 'Afficher'}
            </button>
          </div>
          {erreursOuvertes && <pre className="navigateur__erreurs">{erreurs}</pre>}
        </>
      )}
      {reponse && (
        <div className="navigateur__statut" aria-live="polite">
          {chargement ? 'Chargement…' : `Réponse HTTP ${reponse.statut}`}
        </div>
      )}
    </div>
  );
}
