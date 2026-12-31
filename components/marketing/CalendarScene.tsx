'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { roomPicture } from '@/lib/landingPhotos';
import { cn } from '@/lib/utils';
import type { SizeMm } from '@/types/print';
import { AssetImage } from './AssetImage';

export type SceneKind = 'wall' | 'desk' | 'poster';

export interface CalendarSceneProps {
  kind: SceneKind;
  sheetMm: SizeMm;
  standMm?: { w: number; h: number; d: number };
  referenceMm?: number;
  minFill?: number;
  backdrop?: boolean;
  dimensions?: { width: string; height: string } | null;
  className?: string;
  children: ReactNode;
}

function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const { width, height } = entry.contentRect;
      setBox((current) =>
        Math.abs(current.w - width) < 1 && Math.abs(current.h - height) < 1
          ? current
          : { w: width, h: height },
      );
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, box };
}

/** One wire loop: it leaves a punched hole and curls over the top edge. */
function loopPath(x: number, holeY: number, w: number, h: number) {
  return `M ${x} ${holeY} C ${x - w} ${holeY - h * 0.2} ${x - w * 0.8} ${holeY - h} ${x} ${holeY - h} C ${x + w} ${holeY - h} ${x + w * 1.1} ${holeY - h * 0.35} ${x + w * 0.45} ${holeY - h * 0.04}`;
}

function Wire({ d, width }: { d: string; width: number }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke="#5f636b" strokeWidth={width} />
      <path d={d} stroke="#cfd3da" strokeWidth={width * 0.62} />
      <path
        d={d}
        stroke="#ffffff"
        strokeWidth={width * 0.22}
        transform={`translate(${-width * 0.14} ${-width * 0.14})`}
      />
    </g>
  );
}

/** Twin-loop binding in real millimetres: 3:1 pitch, a thumb cut and a hanger on wall calendars. */
function WireBinding({ width, scale, hanger }: { width: number; scale: number; hanger: boolean }) {
  const pitch = Math.max(2.6, 8.47 * scale);
  const loopH = Math.max(2.6, 9 * scale);
  const loopW = Math.max(0.7, 1.7 * scale);
  const pair = Math.max(1, 2.9 * scale);
  const wire = Math.max(0.5, 1.15 * scale);
  const holeY = loopH * 0.55;
  const cx = width / 2;
  const cut = hanger ? Math.min(width * 0.12, 11 * scale) : 0;
  const rise = hanger ? 17 * scale : 0;
  const count = Math.max(4, Math.floor((width - pitch) / pitch));
  const start = (width - (count - 1) * pitch) / 2;
  const holes = Array.from({ length: count }, (_, index) => start + index * pitch).filter(
    (x) => !hanger || Math.abs(x - cx) > cut + pitch * 0.35,
  );
  const top = loopH - holeY + rise + wire * 3;
  const hook = `M ${cx - cut - pitch * 0.6} ${-loopH * 0.12} L ${cx - cut * 0.55} ${-loopH * 0.12} L ${cx - 1.6 * scale} ${-rise} Q ${cx} ${-rise - 2.4 * scale} ${cx + 1.6 * scale} ${-rise} L ${cx + cut * 0.55} ${-loopH * 0.12} L ${cx + cut + pitch * 0.6} ${-loopH * 0.12}`;
  return (
    <svg
      className="pointer-events-none absolute left-0 overflow-visible"
      style={{ top: -top, width, height: top + holeY + wire * 2 }}
      viewBox={`0 ${-top} ${width} ${top + holeY + wire * 2}`}
      aria-hidden
    >
      {hanger ? (
        <>
          <path d={`M ${cx - cut} 0 A ${cut} ${cut} 0 0 0 ${cx + cut} 0 Z`} fill="#d9d0c2" />
          <path
            d={`M ${cx - cut} 0 A ${cut} ${cut} 0 0 0 ${cx + cut} 0`}
            fill="none"
            stroke="rgba(70,54,36,0.28)"
            strokeWidth={Math.max(0.5, 0.8 * scale)}
          />
        </>
      ) : null}
      <g fill="#2b282c" opacity={0.78}>
        {holes.map((x) =>
          [-pair / 2, pair / 2].map((offset) => (
            <ellipse
              key={`${x}${offset}`}
              cx={x + offset + loopW * 0.2}
              cy={holeY}
              rx={Math.max(0.5, loopW * 0.62)}
              ry={Math.max(0.6, 1.25 * scale)}
            />
          )),
        )}
      </g>
      <g
        fill="none"
        stroke="rgba(56,40,24,0.24)"
        strokeWidth={wire * 1.3}
        transform={`translate(${2 * scale} ${2.4 * scale})`}
      >
        {holes.map((x) =>
          [-pair / 2, pair / 2].map((offset) => (
            <path key={`${x}${offset}`} d={loopPath(x + offset, holeY, loopW, loopH)} />
          )),
        )}
      </g>
      {holes.map((x) =>
        [-pair / 2, pair / 2].map((offset) => (
          <Wire key={`${x}${offset}`} d={loopPath(x + offset, holeY, loopW, loopH)} width={wire} />
        )),
      )}
      {hanger ? (
        <>
          <Wire d={hook} width={wire} />
          <circle
            cx={cx + 1.6 * scale}
            cy={-rise - 0.2 * scale}
            r={Math.max(1, 2.4 * scale)}
            fill="rgba(56,40,24,0.3)"
          />
          <circle cx={cx} cy={-rise - 1.6 * scale} r={Math.max(1, 2.4 * scale)} fill="#8d9097" />
          <circle
            cx={cx - 0.7 * scale}
            cy={-rise - 2.3 * scale}
            r={Math.max(0.4, 0.9 * scale)}
            fill="#f4f5f7"
          />
        </>
      ) : null}
    </svg>
  );
}

