import type { ReactNode } from 'react';
import type { MockupKind, PrintFamily } from '@/types/print';

interface MockupSvgProps {
  kind: MockupKind;
  family: PrintFamily;
  className?: string;
  /** Accessible label; when omitted the SVG is hidden from assistive tech. */
  title?: string;
}

const FAMILY_PALETTE: Record<PrintFamily, string> = {
  flip: '#512dcb',
  desk: '#ff6b4a',
  poster: '#12b76a',
};

function Frame({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 160 120"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      className="h-full w-full"
      preserveAspectRatio="xMidYMid meet"
      fill="none"
    >
      {title ? <title>{title}</title> : null}
      {children}
    </svg>
  );
}

export function MockupSvg({ kind, family, className, title }: MockupSvgProps) {
  const accent = FAMILY_PALETTE[family];
  const body = (
    <g stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      {renderKind(kind, accent)}
    </g>
  );
  return (
    <div className={className}>
      <Frame title={title}>{body}</Frame>
    </div>
  );
}

function renderKind(kind: MockupKind, accent: string) {
  switch (kind) {
    case 'wall-rigel':
      return (
        <>
          <line x1="46" y1="18" x2="114" y2="18" />
          <path d="M52 18h56v78H52z" fill={accent} fillOpacity={0.12} />
          <path
            d="M52 46c10-8 20 6 30-2s14 2 26-4v8H52z"
            fill={accent}
            fillOpacity={0.45}
            stroke="none"
          />
          <line x1="62" y1="66" x2="98" y2="66" />
          <line x1="62" y1="76" x2="90" y2="76" />
          <line x1="62" y1="86" x2="94" y2="86" />
          <circle cx="60" cy="27" r="2" />
          <circle cx="100" cy="27" r="2" />
        </>
      );
    case 'wire-desk':
      return (
        <>
          <path d="M46 98h68l-6-16H52z" fill={accent} fillOpacity={0.18} />
          <rect x="50" y="30" width="60" height="52" rx="3" fill={accent} fillOpacity={0.12} />
          <path d="M60 26a20 8 0 0 0 40 0" />
          <circle cx="80" cy="26" r="2" />
          <line x1="58" y1="48" x2="102" y2="48" />
          <line x1="58" y1="58" x2="94" y2="58" />
          <line x1="58" y1="68" x2="98" y2="68" />
        </>
      );
    case 'base-ribbon':
      return (
        <>
          <path d="M50 96l16-34h28l16 34z" fill={accent} fillOpacity={0.18} />
          <path d="M58 82c8-6 14 2 22-2s14 0 22-2" strokeWidth={1} />
          <rect x="66" y="46" width="28" height="16" rx="2" fill={accent} fillOpacity={0.35} />
          <line x1="80" y1="46" x2="80" y2="34" />
          <circle cx="80" cy="32" r="2.5" fill="currentColor" />
        </>
      );
    case 'folded-tetra':
      return (
        <>
          <path d="M80 28l30 54H50z" fill={accent} fillOpacity={0.14} />
          <path d="M80 28v54" strokeOpacity={0.5} />
          <path d="M66 50h28" strokeWidth={1} strokeOpacity={0.6} />
          <path d="M60 66h40" strokeWidth={1} strokeOpacity={0.6} />
          <circle cx="80" cy="40" r="3" fill={accent} stroke="none" />
        </>
      );
    case 'tent-house':
      return (
        <>
          <path d="M38 96l42-58 42 58z" fill={accent} fillOpacity={0.14} />
          <path d="M58 96l22-30 22 30" fillOpacity={0} strokeOpacity={0.6} />
          <line x1="80" y1="38" x2="80" y2="96" strokeOpacity={0.5} />
          <line x1="66" y1="72" x2="94" y2="72" strokeWidth={1} strokeOpacity={0.6} />
        </>
      );
    case 'pad-stand':
      return (
        <>
          <path d="M52 34h56v46H52z" fill={accent} fillOpacity={0.12} />
          <path d="M44 92l12-12h48l12 12z" fill={accent} fillOpacity={0.22} />
          <path d="M68 34V22h24v12" strokeOpacity={0.7} />
          <line x1="62" y1="50" x2="98" y2="50" />
          <line x1="62" y1="62" x2="90" y2="62" />
          <line x1="62" y1="72" x2="94" y2="72" />
        </>
      );
    case 'poster':
      return (
        <>
          <rect x="56" y="18" width="48" height="84" rx="2" fill={accent} fillOpacity={0.12} />
          <text
            x="80"
            y="36"
            textAnchor="middle"
            fontSize="11"
            fontWeight="700"
            fill="currentColor"
            stroke="none"
          >
            2027
          </text>
          {[0, 1, 2, 3].map((row) =>
            [0, 1, 2].map((col) => (
              <rect
                key={`${row}-${col}`}
                x={62 + col * 13}
                y={44 + row * 13}
                width="10"
                height="10"
                rx="1"
                fill={accent}
                fillOpacity={0.28}
                stroke="none"
              />
            )),
          )}
        </>
      );
    case 'eyelets':
      return (
        <>
          <line x1="52" y1="20" x2="108" y2="20" strokeOpacity={0.6} />
          <path d="M56 24h48v78H56z" fill={accent} fillOpacity={0.12} />
          <circle cx="66" cy="30" r="2.5" />
          <circle cx="94" cy="30" r="2.5" />
          <line x1="66" y1="52" x2="94" y2="52" />
          <line x1="66" y1="64" x2="86" y2="64" />
          <line x1="66" y1="76" x2="90" y2="76" />
        </>
      );
    default:
      return <rect x="52" y="30" width="56" height="60" rx="3" fill={accent} fillOpacity={0.15} />;
  }
}
