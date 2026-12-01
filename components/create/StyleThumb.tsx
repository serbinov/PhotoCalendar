/* eslint-disable @next/next/no-img-element */
import { assetPath } from '@/lib/asset';
import type { StyleDef } from '@/core/templates/styles';
import { cn } from '@/lib/utils';

export function StyleThumb({ style, className }: { style: StyleDef; className?: string }) {
  const { palette } = style;
  return (
    <div
      className={cn('relative w-full overflow-hidden rounded-xl', className)}
      style={{ background: palette.bg, aspectRatio: '3 / 4' }}
      aria-hidden
    >
      <div className="absolute inset-x-0 top-0 h-[54%] overflow-hidden">
        <img
          src={assetPath(style.photo)}
          alt=""
          className="h-full w-full object-cover"
          loading="lazy"
          decoding="async"
        />
      </div>
      <div
        className="absolute left-[8%] top-[48%] flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
        style={{ background: palette.accent, color: palette.onAccent }}
      >
        <span>{style.emoji}</span>
        <span>2027</span>
      </div>
      <div className="absolute inset-x-[10%] top-[60%] grid grid-cols-7 gap-[2px]">
        {Array.from({ length: 21 }).map((_, index) => (
          <span
            key={index}
            className="h-[3px] rounded-full"
            style={{ background: index % 6 === 0 ? palette.accent2 : palette.line }}
          />
        ))}
      </div>
      <div className="absolute bottom-[10%] left-[10%] flex items-center gap-1">
        {[palette.accent, palette.accent2, palette.surface, palette.ink].map((color, index) => (
          <span
            key={`${color}-${index}`}
            className="h-2.5 w-2.5 rounded-full border"
            style={{ background: color, borderColor: palette.line }}
          />
        ))}
      </div>
      <span className="absolute right-[8%] top-[58%] text-lg">{style.emoji}</span>
    </div>
  );
}
