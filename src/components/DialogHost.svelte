<script lang="ts">
  import { dialogs, settle, type DialogRequest } from '../lib/dialog.svelte';
  import { modal } from '../lib/modal';
  import { t } from '../lib/i18n/t.svelte';

  /** Affiche les fenêtres demandées par `ask`, `tell`, `askText` et `showCopy`, une à la fois. */
  const current = $derived(dialogs.queue[0] ?? null);
  let value = $state('');
  let copied = $state(false);
  let field = $state<HTMLInputElement | HTMLTextAreaElement>();

  $effect.pre(() => {
    const r = current;
    copied = false;
    value = r && (r.kind === 'askText' || r.kind === 'copy') ? r.value : '';
  });

  function finish(r: DialogRequest, ok: boolean) {
    settle(r.id);
    if (r.kind === 'ask') r.done(ok);
    else if (r.kind === 'askText') r.done(ok ? value : null);
    else r.done();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      copied = true;
    } catch {
      // Presse-papiers refusé : le texte reste sélectionné, prêt pour un copier manuel
      field?.focus();
      field?.select();
    }
  }
  const select = (node: HTMLInputElement | HTMLTextAreaElement) => {
    node.select();
  };
</script>

{#if current}
  {@const r = current}
  {#key r.id}
    <div class="dlg-bg" role="presentation" onclick={(e) => e.target === e.currentTarget && finish(r, false)}>
      <div class="dlg" role={r.kind === 'ask' || r.kind === 'tell' ? 'alertdialog' : 'dialog'} aria-labelledby="dlg-text" use:modal={() => finish(r, false)}>
        <form onsubmit={(e) => { e.preventDefault(); finish(r, true); }}>
          <p id="dlg-text">{r.text}</p>
          {#if r.kind === 'askText'}
            <!-- svelte-ignore a11y_autofocus -->
            <input bind:this={field} type="text" bind:value maxlength="60" autofocus use:select aria-labelledby="dlg-text" />
          {:else if r.kind === 'copy'}
            {#if r.value.includes('\n')}
              <textarea bind:this={field} readonly rows="6" value={r.value} use:select aria-labelledby="dlg-text"></textarea>
            {:else}
              <input bind:this={field} type="text" readonly value={r.value} use:select aria-labelledby="dlg-text" />
            {/if}
          {/if}
          <div class="acts">
            {#if r.kind === 'ask' || r.kind === 'askText'}
              <!-- Action destructrice : le focus part sur « Annuler » -->
              <!-- svelte-ignore a11y_autofocus -->
              <button type="button" onclick={() => finish(r, false)} autofocus={r.kind === 'ask' && r.danger}>{t('dlg.cancel')}</button>
              <!-- svelte-ignore a11y_autofocus -->
              <button type="submit" class="primary" class:danger={r.kind === 'ask' && r.danger} autofocus={r.kind === 'ask' && !r.danger}>
                {(r.kind === 'ask' && r.ok) || t('dlg.ok')}
              </button>
            {:else if r.kind === 'copy'}
              <button type="button" onclick={copy}>{copied ? t('dlg.copied') : t('dlg.copy')}</button>
              <!-- svelte-ignore a11y_autofocus -->
              <button type="submit" class="primary" autofocus>{t('dlg.close')}</button>
            {:else}
              <!-- svelte-ignore a11y_autofocus -->
              <button type="submit" class="primary" autofocus>{t('dlg.ok')}</button>
            {/if}
          </div>
        </form>
      </div>
    </div>
  {/key}
{/if}

<style>
  .dlg-bg { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 16px; background: rgba(0, 0, 0, 0.45); animation: fade 0.12s ease-out; }
  .dlg {
    width: min(400px, 100%); max-height: 100%; overflow-y: auto; padding: 18px; border-radius: 18px;
    background: var(--surface, #fff); color: var(--ink, #2f3438); box-shadow: 0 14px 44px rgba(0, 0, 0, 0.3);
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; animation: pop 0.16s ease-out;
  }
  form { display: grid; gap: 14px; }
  p { margin: 0; font-size: 1rem; line-height: 1.45; white-space: pre-line; overflow-wrap: anywhere; }
  input, textarea { font: inherit; width: 100%; min-width: 0; padding: 10px 12px; border-radius: 12px; border: 2px solid var(--line, #dcded8); background: var(--surface-2, #f3f4f1); color: inherit; }
  textarea { font-family: ui-monospace, monospace; font-size: 0.8rem; resize: vertical; }
  .acts { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
  button { font: inherit; font-weight: 700; min-height: 44px; padding: 0 18px; border-radius: 12px; border: 2px solid var(--line, #dcded8); background: var(--surface, #fff); color: inherit; cursor: pointer; }
  .primary { background: var(--accent, #2d821f); border-color: var(--accent, #2d821f); color: var(--accent-ink, #fff); }
  .primary.danger { background: var(--danger-bg, #b42f22); border-color: var(--danger-bg, #b42f22); color: #fff; }
  @keyframes fade { from { opacity: 0; } }
  @keyframes pop { from { opacity: 0; scale: 0.96; } }
  @media (prefers-reduced-motion: reduce) { .dlg-bg, .dlg { animation: none; } }
</style>
