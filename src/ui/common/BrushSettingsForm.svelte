<script lang="ts">
  import type { Editor } from '../../engine/editor';
  import type { BrushSettings } from '../../engine/brush/settings';
  import { tipFromImage } from '../../engine/brush/tips';
  import { t } from '../../lib/i18n/t.svelte';
  import type { Key } from '../../lib/i18n/i18n.svelte';
  import { tell } from '../../lib/dialog.svelte';
  import { BRUSH_SECTIONS, visible, type BrushSection, type BrushSlider } from '../brushParams';
  import DSlider from '../desktop/DSlider.svelte';
  import MSlider from '../mobile/MSlider.svelte';

  /**
   * Tous les réglages d'un pinceau, rangés par section comme l'éditeur de pinceaux de Krita
   * (Pointe, Peinture, Dynamiques, Dispersion, Couleur, Texture, Stabilisateur).
   */
  let { editor, settings, tweak, variant }: {
    editor: Editor;
    settings: BrushSettings;
    tweak: (patch: Partial<BrushSettings>) => void;
    variant: 'desktop' | 'mobile';
  } = $props();

  let open = $state<Record<BrushSection['id'], boolean>>({ tip: true, paint: true, dynamics: false, scatter: false, color: false, texture: false, stabilizer: false });
  let fileInput = $state<HTMLInputElement>();

  const shown = (sl: BrushSlider, v: number) => (sl.pct ? Math.round(v * 100) : v);
  const fromShown = (sl: BrushSlider, x: number) => (sl.pct ? x / 100 : sl.step >= 1 ? Math.round(x) : x);
  const fmt = (sl: BrushSlider) => (x: number) => (sl.pct ? `${Math.round(x)} %` : sl.step < 1 ? x.toFixed(1) : String(Math.round(x)));

  function useTip(url: string | null) {
    if (!url) return void tell(t('brush.tipEmpty'));
    tweak({ tip: 'image', tipImage: url });
  }
  async function importTip(file: File | undefined) {
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file);
      useTip(tipFromImage(bmp, bmp.width, bmp.height));
      bmp.close();
    } catch {
      void tell(t('brush.tipBad'));
    }
  }
  // Nombre de réglages modifiés dans une section : repère dans le titre
  const count = (sec: BrushSection) => sec.controls.filter((c) => visible(c, settings)).length;
</script>

<div class="bsf {variant}">
  {#each BRUSH_SECTIONS as sec (sec.id)}
    {#if count(sec) > 0}
      <details open={open[sec.id]} ontoggle={(e) => (open[sec.id] = e.currentTarget.open)}>
        <summary>{t(sec.label)}</summary>
        <div class="ctl">
          {#each sec.controls.filter((c) => visible(c, settings)) as c (c.key)}
            {#if c.kind === 'slider'}
              {@const v = settings[c.key] as number}
              {#if variant === 'desktop'}
                <DSlider label={t(c.label)} value={shown(c, v)} min={c.pct ? c.min * 100 : c.min} max={c.pct ? c.max * 100 : c.max}
                  step={c.pct ? 1 : c.step} width={90} onchange={(x) => tweak({ [c.key]: fromShown(c, x) } as Partial<BrushSettings>)} />
              {:else}
                <p class="lbl">{t(c.label)}</p>
                <MSlider label={t(c.label)} value={shown(c, v)} min={c.pct ? c.min * 100 : c.min} max={c.pct ? c.max * 100 : c.max}
                  format={fmt(c)} onchange={(x) => tweak({ [c.key]: fromShown(c, x) } as Partial<BrushSettings>)} />
              {/if}
            {:else if c.kind === 'select'}
              <label class="sel"><span>{t(c.label)}</span>
                <select value={settings[c.key] as string} onchange={(e) => tweak({ [c.key]: e.currentTarget.value } as Partial<BrushSettings>)}>
                  {#each c.options as o (o)}<option value={o}>{t(`${c.prefix}${o}` as Key)}</option>{/each}
                </select></label>
            {:else}
              <label class="check"><input type="checkbox" checked={!!settings[c.key]} onchange={(e) => tweak({ [c.key]: e.currentTarget.checked } as Partial<BrushSettings>)} /> {t(c.label)}</label>
            {/if}
          {/each}
          {#if sec.id === 'tip' && settings.mode !== 'sketch'}
            <div class="row">
              <button type="button" class="btn" onclick={() => useTip(editor.tipFromLayer())}>{t('brush.tipFromLayer')}</button>
              <button type="button" class="btn" onclick={() => fileInput?.click()}>{t('brush.tipImport')}</button>
              <input bind:this={fileInput} type="file" accept="image/*" hidden onchange={(e) => { void importTip(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
            </div>
            {#if settings.tip === 'image' && settings.tipImage}
              <div class="tipimg"><img src={settings.tipImage} alt={t('tip.image')} /></div>
            {/if}
          {/if}
          {#if sec.id === 'paint' && settings.mode === 'clone'}
            <p class="hint">{t('brush.cloneHint')}</p>
            <button type="button" class="btn" onclick={() => editor.armCloneSource()}>{t('brush.cloneSource')}</button>
          {/if}
          {#if sec.id === 'paint' && settings.mode === 'sketch'}<p class="hint">{t('brush.sketchHint')}</p>{/if}
          {#if sec.id === 'scatter' && settings.airbrush > 0}<p class="hint">{t('brush.airbrushHint')}</p>{/if}
          {#if sec.id === 'stabilizer' && settings.stabilizer === 'rope'}<p class="hint">{t('brush.ropeHint')}</p>{/if}
        </div>
      </details>
    {/if}
  {/each}
</div>

<style>
  .bsf { display: grid; gap: 4px; }
  details { border-top: 1px solid var(--d-line, var(--m-line, #ddd)); padding: 2px 0; }
  summary { cursor: pointer; font-weight: 600; padding: 4px 0; }
  .ctl { display: grid; gap: 4px; padding: 2px 0 6px; }
  .sel { display: flex; align-items: center; gap: 6px; }
  .sel select { flex: 1; min-width: 0; }
  .check { display: flex; align-items: center; gap: 6px; }
  .row { display: flex; flex-wrap: wrap; gap: 4px; }
  .hint { margin: 0; font-size: 0.85em; opacity: 0.8; }
  .tipimg img { width: 64px; height: 64px; object-fit: contain; background: #333; border-radius: 4px; }
  .btn { font: inherit; padding: 4px 8px; border-radius: 6px; border: 1px solid var(--d-line, var(--m-line, #ccc)); background: transparent; color: inherit; cursor: pointer; }
  /* Bureau : libellé au-dessus, curseur sur toute la largeur du panneau, nombre à droite */
  .desktop .ctl :global(.ds) { display: grid; grid-template-columns: minmax(0, 1fr) 58px; gap: 0 6px; }
  .desktop .ctl :global(.ds > .d-label:first-child) { grid-column: 1 / -1; }
  .desktop .ctl :global(.ds input[type='range']) { width: 100% !important; min-width: 0; }
  .mobile summary { padding: 10px 0; font-size: 1rem; }
  .mobile .ctl { gap: 6px; }
  .mobile .lbl { margin: 6px 0 0; font-size: 0.95rem; }
  .mobile .sel { display: grid; gap: 4px; font-size: 0.9rem; }
  .mobile .sel select { min-height: 40px; }
  .mobile .check { margin-top: 6px; }
  .mobile .btn { min-height: 44px; padding: 0 12px; }
</style>
