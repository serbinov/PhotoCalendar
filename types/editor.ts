export type ObjectId = string;

/** Geometry of an object in page millimetres. */
export interface ObjectTransform {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Rotation in degrees. */
  rotation: number;
}

export interface ObjectCellRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Repeating cell an object belongs to, such as one month on a year poster. */
export interface ObjectCell extends ObjectCellRect {
  index: number;
  slot: string;
  bounds: ObjectCellRect;
}

export interface ObjectBase {
  id: ObjectId;
  kind: string;
  name?: string;
  cell?: ObjectCell;
  /** Copies of one added object on all month pages share this id and change together. */
  monthGroup?: string;
  transform: ObjectTransform;
  opacity: number;
  visible: boolean;
  locked: boolean;
  /** z-order, higher is on top. */
  z: number;
}

export type CropMode = 'cover' | 'contain' | 'stretch';

export interface PhotoNode extends ObjectBase {
  kind: 'photo';
  photoId: string;
  crop: CropMode;
  /** Pan of the image inside its frame, normalized -1..1 of the overflow area. */
  panX: number;
  panY: number;
  /** Zoom inside the frame, 1 = fit per crop mode. */
  zoom: number;
  /** Explicit crop window inside the source image, normalized 0..1. */
  cropRect?: { x: number; y: number; w: number; h: number };
  /** True when cropRect was produced by the automatic content-aware crop. */
  cropAuto?: boolean;
  /** Horizon/content rotation in degrees applied to the image inside its frame. */
  contentRotation?: number;
  /** Filter presets applied at render time. */
  filters?: PhotoFilters;
  /** `arch` rounds the whole top edge; `radiusMm` then applies to the bottom corners. */
  border?: { widthMm: number; color: string; radiusMm: number; arch?: boolean };
  /** Look of the whole calendar, applied on top of the photo's own filters. */
  tone?: 'mono';
}

export interface PhotoFilters {
  brightness: number;
  contrast: number;
  saturation: number;
  blur: number;
  grayscale: number;
  sepia: number;
  hueRotate: number;
}

export interface TextNode extends ObjectBase {
  kind: 'text';
  text: string;
  fontFamily: string;
  fontSizePt: number;
  color: string;
  align: 'left' | 'center' | 'right';
  bold: boolean;
  /** Exact weight inside the regular or the bold range picked by `bold`. */
  fontWeight?: number;
  italic: boolean;
  underline?: boolean;
  lineHeight: number;
  letterSpacing: number;
  /** Colored spans of the text; unlisted characters use `color`. */
  runs?: TextRun[];
  /** Vertical alignment inside the text box. */
  verticalAlign?: 'top' | 'middle' | 'bottom';
  /** Template placeholders like `{year}`, `{author}` are resolved at render. */
  placeholders?: string[];
}

export interface TextRun {
  /** Start offset in JavaScript string units, inclusive. */
  start: number;
  /** End offset, exclusive. */
  end: number;
  color: string;
}

export interface TableNode extends ObjectBase {
  kind: 'table';
  rows: number;
  cols: number;
  /** Row-major cell text, length rows × cols. */
  cells: string[];
  fontFamily: string;
  fontSizePt: number;
  color: string;
  headerRow: boolean;
  headerFill: string;
  headerTextColor: string;
  fill: string;
  borderColor: string;
  borderWidthMm: number;
  cellPaddingMm: number;
  align: 'left' | 'center' | 'right';
  lineHeight: number;
}

export interface EmojiNode extends ObjectBase {
  kind: 'emoji';
  glyph: string;
  fontSizePt: number;
  color: string;
}

export type CalendarNodeLayout = 'month' | 'year';

export interface CalendarNode extends ObjectBase {
  kind: 'calendar';
  layout: CalendarNodeLayout;
  /** Month index for layout 'month'; undefined for 'year'. */
  month?: number;
  fontFamily: string;
  color: string;
  mutedColor: string;
  weekendColor: string;
  todayColor: string;
  headerColor: string;
  headerSizePt: number;
  daySizePt: number;
  /** Weekday header size in points; falls back to a size derived from the frame. */
  weekdaySizePt?: number;
  cellPaddingMm: number;
  gridLineColor: string;
  showGridLines: boolean;
  showAdjacentDays: boolean;
  highlightToday: boolean;
  weekStartsOn: 0 | 1;
  /** Year poster grid: columns × rows. */
  yearGrid?: { cols: number; rows: number };
  /** Visual style: bordered grid (default) or minimal borderless numbers. */
  style?: 'grid' | 'minimal';
  /** Hide the built-in title (e.g. when a brush tag carries the month name). */
  hideHeader?: boolean;
  /** Draw a thin rule under the weekday header row. */
  headerRule?: boolean;
  /** One letter per weekday instead of two. */
  narrowWeekdays?: boolean;
  /** Force bold day numbers. */
  bold?: boolean;
  /** Force italic day numbers. */
  italic?: boolean;
  /** Exact weight inside the regular or the bold range picked by `bold`. */
  fontWeight?: number;
  /** Column centre, left edge of the frame, or the upper edge of the cell: centred or in its corner. */
  dayAlign?: 'center' | 'left' | 'top' | 'corner';
  /** Grid lines only between the weeks. */
  rowLinesOnly?: boolean;
  /** Largest day size as a share of the row height. */
  dayFit?: number;
  weekdayColor?: string;
  /** Tint behind the weekend columns. */
  weekendFill?: string;
  /** Extra vertical space between week rows, mm. */
  rowGapMm: number;
  /** Extra horizontal space between weekday columns, mm. */
  columnGapMm: number;
  /** Day numbers to outline (birthdays and holidays). */
  highlightDays?: number[];
  /** Days off, printed in the weekend colour. */
  daysOff?: number[];
  /** Optional small labels inside calendar cells. */
  events?: Array<{ day: number; label: string; color?: string }>;
  /** Outline color for special days. */
  highlightColor?: string;
}

