<script lang="ts">
  import { fly } from 'svelte/transition';
  import { bubbles, dismissBubble } from '../social/store.svelte';
  import { reducedMotion } from '../lib/motion.svelte';
  import { t } from '../lib/i18n/t.svelte';
  import PlayerAvatar from './PlayerAvatar.svelte';

  /** Bulles des messages reçus pendant qu'on est ailleurs dans l'appli : un clic ouvre la discussion. */
</script>

<div class="bubbles" role="status" aria-live="polite">
  {#each bubbles.list as b (b.key)}
    <div class="bubble" transition:fly={{ y: 16, duration: reducedMotion() ? 0 : 180 }}>
      <a href="#/messages/{b.conversation}" onclick={() => dismissBubble(b.key)}>
        <PlayerAvatar seed={b.who?.id} url={b.avatar} bouille={b.who?.bouille} size={36} />
        <span class="txt"><b>{b.title}</b><span>{b.text}</span></span>
      </a>
      <button class="close" aria-label={t('msg.bubbleClose')} title={t('msg.bubbleClose')} onclick={() => dismissBubble(b.key)}>×</button>
    </div>
  {/each}
</div>

<style>
  .bubbles {
    position: fixed; z-index: 70; right: 12px; bottom: calc(12px + var(--tab-h));
    display: flex; flex-direction: column; gap: 8px; width: min(340px, calc(100vw - 24px)); pointer-events: none;
  }
  .bubble {
    pointer-events: auto; display: flex; align-items: center; gap: 4px; background: var(--surface); color: var(--ink);
    border: 2px solid var(--line); border-radius: 16px; box-shadow: 0 6px 20px rgba(0, 0, 0, 0.18); padding: 6px 4px 6px 8px;
  }
  a { flex: 1; min-width: 0; display: flex; gap: 10px; align-items: center; color: inherit; text-decoration: none; }
  .txt { display: grid; min-width: 0; }
  .txt b, .txt span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .txt span { color: var(--ink-soft); font-size: 0.9rem; }
  .close { flex: none; width: 32px; height: 32px; border: 0; border-radius: 50%; background: none; color: var(--ink-soft); font-size: 1.3rem; cursor: pointer; }
  .close:hover { background: var(--surface-2); }
</style>
