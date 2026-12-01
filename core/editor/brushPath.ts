/**
 * Normalized (0..1) polygon for a rough paint-brush badge.
 * Alternating x, y pairs; multiply by width/height before drawing.
 */
export const BRUSH_POINTS: readonly number[] = [
  0.02, 0.24, 0.07, 0.09, 0.2, 0.13, 0.48, 0.05, 0.8, 0.11, 0.97, 0.04, 1, 0.22, 0.985, 0.7,
  0.95, 0.9, 0.79, 0.83, 0.52, 0.95, 0.23, 0.89, 0.06, 0.97, 0, 0.8,
];

export function brushPolygon(w: number, h: number): number[] {
  const points: number[] = [];
  for (let i = 0; i < BRUSH_POINTS.length; i += 2) {
    points.push((BRUSH_POINTS[i] ?? 0) * w, (BRUSH_POINTS[i + 1] ?? 0) * h);
  }
  return points;
}
