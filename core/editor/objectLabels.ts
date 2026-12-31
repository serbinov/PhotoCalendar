import type { ObjNode, Page } from '@/types';
import { objectType } from './objectRules';

export type ObjectLabelKey =
  | 'year'
  | 'coverCaption'
  | 'coverSubtitle'
  | 'monthTitle'
  | 'monthBadge'
  | 'monthIcon'
  | 'notes'
  | 'monthCaption'
  | 'heading'
  | 'sprig'
  | 'decor'
  | 'frame'
  | 'calendar'
  | 'photo';

const NAMED: Record<string, ObjectLabelKey> = {
  'cover-year': 'year',
  'cover-caption': 'coverCaption',
  'stand-title': 'coverCaption',
  'cover-subtitle': 'coverSubtitle',
  'family-subtitle': 'coverSubtitle',
  'month-photo': 'photo',
  'month-badge-fill': 'monthBadge',
  'month-badge-text': 'monthTitle',
  'month-caption': 'monthCaption',
  'year-heading': 'heading',
  'month-note': 'notes',
  'month-holiday-note': 'notes',
  'block-outline': 'frame',
  'cover-decor': 'decor',
  'month-layout': 'decor',
};

function inside(inner: ObjNode, outer: ObjNode): boolean {
  const a = inner.transform;
  const b = outer.transform;
  const cx = a.x + a.w / 2;
  const cy = a.y + a.h / 2;
  return cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h;
}

function textLabel(node: ObjNode, page: Page, monthNames: string[]): ObjectLabelKey | null {
  if (node.kind !== 'text') return null;
  const text = node.text.trim().toLowerCase();
  if (/^\d{4}$/.test(text)) return 'year';
  const month = page.month;
  if (month !== undefined && monthNames[month]?.toLowerCase() === text) return 'monthTitle';
  if (page.role === 'month' && /^(?:\S+\s)?\S+\s·\s/.test(text)) return 'notes';
  return null;
}

export function objectLabelKey(
  node: ObjNode,
  page: Page,
  monthNames: string[],
): ObjectLabelKey | null {
  const name = node.name ?? '';
  if (node.kind === 'decor' && node.shape.startsWith('sprig')) return 'sprig';
  if (NAMED[name]) return NAMED[name];
  if (node.cell?.slot === 'badge') return 'monthBadge';
  if (node.cell?.slot === 'label') return 'monthTitle';
  if (node.cell?.slot === 'caption') return 'monthCaption';
  if (node.cell?.slot === 'emoji') return 'monthIcon';
  if (name.startsWith('family-sprig')) return 'sprig';
  if (node.kind === 'calendar') return 'calendar';
  if (node.kind === 'photo') return 'photo';
  const text = textLabel(node, page, monthNames);
  if (text) return text;
  if (node.kind === 'decor') {
    const holdsTitle = page.objects.some(
      (other) =>
        other !== node &&
        other.kind === 'text' &&
        textLabel(other, page, monthNames) === 'monthTitle' &&
        inside(other, node),
    );
    if (holdsTitle) return 'monthBadge';
  }
  return null;
}

export function objectLabelFallback(node: ObjNode): string {
  return objectType(node);
}
