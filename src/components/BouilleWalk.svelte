<script lang="ts">
  import type { BouilleData } from '../bouille/model';
  import type { Expression } from '../bouille/render';
  import { GESTURES, type GestureName } from '../bouille/poses';
  import { bouilleGesture, bouilleWalk, GESTURE_ABOVE, stills3d, WALK_FRAMES, WALK_YAWS } from '../bouille/stills';
  import BouilleImg from './BouilleImg.svelte';

  /**
   * Bouille en pied sur la place : planche 3D de marche (jouée image par image en CSS) seulement pendant le déplacement,
   * image fixe à l'arrêt, et un geste joué une fois (`gesture`, puis `ondone`). Sans 3D, les mêmes mouvements sont faits
   * en CSS sur les membres du dessin (groupes `.bl-bras`, `.bl-jambe`, `.bl-tete` de render.ts).
   */
  let { bouille, expr = 'neutral', dir = 1, moving = false, gesture = null, ondone, w = 96, h = 126, three }: {
    bouille: BouilleData; expr?: Expression; dir?: 1 | -1; moving?: boolean;
    /** 3D (true) ou dessin 2D (false) ; sinon le réglage général */
    three?: boolean;
    /** Geste en cours (`id` change à chaque clic) */
    gesture?: { name: GestureName; id: number } | null;
    ondone?: () => void;
    w?: number; h?: number;
  } = $props();

  const yaw = $derived(dir * 0.6);
  let walkSheet = $state<string | null>(null);
  $effect(() => {
    const data = bouille;
    if (!(three ?? stills3d())) {
      walkSheet = null;
      return;
    }
    let alive = true;
    bouilleWalk($state.snapshot(data) as BouilleData, { w: w * 2, h: h * 2 }).then((u) => alive && (walkSheet = u));
    return () => (alive = false);
  });

  // Geste : planche rendue au premier clic (puis en cache) ; en attendant, ou sans 3D, un saut du dessin
  let gestureSheet = $state<{ id: number; url: string | null } | null>(null);
  $effect(() => {
    const g = gesture;
    if (!g) return;
    let alive = true;
    const done = (url: string | null) => alive && (gestureSheet = { id: g.id, url });
    if (!(three ?? stills3d())) done(null);
    else bouilleGesture($state.snapshot(bouille) as BouilleData, g.name, { yaw, w: w * 2, h: h * 2 }).then(done);
    return () => (alive = false);
  });
  const g = $derived(gesture ? GESTURES[gesture.name] : null);
  const ready = $derived(gesture && gestureSheet?.id === gesture.id ? gestureSheet : null);
  const sheetGesture = $derived(gesture && g && ready?.url ? ready.url : null);
  const walking = $derived(moving && !!walkSheet && !gesture);
  const row = $derived(Math.max(0, WALK_YAWS.indexOf(yaw)));
</script>

<!-- L'image fixe reste toujours montée (pas de retour au dessin 2D le temps d'un nouveau rendu) ; les planches se posent par-dessus -->
<div class="still" class:hidden={sheetGesture || walking} class:hop={moving && !walkSheet && !gesture} class:pop={gesture && ready && !ready.url}
  data-geste={gesture && ready && !ready.url ? gesture.name : undefined} style:--dir={dir}
  onanimationend={(e) => e.animationName.endsWith('pop') && ondone?.()}>
  <BouilleImg {bouille} view="full" {expr} {yaw} {w} {h} {three} tight />