/** Shapes drawn from several layers; see core/editor/drawnShapes.ts. */
export type DrawnShape =
  | 'brush'
  | 'brushRough'
  | 'brushDry'
  | 'brushRound'
  | 'brushSwoosh'
  | 'brushDouble'
  | 'brushWatercolor'
  | 'brushSplash'
  | 'brushEdge'
  | 'markerHighlight'
  | 'markerTwo'
  | 'markerScribble'
  | 'markerLoop'
  | 'markerBox'
  | 'markerUnderline'
  | 'slant'
  | 'trapezoid'
  | 'hexagon'
  | 'arrow'
  | 'cut'
  | 'leaf'
  | 'wave'
  | 'bubble'
  | 'ribbon'
  | 'banner'
  | 'ticket'
  | 'stamp'
  | 'torn'
  | 'tag'
  | 'flag'
  | 'shadow'
  | 'double'
  | 'split'
  | 'underline'
  | 'sprigOlive'
  | 'sprigEucalyptus'
  | 'sprigFern'
  | 'sprigBerry'
  | 'holidayTree'
  | 'holidayHeart'
  | 'holidayStar'
  | 'holidayTulip'
  | 'holidayRocket'
  | 'holidayEgg'
  | 'holidaySun'
  | 'holidayFirework'
  | 'holidayPumpkin'
  | 'holidayLeaf';

export interface DecorativeNode extends ObjectBase {
  kind: 'decor';
  shape: 'rect' | 'ellipse' | 'line' | 'triangle' | DrawnShape;
  fill: string;
  stroke: string;
  strokeWidthMm: number;
  radiusMm?: number;
}

export interface BackgroundNode extends ObjectBase {
  kind: 'background';
  fill: string;
  imageId?: string;
}

export interface BirthdayNode extends ObjectBase {
  kind: 'birthday';
  eventId: string;
  person: string;
  dayLabel: string;
  fontFamily: string;
  fontSizePt: number;
  color: string;
  icon: string;
  iconColor: string;
  /** Automatic placement mode for the optional collection block. */
  auto?: boolean;
}

export interface EventIconNode extends ObjectBase {
  kind: 'eventIcon';
  eventId: string;
  icon: string;
  color: string;
}

export interface QrNode extends ObjectBase {
  kind: 'qr';
  value: string;
  fg: string;
  bg: string;
  /** true = square modules drawn as a placeholder until real QR encoding is wired. */
  placeholder?: boolean;
}

export interface DielineNode extends ObjectBase {
  kind: 'dieline';
  dielineRef: string;
  stroke: string;
}

export interface StickerNode extends ObjectBase {
  kind: 'sticker';
  stickerId: string;
  color: string;
}

export type ObjNode =
  | PhotoNode
  | TextNode
  | CalendarNode
  | TableNode
  | EmojiNode
  | DecorativeNode
  | BackgroundNode
  | BirthdayNode
  | EventIconNode
  | QrNode
  | DielineNode
  | StickerNode;

export type ObjKind = ObjNode['kind'];

export type ObjectType = 'photo' | 'text' | 'calendar' | 'table' | 'shape' | 'emoji' | 'other';

export type ObjectPatch = Partial<ObjNode>;

export interface ObjectEdit {
  transform?: ObjectTransform;
  visible?: boolean;
  locked?: boolean;
  opacity?: number;
  z?: number;
  patch?: ObjectPatch;
}

export type ObjectEdits = Record<string, Record<string, ObjectEdit>>;

export type CustomObjects = Record<string, ObjNode[]>;

/** Object that supports the free transform tools (everything except background). */
export type TransformableObject = Exclude<ObjNode, BackgroundNode>;

export type PageRole = 'cover' | 'month' | 'final' | 'backing' | 'ribbon' | 'base' | 'poster';

export interface Page {
  id: string;
  role: PageRole;
  /** Month index for role 'month'. */
  month?: number;
  components: PrintComponentRef;
  objects: ObjNode[];
  background: string;
}

export interface PrintComponentRef {
  kind: 'cover' | 'month' | 'final' | 'backing' | 'base' | 'ribbon' | 'poster';
  label?: string;
}

export interface SelectionState {
  ids: ObjectId[];
}

export type EditorTool = 'select' | 'hand' | 'text' | 'photo' | 'shape';

export interface CanvasViewport {
  zoom: number;
  panX: number;
  panY: number;
}
