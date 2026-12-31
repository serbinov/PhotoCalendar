'use client';

import type { ReactNode } from 'react';
import { InteriorPhoto } from '@/components/marketing/InteriorPhoto';
import type { LandingPhoto } from '@/lib/landingPhotos';
import { cn } from '@/lib/utils';

export interface PageHeroProps {
  title: ReactNode;
  subtitle?: ReactNode;
  photo?: LandingPhoto;
  photoClassName?: string;
  children?: ReactNode;
}

/** Dark page header shared by every screen, in the style of the landing hero. */
export function PageHero({ title, subtitle, photo, photoClassName, children }: PageHeroProps) {
  return (
    <header className="bg-[var(--inverse-surface)] text-[var(--inverse-text)]">
      <div
        className={cn(
          'pcs-wrap py-9 md:py-12',
          photo && 'grid items-center gap-7 md:grid-cols-12 md:gap-8 lg:py-16',
        )}
      >
        <div className={cn('min-w-0', photo && 'md:col-span-7')}>
          <h1 className="pcs-display text-[2rem] leading-[1.19] lg:text-[3rem] lg:leading-[1.12]">
            {title}
          </h1>
          {subtitle ? <p className="pcs-lead mt-3 opacity-85">{subtitle}</p> : null}
          {children ? (
            <div className="mt-6 flex flex-wrap items-center gap-3 lg:mt-8">{children}</div>
          ) : null}
        </div>
        {photo ? (
          <div className="aspect-[4/3] overflow-hidden rounded-[var(--radius-lg)] border border-[var(--outline)] md:col-span-5">
            <InteriorPhoto
              photo={photo}
              sizes="(min-width: 1328px) 510px, (min-width: 768px) 40vw, 100vw"
              className={photoClassName}
              eager
            />
          </div>
        ) : null}
      </div>
    </header>
  );
}
