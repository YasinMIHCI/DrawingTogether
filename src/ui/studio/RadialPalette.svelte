<script lang="ts">
  import { onMount } from 'svelte';
  import type { Editor } from '../../engine/editor';
  import { BRUSH_PRESETS } from '../../engine/brush/presets';
  import { brushPrefs, isCustomBrush } from '../../lib/brushPrefs.svelte';
  import { activePalette, colorPrefs, rememberColor } from '../../lib/colorPrefs.svelte';
  import { t } from '../../lib/i18n/t.svelte';
  import type { Key } from '../../lib/i18n/i18n.svelte';
  import { selectBrush, swapColors } from '../brushActions';

  /**
   * Palette circulaire (clic droit sur la toile, à la souris) : dernières couleurs autour, derniers pinceaux
   * au milieu, couleur actuelle au centre (clic = échanger avec la couleur 2). Rien n'est dessiné tant
   * qu'elle est fermée : aucun coût pour les petites machines.
   */
  let { editor }: { editor: Editor } = $props();
  let at = $state<{ x: number; y: number } | null>(null);
  let lastPointer = 'mouse';
  const R = 132;

  onMount(() => {
    // Couleurs utilisées : retenues après une seconde sans changement (pas pendant qu'on fait glisser la roue)
    let last = editor.color;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = editor.subscribe(() => {
      if (editor.color === last) return;
      last = editor.color;
      clearTimeout(timer);
      timer = setTimeout(() => rememberColor(last), 1000);
    });
    return () => (clearTimeout(timer), unsub());
  });

  // Le clic droit arrive sur la toile ; on ne s'ouvre qu'à la souris (l'appui long au doigt reste la pipette)
  function onPointerDown(e: PointerEvent) {
    lastPointer = e.pointerType;
  }
  function onContextMenu(e: MouseEvent) {
    if (!(e.target instanceof HTMLCanvasElement) || lastPointer !== 'mouse' || editor.rightClickPaints) return;
    e.preventDefault();
    const m = R + 8;
    at = { x: Math.max(m, Math.min(innerWidth - m, e.clientX)), y: Math.max(m, Math.min(innerHeight - m, e.clientY)) };
  }
  onMount(() => {
    const root = document.querySelector('.editor-root');
    if (!root) return;
    root.addEventListener('pointerdown', onPointerDown as EventListener, true);
    root.addEventListener('contextmenu', onContextMenu as EventListener);
    return () => {
      root.removeEventListener('pointerdown', onPointerDown as EventListener, true);
      root.removeEventListener('contextmenu', onContextMenu as EventListener);
    };
  });

  const close = () => (at = null);
  const colors = $derived.by(() => {
    void at;
    const recent = colorPrefs.recent ?? [];
    const pal = activePalette().colors.filter((c) => !recent.includes(c.toLowerCase()));
    return [...recent, ...pal].slice(0, 12);
  });
  const brushes = $derived.by(() => {
    void at;
    const recent = (brushPrefs.recent ?? []).filter((id) => isCustomBrush(id) || BRUSH_PRESETS.some((p) => p.id === id));
    const more = BRUSH_PRESETS.filter((p) => p.category !== 'eraser' && !recent.includes(p.id)).map((p) => p.id);
    return [...recent, ...more].slice(0, 8);
  });
  const brushName = (id: string) => (isCustomBrush(id) ? brushPrefs.custom[id].name : t(`brushes.${id}` as Key));
  const short = (s: string) => (s.length > 10 ? `${s.slice(0, 9)}…` : s);

  /** Part d'anneau entre les rayons r0 et r1, de l'angle a0 à a1 (radians, 0 = en haut). */
  function wedge(r0: number, r1: number, a0: number, a1: number): string {
    const p = (r: number, a: number) => `${(Math.sin(a) * r).toFixed(2)} ${(-Math.cos(a) * r).toFixed(2)}`;
    const big = a1 - a0 > Math.PI ? 1 : 0;
    return `M${p(r1, a0)} A${r1} ${r1} 0 ${big} 1 ${p(r1, a1)} L${p(r0, a1)} A${r0} ${r0} 0 ${big} 0 ${p(r0, a0)}Z`;
  }
  const mid = (r: number, a: number) => ({ x: Math.sin(a) * r, y: -Math.cos(a) * r });
  const GAP = 0.025;

  function pickColor(c: string) {
    editor.setColor(c);
    if (editor.tool === 'eraser') editor.setTool('brush');
    close();
  }
  function pickBrush(id: string) {
    selectBrush(editor, 'brush', id);
    editor.setTool('brush');
    close();
  }
  const key = (f: () => void) => (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), f());
