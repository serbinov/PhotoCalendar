export interface UnitBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

/**
 * Resizes a box rotated around its centre. The pointer delta is taken in screen
 * pixels, projected onto the box axes, and the opposite edge stays in place.
 * The box is expressed in page-relative units (0..1) of a `size` px surface.
 */
export function resizeRotatedBox(
  box: UnitBox,
  handle: ResizeHandle,
  deltaPx: { x: number; y: number },
  size: { w: number; h: number },
  rotationDeg: number,
  minUnit: number,
): UnitBox {
  const radians = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const localX = deltaPx.x * cos + deltaPx.y * sin;
  const localY = -deltaPx.x * sin + deltaPx.y * cos;

  const width = box.w * size.w;
  const height = box.h * size.h;
  const minW = minUnit * size.w;
  const minH = minUnit * size.h;
  let nextW = width;
  let nextH = height;
  let shiftX = 0;
  let shiftY = 0;
  if (handle.includes('e')) {
    nextW = Math.max(minW, width + localX);
    shiftX = (nextW - width) / 2;
  } else if (handle.includes('w')) {
    nextW = Math.max(minW, width - localX);
    shiftX = -(nextW - width) / 2;
  }
  if (handle.includes('s')) {
    nextH = Math.max(minH, height + localY);
    shiftY = (nextH - height) / 2;
  } else if (handle.includes('n')) {
    nextH = Math.max(minH, height - localY);
    shiftY = -(nextH - height) / 2;
  }

  const centerX = box.x * size.w + width / 2 + shiftX * cos - shiftY * sin;
  const centerY = box.y * size.h + height / 2 + shiftX * sin + shiftY * cos;
  return {
    x: (centerX - nextW / 2) / size.w,
    y: (centerY - nextH / 2) / size.h,
    w: nextW / size.w,
    h: nextH / size.h,
  };
}
