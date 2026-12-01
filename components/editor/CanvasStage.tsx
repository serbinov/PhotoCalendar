'use client';

import { useEffect, useRef } from 'react';
import { Layer, Rect, Stage, Transformer } from 'react-konva';
import type Konva from 'konva';
import type { ObjNode, Page } from '@/types';
import type { PrintProfile } from '@/types/print';
import type { Locale } from '@/lib/locales';
import { ObjectShape } from './ObjectShape';

const PX_PER_MM = 96 / 25.4;
const PADDING = 40;

export interface CanvasStageProps {
  page: Page;
  profile: PrintProfile;
  year: number;
  locale: Locale;
  zoom: number;
  selectedIds: string[];
  onSelect: (id: string, additive: boolean) => void;
  onClearSelection: () => void;
  onChangeObject: (id: string, patch: Partial<ObjNode>) => void;
  getPhotoUrl?: (photoId: string) => string | undefined;
}

export function CanvasStage({
  page,
  profile,
  year,
  locale,
  zoom,
  selectedIds,
  onSelect,
  onClearSelection,
  onChangeObject,
  getPhotoUrl,
}: CanvasStageProps) {
  const layerRef = useRef<Konva.Layer>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  const scale = PX_PER_MM * zoom;
  const pageW = profile.pageTrimMm.w;
  const pageH = profile.pageTrimMm.h;
  const stageW = Math.round(pageW * scale + PADDING * 2);
  const stageH = Math.round(pageH * scale + PADDING * 2);

  useEffect(() => {
    const layer = layerRef.current;
    const transformer = transformerRef.current;
    if (!layer || !transformer) return;
    const nodes = selectedIds
      .map((id) => layer.findOne(`#${id}`))
      .filter((node): node is Konva.Node => Boolean(node));
    transformer.nodes(nodes);
    transformer.getLayer()?.batchDraw();
  }, [selectedIds, page]);

  const sorted = [...page.objects].sort((a, b) => a.z - b.z);

  return (
    <Stage
      width={stageW}
      height={stageH}
      onMouseDown={(event) => {
        if (event.target === event.target.getStage()) onClearSelection();
      }}
      style={{ background: 'transparent' }}
    >
      <Layer ref={layerRef} x={PADDING} y={PADDING} scaleX={scale} scaleY={scale}>
        {/* Page + bleed */}
        <Rect
          x={-profile.bleedMm}
          y={-profile.bleedMm}
          width={pageW + profile.bleedMm * 2}
          height={pageH + profile.bleedMm * 2}
          fill="#ffffff"
          shadowColor="rgba(0,0,0,0.18)"
          shadowBlur={6}
          shadowOffset={{ x: 0, y: 2 }}
          listening={false}
        />
        <Rect x={0} y={0} width={pageW} height={pageH} fill={page.background} listening={false} />
        {/* Safe zone */}
        <Rect
          x={profile.safeMm}
          y={profile.safeMm}
          width={pageW - profile.safeMm * 2}
          height={pageH - profile.safeMm * 2}
          stroke="#512dcb"
          strokeWidth={0.25}
          dash={[2, 2]}
          opacity={0.5}
          listening={false}
        />
        {/* Binding zone */}
        {profile.bindingEdgeMm ? (
          <Rect
            x={0}
            y={0}
            width={profile.bindingEdgeMm}
            height={pageH}
            fill="#f59e0b"
            opacity={0.08}
            listening={false}
          />
        ) : null}

        {sorted.map((node) => (
          <ObjectShape
            key={node.id}
            node={node}
            year={year}
            locale={locale}
            pageW={pageW}
            pageH={pageH}
            photoUrl={node.kind === 'photo' ? getPhotoUrl?.(node.photoId) : undefined}
            draggable={!node.locked && node.kind !== 'background'}
            onSelect={onSelect}
            onChange={onChangeObject}
          />
        ))}

        <Transformer
          ref={transformerRef}
          rotateEnabled
          borderStroke="#512dcb"
          anchorStroke="#512dcb"
          anchorFill="#ffffff"
          anchorSize={7 / Math.max(zoom, 0.4)}
          boundBoxFunc={(oldBox, newBox) => (newBox.width < 2 || newBox.height < 2 ? oldBox : newBox)}
          ignoreStroke
        />
      </Layer>
    </Stage>
  );
}
