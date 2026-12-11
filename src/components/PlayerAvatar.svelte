<script lang="ts">
  import { parseBouille } from '../bouille/model';
  import type { Expression } from '../bouille/render';
  import { customAvatar } from '../social/avatarRule';
  import BouilleImg from './BouilleImg.svelte';
  import Avatar from './Avatar.svelte';

  /**
   * Avatar d'un joueur ou d'un membre, le même partout (profil, publications, commentaires, messages…) :
   * 1. la photo ou le dessin importé s'il en a choisi un (« k=custom ») ;
   * 2. sinon sa Bouille, dessinée en direct (2D, ou 3D selon le réglage de celui qui regarde) ;
   * 3. sinon l'image enregistrée, puis un avatar dessiné.
   * On ne montre jamais la vieille capture PNG de la Bouille quand ses données sont connues :
   * elle peut dater d'une autre version (ou avoir été prise en 3D) et ne pas ressembler à la Bouille affichée ailleurs.
   */
  let { avatar, seed = '', url = null, bouille = null, size = 56, expr = 'neutral' }: {
    /** Avatar dessiné choisi (0–11) ; sinon tiré de `seed` */
    avatar?: number;
    /** Identifiant du membre, pour varier l'avatar dessiné par défaut */
    seed?: string;
    url?: string | null;
    /** Données de la Bouille (texte JSON ou objet, tel que renvoyé par la base) */
    bouille?: unknown;
    size?: number;
    expr?: Expression;
  } = $props();
  const b = $derived(bouille ? parseBouille(bouille) : null);
  const custom = $derived(customAvatar(url, !!b));
  const id = $derived(avatar ?? [...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % 12);
</script>

{#if custom || !b}
  <Avatar {id} url={custom ?? url} {size} />
{:else}
  <span class="bq" style:width="{size}px" style:height="{size}px"><BouilleImg bouille={b} view="head" {expr} w={size} h={size} /></span>
{/if}

<style>
  .bq { display: block; border-radius: 50%; background: #f4efe2; overflow: hidden; flex: none; }
  .bq :global(svg) { width: 100%; height: 100%; display: block; }
  /* Dans un cadre d'avatar (coins arrondis), la Bouille suit la forme du cadre comme les images */
  :global(.avatar-frame) > .bq { border-radius: 11px; }
</style>
