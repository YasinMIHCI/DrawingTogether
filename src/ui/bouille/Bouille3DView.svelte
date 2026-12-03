<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import type { BouilleData } from '../../bouille/model';
  import type { Expression, View } from '../../bouille/render';
  import type { Bouille3D, Brush } from '../../bouille/three3d';

  /** Bouille en 3D : glisser pour la faire tourner (dans tous les sens), molette ou pincer pour zoomer ; en mode peinture, glisser peint sur le modèle. */
  let {
    bouille, view = 'bust', expr = 'neutral', yaw = $bindable(0), engine = $bindable(null), brush = null, onstroke, children, label = '',
  }: {
    /** Texte alternatif de la vue */
    label?: string;
    bouille: BouilleData; view?: View; expr?: Expression; yaw?: number; engine?: Bouille3D | null;
    /** Pinceau actif : la vue passe en mode peinture */
    brush?: Brush | null;
    /** Avant chaque trait (pour pouvoir l'annuler) */
    onstroke?: () => void;
    children?: Snippet;
  } = $props();
  let canvas = $state<HTMLCanvasElement>();
  let box = $state<HTMLElement>();
  let failed = $state(false);

  onMount(() => {
    let ro: ResizeObserver | null = null;
    let alive = true;
    let mine: Bouille3D | null = null;
    import('../../bouille/three3d')
      .then(({ Bouille3D, webglAvailable }) => {
        if (!alive) return;
        if (!webglAvailable()) return (failed = true);
        mine = new Bouille3D(canvas!);
        engine = mine;
        const fit = () => mine!.resize(box!.clientWidth, box!.clientHeight);
        ro = new ResizeObserver(fit);
        ro.observe(box!);
        fit();
      })
      .catch(() => (failed = true));
    return () => {
      alive = false;
      ro?.disconnect();
      mine?.dispose();
      engine = null;
    };
  });

  // Mise à jour (regroupée) quand la Bouille, la vue ou l'expression changent
  let timer = 0;
  $effect(() => {
    const e = engine;
    const data = $state.snapshot(bouille) as BouilleData;
    const v = view;
    const x = expr;
    if (!e) return;
    clearTimeout(timer);
    timer = window.setTimeout(() => e.set(data, { view: v, expr: x }), 40);
  });
  $effect(() => {
    if (engine) engine.yaw = yaw;
  });
  $effect(() => {
    if (engine) engine.idle = !brush;
  });

  /**
   * Gestes : un doigt (ou clic gauche) peint en mode peinture, sinon fait tourner (gauche-droite) et pencher (haut-bas) ;
   * clic droit, clic molette ou Maj + glisser font toujours tourner ; deux doigts zooment (pincer) et déplacent la vue ;
   * la molette zoome.
   */
  const pointers = new Map<number, { x: number; y: number }>();
  let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
  let pinch: { d: number; zoom: number; cx: number; cy: number; panX: number; panY: number } | null = null;
  let painting = false;
  const clampZoom = (z: number) => Math.max(0.6, Math.min(4, z));
  const clampPitch = (p: number) => Math.max(-1.2, Math.min(1.2, p));

  function startPinch() {
    const [a, b] = [...pointers.values()];
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: engine!.zoom, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, panX: engine!.pan.x, panY: engine!.pan.y };
  }
  function down(ev: PointerEvent) {
    if (!engine) return;
    (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
    pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointers.size === 2) {
      // Deuxième doigt : on arrête de peindre / tourner, on zoome et on déplace
      if (painting) engine.endStroke();
      painting = false;
      drag = null;
      startPinch();
      return;
    }
    const orbit = ev.button === 1 || ev.button === 2 || ev.shiftKey;
    if (brush && !orbit) {
      onstroke?.();
      painting = true;
      engine.paint(ev.clientX, ev.clientY, brush, true);
      return;
    }
    drag = { x: ev.clientX, y: ev.clientY, yaw, pitch: engine.pitch };
  }
  function move(ev: PointerEvent) {
    if (!engine) return;
    if (pointers.has(ev.pointerId)) pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      engine.zoom = clampZoom(pinch.zoom * (d / Math.max(1, pinch.d)));
      const k = 4 / Math.max(1, box!.clientHeight) / engine.zoom;
      engine.pan.set(pinch.panX - ((a.x + b.x) / 2 - pinch.cx) * k, pinch.panY + ((a.y + b.y) / 2 - pinch.cy) * k);
      return;
    }
    if (painting && brush) {
      engine.paint(ev.clientX, ev.clientY, brush, false);
      return;
    }
    if (drag) {
      yaw = drag.yaw + (ev.clientX - drag.x) / 90;
      engine.pitch = clampPitch(drag.pitch + (ev.clientY - drag.y) / 140);
    }
  }
  function up(ev: PointerEvent) {
    pointers.delete(ev.pointerId);
    if (pointers.size < 2) pinch = null;
    drag = null;
    if (painting) engine?.endStroke();
    painting = false;
  }
  // Molette : écouteur « actif » pour pouvoir empêcher le défilement de la page
  $effect(() => {
    const el = box;
    if (!el) return;
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  });
  function wheel(ev: WheelEvent) {
    if (!engine) return;
    ev.preventDefault();
    engine.zoom = clampZoom(engine.zoom * Math.exp(-ev.deltaY / 400));
  }
</script>

<div class="b3d" class:paint={!!brush} bind:this={box} role="img" aria-label={label} onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} oncontextmenu={(e) => e.preventDefault()}>
  {#if failed}{@render children?.()}{/if}
  <canvas bind:this={canvas} class:hidden={failed}></canvas>
</div>

<style>
  .b3d { position: relative; width: 100%; height: 100%; touch-action: none; cursor: grab; }
  .b3d.paint { cursor: crosshair; }
  canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .hidden { display: none; }
</style>
