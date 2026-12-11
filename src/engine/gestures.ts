/** Ce que fait une tape à plusieurs doigts sur la toile. */
export type GestureAction = 'undo' | 'redo' | 'hideUi' | 'none';

export interface Gestures {
  tap2: GestureAction;
  tap3: GestureAction;
  tap4: GestureAction;
  /** Appui long du doigt sur la toile : pipette */
  longPress: boolean;
}

export const DEFAULT_GESTURES: Gestures = { tap2: 'undo', tap3: 'redo', tap4: 'none', longPress: true };
