import { describe, expect, it } from 'vitest';
import { matchKeys } from '../src/ui/desktop/commands';

const key = (key: string, o: Partial<KeyboardEventInit> = {}) => new KeyboardEvent('keydown', { key, ...o });

describe('shortcuts', () => {
  it('matches modifiers exactly', () => {
    expect(matchKeys(key('z', { ctrlKey: true }), 'Mod+Z')).toBe(true);
    expect(matchKeys(key('z', { metaKey: true }), 'Mod+Z')).toBe(true);
    expect(matchKeys(key('Z', { ctrlKey: true, shiftKey: true }), 'Mod+Z')).toBe(false);
    expect(matchKeys(key('Z', { ctrlKey: true, shiftKey: true }), 'Mod+Shift+Z')).toBe(true);
    expect(matchKeys(key('b'), 'B')).toBe(true);
    expect(matchKeys(key('b', { ctrlKey: true }), 'B')).toBe(false);
  });
  it('handles symbols and named keys', () => {
    expect(matchKeys(key('['), '[')).toBe(true);
    expect(matchKeys(key('+', { ctrlKey: true, shiftKey: true }), 'Mod++')).toBe(true);
    expect(matchKeys(key('?', { shiftKey: true }), 'Shift+?')).toBe(true);
    expect(matchKeys(key('Tab'), 'Tab')).toBe(true);
    expect(matchKeys(key('Backspace', { altKey: true }), 'Alt+Backspace')).toBe(true);
  });
});

describe('custom shortcuts', async () => {
  const { specFromEvent, commandCatalog, checkKey, assignKey, resetAllKeys } = await import('../src/ui/desktop/commands');
  const { drawPrefs, applyOrigin } = await import('../src/lib/drawPrefs.svelte');
  const { resolveKeys } = await import('../src/lib/origins');
  const ev = (key: string, code: string, o: Partial<KeyboardEventInit> = {}) => new KeyboardEvent('keydown', { key, code, ...o });

  it('records keys like the commands write them', () => {
    expect(specFromEvent(ev('k', 'KeyK', { ctrlKey: true, shiftKey: true }))).toBe('Mod+Shift+K');
    expect(specFromEvent(ev('Shift', 'ShiftLeft', { shiftKey: true }))).toBeNull();
    expect(specFromEvent(ev('&', 'Digit1'))).toBe('1'); // AZERTY : la touche « 1 »
    expect(specFromEvent(ev('©', 'KeyG', { altKey: true }))).toBe('Alt+G'); // ⌥G sur Mac
    expect(specFromEvent(ev('?', 'Slash', { shiftKey: true }))).toBe('?');
    expect(specFromEvent(ev('F2', 'F2'))).toBe('F2');
  });
  it('matches digits by physical key (AZERTY)', () => {
    expect(matchKeys(ev('&', 'Digit1'), '1')).toBe(true);
    expect(matchKeys(ev('1', 'Digit1', { shiftKey: true }), '1')).toBe(true);
    expect(matchKeys(ev('é', 'Digit2'), '1')).toBe(false);
  });
  it('applies the origin app, then the user choice', () => {
    resetAllKeys();
    expect(resolveKeys('tool.fill', ['G'], {}, null)).toEqual(['G']);
    expect(resolveKeys('tool.fill', ['G'], {}, 'krita')).toEqual(['F']);
    expect(resolveKeys('tool.fill', ['G'], { 'tool.fill': ['Q'] }, 'krita')).toEqual(['Q']);
    applyOrigin('krita', false);
    const cmds = commandCatalog();
    expect(cmds['tool.fill'].keys).toEqual(['F']);
    expect(cmds['tool.eyedropper'].keys).toEqual(['P']);
    expect(cmds['tool.fill'].defaultKeys).toEqual(['G']);
    drawPrefs.origin = null;
    expect(cmds['tool.fill'].keys).toEqual(['G']);
  });
  it('moves a key taken by another command and refuses reserved ones', () => {
    resetAllKeys();
    drawPrefs.origin = null;
    const cmds = commandCatalog();
    expect(checkKey(cmds, 'tool.fill', 'Mod+W')).toEqual({ reserved: 'browser' });
    expect(checkKey(cmds, 'tool.fill', 'Mod+Z')).toEqual({ reserved: 'studio' });
    expect(checkKey(cmds, 'tool.fill', 'Space')).toEqual({ reserved: 'studio' });
    const taken = checkKey(cmds, 'tool.fill', 'B');
    expect('taken' in taken && taken.taken?.id).toBe('tool.brush');
    assignKey(cmds, 'tool.fill', 'B');
    expect(cmds['tool.fill'].keys).toEqual(['B']);
    expect(cmds['tool.brush'].keys).toBeUndefined();
    resetAllKeys();
    expect(cmds['tool.brush'].keys).toEqual(['B']);
  });
  it('sets gestures and interface from the origin app', async () => {
    const { settings } = await import('../src/lib/settings.svelte');
    applyOrigin('procreate', true);
    expect(drawPrefs.gestures.tap4).toBe('hideUi');
    expect(settings.ui).toBe('auto');
    applyOrigin('photoshop', false);
    expect(drawPrefs.gestures.tap4).toBe('none');
    expect(settings.ui).toBe('krita');
  });
});

describe('where is tool X', async () => {
  const { searchWhere, WHERE } = await import('../src/lib/whereData');
  it('finds tools by their name in other apps, without accents', () => {
    expect(searchWhere('streamline').map((e) => e.id)).toEqual(['smoothing']);
    expect(searchWhere('Fluidite').map((e) => e.id)).toContain('liquify');
    expect(searchWhere('paint bucket').map((e) => e.id)).toContain('fill');
    expect(searchWhere('')).toHaveLength(WHERE.length);
    expect(searchWhere('zzzz')).toHaveLength(0);
  });
  it('only points to commands that exist', async () => {
    const { commandCatalog } = await import('../src/ui/desktop/commands');
    const cmds = commandCatalog();
    for (const e of WHERE) if (e.cmd) expect(cmds[e.cmd], e.cmd).toBeTruthy();
    const { ORIGINS } = await import('../src/lib/origins');
    for (const o of ORIGINS) for (const id of Object.keys(o.keys)) expect(cmds[id], `${o.id} ${id}`).toBeTruthy();
    expect(new Set(WHERE.map((e) => e.id)).size).toBe(WHERE.length);
  });
});
