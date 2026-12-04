import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { enregistrerNom, LONGUEUR_MAX, verifierNom } from '../profil';
import { NOM_SITE } from './Commun';

/** Formulaire du nom d'utilisateur, utilisé à la première visite et dans le tableau de bord. */
export function FormulaireNom({
  initial = '',
  libelleBouton,
  surFin,
  autoFocus = false,
}: {
  initial?: string;
  libelleBouton: string;
  surFin?: () => void;
  autoFocus?: boolean;
}) {
  const id = useId();
  const [nom, setNom] = useState(initial);
  const [erreur, setErreur] = useState<string | null>(null);

  function valider(e: FormEvent) {
    e.preventDefault();
    const probleme = verifierNom(nom);
    setErreur(probleme);
    if (probleme) return;
    enregistrerNom(nom);
    surFin?.();
  }

  return (
    <form className="formulaire-nom" onSubmit={valider} noValidate>
      <label htmlFor={id}>Nom d'utilisateur</label>
      <div className="formulaire-nom__ligne">
        <input
          id={id}
          value={nom}
          onChange={(e) => setNom(e.target.value)}
          maxLength={LONGUEUR_MAX + 10}
          autoComplete="off"
          spellCheck={false}
          autoFocus={autoFocus}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={erreur ? `${id}-erreur` : undefined}
        />
        <button type="submit" className="bouton bouton--succes">
          {libelleBouton}
        </button>
      </div>
      {erreur && (
        <p id={`${id}-erreur`} className="formulaire-nom__erreur" role="alert">
          {erreur}
        </p>
      )}
    </form>
  );
}

/** Première visite : on demande un nom d'utilisateur avant d'entrer sur le site. */
export function Bienvenue() {
  const dialogue = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialogue.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={dialogue}
      className="bienvenue"
      aria-labelledby="bienvenue-titre"
      // Le nom est demandé : Échap ne ferme pas la fenêtre.
      onCancel={(e) => e.preventDefault()}
    >
      <h2 id="bienvenue-titre">Bienvenue sur {NOM_SITE}</h2>
      <p>Pour commencer, choisissez un nom d'utilisateur.</p>
      <FormulaireNom libelleBouton="Commencer" autoFocus />
      <p className="bienvenue__note">
        Pas de compte ni de mot de passe : ce nom reste dans ce navigateur, avec votre progression. Il n'est envoyé nulle part.
      </p>
    </dialog>
  );
}
