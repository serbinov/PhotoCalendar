import type { Page, PosterOffsets, ProjectDoc } from '@/types';

export function applyPosterOffsetsToPage(page: Page, offsets?: PosterOffsets): Page {
  if (!offsets || Object.keys(offsets).length === 0) return page;
  let photoIndex = 0;
  let calendarIndex = 0;
  const objects = page.objects.map((object) => {
    if (object.kind === 'photo') {
      const offset = offsets['photo-' + photoIndex];
      photoIndex += 1;
      if (!offset) return object;
      return {
        ...object,
        transform: {
          ...object.transform,
          x: object.transform.x + offset.dx,
          y: object.transform.y + offset.dy,
        },
      };
    }
    if (object.kind === 'calendar') {
      const offset = offsets['calendar-' + calendarIndex];
      calendarIndex += 1;
      if (!offset) return object;
      return {
        ...object,
        transform: {
          ...object.transform,
          x: object.transform.x + offset.dx,
          y: object.transform.y + offset.dy,
        },
      };
    }
    return object;
  });
  return { ...page, objects };
}

export function applyPosterOffsets(doc: ProjectDoc, offsets?: PosterOffsets): ProjectDoc {
  if (!offsets || Object.keys(offsets).length === 0) return doc;
  return {
    ...doc,
    pages: doc.pages.map((item) =>
      item.role === 'poster' ? applyPosterOffsetsToPage(item, offsets) : item,
    ),
  };
}
