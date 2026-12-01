/* eslint-disable @next/next/no-img-element */
import { assetPath } from '@/lib/asset';
import { cn } from '@/lib/utils';

export interface AssetImageProps {
  src: string;
  alt: string;
  className?: string;
  /** Load immediately (hero) instead of lazily. */
  eager?: boolean;
}

export function AssetImage({ src, alt, className, eager = false }: AssetImageProps) {
  return (
    <img
      src={assetPath(src)}
      alt={alt}
      className={cn('block', className)}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
    />
  );
}
