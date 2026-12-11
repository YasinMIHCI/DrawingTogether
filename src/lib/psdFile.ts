import type { Editor } from '../engine/editor';
import { saveFile } from './platform';
import { timestampedName } from './download';
import { t } from './i18n/t.svelte';
import { tell } from './dialog.svelte';

/** Fichier Photoshop ? (extension ou type annoncé) */
export const isPsd = (f: { name?: string; type?: string }) => /\.psd$/i.test(f.name ?? '') || f.type === 'image/vnd.adobe.photoshop';

/** Enregistre le dessin en .psd (calques séparés) ; le module PSD n'est chargé qu'à ce moment. */
export async function savePsd(editor: Editor, base: string): Promise<void> {
  try {
    const { docToPsd } = await import('../engine/psd');
    const blob = await docToPsd(editor.doc, {
      background: t('layers.background'),
      layer: (n) => t('layers.default', { n: String(n) }),
      group: t('layers.group'),
    });
    await saveFile(blob, timestampedName(base, '.psd'));
  } catch {
    await tell(t('psd.saveError'));
  }
}
