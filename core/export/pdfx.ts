import { PDFDict, PDFHexString, PDFName, PDFString, type PDFDocument, type PDFRef } from 'pdf-lib';

export interface PdfX4Info {
  title: string;
  producer: string;
  /** ICC profile of the printing condition, embedded as the output intent. */
  outputProfile: Uint8Array;
}

export function embedIccProfile(doc: PDFDocument, bytes: Uint8Array, channels: 3 | 4): PDFRef {
  const stream = doc.context.flateStream(bytes, {
    N: channels,
    Alternate: channels === 4 ? 'DeviceCMYK' : 'DeviceRGB',
  });
  return doc.context.register(stream);
}

const escapeXml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function randomHex(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

function xmp(info: PdfX4Info, date: string, documentId: string): string {
  return `<?xpacket begin="\uFEFF" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about=""
 xmlns:dc="http://purl.org/dc/elements/1.1/"
 xmlns:xmp="http://ns.adobe.com/xap/1.0/"
 xmlns:xmpMM="http://ns.adobe.com/xap/1.0/mm/"
 xmlns:pdf="http://ns.adobe.com/pdf/1.3/"
 xmlns:pdfxid="http://www.npes.org/pdfx/ns/id/">
<dc:format>application/pdf</dc:format>
<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${escapeXml(info.title)}</rdf:li></rdf:Alt></dc:title>
<xmp:CreateDate>${date}</xmp:CreateDate>
<xmp:ModifyDate>${date}</xmp:ModifyDate>
<xmp:MetadataDate>${date}</xmp:MetadataDate>
<xmp:CreatorTool>${escapeXml(info.producer)}</xmp:CreatorTool>
<xmpMM:DocumentID>uuid:${documentId}</xmpMM:DocumentID>
<xmpMM:InstanceID>uuid:${documentId}</xmpMM:InstanceID>
<xmpMM:VersionID>1</xmpMM:VersionID>
<xmpMM:RenditionClass>default</xmpMM:RenditionClass>
<pdf:Producer>${escapeXml(info.producer)}</pdf:Producer>
<pdf:Trapped>False</pdf:Trapped>
<pdfxid:GTS_PDFXVersion>PDF/X-4</pdfxid:GTS_PDFXVersion>
</rdf:Description>
</rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}

/** Adds what PDF/X-4 asks for beyond page boxes: output intent, XMP, document ID. */
export function markAsPdfX4(doc: PDFDocument, info: PdfX4Info): void {
  const { context } = doc;
  const now = new Date();
  now.setMilliseconds(0);
  doc.setCreationDate(now);
  doc.setModificationDate(now);
  context.lookup(context.trailerInfo.Info, PDFDict).set(PDFName.of('Trapped'), PDFName.of('False'));

  const intent = context.obj({
    Type: 'OutputIntent',
    S: 'GTS_PDFX',
    OutputConditionIdentifier: PDFString.of('FOGRA39'),
    Info: PDFString.of('Coated FOGRA39 (VIGC, TAC 300%)'),
    DestOutputProfile: embedIccProfile(doc, info.outputProfile, 4),
  });
  doc.catalog.set(PDFName.of('OutputIntents'), context.obj([intent]));

  const id = randomHex();
  const metadata = context.stream(
    new TextEncoder().encode(xmp(info, now.toISOString().replace('.000Z', 'Z'), id)),
    { Type: 'Metadata', Subtype: 'XML' },
  );
  doc.catalog.set(PDFName.of('Metadata'), context.register(metadata));
  context.trailerInfo.ID = context.obj([PDFHexString.of(id), PDFHexString.of(id)]);
}
