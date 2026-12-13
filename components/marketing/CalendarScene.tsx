'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { SizeMm } from '@/types/print';

export type SceneKind = 'wall' | 'desk' | 'poster';

export interface CalendarSceneProps {
  kind: SceneKind;
  sheetMm: SizeMm;
  standMm?: { h: number; d: number };
  referenceMm?: number;
  minFill?: number;
  backdrop?: boolean;
  dimensions?: { width: string; height: string } | null;
  className?: string;
  children: ReactNode;
}

const WIRE = 'url(#pcs-wire)';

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

function WireDefs() {
  return (
    <defs>
      <linearGradient id="pcs-wire" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#6f7178" />
        <stop offset="0.35" stopColor="#f4f5f7" />
        <stop offset="0.6" stopColor="#babcc2" />
        <stop offset="1" stopColor="#55575d" />
      </linearGradient>
    </defs>
  );
}

function WireBinding({ width, scale, hanger }: { width: number; scale: number; hanger: boolean }) {
  const pitch = Math.max(6, 8.47 * scale);
  const ringW = Math.max(2.4, 2.1 * scale);
  const ringH = Math.max(7, 5.2 * scale);
  const strokeW = Math.max(0.9, 0.55 * scale);
  const holeY = ringH * 0.62;
  const count = Math.max(4, Math.floor((width - pitch) / pitch));
  const start = (width - (count - 1) * pitch) / 2;
  const top = ringH * 0.45 + (hanger ? 11 * scale : 0);
  const cx = width / 2;
  const hangerW = Math.min(width * 0.34, 34 * scale);
  return (
    <svg
      className="pointer-events-none absolute left-0 overflow-visible"
      style={{ top: -top, width, height: top + holeY + 2 }}
      viewBox={`0 ${-top} ${width} ${top + holeY + 2}`}
      aria-hidden
    >
      <WireDefs />
      {hanger ? (
        <path
          d={`M ${cx - hangerW / 2} ${-ringH * 0.35} L ${cx} ${-top + 2} L ${cx + hangerW / 2} ${-ringH * 0.35}`}
          fill="none"
          stroke={WIRE}
          strokeWidth={strokeW * 1.2}
          strokeLinejoin="round"
        />
      ) : null}
      {Array.from({ length: count }).map((_, index) => {
        const x = start + index * pitch;
        return (
          <g key={index}>
            <rect
              x={x - ringW * 0.75}
              y={holeY - ringW * 0.32}
              width={ringW * 1.5}
              height={ringW * 0.72}
              rx={ringW * 0.36}
              fill="#2c2a2f"
              opacity={0.85}
            />
            {[-ringW * 0.42, ringW * 0.42].map((offset) => (
              <ellipse
                key={offset}
                cx={x + offset}
                cy={holeY - ringH * 0.5}
                rx={ringW * 0.38}
                ry={ringH * 0.5}
                fill="none"
                stroke={WIRE}
                strokeWidth={strokeW}
              />
            ))}
          </g>
        );
      })}
      {hanger ? (
        <rect
          x={start - pitch * 0.2}
          y={-ringH * 0.42}
          width={(count - 1) * pitch + pitch * 0.4}
          height={Math.max(1, strokeW * 0.9)}
          rx={strokeW}
          fill={WIRE}
        />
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
          background:
            'linear-gradient(118deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 38%, rgba(0,0,0,0) 62%, rgba(40,30,20,0.08) 100%)',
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
          'absolute border-[#7a6f86]',
          horizontal
            ? 'inset-x-0 top-1/2 h-2.5 -translate-y-1/2 border-x-2'
            : 'inset-y-0 left-1/2 w-2.5 -translate-x-1/2 border-y-2',
        )}
      />
      <span
        className={cn(
          'absolute bg-[#7a6f86]',
          horizontal ? 'inset-x-0 top-1/2 h-px' : 'inset-y-0 left-1/2 w-px',
        )}
      />
      <span
        className="relative whitespace-nowrap rounded-full bg-white/95 px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#3b3346] shadow-sm ring-1 ring-black/5"
        style={horizontal ? undefined : { writingMode: 'vertical-rl', padding: '8px 2px' }}
      >
        {label}
      </span>
    </div>
  );
}

