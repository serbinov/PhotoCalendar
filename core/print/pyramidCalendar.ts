import type { Page } from '@/types';
import type { ComposeInput } from '@/core/layout/pageComposer';
import { composeVariantPages } from '@/core/layout/pageComposer';

/**
 * Pyramid calendars: a base page plus 12 ribbon segments. Segments follow the
 * chosen month sequence, so each ribbon page keeps the engine's template and
 * the month order from the plan.
 */
export function composePyramidCalendar(input: ComposeInput): Page[] {
  const pages = composeVariantPages(input);
  const ribbons = pages.filter((page) => page.role === 'ribbon');
  if (ribbons.length !== 12) {
    throw new Error(`pyramid calendar expects 12 ribbon pages, got ${ribbons.length}`);
  }
  return pages;
}