function Paper({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('relative h-full w-full overflow-hidden bg-white', className)}>
      {children}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: 'linear-gradient(118deg, #fffdf9 0%, #f8f3ea 45%, #ece4d8 100%)',
          mixBlendMode: 'multiply',
        }}
      />
    </div>
  );
}

function Ruler({ axis, label, length }: { axis: 'x' | 'y'; label: string; length: number }) {
  const horizontal = axis === 'x';
  return (
    <div
      aria-hidden
      className={cn(
        'absolute flex items-center justify-center',
        horizontal ? 'left-0 h-4' : 'top-0 w-4',
      )}
      style={horizontal ? { width: length } : { height: length }}
    >
      <span
        className={cn(
          'absolute border-[#8c8283]',
          horizontal
            ? 'inset-x-0 top-1/2 h-2.5 -translate-y-1/2 border-x-2'
            : 'inset-y-0 left-1/2 w-2.5 -translate-x-1/2 border-y-2',
        )}
      />
      <span
        className={cn(
          'absolute bg-[#8c8283]',
          horizontal ? 'inset-x-0 top-1/2 h-px' : 'inset-y-0 left-1/2 w-px',
        )}
      />
      <span
        className="relative whitespace-nowrap rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#1e1b1c] shadow-sm ring-1 ring-black/5"
        style={horizontal ? undefined : { writingMode: 'vertical-rl', padding: '8px 2px' }}
      >
        {label}
      </span>
    </div>
  );
}

const ROOM_SIZE = { w: 1200, h: 896 };

interface RoomScale {
  /** Photo pixels per millimetre, measured on the furniture. */
  mm: number;
  /** Centre of a hanging calendar, or the front edge of a standing one. */
  anchor: { x: number; y: number };
  /** Lowest point a hanging calendar may reach, just above the furniture. */
  rest: number;
  /** Line that should stay visible under the calendar: shelf, sideboard or table. */
  ground: number;
  maxZoom: number;
  shiftX: number;
}

