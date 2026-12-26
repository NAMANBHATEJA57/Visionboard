import { describe, expect, it } from 'vitest';
import {
  collectBoardTags,
  computeBoardDiff,
  formatDiffSummary,
  getItemDisplayName,
  itemMatchesFilters,
  normalizeTag,
  normalizeTags,
} from '../../shared/itemMeta.js';
import { buildPresentationStops } from '../../shared/presentation.js';
import type { BoardItem } from '../../shared/types.js';

function makeNote(id: string, text: string, overrides?: Partial<BoardItem>): BoardItem {
  return {
    id,
    boardId: 'b1',
    type: 'note',
    x: 0,
    y: 0,
    width: 200,
    height: 150,
    rotation: 0,
    zIndex: 'a',
    version: 1,
    updatedBy: 'u1',
    updatedAt: 1,
    deletedAt: null,
    props: {
      text,
      color: 'butter',
      tearSeed: 1,
      tearStyle: 'soft',
      tape: 'none',
      tapeColor: 'cream',
      font: 'hand',
      fontSize: 24,
      align: 'left',
      ...((overrides?.props as Record<string, unknown>) ?? {}),
    },
    ...(overrides ? { ...overrides, props: {
      text,
      color: 'butter',
      tearSeed: 1,
      tearStyle: 'soft',
      tape: 'none',
      tapeColor: 'cream',
      font: 'hand',
      fontSize: 24,
      align: 'left',
      ...((overrides.props as Record<string, unknown>) ?? {}),
    } } : {}),
  } as BoardItem;
}

describe('Item metadata, tags, and search filters', () => {
  it('normalizes tags and caps count at 10', () => {
    expect(normalizeTag('  Slow Mornings!! ')).toBe('slow-mornings');
    expect(
      normalizeTags(['Travel', 'travel', '  ', ...Array.from({ length: 12 }, (_, i) => `t${i}`)]),
    ).toHaveLength(10);
  });

  it('derives display names and matches search query, type, and tags', () => {
    const note = makeNote('n1', 'Learn pottery\nweekends', {
      props: { tags: ['craft', '2027'] } as BoardItem['props'],
    });
    const renamed = makeNote('n2', 'Hidden note', {
      props: { name: 'Studio goals', tags: ['work'], hidden: true } as BoardItem['props'],
    });
    expect(getItemDisplayName(note)).toBe('Learn pottery');
    expect(getItemDisplayName(renamed)).toBe('Studio goals');
    expect(itemMatchesFilters(note, 'pottery', 'note', ['craft'])).toBe(true);
    expect(itemMatchesFilters(note, 'pottery', 'image', ['craft'])).toBe(false);
    expect(itemMatchesFilters(note, '', 'all', ['craft', 'missing'])).toBe(false);
    expect(collectBoardTags([note, renamed]).map((t) => t.tag)).toContain('craft');
  });
});

describe('Version diff summary', () => {
  it('reports added, removed, modified, title, and background changes', () => {
    const n1 = makeNote('n1', 'Alpha');
    const n2 = makeNote('n2', 'Beta');
    const n2Changed = makeNote('n2', 'Beta updated');
    const n3 = makeNote('n3', 'Gamma');

    const diff = computeBoardDiff(
      { title: 'Now', backgroundStyle: 'dotted', items: [n1, n2] },
      { title: 'Then', backgroundStyle: 'kraft', items: [n2Changed, n3] },
    );
    expect(diff).toMatchObject({
      added: 1,
      removed: 1,
      modified: 1,
      titleChanged: true,
      backgroundChanged: true,
    });
    expect(formatDiffSummary(diff)).toContain('add 1 piece');
    expect(formatDiffSummary(diff)).toContain('remove 1 piece');
    expect(formatDiffSummary(diff)).toContain('safety snapshot');
  });
});

describe('Presentation stops', () => {
  it('always starts with overview, skips hidden/doodles, and prioritizes selected items', () => {
    const a = makeNote('a', 'First', { x: 400, y: 100 });
    const b = makeNote('b', 'Second', { x: 100, y: 100 });
    const hidden = makeNote('h', 'Secret', {
      x: 100,
      y: 300,
      props: { hidden: true } as BoardItem['props'],
    });
    const doodle: BoardItem = {
      id: 'd1',
      boardId: 'b1',
      type: 'doodle',
      x: 50,
      y: 50,
      width: 60,
      height: 60,
      rotation: 0,
      zIndex: 'z',
      version: 1,
      updatedBy: 'u1',
      updatedAt: 1,
      deletedAt: null,
      props: { kind: 'heart', strokeColor: '#9E5861', strokeWidth: 2, seed: 1 },
    };

    const allStops = buildPresentationStops([a, b, hidden, doodle]);
    expect(allStops.map((s) => s.itemId ?? s.kind)).toEqual(['overview', 'b', 'a']);

    const selStops = buildPresentationStops([a, b, hidden, doodle], ['a']);
    expect(selStops.map((s) => s.itemId ?? s.kind)).toEqual(['overview', 'a']);
  });
});
