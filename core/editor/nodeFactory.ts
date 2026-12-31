import type {
  BirthdayNode,
  CalendarNode,
  DecorativeNode,
  EmojiNode,
  ObjNode,
  ObjectTransform,
  PhotoNode,
  QrNode,
  TableNode,
  TextNode,
} from '@/types';
import { uid } from '@/lib/utils';

interface CommonInput {
  name?: string;
  opacity?: number;
  visible?: boolean;
  locked?: boolean;
  z?: number;
}

function commonOverrides(input: CommonInput) {
  return {
    opacity: input.opacity ?? 1,
    visible: input.visible ?? true,
    locked: input.locked ?? false,
    z: input.z ?? 0,
    ...(input.name !== undefined ? { name: input.name } : {}),
  };
}
function base(kind: ObjNode['kind'], x: number, y: number, w: number, h: number) {
  const transform: ObjectTransform = { x, y, w, h, rotation: 0 };
  return { id: uid(kind), transform, opacity: 1, visible: true, locked: false, z: 0 };
}

export function createTextNode(input: Partial<TextNode> & { text: string }): TextNode {
  const { transform, ...rest } = input;
  return {
    ...base('text', transform?.x ?? 0, transform?.y ?? 0, transform?.w ?? 120, transform?.h ?? 20),
    kind: 'text',
    text: rest.text,
    fontFamily: rest.fontFamily ?? 'Inter, sans-serif',
    fontSizePt: rest.fontSizePt ?? 18,
    color: rest.color ?? '#111827',
    align: rest.align ?? 'center',
    bold: rest.bold ?? false,
    ...(rest.fontWeight !== undefined ? { fontWeight: rest.fontWeight } : {}),
    italic: rest.italic ?? false,
    ...(rest.underline !== undefined ? { underline: rest.underline } : {}),
    lineHeight: rest.lineHeight ?? 1.2,
    letterSpacing: rest.letterSpacing ?? 0,
    ...(rest.runs !== undefined ? { runs: rest.runs } : {}),
    ...commonOverrides(rest),
    ...(rest.verticalAlign !== undefined ? { verticalAlign: rest.verticalAlign } : {}),
    ...(rest.placeholders !== undefined ? { placeholders: rest.placeholders } : {}),
    ...(transform ? { transform: { ...base('text', 0, 0, 0, 0).transform, ...transform } } : {}),
  };
}

export function createPhotoNode(input: Partial<PhotoNode> & { photoId: string }): PhotoNode {
  const { transform, ...rest } = input;
  return {
    ...base('photo', transform?.x ?? 0, transform?.y ?? 0, transform?.w ?? 80, transform?.h ?? 60),
    kind: 'photo',
    photoId: rest.photoId,
    crop: rest.crop ?? 'cover',
    panX: rest.panX ?? 0,
    panY: rest.panY ?? 0,
    zoom: rest.zoom ?? 1,
    ...(rest.cropRect !== undefined ? { cropRect: rest.cropRect } : {}),
    ...(rest.cropAuto !== undefined ? { cropAuto: rest.cropAuto } : {}),
    ...(rest.contentRotation !== undefined ? { contentRotation: rest.contentRotation } : {}),
    ...(rest.filters !== undefined ? { filters: rest.filters } : {}),
    ...(rest.border !== undefined ? { border: rest.border } : {}),
    ...(rest.tone !== undefined ? { tone: rest.tone } : {}),
    ...commonOverrides(rest),
    ...(transform ? { transform: { ...base('photo', 0, 0, 0, 0).transform, ...transform } } : {}),
  };
}