</div>
{#if sheetGesture && gesture && g}
  <div class="gesture" aria-hidden="true" style:top="{-GESTURE_ABOVE * 100}%" style:height="{(1 + GESTURE_ABOVE) * 100}%">
    {#key gesture.id}
      <img class="strip once" src={sheetGesture} alt="" draggable="false" style:width="{g.frames * 100}%" style:--n={g.frames}
        style:animation-duration="{g.dur}s" onanimationend={() => ondone?.()} />
    {/key}
  </div>
{:else if walking}
  <div class="walk" aria-hidden="true">
    <div class="row" style:top="{-row * 100}%" style:height="{WALK_YAWS.length * 100}%">
      <img class="strip loop" src={walkSheet} alt="" draggable="false" style:width="{WALK_FRAMES * 100}%" style:--n={WALK_FRAMES} />
    </div>
  </div>
{/if}

<style>
  .walk { position: absolute; inset: 0; overflow: hidden; }
  .gesture { position: absolute; left: 0; width: 100%; overflow: hidden; }
  .row { position: absolute; left: 0; width: 100%; }
  .strip { display: block; height: 100%; max-width: none; }
  .loop { animation: cycle 0.72s steps(var(--n)) infinite; }
  .once { animation-name: cycle; animation-timing-function: steps(var(--n)); animation-iteration-count: 1; }
  @keyframes cycle { to { transform: translateX(-100%); } }
  .still { width: 100%; height: 100%; }
  .hidden { visibility: hidden; }
  .still :global(svg) { width: 100%; height: 100%; overflow: visible; }
  /* Marche du dessin : jambes et bras opposés, la tête suit */
  .hop { animation: walk 0.36s ease-in-out infinite; }
  .hop :global(.bl-jambe), .hop :global(.bl-bras) { animation: swing 0.72s ease-in-out infinite; }
  .hop :global(.bl-jambe) { --a: 13deg; }
  .hop :global(.bl-bras) { --a: 17deg; }
  .hop :global(.bl-jambe.bl-d), .hop :global(.bl-bras.bl-g) { animation-delay: -0.36s; }
  .hop :global(.bl-tete) { transform-origin: 100px 150px; animation: nod 0.72s ease-in-out infinite; }
  @keyframes walk { 50% { transform: translateY(-3px); } }
  @keyframes swing { 0%, 100% { transform: rotate(calc(var(--a) * var(--dir))); } 50% { transform: rotate(calc(var(--a) * -1 * var(--dir))); } }
  @keyframes nod { 0%, 100% { transform: rotate(1.6deg); } 50% { transform: rotate(-1.6deg); } }

  /* Gestes du dessin : le nom de l'animation du personnage finit par « pop », sa fin termine le geste */
  .pop { animation: jump-pop 1.1s ease-in-out; }
  .pop[data-geste='wave'] { animation: calm-pop 1.5s ease-in-out; }
  .pop[data-geste='cheer'] { animation: cheer-pop 1.3s ease-in-out; }
  .pop[data-geste='spin'] { animation: spin-pop 1.1s ease-in-out; }
  .pop[data-geste='dance'] { animation: dance-pop 1.6s ease-in-out; transform-origin: 50% 92%; }
  .pop :global(.bl-tete) { transform-origin: 100px 150px; }
  .pop[data-geste='wave'] :global(.bl-bras.bl-d) { animation: wave 1.5s ease-in-out; }
  .pop[data-geste='wave'] :global(.bl-tete) { animation: tilt 1.5s ease-in-out; }
  .pop[data-geste='cheer'] :global(.bl-bras), .pop[data-geste='jump'] :global(.bl-bras) { --up: 98deg; animation: raise 1.2s ease-in-out; }
  .pop[data-geste='spin'] :global(.bl-bras) { --up: 65deg; animation: raise 1.1s ease-in-out; }
  .pop[data-geste='dance'] :global(.bl-bras) { --up: 96deg; animation: raise 0.8s ease-in-out 2; }
  .pop[data-geste='dance'] :global(.bl-bras.bl-g) { animation-delay: -0.4s; }
  .pop :global(.bl-bras.bl-d) { --side: -1; }
  @keyframes raise { 0%, 100% { transform: none; } 25%, 75% { transform: rotate(calc(var(--up) * var(--side, 1))); } 50% { transform: rotate(calc((var(--up) - 18deg) * var(--side, 1))); } }
  @keyframes wave { 0%, 100% { transform: none; } 20%, 50%, 80% { transform: rotate(-112deg); } 35%, 65% { transform: rotate(-80deg); } }
  @keyframes tilt { 0%, 100% { transform: none; } 20%, 80% { transform: rotate(5deg); } }
  @keyframes calm-pop { 50% { transform: translateY(-1px); } }
  @keyframes cheer-pop { 0%, 40%, 70%, 100% { transform: none; } 25%, 55%, 85% { transform: translateY(-10px); } }
  @keyframes jump-pop { 0%, 100% { transform: none; } 18%, 85% { transform: scale(1.05, 0.94) translateY(3px); } 50% { transform: translateY(-26px) scale(0.97, 1.03); } }
  @keyframes spin-pop { 0%, 100% { transform: none; } 25% { transform: translateY(-6px) scaleX(0.08); } 50% { transform: translateY(-9px) scaleX(-1); } 75% { transform: translateY(-6px) scaleX(0.08); } }
  @keyframes dance-pop { 0%, 50%, 100% { transform: none; } 25%, 75% { transform: rotate(6deg); } 37%, 87% { transform: rotate(-6deg); } }
</style>
