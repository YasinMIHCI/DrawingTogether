import { DEFAULT_GESTURES, type Gestures } from '../engine/gestures';
import type { UiStyle } from './device';

/**
 * « Tu viens de quelle appli ? » : réglages de départ pour se sentir chez soi.
 * Nos raccourcis par défaut suivent Photoshop ; chaque profil ne note que ce qui change.
 * Raccourcis jamais utilisés : ceux que le navigateur garde pour lui (Ctrl+N, Ctrl+T, Ctrl+W, Ctrl+Maj+N…).
 */
export type OriginApp = 'procreate' | 'ibis' | 'clip' | 'krita' | 'photoshop' | 'medibang' | 'sai' | 'none';

export interface OriginProfile {
  id: OriginApp;
  /** Nom de l'appli (marque : non traduit) ; null = « aucune », traduit dans l'interface. */
  name: string | null;
  /** Appli surtout utilisée sur tablette, au doigt et au stylet */
  touch: boolean;
  /** Interface proposée sur ordinateur (sur tablette et téléphone : l'interface tactile) */
  desktopUi: Exclude<UiStyle, 'mobile'>;
  /** Raccourcis différents des nôtres : id de commande → touches ([] = aucune) */
  keys: Record<string, string[]>;
  gestures: Gestures;
}

const TOUCH: Gestures = { ...DEFAULT_GESTURES };

export const ORIGINS: OriginProfile[] = [
  {
    id: 'procreate', name: 'Procreate', touch: true, desktopUi: 'paint',
    // Procreate au clavier : B pinceau, E gomme, S estompe (ici : outil de transformation = V, comme Procreate)
    keys: {},
    // Tape à 4 doigts : plein écran ; toucher-maintenir : pipette
    gestures: { ...TOUCH, tap4: 'hideUi' },
  },
  { id: 'ibis', name: 'ibis Paint', touch: true, desktopUi: 'paint', keys: {}, gestures: { ...TOUCH } },
  {
    id: 'clip', name: 'Clip Studio Paint', touch: false, desktopUi: 'krita',
    // P stylo et B pinceau, K déplacer un calque
    keys: { 'tool.brush': ['B', 'P'], 'tool.transform': ['V', 'K'] },
    gestures: { ...TOUCH },
  },
  {
    id: 'krita', name: 'Krita', touch: false, desktopUi: 'krita',
    keys: {
      'tool.fill': ['F'],
      'tool.gradient': ['G'],
      'tool.eyedropper': ['P'],
      'tool.transform': ['T'],
      'tool.text': [],
      'tool.select': ['Mod+R'],
      'view.flip': ['M'],
      'view.100': ['1'],
      'view.fit': ['2'],
      'view.zoomIn': ['=', '+'],
      'view.zoomOut': ['-'],
    },
    gestures: { ...TOUCH },
  },
  {
    id: 'photoshop', name: 'Photoshop', touch: false, desktopUi: 'krita',
    // L = lasso, Ctrl+Maj+X = Fluidité ; H (outil Main) et R (rotation de la vue) ne font rien de surprenant
    keys: { 'tool.select': ['M', 'L'], 'tool.liquify': ['Mod+Shift+X'], 'view.flip': [], 'view.reference': [] },
    gestures: { ...TOUCH },
  },
  { id: 'medibang', name: 'MediBang Paint', touch: true, desktopUi: 'krita', keys: {}, gestures: { ...TOUCH } },
  // PaintTool SAI : H retourne la vue, comme ici
  { id: 'sai', name: 'PaintTool SAI', touch: false, desktopUi: 'krita', keys: {}, gestures: { ...TOUCH } },
  { id: 'none', name: null, touch: true, desktopUi: 'paint', keys: {}, gestures: { ...TOUCH } },
];

export function originProfile(id: OriginApp | null | undefined): OriginProfile | null {
  return ORIGINS.find((o) => o.id === id) ?? null;
}

/** Touches d'une commande : réglage de l'utilisateur, sinon celui de son appli d'origine, sinon le nôtre. */
export function resolveKeys(id: string, defaults: string[] | undefined, custom: Record<string, string[]>, origin: OriginApp | null): string[] {
  return custom[id] ?? originProfile(origin)?.keys[id] ?? defaults ?? [];
}
