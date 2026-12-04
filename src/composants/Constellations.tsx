import { useEffect, useRef } from 'react';

/** Une étoile : position dans le champ, profondeur (0,3 au fond, 1 devant), dérive et scintillement. */
interface Etoile {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  rayon: number;
  phase: number;
  couleur: string;
}

interface Filante {
  x: number;
  y: number;
  vx: number;
  vy: number;
  vie: number;
}

/** Quelques étoiles prennent les couleurs des trois parcours, éclaircies pour le fond de nuit. */
const COULEURS_ETOILES = ['#ece9f7', '#ece9f7', '#ece9f7', '#ece9f7', '#d9d4ec', '#7fa6f2', '#4fd0a6', '#a995f4'];
/** Marge autour de l'écran : les étoiles en sortent et y reviennent sans apparaître d'un coup. */
const MARGE = 80;

const hasard = (min: number, max: number) => min + Math.random() * (max - min);

/**
 * Fond de l'accueil : un ciel d'étoiles qui dérivent lentement et se relient en constellations.
 * Le pointeur attire les liens autour de lui, le défilement et la souris donnent de la profondeur
 * (les étoiles proches bougent plus que les lointaines), et une étoile filante passe de temps en temps.
 * Figé si le système demande moins d'animations ; en pause quand l'onglet est caché.
 */
