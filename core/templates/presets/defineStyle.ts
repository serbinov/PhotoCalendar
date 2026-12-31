import { TITLE_SCALE } from './fonts';
import type { StyleDef, StyleSpec } from './types';

/** Fills in everything that follows from the palette and the fonts of a style. */
export function defineStyle(spec: StyleSpec): StyleDef {
  const { palette, type, title, layout } = spec;
  const { weekdayColor, ...rest } = type;
  return {
    ...spec,
    nameKey: `styleName.${spec.id}`,
    blurbKey: `styleBlurb.${spec.id}`,
    type: { ...rest, ...(weekdayColor ? { weekdayColor: palette[weekdayColor] } : {}) },
    layout: {
      backgroundVisible: true,
      scaleX: 1,
      scaleY: 1,
      offsetX: 0,
      offsetY: 0,
      fontFamily: type.text,
      fontScale: 1,
      fontBold: type.dayWeight >= 600,
      fontItalic: false,
      badgeStyle: title.plate,
      badgeTextColor: palette[title.color],
      badgeFontFamily: type.display,
      badgeScaleX: 1,
      badgeScaleY: 1,
      badgeOffsetX: 0,
      badgeOffsetY: 0,
      badgeFontScale: TITLE_SCALE,
      badgeBold: type.displayWeight >= 600,
      badgeItalic: false,
      notesFontFamily: type.text,
      rowGapMm: 0,
      columnGapMm: 0,
      showGridLines: false,
      ...layout,
    },
  };
}
