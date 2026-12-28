import { describe, expect, it } from 'vitest';
import {
  computeContentBounds,
  resizeRotatedRect,
  screenToWorld,
  worldToScreen,
  zoomAroundPoint,
} from '../../shared/geometry.js';
import { generateCutoutSpecs, generateTornClipPath } from '../../shared/prng.js';
import { generateInitialKeys, generateKeyBetween, sortByZIndex } from '../../shared/zIndex.js';
import { validateItemProps } from '../../shared/types.js';
import { UndoStack } from '../../src/lib/undoStack.js';
import { continueBulletOnNewline, hasBullets, toggleBulletLines } from '../../src/lib/textFormat.js';

describe('Fractional zIndex', () => {
  it('generates strictly ascending initial keys', () => {
    const keys = generateInitialKeys(20);
    for (let i = 1; i < keys.length; i++) {
      expect(keys[i - 1] < keys[i]).toBe(true);
    }
  });

  it('inserts keys cleanly between tight neighbors', () => {
    let a = 'a';
    const b = 'b';
    for (let i = 0; i < 12; i++) {
      const mid = generateKeyBetween(a, b);
      expect(mid > a).toBe(true);
      expect(mid < b).toBe(true);
      a = mid;
    }
  });

  it('sorts items lexicographically by zIndex', () => {
    const items = [
      { id: 'c', zIndex: 'z' },
      { id: 'a', zIndex: '0' },
      { id: 'b', zIndex: 'M' },
    ];
    expect(sortByZIndex(items).map((i) => i.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('Geometry math', () => {
  it('round-trips screen and world coordinates accurately', () => {
    const vp = { x: 140, y: -85, zoom: 1.75 };
    const world = screenToWorld(412, 309, vp);
    const screen = worldToScreen(world.x, world.y, vp);
    expect(screen.x).toBeCloseTo(412, 6);
    expect(screen.y).toBeCloseTo(309, 6);
  });

  it('keeps anchor point fixed when zooming around point', () => {
    const vp = { x: 20, y: 40, zoom: 1 };
    const before = screenToWorld(300, 200, vp);
    const zoomed = zoomAroundPoint(vp, 300, 200, 2.2);
    const after = screenToWorld(300, 200, zoomed);
    expect(after.x).toBeCloseTo(before.x, 6);
    expect(after.y).toBeCloseTo(before.y, 6);
  });

  it('keeps opposite corner fixed when resizing a rotated rect', () => {
    const orig = { x: 100, y: 100, width: 200, height: 100, rotation: 30 };
    const next = resizeRotatedRect(orig, 'se', 40, 50, false, 40);
    expect(next.width).toBeGreaterThan(orig.width);
    expect(next.height).toBeGreaterThan(orig.height);
    // NW corner should remain unchanged in world space
    const cornerNw = (r: { x: number; y: number; width: number; height: number }, rot: number) => {
      const cx = r.x + r.width / 2;
      const cy = r.y + r.height / 2;
      const rad = (rot * Math.PI) / 180;
      const lx = -r.width / 2;
      const ly = -r.height / 2;
      return {
        x: cx + lx * Math.cos(rad) - ly * Math.sin(rad),
        y: cy + lx * Math.sin(rad) + ly * Math.cos(rad),
      };
    };
    const b1 = cornerNw(orig, 30);
    const b2 = cornerNw(next, 30);
    expect(b2.x).toBeCloseTo(b1.x, 4);
    expect(b2.y).toBeCloseTo(b1.y, 4);
  });

  it('computes padded bounding box for rotated items', () => {
    const bounds = computeContentBounds(
      [{ x: 0, y: 0, width: 100, height: 100, rotation: 45 }],
      20,
    );
    expect(bounds.width).toBeGreaterThan(140 + 39);
    expect(bounds.height).toBeGreaterThan(140 + 39);
  });
});

describe('Deterministic PRNG visuals', () => {
  it('produces identical torn polygons for the same seed', () => {
    const p1 = generateTornClipPath(4200, 'rough');
    const p2 = generateTornClipPath(4200, 'rough');
    const p3 = generateTornClipPath(4201, 'rough');
    expect(p1).toBe(p2);
    expect(p1.startsWith('polygon(')).toBe(true);
    expect(p1).not.toBe(p3);
  });

  it('produces identical cutout lettering specs for "Vision board"', () => {
    const a = generateCutoutSpecs('Vision board', 2027);
    const b = generateCutoutSpecs('Vision board', 2027);
    expect(a).toEqual(b);
    expect(a.length).toBe('Vision board'.length);
    expect(a[6].isSpace).toBe(true);
  });
});

describe('UndoStack', () => {
  it('supports undo, redo, and clears redo branch on new action', () => {
    const stack = new UndoStack();
    stack.push({ kind: 'update', itemId: '1', before: { x: 0 }, after: { x: 10 } });
    stack.push({ kind: 'update', itemId: '1', before: { x: 10 }, after: { x: 20 } });
    expect(stack.canUndo()).toBe(true);
    const u1 = stack.popUndo();
    expect(u1 && u1.kind === 'update' ? u1.after.x : null).toBe(20);
    expect(stack.canRedo()).toBe(true);
    const r1 = stack.popRedo();
    expect(r1 && r1.kind === 'update' ? r1.after.x : null).toBe(20);
    stack.popUndo();
    stack.push({ kind: 'update', itemId: '1', before: { x: 10 }, after: { x: 99 } });
    expect(stack.canRedo()).toBe(false);
  });
});

describe('Sticker image schema', () => {
  it('validates sticker frame style, cutout shape, and border thickness', () => {
    const parsed = validateItemProps('image', {
      src: '/sample-assets/poster-botanical.jpg',
      frameStyle: 'sticker',
      stickerShape: 'heart',
      stickerBorder: 'thick',
      caption: '',
      captionFont: 'hand',
      tape: 'none',
      tapeColor: 'cream',
      alt: 'Botanical sticker',
      naturalWidth: 900,
      naturalHeight: 1200,
    }) as { frameStyle: string; stickerShape: string; stickerBorder: string };
    expect(parsed.frameStyle).toBe('sticker');
    expect(parsed.stickerShape).toBe('heart');
    expect(parsed.stickerBorder).toBe('thick');
  });
});

describe('Bullet pointers & emoji text', () => {
  it('toggles bullet pointers on and off across multi-line notes including emojis', () => {
    const raw = 'learn pottery 🎨\nread 12 novels 📚';
    expect(hasBullets(raw)).toBe(false);
    const bulleted = toggleBulletLines(raw);
    expect(bulleted).toBe('• learn pottery 🎨\n• read 12 novels 📚');
    expect(hasBullets(bulleted)).toBe(true);
    expect(toggleBulletLines(bulleted)).toBe(raw);
    expect(toggleBulletLines('')).toBe('• ');
  });

  it('continues bullet marker on Shift+Enter and exits on empty bullet', () => {
    const cont = continueBulletOnNewline('• walk at dusk', 14, 14);
    expect(cont).toEqual({ value: '• walk at dusk\n• ', cursor: 17 });
    const exit = continueBulletOnNewline('• first\n• ', 10, 10);
    expect(exit).toEqual({ value: '• first\n', cursor: 8 });
  });
});
