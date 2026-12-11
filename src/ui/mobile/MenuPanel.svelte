<script lang="ts">
  import type { Editor } from '../../engine/editor';
  import type { UiPreference } from '../../lib/device';
  import { settings } from '../../lib/settings.svelte';
  import { href, navigate } from '../../lib/router.svelte';
  import { t } from '../../lib/i18n/t.svelte';
  import type { Key } from '../../lib/i18n/i18n.svelte';
  import type { FileActions } from '../common/types';
  import Icon from '../common/Icon.svelte';
  import type { IconName } from '../common/icons';
  import { openDialog, studio, toggleReference } from '../studio/studio.svelte';
  import { gestureHint } from '../../lib/drawPrefs.svelte';

  let { editor, files, tick, onclose }: { editor: Editor; files: FileActions; tick: number; onclose: () => void } = $props();
  const s = $derived((void tick, {
    bg: editor.doc.background, sel: editor.selection.active, clip: editor.hasClipboard, flipped: editor.viewFlipped,
    symX: editor.symmetry.x, symY: editor.symmetry.y, grid: editor.grid.on,
  }));
  const uis: UiPreference[] = ['auto', 'mobile', 'krita', 'paint'];
  const run = (f: () => void) => () => {
    f();
    onclose();
  };

  type Row = { icon: IconName; label: Key; run: () => void; on?: boolean; hint?: Key };
  // Les options principales de l'atelier, en liste : on voit tout d'un coup d'œil
  const rows = $derived<Row[]>([
    { icon: 'export', label: 'file.exportPng', run: run(() => files.exportImage('png')) },
    ...(files.timelapse ? [{ icon: 'film' as IconName, label: 'tl.menu' as Key, run: run(() => openDialog('timelapse')) }] : []),
    { icon: 'symmetry', label: 'sym.x', on: s.symX, run: () => editor.configure('symmetry', { x: !s.symX }) },
    { icon: 'symmetry', label: 'sym.y', on: s.symY, run: () => editor.configure('symmetry', { y: !s.symY }) },
    { icon: 'grid', label: 'grid.toggle', on: s.grid, run: () => editor.configure('grid', { on: !s.grid }) },
    { icon: 'flipH', label: 'view.flip', on: s.flipped, run: () => editor.flipView() },
    { icon: 'reference', label: 'ref.menu', on: studio.referenceOpen, run: run(() => toggleReference()) },
    ...(editor.sharedLayers ? [] : [
      { icon: 'canvasSize' as IconName, label: 'cs.menu' as Key, run: run(() => openDialog('canvasSize')) },
      { icon: 'scaleImage' as IconName, label: 'is.menu' as Key, run: run(() => openDialog('imageSize')) },
      ...(s.sel ? [{ icon: 'crop' as IconName, label: 'img.crop' as Key, run: run(() => editor.cropToSelection()) }] : []),
    ]),
    { icon: 'gear', label: 'menu.preferences', run: run(() => navigate('settings')) },
    { icon: 'monitor', label: 'm.studioMode', hint: 'm.studioModeHint', run: run(() => (settings.ui = 'krita')) },
    { icon: 'compass', label: 'where.title', run: run(() => openDialog('where')) },
    { icon: 'help', label: 'help.title', run: run(() => openDialog('help')) },
  ]);
</script>

<div class="menu">
  <ul class="rows">
    {#each rows as r (r.label)}
      <li>
        <button onclick={r.run} aria-pressed={r.on}>
          <Icon name={r.icon} size={22} />
          <span>{t(r.label)}{#if r.hint}<small>{t(r.hint)}</small>{/if}</span>
          {#if r.on !== undefined}<i class="sw" aria-hidden="true"></i>{/if}
        </button>
      </li>
    {/each}
  </ul>
  <h3>{t('m.view')}</h3>
  <div class="m-seg">
    <button onclick={run(() => editor.fit())}><Icon name="fit" size={18} /> {t('draw.fit')}</button>
    <button onclick={run(() => editor.setZoom(1))}>{t('draw.zoom100')}</button>
    <button onclick={run(() => editor.setRotation(0))}>{t('draw.resetRotation')}</button>
  </div>
  <h3>{t('m.selection')}</h3>
  <div class="m-seg">
    <button onclick={run(() => editor.selectAll())}>{t('select.all')}</button>
    <button onclick={run(() => editor.deselect())} disabled={!s.sel}>{t('select.none')}</button>
    <button onclick={run(() => editor.invertSelection())}>{t('select.invert')}</button>
    <button onclick={run(() => editor.copy())}>{t('select.copy')}</button>
    <button onclick={run(() => editor.paste())} disabled={!s.clip}>{t('select.paste')}</button>
  </div>
  <h3>{t('m.background')}</h3>
  <div class="m-seg">
    <button aria-pressed={s.bg !== null} onclick={() => editor.setBackground('#ffffff')}>{t('layers.bgWhite')}</button>
    <button aria-pressed={s.bg === null} onclick={() => editor.setBackground(null)}>{t('layers.bgTransparent')}</button>
  </div>
  <h3>{t('m.interface')}</h3>
  <div class="m-seg">
    {#each uis as u (u)}
      <button aria-pressed={settings.ui === u} onclick={() => (settings.ui = u)}>{t(`settings.ui.${u}`)}</button>
    {/each}
  </div>
  <h3>{t('m.gestures')}</h3>
  <p class="m-hint">{gestureHint()}</p>
  <a class="m-pill-btn home" href={href('home')}><Icon name="home" size={18} /> {t('m.home')}</a>
</div>

<style>
  .menu { padding: 8px 16px 14px; max-height: 62vh; overflow-y: auto; }
  h3 { font-size: 0.85rem; color: var(--m-soft); margin: 12px 0 6px; font-weight: 600; }
  .m-seg button { display: inline-flex; align-items: center; gap: 4px; }
  .home { margin-top: 14px; text-decoration: none; }
  .rows { list-style: none; margin: 6px 0 0; padding: 0; border-radius: 14px; background: var(--m-card); overflow: hidden; }
  .rows li + li { border-top: 1px solid var(--m-line); }
  .rows button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 48px; padding: 6px 14px; color: var(--m-ink); text-align: left; }
  .rows button:active { background: rgba(127, 127, 127, 0.12); }
  .rows span { flex: 1; display: grid; color: var(--m-text); font-size: 0.95rem; }
  .rows small { color: var(--m-soft); font-size: 0.78rem; }
  .sw { position: relative; width: 42px; height: 24px; border-radius: 12px; background: var(--m-line); flex: none; transition: background 0.15s; }
  .sw::after { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3); transition: translate 0.15s; }
  [aria-pressed='true'] .sw { background: var(--m-accent); }
  [aria-pressed='true'] .sw::after { translate: 18px 0; }
  [aria-pressed='true'] :global(svg) { color: var(--m-accent); }
</style>
