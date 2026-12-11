import type { CalendarLayout } from '@/types/calendar';
import { boldPreset } from './bold';
import { botanicalPreset } from './botanical';
import { classicPreset } from './classic';
import { familyPreset } from './family';
import { monoPreset } from './mono';
import { pastelPreset } from './pastel';
import { warmPreset } from './warm';
import type { StyleDef, StyleId, StylePreset } from './types';

export type {
  CoverVariant,
  DecorKind,
  MonthVariant,
  StyleDef,
  StyleId,
  StylePalette,
  StylePreset,
} from './types';

export const STYLE_PRESETS: StylePreset[] = [
  classicPreset,
  warmPreset,
  familyPreset,
  botanicalPreset,
  boldPreset,
  monoPreset,
  pastelPreset,
];

export const CALENDAR_STYLES: StyleDef[] = STYLE_PRESETS.map((preset) => preset.style);

export const STYLE_LAYOUT_PRESETS = Object.fromEntries(
  STYLE_PRESETS.map((preset) => [preset.style.id, preset.layout]),
) as Record<StyleId, Partial<CalendarLayout>>;

export function findStyle(id: string): StyleDef {
  return CALENDAR_STYLES.find((style) => style.id === id) ?? CALENDAR_STYLES[0]!;
}