export function Constellations() {
  const toile = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = toile.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let largeur = 0;
    let hauteur = 0;
    let etoiles: Etoile[] = [];
    let filante: Filante | null = null;
    let prochaineFilante = performance.now() + hasard(4000, 8000);
    // Pointeur : position visée et position lissée (la parallaxe suit en douceur).
    const pointeur = { x: -9999, y: -9999, actif: false };
    const decalage = { x: 0, y: 0, cibleX: 0, cibleY: 0 };
    let image = 0;
    let precedent = performance.now();

    function semer() {
      const nombre = Math.round(Math.min(170, Math.max(45, (largeur * hauteur) / 8500)));
      etoiles = Array.from({ length: nombre }, () => {
        const z = hasard(0.3, 1);
        return {
          x: hasard(-MARGE, largeur + MARGE),
          y: hasard(-MARGE, hauteur + MARGE),
          z,
          vx: hasard(-0.012, 0.012) * z,
          vy: hasard(-0.008, 0.008) * z,
          rayon: hasard(0.5, 1.25) + z * 0.6,
          phase: hasard(0, Math.PI * 2),
          couleur: COULEURS_ETOILES[Math.floor(Math.random() * COULEURS_ETOILES.length)],
        };
      });
    }

    function dimensionner() {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      largeur = window.innerWidth;
      hauteur = window.innerHeight;
      canvas!.width = Math.round(largeur * ratio);
      canvas!.height = Math.round(hauteur * ratio);
      ctx!.setTransform(ratio, 0, 0, ratio, 0, 0);
      semer();
    }

    /** Position affichée d'une étoile : dérive, parallaxe du pointeur et du défilement, bouclage aux bords. */
    function position(e: Etoile) {
      const champL = largeur + 2 * MARGE;
      const champH = hauteur + 2 * MARGE;
      const x = e.x + decalage.x * e.z * 22;
      const y = e.y + decalage.y * e.z * 22 - window.scrollY * e.z * 0.12;
      return {
        x: ((((x + MARGE) % champL) + champL) % champL) - MARGE,
        y: ((((y + MARGE) % champH) + champH) % champH) - MARGE,
      };
    }

    function dessiner(t: number, dt: number) {
      ctx!.clearRect(0, 0, largeur, hauteur);
      decalage.x += (decalage.cibleX - decalage.x) * Math.min(1, dt * 0.004);
      decalage.y += (decalage.cibleY - decalage.y) * Math.min(1, dt * 0.004);

      const points = etoiles.map((e) => {
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        return position(e);
      });

      // Liens entre étoiles voisines de même profondeur : les constellations.
      const portee = Math.min(130, Math.max(90, largeur / 11));
      ctx!.lineWidth = 0.7;
      for (let i = 0; i < etoiles.length; i++) {
        for (let j = i + 1; j < etoiles.length; j++) {
          if (Math.abs(etoiles[i].z - etoiles[j].z) > 0.3) continue;
          const dx = points[i].x - points[j].x;
          const dy = points[i].y - points[j].y;
          const d2 = dx * dx + dy * dy;
          if (d2 > portee * portee) continue;
          const force = (1 - Math.sqrt(d2) / portee) * 0.45 * Math.min(etoiles[i].z, etoiles[j].z);
          ctx!.strokeStyle = `rgba(190, 182, 222, ${force})`;
          ctx!.beginPath();
          ctx!.moveTo(points[i].x, points[i].y);
          ctx!.lineTo(points[j].x, points[j].y);
          ctx!.stroke();
        }
      }

      // Autour du pointeur, les étoiles proches se relient à lui.
      const rayonPointeur = 170;
      if (pointeur.actif) {
        for (let i = 0; i < etoiles.length; i++) {
          const dx = points[i].x - pointeur.x;
          const dy = points[i].y - pointeur.y;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d > rayonPointeur) continue;
          ctx!.strokeStyle = `rgba(118, 224, 74, ${(1 - d / rayonPointeur) * 0.35 * etoiles[i].z})`;
          ctx!.beginPath();
          ctx!.moveTo(points[i].x, points[i].y);
          ctx!.lineTo(pointeur.x, pointeur.y);
          ctx!.stroke();
        }
      }

      // Les étoiles, qui scintillent doucement.
      for (let i = 0; i < etoiles.length; i++) {
        const e = etoiles[i];
        const eclat = reduit ? 0.8 : 0.55 + 0.45 * Math.sin(t * 0.0012 * (0.6 + e.z) + e.phase);
        ctx!.globalAlpha = eclat * (0.35 + 0.65 * e.z);
        ctx!.fillStyle = e.couleur;
        ctx!.beginPath();
        ctx!.arc(points[i].x, points[i].y, e.rayon, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;

      // Une étoile filante, de temps en temps.
      if (!reduit) {
        if (!filante && t > prochaineFilante) {
          const angle = hasard(2.6, 2.9);
          const vitesse = hasard(0.9, 1.3);
          filante = { x: hasard(largeur * 0.35, largeur + 100), y: hasard(-40, hauteur * 0.35), vx: Math.cos(angle) * vitesse, vy: Math.sin(angle) * vitesse, vie: 0 };
        }
        if (filante) {
          filante.vie += dt;
          filante.x += filante.vx * dt;
          filante.y += filante.vy * dt;
          const opacite = Math.max(0, 1 - filante.vie / 1100);
          const queue = 150;
          const norme = Math.hypot(filante.vx, filante.vy);
          const fx = filante.x - (filante.vx / norme) * queue;
          const fy = filante.y - (filante.vy / norme) * queue;
          const degrade = ctx!.createLinearGradient(filante.x, filante.y, fx, fy);
          degrade.addColorStop(0, `rgba(255, 255, 255, ${0.9 * opacite})`);
          degrade.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx!.strokeStyle = degrade;
          ctx!.lineWidth = 1.4;
          ctx!.beginPath();
          ctx!.moveTo(filante.x, filante.y);
          ctx!.lineTo(fx, fy);
          ctx!.stroke();
          if (opacite <= 0) {
            filante = null;
            prochaineFilante = t + hasard(7000, 14000);
          }
        }
      }
    }

    function boucle(t: number) {
      const dt = Math.min(64, t - precedent);
      precedent = t;
      dessiner(t, dt);
      image = requestAnimationFrame(boucle);
    }

    function demarrer() {
      cancelAnimationFrame(image);
      if (reduit) {
        dessiner(performance.now(), 0);
        return;
      }
      precedent = performance.now();
      image = requestAnimationFrame(boucle);
    }

    const surVisibilite = () => (document.hidden ? cancelAnimationFrame(image) : demarrer());
    const surRedimension = () => {
      dimensionner();
      if (reduit) dessiner(performance.now(), 0);
    };
    const surPointeur = (e: PointerEvent) => {
      pointeur.x = e.clientX;
      pointeur.y = e.clientY;
      pointeur.actif = e.pointerType === 'mouse';
      decalage.cibleX = (e.clientX / largeur - 0.5) * 2;
      decalage.cibleY = (e.clientY / hauteur - 0.5) * 2;
    };
    const surSortie = () => {
      pointeur.actif = false;
    };

    dimensionner();
    demarrer();
    window.addEventListener('resize', surRedimension);
    document.addEventListener('visibilitychange', surVisibilite);
    if (!reduit) {
      window.addEventListener('pointermove', surPointeur, { passive: true });
      document.documentElement.addEventListener('pointerleave', surSortie);
    }
    return () => {
      cancelAnimationFrame(image);
      window.removeEventListener('resize', surRedimension);
      document.removeEventListener('visibilitychange', surVisibilite);
      window.removeEventListener('pointermove', surPointeur);
      document.documentElement.removeEventListener('pointerleave', surSortie);
    };
  }, []);

  return <canvas ref={toile} className="constellations" aria-hidden="true" />;
}
