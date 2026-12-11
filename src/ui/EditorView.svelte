<script lang="ts">
  import type { Editor } from '../engine/editor';
  import { uiStyle } from '../lib/screen.svelte';
  import { isDark } from '../lib/theme.svelte';
  import MobileUI from './mobile/MobileUI.svelte';
  import KritaUI from './desktop/KritaUI.svelte';
  import PaintUI from './desktop/PaintUI.svelte';
  import type { Insets } from './desktop/viewport';
  import type { FileActions } from './common/types';
  import ReferenceWindow from './studio/ReferenceWindow.svelte';
  import StudioDialogs from './studio/StudioDialogs.svelte';
  import RadialPalette from './studio/RadialPalette.svelte';
  import { studio } from './studio/studio.svelte';
  import { colorPrefs } from '../lib/colorPrefs.svelte';
  import { drawPrefs } from '../lib/drawPrefs.svelte';
  import { desktopPrefs } from '../lib/desktopPrefs.svelte';

  /**
   * Toile + interface choisie (Krita, Paint ou mobile). `insets` = zone libre pour la toile.
   * `coverTop` = hauteur (depuis le haut de la page) recouverte par un élément de la page
   * posé sur la toile (ex. la pastille de salle) : « Ajuster » cadre la toile en dessous.
   */
  let { editor, files, status = '', insets = $bindable({ top: 0, right: 0, bottom: 0, left: 0 }), coverTop = 0 }: {
    editor: Editor; files: FileActions; status?: string; insets?: Insets; coverTop?: number;
  } = $props();

  let fitted = false;
  function setViewport(r: Insets | null) {
    insets = r ?? { top: 0, right: 0, bottom: 0, left: 0 };
    if (r && !fitted) {
      // Première mise en page : on ajuste la vue une fois la toile redimensionnée
      fitted = true;
      requestAnimationFrame(() => requestAnimationFrame(() => editor.fit()));
    }
  }
  const ui = $derived(uiStyle());

  // Couleur autour de la toile selon le thème
  $effect(() => {
    editor.setWorkspaceColor(isDark() ? (ui === 'mobile' ? '#1b1c20' : '#3a3b40') : ui === 'paint' ? '#dde3ea' : ui === 'mobile' ? '#c9cacd' : '#a9abb1');
  });

  // Bureau : les barres sont autour de la toile, seule la page peut en recouvrir le haut
  // (sur mobile, MobileUI mesure ses barres flottantes et tient compte de coverTop).
  $effect(() => {
    if (ui !== 'mobile') editor.fitInsets = { top: Math.max(0, coverTop - insets.top), right: 0, bottom: 0, left: 0 };
  });

  // Style Paint : clic droit = couleur 2 (ailleurs, il ouvre la palette radiale)
  $effect(() => {
    editor.rightClickColor2 = ui === 'paint';
  });

  // Couleur secondaire (dégradé « vers la couleur 2 »)
  $effect(() => {
    editor.secondaryColor = colorPrefs.secondary;
  });

  // Gestes réglés dans les préférences (tape à 2, 3, 4 doigts, appui long)
  $effect(() => {
    editor.gestures = { ...drawPrefs.gestures };
  });
  $effect(() => {
    const style = ui;
    editor.uiAction = () => {
      if (style === 'mobile') studio.uiHidden = !studio.uiHidden;
      else if (style === 'krita') desktopPrefs.hidden = !desktopPrefs.hidden;
      else desktopPrefs.paintLayers = !desktopPrefs.paintLayers;
    };
  });

  // En quittant l'atelier, on referme les fenêtres des options
  $effect(() => () => {
    studio.dialog = null;
    studio.uiHidden = false;
  });

  function attachEditor(node: HTMLCanvasElement, ed: Editor) {
    const detach = ed.attach(node);
    return { destroy: detach };
  }
</script>

<div class="editor-root">
<canvas class="canvas-surface" use:attachEditor={editor}
  style:top="{insets.top}px" style:left="{insets.left}px"
  style:width="calc(100% - {insets.left + insets.right}px)" style:height="calc(100% - {insets.top + insets.bottom}px)"></canvas>
{#if ui === 'krita'}
  <KritaUI {editor} {files} {status} {setViewport} />
{:else if ui === 'paint'}
  <PaintUI {editor} {files} {status} {setViewport} />
{:else}
  <MobileUI {editor} {files} {status} {coverTop} />
{/if}
{#if studio.referenceOpen}<ReferenceWindow {editor} />{/if}
<StudioDialogs {editor} {files} />
<RadialPalette {editor} />
</div>

<style>
  .editor-root { position: absolute; inset: 0; overflow: hidden; }
  canvas { position: absolute; display: block; }
</style>
