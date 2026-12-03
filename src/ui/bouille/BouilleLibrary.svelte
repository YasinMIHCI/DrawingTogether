<script lang="ts">
  import { onMount } from 'svelte';
  import { parseBouille, type BouilleData } from '../../bouille/model';
  import { renderBouille } from '../../bouille/render';
  import { STARTERS, SAVED_MAX, addSaved, decodeShare, encodeShare, hasPaint, listSaved, removeSaved, shareLink, type SavedBouille } from '../../bouille/library';
  import QrCode from '../room/QrCode.svelte';
  import { t } from '../../lib/i18n/t.svelte';
  import type { Key } from '../../lib/i18n/i18n.svelte';

  /**
   * Mes Bouilles : modèles de départ, Bouilles enregistrées sur cet appareil, partage par code / lien / QR code
   * et import d'un code reçu. Choisir une Bouille la charge dans le créateur (annulable avec Ctrl+Z).
   */
  let { bouille, onpick, onclose, tab: start = 'start' }: {
    bouille: BouilleData; onpick: (b: BouilleData) => void; onclose: () => void; tab?: 'start' | 'saved' | 'share';
  } = $props();

  let tab = $state<'start' | 'saved' | 'share'>((() => start)());
  let saved = $state<SavedBouille[]>(listSaved());
  let name = $state('');
  let msg = $state('');
  let code = $state('');
  let copied = $state(false);
  let paste = $state('');
  let bad = $state(false);
  let closeBtn = $state<HTMLButtonElement>();

  const starters = STARTERS.map((s) => ({ id: s.id, b: s.b() }));
  const head = (b: BouilleData) => renderBouille(b, { view: 'head' });

  onMount(() => {
    closeBtn?.focus({ preventScroll: true });
    encodeShare(bouille).then((c) => (code = c), () => (code = ''));
  });

  function save() {
    const r = addSaved(bouille, name || t('lib.untitled'));
    if (!r) return (msg = t('lib.full', { n: String(SAVED_MAX) }));
    saved = r.list;
    name = '';
    msg = r.noPaint ? t('lib.savedNoPaint') : t('lib.savedOk');
  }
  function remove(s: SavedBouille) {
    if (confirm(t('lib.deleteAsk', { name: s.name }))) saved = removeSaved(s.id);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(shareLink(code));
      copied = true;
      setTimeout(() => (copied = false), 1800);
    } catch {
      /* le lien reste sélectionnable */
    }
  }
  async function importCode() {
    const b = await decodeShare(paste);
    bad = !b;
    if (b) onpick(b);
  }
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && onclose()} />

