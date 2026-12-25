import type { BoardItem, ItemPatch } from '@shared/types';

export type UndoEntry =
  | { kind: 'create'; item: BoardItem }
  | { kind: 'delete'; item: BoardItem }
  | { kind: 'update'; itemId: string; before: ItemPatch; after: ItemPatch };

const MAX_HISTORY = 100;

export class UndoStack {
  public past: UndoEntry[] = [];
  public future: UndoEntry[] = [];

  public push(entry: UndoEntry): void {
    this.past.push(entry);
    if (this.past.length > MAX_HISTORY) {
      this.past.shift();
    }
    this.future = [];
  }

  public popUndo(): UndoEntry | null {
    const entry = this.past.pop() ?? null;
    if (entry) this.future.push(entry);
    return entry;
  }

  public popRedo(): UndoEntry | null {
    const entry = this.future.pop() ?? null;
    if (entry) this.past.push(entry);
    return entry;
  }

  public canUndo(): boolean {
    return this.past.length > 0;
  }

  public canRedo(): boolean {
    return this.future.length > 0;
  }

  public clear(): void {
    this.past = [];
    this.future = [];
  }
}
