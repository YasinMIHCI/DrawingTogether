/**
 * Options « atelier » communes aux trois interfaces (mobile, Krita, Paint) :
 * image de référence flottante et fenêtres (taille de la toile, bordure, time-lapse, aide).
 */
export type StudioDialog = 'canvasSize' | 'imageSize' | 'selectModify' | 'grid' | 'border' | 'timelapse' | 'help' | 'where';

export const studio = $state<{ dialog: StudioDialog | null; reference: string | null; referenceOpen: boolean; uiHidden: boolean }>({
  dialog: null,
  /** Interface tactile masquée (tape à 4 doigts, comme le plein écran de Procreate) */
  uiHidden: false,
  /** Adresse (blob:) de l'image de référence ; elle reste tant que la page est ouverte. */
  reference: null,
  referenceOpen: false,
});

export function openDialog(d: StudioDialog): void {
  studio.dialog = d;
}

export function toggleReference(): void {
  studio.referenceOpen = !studio.referenceOpen;
}

export function setReference(blob: Blob): void {
  if (studio.reference) URL.revokeObjectURL(studio.reference);
  studio.reference = URL.createObjectURL(blob);
  studio.referenceOpen = true;
}
