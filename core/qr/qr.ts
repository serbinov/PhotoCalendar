import QRCode from 'qrcode';

export type QrEcc = 'L' | 'M' | 'Q' | 'H';

export interface QrMatrix {
  size: number;
  /** Row-major bits, `true` = dark module. */
  data: boolean[];
}

/**
 * Builds a real QR module matrix. Returns null for empty/invalid input so
 * renderers can fall back to a placeholder instead of throwing.
 */
export function qrMatrix(value: string, ecc: QrEcc = 'M'): QrMatrix | null {
  if (!value) return null;
  try {
    const qr = QRCode.create(value, { errorCorrectionLevel: ecc });
    const size = qr.modules.size;
    const data: boolean[] = [];
    for (const bit of qr.modules.data) data.push(Boolean(bit));
    if (data.length !== size * size) return null;
    return { size, data };
  } catch {
    return null;
  }
}

export function qrBit(matrix: QrMatrix, row: number, col: number): boolean {
  return matrix.data[row * matrix.size + col] ?? false;
}
