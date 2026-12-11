import { describe, expect, it } from 'vitest';
import type { ProjectDoc } from '@/types';
import { getProfile } from '@/core/print/printProfiles';
import { buildStyledPages } from '@/core/templates/styles';
import { CALENDAR_STYLES } from '@/core/templates/presets';
import { applyObjectEdits } from './objectRules';

const PROFILE_IDS = [
  'flip-a4-portrait-wall',
  'flip-desk-a5-210x148',
  'poster-a3-year',
  'pyramid-base-ribbon',
];

function project(pages: ProjectDoc['pages'], profileId: string): ProjectDoc {
  return {
    schemaVersion: 1,
    id: 'bounds-project',
    meta: {
      title: 'Bounds',
      productFamily: 'flip',
      construction: 'wall',
      locale: 'ru',
    },
    calendar: { year: 2027, firstMonth: 0, weekStartsOn: 1, highlightToday: true },
    printProfileId: profileId,
    photos: [],
    pages,
    events: [],
    customTemplates: [],
    seed: 1,
    updatedAt: '',
    createdAt: '',
  };
}

describe('template objects obey the sheet bounds', () => {
  it('clamps every generated template object into its component', () => {
    for (const profileId of PROFILE_IDS) {
      const profile = getProfile(profileId);
      for (const style of CALENDAR_STYLES) {
        const pages = buildStyledPages({
          profile,
          styleId: style.id,
          year: 2027,
          firstMonth: 0,
          weekStartsOn: 1,
          locale: 'ru',
        });
        const result = applyObjectEdits(
          project(pages, profileId),
          profile.pageTrimMm,
          undefined,
          undefined,
          (page) => {
            return (
              profile.components.find((component) => component.kind === page.components.kind)
                ?.trimMm ?? profile.pageTrimMm
            );
          },
        );
        for (const page of result.pages) {
          const size =
            profile.components.find((component) => component.kind === page.components.kind)
              ?.trimMm ?? profile.pageTrimMm;
          for (const object of page.objects) {
            if (object.kind === 'background') continue;
            expect(object.transform.x).toBeGreaterThanOrEqual(0);
            expect(object.transform.y).toBeGreaterThanOrEqual(0);
            expect(object.transform.x + object.transform.w).toBeLessThanOrEqual(size.w + 0.001);
            expect(object.transform.y + object.transform.h).toBeLessThanOrEqual(size.h + 0.001);
          }
        }
      }
    }
  });
});
