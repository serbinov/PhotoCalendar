import { describe, expect, it } from 'vitest';
import { demoPhotoThumbUrl, demoPhotoUrl, importDemoPhotos, isDemoPhotoId } from './demoPhotos';

describe('demo photo refs', () => {
  it('builds metadata-only refs with stable demo ids', async () => {
    const refs = await importDemoPhotos(['/photos/family.webp', '/photos/pet.webp']);
    expect(refs).toHaveLength(2);
    expect(refs[0]).toMatchObject({
      id: 'demo:family',
      fileName: 'family.webp',
      mimeType: 'image/webp',
      width: 1200,
      height: 800,
      size: 86938,
    });
    expect(refs[1]?.id).toBe('demo:pet');
    expect(refs[1]?.width).toBe(900);
    expect(refs[1]?.height).toBe(1200);
  });

  it('skips unknown sources and deduplicates repeated ones', async () => {
    const refs = await importDemoPhotos([
      '/photos/family.webp',
      '/photos/family.webp',
      '/photos/nope.webp',
    ]);
    expect(refs.map((ref) => ref.id)).toEqual(['demo:family']);
  });

  it('resolves demo ids to bundled asset URLs only', () => {
    expect(isDemoPhotoId('demo:family')).toBe(true);
    expect(isDemoPhotoId('photo_123')).toBe(false);
    expect(demoPhotoUrl('demo:family')).toContain('/photos/family.webp');
    expect(demoPhotoThumbUrl('demo:family')).toContain('/photos/thumbs/family.webp');
    expect(demoPhotoUrl('demo:unknown')).toBeUndefined();
    expect(demoPhotoThumbUrl('demo:unknown')).toBeUndefined();
    expect(demoPhotoUrl('photo_123')).toBeUndefined();
  });
});