export function createCalendarNode(
  input: Partial<CalendarNode> & { layout: CalendarNode['layout'] },
): CalendarNode {
  const { transform, ...rest } = input;
  return {
    ...base(
      'calendar',
      transform?.x ?? 15,
      transform?.y ?? 40,
      transform?.w ?? 180,
      transform?.h ?? 140,
    ),
    kind: 'calendar',
    layout: rest.layout,
    fontFamily: rest.fontFamily ?? 'Inter, sans-serif',
    color: rest.color ?? '#111827',
    mutedColor: rest.mutedColor ?? '#9ca3af',
    weekendColor: rest.weekendColor ?? '#e11d48',
    todayColor: rest.todayColor ?? '#2563eb',
    headerColor: rest.headerColor ?? '#1f2937',
    headerSizePt: rest.headerSizePt ?? 22,
    daySizePt: rest.daySizePt ?? 10,
    ...(rest.weekdaySizePt !== undefined ? { weekdaySizePt: rest.weekdaySizePt } : {}),
    cellPaddingMm: rest.cellPaddingMm ?? 1,
    gridLineColor: rest.gridLineColor ?? '#e5e7eb',
    showGridLines: rest.showGridLines ?? false,
    showAdjacentDays: rest.showAdjacentDays ?? true,
    highlightToday: rest.highlightToday ?? true,
    weekStartsOn: rest.weekStartsOn ?? 1,
    rowGapMm: rest.rowGapMm ?? 0,
    columnGapMm: rest.columnGapMm ?? 0,
    ...(rest.month !== undefined ? { month: rest.month } : {}),
    ...(rest.yearGrid !== undefined ? { yearGrid: rest.yearGrid } : {}),
    ...(rest.events !== undefined ? { events: rest.events } : {}),
    ...(rest.style !== undefined ? { style: rest.style } : {}),
    ...(rest.hideHeader !== undefined ? { hideHeader: rest.hideHeader } : {}),
    ...(rest.headerRule !== undefined ? { headerRule: rest.headerRule } : {}),
    ...(rest.narrowWeekdays !== undefined ? { narrowWeekdays: rest.narrowWeekdays } : {}),
    ...(rest.bold !== undefined ? { bold: rest.bold } : {}),
    ...(rest.italic !== undefined ? { italic: rest.italic } : {}),
    ...(rest.fontWeight !== undefined ? { fontWeight: rest.fontWeight } : {}),
    ...(rest.dayAlign !== undefined ? { dayAlign: rest.dayAlign } : {}),
    ...(rest.rowLinesOnly !== undefined ? { rowLinesOnly: rest.rowLinesOnly } : {}),
    ...(rest.dayFit !== undefined ? { dayFit: rest.dayFit } : {}),
    ...(rest.weekdayColor !== undefined ? { weekdayColor: rest.weekdayColor } : {}),
    ...(rest.weekendFill !== undefined ? { weekendFill: rest.weekendFill } : {}),
    ...(rest.daysOff !== undefined ? { daysOff: rest.daysOff } : {}),
    ...(rest.highlightDays !== undefined ? { highlightDays: rest.highlightDays } : {}),
    ...(rest.highlightColor !== undefined ? { highlightColor: rest.highlightColor } : {}),
    ...commonOverrides(rest),
    ...(transform
      ? { transform: { ...base('calendar', 0, 0, 0, 0).transform, ...transform } }
      : {}),
  };
}

export function createBirthdayNode(
  input: Partial<BirthdayNode> & { eventId: string; person: string; dayLabel: string },
): BirthdayNode {
  const { transform, ...rest } = input;
  return {
    ...base(
      'birthday',
      transform?.x ?? 10,
      transform?.y ?? 10,
      transform?.w ?? 55,
      transform?.h ?? 8,
    ),
    kind: 'birthday',
    eventId: rest.eventId,
    person: rest.person,
    dayLabel: rest.dayLabel,
    fontFamily: rest.fontFamily ?? 'Inter, sans-serif',
    fontSizePt: rest.fontSizePt ?? 10,
    color: rest.color ?? '#b91c1c',
    icon: rest.icon ?? 'cake',
    iconColor: rest.iconColor ?? '#f59e0b',
    ...(rest.auto !== undefined ? { auto: rest.auto } : {}),
    ...commonOverrides(rest),
    ...(transform
      ? { transform: { ...base('birthday', 0, 0, 0, 0).transform, ...transform } }
      : {}),
  };
}

