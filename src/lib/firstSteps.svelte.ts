/**
 * Premiers pas de l'accueil : tant que les bulles du tutoriel ne sont pas terminées (ou passées),
 * les autres astuces de la page attendent, pour ne jamais s'afficher l'une sur l'autre.
 */
export const FIRST_STEPS_KEY = 'dt.firstSteps';

function seen(): boolean {
  try {
    return !!localStorage.getItem(FIRST_STEPS_KEY);
  } catch {
    // Stockage indisponible : le tutoriel ne s'affiche pas, rien à attendre
    return true;
  }
}

export const firstSteps = $state({ pending: !seen() });

export function finishFirstSteps() {
  firstSteps.pending = false;
  try {
    localStorage.setItem(FIRST_STEPS_KEY, '1');
  } catch {
    /* rien */
  }
}
