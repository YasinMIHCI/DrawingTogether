<script lang="ts">
  import { fly } from 'svelte/transition';
  import { flip } from 'svelte/animate';
  import Avatar from '../../components/Avatar.svelte';
  import { markRead, sendMessage } from '../../social/api';
  import { dismissPopup, popups, type MsgPopup } from '../../social/popups.svelte';
  import { refreshCounts } from '../../social/store.svelte';
  import { reducedMotion } from '../../lib/motion.svelte';
  import { t } from '../../lib/i18n/t.svelte';

  /**
   * Bulles de nouveaux messages, en bas à droite (en haut sur téléphone), comme sur Discord : qui écrit, l'aperçu,
   * une réponse rapide sans quitter la page, et un clic pour ouvrir la discussion. Elles partent seules au bout de
   * quelques secondes, sauf quand la souris est dessus ou qu'on est en train de répondre.
   */
  const LIFE = 8000;
  let drafts = $state<Record<string, string>>({});
  let sent = $state<Record<string, boolean>>({});
  let held = $state<Record<string, boolean>>({});

  // Minuteur par bulle : relancé à chaque nouveau message (bump), suspendu tant qu'on la survole ou qu'on y écrit
  $effect(() => {
    const timers = popups.map((p) => {
      void p.bump;
      if (held[p.conv] || drafts[p.conv]) return 0;
      return window.setTimeout(() => dismissPopup(p.conv), LIFE);
    });
    return () => timers.forEach((x) => x && clearTimeout(x));
  });

  function open(p: MsgPopup) {
    dismissPopup(p.conv);
    location.hash = `#/messages/${p.conv}`;
  }
  async function reply(p: MsgPopup, e: SubmitEvent) {
    e.preventDefault();
    const body = (drafts[p.conv] ?? '').trim();
    if (!body) return;
    try {
      await sendMessage(p.conv, body);
      await markRead(p.conv).catch(() => {});
      refreshCounts();
      drafts[p.conv] = '';
      sent[p.conv] = true;
      setTimeout(() => {
        sent[p.conv] = false;
        dismissPopup(p.conv);
      }, 1100);
    } catch {
      open(p);
    }
  }
  function keys(p: MsgPopup, e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      drafts[p.conv] = '';
      dismissPopup(p.conv);
    }
  }
</script>

<section class="pops" aria-live="polite" aria-label={t('pop.region')}>
  {#each popups as p (p.conv)}
    <article class="pop" animate:flip={{ duration: reducedMotion() ? 0 : 200 }} transition:fly={{ x: 60, duration: reducedMotion() ? 0 : 220 }}
      onpointerenter={() => (held[p.conv] = true)} onpointerleave={() => (held[p.conv] = false)}
      onfocusin={() => (held[p.conv] = true)} onfocusout={() => (held[p.conv] = false)}>
      <button class="body" onclick={() => open(p)} title={t('pop.open')}>
        <span class="av"><Avatar id={0} url={p.avatar} size={40} /></span>
        <span class="txt">
          <span class="head"><b>{p.name}</b>{#if p.group}<span class="grp"># {p.group}</span>{/if}</span>
          {#each p.lines as l, i (i)}<span class="line">{l}</span>{/each}
          {#if p.count > p.lines.length}<span class="more">{t('pop.more', { n: String(p.count - p.lines.length) })}</span>{/if}
        </span>
      </button>
      <button class="x" onclick={() => dismissPopup(p.conv)} aria-label={t('pop.close')} title={t('pop.close')}>✕</button>
      {#if sent[p.conv]}
        <p class="sent" role="status">✓ {t('pop.sent')}</p>
      {:else}
        <form class="reply" onsubmit={(e) => reply(p, e)}>
          <input type="text" maxlength="2000" bind:value={drafts[p.conv]} placeholder={t('pop.reply', { name: p.group ?? p.name })}
            aria-label={t('pop.reply', { name: p.group ?? p.name })} onkeydown={(e) => keys(p, e)} />
          <button class="send" disabled={!drafts[p.conv]?.trim()} aria-label={t('msg.send')}>➤</button>
        </form>
      {/if}
      {#if !held[p.conv] && !drafts[p.conv]}
        {#key p.bump}<span class="life" style:animation-duration="{LIFE}ms" aria-hidden="true"></span>{/key}
      {/if}
    </article>
  {/each}
</section>

<style>
  .pops {
    position: fixed; right: 16px; bottom: calc(16px + var(--tab-h, 0px)); z-index: 9500; width: min(340px, calc(100vw - 24px));
    display: flex; flex-direction: column-reverse; gap: 8px; pointer-events: none;
  }
  .pop {
    position: relative; pointer-events: auto; overflow: hidden; border-radius: 14px; background: #2b2d31; color: #f2f3f5;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35); border-left: 4px solid var(--accent, #5865f2);
  }
  .body { display: flex; gap: 10px; width: 100%; padding: 10px 34px 6px 10px; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .body:hover { background: rgba(255, 255, 255, 0.04); }
  .av { flex: none; width: 40px; height: 40px; border-radius: 50%; overflow: hidden; display: block; }
  .av :global(img), .av :global(svg) { display: block; width: 40px; height: 40px; object-fit: cover; border-radius: 50%; }
  .txt { display: grid; gap: 1px; min-width: 0; }
  .head { display: flex; gap: 6px; align-items: baseline; min-width: 0; }
  .head b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .grp { font-size: 0.75rem; color: #b5bac1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .line { font-size: 0.9rem; color: #dbdee1; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; }
  .more { font-size: 0.75rem; color: #b5bac1; }
  .x { position: absolute; top: 6px; right: 6px; width: 26px; height: 26px; border: 0; border-radius: 50%; background: none; color: #b5bac1; cursor: pointer; font-size: 0.85rem; }
  .x:hover { background: rgba(255, 255, 255, 0.1); color: #fff; }
  .reply { display: flex; gap: 6px; padding: 0 10px 10px 60px; }
  .reply input { flex: 1; min-width: 0; border: 0; border-radius: 8px; padding: 7px 10px; background: #383a40; color: #f2f3f5; font: inherit; font-size: 0.88rem; }
  .reply input::placeholder { color: #949ba4; }
  .reply input:focus { outline: 2px solid var(--accent, #5865f2); }
  .send { border: 0; border-radius: 8px; width: 34px; background: var(--accent, #5865f2); color: #fff; cursor: pointer; }
  .send:disabled { opacity: 0.4; cursor: default; }
  .sent { margin: 0; padding: 0 10px 10px 60px; color: #57f287; font-weight: 700; font-size: 0.88rem; }
  .life { position: absolute; left: 0; bottom: 0; height: 3px; width: 100%; background: var(--accent, #5865f2); transform-origin: left; animation: life linear forwards; opacity: 0.7; }
  @keyframes life { from { transform: scaleX(1); } to { transform: scaleX(0); } }
  @media (max-width: 760px) {
    .pops { top: max(8px, env(safe-area-inset-top)); bottom: auto; right: 12px; flex-direction: column; }
  }
  @media (prefers-reduced-motion: reduce) { .life { display: none; } }
</style>
