import type { Editor } from '../engine/editor';
import { SHAPE_TEXTURES, type ShapeOptions } from '../engine/tools/shapes';
import { t } from '../lib/i18n/t.svelte';
import type { Key } from '../lib/i18n/i18n.svelte';

export type ShapeStyle = 'outline' | 'fill' | 'both';
export const SHAPE_STYLES: ShapeStyle[] = ['outline', 'fill', 'both'];

/** Contour seul, forme pleine, ou contour + fond couleur 2 (Paint). */
export function shapeStyle(o: ShapeOptions): ShapeStyle {
  return o.both ? 'both' : o.fill ? 'fill' : 'outline';
}

export function setShapeStyle(editor: Editor, style: ShapeStyle): void {
  editor.configure('shape', { fill: style === 'fill', both: style === 'both' });
}

export const styleLabel = (style: ShapeStyle) => t(style === 'outline' ? 'shape.styleOutline' : style === 'fill' ? 'shape.styleFill' : 'shape.styleBoth');

/** Nom d'une texture de contour ou de fond ('' = uni). */
export function textureLabel(id: string): string {
  return id === '' ? t('shape.texSolid') : id === 'current' ? t('shape.texCurrent') : t(`brushes.${id}` as Key);
}

export { SHAPE_TEXTURES };
