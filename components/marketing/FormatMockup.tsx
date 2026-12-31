'use client';

import { useT } from '@/components/ui/I18nProvider';
import { monthNameCapitalized } from '@/lib/dateFormat';
import type { LibraryPhoto } from '@/lib/photoLibrary';
import { PHOTO_LIBRARY } from '@/lib/photoLibrary';
import type { PrintProfile } from '@/types/print';
import type { ReactNode } from 'react';
import { AssetImage } from './AssetImage';
import { CalendarScene, type SceneKind } from './CalendarScene';
import { PhotoCalendarMockup } from './PhotoCalendarMockup';

const POSTER_PHOTOS = [
  PHOTO_LIBRARY.family,
  PHOTO_LIBRARY.travel,
  PHOTO_LIBRARY.pet,
  PHOTO_LIBRARY.minimal,
  PHOTO_LIBRARY.celebration,
  PHOTO_LIBRARY.art,
];

function PosterSheet({ year }: { year: number }) {
  const { locale } = useT();
  return (
    <div className="flex h-full w-full flex-col gap-[3%] bg-white p-[5%]">
      <div className="flex items-baseline justify-between">
        <span className="text-[11px] font-black tracking-tight text-[#7a2843]">{year}</span>
        <span className="h-1 w-1/3 rounded-full bg-[#7a2843]/20" />
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-3 gap-[3%]">
        {Array.from({ length: 12 }).map((_, month) => {
          const photo = POSTER_PHOTOS[month % POSTER_PHOTOS.length]!;
          return (
            <div
              key={month}
              className="flex min-h-0 flex-col overflow-hidden rounded-[2px] ring-1 ring-black/5"
            >
              <div className="relative min-h-0 flex-[3]">
                <AssetImage
                  src={`/photos/thumbs/${photo.id}.webp`}
                  alt=""
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex-[2] bg-white px-[6%] pt-[4%]">
                <span className="block text-[5px] font-extrabold uppercase leading-none tracking-wider text-[#1e1b1c]">
                  {monthNameCapitalized(month, locale).slice(0, 3)}
                </span>
                <span
                  className="mt-[6%] block h-[55%] w-full opacity-60"
                  style={{
                    backgroundImage: 'radial-gradient(circle, #9a96a6 0.6px, transparent 0.7px)',
                    backgroundSize: '14% 20%',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function sceneKindFor(profile: PrintProfile): SceneKind {
  if (profile.family === 'poster') return 'poster';
  if (profile.family === 'desk' || profile.construction === 'wire-desk') return 'desk';
  return 'wall';
}

export function PageFace({
  profile,
  photo,
  eager = false,
}: {
  profile: PrintProfile;
  photo?: LibraryPhoto;
  eager?: boolean;
}) {
  if (profile.family === 'poster') return <PosterSheet year={2027} />;
  const size = profile.pageTrimMm;
  return (
    <PhotoCalendarMockup
      photo={photo ?? PHOTO_LIBRARY.family}
      eager={eager}
      month={4}
      year={2027}
      holes={false}
      variant={
        profile.construction === 'desk-tent' && size.w / size.h > 1.25
          ? 'side'
          : size.w >= size.h
            ? 'landscape'
            : 'portrait'
      }
      className="rounded-none ring-0"
    />
  );
}

export function FormatScene({
  profile,
  photo,
  face,
  referenceMm,
  minFill,
  backdrop = true,
  dimensions = null,
  eager = false,
  className,
}: {
  profile: PrintProfile;
  photo?: LibraryPhoto;
  face?: ReactNode;
  referenceMm?: number;
  minFill?: number;
  backdrop?: boolean;
  dimensions?: { width: string; height: string } | null;
  eager?: boolean;
  className?: string;
}) {
  const kind = sceneKindFor(profile);
  return (
    <CalendarScene
      kind={kind}
      sheetMm={profile.pageTrimMm}
      standMm={
        kind === 'desk' && profile.productMm
          ? { w: profile.productMm.w, h: profile.productMm.h, d: profile.productMm.d ?? 90 }
          : undefined
      }
      referenceMm={referenceMm}
      minFill={minFill}
      backdrop={backdrop}
      dimensions={dimensions}
      className={className}
    >
      {face ?? <PageFace profile={profile} photo={photo} eager={eager} />}
    </CalendarScene>
  );
}
