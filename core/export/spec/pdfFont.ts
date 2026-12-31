import { PDFHexString, PDFString, type PDFDocument, type PDFRef } from 'pdf-lib';

/**
 * Embeds a static TrueType font with all of its glyphs. pdf-lib needs an extra
 * library for that, and its built-in fonts have no Cyrillic.
 */
export interface PdfFont {
  ref: PDFRef;
  encode: (text: string) => PDFHexString;
  width: (text: string, size: number) => number;
}

interface Metrics {
  unitsPerEm: number;
  bbox: number[];
  ascent: number;
  descent: number;
  advances: number[];
  glyphs: Map<number, number>;
}

function readCmap(view: DataView, start: number): Map<number, number> {
  const glyphs = new Map<number, number>();
  const count = view.getUint16(start + 2);
  for (let i = 0; i < count; i += 1) {
    const table = start + view.getUint32(start + 4 + i * 8 + 4);
    if (view.getUint16(table) !== 4) continue;
    const size = view.getUint16(table + 6);
    const ends = table + 14;
    const starts = ends + size + 2;
    const deltas = starts + size;
    const offsets = deltas + size;
    for (let at = 0; at < size; at += 2) {
      const first = view.getUint16(starts + at);
      const last = view.getUint16(ends + at);
      const delta = view.getUint16(deltas + at);
      const offset = view.getUint16(offsets + at);
      for (let code = first; code <= last && code < 0xffff; code += 1) {
        const raw = offset ? view.getUint16(offsets + at + offset + (code - first) * 2) : code;
        const glyph = offset && !raw ? 0 : (raw + delta) & 0xffff;
        if (glyph) glyphs.set(code, glyph);
      }
    }
    return glyphs;
  }
  throw new Error('The font has no format 4 character map');
}

function readMetrics(bytes: Uint8Array): Metrics {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tables = new Map<string, number>();
  for (let i = 0; i < view.getUint16(4); i += 1) {
    const at = 12 + i * 16;
    tables.set(String.fromCharCode(...bytes.subarray(at, at + 4)), view.getUint32(at + 8));
  }
  const table = (name: string): number => {
    const offset = tables.get(name);
    if (offset === undefined) throw new Error(`The font has no ${name} table`);
    return offset;
  };
  const head = table('head');
  const hhea = table('hhea');
  const hmtx = table('hmtx');
  const longs = view.getUint16(hhea + 34);
  const total = view.getUint16(table('maxp') + 4);
  return {
    unitsPerEm: view.getUint16(head + 18),
    bbox: [36, 38, 40, 42].map((offset) => view.getInt16(head + offset)),
    ascent: view.getInt16(hhea + 4),
    descent: view.getInt16(hhea + 6),
    advances: Array.from({ length: total }, (_, glyph) =>
      view.getUint16(hmtx + Math.min(glyph, longs - 1) * 4),
    ),
    glyphs: readCmap(view, table('cmap')),
  };
}

const hex = (value: number) => value.toString(16).padStart(4, '0');

/** Lets the shop search and copy the text. */
function toUnicode(glyphs: Map<number, number>): string {
  const pairs = [...glyphs].map(([code, glyph]) => `<${hex(glyph)}> <${hex(code)}>`);
  const blocks: string[] = [];
  for (let at = 0; at < pairs.length; at += 100) {
    const part = pairs.slice(at, at + 100);
    blocks.push(`${part.length} beginbfchar\n${part.join('\n')}\nendbfchar`);
  }
  return [
    '/CIDInit /ProcSet findresource begin 12 dict begin begincmap',
    '/CMapName /Adobe-Identity-UCS def /CMapType 2 def',
    '1 begincodespacerange <0000> <ffff> endcodespacerange',
    ...blocks,
    'endcmap CMapName currentdict /CMap defineresource pop end end',
  ].join('\n');
}

export function embedTrueType(doc: PDFDocument, bytes: Uint8Array, name: string): PdfFont {
  const { unitsPerEm, bbox, ascent, descent, advances, glyphs } = readMetrics(bytes);
  const milli = (units: number) => Math.round((units * 1000) / unitsPerEm);
  const { context } = doc;
  const file = context.register(context.flateStream(bytes, { Length1: bytes.length }));
  const descriptor = context.register(
    context.obj({
      Type: 'FontDescriptor',
      FontName: name,
      Flags: 32,
      FontBBox: bbox.map(milli),
      ItalicAngle: 0,
      Ascent: milli(ascent),
      Descent: milli(descent),
      CapHeight: 700,
      StemV: 80,
      FontFile2: file,
    }),
  );
  const descendant = context.register(
    context.obj({
      Type: 'Font',
      Subtype: 'CIDFontType2',
      BaseFont: name,
      CIDSystemInfo: {
        Registry: PDFString.of('Adobe'),
        Ordering: PDFString.of('Identity'),
        Supplement: 0,
      },
      FontDescriptor: descriptor,
      CIDToGIDMap: 'Identity',
      W: [0, advances.map(milli)],
    }),
  );
  const ref = context.register(
    context.obj({
      Type: 'Font',
      Subtype: 'Type0',
      BaseFont: name,
      Encoding: 'Identity-H',
      DescendantFonts: [descendant],
      ToUnicode: context.register(context.flateStream(toUnicode(glyphs))),
    }),
  );
  const ids = (text: string) =>
    [...text].flatMap((char) => glyphs.get(char.codePointAt(0) ?? 0) ?? []);
  return {
    ref,
    encode: (text) => PDFHexString.of(ids(text).map(hex).join('')),
    width: (text, size) =>
      (ids(text).reduce((sum, glyph) => sum + (advances[glyph] ?? 0), 0) * size) / unitsPerEm,
  };
}
