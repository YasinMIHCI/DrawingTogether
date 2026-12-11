<script lang="ts">
  import type { Point } from '../../engine/geometry';
  import { shapePaths, type ShapeKind } from '../../engine/tools/shapes';

  /** Icône d'une forme, tirée du même contour que le dessin. */
  let { kind, size = 20 }: { kind: ShapeKind; size?: number } = $props();

  const POINTS: Partial<Record<ShapeKind, Point[]>> = {
    line: [{ x: 3, y: 17 }, { x: 17, y: 3 }],
    curve: [{ x: 3, y: 15 }, { x: 17, y: 5 }, { x: 4, y: -3 }, { x: 16, y: 23 }],
    polygon: [{ x: 10, y: 3 }, { x: 17, y: 9 }, { x: 13, y: 17 }, { x: 5, y: 15 }, { x: 3, y: 7 }],
  };
  const d = $derived(
    shapePaths(kind, POINTS[kind] ?? [{ x: 2.5, y: 3 }, { x: 17.5, y: 17 }])
      .map((p) => 'M' + p.pts.map((q) => `${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join('L') + (p.closed ? 'Z' : ''))
      .join(''),
  );
</script>

<svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path {d} /></svg>
