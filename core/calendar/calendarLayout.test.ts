import { describe, expect, it } from 'vitest';
import { buildYearGrid, gridMetrics, monthTitle, weekdayHeaders } from './calendarLayout';

describe('calendar layout helpers', () => {
  it('builds a 4×3 year grid with twelve months', () => {
    const cells = buildYearGrid(2027, { locale: 'ru', today: new Date(2026, 11, 1) });
    expect(cells).toHaveLength(12);
    expect(cells[0]).toMatchObject({ month: 0, col: 0, row: 0 });
    expect(cells[11]).toMatchObject({ month: 11, col: 3, row: 2 });
    expect(cells.every((c) => c.calendar.days.length === 42)).toBe(true);
  });

  it('supports a 3×4 grid as well', () => {
    const cells = buildYearGrid(2027, { locale: 'en', cols: 3, rows: 4 });
    expect(cells[3]).toMatchObject({ month: 3, col: 0, row: 1 });
  });

  it('rejects grids that do not fit 12 months', () => {
    expect(() => buildYearGrid(2027, { locale: 'en', cols: 3, rows: 3 })).toThrow(RangeError);
  });

  it('localizes month titles', () => {
    expect(monthTitle(2027, 0, 'ru')).toBe('Январь 2027');
    expect(monthTitle(2027, 0, 'en')).toBe('January 2027');
  });

  it('rotates weekday headers', () => {
    expect(weekdayHeaders(1, 'en')).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(weekdayHeaders(0, 'en')[0]).toBe('Sun');
  });

  it('reports grid metrics', () => {
    const cells = buildYearGrid(2027, { locale: 'ru' });
    expect(gridMetrics(cells[0]!.calendar)).toMatchObject({ cols: 7, rows: 6, dayCells: 42 });
  });
});