</script>

<svelte:window onkeydown={(e) => at && e.key === 'Escape' && close()} />

{#if at}
  <div class="veil" role="presentation" onpointerdown={close} oncontextmenu={(e) => (e.preventDefault(), close())}></div>
  <div class="radial" role="menu" aria-label={t('radial.title')} style:left="{at.x}px" style:top="{at.y}px">
    <svg viewBox="{-R} {-R} {R * 2} {R * 2}" width={R * 2} height={R * 2}>
      {#each colors as c, i (i)}
        {@const a0 = (i / colors.length) * Math.PI * 2 + GAP}
        {@const a1 = ((i + 1) / colors.length) * Math.PI * 2 - GAP}
        <path class="col" d={wedge(96, R - 2, a0, a1)} fill={c} role="menuitem" tabindex="0" aria-label={c}
          onclick={() => pickColor(c)} onkeydown={key(() => pickColor(c))}><title>{c}</title></path>
      {/each}
      {#each brushes as id, i (id)}
        {@const a0 = (i / brushes.length) * Math.PI * 2 + GAP}
        {@const a1 = ((i + 1) / brushes.length) * Math.PI * 2 - GAP}
        {@const m = mid(72, (a0 + a1) / 2)}
        <g class="br" class:on={brushPrefs.selected.brush === id && editor.tool === 'brush'} role="menuitem" tabindex="0" aria-label={brushName(id)}
          onclick={() => pickBrush(id)} onkeydown={key(() => pickBrush(id))}>
          <path d={wedge(44, 94, a0, a1)} />
          <text x={m.x} y={m.y} text-anchor="middle" dominant-baseline="central">{short(brushName(id))}</text>
          <title>{brushName(id)}</title>
        </g>
      {/each}
      <g class="center" role="menuitem" tabindex="0" aria-label={t('radial.swap')} onclick={() => (swapColors(editor), close())}
        onkeydown={key(() => (swapColors(editor), close()))}>
        <circle r="40" fill={colorPrefs.secondary} />
        <circle r="30" fill={editor.color} />
        <title>{t('radial.swap')}</title>
      </g>
    </svg>
  </div>
{/if}

<style>
  .veil { position: fixed; inset: 0; z-index: 80; }
  .radial { position: fixed; z-index: 81; translate: -50% -50%; filter: drop-shadow(0 6px 18px rgba(0, 0, 0, 0.35)); animation: open 0.12s ease-out; }
  svg { display: block; overflow: visible; }
  .col { stroke: rgba(0, 0, 0, 0.25); stroke-width: 1; cursor: pointer; transition: transform 0.08s; }
  .col:hover, .col:focus-visible { transform: scale(1.05); outline: none; stroke: #fff; stroke-width: 2.5; }
  .br { cursor: pointer; }
  .br path { fill: #2d2f35; stroke: #45474f; stroke-width: 1; }
  .br text { fill: #e8e8ea; font: 600 9.5px system-ui, sans-serif; pointer-events: none; }
  .br:hover path, .br:focus-visible path { fill: #3d4047; }
  .br.on path { fill: #2f6fd6; }
  .br:focus-visible { outline: none; }
  .center { cursor: pointer; }
  .center circle { stroke: rgba(0, 0, 0, 0.35); stroke-width: 1.5; }
  .center:focus-visible { outline: none; }
  @keyframes open { from { opacity: 0; scale: 0.85; } }
  @media (prefers-reduced-motion: reduce) { .radial { animation: none; } }
</style>
