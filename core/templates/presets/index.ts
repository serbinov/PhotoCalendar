import { artworkStyle } from './artwork';
import { boldStyle } from './bold';
import { botanicalStyle } from './botanical';
import { classicStyle } from './classic';
import { familyStyle } from './family';
import { monoStyle } from './mono';
import { pastelStyle } from './pastel';
import type { StyleDef } from './types';
import { warmStyle } from './warm';

export type { StyleDef, StyleId, StylePalette, StyleSpec, StyleType } from './types';

/** In the order of the style picker. */
export const CALENDAR_STYLES: StyleDef[] = [
  classicStyle,
  warmStyle,
  familyStyle,
  botanicalStyle,
  boldStyle,
  artworkStyle,
  monoStyle,
  pastelStyle,
];

export function findStyle(id: string): StyleDef {
  return CALENDAR_STYLES.find((style) => style.id === id) ?? CALENDAR_STYLES[0]!;
}
