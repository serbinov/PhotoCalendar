import type { ObjNode, ObjectId, Page, ProjectDoc, TransformableObject } from '@/types';
import { uid } from '@/lib/utils';

export interface CommandContext {
  doc: ProjectDoc;
  pageIndex: number;
}

export interface Command {
  readonly type: string;
  apply(ctx: CommandContext): void;
  undo(ctx: CommandContext): void;
  /** Commands that don't pollute history (selection-like, no-ops). */
  readonly transient?: boolean;
}

/** Creates a command from a before/after snapshot of a page's objects. */
export function snapshotCommand(
  type: string,
  pageIndex: number,
  before: ObjNode[],
  after: ObjNode[],
): Command {
  return {
    type,
    apply(ctx) {
      ctx.doc.pages[pageIndex]!.objects = after;
    },
    undo(ctx) {
      ctx.doc.pages[pageIndex]!.objects = before;
    },
  };
}

export function setObjectsCommand(pageIndex: number, before: ObjNode[], after: ObjNode[], label: string): Command {
  return {
    type: label,
    apply(ctx) {
      ctx.doc.pages[pageIndex]!.objects = after;
    },
    undo(ctx) {
      ctx.doc.pages[pageIndex]!.objects = before;
    },
  };
}

export function addObjectCommand(pageIndex: number, node: ObjNode): Command {
  return {
    type: 'add-object',
    apply(ctx) {
      ctx.doc.pages[pageIndex]!.objects.push(node);
    },
    undo(ctx) {
      const page = ctx.doc.pages[pageIndex]!;
      page.objects = page.objects.filter((o) => o.id !== node.id);
    },
  };
}

export function removeObjectsCommand(pageIndex: number, ids: ObjectId[]): Command {
  let removed: Array<{ node: ObjNode; index: number }> = [];
  const idSet = new Set(ids);
  return {
    type: 'remove-objects',
    apply(ctx) {
      const page = ctx.doc.pages[pageIndex]!;
      removed = page.objects
        .map((node, index) => ({ node, index }))
        .filter((entry) => idSet.has(entry.node.id));
      page.objects = page.objects.filter((o) => !idSet.has(o.id));
    },
    undo(ctx) {
      const page = ctx.doc.pages[pageIndex]!;
      for (const entry of [...removed].sort((a, b) => a.index - b.index)) {
        page.objects.splice(Math.min(entry.index, page.objects.length), 0, entry.node);
      }
    },
  };
}

export function updateObjectCommand(
  pageIndex: number,
  id: ObjectId,
  patch: Partial<TransformableObject>,
  label = 'update-object',
): Command {
  let previous: Partial<ObjNode> | null = null;
  return {
    type: label,
    apply(ctx) {
      const page = ctx.doc.pages[pageIndex]!;
      const node = page.objects.find((o) => o.id === id);
      if (!node) return;
      const copy: Record<string, unknown> = {};
      for (const key of Object.keys(patch)) {
        copy[key] = (node as unknown as Record<string, unknown>)[key];
      }
      previous = copy as Partial<ObjNode>;
      Object.assign(node, patch);
    },
    undo(ctx) {
      if (!previous) return;
      const page = ctx.doc.pages[pageIndex]!;
      const node = page.objects.find((o) => o.id === id);
      if (node) Object.assign(node, previous);
    },
  };
}

export function reorderCommand(pageIndex: number, orderedIds: ObjectId[]): Command {
  let previous: ObjNode[] | null = null;
  return {
    type: 'reorder',
    apply(ctx) {
      const page = ctx.doc.pages[pageIndex]!;
      previous = page.objects.slice();
      const byId = new Map(page.objects.map((o) => [o.id, o]));
      const reordered = orderedIds.map((id) => byId.get(id)).filter((o): o is ObjNode => Boolean(o));
      const tail = page.objects.filter((o) => !orderedIds.includes(o.id));
      page.objects = [...reordered, ...tail].map((o, index) => ({ ...o, z: index }));
    },
    undo(ctx) {
      if (previous) ctx.doc.pages[pageIndex]!.objects = previous;
    },
  };
}

export function duplicateObjectsCommand(pageIndex: number, ids: ObjectId[], offsetMm = 5): { command: Command; newIds: ObjectId[] } {
  const newIds: ObjectId[] = [];
  let added: ObjNode[] = [];
  const command: Command = {
    type: 'duplicate-objects',
    apply(ctx) {
      const page = ctx.doc.pages[pageIndex]!;
      const originals = page.objects.filter((o) => ids.includes(o.id));
      added = originals.map((original) => {
        const copy = structuredClone(original) as ObjNode;
        copy.id = uid(original.kind);
        copy.transform = { ...copy.transform, x: copy.transform.x + offsetMm, y: copy.transform.y + offsetMm };
        copy.z = page.objects.length + added.length;
        newIds.push(copy.id);
        return copy;
      });
      page.objects.push(...added);
    },
    undo(ctx) {
      const page = ctx.doc.pages[pageIndex]!;
      const idsToRemove = new Set(added.map((o) => o.id));
      page.objects = page.objects.filter((o) => !idsToRemove.has(o.id));
    },
  };
  return { command, newIds };
}

export function replacePageObjectsCommand(pageIndex: number, after: ObjNode[], label = 'replace-page'): Command {
  return {
    type: label,
    apply(ctx) {
      ctx.doc.pages[pageIndex]!.objects = after;
    },
    undo(_ctx) {
      // No-op: callers that need undo should use snapshotCommand/setObjectsCommand.
    },
  };
}

export function swapPagesCommand(a: number, b: number): Command {
  let pageA: Page | null = null;
  let pageB: Page | null = null;
  return {
    type: 'swap-pages',
    apply(ctx) {
      const pages = ctx.doc.pages;
      pageA = pages[a] ?? null;
      pageB = pages[b] ?? null;
      if (!pageA || !pageB) return;
      pages[a] = pageB;
      pages[b] = pageA;
    },
    undo(ctx) {
      if (!pageA || !pageB) return;
      ctx.doc.pages[a] = pageA;
      ctx.doc.pages[b] = pageB;
    },
  };
}

export function duplicatePageCommand(pageIndex: number): { command: Command; newIndex: number } {
  let inserted = false;
  const command: Command = {
    type: 'duplicate-page',
    apply(ctx) {
      if (inserted) return;
      const page = ctx.doc.pages[pageIndex]!;
      const copy = structuredClone(page) as Page;
      copy.id = uid('page');
      copy.objects = copy.objects.map((o) => ({ ...o, id: uid(o.kind) }));
      ctx.doc.pages.splice(pageIndex + 1, 0, copy);
      inserted = true;
    },
    undo(ctx) {
      if (inserted) {
        ctx.doc.pages.splice(pageIndex + 1, 1);
        inserted = false;
      }
    },
  };
  return { command, newIndex: pageIndex + 1 };
}
