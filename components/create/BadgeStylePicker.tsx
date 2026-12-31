'use client';

import { useMemo } from 'react';
import type { DecorativeNode } from '@/types';
import type { BadgeStyle, CalendarLayout } from '@/types/calendar';
import {
  BRUSH_SHAPES,
  FIGURE_SHAPES,
  LABEL_SHAPES,
  MARKER_SHAPES,
  paintedLayers,
} from '@/core/editor/drawnShapes';
import { badgePlate, badgeStyleOf, badgeTextColor, type StyleDef } from '@/core/templates/styles';
import { useT } from '@/components/ui/I18nProvider';
import { monthNameCapitalized } from '@/lib/dateFormat';
import { cn } from '@/lib/utils';

const GROUPS: Array<{ key: string; items: readonly BadgeStyle[] }> = [
  { key: 'badgeGroup.brush', items: BRUSH_SHAPES },
  { key: 'badgeGroup.marker', items: MARKER_SHAPES },
  {
    key: 'badgeGroup.figure',
    items: ['plain', 'pill', 'bar', 'rounded', 'oval', ...FIGURE_SHAPES],
  },
  { key: 'badgeGroup.label', items: ['outline', ...LABEL_SHAPES] },
];

const VIEW = { w: 40, h: 17 };
const FRAME = { x: 3.5, y: 2.5, w: 33, h: 12 };
const MAY = 4;

const path = (ring: number[], closed: boolean) => {
  let d = '';
  for (let index = 0; index < ring.length; index += 2) {
    d += `${index ? 'L' : 'M'}${ring[index]!.toFixed(2)} ${ring[index + 1]!.toFixed(2)}`;
  }
  return closed ? `${d}Z` : d;
};

function PlateShape({ node }: { node: DecorativeNode }) {
  const { w, h } = node.transform;
  if (node.shape === 'rect') {
    return (
      <rect
        width={w}
        height={h}
        rx={node.radiusMm ?? 0}
        fill={node.fill}
        stroke={node.stroke}
        strokeWidth={node.strokeWidthMm}
      />
    );
  }
  if (node.shape === 'ellipse') {
    return <ellipse cx={w / 2} cy={h / 2} rx={w / 2} ry={h / 2} fill={node.fill} />;
  }
  if (node.shape === 'line' || node.shape === 'triangle') return null;
  return paintedLayers(node.shape, w, h, node).map((layer, index) => {
    const line = layer.paint === 'line' || layer.paint === 'edge';
    const { color } = layer;
    return (
      <path
        key={index}
        d={layer.rings.map((ring) => path(ring, !line)).join('')}
        fill={line ? 'none' : color}
        fillRule="evenodd"
        stroke={line ? color : 'none'}
        strokeWidth={layer.width}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={layer.alpha}
      />
    );
  });
}

export function BadgeStylePicker({
  style,
  layout,
  onChange,
}: {
  style: StyleDef;
  layout: CalendarLayout;
  onChange: (value: BadgeStyle) => void;
}) {
  const { t, locale } = useT();
  const active = badgeStyleOf(style, layout);
  const { badgeColor, badgeTextColor: textColor } = layout;
  const plates = useMemo(
    () =>
      Object.fromEntries(
        GROUPS.flatMap((group) => group.items).map((variant) => {
          const color = badgeTextColor(style, {
            badgeColor,
            badgeTextColor: textColor,
            badgeStyle: variant,
          } as CalendarLayout);
          const fill = badgeColor ?? style.palette.accent;
          return [variant, { color, node: badgePlate(style, variant, FRAME, { fill, color }) }];
        }),
      ),
    [style, badgeColor, textColor],
  );
  return (
    <div className="space-y-3" data-testid="badge-style-picker">
      <p className="text-[0.8125rem]">
        <span className="text-[var(--muted)]">{t('create.calendarBadgeStyle')}: </span>
        <b>{t(`badgeStyle.${active}`)}</b>
      </p>
      {GROUPS.map((group) => (
        <div key={group.key} role="group" aria-label={t(group.key)}>
          <p className="pcs-label">{t(group.key)}</p>
          <div className="grid grid-cols-3 gap-1.5">
            {group.items.map((variant) => {
              const plate = plates[variant]!;
              const on = variant === active;
              const label = t(`badgeStyle.${variant}`);
              return (
                <button
                  key={variant}
                  type="button"
                  aria-label={label}
                  aria-pressed={on}
                  title={label}
                  onClick={() => onChange(variant)}
                  className={cn(
                    'min-h-11 rounded-[var(--radius)] border bg-[#8d8a84] p-0.5 transition',
                    on
                      ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]'
                      : 'border-transparent hover:border-[var(--primary)]',
                  )}
                >
                  <svg
                    viewBox={`0 0 ${VIEW.w} ${VIEW.h}`}
                    aria-hidden="true"
                    className="block w-full"
                  >
                    <g transform={`translate(${plate.node.transform.x} ${plate.node.transform.y})`}>
                      <PlateShape node={plate.node} />
                    </g>
                    <text
                      x={VIEW.w / 2}
                      y={VIEW.h / 2 + 2.1}
                      textAnchor="middle"
                      fontSize={6}
                      fontWeight={700}
                      fontFamily={layout.badgeFontFamily}
                      fill={plate.color}
                    >
                      {monthNameCapitalized(MAY, locale)}
                    </text>
                  </svg>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
