import type { CropResult } from './cropEngine';
import type { FocusPoint, PhotoAnalysis } from '@/core/photo-analysis/photoAnalyzer';

export type LayoutRole = 'cover' | 'month' | 'final' | 'ribbon' | 'base' | 'poster';

/** Box inside the safe content area, normalised 0..1. */
export interface NormBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LayoutTemplate {
  id: string;
  role: LayoutRole;
  /** Boxes are ordered by importance: the first slot is the hero photo. */
  slots: NormBox[];
  calendarBox?: NormBox;
  titleBox?: NormBox;
  emojiBox?: NormBox;
  orientation: 'any' | 'portrait' | 'landscape';
}

export interface SlotPlacement {
  photoId: string;
  slot: NormBox;
  focus: FocusPoint;
  crop: CropResult;
}

export interface LayoutPagePlan {
  role: LayoutRole;
  month?: number;
  templateId: string;
  slots: SlotPlacement[];
}

export interface LayoutCandidate {
  pages: LayoutPagePlan[];
  seed: number;
}

export interface ScoreBreakdown {
  orientation: number;
  resolution: number;
  colorDiversity: number;
  brightnessBalance: number;
  templateVariety: number;
  photoUsage: number;
}

export interface LayoutVariant {
  id: string;
  candidate: LayoutCandidate;
  score: number;
  breakdown: ScoreBreakdown;
}

export interface PhotoAnalysisMap {
  get(id: string): PhotoAnalysis | undefined;
  values(): PhotoAnalysis[];
}
