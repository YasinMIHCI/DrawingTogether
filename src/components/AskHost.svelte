<script lang="ts">
  import { answer, asking } from '../lib/ask.svelte';
  import { t } from '../lib/i18n/t.svelte';

  let dialog = $state<HTMLDialogElement>();
  let value = $state('');
  const q = $derived(asking.q);
  $effect(() => {
    if (!q || !dialog) return;
    value = q.input ?? '';
    // showModal : le focus reste dans la fenêtre et revient ensuite où il était
    if (!dialog.open) dialog.showModal();
    const field = dialog.querySelector('input');
    if (field) requestAnimationFrame(() => field.select());
  });
</script>

{#if q}
  <!-- Les touches ne vont pas jusqu'aux raccourcis de l'éditeur, sous la fenêtre -->
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <dialog bind:this={dialog} aria-labelledby="ask-text" onclose={() => answer(null)} onkeydown={(e) => e.stopPropagation()}
    onclick={(e) => e.target === dialog && answer(null)}>
    <form onsubmit={(e) => { e.preventDefault(); answer(value); }}>
      <p id="ask-text">{q.text}</p>
      {#if q.input !== undefined}<input type="text" bind:value readonly={q.readonly} maxlength={q.readonly ? undefined : 60} aria-labelledby="ask-text" />{/if}
      <div class="actions">
        {#if q.cancel}<button type="button" class="btn" onclick={() => answer(null)}>{t(q.cancel)}</button>{/if}
        <button class="btn" class:primary={!q.danger} class:danger={q.danger}>{t(q.ok)}</button>
      </div>
    </form>
  </dialog>
{/if}
<div class="live" role="status">
  {#if asking.toast}<p class="toast" class:bad={asking.toast.bad}>{asking.toast.text}</p>{/if}
</div>

<style>
  dialog { width: min(400px, calc(100% - 32px)); padding: 0; border: 2.5px solid var(--outline); border-radius: 20px 16px 21px 15px; background: var(--surface); color: var(--ink); box-shadow: 0 4px 0 var(--outline), 0 16px 50px rgba(0, 0, 0, 0.3); }
  dialog::backdrop { background: rgba(0, 0, 0, 0.45); }
  form { display: grid; gap: 16px; padding: 20px; }
  p { margin: 0; font-weight: 600; font-size: 1.05rem; overflow-wrap: anywhere; }
  input { font: inherit; width: 100%; color: var(--ink); padding: 10px 12px; border: 2px solid var(--line); border-radius: 12px; background: var(--surface-2); }
  .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; }
  .btn { font: inherit; font-weight: 700; min-height: 46px; padding: 0 18px; border: 2px solid var(--line); border-radius: 12px; background: var(--surface); color: var(--ink); cursor: pointer; }
  .btn.primary { background: var(--accent); border-color: var(--outline); color: var(--accent-ink); box-shadow: 0 2px 0 var(--outline); }
  .btn.danger { background: #b42f22; border-color: var(--outline); color: #fff; box-shadow: 0 2px 0 var(--outline); }
  @media (max-width: 420px) { .btn { flex: 1; } }
  .live { position: fixed; left: 16px; right: 16px; bottom: calc(24px + var(--tab-h)); z-index: 90; display: grid; justify-items: center; pointer-events: none; }
  .toast { padding: 11px 18px; border-radius: 14px; background: #2a211c; color: #fff; font-size: 0.95rem; font-weight: 700; text-align: center; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.3); animation: up 0.18s ease-out; }
  .toast.bad { background: #8a1f0e; }
  @keyframes up { from { opacity: 0; transform: translateY(10px); } }
</style>
