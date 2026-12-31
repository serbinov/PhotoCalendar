// @vitest-environment node
import { readFileSync } from 'node:fs';
import { PDFDocument, PDFName } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { getProfile } from '@/core/print/printProfiles';
import { buildPdf } from './buildPdf';
import { deflate } from './color/deflate';

const profile = getProfile('flip-a4-portrait-wall');
const component = profile.components[0]!;
const read = (path: string) => new Uint8Array(readFileSync(path));
const text = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1');

describe('shop PDF files', () => {
  it('stores CMYK pages as DeviceCMYK in PDF 1.4', async () => {
    const image = {
      bytes: await deflate(new Uint8Array(4 * 4)),
      format: 'cmyk' as const,
      widthPx: 2,
      heightPx: 2,
    };
    const pdf = text(await buildPdf([{ profile, component, image }], { bleedOnly: true }));
    expect(pdf.startsWith('%PDF-1.4')).toBe(true);
    expect(pdf).toContain('/DeviceCMYK');
    expect(pdf).not.toContain('/OutputIntents');
  });

  it('writes PDF/X-4 with an output intent, metadata and trim box', async () => {
    const x4 = {
      srgbProfile: read('core/export/color/profiles/sRGB2014.icc'),
      outputProfile: read('core/export/color/profiles/Coated_Fogra39L_VIGC_300.icc'),
    };
    const image = {
      bytes: await deflate(new Uint8Array(3 * 4)),
      format: 'srgb' as const,
      widthPx: 2,
      heightPx: 2,
    };
    const bytes = await buildPdf([{ profile, component, image }], { bleedOnly: true, x4 });
    const pdf = text(bytes);
    expect(pdf.startsWith('%PDF-1.6')).toBe(true);
    for (const part of ['/GTS_PDFX', '/ICCBased', 'GTS_PDFXVersion>PDF/X-4', '/Trapped /False'])
      expect(pdf).toContain(part);
    expect(pdf).toMatch(/\/ID \[ <[0-9a-f]{32}>/);

    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    expect(doc.catalog.get(PDFName.of('OutputIntents'))).toBeDefined();
    expect(Math.round(doc.getPage(0).getTrimBox().width)).toBe(Math.round((210 * 72) / 25.4));
  });
});
