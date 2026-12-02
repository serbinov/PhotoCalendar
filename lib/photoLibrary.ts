import type { PrintFamily } from '@/types/print';

export interface LibraryPhoto {
  id: string;
  src: string;
  alt: string;
}

/**
 * Demo photography shipped with the site (public/photos).
 * Unsplash (free to use, no attribution required) via Wikimedia Commons,
 * plus the original unbranded set. Licences: public/licenses/PHOTOS.md.
 */
export const PHOTO_LIBRARY = {
  family: { id: 'family', src: '/photos/family.webp', alt: 'Семья на закате у моря' },
  travel: { id: 'travel', src: '/photos/travel.webp', alt: 'Лодки на бирюзовом горном озере' },
  pet: { id: 'pet', src: '/photos/pet.webp', alt: 'Чёрный мопс в вязаном свитере' },
  minimal: { id: 'minimal', src: '/photos/minimal.webp', alt: 'Светлая гостиная с синим диваном' },
  celebration: {
    id: 'celebration',
    src: '/photos/celebration.webp',
    alt: 'Празднично сервированный стол',
  },
  art: { id: 'art', src: '/photos/art.webp', alt: 'Кисти и яркие краски' },
  planner: { id: 'planner', src: '/photos/planner.webp', alt: 'Планер с чашкой кофе' },
  mountainLakes: {
    id: 'mountain-lakes',
    src: '/photos/mountain-lake.webp',
    alt: 'Заснеженные вершины Гималаев у горного озера',
  },
  riverValley: {
    id: 'river-valley',
    src: '/photos/river-valley.webp',
    alt: 'Заливы и хребты в утренней дымке',
  },
  children: {
    id: 'children',
    src: '/photos/family-kids.webp',
    alt: 'Двое детей обнявшись смотрят на воду',
  },
  beachSunset: {
    id: 'beach-sunset',
    src: '/photos/beach-sunset.webp',
    alt: 'Закат на тропическом пляже с пальмой',
  },
  winter: {
    id: 'winter',
    src: '/photos/winter-snow.webp',
    alt: 'Килиманджаро в облаках под снегом',
  },
  tulips: {
    id: 'tulips',
    src: '/photos/field-flowers.webp',
    alt: 'Красные тюльпаны на фоне синего неба',
  },
  poppyField: {
    id: 'poppy-field',
    src: '/photos/spring-branch.webp',
    alt: 'Девушка с зонтом на поле оранжевых маков',
  },
  cityStreet: {
    id: 'city-street',
    src: '/photos/city-street.webp',
    alt: 'Разноцветные дома холма Камчхон в Пусане',
  },
  campfire: { id: 'campfire', src: '/photos/campfire.webp', alt: 'Костёр в темноте' },
  coffee: { id: 'coffee', src: '/photos/coffee-desk.webp', alt: 'Чашка кофе и зёрна' },
  vineyard: {
    id: 'vineyard',
    src: '/photos/vineyard.webp',
    alt: 'Виноградные ряды на рассвете',
  },
  architecture: {
    id: 'architecture',
    src: '/photos/architecture.webp',
    alt: 'Неоготическое здание в сумерках',
  },
  sunsetRidge: {
    id: 'sunset-ridge',
    src: '/photos/sunset-ridge.webp',
    alt: 'Горный хребет на закате',
  },
} as const satisfies Record<string, LibraryPhoto>;

export type PhotoKey = keyof typeof PHOTO_LIBRARY;

const ORDER: PhotoKey[] = [
  'family',
  'travel',
  'pet',
  'minimal',
  'celebration',
  'art',
  'planner',
  'mountainLakes',
  'riverValley',
  'children',
  'beachSunset',
  'winter',
  'tulips',
  'poppyField',
  'cityStreet',
  'campfire',
  'coffee',
  'vineyard',
  'architecture',
  'sunsetRidge',
];

const BY_FAMILY: Record<PrintFamily, PhotoKey[]> = {
  flip: ['family', 'mountainLakes', 'tulips', 'winter', 'campfire', 'coffee', 'beachSunset'],
  desk: ['celebration', 'coffee', 'pet', 'children', 'tulips', 'vineyard', 'planner'],
  poster: ['mountainLakes', 'riverValley', 'sunsetRidge', 'beachSunset', 'tulips', 'vineyard'],
};

/** All demo photos as importable sources, in library order. */
export const DEMO_SOURCES: readonly string[] = ORDER.map((key) => PHOTO_LIBRARY[key].src);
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
