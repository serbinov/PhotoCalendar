'use client';

import { useEffect, useRef } from 'react';
import { Circle, Ellipse, Group, Image as KonvaImage, Line, Rect, Text as KonvaText } from 'react-konva';
import type Konva from 'konva';
import type { ObjNode } from '@/types';
import { useImageUrl } from './useImageUrl';
import { CalendarNodeShape } from './CalendarNodeShape';
import { brushPolygon } from '@/core/editor/brushPath';
import { qrMatrix } from '@/core/qr/qr';
import type { Locale } from '@/lib/locales';

const PT_TO_MM = 25.4 / 72;

function PhotoContent({ node, width, height, photoUrl }: { node: Extract<ObjNode, { kind: 'photo' }>; width: number; height: number; photoUrl?: string }) {
  const image = useImageUrl(photoUrl);
  const border = node.border;
  const inset = border?.widthMm ?? 0;
  if (image) {
    return (
      <>
        <KonvaImage
          image={image}
          x={inset}
          y={inset}
          width={Math.max(0.1, width - inset * 2)}
          height={Math.max(0.1, height - inset * 2)}
        />
        {border && border.widthMm > 0 ? (
          <Rect
            x={0}
            y={0}
            width={width}
            height={height}
            stroke={border.color}
            strokeWidth={border.widthMm}
            cornerRadius={border.radiusMm}
            listening={false}
          />
        ) : null}
      </>
    );
  }
  return (
    <>
      <Rect x={0} y={0} width={width} height={height} fill="#e5e7eb" cornerRadius={border?.radiusMm ?? 0} />
      <Rect
        x={width * 0.15}
        y={height * 0.15}
        width={width * 0.7}
        height={height * 0.7}
        stroke="#9ca3af"
        strokeWidth={0.3}
        dash={[2, 1.5]}
        listening={false}
      />
      <KonvaText
        text="photo"
        x={0}
        y={height / 2 - 2}
        width={width}
        height={4}
        fontSize={2.4}
        fill="#6b7280"
        align="center"
        verticalAlign="middle"
        listening={false}
      />
    </>
  );
}

export interface ObjectShapeProps {
  node: ObjNode;
  year: number;
  locale: Locale;
  pageW: number;
  pageH: number;
  photoUrl?: string;
  draggable: boolean;
  onSelect: (id: string, additive: boolean) => void;
  onChange: (id: string, patch: Partial<ObjNode>) => void;
}

