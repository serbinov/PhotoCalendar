import type { Locale } from '@/lib/locales';

export interface LandingPhoto {
  name: string;
  widths: readonly [number, number];
  altKey: string;
}

export interface PictureSource {
  src: string;
  sources: { src: string; width: number }[];
}

const WALL = [480, 1152] as const;
const DESK = [480, 1000] as const;

/** Interior photos of finished calendars; each exists with Russian and English month pages. */
export const LANDING_PHOTOS = {
  collection: {
    name: 'collection',
    widths: [960, 1600],
    altKey: 'landing.photo.collection',
  },
  wallA4Portrait: { name: 'wall-a4-portrait', widths: WALL, altKey: 'landing.photo.wallPortrait' },
  wallA3Portrait: { name: 'wall-a3-portrait', widths: WALL, altKey: 'landing.photo.wallPortrait' },
  desk115: { name: 'desk-115x160', widths: DESK, altKey: 'landing.photo.deskPortrait' },
  desk210x148: { name: 'desk-210x148', widths: DESK, altKey: 'landing.photo.deskLandscape' },
  flipSizes: { name: 'sizes-flip', widths: [480, 960], altKey: 'landing.photo.flipSizes' },
  deskSizes: { name: 'sizes-desk', widths: [480, 870], altKey: 'landing.photo.deskSizes' },
  posterSizes: { name: 'sizes-poster', widths: [480, 870], altKey: 'landing.photo.posterSizes' },
  yearPoster: { name: 'year-poster', widths: [640, 1200], altKey: 'landing.photo.yearPoster' },
} as const satisfies Record<string, LandingPhoto>;

function picture(name: string, widths: readonly [number, number]): PictureSource {
  const file = (width: number) => `/landing/${name}-${width}.webp`;
  return {
    src: file(widths[1]),
    sources: widths.map((width) => ({ src: file(width), width })),
  };
}

export function landingPicture(photo: LandingPhoto, locale: Locale): PictureSource {
  return picture(`${photo.name}-${locale}`, photo.widths);
}

export type RoomId = 'wall' | 'desk' | 'poster';

/** Empty rooms: the live calendar page is hung on the wall or put on the table. */
export function roomPicture(room: RoomId): PictureSource {
  return picture(`room-${room}`, [640, 1200]);
}
