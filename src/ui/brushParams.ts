import type { BrushSettings } from '../engine/brush/settings';
import { TIP_VARIANTS } from '../engine/brush/tips';
import { BLEND_MODES } from '../engine/layers';
import type { Key } from '../lib/i18n/i18n.svelte';

/** Réglage d'un pinceau affiché sous forme de curseur. */
export interface BrushSlider {
  kind: 'slider';
  key: keyof BrushSettings;
  label: Key;
  min: number;
  max: number;
  step: number;
  /** Afficher en pourcentage */
  pct?: boolean;
  /** Réglage utile seulement dans certains cas */
  when?: (s: BrushSettings) => boolean;
}

/** Choix dans une liste ; le libellé de chaque valeur est la clé `${prefix}${valeur}`. */
export interface BrushSelect {
  kind: 'select';
  key: keyof BrushSettings;
  label: Key;
  options: readonly string[];
  prefix: string;
  when?: (s: BrushSettings) => boolean;
}

export interface BrushToggle {
  kind: 'toggle';
  key: keyof BrushSettings;
  label: Key;
  when?: (s: BrushSettings) => boolean;
}

export type BrushControl = BrushSlider | BrushSelect | BrushToggle;

export interface BrushSection {
  id: 'tip' | 'paint' | 'dynamics' | 'scatter' | 'color' | 'texture' | 'stabilizer';
  label: Key;
  controls: BrushControl[];
}

const smudgeLike = (s: BrushSettings) => s.mode === 'smudge' || s.mode === 'blur' || s.mode === 'clone';
const painting = (s: BrushSettings) => s.mode === 'paint' || s.mode === 'sketch';
const stamps = (s: BrushSettings) => s.mode !== 'sketch';

const slider = (key: keyof BrushSettings, label: Key, min: number, max: number, step: number, more: Partial<BrushSlider> = {}): BrushSlider =>
  ({ kind: 'slider', key, label, min, max, step, ...more });
const pct = (key: keyof BrushSettings, label: Key, min = 0, max = 1, more: Partial<BrushSlider> = {}): BrushSlider =>
  slider(key, label, min, max, 0.01, { pct: true, ...more });
const toggle = (key: keyof BrushSettings, label: Key, when?: BrushToggle['when']): BrushToggle => ({ kind: 'toggle', key, label, when });
const select = (key: keyof BrushSettings, label: Key, options: readonly string[], prefix: string, when?: BrushSelect['when']): BrushSelect =>
  ({ kind: 'select', key, label, options, prefix, when });

export const TIP_KINDS = Object.keys(TIP_VARIANTS);
export const BRUSH_MODES = ['paint', 'erase', 'smudge', 'blur', 'sketch', 'clone'] as const;

/**
 * Tous les réglages d'un pinceau, par section (comme l'éditeur de pinceaux de Krita) :
 * la même liste sert à l'interface de bureau et à celle du téléphone.
 */
