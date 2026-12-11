import { describe, expect, it } from 'vitest';
import { blobBytes, crc32, createZip, readZip } from '../src/lib/zip';

describe('zip', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('reads back what it writes (UTF-8 names, empty and binary files)', async () => {
    const files = [
      { name: 'Été à la plage.dtproj', data: new TextEncoder().encode('{"app":"DrawingTogether"}') },
      { name: 'vide.txt', data: new Uint8Array(0) },
      { name: 'bin.dat', data: Uint8Array.from({ length: 300 }, (_, i) => i % 256) },
    ];
    const back = await readZip(createZip(files));
    expect(back.map((f) => f.name)).toEqual(files.map((f) => f.name));
    back.forEach((f, i) => expect([...f.data]).toEqual([...files[i].data]));
  });

  it('reads deflated entries (archives made by the computer)', async () => {
    const text = 'dessin '.repeat(200);
    const raw = new TextEncoder().encode(text);
    const deflated = new Uint8Array(await new Response(new Response(raw).body!.pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
    // Archive « stockée » puis transformée en « deflate » à la main
    const stored = await blobBytes(createZip([{ name: 'a.txt', data: deflated }]));
    const v = new DataView(stored.buffer);
    v.setUint16(8, 8, true); // en-tête local : méthode deflate
    const cen = stored.length - 22 - (46 + 5);
    v.setUint16(cen + 10, 8, true); // répertoire : méthode deflate
    const back = await readZip(new Blob([stored as BlobPart]));
    expect(new TextDecoder().decode(back[0].data)).toBe(text);
  });

  it('rejects files that are not zips', async () => {
    await expect(readZip(new Blob(['pas un zip']))).rejects.toThrow();
  });
});
