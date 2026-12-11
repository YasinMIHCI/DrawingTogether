<script lang="ts">
  import { searchWhere, type OtherApp } from '../../lib/whereData';
  import { ORIGINS } from '../../lib/origins';
  import { drawPrefs } from '../../lib/drawPrefs.svelte';
  import { settings } from '../../lib/settings.svelte';
  import { uiStyle } from '../../lib/screen.svelte';
  import { t } from '../../lib/i18n/t.svelte';
  import { commandCatalog, formatKeys } from '../desktop/commands';

  /** « Où est l'outil X ? » : recherche d'un outil par son nom ici ou dans une autre appli. */
  let { autofocus = false }: { autofocus?: boolean } = $props();

  let query = $state('');
  let app = $state<OtherApp | ''>(drawPrefs.origin && drawPrefs.origin !== 'none' ? drawPrefs.origin : '');
  const apps = ORIGINS.filter((o) => o.name) as { id: OtherApp; name: string }[];
  const appName = $derived(apps.find((a) => a.id === app)?.name ?? '');
  const commands = commandCatalog();
  const lang = $derived(settings.locale);
  const touch = $derived(uiStyle() === 'mobile');
  const results = $derived(searchWhere(query));
</script>

<div class="where">
  <p class="intro">{t('where.intro')}</p>
  <!-- svelte-ignore a11y_autofocus -->
  <input class="search" type="search" bind:value={query} placeholder={t('where.placeholder')} aria-label={t('where.search')} {autofocus} />
  <div class="apps" role="group" aria-label={t('where.from')}>
    <span>{t('where.from')}</span>
    {#each apps as a (a.id)}
      <button type="button" aria-pressed={app === a.id} onclick={() => (app = app === a.id ? '' : a.id)}>{a.name}</button>
    {/each}
  </div>
  {#if results.length}
    <ul>
      {#each results as e (e.id)}
        {@const keys = !touch && e.cmd ? commands[e.cmd]?.keys : undefined}
        <li>
          <h3>{e.name[lang]}{#if keys?.length}<kbd>{formatKeys(keys[0])}</kbd>{/if}</h3>
          {#if app && e.apps[app]}<p class="theirs"><span>{t('where.theirs', { app: appName })}</span> {e.apps[app]}</p>{/if}
          {#if touch}
            <p class="here"><span>{t('where.touch')}</span> {e.touch[lang]}</p>
            <p class="other"><span>{t('where.desktop')}</span> {e.desktop[lang]}</p>
          {:else}
            <p class="here"><span>{t('where.desktop')}</span> {e.desktop[lang]}</p>
            <p class="other"><span>{t('where.touch')}</span> {e.touch[lang]}</p>
          {/if}
        </li>
      {/each}
    </ul>
  {:else}
    <p class="none" role="status">{t('where.none')}</p>
  {/if}
</div>

<style>
  .where { display: grid; gap: 10px; min-width: 0; }
  .intro { margin: 0; color: var(--ink-soft); font-size: 0.92rem; }
  .search { font: inherit; color: var(--ink); background: var(--surface-2); border: 2px solid var(--line); border-radius: 12px; padding: 10px 12px; width: 100%; min-height: 44px; }
  .search:focus-visible { border-color: var(--accent); outline: none; }
  .apps { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; font-size: 0.85rem; }
  .apps span { color: var(--ink-soft); margin-right: 2px; }
  .apps button { font: inherit; color: var(--ink); background: var(--surface-2); border: 1px solid var(--line); border-radius: 999px; min-height: 32px; padding: 0 12px; cursor: pointer; }
  .apps button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 700; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  li { background: var(--surface-2); border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; display: grid; gap: 4px; }
  h3 { margin: 0; font-size: 1rem; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  kbd { font: inherit; font-size: 0.8rem; font-weight: 600; padding: 1px 7px; border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 6px; background: var(--surface); }
  p { margin: 0; font-size: 0.9rem; overflow-wrap: anywhere; }
  p span { color: var(--ink-soft); font-weight: 600; }
  .theirs { color: var(--ink); }
  .theirs span { color: var(--accent-text, var(--accent)); }
  .other { color: var(--ink-soft); font-size: 0.82rem; }
  .none { color: var(--ink-soft); }
</style>
