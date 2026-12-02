import type { Page } from '@/types';
import type { ComposeInput } from '@/core/layout/pageComposer';
import { composeVariantPages } from '@/core/layout/pageComposer';

/**
 * Flip calendars: cover (optional), 12 month pages and a final page.
 * The layout engine already assigns one template per month; this adapter
 * validates the expected page sequence for flip products.
 */
export function composeFlipCalendar(input: ComposeInput): Page[] {
  const pages = composeVariantPages(input);
  const months = pages.filter((page) => page.role === 'month');
  if (months.length !== 12) {
    throw new Error(`flip calendar expects 12 month pages, got ${months.length}`);
  }
  return pages;
}
