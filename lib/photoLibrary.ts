import type { PrintFamily } from '@/types/print';
import type { StyleId } from '@/core/templates/styles';

export interface LibraryPhoto {
  id: string;
  src: string;
  alt: string;
  altEn: string;
}

/**
 * Demo photography shipped with the site (public/photos).
 * Unsplash (free to use, no attribution required) via Wikimedia Commons,
 * plus the original unbranded set. Licences: public/licenses/PHOTOS.md.
 */
export const PHOTO_LIBRARY = {
  family: {
    id: 'family',
    src: '/photos/family.webp',
    alt: 'Семья на закате у моря',
    altEn: 'Family at sunset by the sea',
  },
  travel: {
    id: 'travel',
    src: '/photos/travel.webp',
    alt: 'Лодки на бирюзовом горном озере',
    altEn: 'Boats on a turquoise mountain lake',
  },
  pet: {
    id: 'pet',
    src: '/photos/pet.webp',
    alt: 'Чёрный мопс в вязаном свитере',
    altEn: 'Black pug in a knitted sweater',
  },
  minimal: {
    id: 'minimal',
    src: '/photos/minimal.webp',
    alt: 'Светлая гостиная с синим диваном',
    altEn: 'Bright living room with a blue sofa',
  },
  celebration: {
    id: 'celebration',
    src: '/photos/celebration.webp',
    alt: 'Празднично сервированный стол',
    altEn: 'Festively set table',
  },
  art: {
    id: 'art',
    src: '/photos/art.webp',
    alt: 'Кисти и яркие краски',
    altEn: 'Brushes and bright paints',
  },
  planner: {
    id: 'planner',
    src: '/photos/planner.webp',
    alt: 'Планер с чашкой кофе',
    altEn: 'Planner with a cup of coffee',
  },
  mountainLakes: {
    id: 'mountain-lakes',
    src: '/photos/mountain-lake.webp',
    alt: 'Заснеженные вершины Гималаев у горного озера',
    altEn: 'Snowy Himalayan peaks by a mountain lake',
  },
  riverValley: {
    id: 'river-valley',
    src: '/photos/river-valley.webp',
    alt: 'Заливы и хребты в утренней дымке',
    altEn: 'Bays and ridges in the morning haze',
  },
  children: {
    id: 'children',
    src: '/photos/family-kids.webp',
    alt: 'Двое детей обнявшись смотрят на воду',
    altEn: 'Two children hugging look at the water',
  },
  beachSunset: {
    id: 'beach-sunset',
    src: '/photos/beach-sunset.webp',
    alt: 'Закат на тропическом пляже с пальмой',
    altEn: 'Sunset on a tropical beach with a palm tree',
  },
  winter: {
    id: 'winter',
    src: '/photos/winter-snow.webp',
    alt: 'Килиманджаро в облаках под снегом',
    altEn: 'Kilimanjaro in clouds under snow',
  },
  tulips: {
    id: 'tulips',
    src: '/photos/field-flowers.webp',
    alt: 'Красные тюльпаны на фоне синего неба',
    altEn: 'Red tulips against a blue sky',
  },
  cityStreet: {
    id: 'city-street',
    src: '/photos/city-street.webp',
    alt: 'Разноцветные дома холма Камчхон в Пусане',
    altEn: 'Colorful houses on Gamcheon hill in Busan',
  },
  campfire: {
    id: 'campfire',
    src: '/photos/campfire.webp',
    alt: 'Костёр в темноте',
    altEn: 'Campfire in the dark',
  },
  coffee: {
    id: 'coffee',
    src: '/photos/coffee-desk.webp',
    alt: 'Чашка кофе и зёрна',
    altEn: 'Cup of coffee and beans',
  },
  vineyard: {
    id: 'vineyard',
    src: '/photos/vineyard.webp',
    alt: 'Виноградные ряды на рассвете',
    altEn: 'Vineyard rows at dawn',
  },
  architecture: {
    id: 'architecture',
    src: '/photos/architecture.webp',
    alt: 'Неоготическое здание в сумерках',
    altEn: 'Neo-Gothic building at dusk',
  },
  sunsetRidge: {
    id: 'sunset-ridge',
    src: '/photos/sunset-ridge.webp',
    alt: 'Горный хребет на закате',
    altEn: 'Mountain ridge at sunset',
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
  key: StyleId;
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
