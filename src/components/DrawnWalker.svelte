<script lang="ts">
  import type { GestureName } from '../bouille/poses';

  /**
   * Personnage dessiné (avatar importé ou dessiné) sur la place : l'image elle-même, posée au sol.
   * Il n'a pas de jambes : il avance par petits bonds, se retourne selon le sens de la marche, et fait un saut,
   * une pirouette ou un balancement quand on le touche (`gesture`, puis `ondone`).
   */
  let { src, dir = 1, moving = false, gesture = null, ondone }: {
    src: string; dir?: 1 | -1; moving?: boolean; gesture?: { name: GestureName; id: number } | null; ondone?: () => void;
  } = $props();
  const kind = $derived(!gesture ? '' : gesture.name === 'spin' ? 'spin' : gesture.name === 'wave' || gesture.name === 'dance' ? 'wiggle' : 'jump');
</script>

<div class="drawn" class:hop={moving && !gesture} style:--flip={dir}>
  {#key gesture?.id}
    <div class="g {kind}" onanimationend={() => gesture && ondone?.()}>
      <img {src} alt="" draggable="false" />
    </div>
  {/key}
</div>

<style>
  .drawn { position: relative; width: 100%; height: 100%; display: flex; align-items: flex-end; justify-content: center; }
  .g { width: 92%; aspect-ratio: 1; transform-origin: 50% 100%; }
  img { width: 100%; height: 100%; object-fit: contain; display: block; transform: scaleX(var(--flip)); transition: transform 0.2s; }
  /* Bonds : monte, s'étire en l'air, s'écrase un peu en touchant le sol */
  .hop .g { animation: hop 0.5s cubic-bezier(0.3, 0, 0.5, 1) infinite; }
  @keyframes hop {
    0% { transform: translateY(0) scale(1.08, 0.9); }
    15% { transform: translateY(-4%) scale(0.95, 1.06); }
    50% { transform: translateY(-22%) scale(0.97, 1.04); }
    85% { transform: translateY(-3%) scale(1, 1); }
    100% { transform: translateY(0) scale(1.08, 0.9); }
  }
  .jump { animation: jump 0.9s cubic-bezier(0.3, 0, 0.4, 1); }
  @keyframes jump {
    0% { transform: scale(1.12, 0.85); }
    30% { transform: translateY(-48%) scale(0.92, 1.1); }
    55% { transform: translateY(-48%) rotate(8deg); }
    85% { transform: translateY(0) scale(1.14, 0.84); }
    100% { transform: none; }
  }
  .spin { animation: spin 1s ease-in-out; }
  @keyframes spin { 40% { transform: translateY(-20%) rotateY(180deg); } 100% { transform: rotateY(360deg); } }
  .wiggle { animation: wiggle 1.2s ease-in-out; }
  @keyframes wiggle {
    15%, 55% { transform: rotate(-12deg); }
    35%, 75% { transform: rotate(12deg); }
    100% { transform: none; }
  }
</style>
