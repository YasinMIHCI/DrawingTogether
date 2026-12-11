<script lang="ts">
  import { t } from '../../lib/i18n/t.svelte';
  import type { Key } from '../../lib/i18n/i18n.svelte';
  import { drawPrefs } from '../../lib/drawPrefs.svelte';
  import { fold } from '../../lib/whereData';
  import { assignKey, checkKey, clearKey, formatKeys, resetAllKeys, resetKey, specFromEvent, type Command } from '../desktop/commands';

  /** Raccourcis clavier : liste par menu, « Changer » puis appuyer sur les touches voulues. */
  let { commands }: { commands: Record<string, Command> } = $props();

  const GROUPS: [string, Key][] = [
    ['tool.', 'tools.title'], ['brush.', 'tools.title'], ['file.', 'menu.file'], ['edit.', 'menu.edit'], ['image.', 'menu.image'],
    ['layer.', 'menu.layer'], ['select.', 'menu.select'], ['view.', 'menu.view'], ['filter.', 'menu.filters'], ['help.', 'menu.help'],
  ];
  let query = $state('');
  let recording = $state<string | null>(null);
  let message = $state('');

  const list = $derived.by(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const all = Object.values(commands).filter((c) => !/^view\.(theme|ui)\./.test(c.id));
    const match = (c: Command) => {
      const hay = fold(`${t(c.label)} ${(c.keys ?? []).map((k) => formatKeys(k)).join(' ')}`);
      return words.every((w) => hay.includes(w));
    };
    const groups = new Map<Key, Command[]>();
    for (const [prefix, label] of GROUPS) {
      const items = all.filter((c) => c.id.startsWith(prefix) && match(c));
      if (items.length) groups.set(label, [...(groups.get(label) ?? []), ...items]);
    }
    return [...groups];
  });

  function start(id: string) {
    recording = id;
    message = '';
  }

  // À l'écoute avant tout le reste (raccourcis de l'atelier, Échap de la fenêtre)
  $effect(() => {
    if (!recording) return;
    const id = recording;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      const plain = !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
      if (e.key === 'Escape' && plain) return void (recording = null);
      if ((e.key === 'Backspace' || e.key === 'Delete') && plain) {
        clearKey(id);
        recording = null;
        return;
      }
      const spec = specFromEvent(e);
      if (!spec) return;
      const check = checkKey(commands, id, spec);
      if ('reserved' in check) {
        message = t(check.reserved === 'browser' ? 'keys.browser' : 'keys.studio', { key: formatKeys(spec) });
        return;
      }
      message = check.taken ? t('keys.moved', { key: formatKeys(spec), cmd: t(check.taken.label) }) : '';
      assignKey(commands, id, spec);
      recording = null;
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });
</script>

<div class="keys-ed">
  <p class="intro">{t('keys.intro')}</p>
  <input class="search" type="search" bind:value={query} placeholder={t('keys.search')} aria-label={t('keys.search')} />
  {#if message}<p class="msg" role="status">{message}</p>{/if}
  <div class="groups">
    {#each list as [label, items] (label)}
      <h3>{t(label)}</h3>
      <ul>
        {#each items as c (c.id)}
          {@const custom = c.id in drawPrefs.keys}
          <li class:rec={recording === c.id}>
            <span class="name">{t(c.label)}{#if custom}<small>{t('keys.custom')}</small>{/if}</span>
            {#if recording === c.id}
              <span class="press" role="status">{t('keys.press')}</span>
            {:else}
              <span class="k">{#each c.keys ?? [] as k (k)}<kbd>{formatKeys(k)}</kbd>{:else}—{/each}</span>
            {/if}
            <span class="acts">
              {#if c.displayOnly}
                <small class="fixed">{t('keys.fixed')}</small>
              {:else}
                {#if custom}<button type="button" class="ghost" onclick={() => resetKey(c.id)} aria-label="{t('keys.reset')} : {t(c.label)}">{t('keys.reset')}</button>{/if}
                <button type="button" onclick={() => (recording === c.id ? (recording = null) : start(c.id))} aria-label="{t('keys.change')} : {t(c.label)}">{t('keys.change')}</button>
              {/if}
            </span>
          </li>
        {/each}
      </ul>
    {/each}
  </div>
  {#if Object.keys(drawPrefs.keys).length}
    <button type="button" class="reset-all" onclick={() => ((recording = null), resetAllKeys())}>{t('keys.resetAll')}</button>
  {/if}
</div>

<style>
  .keys-ed { display: grid; gap: 8px; min-width: 0; }
  .intro { margin: 0; font-size: 0.85rem; opacity: 0.8; }
  .search { font: inherit; color: inherit; background: transparent; border: 1px solid currentColor; border-radius: 8px; padding: 6px 10px; width: 100%; opacity: 0.9; }
  .msg { margin: 0; font-size: 0.85rem; font-weight: 600; }
  .groups { max-height: min(52vh, 520px); overflow-y: auto; padding-right: 4px; }
  h3 { margin: 10px 0 4px; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.04em; opacity: 0.7; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 8px; align-items: center; padding: 4px 2px; border-bottom: 1px solid rgba(127, 127, 127, 0.25); }
  li.rec { background: rgba(127, 127, 127, 0.15); }
  .name small { margin-left: 6px; font-size: 0.75rem; opacity: 0.7; font-style: italic; }
  .k { display: flex; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
  kbd { font: inherit; font-size: 0.8rem; padding: 0 6px; border: 1px solid rgba(127, 127, 127, 0.6); border-bottom-width: 2px; border-radius: 5px; white-space: nowrap; }
  .press { font-size: 0.8rem; font-weight: 600; max-width: 220px; }
  .acts { display: flex; gap: 4px; justify-content: flex-end; min-width: 76px; }
  .fixed { opacity: 0.6; font-size: 0.75rem; }
  button { font: inherit; font-size: 0.8rem; color: inherit; background: rgba(127, 127, 127, 0.15); border: 1px solid rgba(127, 127, 127, 0.5); border-radius: 6px; padding: 2px 8px; min-height: 28px; cursor: pointer; }
  button.ghost { background: transparent; }
  .reset-all { justify-self: start; }
  @media (max-width: 520px) {
    li { grid-template-columns: minmax(0, 1fr) auto; }
    .k, .press { grid-column: 1; justify-content: flex-start; }
    .acts { grid-column: 2; grid-row: 1 / span 2; }
  }
</style>
