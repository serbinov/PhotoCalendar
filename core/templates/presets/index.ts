import { almanacStyle } from './almanac';
import { artworkStyle } from './artwork';
import { boldStyle } from './bold';
import { botanicalStyle } from './botanical';
import { cinemaStyle } from './cinema';
import { classicStyle } from './classic';
import { coastalStyle } from './coastal';
import { editorialStyle } from './editorial';
import { familyStyle } from './family';
import { herbariumStyle } from './herbarium';
import { holidaysStyle } from './holidays';
import { loftStyle } from './loft';
import { luxeStyle } from './luxe';
import { monoStyle } from './mono';
import { pastelStyle } from './pastel';
import { polaroidStyle } from './polaroid';
import { swissStyle } from './swiss';
import type { StyleDef } from './types';
import { vintageStyle } from './vintage';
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
  editorialStyle,
  coastalStyle,
  loftStyle,
  vintageStyle,
  luxeStyle,
  holidaysStyle,
  polaroidStyle,
  swissStyle,
  cinemaStyle,
  herbariumStyle,
  almanacStyle,
];

export function findStyle(id: string): StyleDef {
  return CALENDAR_STYLES.find((style) => style.id === id) ?? CALENDAR_STYLES[0]!;
}
