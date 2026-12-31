/** Printed across every page of the free PDF, in English in every language of the site. */
export const FREE_WATERMARK: Watermark = {
  title: 'PhotoCalendar Studio',
  note: 'Free version',
};

export interface Watermark {
  title: string;
  note: string;
}

export const WATERMARK_FAMILY = 'PCS Montserrat';

const FONT = `600 100px '${WATERMARK_FAMILY}', 'Segoe UI', sans-serif`;
/** Share of the diagonal taken by the title. */
const LENGTH = 0.68;
/** Largest letters against the shorter side of the sheet. */
const MAX_SIZE = 0.16;
const NOTE_SIZE = 0.72;
const NOTE_STEP = 1.05;
const OPACITY = 0.5;

export interface WatermarkLayout {
  /** Radians, rising to the right along the diagonal. */
  angle: number;
  size: number;
}

/** `titleEm` is the width of the title in letter heights. */
export function watermarkLayout(w: number, h: number, titleEm: number): WatermarkLayout {
  return {
    angle: -Math.atan2(h, w),
    size: Math.min((Math.hypot(w, h) * LENGTH) / titleEm, Math.min(w, h) * MAX_SIZE),
  };
}

/** Draws the mark over a sheet of `w` × `h` pixels whose corner is at the origin. */
export function drawWatermark(
  ctx: CanvasRenderingContext2D,
  mark: Watermark,
  w: number,
  h: number,
): void {
  ctx.save();
  ctx.font = FONT;
  const { angle, size } = watermarkLayout(w, h, ctx.measureText(mark.title).width / 100);
  ctx.translate(w / 2, h / 2);
  ctx.rotate(angle);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#222222';
  ctx.globalAlpha = OPACITY;
  const line = (text: string, y: number, letters: number) => {
    ctx.save();
    ctx.translate(0, y);
    ctx.scale(letters / 100, letters / 100);
    ctx.lineWidth = 5;
    ctx.strokeText(text, 0, 0);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  line(mark.title, (-size * NOTE_STEP) / 2, size);
  line(mark.note, (size * NOTE_STEP) / 2, size * NOTE_SIZE);
  ctx.restore();
}
