<script lang="ts">
  import { cloud, horizon, paving, PROPS_NARROW, PROPS_WIDE, tuft } from './decor';
  /**
   * Décor de la place : ciel, village, sol pavé, puis objets posés (triés avec les Bouilles par leur hauteur : z-index).
   * Rendu sans conteneur : tout est placé directement dans la place.
   */
  let { narrow }: { narrow: boolean } = $props();
  const objects = $derived(narrow ? PROPS_NARROW : PROPS_WIDE);
  const floor = $derived(narrow ? paving(118, 1.7, 14) : paving(262, 1.06, 10));
  const far = horizon();
  const TUFTS: [number, number, string?][] = [[8, 36, '#ff93bd'], [24, 33], [71, 33.4], [93, 57, '#ffd257'], [4, 63], [96, 92, '#fffdf7'], [7, 73, '#fffdf7'], [88, 97, '#ff93bd']];
  const CLOUDS = [[6, 3, 1], [30, 9, 0.72], [56, 1.5, 0.9], [82, 7, 0.8]];
</script>

<div class="sky" aria-hidden="true">
  <i class="sun" class:narrow></i>
  {#each CLOUDS as [x, y, k], i (i)}
    <svg class="cloud" viewBox="0 0 112 66" style:left="{x}%" style:top="{y}%" style:width="{(narrow ? 78 : 120) * k}px" style:animation-delay="{i * -9}s">{@html cloud}</svg>
  {/each}
</div>
<svg class="far" class:narrow viewBox="0 0 1600 230" preserveAspectRatio="xMidYMax slice" aria-hidden="true">{@html far}</svg>
<div class="grass" class:narrow aria-hidden="true"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none">{@html floor}</svg></div>
{#if !narrow}
  {#each TUFTS as [x, y, c], i (i)}
    <svg class="tuft" viewBox="-4 -4 32 28" style:left="{x}%" style:top="{y}%" style:width="{16 + y * 0.2}px" aria-hidden="true">{@html tuft(c)}</svg>
  {/each}
{/if}
{#each objects as p, i (i)}
  <svg class="prop" class:solid={p.solid} viewBox={p.vb} style:left="{p.x}%" style:top="{p.y}%" style:width="{p.w}px" style:z-index={Math.round(p.y * 10)} aria-hidden="true">{@html p.svg}</svg>
{/each}

<style>
  .sky { position: absolute; inset: 0 0 auto; height: 40%; background: linear-gradient(var(--p-sky1), var(--p-sky2) 72%); overflow: hidden; }
  .sun { position: absolute; left: 74%; top: 9%; width: 74px; height: 74px; border-radius: 50%; background: var(--p-sun); box-shadow: 0 0 0 12px var(--p-halo), 0 0 0 28px var(--p-halo); }
  .sun.narrow { left: 42%; width: 50px; height: 50px; }
  .cloud { position: absolute; animation: drift 38s ease-in-out infinite alternate; }
  @keyframes drift { from { transform: translateX(-16px); } to { transform: translateX(34px); } }
  .far { position: absolute; left: 0; right: 0; bottom: 72%; width: 100%; height: 24%; }
  .grass { position: absolute; left: 0; right: 0; top: 27.8%; bottom: 0; overflow: hidden; background: linear-gradient(var(--p-grass1), var(--p-grass2)); border-top: 2px solid var(--p-ink-far); }
  .grass svg { display: block; width: 100%; height: 100%; }
  .grass :global(path) { vector-effect: non-scaling-stroke; }
  .far.narrow { bottom: 76%; height: 16%; }
  .grass.narrow { top: 23.8%; }
  .tuft { position: absolute; transform: translate(-50%, -100%); overflow: visible; }
  .prop { position: absolute; transform: translate(-50%, -96%); pointer-events: none; overflow: visible; }

  :global(.plaza) {
    --p-ink: #4a3527; --p-ink-far: #6f7f74; --p-shade: rgba(42, 52, 30, 0.2);
    --p-sky1: #8fd3f4; --p-sky2: #e4f6fb; --p-sun: #ffd968; --p-halo: rgba(255, 232, 150, 0.32);
    --p-cloud: #fff; --p-cloud-shade: #dceff7; --p-cloud-ink: #9cc3d6;
    --p-hill1: #bfe3c0; --p-hill2: #a2d696; --p-leaf-far: #82c274; --p-leaf-mid: #6bb35c;
    --p-wall1: #fdf1da; --p-wall2: #fbdcc4; --p-wall3: #e6e7f5; --p-roof1: #e58a6c; --p-roof2: #6fa7c4; --p-roof3: #d9a35c;
    --p-side: rgba(70, 50, 80, 0.13); --p-window: #8fc4dc;
    --p-grass1: #93d172; --p-grass2: #7cc45b; --p-tuft: #5cb846;
    --p-stone1: #f6e8cc; --p-stone2: #f2e0bf; --p-stone3: #faefd9; --p-stone4: #edd8b2; --p-joint: #d8bf94; --p-border: #e0bd88;
    --p-leaf: #5fbe49; --p-leaf-shade: #3f9a35; --p-leaf-light: #9adf7c; --p-leaf2: #8ccb4a; --p-leaf2-shade: #64a532; --p-leaf2-light: #c4ea86;
    --p-lamp: #fff4c9; --p-glow: transparent; --p-basin: #ddd3c6; --p-basin-shade: #b9aa9b; --p-basin-top: #efe7dc;
  }
  :global(:root[data-theme='dark'] .plaza) {
    --p-ink: #14110f; --p-ink-far: #24384a; --p-shade: rgba(0, 0, 0, 0.32);
    --p-sky1: #142642; --p-sky2: #35557a; --p-sun: #f6f0d8; --p-halo: rgba(246, 240, 216, 0.08);
    --p-cloud: #48648a; --p-cloud-shade: #3a5478; --p-cloud-ink: #2c4364;
    --p-hill1: #2f5163; --p-hill2: #2a4c4b; --p-leaf-far: #264a42; --p-leaf-mid: #1f4136;
    --p-wall1: #6c7490; --p-wall2: #75698a; --p-wall3: #5c6b8c; --p-roof1: #7c4d58; --p-roof2: #3b5a7a; --p-roof3: #7a6250;
    --p-side: rgba(10, 14, 40, 0.28); --p-window: #ffd97a;
    --p-grass1: #2f5a3a; --p-grass2: #274d31; --p-tuft: #3f7a45;
    --p-stone1: #66677c; --p-stone2: #5f6076; --p-stone3: #6f7085; --p-stone4: #57586d; --p-joint: #45465a; --p-border: #4b4b60;
    --p-leaf: #35704a; --p-leaf-shade: #25543a; --p-leaf-light: #4f915d; --p-leaf2: #4c7a45; --p-leaf2-shade: #375d36; --p-leaf2-light: #6c9b59;
    --p-lamp: #ffe9a3; --p-glow: rgba(255, 220, 130, 0.28); --p-basin: #8d8ba0; --p-basin-shade: #6b6a82; --p-basin-top: #a3a1b5;
  }
  @media (prefers-color-scheme: dark) {
    :global(:root:not([data-theme='light']) .plaza) {
    --p-ink: #14110f; --p-ink-far: #24384a; --p-shade: rgba(0, 0, 0, 0.32);
      --p-sky1: #142642; --p-sky2: #35557a; --p-sun: #f6f0d8; --p-halo: rgba(246, 240, 216, 0.08);
      --p-cloud: #48648a; --p-cloud-shade: #3a5478; --p-cloud-ink: #2c4364;
      --p-hill1: #2f5163; --p-hill2: #2a4c4b; --p-leaf-far: #264a42; --p-leaf-mid: #1f4136;
      --p-wall1: #6c7490; --p-wall2: #75698a; --p-wall3: #5c6b8c; --p-roof1: #7c4d58; --p-roof2: #3b5a7a; --p-roof3: #7a6250;
      --p-side: rgba(10, 14, 40, 0.28); --p-window: #ffd97a;
      --p-grass1: #2f5a3a; --p-grass2: #274d31; --p-tuft: #3f7a45;
      --p-stone1: #66677c; --p-stone2: #5f6076; --p-stone3: #6f7085; --p-stone4: #57586d; --p-joint: #45465a; --p-border: #4b4b60;
      --p-leaf: #35704a; --p-leaf-shade: #25543a; --p-leaf-light: #4f915d; --p-leaf2: #4c7a45; --p-leaf2-shade: #375d36; --p-leaf2-light: #6c9b59;
      --p-lamp: #ffe9a3; --p-glow: rgba(255, 220, 130, 0.28); --p-basin: #8d8ba0; --p-basin-shade: #6b6a82; --p-basin-top: #a3a1b5;
    }
  }
  @media (prefers-reduced-motion: reduce) { .cloud { animation: none; } }
</style>
