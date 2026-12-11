<script lang="ts">
  import { onMount } from 'svelte';
  import './mobile.css';
  import type { Editor } from '../../engine/editor';
  import { brushPrefs, brushSettings } from '../../lib/brushPrefs.svelte';
  import { screen } from '../../lib/screen.svelte';
  import { t } from '../../lib/i18n/t.svelte';
  import { backTarget } from '../../lib/backTarget';
  import type { FileActions } from '../common/types';
  import Icon from '../common/Icon.svelte';
  import type { IconName } from '../common/icons';
  import ToolsPanel, { type ToolChoice } from './ToolsPanel.svelte';
  import BrushPanel from './BrushPanel.svelte';
  import ColorPanel from './ColorPanel.svelte';
  import LayersPanel from './LayersPanel.svelte';
  import LayerMenu from './LayerMenu.svelte';
  import OptionStrip from './OptionStrip.svelte';
  import MenuPanel from './MenuPanel.svelte';
  import FilePanel from './FilePanel.svelte';
  import FilterPanel from './FilterPanel.svelte';
  import TextPanel from './TextPanel.svelte';
  import { studio } from '../studio/studio.svelte';

  let { editor, files, status, coverTop = 0 }: { editor: Editor; files: FileActions; status: string; coverTop?: number } = $props();

  // L'éditeur n'est pas réactif : on relit son état à chaque notification.
  let tick = $state(0);
  // Retour vers la page d'où l'on vient (ex. « Mes dessins »), sinon l'accueil
  const back = $derived(backTarget());
  const backTitle = $derived(back.route === 'home' ? t('m.home') : t('m.backTo', { page: t(back.label) }));
  let topEl = $state<HTMLElement>();
  let dockEl = $state<HTMLElement>();
  onMount(() => {
    editor.setBrush(brushSettings(brushPrefs.selected.brush), 'brush');
    editor.setBrush(brushSettings(brushPrefs.selected.eraser), 'eraser');
    const off = editor.subscribe(() => tick++);
    // La toile s'affiche entière entre la barre du haut et les outils du bas (pas dessous)
    const ro = new ResizeObserver(() => measure());
    if (topEl) ro.observe(topEl);
    if (dockEl) ro.observe(dockEl);
    const first = requestAnimationFrame(() => {
      measure();
      editor.fit();
    });
    return () => (off(), ro.disconnect(), cancelAnimationFrame(first));
  });
  // La page peut poser un élément sur le haut de la toile (pastille de salle) : on remesure
  $effect(() => {
    void coverTop;
    measure();
  });
  /** Bords recouverts par les barres flottantes (mesurés quand aucun panneau n'est ouvert). */
  function measure() {
    if (!topEl || !dockEl || shownPanel) return;
    const root = topEl.parentElement?.getBoundingClientRect();
    if (!root?.height) return;
    editor.fitInsets = {
      top: Math.max(0, topEl.getBoundingClientRect().bottom - root.top, coverTop),
      bottom: Math.max(0, root.bottom - dockEl.getBoundingClientRect().top),
      left: 0,
      right: 0,
    };
  }

  type Panel = 'tools' | 'brushes' | 'color' | 'layerMenu' | 'menu' | 'file' | 'filter' | 'effect';
  let panel = $state<Panel | null>(null);
  let layersOpen = $state(false);

  const s = $derived.by(() => {
    void tick;
    return {
      tool: editor.tool,
      smart: editor.selectOpts.kind === 'smart',
      color: editor.color,
      canUndo: editor.history.canUndo,
      canRedo: editor.history.canRedo,
      textRequest: editor.textRequest !== null,
      filtering: editor.filterSession !== null,
      notice: editor.notice,
    };
  });

  // Tablette : panneaux plus larges, roue de couleur plus grande
  const tablet = $derived(Math.min(screen.info.width, screen.info.height) >= 600);
  const wheelSize = $derived(Math.min(tablet ? 320 : 280, screen.info.width - 72));

  $effect(() => {
    if (!s.notice) return;
    const id = setTimeout(() => {
      editor.notice = null;
      editor.notify();
    }, 2500);
    return () => clearTimeout(id);
  });

  const toggle = (p: Panel) => (panel = panel === p ? null : p);
  function pickTool(c: ToolChoice) {
    if (c === 'smartLasso') {
      editor.configure('selectOpts', { kind: 'smart' });
      editor.setTool('select');
      panel = null;
      return;
    }
    if (c === 'filters' || c === 'effects') {
      panel = c === 'filters' ? 'filter' : 'effect';
      return;
    }
    editor.setTool(c);
    panel = null;
  }
  const brushOrEraser = () => editor.setTool(s.tool === 'eraser' ? 'brush' : 'eraser');

  const bar: { id: Panel | 'swap' | 'layers'; icon: IconName; label: Parameters<typeof t>[0] }[] = [
    { id: 'swap', icon: 'swap', label: 'm.toggleEraser' },
    { id: 'tools', icon: 'tools', label: 'm.tools' },
    { id: 'brushes', icon: 'brushes', label: 'm.brushes' },
    { id: 'color', icon: 'plus', label: 'm.color' },
    { id: 'layers', icon: 'layers', label: 'm.layers' },
  ];
  const isActive = (id: string) => (id === 'layers' ? layersOpen : panel === id);
  // Nom de l'outil touché, affiché un instant au-dessus de la barre (les boutons n'ont que des icônes)
  let tip = $state<{ i: number; label: string; n: number } | null>(null);
  let tipTimer: ReturnType<typeof setTimeout> | undefined;
  function showTip(id: string) {
    const i = bar.findIndex((b) => b.id === id);
    if (i < 0) return;
    clearTimeout(tipTimer);
    tip = { i, label: t(bar[i].label), n: (tip?.n ?? 0) + 1 };
    tipTimer = setTimeout(() => (tip = null), 1300);
  }

  function barTap(id: Panel | 'swap' | 'layers') {
    if (id === 'swap') brushOrEraser();
    else if (id === 'layers') {
      layersOpen = !layersOpen;
      if (panel === 'layerMenu' && !layersOpen) panel = null;
    } else toggle(id);
  }
  // Le panneau des filtres reste ouvert tant qu'un filtre est en cours
  const shownPanel = $derived<Panel | 'text' | null>(s.textRequest ? 'text' : s.filtering && panel !== 'effect' ? 'filter' : panel);
  const modal = $derived(shownPanel !== null && shownPanel !== 'filter' && shownPanel !== 'effect' && shownPanel !== 'text');

  // Clavier (tablette avec clavier, ordinateur tactile) : Échap referme le panneau ouvert
  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    // Filtre ou effet : Échap annule l'aperçu (l'atelier l'a peut-être déjà fait) et ferme le panneau
    if (s.filtering || panel === 'filter' || panel === 'effect') {
      editor.cancelFilter();
      panel = null;
      e.preventDefault();
      return;
    }
    if (e.defaultPrevented) return;
    if (panel && modal) panel = null;
    else if (layersOpen) layersOpen = false;
    else return;
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={onKey} />

