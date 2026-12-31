import { describe, expect, it } from 'vitest';
import type { PrintProfile } from '@/types/print';
import { PRINT_PROFILES } from '@/core/print/printProfiles';
import {
  CALENDAR_STYLES,
  EMOJI_FONT,
  STYLE_FONT,
  buildStyledPages,
  findStyle,
} from '@/core/templates/styles';
import { drawMonthCalendar, isDedicatedEmojiFont } from './renderPages';

const GLYPH = 5;

interface DrawnText {
  text: string;
  x: number;
  align: string;
  y: number;
}

function recordingContext(drawn: DrawnText[]): CanvasRenderingContext2D {
  const state: Record<string, unknown> = { textAlign: 'left' };
  return new Proxy(state, {
    get: (target, key: string) => {
      if (key === 'fillText')
        return (text: string, x: number, y: number) =>
          drawn.push({ text, x, y, align: String(target['textAlign']) });
      if (key === 'measureText')
        return (text: string) => ({
          width: text.length * GLYPH,
          actualBoundingBoxAscent: 0,
          actualBoundingBoxDescent: 0,
        });
      return key in target ? target[key] : () => undefined;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const FORMATS = [
  'flip-a4-portrait-wall',
  'flip-slim-desk-297x102',
  'pyramid-base-ribbon',
  'poster-a3-year',
];

describe('month grid', () => {
  it.each(CALENDAR_STYLES.flatMap((style) => FORMATS.map((format) => [style.id, format] as const)))(
    'keeps dates in straight columns and rows, aligned as the style asks: %s, %s',
    (styleId, format) => {
      const pages = buildStyledPages({
        profile: PRINT_PROFILES.find((profile) => profile.id === format) as PrintProfile,
        styleId,
        year: 2027,
        firstMonth: 0,
        weekStartsOn: 1,
        locale: 'ru',
        photos: [],
        title: 'Тест',
      });
      const single = styleId === 'artwork';
      const side = findStyle(styleId).type.dateAlign ?? 'center';
      const nodes = pages.flatMap((page) =>
        (page.role === 'final' ? [] : page.objects).flatMap((node) =>
          node.kind === 'calendar' && node.layout === 'month' ? [node] : [],
        ),
      );
      expect(nodes).toHaveLength(12);
      for (const node of nodes) {
        const drawn: DrawnText[] = [];
        drawMonthCalendar(recordingContext(drawn), node, 2027, 'ru', 4, 100, 700, 500);
        const headers = drawn.filter(({ text }) =>
          (single ? /^[ПВСЧ]$/ : /^(пн|вт|ср|чт|пт|сб|вс)$/i).test(text),
        );
        const dates = drawn.filter(({ text }) => /^\d+$/.test(text));
        expect(headers).toHaveLength(7);
        expect(dates.length).toBeGreaterThanOrEqual(28);
        expect(headers.every(({ align }) => align === side)).toBe(true);
        expect(dates.every(({ align }) => align === 'center')).toBe(true);
        if (side === 'center') expect(headers[3]!.x).toBeCloseTo(350, 5);
        else expect(headers[3]!.x).toBeLessThan(350);
        const lead = (new Date(2027, node.month ?? 0, 1).getDay() + 6) % 7;
        const rows = new Map<number, number[]>();
        for (const { text, x, y } of dates) {
          rows.set(y, [...(rows.get(y) ?? []), Number(text)]);
          const inset = side === 'left' ? (text.length * GLYPH) / 2 : 0;
          expect(x - inset).toBeCloseTo(headers[(lead + Number(text) - 1) % 7]!.x, 5);
        }
        const lines = [...rows.keys()].sort((first, second) => first - second);
        const step = lines[1]! - lines[0]!;
        lines.forEach((line, index) => {
          expect(line).toBeCloseTo(lines[0]! + step * index, 5);
          const weeks = rows.get(line)!.map((day) => Math.floor((lead + day - 1) / 7));
          expect(new Set(weeks)).toEqual(new Set([index]));
        });
        const rowsDrawn = Math.max(4, lines.length);
        const below = 500 - (lines[0]! + step * (rowsDrawn - 1));
        if (node.dayAlign === 'top') {
          expect(below).toBeLessThanOrEqual(step);
          continue;
        }
        expect(below).toBeLessThanOrEqual(step / 2 + 0.001);
        expect(below).toBeGreaterThan(step * 0.3);
      }
    },
  );
});

describe('isDedicatedEmojiFont', () => {
  it('detects emoji-only stacks', () => {
    expect(isDedicatedEmojiFont(EMOJI_FONT)).toBe(true);
    expect(isDedicatedEmojiFont("'PCS Emoji', sans-serif")).toBe(true);
  });

  it('ignores emoji fallbacks in body text stacks', () => {
    expect(isDedicatedEmojiFont(STYLE_FONT)).toBe(false);
    expect(isDedicatedEmojiFont("Nunito, Arial, 'PCS Emoji', sans-serif")).toBe(false);
    expect(isDedicatedEmojiFont("'PCS Lora', Georgia, serif")).toBe(false);
  });
});
