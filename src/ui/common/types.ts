/** Actions sur les fichiers, fournies par la page de dessin. */
export interface FileActions {
  newDoc(): void;
  open(): void;
  save(): void;
  importImage(): void;
  /** PNG, JPG, ou PSD (calques séparés, pour Photoshop, Procreate, Krita, Clip Studio…) */
  exportImage(type: 'png' | 'jpeg' | 'psd'): void;
  /** Publier le dessin dans le fil / un salon / une discussion (dessin libre seulement). */
  share?(): void;
  /** Time-lapse du dessin (seulement pour les dessins de la galerie). */
  timelapse?: { count(): Promise<number>; export(): Promise<void>; reset(): Promise<void> };
  /** Actions indisponibles ici (ex. dans une toile partagée : nouveau dessin, ouvrir un projet). */
  disabled?: ('newDoc' | 'open' | 'importImage' | 'save')[];
}