function Backdrop({ kind }: { kind: SceneKind }) {
  if (kind === 'desk') {
    return (
      <div aria-hidden className="absolute inset-0">
        <div
          className="absolute inset-x-0 top-0 h-[64%]"
          style={{
            background:
              'radial-gradient(120% 90% at 25% 10%, #fbf7f1 0%, #efe6da 55%, #e2d5c4 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(112deg, transparent 30%, rgba(255,255,255,0.45) 42%, transparent 56%)',
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-[36%]"
          style={{
            background:
              'repeating-linear-gradient(176deg, rgba(90,55,25,0.07) 0 2px, transparent 2px 9px), linear-gradient(180deg, #d2ab7f 0%, #c39563 45%, #b08254 100%)',
          }}
        />
        <div className="absolute inset-x-0 top-[64%] h-[3px] bg-[#e4c49d]" />
      </div>
    );
  }
  return (
    <div aria-hidden className="absolute inset-0">
      <div
        className="absolute inset-0"
        style={{
          background:
            kind === 'poster'
              ? 'radial-gradient(120% 100% at 30% 15%, #f6f3ee 0%, #e7e1d8 60%, #d9d1c5 100%)'
              : 'radial-gradient(120% 100% at 30% 15%, #fdf9f3 0%, #f0e7dc 60%, #e4d8c8 100%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(115deg, transparent 22%, rgba(255,255,255,0.5) 34%, transparent 48%), linear-gradient(115deg, transparent 52%, rgba(255,255,255,0.3) 60%, transparent 70%)',
        }}
      />
      <div className="absolute inset-x-0 bottom-0 h-[7%] bg-gradient-to-b from-[#e9dfd2] to-[#dccfbe]" />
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
  const stand = kind === 'desk' ? (standMm ?? { h: sheetMm.h + 25, d: 90 }) : null;
  const objectW = sheetMm.w;
  const objectH = stand ? stand.h : sheetMm.h;
  const extraTop = kind === 'wall' ? 22 : kind === 'poster' ? 70 : 12;
  const rulerPad = dimensions ? 46 : 0;
  const availW = Math.max(0, box.w * 0.78 - rulerPad);
  const availH = Math.max(0, box.h * (kind === 'desk' ? 0.7 : 0.76) - rulerPad);
  const fitScale = Math.min(availW / objectW, availH / (objectH + extraTop));
  const reference = referenceMm ?? Math.max(objectW, objectH);
  const relScale = Math.min(availW, availH) / reference;
  const minScale = Math.min(availW / objectW, availH / (objectH + extraTop)) * minFill || 0;
  const scale = Math.max(0, Math.min(fitScale, Math.max(relScale, minScale)));
  const W = objectW * scale;
  const H = sheetMm.h * scale;
  const ready = box.w > 0 && scale > 0;

  let object: ReactNode = null;
  if (ready && kind === 'wall') {
    object = (
      <div
        className="relative"
        style={{
          width: W,
          height: H,
          transform: 'perspective(1600px) rotateY(-9deg) rotateX(2deg)',
          filter:
            'drop-shadow(0 22px 26px rgba(60,40,20,0.22)) drop-shadow(0 4px 6px rgba(60,40,20,0.18))',
        }}
      >
        <div
          className="absolute inset-x-0 bg-[#f3efe9]"
          style={{ top: 3, bottom: -3, left: 1, right: -1 }}
        />
        <div
          className="absolute inset-x-0 bg-[#ebe5dc]"
          style={{ top: 5, bottom: -6, left: 2, right: -2 }}
        />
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
    const rail = Math.max(6, H * 0.028);
    object = (
      <div
        className="relative"
        style={{
          width: W,
          height: H,
          transform: 'perspective(1800px) rotateY(-7deg)',
          filter:
            'drop-shadow(0 24px 28px rgba(50,40,30,0.24)) drop-shadow(0 3px 5px rgba(50,40,30,0.16))',
        }}
      >
        <svg
          aria-hidden
          className="absolute left-0 overflow-visible"
          style={{ top: -H * 0.12, width: W, height: H * 0.12 }}
          viewBox={`0 0 ${W} ${H * 0.12}`}
        >
          <path
            d={`M ${W * 0.06} ${H * 0.12} L ${W / 2} 2 L ${W * 0.94} ${H * 0.12}`}
            fill="none"
            stroke="#5b4a3a"
            strokeWidth={1.2}
          />
          <circle cx={W / 2} cy={2} r={2.4} fill="#8c7b68" />
        </svg>
        <div className="absolute inset-0">
          <Paper>{children}</Paper>
        </div>
        {[0, 1].map((edge) => (
          <div
            key={edge}
            aria-hidden
            className="absolute rounded-[2px]"
            style={{
              left: -W * 0.025,
              width: W * 1.05,
              height: rail,
              top: edge === 0 ? -rail * 0.55 : H - rail * 0.45,
              background: 'linear-gradient(180deg, #c99a68 0%, #a8774a 55%, #8a5f37 100%)',
              boxShadow: '0 2px 3px rgba(60,35,15,0.35)',
            }}
          />
        ))}
        {dimensions ? (
          <>
            <div className="absolute left-0" style={{ top: -H * 0.12 - 26 }}>
              <Ruler axis="x" label={dimensions.width} length={W} />
            </div>
            <div className="absolute top-0" style={{ left: W * 1.04 + 14 }}>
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
    object = (
      <div
        className="relative"
        style={{
          width: W,
          height: F,
          transformStyle: 'preserve-3d',
          transform: 'perspective(1400px) rotateX(-6deg) rotateY(-24deg)',
        }}
      >
        <div
          aria-hidden
          className="absolute"
          style={{
            left: '-6%',
            right: '-10%',
            bottom: -D * 0.18,
            height: D * 0.5,
            background: 'radial-gradient(closest-side, rgba(60,35,15,0.38), rgba(60,35,15,0))',
            transform: `translateZ(0px) rotateX(90deg)`,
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
          className="absolute inset-0"
          style={{
            transformOrigin: 'bottom center',
            transform: `translateZ(${D / 2}px) rotateX(${leanDeg}deg)`,
            transformStyle: 'preserve-3d',
          }}
        >
          <div className="absolute inset-0 bg-[#f7f4ef] shadow-[0_1px_0_rgba(0,0,0,0.08)]" />
          <div className="absolute inset-x-0 top-0" style={{ height: pageH }}>
            <div
              className="absolute inset-0 bg-[#eee9e1]"
              style={{ transform: 'translate(1px, 2px)' }}
            />
            <div className="absolute inset-0">
              <Paper>{children}</Paper>
            </div>
            <WireBinding width={W} scale={scale} hanger={false} />
          </div>
          {dimensions ? (
            <>
              <div className="absolute left-0" style={{ top: -30 - 6 * scale }}>
                <Ruler axis="x" label={dimensions.width} length={W} />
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
        backdrop ? 'overflow-hidden' : 'overflow-visible',
        className,
      )}
      data-testid="calendar-scene"
      data-kind={kind}
    >
      {backdrop ? <Backdrop kind={kind} /> : null}
      <div
        className={cn(
          'absolute inset-0 flex justify-center',
          kind === 'desk' ? 'items-end pb-[11%]' : 'items-center',
        )}
        style={kind === 'desk' ? undefined : { paddingTop: extraTop * scale * 0.9 }}
      >
        {object}
      </div>
    </div>
  );
}
