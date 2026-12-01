import type { PrintFamily } from '@/types/print';
import type { SizeMm } from '@/types/print';
import { cn } from '@/lib/utils';

const MUG_MM = { w: 72, h: 95 };
const GAP_MM = 26;
const LABEL_MM = 16;

export function ScaleMockup({
  page,
  family,
  className,
}: {
  page: SizeMm;
  family: PrintFamily;
  className?: string;
}) {
  const baseline = Math.max(page.h, MUG_MM.h) + LABEL_MM;
  const totalW = page.w + GAP_MM + MUG_MM.w + 4;
  const pageTop = baseline - LABEL_MM - page.h;
  const pageX = 0;
  const mugX = page.w + GAP_MM;
  const mugTop = baseline - LABEL_MM - MUG_MM.h;
  const bindingH = Math.max(3, page.w * 0.035);

  return (
    <svg
      viewBox={`0 0 ${totalW} ${baseline}`}
      className={cn('h-full w-full', className)}
      preserveAspectRatio="xMidYMax meet"
      aria-hidden
    >
      <g stroke="var(--border)" strokeWidth={1.2}>
        <rect
          x={pageX}
          y={pageTop}
          width={page.w}
          height={page.h}
          rx={Math.min(4, page.w * 0.02)}
          fill="var(--surface)"
        />
        <rect
          x={pageX + page.w * 0.06}
          y={pageTop + page.h * 0.06}
          width={page.w * 0.88}
          height={page.h * 0.44}
          rx={Math.min(2, page.w * 0.01)}
          fill="var(--surface-2)"
          stroke="none"
        />
        {Array.from({ length: 4 }).map((_, row) => (
          <line
            key={row}
            x1={pageX + page.w * 0.1}
            y1={pageTop + page.h * (0.58 + row * 0.08)}
            x2={pageX + page.w * (row % 2 === 0 ? 0.9 : 0.76)}
            y2={pageTop + page.h * (0.58 + row * 0.08)}
            stroke="var(--border)"
            strokeWidth={0.8}
            strokeLinecap="round"
          />
        ))}
        {family === 'flip' ? (
          <>
            <line
              x1={pageX - page.w * 0.04}
              y1={pageTop - bindingH}
              x2={pageX + page.w * 1.04}
              y2={pageTop - bindingH}
              stroke="var(--muted)"
              strokeWidth={1.6}
              strokeLinecap="round"
            />
            <circle
              cx={pageX + page.w * 0.2}
              cy={pageTop - bindingH / 2}
              r={1.6}
              fill="var(--surface)"
            />
            <circle
              cx={pageX + page.w * 0.8}
              cy={pageTop - bindingH / 2}
              r={1.6}
              fill="var(--surface)"
            />
          </>
        ) : null}
        {family === 'desk' ? (
          <>
            <path
              d={`M ${pageX + page.w * 0.1} ${baseline - LABEL_MM} L ${pageX + page.w * 0.5} ${pageTop + page.h * 0.9} L ${pageX + page.w * 0.9} ${baseline - LABEL_MM} Z`}
              fill="var(--surface-2)"
              stroke="var(--border)"
            />
          </>
        ) : null}

        <rect
          x={mugX + 4}
          y={mugTop + 6}
          width={54}
          height={88}
          rx={7}
          fill="var(--surface-2)"
          stroke="var(--muted)"
          strokeWidth={1.4}
        />
        <ellipse
          cx={mugX + 31}
          cy={mugTop + 8}
          rx={27}
          ry={4.5}
          fill="var(--surface)"
          stroke="var(--muted)"
          strokeWidth={1.2}
        />
        <path
          d={`M ${mugX + 58} ${mugTop + 28} a 13 15 0 0 1 0 38`}
          fill="none"
          stroke="var(--muted)"
          strokeWidth={4}
          strokeLinecap="round"
        />
        <line
          x1={0}
          y1={baseline - LABEL_MM}
          x2={totalW}
          y2={baseline - LABEL_MM}
          stroke="var(--border)"
          strokeDasharray="2 2"
          strokeWidth={0.8}
        />
      </g>
    </svg>
  );
}
