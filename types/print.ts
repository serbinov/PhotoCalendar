export interface SizeMm {
  w: number;
  h: number;
}

export interface PointMm {
  x: number;
  y: number;
}

export type PrintFamily = 'flip' | 'desk' | 'poster';

export type PrintComponentKind =
  'cover' | 'month' | 'final' | 'backing' | 'base' | 'ribbon' | 'poster';

export type RibbonSequence = 'jan-dec' | 'from-start-month' | 'quarters';

export interface PrintComponent {
  kind: PrintComponentKind;
  /** Localized label key, e.g. `print.component.base`. */
  labelKey: string;
  /** Trim size of this component in mm. */
  trimMm: SizeMm;
  /** Optional dieline reference (SVG file under public/templates). */
  dielineRef?: string;
  /** Bottom panel of a folded stand: `trimMm` is one face, the back face repeats it turned by 180°. */
  foldBottomMm?: number;
  /** Number of printed copies of this component. */
  copies: number;
}

export interface PrintBlockSpec {
  months: number;
  sided: 1 | 2;
  hasCover: boolean;
  hasFinal: boolean;
  hasBacking: boolean;
}

export type MockupKind =
  | 'wall-rigel'
  | 'wire-desk'
  | 'base-ribbon'
  | 'folded-tetra'
  | 'tent-house'
  | 'pad-stand'
  | 'poster'
  | 'eyelets';

export interface PrintProfile {
  id: string;
  family: PrintFamily;
  /** Human readable name key, e.g. `print.profile.flip-a4-portrait-wall`. */
  nameKey: string;
  /** Construction key, e.g. `wall-rigel`. */
  construction: string;
  components: PrintComponent[];
  ribbonSequence?: RibbonSequence;
  pageTrimMm: SizeMm;
  bleedMm: number;
  /** Safe distance from the trim edge, inward. */
  safeMm: number;
  /** Width of the zone reserved for spring / rigel / eyelets. */
  bindingEdgeMm?: number;
  /** Safe distance from the binding line (punch holes / spring). */
  bindingSafeMm?: number;
  /** Extra length of the back sheet for desk calendars (visible strip). */
  backSheetExtraMm?: number;
  padAreaMm?: { w: number; h: number; x: number; y: number };
  /** Product width/height/depth for desk products (tent / pyramid). */
  productMm?: { w: number; h: number; d?: number };
  dielineRef?: string;
  /** Cut/crease scheme for the flat folded backing (alternative construction). */
  deskFlipSpecId?: string;
  /** Desk tent construction: page block, stand front and depth. */
  deskTentSpecId?: string;
  block: PrintBlockSpec;
  colorMode: 'rgb-preview' | 'cmyk';
  previewRef: string;
  mockup: MockupKind;
  popularity: number;
  paperWeightGsm?: [number, number];
  mvp?: boolean;
}

export interface PrepressBoxes {
  /** MediaBox = trim + bleed on every side. */
  media: SizeMm;
  /** BleedBox = MediaBox in this definition (full bleed area). */
  bleed: SizeMm;
  /** TrimBox = finished size. */
  trim: SizeMm;
  bleedMm: number;
}
