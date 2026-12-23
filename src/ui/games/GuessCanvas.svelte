<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { Editor } from '../../engine/editor';
  import type { Room } from '../../net/room';
  import { GAME_H, GAME_W } from '../../games/modes';
  import { sendDrawing, watchDrawing } from '../../games/liveCanvas';
  import { screen } from '../../lib/screen.svelte';
  import { t } from '../../lib/i18n/t.svelte';
  import SimpleEditor from './SimpleEditor.svelte';

  /** Toile d'un tour de « Devine en direct » : éditeur pour celui qui dessine, image en direct pour les autres. */
  let { room, turnKey, drawer, onpicture }: {
    room: Room; turnKey: string; drawer: string;
    /** Le dessin terminé (petite image), pour le souvenir de fin de partie */
    onpicture: (get: () => string) => void;
  } = $props();
  const mine = untrack(() => drawer === room.me.id);
  const editor = mine ? new Editor({ width: GAME_W, height: GAME_H, historyBytes: (screen.info.coarse ? 48 : 128) * 2 ** 20 }) : null;
  let canvas = $state<HTMLCanvasElement>();

  function picture(): string {
    const c = document.createElement('canvas');
    c.width = GAME_W / 3;
    c.height = GAME_H / 3;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(editor ? editor.doc.layers[0].surface.canvas : canvas!, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }
  onMount(() => {
    onpicture(picture);
    return editor ? sendDrawing(room, editor, turnKey) : watchDrawing(room, canvas!, turnKey, drawer);
  });
</script>

{#if editor}
  <SimpleEditor {editor} />
{:else}
  <canvas bind:this={canvas} width={GAME_W} height={GAME_H} aria-label={t('guess.canvas')}></canvas>
{/if}

<style>
  canvas { display: block; width: 100%; height: 100%; object-fit: contain; border-radius: 14px; }
</style>
