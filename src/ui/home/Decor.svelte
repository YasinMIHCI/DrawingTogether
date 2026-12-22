<script lang="ts">
  import { seeded } from '../../bouille/model';
  import { butterfly, cloud, garland, horizon, paving, PROPS_NARROW, PROPS_WIDE, tuft, verge } from './decor';
  /**
   * Décor de la place : ciel, village, sol pavé, puis objets posés (triés avec les Bouilles par leur hauteur : z-index).
   * Rendu sans conteneur : tout est placé directement dans la place.
   */
  let { narrow, u = 1 }: { narrow: boolean; u?: number } = $props();
  const objects = $derived(narrow ? PROPS_NARROW : PROPS_WIDE);
  const floor = $derived(narrow ? paving(118, 1.7, 14) : paving(262, 1.06, 10));
  const far = horizon();
  const edge = $derived(verge(narrow ? 400 : 860));
  const TUFTS: [number, number, string?][] = [[8, 36, '#ff93bd'], [24, 33], [71, 33.4], [93, 57, '#ffd257'], [4, 63], [96, 92, '#fffdf7'], [7, 73, '#fffdf7'], [88, 97, '#ff93bd']];
  const flags = garland();
  // La nuit : étoiles et lucioles ; le jour : papillons
  const rnd = seeded(77);
  const STARS = Array.from({ length: 34 }, () => [rnd() * 100, rnd() * 62, 1.5 + rnd() * 2, rnd() * 5]);
  const FLIES = Array.from({ length: 12 }, (_, i) => [i % 2 ? 76 + rnd() * 22 : 2 + rnd() * 22, 40 + rnd() * 55, rnd() * 8]);
  const WINGS: [number, number, string][] = [[17, 50, '#ffd257'], [84, 66, '#ff93bd'], [10, 76, '#9ad4f2']];
  const CLOUDS = [[6, 3, 1], [30, 9, 0.72], [56, 1.5, 0.9], [82, 7, 0.8]];
</script>

