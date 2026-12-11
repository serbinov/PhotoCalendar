import { describe, expect, it } from 'vitest';
import { FORMAT_CATALOG, FORMAT_FAMILIES } from './formatCatalog';
import { getProfile } from './printProfiles';

describe('format catalog', () => {
  it('offers exactly three formats per category', () => {
    for (const family of FORMAT_FAMILIES) expect(FORMAT_CATALOG[family]).toHaveLength(3);
  });

  it('only lists existing profiles of the matching family', () => {
    for (const family of FORMAT_FAMILIES) {
      for (const id of FORMAT_CATALOG[family]) expect(getProfile(id).family).toBe(family);
    }
  });
});