export function createDecorNode(input: Partial<DecorativeNode> = {}): DecorativeNode {
  const { transform, ...rest } = input;
  return {
    ...base(
      'decor',
      transform?.x ?? 40,
      transform?.y ?? 40,
      transform?.w ?? 40,
      transform?.h ?? 20,
    ),
    kind: 'decor',
    shape: rest.shape ?? 'rect',
    fill: rest.fill ?? '#fde68a',
    stroke: rest.stroke ?? 'transparent',
    strokeWidthMm: rest.strokeWidthMm ?? 0,
    ...(rest.radiusMm !== undefined ? { radiusMm: rest.radiusMm } : {}),
    ...commonOverrides(rest),
    ...(transform ? { transform: { ...base('decor', 0, 0, 0, 0).transform, ...transform } } : {}),
  };
}

export function createTableNode(input: Partial<TableNode> = {}): TableNode {
  const { transform, ...rest } = input;
  const rows = Math.max(1, Math.round(rest.rows ?? 3));
  const cols = Math.max(1, Math.round(rest.cols ?? 3));
  const cells = rest.cells ?? Array.from({ length: rows * cols }, (_, index) => `${index + 1}`);
  return {
    ...base(
      'table',
      transform?.x ?? 30,
      transform?.y ?? 60,
      transform?.w ?? 120,
      transform?.h ?? 50,
    ),
    kind: 'table',
    rows,
    cols,
    cells: Array.from({ length: rows * cols }, (_, index) => cells[index] ?? ''),
    fontFamily: rest.fontFamily ?? 'Inter, sans-serif',
    fontSizePt: rest.fontSizePt ?? 10,
    color: rest.color ?? '#111827',
    headerRow: rest.headerRow ?? true,
    headerFill: rest.headerFill ?? '#f1f5f9',
    headerTextColor: rest.headerTextColor ?? '#111827',
    fill: rest.fill ?? '#ffffff',
    borderColor: rest.borderColor ?? '#cbd5e1',
    borderWidthMm: rest.borderWidthMm ?? 0.2,
    cellPaddingMm: rest.cellPaddingMm ?? 1.5,
    align: rest.align ?? 'left',
    lineHeight: rest.lineHeight ?? 1.2,
    ...commonOverrides(rest),
    ...(transform ? { transform: { ...base('table', 0, 0, 0, 0).transform, ...transform } } : {}),
  };
}

export function createEmojiNode(input: Partial<EmojiNode> = {}): EmojiNode {
  const { transform, ...rest } = input;
  return {
    ...base(
      'emoji',
      transform?.x ?? 40,
      transform?.y ?? 40,
      transform?.w ?? 24,
      transform?.h ?? 24,
    ),
    kind: 'emoji',
    glyph: rest.glyph ?? '✨',
    fontSizePt: rest.fontSizePt ?? 72,
    color: rest.color ?? '#111827',
    ...commonOverrides(rest),
    ...(transform ? { transform: { ...base('emoji', 0, 0, 0, 0).transform, ...transform } } : {}),
  };
}

export function createQrNode(input: Partial<QrNode> & { value: string }): QrNode {
  const { transform, ...rest } = input;
  return {
    ...base('qr', transform?.x ?? 20, transform?.y ?? 20, transform?.w ?? 25, transform?.h ?? 25),
    kind: 'qr',
    value: rest.value,
    fg: rest.fg ?? '#111827',
    bg: rest.bg ?? '#ffffff',
    placeholder: rest.placeholder ?? true,
    ...commonOverrides(rest),
    ...(transform ? { transform: { ...base('qr', 0, 0, 0, 0).transform, ...transform } } : {}),
  };
}

export const PLACEHOLDER_PHOTO_ID = '__placeholder__';
