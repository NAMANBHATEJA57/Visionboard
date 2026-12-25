/**
 * Lexicographical fractional indexing using digits 0-9, A-Z, a-z (base-62).
 * Allows inserting items strictly between any two existing layer keys
 * without renumbering sibling rows.
 */
const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const BASE = ALPHABET.length;

function charVal(ch: string): number {
  const idx = ALPHABET.indexOf(ch);
  return idx === -1 ? 0 : idx;
}

export function generateKeyBetween(a: string | null, b: string | null): string {
  if (a !== null && b !== null && a >= b) {
    throw new Error(`Invalid fractional index bounds: "${a}" >= "${b}"`);
  }

  let prefix = '';
  let i = 0;

  while (true) {
    const ca = a === null ? 0 : i < a.length ? charVal(a[i]) : 0;
    const cb = b === null ? BASE : i < b.length ? charVal(b[i]) : BASE;

    if (cb - ca > 1) {
      const mid = Math.floor((ca + cb) / 2);
      return prefix + ALPHABET[mid];
    }

    if (cb - ca === 1) {
      // Go deeper under `a` side; once we append past `a`, ensure > a and still < b
      prefix += ALPHABET[ca];
      i++;
      while (true) {
        const na = a === null ? 0 : i < a.length ? charVal(a[i]) : 0;
        if (BASE - na > 1) {
          const mid = Math.floor((na + BASE) / 2);
          return prefix + ALPHABET[mid];
        }
        prefix += ALPHABET[na];
        i++;
      }
    }

    // ca === cb
    prefix += ALPHABET[ca];
    i++;
  }
}

export function generateInitialKeys(count: number): string[] {
  const keys: string[] = [];
  let prev: string | null = null;
  for (let i = 0; i < count; i++) {
    const next = generateKeyBetween(prev, null);
    keys.push(next);
    prev = next;
  }
  return keys;
}

export function sortByZIndex<T extends { zIndex: string; updatedAt?: number; id: string }>(
  items: T[],
): T[] {
  return [...items].sort((x, y) => {
    if (x.zIndex < y.zIndex) return -1;
    if (x.zIndex > y.zIndex) return 1;
    return x.id.localeCompare(y.id);
  });
}