export function ObjectShape({ node, year, locale, pageW, pageH, photoUrl, draggable, onSelect, onChange }: ObjectShapeProps) {
  const groupRef = useRef<Konva.Group>(null);
  const { x, y, w, h, rotation } = node.transform;

  useEffect(() => {
    if (node.kind === 'background') return;
    groupRef.current?.getLayer()?.batchDraw();
  }, [node]);

  if (node.visible === false) return null;

  if (node.kind === 'background') {
    return <Rect x={0} y={0} width={pageW} height={pageH} fill={node.fill} listening={false} />;
  }

  const handleSelect = (event: Konva.KonvaEventObject<MouseEvent | TouchEvent>) => {
    event.cancelBubble = true;
    onSelect(node.id, event.evt.shiftKey || (event.evt as MouseEvent).metaKey || (event.evt as MouseEvent).ctrlKey);
  };

  const common = {
    id: node.id,
    x,
    y,
    width: w,
    height: h,
    rotation,
    draggable,
    opacity: node.opacity,
  };

  return (
    <Group
      ref={groupRef}
      {...common}
      onClick={handleSelect}
      onTap={handleSelect}
      onDragEnd={(event) => {
        onChange(node.id, { transform: { ...node.transform, x: event.target.x(), y: event.target.y() } });
      }}
      onTransformEnd={() => {
        const group = groupRef.current;
        if (!group) return;
        const scaleX = group.scaleX();
        const scaleY = group.scaleY();
        group.scaleX(1);
        group.scaleY(1);
        onChange(node.id, {
          transform: {
            x: group.x(),
            y: group.y(),
            w: Math.max(2, w * scaleX),
            h: Math.max(2, h * scaleY),
            rotation: group.rotation(),
          },
        });
      }}
    >
      <Rect x={0} y={0} width={w} height={h} fill="rgba(0,0,0,0.001)" />

      {node.kind === 'photo' ? (
        <PhotoContent node={node} width={w} height={h} photoUrl={photoUrl} />
      ) : null}

      {node.kind === 'text' ? (
        <KonvaText
          text={node.text}
          x={0}
          y={0}
          width={w}
          height={h}
          fontSize={Math.max(2, node.fontSizePt * PT_TO_MM)}
          fontFamily={node.fontFamily}
          fontStyle={`${node.italic ? 'italic ' : ''}${node.bold ? 'bold' : 'normal'}`}
          fill={node.color}
          align={node.align}
          lineHeight={node.lineHeight}
          letterSpacing={node.letterSpacing}
          verticalAlign={node.verticalAlign ?? 'top'}
          wrap="word"
          listening={false}
        />
      ) : null}

      {node.kind === 'calendar' ? (
        <CalendarNodeShape node={node} year={year} locale={locale} width={w} height={h} />
      ) : null}

      {node.kind === 'decor' ? (
        node.shape === 'ellipse' ? (
          <Ellipse
            x={w / 2}
            y={h / 2}
            radiusX={w / 2}
            radiusY={h / 2}
            fill={node.fill}
            stroke={node.stroke}
            strokeWidth={node.strokeWidthMm}
            listening={false}
          />
        ) : node.shape === 'triangle' ? (
          <Line
            points={[w / 2, 0, w, h, 0, h]}
            closed
            fill={node.fill}
            stroke={node.stroke}
            strokeWidth={node.strokeWidthMm}
            listening={false}
          />
        ) : node.shape === 'line' ? (
          <Line points={[0, h / 2, w, h / 2]} stroke={node.stroke} strokeWidth={Math.max(0.3, node.strokeWidthMm)} listening={false} />
        ) : node.shape === 'brush' ? (
          <Line
            points={brushPolygon(w, h)}
            closed
            fill={node.fill}
            stroke={node.stroke === 'transparent' ? undefined : node.stroke}
            strokeWidth={node.strokeWidthMm}
            listening={false}
          />
        ) : (
          <Rect
            x={0}
            y={0}
            width={w}
            height={h}
            fill={node.fill}
            stroke={node.stroke}
            strokeWidth={node.strokeWidthMm}
            cornerRadius={node.radiusMm ?? 0}
            listening={false}
          />
        )
      ) : null}

      {node.kind === 'birthday' ? (
        <>
          <Circle x={4} y={h / 2} radius={2.6} fill={node.iconColor} listening={false} />
          <KonvaText
            text={`${node.person} · ${node.dayLabel}`}
            x={8}
            y={0}
            width={Math.max(1, w - 8)}
            height={h}
            fontSize={Math.max(1.8, node.fontSizePt * PT_TO_MM)}
            fontFamily={node.fontFamily}
            fill={node.color}
            verticalAlign="middle"
            wrap="none"
            ellipsis
            listening={false}
          />
        </>
      ) : null}

      {node.kind === 'qr' ? (
        <Group>
          <Rect x={0} y={0} width={w} height={h} fill={node.bg} stroke={node.fg} strokeWidth={0.3} />
          {(() => {
            const matrix = qrMatrix(node.value);
            if (!matrix) {
              const cols = 9;
              return Array.from({ length: cols }).flatMap((_, row) =>
                Array.from({ length: cols }).map((__, col) =>
                  (row * 7 + col * 3) % 5 < 2 ? (
                    <Rect
                      key={`p-${row}-${col}`}
                      x={(col * w) / cols}
                      y={(row * h) / cols}
                      width={w / cols}
                      height={h / cols}
                      fill={node.fg}
                      listening={false}
                    />
                  ) : null,
                ),
              );
            }
            const cell = w / (matrix.size + 2);
            return matrix.data.map((dark, index) => {
              if (!dark) return null;
              const row = Math.floor(index / matrix.size);
              const col = index % matrix.size;
              return (
                <Rect
                  key={`q-${index}`}
                  x={cell * (col + 1)}
                  y={cell * (row + 1)}
                  width={cell}
                  height={cell}
                  fill={node.fg}
                  listening={false}
                />
              );
            });
          })()}
        </Group>
      ) : null}

      {node.kind === 'eventIcon' ? (
        <Circle x={w / 2} y={h / 2} radius={Math.min(w, h) / 2} fill={node.color} listening={false} />
      ) : null}

      {node.kind === 'dieline' ? (
        <Rect x={0} y={0} width={w} height={h} stroke={node.stroke} strokeWidth={0.25} dash={[3, 2]} listening={false} />
      ) : null}

      {node.kind === 'sticker' ? (
        <Circle x={w / 2} y={h / 2} radius={Math.min(w, h) / 2} fill={node.color} listening={false} />
      ) : null}
    </Group>
  );
}
