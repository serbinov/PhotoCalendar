import { describe, expect, it } from 'vitest';
import type { TextRun } from '@/types';
import {
  applyColorToRange,
  normalizeRuns,
  runColorAt,
  selectionColor,
  shiftRuns,
  textSpans,
  wrapTextWithRuns,
} from './textRuns';

const measure = (value: string) => value.length;

describe('text runs', () => {
  it('normalizes, clamps and merges runs', () => {
    const runs: TextRun[] = [
      { start: 3, end: 6, color: '#ff0000' },
      { start: 0, end: 3, color: '#ff0000' },
      { start: 8, end: 99, color: '#0000ff' },
    ];
    expect(normalizeRuns(runs, 10)).toEqual([
      { start: 0, end: 6, color: '#ff0000' },
      { start: 8, end: 10, color: '#0000ff' },
    ]);
  });

  it('returns the fallback color outside runs', () => {
    const runs = [{ start: 1, end: 3, color: '#ff0000' }];
    expect(runColorAt(runs, 5, 0, '#111111')).toBe('#111111');
    expect(runColorAt(runs, 5, 2, '#111111')).toBe('#ff0000');
  });

  it('applies color to a selection and splits overlapping runs', () => {
    const text = 'abcdefghij';
    const runs = [{ start: 0, end: 10, color: '#111111' }];
    expect(applyColorToRange(text, runs, 3, 6, '#ff0000')).toEqual([
      { start: 0, end: 3, color: '#111111' },
      { start: 3, end: 6, color: '#ff0000' },
      { start: 6, end: 10, color: '#111111' },
    ]);
    expect(applyColorToRange(text, runs, 2, 4, '#ff0000')).toEqual([
      { start: 0, end: 2, color: '#111111' },
      { start: 2, end: 4, color: '#ff0000' },
      { start: 4, end: 10, color: '#111111' },
    ]);
  });

  it('detects a uniform selection color', () => {
    const text = 'abcdef';
    const runs = [{ start: 2, end: 4, color: '#ff0000' }];
    expect(selectionColor(text, runs, '#111111', 2, 4)).toBe('#ff0000');
    expect(selectionColor(text, runs, '#111111', 1, 3)).toBe('#111111');
  });

  it('splits text into contiguous colored spans', () => {
    expect(textSpans('abc', [{ start: 1, end: 2, color: '#ff0000' }], '#111111')).toEqual([
      { text: 'a', color: '#111111', start: 0, end: 1 },
      { text: 'b', color: '#ff0000', start: 1, end: 2 },
      { text: 'c', color: '#111111', start: 2, end: 3 },
    ]);
    expect(textSpans('a😀b', [{ start: 1, end: 3, color: '#00ff00' }], '#111111')).toEqual([
      { text: 'a', color: '#111111', start: 0, end: 1 },
      { text: '😀', color: '#00ff00', start: 1, end: 3 },
      { text: 'b', color: '#111111', start: 3, end: 4 },
    ]);
  });
});

describe('text wrapping with runs', () => {
  it('wraps words and keeps colored segments', () => {
    const text = 'Hello world';
    const runs = [{ start: 0, end: 5, color: '#ff0000' }];
    const lines = wrapTextWithRuns(text, runs, 6, measure, '#111111');
    expect(lines.map((line) => line.text)).toEqual(['Hello', 'world']);
    expect(lines[0]!.segments).toEqual([{ text: 'Hello', color: '#ff0000' }]);
    expect(lines[0]!.width).toBe(5);
    expect(lines[1]!.segments).toEqual([{ text: 'world', color: '#111111' }]);
  });

  it('keeps explicit line breaks', () => {
    const lines = wrapTextWithRuns('ab\ncd', undefined, 20, measure, '#111111');
    expect(lines.map((line) => line.text)).toEqual(['ab', 'cd']);
  });

  it('splits a word wider than the line', () => {
    const lines = wrapTextWithRuns('abcdef', undefined, 2, measure, '#111111');
    expect(lines.map((line) => line.text)).toEqual(['ab', 'cd', 'ef']);
  });

  it('keeps words that fit exactly without the trailing space', () => {
    const lines = wrapTextWithRuns('ab cd', undefined, 5, measure, '#111111');
    expect(lines.map((line) => line.text)).toEqual(['ab cd']);
    const wrapped = wrapTextWithRuns('ab cd ef', undefined, 5, measure, '#111111');
    expect(wrapped.map((line) => line.text)).toEqual(['ab cd', 'ef']);
    expect(wrapped[0]!.width).toBe(5);
  });

  it('never splits an emoji into surrogate halves', () => {
    const lines = wrapTextWithRuns('🌿', undefined, 1, measure, '#111111');
    expect(lines.map((line) => line.text)).toEqual(['🌿']);
    const word = wrapTextWithRuns('a🌿b', undefined, 2, measure, '#111111');
    expect(word.map((line) => line.text)).toEqual(['a', '🌿', 'b']);
  });
});

describe('shifting runs on edit', () => {
  const red = [{ start: 6, end: 11, color: '#ff0000' }];

  it('moves a run when text is typed before it', () => {
    expect(shiftRuns(red, 'Hello World', 'Big Hello World')).toEqual([
      { start: 10, end: 15, color: '#ff0000' },
    ]);
  });

  it('moves a run when text is deleted before it', () => {
    expect(shiftRuns(red, 'Hello World', 'Hi World')).toEqual([
      { start: 3, end: 8, color: '#ff0000' },
    ]);
  });

  it('extends a run when typing inside it', () => {
    expect(shiftRuns(red, 'Hello World', 'Hello Wooorld')).toEqual([
      { start: 6, end: 13, color: '#ff0000' },
    ]);
  });

  it('keeps runs before the edit and drops deleted ones', () => {
    const runs = [
      { start: 0, end: 5, color: '#00ff00' },
      { start: 6, end: 11, color: '#ff0000' },
    ];
    expect(shiftRuns(runs, 'Hello World', 'Hello ')).toEqual([
      { start: 0, end: 5, color: '#00ff00' },
    ]);
  });
});