const ROOMS: Record<SceneKind, RoomScale> = {
  wall: {
    mm: 1,
    anchor: { x: 660, y: 550 },
    rest: 735,
    ground: 800,
    maxZoom: 1.15,
    shiftX: 0.15,
  },
  desk: {
    mm: 2.6,
    anchor: { x: 500, y: 800 },
    rest: 800,
    ground: 880,
    maxZoom: 1,
    shiftX: 0.08,
  },
  poster: {
    mm: 0.42,
    anchor: { x: 600, y: 400 },
    rest: 564,
    ground: 640,
    maxZoom: 1.25,
    shiftX: -0.04,
  },
};

interface PlacedRoom {
  zoom: number;
  left: number;
  top: number;
  object: { x: number; y: number };
}

/**
 * Places the calendar in the room. The camera may move closer or further, but the
 * calendar and the furniture always share one millimetre scale.
 */
function frameRoom(
  kind: SceneKind,
  box: { w: number; h: number },
  object: { w: number; h: number },
  topPx: number,
): PlacedRoom {
  const { mm, anchor, rest, ground, maxZoom, shiftX } = ROOMS[kind];
  const w = object.w * mm;
  const h = object.h * mm;
  const cover = Math.max(box.w / ROOM_SIZE.w, box.h / ROOM_SIZE.h);
  const room = Math.max(1, box.h - topPx);
  const zoom = Math.max(cover, Math.min(maxZoom, (box.w * 0.62) / w, (room * 0.76) / h));
  const bottom = kind === 'desk' ? anchor.y : Math.max(Math.min(rest, anchor.y + h / 2), h + 60);
  const top = bottom - h;
  const viewH = box.h / zoom;
  const centerX = anchor.x + (box.w / zoom) * shiftX;
  const centerY = Math.min(ground - viewH / 2, top - (topPx + box.h * 0.05) / zoom + viewH / 2);
  const offset = (side: number, size: number, center: number) =>
    Math.min(0, Math.max(side - size * zoom, side / 2 - center * zoom));
  return {
    zoom,
    left: offset(box.w, ROOM_SIZE.w, centerX),
    top: offset(box.h, ROOM_SIZE.h, centerY),
    object: { x: anchor.x - w / 2, y: top },
  };
}

function RoomBackdrop({
  kind,
  room,
}: {
  kind: SceneKind;
  room: { zoom: number; left: number; top: number };
}) {
  const { src, sources } = roomPicture(kind);
  const width = Math.ceil(ROOM_SIZE.w * room.zoom);
  return (
    <div
      aria-hidden
      className="absolute"
      style={{
        left: room.left,
        top: room.top,
        width,
        height: Math.ceil(ROOM_SIZE.h * room.zoom),
      }}
    >
      <AssetImage
        src={src}
        sources={sources}
        sizes={`${width}px`}
        alt=""
        className="h-full w-full max-w-none object-cover"
        eager
      />
    </div>
  );
}

