import { describe, expect, it } from 'vitest';
import { mediaKind, stripMp4Metadata, videoExtension, videoType } from '../src/lib/media';
import { blobBytes } from '../src/lib/zip';

/** Boîte MP4 : taille (4 octets), type (4 lettres), contenu. */
function box(type: string, ...content: (Uint8Array | string)[]): Uint8Array {
  const parts = content.map((c) => (typeof c === 'string' ? new TextEncoder().encode(c) : c));
  const size = 8 + parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(size);
  new DataView(out.buffer).setUint32(0, size);
  out.set(Array.from(type, (c) => c.charCodeAt(0)), 4); // ©xyz : un octet par lettre
  let at = 8;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

const GPS = '+48.8566+002.3522/';
const text = (b: Uint8Array) => new TextDecoder('latin1').decode(b);

describe('media from another app', () => {
  it('recognises images, GIFs and videos, even without a type', () => {
    expect(mediaKind({ type: 'image/jpeg', name: 'a.jpg' })).toBe('image');
    expect(mediaKind({ type: 'image/gif', name: 'a.gif' })).toBe('gif');
    expect(mediaKind({ type: '', name: 'IMG_0001.HEIC' })).toBe('image');
    expect(mediaKind({ type: 'video/quicktime', name: 'IMG_0002.MOV' })).toBe('video');
    expect(mediaKind({ type: '', name: 'clip.mp4' })).toBe('video');
    expect(mediaKind({ type: 'application/octet-stream', name: 'clip.webm' })).toBe('video');
    expect(mediaKind({ type: 'application/pdf', name: 'doc.pdf' })).toBeNull();
    expect(mediaKind({ type: 'video/x-msvideo', name: 'old.avi' })).toBeNull();
    expect(videoType({ type: '', name: 'a.m4v' })).toBe('video/mp4');
    expect(videoExtension('video/quicktime')).toBe('mov');
    expect(videoExtension('video/webm')).toBe('webm');
  });

  it('removes GPS and camera metadata from an MP4 without moving anything', async () => {
    const mdat = box('mdat', 'FRAMES-FRAMES-FRAMES');
    const file = concat(
      box('ftyp', 'isom', new Uint8Array(4)),
      box('moov',
        box('mvhd', new Uint8Array(20)),
        box('udta', box('©xyz', GPS), box('©mak', 'Apple')),
        box('meta', box('hdlr', new Uint8Array(8)), box('ilst', 'com.apple.quicktime.location.ISO6709 ' + GPS)),
        box('trak', box('tkhd', new Uint8Array(12)), box('udta', 'name'), box('mdia', box('mdhd', new Uint8Array(8)))),
      ),
      mdat,
      box('uuid', 'XMP <x:xmpmeta>GPSLatitude 48,51.4N</x:xmpmeta>'),
    );
    expect(text(file)).toContain(GPS);
    const out = await blobBytes(await stripMp4Metadata(new Blob([file], { type: 'video/mp4' })));
    expect(out.length).toBe(file.length);
    const s = text(out);
    expect(s).not.toContain(GPS);
    expect(s).not.toContain('Apple');
    expect(s).not.toContain('GPSLatitude');
    // La vidéo elle-même est intacte, aux mêmes positions
    expect(s.indexOf('FRAMES-FRAMES-FRAMES')).toBe(text(file).indexOf('FRAMES-FRAMES-FRAMES'));
    expect(s).toContain('mvhd');
    expect(s).toContain('tkhd');
    expect(s).toContain('mdhd');
    expect(s.match(/free/g)?.length).toBe(4);
  });

  it('leaves a damaged file readable instead of failing', async () => {
    const broken = concat(box('ftyp', 'isom'), new Uint8Array([0, 0, 0, 99, 0x6d, 0x6f]));
    const out = await blobBytes(await stripMp4Metadata(new Blob([broken])));
    expect(Array.from(out)).toEqual(Array.from(broken));
  });
});
