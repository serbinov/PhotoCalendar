'use client';

import { useEffect, useState } from 'react';

interface Loaded {
  url: string;
  image: HTMLImageElement;
}

/** Loads an object URL / data URL into an HTMLImageElement once per URL. */
export function useImageUrl(url: string | undefined): HTMLImageElement | undefined {
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) setLoaded({ url, image: img });
    };
    img.src = url;
    return () => {
      cancelled = true;
    };
  }, [url]);

  return url && loaded?.url === url ? loaded.image : undefined;
}
