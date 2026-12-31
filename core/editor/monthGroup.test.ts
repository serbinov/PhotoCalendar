import { describe, expect, it } from 'vitest';
import type { CustomObjects, ObjNode, Page } from '@/types';
import { createCalendarNode, createDecorNode, createTextNode } from './nodeFactory';
import { editForCopy, keepOnOneMonth, sameMonthGroup, spreadAcrossMonths } from './monthGroup';

const page = (role: Page['role'], month?: number): Page => ({
  id: `${role}-${month}`,
  role,
  ...(month !== undefined ? { month } : {}),
  components: { kind: 'month' },
  background: '#ffffff',
  objects: [],
});
const pages = [page('cover'), page('month', 0), page('month', 1), page('month', 2)];
const monthName = (month: number) => ['Январь', 'Февраль', 'Март'][month]!;
const listOf = (custom: CustomObjects, month: number): ObjNode[] =>
  custom[`month:${month}:0`] ?? [];

describe('monthGroup', () => {
  it('copies an object to every month and never to the cover', () => {
    const node = createDecorNode({ shape: 'brush' });
    const custom = spreadAcrossMonths(undefined, pages, 2, node, { monthName });
    expect(Object.keys(custom).sort()).toEqual(['month:0:0', 'month:1:0', 'month:2:0']);
    const all = [0, 1, 2].flatMap((month) => listOf(custom, month));
    expect(new Set(all.map((item) => item.id)).size).toBe(3);
    expect(all.every((item) => sameMonthGroup(item, listOf(custom, 1)[0]!))).toBe(true);
    const again = spreadAcrossMonths(custom, pages, 2, listOf(custom, 1)[0]!, { monthName });
    expect(again).toEqual(custom);
  });

  it('gives each month its own name and dates', () => {
    const title = createTextNode({ text: 'Февраль' });
    const titles = spreadAcrossMonths({}, pages, 2, title, { monthName });
    expect([0, 1, 2].map((month) => (listOf(titles, month)[0] as { text: string }).text)).toEqual([
      'Январь',
      'Февраль',
      'Март',
    ]);
    const grid = createCalendarNode({ layout: 'month', month: 1 });
    const grids = spreadAcrossMonths({}, pages, 2, grid, { monthName });
    expect([0, 1, 2].map((month) => (listOf(grids, month)[0] as { month?: number }).month)).toEqual(
      [0, 1, 2],
    );
  });

  it('takes the wording from the original object of each page', () => {
    const custom = spreadAcrossMonths({}, pages, 1, createTextNode({ text: 'ЯНВАРЬ 2027' }), {
      monthName,
      original: (index) => createTextNode({ text: `Страница ${index}` }),
    });
    expect((listOf(custom, 2)[0] as { text: string }).text).toBe('Страница 3');
  });

  it('shares the look but keeps wording that already differs', () => {
    const mine = createTextNode({ text: 'Январь' });
    const theirs = createTextNode({ text: 'Март' });
    const edit = { patch: { text: 'Зима', color: '#ff0000' } };
    expect(editForCopy(mine, theirs, edit).patch).toEqual({ color: '#ff0000' });
    expect(editForCopy(mine, createTextNode({ text: 'Январь' }), edit)).toEqual(edit);
  });

  it('can go back to a single page', () => {
    const custom = spreadAcrossMonths({}, pages, 2, createDecorNode(), { monthName });
    const single = keepOnOneMonth(custom, listOf(custom, 1)[0]!);
    expect([0, 1, 2].map((month) => listOf(single, month).length)).toEqual([0, 1, 0]);
    expect(listOf(single, 1)[0]!.monthGroup).toBeUndefined();
  });
});