<div class="lib-bg" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class="lib" role="dialog" aria-modal="true" aria-labelledby="lib-title">
    <header>
      <h2 id="lib-title">📚 {t('lib.title')}</h2>
      <button class="x" bind:this={closeBtn} onclick={onclose} aria-label={t('peek.close')}>✕</button>
    </header>
    <div class="tabs" role="tablist">
      {#each [['start', 'lib.starters'], ['saved', 'lib.saved'], ['share', 'lib.share']] as const as [id, label] (id)}
        <button role="tab" aria-selected={tab === id} class:on={tab === id} onclick={() => (tab = id)}>{t(label)}</button>
      {/each}
    </div>

    {#if tab === 'start'}
      <p class="note">{t('lib.startersNote')}</p>
      <div class="grid">
        {#each starters as s (s.id)}
          <button class="card" onclick={() => onpick(s.b)}>
            <span class="face">{@html head(s.b)}</span>
            <span>{t(`lib.starter.${s.id}` as Key)}</span>
          </button>
        {/each}
      </div>
    {:else if tab === 'saved'}
      <form class="row" onsubmit={(e) => { e.preventDefault(); save(); }}>
        <input type="text" bind:value={name} maxlength="40" placeholder={t('lib.namePh')} aria-label={t('lib.namePh')} />
        <button class="act primary" type="submit">＋ {t('lib.saveThis')}</button>
      </form>
      {#if msg}<p class="note" role="status">{msg}</p>{/if}
      {#if !saved.length}<p class="note">{t('lib.empty')}</p>{/if}
      <div class="grid">
        {#each saved as s (s.id)}
          {@const sb = parseBouille(s.data)}
          {#if sb}
            <div class="card">
              <button class="pick" onclick={() => onpick(sb)} title={t('lib.use')}>
                <span class="face">{@html head(sb)}</span>
                <span class="name">{s.name}</span>
              </button>
              <button class="del" onclick={() => remove(s)} aria-label="{t('lib.delete')} {s.name}" title={t('lib.delete')}>🗑</button>
            </div>
          {/if}
        {/each}
      </div>
      <p class="note small">{t('lib.deviceNote')}</p>
    {:else}
      <div class="share">
        {#if code}
          <QrCode text={shareLink(code)} size={190} />
          <div class="share-txt">
            <p class="note">{t('lib.shareNote')}</p>
            <input class="code" readonly value={shareLink(code)} aria-label={t('lib.link')} onfocus={(e) => e.currentTarget.select()} />
            <button class="act primary" onclick={copy}>{copied ? `✓ ${t('lib.copied')}` : `🔗 ${t('lib.copy')}`}</button>
            {#if hasPaint(bouille)}<p class="note small">{t('lib.noPaint')}</p>{/if}
          </div>
        {/if}
      </div>
      <h3>{t('lib.import')}</h3>
      <form class="row" onsubmit={(e) => { e.preventDefault(); importCode(); }}>
        <input type="text" bind:value={paste} placeholder={t('lib.pastePh')} aria-label={t('lib.pastePh')} aria-invalid={bad} oninput={() => (bad = false)} />
        <button class="act primary" type="submit" disabled={!paste.trim()}>{t('lib.open')}</button>
      </form>
      {#if bad}<p class="note err" role="alert">{t('lib.badCode')}</p>{/if}
    {/if}
  </div>
</div>

<style>
  .lib-bg { --orange: #f28c1d; --ink-b: #2c2a33; position: fixed; inset: 0; z-index: 75; background: rgba(0, 0, 0, 0.4); display: grid; place-items: center; padding: 12px; }
  .lib { background: #f7edd5; color: var(--ink-b); border-radius: 22px; padding: 16px; width: min(620px, 100%); max-height: 100%; overflow: auto; display: grid; gap: 12px; align-content: start; }
  header { display: flex; align-items: center; justify-content: space-between; }
  h2 { margin: 0; }
  h3 { margin: 4px 0 0; font-size: 1rem; }
  .x { width: 40px; height: 40px; border-radius: 50%; border: 0; background: #fff; font-size: 1.1rem; cursor: pointer; color: inherit; }
  .tabs { display: flex; gap: 6px; background: rgba(0, 0, 0, 0.06); padding: 4px; border-radius: 14px; }
  .tabs button { flex: 1; border: 0; border-radius: 10px; padding: 8px; font: inherit; font-weight: 800; background: none; cursor: pointer; color: inherit; }
  .tabs .on { background: #fff; box-shadow: 0 2px 0 rgba(0, 0, 0, 0.08); }
  .note { margin: 0; color: #7a6a4a; font-size: 0.9rem; }
  .small { font-size: 0.8rem; }
  .err { color: #b3261e; font-weight: 700; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px; }
  .card { position: relative; display: grid; justify-items: center; gap: 2px; border: 0; border-radius: 16px; background: #fff; padding: 8px 6px; font: inherit; font-weight: 800; font-size: 0.85rem; cursor: pointer; color: inherit; box-shadow: 0 3px 0 rgba(0, 0, 0, 0.08); }
  button.card:hover, .pick:hover { outline: 3px solid #f5b425; }
  .pick { display: grid; justify-items: center; gap: 2px; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; border-radius: 12px; width: 100%; }
  .face { width: 84px; height: 84px; display: block; }
  .face :global(svg) { width: 100%; height: 100%; }
  .name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .del { position: absolute; top: 4px; right: 4px; width: 30px; height: 30px; border-radius: 50%; border: 0; background: #f7edd5; cursor: pointer; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; }
  .row input, .code { flex: 1; min-width: 160px; border: 2px solid #ecdcb6; border-radius: 12px; padding: 10px 12px; font: inherit; background: #fff; color: inherit; }
  .code { width: 100%; font-size: 0.8rem; }
  .act { border: 0; border-radius: 14px; padding: 10px 14px; font: inherit; font-weight: 800; background: #fff; color: var(--ink-b); cursor: pointer; box-shadow: 0 3px 0 rgba(0, 0, 0, 0.1); }
  .act.primary { background: linear-gradient(#f6a83a, var(--orange)); color: #fff; }
  .act:disabled { opacity: 0.5; cursor: default; }
  .share { display: flex; gap: 14px; align-items: center; flex-wrap: wrap; }
  .share-txt { flex: 1; min-width: 200px; display: grid; gap: 8px; }
</style>
