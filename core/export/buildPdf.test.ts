import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { getProfile, PRINT_PROFILES } from '@/core/print/printProfiles';
import { mmToPt } from '@/lib/units';
import type { PrintComponent } from '@/types/print';
import { buildComponentPdfs, buildPdf, type PdfPageInput } from './buildPdf';
import { prepressBoxes } from './prepress';

/** 1×1 transparent PNG. */
const PNG_1X1 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function pngBytes(): Uint8Array {
  return new Uint8Array(Buffer.from(PNG_1X1, 'base64'));
}

function pagesFor(profileId: string): PdfPageInput[] {
  const profile = getProfile(profileId);
  return profile.components.map((component) => ({ profile, component }));
}

async function load(bytes: Uint8Array): Promise<PDFDocument> {
  return PDFDocument.load(bytes);
}

describe('buildPdf — marginless trim sheet', () => {
  it('exports exactly the trim size without bleed or marks', async () => {
    const profile = getProfile('flip-slim-desk-297x102');
    const component = profile.components[1] as PrintComponent;
    const bytes = await buildPdf([{ profile, component }], { marginless: true });
    const doc = await load(bytes);
    const page = doc.getPage(0);
    expect(Math.abs(page.getMediaBox().width - mmToPt(297))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(page.getMediaBox().height - mmToPt(102))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(page.getBleedBox().width - mmToPt(297))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(page.getTrimBox().height - mmToPt(102))).toBeLessThanOrEqual(0.5);
  });
});

describe('buildPdf — bleed-only sheet', () => {
  it('keeps trim + bleed but no crop marks', async () => {
    const profile = getProfile('flip-slim-desk-297x102');
    const component = profile.components[1] as PrintComponent;
    const bytes = await buildPdf([{ profile, component }], { bleedOnly: true });
    const doc = await load(bytes);
    const page = doc.getPage(0);
    expect(Math.abs(page.getMediaBox().width - mmToPt(303))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(page.getMediaBox().height - mmToPt(108))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(page.getTrimBox().width - mmToPt(297))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(page.getTrimBox().height - mmToPt(102))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(page.getBleedBox().width - mmToPt(303))).toBeLessThanOrEqual(0.5);
  });
});

describe('buildPdf — valid documents and trim geometry', () => {
  it('produces a loadable PDF with one page per input', async () => {
    const pages = pagesFor('flip-a4-portrait-wall');
    const bytes = await buildPdf(pages);
    expect(bytes.length).toBeGreaterThan(0);
    const doc = await load(bytes);
    expect(doc.getPageCount()).toBe(pages.length);
  });

  it('reports TrimBox size in points for A4', async () => {
    const profile = getProfile('flip-a4-portrait-wall');
    const component = profile.components[1] as PrintComponent;
    const bytes = await buildPdf([{ profile, component }]);
    const doc = await load(bytes);
    const trim = doc.getPage(0).getTrimBox();
    const expected = prepressBoxes(profile, component).trim;
    expect(Math.abs(trim.width - mmToPt(expected.w))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(trim.height - mmToPt(expected.h))).toBeLessThanOrEqual(0.5);
  });

  it('reports TrimBox size in points for A3', async () => {
    const profile = getProfile('flip-a3-portrait-wall');
    const component = profile.components[1] as PrintComponent;
    const bytes = await buildPdf([{ profile, component }], { withCropMarks: false });
    const doc = await load(bytes);
    const trim = doc.getPage(0).getTrimBox();
    expect(Math.abs(trim.width - mmToPt(297))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(trim.height - mmToPt(420))).toBeLessThanOrEqual(0.5);
  });

  it('reports TrimBox size in points for an A2 poster', async () => {
    const profile = getProfile('poster-a2-year');
    const component = profile.components[0] as PrintComponent;
    const bytes = await buildPdf([{ profile, component }], { withCropMarks: false });
    const doc = await load(bytes);
    const trim = doc.getPage(0).getTrimBox();
    const expected = prepressBoxes(profile, component).trim;
    expect(Math.abs(trim.width - mmToPt(expected.w))).toBeLessThanOrEqual(0.5);
    expect(Math.abs(trim.height - mmToPt(expected.h))).toBeLessThanOrEqual(0.5);
  });

  it('keeps the bleed page inside the media sheet when marks are drawn', async () => {
    const profile = getProfile('flip-a3-portrait-wall');
    const component = profile.components[1] as PrintComponent;
    const bytes = await buildPdf([{ profile, component }]);
    const doc = await load(bytes);
    const page = doc.getPage(0);
    const media = page.getMediaBox();
    const bleed = page.getBleedBox();
    expect(media.width).toBeGreaterThan(bleed.width);
    expect(media.height).toBeGreaterThan(bleed.height);
    expect(bleed.width).toBeGreaterThan(page.getTrimBox().width);
  });
});

