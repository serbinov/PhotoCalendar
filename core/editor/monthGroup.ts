import type { CustomObjects, ObjNode, ObjectEdit, Page } from '@/types';
import { uid } from '@/lib/utils';
import { isMonthPage } from './monthSync';
import { pageKeyForPages } from './objectRules';

const OWN_FIELDS = ['text', 'runs', 'glyph'] as const;

function ownValues(node: ObjNode): Partial<ObjNode> {
  if (node.kind === 'text') return { text: node.text, runs: node.runs };
  if (node.kind === 'emoji') return { glyph: node.glyph };
  return {};
}

interface SpreadOptions {
  /** The object this copy was made from, as it looks on the given page. */
  original?: (pageIndex: number) => ObjNode | undefined;
  monthName: (month: number) => string;
}

function fitToMonth(
  node: ObjNode,
  from: Page,
  to: Page,
  original: ObjNode | undefined,
  monthName: (month: number) => string,
): ObjNode {
  const copy: ObjNode = { ...structuredClone(node), id: uid(node.kind) };
  if (original && original.kind === node.kind) {
    return { ...copy, ...ownValues(original) } as ObjNode;
  }
  if (from.month === undefined || to.month === undefined) return copy;
  if (copy.kind === 'text' && copy.text === monthName(from.month)) {
    return { ...copy, text: monthName(to.month), runs: [] };
  }
  if (copy.kind === 'calendar' && copy.month === from.month) return { ...copy, month: to.month };
  return copy;
}

/** Puts an added object on every month page; the copies then change together. */
export function spreadAcrossMonths(
  custom: CustomObjects | undefined,
  pages: Page[],
  pageIndex: number,
  node: ObjNode,
  { original, monthName }: SpreadOptions,
): CustomObjects {
  const source = pages[pageIndex];
  const next: CustomObjects = { ...(custom ?? {}) };
  if (!source || !isMonthPage(source)) return next;
  const monthGroup = node.monthGroup ?? uid('group');
  pages.forEach((page, index) => {
    if (page.role !== source.role) return;
    const key = pageKeyForPages(pages, index);
    const list = next[key] ?? [];
    if (index === pageIndex) {
      const linked = { ...node, monthGroup };
      next[key] = list.some((item) => item.id === node.id)
        ? list.map((item) => (item.id === node.id ? linked : item))
        : [...list, linked];
      return;
    }
    if (list.some((item) => item.monthGroup === monthGroup)) return;
    const copy = fitToMonth(node, source, page, original?.(index), monthName);
    next[key] = [...list, { ...copy, monthGroup }];
  });
  return next;
}

/** Leaves the object on its own page only. */
export function keepOnOneMonth(custom: CustomObjects | undefined, node: ObjNode): CustomObjects {
  return Object.fromEntries(
    Object.entries(custom ?? {}).map(([key, list]) => [
      key,
      list.flatMap((item) => {
        if (item.id === node.id) {
          const single = { ...item };
          delete single.monthGroup;
          return [single];
        }
        return node.monthGroup && item.monthGroup === node.monthGroup ? [] : [item];
      }),
    ]),
  );
}

export function sameMonthGroup(item: ObjNode, node: ObjNode): boolean {
  return item.id === node.id || Boolean(node.monthGroup && item.monthGroup === node.monthGroup);
}

/** The edit as it reaches a copy on another month: a month keeps wording that was already its own. */
export function editForCopy(node: ObjNode, copy: ObjNode, edit: ObjectEdit): ObjectEdit {
  if (copy.id === node.id || !edit.patch) return edit;
  const mine = ownValues(node) as Record<string, unknown>;
  const theirs = ownValues(copy) as Record<string, unknown>;
  if (OWN_FIELDS.every((field) => field === 'runs' || mine[field] === theirs[field])) return edit;
  const patch = Object.fromEntries(
    Object.entries(edit.patch).filter(
      ([field]) => !(OWN_FIELDS as readonly string[]).includes(field),
    ),
  );
  return { ...edit, patch: patch as ObjectEdit['patch'] };
}