<div class="sky" aria-hidden="true">
  {#each STARS as [x, y, r, d], i (i)}<i class="star" style:left="{x}%" style:top="{y}%" style:width="{r}px" style:height="{r}px" style:animation-delay="{-d}s"></i>{/each}
  <i class="sun" class:narrow></i>
  {#each CLOUDS as [x, y, k], i (i)}
    <svg class="cloud" viewBox="0 0 112 66" style:left="{x}%" style:top="{y}%" style:width="{(narrow ? 78 : 120) * k * u}px" style:animation-delay="{i * -9}s">{@html cloud}</svg>
  {/each}
</div>
<svg class="far" class:narrow viewBox="0 0 1600 230" preserveAspectRatio="xMidYMax slice" aria-hidden="true">{@html far}</svg>
<div class="grass" class:narrow aria-hidden="true"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none">{@html floor}</svg></div>
<svg class="verge" class:narrow viewBox="0 0 {narrow ? 400 : 860} 100" aria-hidden="true">{@html edge}</svg>
{#if !narrow}
  {#each TUFTS as [x, y, c], i (i)}
    <svg class="tuft" viewBox="-4 -4 32 28" style:left="{x}%" style:top="{y}%" style:width="{(16 + y * 0.2) * u}px" aria-hidden="true">{@html tuft(c)}</svg>
  {/each}
{/if}
{#if !narrow}
  <svg class="garland" viewBox="0 0 600 70" preserveAspectRatio="none" style:height="{70 * u}px" style:margin-top="{-160 * u}px" aria-hidden="true">{@html flags}</svg>
  {#each WINGS as [x, y, c], i (i)}
    <span class="butterfly" style:left="{x}%" style:top="{y}%" style:animation-delay="{i * -5}s" aria-hidden="true"><svg viewBox="-1 -3 22 24" width={30 * u} height={33 * u}>{@html butterfly(c)}</svg></span>
  {/each}
{/if}
{#each FLIES as [x, y, d], i (i)}<i class="firefly" style:left="{x}%" style:top="{y}%" style:animation-delay="{-d}s" aria-hidden="true"></i>{/each}
{#each objects as p, i (i)}
  <svg class="prop" class:solid={p.solid} viewBox={p.vb} style:left="{p.x}%" style:top="{p.y}%" style:width="{p.w * u}px" style:z-index={Math.round(p.y * 10)} aria-hidden="true">{@html p.svg}</svg>
{/each}

<style>
  .sky { position: absolute; inset: 0 0 auto; height: 40%; background: linear-gradient(var(--p-sky1), var(--p-sky2) 72%); overflow: hidden; }
  .sun { position: absolute; left: 74%; top: 9%; width: calc(74px * var(--u)); height: calc(74px * var(--u)); border-radius: 50%; background: var(--p-sun); box-shadow: 0 0 0 12px var(--p-halo), 0 0 0 28px var(--p-halo); }
  .sun.narrow { left: 42%; width: calc(50px * var(--u)); height: calc(50px * var(--u)); }
  .cloud { position: absolute; animation: drift 38s ease-in-out infinite alternate; }
  @keyframes drift { from { transform: translateX(-16px); } to { transform: translateX(34px); } }
  .far { position: absolute; left: 0; right: 0; bottom: 72%; width: 100%; height: 24%; }
  .grass { position: absolute; left: 0; right: 0; top: 27.8%; bottom: 0; overflow: hidden; background: linear-gradient(var(--p-grass1), var(--p-grass2)); }
  /* Lisière : posée à cheval sur l'horizon (44 % de sa hauteur) */
  .verge { position: absolute; left: 0; width: 100%; height: auto; top: 28%; transform: translateY(-44%); overflow: visible; }
  .verge.narrow { top: 24%; }
  .grass svg { display: block; width: 100%; height: 100%; }
  .grass :global(path) { vector-effect: non-scaling-stroke; }
  .far.narrow { bottom: 76%; height: 16%; }
  .grass.narrow { top: 23.8%; }
  .tuft { position: absolute; transform: translate(-50%, -100%); overflow: visible; }
  /* La place vit : eau, fumée, drapeau, papillons (transformations légères, arrêtées si l'on préfère moins d'animations) */
  .prop :global(.jet) { animation: jet 0.9s linear infinite; }
  @keyframes jet { to { stroke-dashoffset: -30; } }
  .prop :global(.rings ellipse) { transform-box: fill-box; transform-origin: center; animation: ring 1.8s ease-out infinite; }
  @keyframes ring { from { transform: scale(0.45); opacity: 1; } to { transform: scale(1.25); opacity: 0; } }
  .far :global(.smoke circle) { opacity: 0; animation: smoke 6s ease-out infinite; }
  .far :global(.smoke circle + circle) { animation-delay: -3s; }
  @keyframes smoke { 0% { opacity: 0; transform: none; } 15% { opacity: 0.85; } 100% { opacity: 0; transform: translate(14px, -34px); } }
  .far :global(.flag) { transform-box: fill-box; transform-origin: 0 50%; animation: flag 1.6s ease-in-out infinite alternate; }
  @keyframes flag { from { transform: scaleX(1); } to { transform: scaleX(0.78) skewY(7deg); } }
  .garland { position: absolute; left: 20.5%; width: 59%; top: 45%; overflow: visible; pointer-events: none; }
  .garland :global(path) { vector-effect: non-scaling-stroke; }
  .garland :global(.bulb) { display: var(--p-night); fill: #ffe9a3; stroke: none; animation: twinkle 3.4s ease-in-out infinite; }
  .butterfly { display: var(--p-day); position: absolute; z-index: 1500; pointer-events: none; will-change: transform; animation: flutter 16s ease-in-out infinite; }
  .butterfly :global(.wing) { transform-origin: 10px 10px; animation: flap 0.32s ease-in-out infinite alternate; }
  @keyframes flap { to { transform: scaleX(0.35); } }
  @keyframes flutter { 0%, 100% { transform: none; } 20% { transform: translate(46px, -34px) rotate(14deg); } 45% { transform: translate(88px, 8px) rotate(-8deg); } 70% { transform: translate(30px, 38px) rotate(10deg); } }
  .star { display: var(--p-night); position: absolute; border-radius: 50%; background: #fff; animation: twinkle 4.5s ease-in-out infinite; }
  @keyframes twinkle { 50% { opacity: 0.35; } }
  .firefly { display: var(--p-night); position: absolute; z-index: 1500; width: 5px; height: 5px; border-radius: 50%; background: #fff3a8; box-shadow: 0 0 8px 3px rgba(255, 236, 130, 0.55); pointer-events: none; animation: firefly 8s ease-in-out infinite; }
  @keyframes firefly { 0%, 100% { opacity: 0; transform: none; } 30% { opacity: 1; } 50% { opacity: 0.2; transform: translate(26px, -22px); } 75% { opacity: 1; transform: translate(-8px, -34px); } }
  .prop { position: absolute; transform: translate(-50%, -96%); pointer-events: none; overflow: visible; }

  :global(.plaza) {
    --p-day: block; --p-night: none;
    --p-ink: #4a3527; --p-ink-far: #6f7f74; --p-shade: rgba(42, 52, 30, 0.2);
    --p-sky1: #8fd3f4; --p-sky2: #e4f6fb; --p-sun: #ffd968; --p-halo: rgba(255, 232, 150, 0.32);
    --p-cloud: #fff; --p-cloud-shade: #dceff7; --p-cloud-ink: #9cc3d6;
    --p-hill1: #bfe3c0; --p-hill2: #a2d696; --p-leaf-far: #82c274; --p-leaf-mid: #6bb35c;
    --p-wall1: #fdf1da; --p-wall2: #fbdcc4; --p-wall3: #e6e7f5; --p-roof1: #e58a6c; --p-roof2: #6fa7c4; --p-roof3: #d9a35c;
    --p-side: rgba(70, 50, 80, 0.13); --p-window: #8fc4dc;
    --p-grass1: #93d172; --p-grass2: #7cc45b; --p-tuft: #5cb846; --p-verge: #5fa548;
    --p-stone1: #f6e8cc; --p-stone2: #f2e0bf; --p-stone3: #faefd9; --p-stone4: #edd8b2; --p-joint: #d8bf94; --p-border: #e0bd88;
    --p-leaf: #5fbe49; --p-leaf-shade: #3f9a35; --p-leaf-light: #9adf7c; --p-leaf2: #8ccb4a; --p-leaf2-shade: #64a532; --p-leaf2-light: #c4ea86;
    --p-lamp: #fff4c9; --p-glow: transparent; --p-basin: #ddd3c6; --p-basin-shade: #b9aa9b; --p-basin-top: #efe7dc;
  }
  :global(:root[data-theme='dark'] .plaza) {
    --p-day: none; --p-night: block;
    --p-ink: #14110f; --p-ink-far: #24384a; --p-shade: rgba(0, 0, 0, 0.32);
    --p-sky1: #142642; --p-sky2: #35557a; --p-sun: #f6f0d8; --p-halo: rgba(246, 240, 216, 0.08);
    --p-cloud: #48648a; --p-cloud-shade: #3a5478; --p-cloud-ink: #2c4364;
    --p-hill1: #2f5163; --p-hill2: #2a4c4b; --p-leaf-far: #264a42; --p-leaf-mid: #1f4136;
    --p-wall1: #6c7490; --p-wall2: #75698a; --p-wall3: #5c6b8c; --p-roof1: #7c4d58; --p-roof2: #3b5a7a; --p-roof3: #7a6250;
    --p-side: rgba(10, 14, 40, 0.28); --p-window: #ffd97a;
    --p-grass1: #2f5a3a; --p-grass2: #274d31; --p-tuft: #3f7a45; --p-verge: #1d3d27;
    --p-stone1: #66677c; --p-stone2: #5f6076; --p-stone3: #6f7085; --p-stone4: #57586d; --p-joint: #45465a; --p-border: #4b4b60;
    --p-leaf: #35704a; --p-leaf-shade: #25543a; --p-leaf-light: #4f915d; --p-leaf2: #4c7a45; --p-leaf2-shade: #375d36; --p-leaf2-light: #6c9b59;
    --p-lamp: #ffe9a3; --p-glow: rgba(255, 220, 130, 0.28); --p-basin: #8d8ba0; --p-basin-shade: #6b6a82; --p-basin-top: #a3a1b5;
  }
  @media (prefers-color-scheme: dark) {
    :global(:root:not([data-theme='light']) .plaza) {
    --p-day: none; --p-night: block;
    --p-ink: #14110f; --p-ink-far: #24384a; --p-shade: rgba(0, 0, 0, 0.32);
      --p-sky1: #142642; --p-sky2: #35557a; --p-sun: #f6f0d8; --p-halo: rgba(246, 240, 216, 0.08);
      --p-cloud: #48648a; --p-cloud-shade: #3a5478; --p-cloud-ink: #2c4364;
      --p-hill1: #2f5163; --p-hill2: #2a4c4b; --p-leaf-far: #264a42; --p-leaf-mid: #1f4136;
      --p-wall1: #6c7490; --p-wall2: #75698a; --p-wall3: #5c6b8c; --p-roof1: #7c4d58; --p-roof2: #3b5a7a; --p-roof3: #7a6250;
      --p-side: rgba(10, 14, 40, 0.28); --p-window: #ffd97a;
      --p-grass1: #2f5a3a; --p-grass2: #274d31; --p-tuft: #3f7a45; --p-verge: #1d3d27;
      --p-stone1: #66677c; --p-stone2: #5f6076; --p-stone3: #6f7085; --p-stone4: #57586d; --p-joint: #45465a; --p-border: #4b4b60;
      --p-leaf: #35704a; --p-leaf-shade: #25543a; --p-leaf-light: #4f915d; --p-leaf2: #4c7a45; --p-leaf2-shade: #375d36; --p-leaf2-light: #6c9b59;
      --p-lamp: #ffe9a3; --p-glow: rgba(255, 220, 130, 0.28); --p-basin: #8d8ba0; --p-basin-shade: #6b6a82; --p-basin-top: #a3a1b5;
    }
  }
  @media (prefers-reduced-motion: reduce) { .cloud { animation: none; } }
</style>