describe('buildPdf — page count across a rich profile', () => {
  it('emits one page per component in one document', async () => {
    for (const profileId of ['flip-a4-landscape-wall', 'pyramid-base-ribbon', 'poster-a3-year']) {
      const pages = pagesFor(profileId);
      const bytes = await buildPdf(pages, { withCropMarks: false });
      const doc = await load(bytes);
      expect(doc.getPageCount()).toBe(pages.length);
    }
  });
});

describe('buildPdf — crop marks and registration content', () => {
  it('adds content to the page when crop marks are drawn', async () => {
    const profile = getProfile('flip-a4-portrait-wall');
    const component = profile.components[1] as PrintComponent;

    const plain = await load(await buildPdf([{ profile, component }], { withCropMarks: false }));
    const marked = await load(await buildPdf([{ profile, component }], { withCropMarks: true }));
    expect(marked.getPage(0).node.Contents()).toBeTruthy();
    expect(marked.getPage(0).node.Contents()).not.toEqual(plain.getPage(0).node.Contents());
  });

  it('draws registration targets when requested', async () => {
    const profile = getProfile('poster-a3-year');
    const component = profile.components[0] as PrintComponent;
    const bytes = await buildPdf([{ profile, component }], { withRegistration: true });
    const doc = await load(bytes);
    expect(doc.getPage(0).node.Contents()).toBeTruthy();
  });
});

describe('buildPdf — images and metadata', () => {
  it('embeds an image and still produces a valid page', async () => {
    const profile = getProfile('flip-a4-landscape-wall');
    const component = profile.components[1] as PrintComponent;
    const bytes = await buildPdf([
      {
        profile,
        component,
        image: { bytes: pngBytes(), format: 'png', widthPx: 1, heightPx: 1 },
      },
    ]);
    const doc = await load(bytes);
    expect(doc.getPageCount()).toBe(1);
    const trim = doc.getPage(0).getTrimBox();
    expect(Math.abs(trim.width - mmToPt(component.trimMm.w))).toBeLessThanOrEqual(0.5);
  });

  it('produces a valid white page when no image is given', async () => {
    const profile = getProfile('poster-a3-year');
    const component = profile.components[0] as PrintComponent;
    const doc = await load(await buildPdf([{ profile, component }], { withCropMarks: false }));
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getPage(0).getSize()).toEqual({
      width: expect.closeTo(mmToPt(component.trimMm.w + profile.bleedMm * 2), 3),
      height: expect.closeTo(mmToPt(component.trimMm.h + profile.bleedMm * 2), 3),
    });
  });

  it('writes title and creator metadata', async () => {
    const profile = getProfile('flip-a4-portrait-wall');
    const component = profile.components[0] as PrintComponent;
    const doc = await load(
      await buildPdf([{ profile, component }], { title: 'My Calendar', creator: 'Tester' }),
    );
    expect(doc.getTitle()).toBe('My Calendar');
    expect(doc.getCreator()).toBe('Tester');
  });
});

describe('buildComponentPdfs — ASCII unique filenames', () => {
  it('returns one PDF per component keyed by ASCII file name', async () => {
    const profile = getProfile('flip-a4-portrait-wall');
    const pages = pagesFor('flip-a4-portrait-wall');
    const result = await buildComponentPdfs(pages, { withCropMarks: false });
    const names = Object.keys(result);
    expect(names).toHaveLength(profile.components.length);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) {
      expect(name).toMatch(/^[A-Za-z0-9._-]+\.pdf$/);
      const doc = await load(result[name] as Uint8Array);
      expect(doc.getPageCount()).toBe(1);
    }
  });

  it('names every profile without collisions', async () => {
    for (const profile of PRINT_PROFILES) {
      const pages = profile.components.map((component) => ({ profile, component }));
      const result = await buildComponentPdfs(pages, { withCropMarks: false });
      const names = Object.keys(result);
      expect(new Set(names).size).toBe(profile.components.length);
    }
  });
});
