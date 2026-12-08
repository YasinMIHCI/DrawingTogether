import { beforeAll, describe, expect, it } from 'vitest';
import { useFakeCanvas } from './fakeCanvas';
import { Editor } from '../src/engine/editor';

beforeAll(useFakeCanvas);

const groups = (e: Editor) => e.doc.layers.map((l) => l.group);

describe('layer groups', () => {
  it('groups with the layer below, applies group visibility and opacity, and undoes', () => {
    const e = new Editor({ width: 10, height: 10 });
    const a = e.doc.active;
    const b = e.addLayer();
    const c = e.addLayer();
    e.setActiveLayer(b.id);
    e.groupWithBelow();
    const g = b.group!;
    expect(g).not.toBeNull();
    expect(groups(e)).toEqual([g, g, null]);

    // Un nouveau calque ajouté depuis un calque du groupe y entre
    const d = e.addLayer();
    expect(d.group).toBe(g);

    e.setGroupProps(g, { visible: false, opacity: 0.5 });
    expect(e.doc.shown(a)).toBe(false);
    expect(e.doc.shown(c)).toBe(true);
    expect(e.doc.alpha(b)).toBe(0.5);

    e.undo();
    expect(e.doc.shown(a)).toBe(true);
    e.undo(); // ajout de d
    e.undo(); // groupe
    expect(groups(e)).toEqual([null, null, null]);
  });

  it('keeps groups in one piece when moving layers', () => {
    const e = new Editor({ width: 10, height: 10 });
    e.addLayer();
    e.addLayer();
    const [a, b, c] = e.doc.layers;
    e.setActiveLayer(b.id);
    e.groupWithBelow(); // groupe : a, b
    const g = a.group;
    // b monte au-dessus de c : il n'a plus de voisin de son groupe, il en sort
    e.moveLayer(b.id, 1);
    expect(e.doc.layers.map((l) => l.id)).toEqual([a.id, c.id, b.id]);
    expect(b.group).toBeNull();
    expect(a.group).toBe(g);
    e.undo();
    expect(e.doc.layers.map((l) => l.id)).toEqual([a.id, b.id, c.id]);
    expect(b.group).toBe(g);

    // c descend entre a et b : il entre dans le groupe
    e.moveLayerTo(c.id, 1);
    expect(c.group).toBe(g);
  });

  it('takes a layer out of the middle of its group to just above it', () => {
    const e = new Editor({ width: 10, height: 10 });
    e.addLayer();
    e.addLayer();
    e.addLayer();
    const [a, b, c, d] = e.doc.layers;
    e.setActiveLayer(b.id);
    e.groupWithBelow();
    e.setActiveLayer(c.id);
    e.groupWithBelow(); // a, b, c
    e.ungroupLayer(b.id);
    expect(e.doc.layers.map((l) => l.id)).toEqual([a.id, c.id, b.id, d.id]);
    expect(b.group).toBeNull();
    e.undo();
    expect(e.doc.layers.map((l) => l.id)).toEqual([a.id, b.id, c.id, d.id]);
    expect(b.group).toBe(a.group);
  });
});
