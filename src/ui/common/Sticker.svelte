<script lang="ts">
  import { mirror, STICKER_INK, STICKERS, type StickerName } from './stickers';
  /**
   * Illustration du site (voir stickers.ts). `size` en px ou en CSS ; `border` : bord blanc d'autocollant ;
   * `face` : SVG d'une tête de Bouille à mettre dans le miroir (illustration « bouille »).
   */
  let { name, size = 48, border = true, face = '' }: { name: StickerName; size?: number | string; border?: boolean; face?: string } = $props();
  const art = $derived(name === 'bouille' ? mirror(face) : STICKERS[name]);
  const css = $derived(typeof size === 'number' ? `${size}px` : size);
</script>

<svg class="sticker" viewBox="-5 -5 106 106" style:width={css} style:height={css} stroke={STICKER_INK} stroke-width="2.6"
  stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
  {#if border}<g class="edge">{@html name === 'bouille' ? STICKERS.bouille : art}</g>{/if}
  {@html art}
</svg>

<style>
  .sticker { display: block; flex: none; overflow: visible; }
  /* Bord blanc : le même dessin, repeint et épaissi */
  .edge :global(*) { stroke: #fff; fill: #fff; fill-opacity: 1; }
  .edge :global(path), .edge :global(circle) { stroke-width: 12px; }
</style>
