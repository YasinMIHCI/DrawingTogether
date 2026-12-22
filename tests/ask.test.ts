import { expect, it } from 'vitest';
import { answer, ask, asking, askText } from '../src/lib/ask.svelte';

it('answers yes or no', async () => {
  const yes = ask('Supprimer ?', 'gallery.delete', true);
  expect(asking.q?.danger).toBe(true);
  answer('');
  expect(await yes).toBe(true);
  const no = ask('Supprimer ?', 'gallery.delete');
  answer(null);
  expect(await no).toBe(false);
  expect(asking.q).toBeNull();
});

it('returns the typed text, null when empty or cancelled', async () => {
  const a = askText('Nom', 'Palette');
  expect(asking.q?.input).toBe('Palette');
  answer('  Mer ');
  expect(await a).toBe('Mer');
  const b = askText('Nom', 'Palette');
  answer('  ');
  expect(await b).toBeNull();
});

it('a new question cancels the one still open', async () => {
  const first = ask('1', 'acc.save');
  const second = ask('2', 'acc.save');
  expect(await first).toBe(false);
  answer('');
  expect(await second).toBe(true);
});
