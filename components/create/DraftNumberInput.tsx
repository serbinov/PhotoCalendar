'use client';

import { useState } from 'react';

/** A number field that can be emptied and retyped; only whole values in range are reported. */
export function DraftNumberInput({
  label,
  value,
  min,
  max,
  className,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  className?: string;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      type="number"
      inputMode="numeric"
      aria-label={label}
      min={min}
      max={max}
      step={1}
      value={draft ?? String(value)}
      onFocus={(event) => event.target.select()}
      onChange={(event) => {
        const raw = event.target.value;
        setDraft(raw);
        const next = Math.round(Number(raw));
        if (!raw.trim() || !Number.isFinite(next) || next < min) return;
        onChange(Math.min(max, next));
      }}
      onBlur={() => setDraft(null)}
      className={className}
    />
  );
}
