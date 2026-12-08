<script lang="ts">
  import type { Editor } from '../../engine/editor';
  import { BLEND_MODES, type BlendMode } from '../../engine/layers';
  import { t } from '../../lib/i18n/t.svelte';
  import type { Key } from '../../lib/i18n/i18n.svelte';
  import Icon from '../common/Icon.svelte';
  import type { IconName } from '../common/icons';
  import MSlider from './MSlider.svelte';
  import { openDialog } from '../studio/studio.svelte';

  /** Réglages du calque actif : liste d'actions, les interrupteurs montrent l'état d'un coup d'œil. */
  let { editor, tick }: { editor: Editor; tick: number } = $props();
  const s = $derived.by(() => {
    void tick;
    const doc = editor.doc;
    const l = doc.active;
    return { l, index: doc.indexOf(l.id), count: doc.layers.length, name: l.name ?? t('layers.default', { n: String(l.number) }), g: doc.groupOf(l) };
  });
  type Row = { icon: IconName; label: Key; run: () => void; disabled?: boolean; on?: boolean; danger?: boolean };
  const set = (p: Parameters<Editor['setLayerProps']>[1]) => editor.setLayerProps(s.l.id, p);
  const toggles = $derived<Row[]>([
    { icon: s.l.visible ? 'eye' : 'eyeOff', label: 'layers.hide', on: !s.l.visible, run: () => set({ visible: !s.l.visible }) },
    { icon: 'clip', label: 'layers.clip', on: s.l.clip, disabled: s.index <= 0 || editor.sharedLayers, run: () => set({ clip: !s.l.clip }) },
    { icon: 'alphaLock', label: 'layers.alphaLock', on: s.l.alphaLock, run: () => set({ alphaLock: !s.l.alphaLock }) },
    { icon: s.l.locked ? 'lock' : 'unlock', label: 'layers.lockLayer', on: s.l.locked, run: () => set({ locked: !s.l.locked }) },
  ]);
  const actions = $derived<Row[]>([
    { icon: 'border', label: 'border.menu', run: () => openDialog('border'), disabled: s.l.locked },
    { icon: 'duplicate', label: 'layers.duplicate', run: () => editor.duplicateLayer() },
    { icon: 'mergeDown', label: 'layers.merge', disabled: s.index <= 0, run: () => editor.mergeDown() },
    { icon: 'arrowUp', label: 'layers.up', disabled: s.index >= s.count - 1, run: () => editor.moveLayer(s.l.id, 1) },
    { icon: 'arrowDown', label: 'layers.down', disabled: s.index <= 0, run: () => editor.moveLayer(s.l.id, -1) },
    { icon: 'eraser', label: 'layers.clear', disabled: s.l.locked, run: () => editor.clearLayer() },
    ...(s.g ? [
      { icon: 'ungroup' as IconName, label: 'layers.ungroup' as Key, disabled: editor.sharedLayers, run: () => editor.ungroupLayer() },
    ] : [
      { icon: 'group' as IconName, label: 'layers.groupBelow' as Key, disabled: s.index <= 0 || editor.sharedLayers, run: () => editor.groupWithBelow() },
      { icon: 'folder' as IconName, label: 'layers.newGroup' as Key, disabled: editor.sharedLayers, run: () => editor.newGroup() },
    ]),
    { icon: 'flatten', label: 'layers.flatten', disabled: s.count <= 1 || editor.sharedLayers, run: () => editor.flatten() },
    { icon: 'trash', label: 'layers.remove', disabled: s.count <= 1, danger: true, run: () => editor.removeLayer() },
  ]);
</script>

<div class="lm">
  <label class="name">
    <Icon name="edit" size={18} />
    <input type="text" value={s.name} aria-label={t('m.layerName')} onchange={(e) => editor.setLayerProps(s.l.id, { name: e.currentTarget.value || null })} />
  </label>
  <label class="blend"><span>{t('layers.blend')}</span>
    <select value={s.l.blend} onchange={(e) => set({ blend: e.currentTarget.value as BlendMode })}>
      {#each BLEND_MODES as m (m)}<option value={m}>{t(`blend.${m}` as Key)}</option>{/each}
    </select>
  </label>
  <MSlider label={t('layers.opacity')} value={s.l.opacity * 100} min={0} max={100} onchange={(v) => set({ opacity: v / 100 })} />

  <ul class="rows">
    {#each toggles as r (r.label)}
      <li>
        <button role="switch" aria-checked={r.on} disabled={r.disabled} onclick={r.run}>
          <Icon name={r.icon} size={22} /><span>{t(r.label)}</span><i class="sw" aria-hidden="true"></i>
        </button>
      </li>
    {/each}
  </ul>
  {#if s.g}
    {@const g = s.g}
    <div class="group">
      <label class="name">
        <Icon name="folder" size={18} />
        <input type="text" value={g.name ?? t('layers.group')} aria-label={t('layers.groupName')} onchange={(e) => editor.setGroupProps(g.id, { name: e.currentTarget.value || null })} />
      </label>
      <MSlider label={t('layers.groupOpacity')} value={g.opacity * 100} min={0} max={100} onchange={(v) => editor.setGroupProps(g.id, { opacity: v / 100 })} />
      <ul class="rows">
        <li><button role="switch" aria-checked={!g.visible} onclick={() => editor.setGroupProps(g.id, { visible: !g.visible })}>
          <Icon name={g.visible ? 'eye' : 'eyeOff'} size={22} /><span>{t('layers.groupHide')}</span><i class="sw" aria-hidden="true"></i></button></li>
        <li><button disabled={editor.sharedLayers} onclick={() => editor.dissolveGroup(g.id)}><Icon name="ungroup" size={22} /><span>{t('layers.dissolve')}</span></button></li>
      </ul>
    </div>
  {/if}
  <ul class="rows">
    {#each actions as r (r.label)}
      <li><button disabled={r.disabled} class:danger={r.danger} onclick={r.run}><Icon name={r.icon} size={22} /><span>{t(r.label)}</span></button></li>
    {/each}
  </ul>
  <p class="m-hint">{t('m.layerHint')}</p>
</div>

<style>
  .lm { padding: 10px 16px 14px; display: grid; gap: 8px; max-height: 62vh; overflow-y: auto; }
  .name { display: flex; align-items: center; gap: 8px; color: var(--m-soft); }
  .name input { flex: 1; font-size: 1.05rem; font-weight: 700; }
  .group { display: grid; gap: 6px; padding: 8px 10px; border-radius: 14px; border: 1px dashed var(--m-line); }
  .blend { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .rows { list-style: none; margin: 4px 0 0; padding: 0; border-radius: 14px; background: var(--m-card); overflow: hidden; }
  .rows li + li { border-top: 1px solid var(--m-line); }
  .rows button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 48px; padding: 0 14px; color: var(--m-ink); text-align: left; }
  .rows button span { flex: 1; color: var(--m-text); font-size: 0.95rem; }
  .rows button:disabled { opacity: 0.4; }
  .rows button:active:not(:disabled) { background: rgba(127, 127, 127, 0.12); }
  .rows .danger, .rows .danger span { color: #d23c3c; }
  /* Interrupteur */
  .sw { position: relative; width: 42px; height: 24px; border-radius: 12px; background: var(--m-line); flex: none; transition: background 0.15s; }
  .sw::after { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3); transition: translate 0.15s; }
  [aria-checked='true'] .sw { background: var(--m-accent); }
  [aria-checked='true'] .sw::after { translate: 18px 0; }
  [aria-checked='true'] :global(svg) { color: var(--m-accent); }
</style>
