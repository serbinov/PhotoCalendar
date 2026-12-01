import type { PrintFamily } from '@/types/print';

export interface LibraryPhoto {
  id: string;
  src: string;
  alt: string;
}

/**
 * Demo photography shipped with the site (public/photos).
 * Source: Unsplash — free to use, no attribution required.
 */
export const PHOTO_LIBRARY = {
  family: { id: 'family', src: '/photos/family.jpg', alt: 'Семья на закате у моря' },
  travel: { id: 'travel', src: '/photos/travel.jpg', alt: 'Лодки на бирюзовом горном озере' },
  pet: { id: 'pet', src: '/photos/pet.jpg', alt: 'Чёрный мопс в вязаном свитере' },
  minimal: { id: 'minimal', src: '/photos/minimal.jpg', alt: 'Светлая гостиная с синим диваном' },
  celebration: {
    id: 'celebration',
    src: '/photos/celebration.jpg',
    alt: 'Празднично сервированный стол',
  },
  art: { id: 'art', src: '/photos/art.jpg', alt: 'Кисти и яркие краски' },
  planner: { id: 'planner', src: '/photos/planner.jpg', alt: 'Планер с чашкой кофе' },
} as const satisfies Record<string, LibraryPhoto>;

export type PhotoKey = keyof typeof PHOTO_LIBRARY;

const ORDER: PhotoKey[] = ['family', 'travel', 'pet', 'minimal', 'celebration', 'art', 'planner'];

const BY_FAMILY: Record<PrintFamily, PhotoKey[]> = {
  flip: ['family', 'minimal', 'travel', 'art'],
  desk: ['celebration', 'planner', 'pet', 'family'],
  poster: ['travel', 'family', 'art', 'celebration'],
};

/** Stable per-card photo so the gallery looks varied but reproducible. */
export function photoForProfile(family: PrintFamily, index: number): LibraryPhoto {
  const pool = BY_FAMILY[family];
  const key = pool[index % pool.length] ?? ORDER[index % ORDER.length] ?? 'family';
  return PHOTO_LIBRARY[key];
}

export interface ThemeCard {
  key: string;
  nameKey: string;
  href: string;
  photo: LibraryPhoto;
}

/** Landing entry points that all lead into the single creation wizard. */
export const THEME_CARDS: ThemeCard[] = [
  {
    key: 'classic',
    nameKey: 'styleName.classic',
    href: '/gallery/?style=classic',
    photo: PHOTO_LIBRARY.family,
  },
  {
    key: 'warm',
    nameKey: 'styleName.warm',
    href: '/gallery/?style=warm',
    photo: PHOTO_LIBRARY.travel,
  },
  {
    key: 'botanical',
    nameKey: 'styleName.botanical',
    href: '/gallery/?style=botanical',
    photo: PHOTO_LIBRARY.minimal,
  },
  {
    key: 'bold',
    nameKey: 'styleName.bold',
    href: '/gallery/?style=bold',
    photo: PHOTO_LIBRARY.art,
  },
  {
    key: 'mono',
    nameKey: 'styleName.mono',
    href: '/gallery/?style=mono',
    photo: PHOTO_LIBRARY.planner,
  },
  {
    key: 'pastel',
    nameKey: 'styleName.pastel',
    href: '/gallery/?style=pastel',
    photo: PHOTO_LIBRARY.pet,
  },
];
