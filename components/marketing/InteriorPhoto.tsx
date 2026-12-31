'use client';

import { useT } from '@/components/ui/I18nProvider';
import { landingPicture, type LandingPhoto } from '@/lib/landingPhotos';
import { cn } from '@/lib/utils';
import { AssetImage } from './AssetImage';

/** Photo of a calendar at home; the calendar is printed in the interface language. */
export function InteriorPhoto({
  photo,
  sizes,
  eager,
  decorative = false,
  className,
}: {
  photo: LandingPhoto;
  sizes: string;
  eager?: boolean;
  decorative?: boolean;
  className?: string;
}) {
  const { t, locale } = useT();
  const { src, sources } = landingPicture(photo, locale);
  return (
    <AssetImage
      key={src}
      src={src}
      sources={sources}
      sizes={sizes}
      width={4}
      height={3}
      alt={decorative ? '' : t(photo.altKey)}
      eager={eager}
      className={cn('h-full w-full object-cover', className)}
    />
  );
}