<div class="m root" class:tablet class:layers-open={layersOpen} class:ui-hidden={studio.uiHidden}>
  {#if studio.uiHidden}
    <!-- Interface masquée (tape à 4 doigts) : un seul bouton pour la ramener -->
    <button class="m-icon-btn round show-ui" onclick={() => (studio.uiHidden = false)} aria-label={t('m.showUi')} title={t('m.showUi')}><Icon name="sidebar" /></button>
  {/if}
  <div class="top" bind:this={topEl}>
    <a class="m-icon-btn back" href={back.hash} aria-label={backTitle} title={backTitle}><Icon name="back" size={30} /></a>
    <div class="right">
      <div class="pill">
        <button class="m-icon-btn" onclick={() => editor.undo()} disabled={!s.canUndo} aria-label={t('m.undo')}><Icon name="undo" /></button>
        <button class="m-icon-btn" onclick={() => editor.redo()} disabled={!s.canRedo} aria-label={t('m.redo')}><Icon name="redo" /></button>
      </div>
      <button class="m-icon-btn round" class:on={panel === 'file'} onclick={() => toggle('file')} aria-label={t('m.file')} title={t('m.file')}><Icon name="open" /></button>
      <button class="m-icon-btn round" class:on={panel === 'menu'} onclick={() => toggle('menu')} aria-label={t('m.menu')} title={t('m.menu')}><Icon name="more" /></button>
      {#if files.share}
        <button class="publish" onclick={() => files.share?.()}><Icon name="share" size={20} /><span>{t('feed.publish')}</span></button>
      {/if}
    </div>
  </div>
  {#if status}<span class="status" role="status">{status}</span>{/if}

  {#if s.notice}
    <div class="notice" role="status">{t(`notice.${s.notice}`)}</div>
  {/if}

  {#if layersOpen}
    <LayersPanel {editor} {tick} width={tablet ? 140 : 84} onmenu={() => toggle('layerMenu')} />
  {/if}

  {#if modal}
    <button class="backdrop" aria-label={t('m.close')} onclick={() => (panel = null)}></button>
  {/if}

  <div class="dock" bind:this={dockEl}>
    {#if !shownPanel}
      <div class="strip-wrap"><OptionStrip {editor} {tick} /></div>
    {/if}
    <div class="card">
      {#if shownPanel}
        <div class="handle"></div>
        <div class="panel">
          {#if shownPanel === 'text'}
            <TextPanel {editor} />
          {:else if shownPanel === 'tools'}
            <ToolsPanel tool={s.tool} smart={s.smart} onpick={pickTool} />
          {:else if shownPanel === 'brushes'}
            <BrushPanel {editor} {tick} which={s.tool === 'eraser' ? 'eraser' : 'brush'} />
          {:else if shownPanel === 'color'}
            <ColorPanel {editor} {tick} {wheelSize} />
          {:else if shownPanel === 'layerMenu'}
            <LayerMenu {editor} {tick} />
          {:else if shownPanel === 'menu'}
            <MenuPanel {editor} {files} {tick} onclose={() => (panel = null)} />
          {:else if shownPanel === 'file'}
            <FilePanel {files} onclose={() => (panel = null)} />
          {:else if shownPanel === 'filter' || shownPanel === 'effect'}
            <FilterPanel {editor} {tick} group={shownPanel} ondone={() => (panel = null)} />
          {/if}
        </div>
      {/if}
      <nav class="bar">
        {#each bar as b (b.id)}
          <button class="m-icon-btn" class:active={isActive(b.id)} onclick={() => (barTap(b.id), showTip(b.id))} aria-label={t(b.label)} aria-pressed={isActive(b.id)}>
            {#if b.id === 'color'}
              <span class="swatch" style:background={s.color}></span>
            {:else if b.id === 'swap'}
              <Icon name={s.tool === 'eraser' ? 'eraser' : 'swap'} size={28} />
            {:else}
              <Icon name={b.icon} size={28} />
            {/if}
          </button>
        {/each}
        {#if tip}
          {#key tip.n}<span class="tip" aria-hidden="true" style:left="{((tip.i + 0.5) * 100) / bar.length}%">{tip.label}</span>{/key}
        {/if}
        <span class="indicator" style:left="{(Math.max(0, bar.findIndex((b) => isActive(b.id))) * 100) / bar.length}%"
          style:opacity={bar.some((b) => isActive(b.id)) ? 1 : 0}></span>
      </nav>
    </div>
  </div>
</div>

<style>
  .root { position: absolute; inset: 0; pointer-events: none; }
  .ui-hidden .top, .ui-hidden .dock, .ui-hidden > :global(aside.layers), .ui-hidden .status { display: none; }
  .show-ui { position: absolute; top: max(8px, env(safe-area-inset-top)); left: 8px; opacity: 0.7; }
  .root > :global(*) { pointer-events: auto; }
  .top { position: absolute; top: 0; left: 0; right: 0; display: flex; align-items: center; padding: max(6px, env(safe-area-inset-top)) 8px 6px; pointer-events: none; }
  .top > * { pointer-events: auto; }
  .back { color: var(--m-soft); }
  .status {
    position: absolute; top: calc(max(6px, env(safe-area-inset-top)) + 54px); left: 12px; font-size: 0.85rem; color: var(--m-soft);
    background: var(--m-float); padding: 4px 10px; border-radius: 12px; pointer-events: none;
  }
  .right { margin-left: auto; display: flex; gap: 6px; align-items: center; min-width: 0; }
  /* « Publier » : bouton vert avec son nom, visible d'un coup d'œil */
  .publish {
    display: inline-flex; align-items: center; gap: 6px; height: 44px; padding: 0 14px 0 12px; border-radius: 22px;
    background: #2d821f; color: #fff; font-weight: 800; font-size: 0.95rem; box-shadow: var(--m-shadow); white-space: nowrap;
  }
  .publish:active { background: #276f1a; }
  /* Petit téléphone : boutons un peu plus étroits pour garder le mot « Publier » visible */
  @media (max-width: 400px) {
    .top { padding-left: 4px; padding-right: 6px; }
    .top :global(.m-icon-btn) { width: 42px; height: 44px; }
    .right { gap: 4px; }
    .pill { padding: 0 2px; }
    .publish { padding: 0 12px 0 10px; font-size: 0.9rem; }
  }
  @media (max-width: 340px) { .publish span { display: none; } .publish { padding: 0 11px; } }
  .pill { display: flex; gap: 4px; background: var(--m-float); border-radius: 26px; padding: 0 6px; box-shadow: var(--m-shadow); }
  .round { background: var(--m-float); box-shadow: var(--m-shadow); }
  .round.on { color: var(--m-accent); }
  .notice { position: absolute; top: 70px; left: 50%; transform: translateX(-50%); background: rgba(30, 30, 34, 0.9); color: #fff; padding: 8px 14px; border-radius: 12px; z-index: 6; pointer-events: none; }
  .backdrop { position: absolute; inset: 0; background: transparent; z-index: 3; }
  .dock {
    position: absolute; left: 0; right: 0; bottom: 0; z-index: 5; display: grid; gap: 8px;
    padding: 0 10px max(8px, env(safe-area-inset-bottom)); pointer-events: none;
  }
  .dock > * { pointer-events: auto; }
  .tablet .dock { max-width: 600px; margin: 0 auto; }
  /* Tablette : le panneau des calques reste à droite, les panneaux du bas se décalent */
  .tablet.layers-open .dock { right: 180px; }
  .tablet.layers-open { --strip-h: 16px; }
  .card { background: var(--m-panel); border-radius: 26px; box-shadow: var(--m-shadow); overflow: hidden; }
  .handle { width: 40px; height: 5px; border-radius: 3px; background: var(--m-line); margin: 8px auto 0; }
  .panel { max-height: 74vh; overflow: hidden; }
  .bar { position: relative; display: grid; grid-template-columns: repeat(5, 1fr); justify-items: center; height: var(--m-dock); align-items: center; border-top: 1px solid transparent; }
  .card:has(.panel) .bar { border-top-color: var(--m-line); }
  .bar .active { color: var(--m-accent); }
  .tip {
    position: absolute; bottom: calc(100% + 6px); transform: translateX(-50%); padding: 4px 10px; border-radius: 10px; white-space: nowrap;
    background: var(--m-float, #fff); color: inherit; font-size: 0.8rem; font-weight: 700; box-shadow: var(--m-shadow); pointer-events: none;
    animation: tip 1.3s ease-out forwards;
  }
  @keyframes tip { 0% { opacity: 0; translate: 0 4px; } 12%, 80% { opacity: 1; translate: 0 0; } 100% { opacity: 0; } }
  .indicator { position: absolute; top: -1px; width: 20%; height: 3px; display: flex; justify-content: center; transition: left 0.15s; }
  .indicator::after { content: ''; width: 44px; height: 3px; border-radius: 2px; background: var(--m-accent); margin: 0 auto; }
  .swatch { width: 34px; height: 34px; border-radius: 50%; border: 2px solid var(--m-card); box-shadow: 0 0 0 1px var(--m-line); }
  .strip-wrap { max-width: 640px; width: 100%; margin: 0 auto; }
</style>
