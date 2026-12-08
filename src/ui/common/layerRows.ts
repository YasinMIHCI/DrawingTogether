import type { DrawingDocument, Layer, LayerGroup } from '../../engine/layers';

/** Ligne de la liste des calques (du haut vers le bas) : en-tête de groupe ou calque. */
export type LayerRow =
  | { kind: 'group'; key: string; group: LayerGroup; count: number }
  | { kind: 'layer'; key: string; layer: Layer; /** position dans la liste des calques, de haut en bas */ i: number; inGroup: boolean };

/** Calques de haut en bas, avec un en-tête au-dessus de chaque groupe ; les calques d'un groupe replié sont cachés. */
export function layerRows(doc: DrawingDocument): LayerRow[] {
  const top = [...doc.layers].reverse();
  const rows: LayerRow[] = [];
  let open: LayerGroup | undefined;
  top.forEach((layer, i) => {
    const g = doc.groupOf(layer);
    if (g && g !== open) {
      rows.push({ kind: 'group', key: `g${g.id}-${i}`, group: g, count: top.filter((l) => l.group === g.id).length });
    }
    open = g;
    if (!g?.collapsed) rows.push({ kind: 'layer', key: `l${layer.id}`, layer, i, inGroup: !!g });
  });
  return rows;
}