export const BRUSH_SECTIONS: BrushSection[] = [
  {
    id: 'tip',
    label: 'bsec.tip',
    controls: [
      select('tip', 'brush.tip', TIP_KINDS, 'tip.', stamps),
      pct('hardness', 'brush.hardness', 0, 1, { when: stamps }),
      pct('roundness', 'brush.roundness', 0.05, 1, { when: stamps }),
      slider('angle', 'brush.angle', 0, 180, 1, { when: stamps }),
      select('angleMode', 'brush.angleMode', ['fixed', 'direction', 'random', 'tilt'], 'angleMode.', stamps),
      slider('angleJitter', 'brush.angleJitter', 0, 360, 1, { when: stamps }),
      pct('spacing', 'brush.spacing', 0.02, 2),
      toggle('flip', 'brush.flip', stamps),
      toggle('aliased', 'brush.aliased', (s) => s.mode === 'paint' || s.mode === 'erase'),
      slider('lineWidth', 'brush.lineWidth', 0.5, 8, 0.5, { when: (s) => s.mode === 'sketch' }),
    ],
  },
  {
    id: 'paint',
    label: 'bsec.paint',
    controls: [
      select('mode', 'brush.mode', BRUSH_MODES, 'mode.'),
      select('blend', 'brush.blend', BLEND_MODES, 'blend.', painting),
      pct('flow', 'brush.flow', 0.01, 1),
      toggle('buildUp', 'brush.buildUp', painting),
      pct('strength', 'brush.strength', 0.05, 1, { when: (s) => s.mode === 'smudge' || s.mode === 'blur' }),
      pct('pickup', 'brush.pickup', 0, 1, { when: (s) => s.mode === 'smudge' }),
      pct('colorMix', 'brush.colorMix', 0, 1, { when: (s) => s.mode === 'smudge' }),
    ],
  },
  {
    id: 'dynamics',
    label: 'bsec.dynamics',
    controls: [
      toggle('pressureSize', 'brush.pressureSize'),
      pct('minSize', 'brush.minSize', 0, 1, { when: (s) => s.pressureSize }),
      toggle('pressureOpacity', 'brush.pressureOpacity'),
      pct('tiltSize', 'brush.tiltSize'),
      pct('tiltOpacity', 'brush.tiltOpacity'),
      pct('speedSize', 'brush.speedSize', -1, 1),
      pct('speedOpacity', 'brush.speedOpacity', -1, 1),
      slider('fade', 'brush.fade', 0, 80, 1),
      toggle('fadeSize', 'brush.fadeSize', (s) => s.fade > 0),
      slider('taperIn', 'brush.taperIn', 0, 15, 0.5),
      slider('taperOut', 'brush.taperOut', 0, 15, 0.5),
      toggle('taperPen', 'brush.taperPen', (s) => s.taperIn > 0 || s.taperOut > 0),
    ],
  },
  {
    id: 'scatter',
    label: 'bsec.scatter',
    controls: [
      pct('scatter', 'brush.scatter', 0, 2),
      pct('sizeJitter', 'brush.sizeJitter'),
      pct('opacityJitter', 'brush.opacityJitter'),
      slider('count', 'brush.count', 1, 60, 1, { when: stamps }),
      pct('particleSize', 'brush.particleSize', 0.01, 1, { when: (s) => s.count > 1 }),
      slider('airbrush', 'brush.airbrush', 0, 60, 1, { when: (s) => !smudgeLike(s) }),
    ],
  },
  {
    id: 'color',
    label: 'bsec.color',
    controls: [
      pct('hueJitter', 'brush.hueJitter', 0, 1, { when: painting }),
      pct('satJitter', 'brush.satJitter', 0, 1, { when: painting }),
      pct('lightJitter', 'brush.lightJitter', 0, 1, { when: painting }),
      toggle('jitterPerStroke', 'brush.jitterPerStroke', (s) => painting(s) && (s.hueJitter > 0 || s.satJitter > 0 || s.lightJitter > 0)),
      pct('pressureMix', 'brush.pressureMix', 0, 1, { when: painting }),
      slider('colorCycle', 'brush.colorCycle', 0, 60, 1, { when: painting }),
    ],
  },
  {
    id: 'texture',
    label: 'bsec.texture',
    controls: [
      pct('grain', 'brush.grain', 0, 1, { when: (s) => !smudgeLike(s) }),
      select('grainKind', 'brush.grainKind', ['paper', 'canvas', 'rough', 'lines', 'dots'], 'grain.', (s) => s.grain > 0),
      slider('grainScale', 'brush.grainScale', 0.3, 4, 0.1, { when: (s) => s.grain > 0 }),
    ],
  },
  {
    id: 'stabilizer',
    label: 'bsec.stabilizer',
    controls: [
      select('stabilizer', 'brush.stabilizer', ['smooth', 'rope'], 'stab.'),
      pct('smoothing', 'brush.smoothing', 0, 0.95, { when: (s) => s.stabilizer !== 'rope' }),
      slider('rope', 'brush.rope', 5, 150, 1, { when: (s) => s.stabilizer === 'rope' }),
    ],
  },
];

/** Compatibilité : liste à plat des curseurs. */
export const BRUSH_SLIDERS: BrushSlider[] = BRUSH_SECTIONS.flatMap((s) => s.controls.filter((c): c is BrushSlider => c.kind === 'slider'));

export const visible = (c: BrushControl, s: BrushSettings) => !c.when || c.when(s);
