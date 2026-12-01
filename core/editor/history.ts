export interface HistoryEntry {
  label: string;
  undo: () => void;
  redo: () => void;
}

/**
 * Bounded undo/redo stack. Commands are captured as closures so the store can
 * apply them to the document snapshot and record the inverse immediately.
 */
export class HistoryStack {
  private past: HistoryEntry[] = [];
  private future: HistoryEntry[] = [];

  constructor(private readonly limit = 100) {}

  push(entry: HistoryEntry): void {
    this.past.push(entry);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  get undoLabel(): string | null {
    return this.past.at(-1)?.label ?? null;
  }

  get redoLabel(): string | null {
    return this.future.at(-1)?.label ?? null;
  }

  undo(): HistoryEntry | null {
    const entry = this.past.pop();
    if (!entry) return null;
    entry.undo();
    this.future.push(entry);
    return entry;
  }

  redo(): HistoryEntry | null {
    const entry = this.future.pop();
    if (!entry) return null;
    entry.redo();
    this.past.push(entry);
    return entry;
  }

  clear(): void {
    this.past = [];
    this.future = [];
  }

  /** Serialized labels for the history panel (oldest first). */
  list(): string[] {
    return this.past.map((e) => e.label);
  }
}