export function CalendarScene({
  kind,
  sheetMm,
  standMm,
  referenceMm,
  minFill = 0.5,
  backdrop = true,
  dimensions = null,
  className,
  children,
}: CalendarSceneProps) {
  const { ref, box } = useBox();
  const stand = kind === 'desk' ? (standMm ?? { w: sheetMm.w, h: sheetMm.h, d: 90 }) : null;
  const objectW = stand ? stand.w : sheetMm.w;
  const objectH = stand ? stand.h : sheetMm.h;
  const extraTop = kind === 'wall' ? 22 : 12;
  const rulerPad = dimensions ? 46 : 0;
  const measured = box.w > 0 && box.h > 0;
  const framed =
    backdrop && measured
      ? frameRoom(kind, box, { w: objectW, h: objectH }, dimensions ? 34 : 0)
      : null;
  const spot = {
    x: box.w * 0.11,
    y: box.h * 0.12,
    w: box.w * 0.78,
    h: box.h * 0.76,
  };
  const availW = Math.max(0, spot.w * (kind === 'desk' ? 0.84 : 1) - rulerPad);
  const availH = Math.max(0, spot.h * (kind === 'desk' ? 0.86 : 1) - rulerPad);
  const fitScale = Math.min(availW / objectW, availH / (objectH + extraTop));
  const reference = referenceMm ?? Math.max(objectW, objectH);
  const relScale = Math.min(availW, availH) / reference;
  const minScale = Math.min(availW / objectW, availH / (objectH + extraTop)) * minFill || 0;
  const scale = framed
    ? ROOMS[kind].mm * framed.zoom
    : Math.max(0, Math.min(fitScale, Math.max(relScale, minScale)));
  const W = objectW * scale;
  const H = sheetMm.h * scale;
  const ready = box.w > 0 && scale > 0;

  const depth = Math.max(2, Math.min(14, W * 0.03));
  const wallShadow = `drop-shadow(${depth * 1.2}px ${depth}px ${depth * 1.5}px rgba(88,68,46,0.3)) drop-shadow(1px 1px 1px rgba(60,44,28,0.34))`;

  let object: ReactNode = null;
  if (ready && kind === 'wall') {
    object = (
      <div
        className="relative"
        style={{
          width: W,
          height: H,
          filter: wallShadow,
        }}
      >
        {[4, 3, 2, 1].map((sheet) => (
          <div
            key={sheet}
            aria-hidden
            className="absolute inset-0 border-b border-r border-[#d5ccbe] bg-[#f6f2ec]"
            style={{ transform: `translate(${sheet * 0.7 * scale}px, ${sheet * 1.1 * scale}px)` }}
          />
        ))}
        <div className="absolute inset-0">
          <Paper>{children}</Paper>
        </div>
        <WireBinding width={W} scale={scale} hanger />
        {dimensions ? (
          <>
            <div className="absolute left-0" style={{ top: -(22 * scale + 30) }}>
              <Ruler axis="x" label={dimensions.width} length={W} />
            </div>
            <div className="absolute top-0" style={{ left: W + 14 }}>
              <Ruler axis="y" label={dimensions.height} length={H} />
            </div>
          </>
        ) : null}
      </div>
    );
  } else if (ready && kind === 'poster') {
    const frame = Math.max(2, W * 0.042);
    object = (
      <div
        className="relative"
        style={{
          width: W,
          height: H,
          filter: wallShadow,
        }}
      >
        <div
          aria-hidden
          className="absolute rounded-[1px]"
          style={{
            inset: -frame,
            background:
              'repeating-linear-gradient(92deg, rgba(70,40,14,0.16) 0 1px, transparent 1px 5px, rgba(255,226,186,0.14) 5px 6px, transparent 6px 11px), linear-gradient(118deg, #c99c6b 0%, #a3774a 45%, #7f5631 100%)',
            boxShadow:
              'inset 1px 1px 0 rgba(255,232,200,0.6), inset -1px -1px 0 rgba(60,36,14,0.45)',
          }}
        />
        <div className="absolute inset-0">
          <Paper>{children}</Paper>
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            boxShadow: `inset ${frame * 0.3}px ${frame * 0.4}px ${frame * 0.5}px rgba(50,34,18,0.34)`,
            background:
              'linear-gradient(112deg, transparent 38%, rgba(255,255,255,0.14) 47%, transparent 58%)',
          }}
        />
        {dimensions ? (
          <>
            <div className="absolute left-0" style={{ top: -frame - 24 }}>
              <Ruler axis="x" label={dimensions.width} length={W} />
            </div>
            <div className="absolute top-0" style={{ left: W + frame + 10 }}>
              <Ruler axis="y" label={dimensions.height} length={H} />
            </div>
          </>
        ) : null}
      </div>
    );
  } else if (ready && stand) {
    const F = stand.h * scale;
    const D = Math.max(20, stand.d * scale);
    const lean = Math.asin(Math.min(0.6, D / 2 / F));
    const leanDeg = (lean * 180) / Math.PI;
    const pageH = H;
    const pageW = sheetMm.w * scale;
    const pageX = (W - pageW) / 2;
    object = (
      <div
        className="relative"
        style={{
          width: W,
          height: F,
          transformStyle: 'preserve-3d',
          transform: 'perspective(1400px) rotateX(-9deg) rotateY(24deg)',
        }}
      >
        <div
          aria-hidden
          className="absolute"
          style={{
            left: '-3%',
            right: '-9%',
            bottom: 0,
            height: D * 1.15,
            background:
              'linear-gradient(0deg, rgba(52,30,12,0.62) 0%, rgba(52,30,12,0.5) 70%, rgba(52,30,12,0) 100%)',
            filter: `blur(${Math.max(2, W * 0.028)}px)`,
            transform: `translateZ(${D * 0.55}px) rotateX(90deg)`,
            transformOrigin: 'bottom',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            transformOrigin: 'bottom center',
            transform: `translateZ(${-D / 2}px) rotateX(${-leanDeg}deg)`,
            background: 'linear-gradient(180deg, #f1ece4 0%, #ddd5ca 100%)',
            boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.06)',
          }}
        />
        <div
          aria-hidden
          className="absolute bottom-0"
          style={{
            left: -D / 2,
            width: D,
            height: F * Math.cos(lean),
            transform: 'rotateY(-90deg)',
            clipPath: 'polygon(50% 0, 100% 100%, 0 100%)',
            background: 'linear-gradient(90deg, #cfc6b8 0%, #e6dfd4 50%, #d8d0c3 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            transformOrigin: 'bottom center',
            transform: `translateZ(${D / 2}px) rotateX(${leanDeg}deg)`,
            transformStyle: 'preserve-3d',
          }}
        >
          <div
            className="absolute inset-0 shadow-[0_1px_0_rgba(0,0,0,0.12)]"
            style={{ background: 'linear-gradient(180deg, #fbf9f5 0%, #f4f0e9 80%, #e4ddd1 100%)' }}
          />
          <div className="absolute top-0" style={{ left: pageX, width: pageW, height: pageH }}>
            {[3, 2, 1].map((sheet) => (
              <div
                key={sheet}
                aria-hidden
                className="absolute inset-0 border-b border-r border-[#d2c9bb] bg-[#f3efe8]"
                style={{
                  transform: `translate(${sheet * 0.6 * scale}px, ${sheet * 0.9 * scale}px)`,
                }}
              />
            ))}
            <div className="absolute inset-0">
              <Paper>{children}</Paper>
            </div>
            <div className="absolute inset-x-0 top-0" style={{ transform: 'translateZ(1px)' }}>
              <WireBinding width={pageW} scale={scale} hanger={false} />
            </div>
          </div>
          {dimensions ? (
            <>
              <div className="absolute" style={{ left: pageX, top: -30 - 6 * scale }}>
                <Ruler axis="x" label={dimensions.width} length={pageW} />
              </div>
              <div className="absolute top-0" style={{ left: W + 14 }}>
                <Ruler axis="y" label={dimensions.height} length={pageH} />
              </div>
            </>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={ref}
      className={cn(
        'relative h-full w-full',
        backdrop ? 'overflow-hidden bg-[var(--surface-3)]' : 'overflow-visible',
        className,
      )}
      data-testid="calendar-scene"
      data-kind={kind}
    >
      {framed ? <RoomBackdrop kind={kind} room={framed} /> : null}
      {framed && object ? (
        <div
          className="absolute"
          style={{
            left: framed.left + framed.object.x * framed.zoom,
            top: framed.top + framed.object.y * framed.zoom,
            width: W,
            height: objectH * scale,
          }}
        >
          {object}
        </div>
      ) : null}
      {backdrop ? null : (
        <div
          className={cn(
            'absolute flex',
            kind === 'desk' ? 'items-end justify-end' : 'items-center justify-center',
          )}
          style={{
            left: spot.x,
            top: spot.y,
            width: spot.w,
            height: spot.h,
            paddingTop: kind === 'desk' ? undefined : extraTop * scale * 0.9,
            paddingBottom: stand ? stand.d * scale * 0.3 : undefined,
            paddingRight: stand
              ? Math.max(0, rulerPad - (box.w - spot.x - spot.w))
              : rulerPad * 0.7,
          }}
        >
          {object}
        </div>
      )}
    </div>
  );
}
