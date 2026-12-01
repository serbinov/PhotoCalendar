'use client';

import { Group, Line, Text as KonvaText } from 'react-konva';
import type { CalendarNode } from '@/types';
import { generateCalendar } from '@/core/calendar/calendarEngine';
import { buildYearGrid } from '@/core/calendar/calendarLayout';
import type { Locale } from '@/lib/locales';
import { monthName, weekdayShort } from '@/lib/dateFormat';

const PT_TO_MM = 25.4 / 72;

interface MonthGridProps {
  node: CalendarNode;
  year: number;
  locale: Locale;
  width: number;
  height: number;
  title?: string;
}

function MonthGrid({ node, year, locale, width, height, title }: MonthGridProps) {
  const month = node.month ?? 0;
  const calendar = generateCalendar(year, month, node.weekStartsOn);
  const cols = calendar.weekLength;
  const rows = calendar.weekCount;
  const minimal = node.style === 'minimal';
  const hideHeader = node.hideHeader === true;
  const numberAlign = node.numberAlign ?? (minimal ? 'center' : 'left');
  const headerHeight = hideHeader ? 0 : Math.max(6, node.headerSizePt * PT_TO_MM * 1.2);
  const weekdayHeight = minimal ? 5.5 : 4.5;
  const gridTop = headerHeight;
  const cellsTop = gridTop + weekdayHeight;
  const cellW = width / cols;
  const cellH = (height - cellsTop) / rows;
  const dayFont = Math.max(1.6, Math.min(cellH * (minimal ? 0.5 : 0.4), node.daySizePt * PT_TO_MM * 1.1));
  const headers = Array.from({ length: 7 }, (_, i) => weekdayShort((i + node.weekStartsOn) % 7, locale));
  const text = title ?? `${monthName(month, locale)} ${year}`;
  const lines: number[][] = [];

  if (node.showGridLines && !minimal) {
    for (let r = 0; r <= rows; r += 1) {
      const y = cellsTop + r * cellH;
      lines.push([0, y, width, y]);
    }
    for (let c = 0; c <= cols; c += 1) {
      const x = c * cellW;
      lines.push([x, gridTop, x, height]);
    }
  }

  const weekendHeaderColor = (dow: number) => dow === 0 || dow === 6;
  return (
    <Group>
      {!hideHeader ? (
        <KonvaText
          text={text}
          x={0}
          y={0}
          width={width}
          height={headerHeight}
          fontSize={Math.max(3.5, node.headerSizePt * PT_TO_MM)}
          fontStyle="bold"
          fontFamily={node.fontFamily}
          fill={node.headerColor}
          align="left"
          verticalAlign="middle"
          listening={false}
        />
      ) : null}
      {headers.map((label, i) => {
        const weekendHeader = weekendHeaderColor((i + node.weekStartsOn) % 7);
        return (
          <KonvaText
            key={`h-${i}`}
            text={label}
            x={i * cellW}
            y={gridTop + (minimal ? 0.8 : 0.6)}
            width={cellW}
            height={weekdayHeight - (minimal ? 1.4 : 0.6)}
            fontSize={minimal ? 3.4 : 2.1}
            fontStyle={minimal ? 'bold' : 'normal'}
            fontFamily={node.fontFamily}
            fill={minimal ? (weekendHeader ? node.weekendColor : node.color) : node.mutedColor}
            align="center"
            verticalAlign="middle"
            listening={false}
          />
        );
      })}
      {node.headerRule ? (
        <Line points={[0, cellsTop - 0.6, width, cellsTop - 0.6]} stroke={node.gridLineColor} strokeWidth={0.2} listening={false} />
      ) : null}
      {lines.map((points, i) => (
        <Line key={`l-${i}`} points={points} stroke={node.gridLineColor} strokeWidth={0.15} listening={false} />
      ))}
      {calendar.days.map((day, index) => {
        if (!day.isCurrentMonth && !node.showAdjacentDays) return null;
        const col = index % cols;
        const row = Math.floor(index / cols);
        const color = !day.isCurrentMonth
          ? node.mutedColor
          : day.isToday && node.highlightToday
            ? node.todayColor
            : day.isWeekend
              ? node.weekendColor
              : node.color;
        return (
          <KonvaText
            key={day.iso + index}
            text={String(day.date)}
            x={col * cellW + (numberAlign === 'center' ? 0 : 0.4)}
            y={cellsTop + row * cellH + (minimal ? 0 : 0.3)}
            width={numberAlign === 'center' ? cellW : cellW - 0.8}
            height={cellH - (minimal ? 0 : 0.6)}
            fontSize={dayFont}
            fontFamily={node.fontFamily}
            fontStyle={minimal || (day.isToday && node.highlightToday) ? 'bold' : 'normal'}
            fill={color}
            align={numberAlign}
            verticalAlign={minimal ? 'middle' : 'top'}
            listening={false}
          />
        );
      })}
    </Group>
  );
}

export interface CalendarNodeShapeProps {
  node: CalendarNode;
  year: number;
  locale: Locale;
  width: number;
  height: number;
}

export function CalendarNodeShape({ node, year, locale, width, height }: CalendarNodeShapeProps) {
  if (node.layout === 'year') {
    const cols = node.yearGrid?.cols ?? 4;
    const rows = node.yearGrid?.rows ?? 3;
    const cells = buildYearGrid(year, { locale, weekStartsOn: node.weekStartsOn, cols, rows });
    const gap = 2;
    const cellW = (width - gap * (cols - 1)) / cols;
    const cellH = (height - gap * (rows - 1)) / rows;
    return (
      <Group>
        {cells.map((cell) => (
          <Group key={cell.month} x={cell.col * (cellW + gap)} y={cell.row * (cellH + gap)}>
            <MonthGrid
              node={{ ...node, layout: 'month', month: cell.month, showGridLines: false }}
              year={year}
              locale={locale}
              width={cellW}
              height={cellH}
              title={cell.monthTitle}
            />
          </Group>
        ))}
      </Group>
    );
  }
  return <MonthGrid node={node} year={year} locale={locale} width={width} height={height} />;
}
