import { describe, expect, it } from 'vitest';
import type { PhotoRef } from '@/types';
import { fillRepeatedSlots, onlyNewPhotos } from './photoSlots';

const photo = (id: string, fileName = `${id}.jpg`) =>
  ({ id, fileName, mimeType: 'image/jpeg', width: 100, height: 50 }) as PhotoRef;

describe('adding photos', () => {
  it('ignores files that are already in the calendar', () => {
    const existing = [photo('a', 'one.jpg')];
    expect(onlyNewPhotos(existing, [photo('b', 'one.jpg'), photo('c', 'two.jpg')])).toEqual([
      photo('c', 'two.jpg'),
    ]);
  });

  it('replaces repeats only and keeps cropped pages', () => {
    const slots = {
      one: { photoId: 'a' },
      two: { photoId: 'b' },
      three: { photoId: 'a', crop: { x: 0 } },
      four: { photoId: 'b' },
      five: { photoId: 'a' },
    };
    const next = fillRepeatedSlots(slots, Object.keys(slots), [photo('new')]);
    expect(Object.values(next).map((slot) => slot.photoId)).toEqual(['a', 'b', 'a', 'new', 'a']);
  });
});
