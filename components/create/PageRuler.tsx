'use client';

export interface PageRulerProps {
  widthMm: number;
  heightMm: number;
}

const STEP_MM = 5;
const LABEL_MM = 20;

function ticks(lengthMm: number): number[] {
  const result: number[] = [];
  for (let value = 0; value <= lengthMm; value += STEP_MM) result.push(value);
  return result;
}

export function PageRuler({ widthMm, heightMm }: PageRulerProps) {
  const horizontal = ticks(widthMm);
  const vertical = ticks(heightMm);

  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none" aria-hidden="true">
      <div className="absolute inset-x-0 top-0 h-3 border-b border-[var(--border)]/70 bg-[var(--surface)]/55">
        {horizontal.map((value) => {
          const major = value % LABEL_MM === 0;
          return (
            <span
              key={`h-${value}`}
              className="absolute top-0 w-px bg-[var(--muted)]/70"
              style={{ left: `${(value / widthMm) * 100}%`, height: major ? 7 : 4 }}
            />
          );
        })}
        {horizontal
          .filter((value) => value % LABEL_MM === 0 && value > 0 && value < widthMm)
          .map((value) => (
            <span
              key={`hl-${value}`}
              className="absolute top-0.5 -translate-x-1/2 text-[6px] leading-none text-[var(--muted)]"
              style={{ left: `${(value / widthMm) * 100}%` }}
            >
              {value}
            </span>
          ))}
      </div>

      <div className="absolute inset-y-0 left-0 w-3 border-r border-[var(--border)]/70 bg-[var(--surface)]/55">
        {vertical.map((value) => {
          const major = value % LABEL_MM === 0;
          return (
            <span
              key={`v-${value}`}
              className="absolute left-0 h-px bg-[var(--muted)]/70"
              style={{ top: `${(value / heightMm) * 100}%`, width: major ? 7 : 4 }}
            />
          );
        })}
        {vertical
          .filter((value) => value % LABEL_MM === 0 && value > 0 && value < heightMm)
          .map((value) => (
            <span
              key={`vl-${value}`}
              className="absolute left-0.5 -translate-y-1/2 text-[6px] leading-none text-[var(--muted)]"
              style={{ top: `${(value / heightMm) * 100}%` }}
            >
              {value}
            </span>
          ))}
      </div>
    </div>
  );
}
