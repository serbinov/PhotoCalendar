/* eslint-disable @next/next/no-img-element */
import { assetPath } from '@/lib/asset';
import { cn } from '@/lib/utils';

export interface AssetImageProps {
  src: string;
  alt: string;
  className?: string;
  /** Load immediately (hero) instead of lazily. */
  eager?: boolean;
  /** Smaller or larger versions of the same picture for `srcset`. */
  sources?: readonly { src: string; width: number }[];
  sizes?: string;
  width?: number;
  height?: number;
}

export function AssetImage({
  src,
  alt,
  className,
  eager = false,
  sources,
  sizes,
  width,
  height,
}: AssetImageProps) {
  return (
    <img
      sizes={sizes}
      srcSet={sources?.map((item) => `${assetPath(item.src)} ${item.width}w`).join(', ')}
      src={assetPath(src)}
      alt={alt}
      width={width}
      height={height}
      className={cn('block', className)}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
    />
  );
}
