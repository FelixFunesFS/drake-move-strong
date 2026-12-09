import { describe, expect, test } from 'bun:test';
import { contentArchivePatch, contentRestorePatch } from '../src/lib/contentArchive';

describe('recoverable content removal', () => {
  test('removal archives and unpublishes at the recorded time', () => {
    expect(contentArchivePatch('2026-12-09T01:00:00.000Z', true)).toEqual({
      archived_at: '2026-12-09T01:00:00.000Z',
      is_active: false,
    });
  });

  test('undo restores a previously active item', () => {
    expect(contentRestorePatch(true)).toEqual({ archived_at: null, is_active: true });
  });

  test('undo keeps a previously inactive item inactive', () => {
    expect(contentRestorePatch(false)).toEqual({ archived_at: null, is_active: false });
  });

  test('member plans keep their status and workout history when removed and restored', () => {
    expect(contentArchivePatch('2026-12-09T01:00:00.000Z')).toEqual({ archived_at: '2026-12-09T01:00:00.000Z' });
    expect(contentRestorePatch()).toEqual({ archived_at: null });
  });
});
