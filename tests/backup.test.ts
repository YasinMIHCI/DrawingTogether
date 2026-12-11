import { beforeEach, expect, it } from 'vitest';
import { backup, reminder, REMIND_AFTER } from '../src/lib/backup.svelte';

const d = (updatedAt: number) => ({ id: 'x' + updatedAt, name: '', width: 10, height: 10, createdAt: 0, updatedAt });
const NOW = 1_800_000_000_000;

beforeEach(() => {
  backup.lastExport = 0;
  backup.snoozeUntil = 0;
});

it('reminds to back up drawings that only live in the browser', () => {
  expect(reminder([], false, NOW)).toBeNull();
  expect(reminder([d(NOW - 1000)], false, NOW)).toBe('local');
  // Sauvegarde en ligne active : rien à dire
  expect(reminder([d(NOW - 1000)], true, NOW)).toBeNull();
});

it('stays quiet after a recent copy, and comes back when there is new work', () => {
  backup.lastExport = NOW - 1000;
  expect(reminder([d(NOW - 2000)], false, NOW)).toBeNull(); // rien de neuf depuis la copie
  expect(reminder([d(NOW - 500)], false, NOW)).toBeNull(); // copie récente (moins de 14 jours)
  expect(reminder([d(NOW + REMIND_AFTER)], false, NOW + REMIND_AFTER + 1)).toBe('local');
});

it('can be snoozed', () => {
  backup.snoozeUntil = NOW + 1;
  expect(reminder([d(NOW - 1000)], false, NOW)).toBeNull();
});
