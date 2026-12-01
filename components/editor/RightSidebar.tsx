'use client';

import type { ObjNode, Page } from '@/types';
import type { PrintProfile } from '@/types/print';
import { useT } from '@/components/ui/I18nProvider';
import { Trash2, Copy, ArrowUp, ArrowDown, Lock, Unlock } from 'lucide-react';

export interface RightSidebarProps {
  page: Page | null;
  profile: PrintProfile;
  selected: ObjNode[];
  onChange: (id: string, patch: Partial<ObjNode>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onBringFront: () => void;
  onSendBack: () => void;
  onToggleLock: (id: string, locked: boolean) => void;
}

function NumberField({
  label,
  value,
  min,
  step = 0.5,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  step?: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="pcs-label">{label}</span>
      <input
        className="pcs-input"
        type="number"
        value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
        min={min}
        step={step}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

export function RightSidebar({
  page,
  profile,
  selected,
  onChange,
  onDelete,
  onDuplicate,
  onBringFront,
  onSendBack,
  onToggleLock,
}: RightSidebarProps) {
  const { t } = useT();
  const node = selected.length === 1 ? selected[0]! : null;

  return (
    <aside className="pcs-no-print flex w-72 shrink-0 flex-col gap-3 overflow-y-auto border-l border-[var(--border)] bg-[var(--surface)] p-3">
      <h2 className="pcs-label">{t('editor.properties')}</h2>

      {!node ? (
        <div className="space-y-2 text-xs text-[var(--muted)]">
          <p>
            {selected.length === 0
              ? t('editor.noSelection')
              : t('editor.multipleSelection', { count: selected.length })}
          </p>
          <dl className="grid grid-cols-2 gap-1">
            <dt>{t('print.trimSize')}</dt>
            <dd>
              {profile.pageTrimMm.w}×{profile.pageTrimMm.h} {t('common.mm')}
            </dd>
            <dt>{t('print.bleed')}</dt>
            <dd>
              {profile.bleedMm} {t('common.mm')}
            </dd>
            <dt>{t('print.safe')}</dt>
            <dd>
              {profile.safeMm} {t('common.mm')}
            </dd>
            {profile.bindingEdgeMm ? (
              <>
                <dt>{t('print.binding')}</dt>
                <dd>
                  {profile.bindingEdgeMm} {t('common.mm')}
                </dd>
              </>
            ) : null}
            <dt>{t('editor.objects')}</dt>
            <dd>{page ? page.objects.length : 0}</dd>
          </dl>
          {selected.length > 1 ? (
            <div className="flex gap-1 pt-2">
              <button type="button" className="pcs-btn flex-1" onClick={onDuplicate}>
                <Copy size={14} /> {t('common.duplicate')}
              </button>
              <button type="button" className="pcs-btn pcs-btn--danger flex-1" onClick={onDelete}>
                <Trash2 size={14} /> {t('common.delete')}
              </button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">
              {t(
                `editor.${node.kind === 'calendar' ? 'calendar' : node.kind === 'photo' ? 'photo' : node.kind === 'text' ? 'text' : node.kind === 'birthday' ? 'birthday' : 'shape'}`,
              )}
            </span>
            <button
              type="button"
              className="pcs-btn pcs-btn--ghost pcs-btn--icon"
              onClick={() => onToggleLock(node.id, !node.locked)}
              aria-label={node.locked ? t('editor.unlock') : t('editor.lock')}
            >
              {node.locked ? <Lock size={15} /> : <Unlock size={15} />}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <NumberField
              label={t('editor.position') + ' X'}
              value={node.transform.x}
              onChange={(x) => onChange(node.id, { transform: { ...node.transform, x } })}
            />
            <NumberField
              label="Y"
              value={node.transform.y}
              onChange={(y) => onChange(node.id, { transform: { ...node.transform, y } })}
            />
            <NumberField
              label={t('editor.size') + ' W'}
              value={node.transform.w}
              min={2}
              onChange={(w) =>
                onChange(node.id, { transform: { ...node.transform, w: Math.max(2, w) } })
              }
            />
            <NumberField
              label="H"
              value={node.transform.h}
              min={2}
              onChange={(h) =>
                onChange(node.id, { transform: { ...node.transform, h: Math.max(2, h) } })
              }
            />
            <NumberField
              label={t('editor.rotation')}
              value={node.transform.rotation}
              step={1}
              onChange={(rotation) =>
                onChange(node.id, { transform: { ...node.transform, rotation } })
              }
            />
            <NumberField
              label={t('editor.opacity')}
              value={Math.round(node.opacity * 100)}
              min={0}
              step={5}
              onChange={(value) =>
                onChange(node.id, { opacity: Math.min(1, Math.max(0, value / 100)) })
              }
            />
          </div>

          {node.kind === 'text' ? (
            <div className="space-y-2">
              <label className="block">
                <span className="pcs-label">{t('editor.text')}</span>
                <textarea
                  className="pcs-input min-h-16"
                  value={node.text}
                  onChange={(event) => onChange(node.id, { text: event.target.value })}
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label={t('editor.fontSize')}
                  value={node.fontSizePt}
                  min={4}
                  step={1}
                  onChange={(fontSizePt) => onChange(node.id, { fontSizePt })}
                />
                <label className="block">
                  <span className="pcs-label">{t('editor.color')}</span>
                  <input
                    type="color"
                    className="pcs-input h-9 p-1"
                    value={node.color}
                    onChange={(event) => onChange(node.id, { color: event.target.value })}
                  />
                </label>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  className={`pcs-btn flex-1 ${node.bold ? 'pcs-btn--primary' : ''}`}
                  onClick={() => onChange(node.id, { bold: !node.bold })}
                >
                  B
                </button>
                <button
                  type="button"
                  className={`pcs-btn flex-1 ${node.italic ? 'pcs-btn--primary' : ''}`}
                  onClick={() => onChange(node.id, { italic: !node.italic })}
                >
                  <em>I</em>
                </button>
              </div>
            </div>
          ) : null}

          {node.kind === 'photo' ? (
            <div className="space-y-2">
              <label className="block">
                <span className="pcs-label">{t('editor.photoCropMode')}</span>
                <select
                  className="pcs-input"
                  value={node.crop}
                  onChange={(event) =>
                    onChange(node.id, {
                      crop: event.target.value as 'cover' | 'contain' | 'stretch',
                    })
                  }
                >
                  <option value="cover">{t('editor.fill')}</option>
                  <option value="contain">{t('editor.fit')}</option>
                  <option value="stretch">{t('editor.stretch')}</option>
                </select>
              </label>
              <NumberField
                label={t('editor.photoZoom')}
                value={node.zoom}
                min={0.2}
                step={0.1}
                onChange={(zoom) => onChange(node.id, { zoom })}
              />
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="Pan X"
                  value={node.panX}
                  step={0.05}
                  onChange={(panX) => onChange(node.id, { panX })}
                />
                <NumberField
                  label="Pan Y"
                  value={node.panY}
                  step={0.05}
                  onChange={(panY) => onChange(node.id, { panY })}
                />
              </div>
              <NumberField
                label={t('editor.borderWidth')}
                value={node.border?.widthMm ?? 0}
                min={0}
                onChange={(widthMm) =>
                  onChange(node.id, {
                    border: {
                      widthMm,
                      color: node.border?.color ?? '#111827',
                      radiusMm: node.border?.radiusMm ?? 0,
                    },
                  })
                }
              />
            </div>
          ) : null}

          {node.kind === 'calendar' ? (
            <div className="space-y-2">
              <label className="block">
                <span className="pcs-label">{t('editor.calendarBlock')}</span>
                <select
                  className="pcs-input"
                  value={node.layout}
                  onChange={(event) =>
                    onChange(node.id, { layout: event.target.value as 'month' | 'year' })
                  }
                >
                  <option value="month">{t('editor.layoutMonth')}</option>
                  <option value="year">{t('editor.layoutYear')}</option>
                </select>
              </label>
              <NumberField
                label={t('editor.cellPadding')}
                value={node.cellPaddingMm}
                min={0}
                step={0.5}
                onChange={(cellPaddingMm) => onChange(node.id, { cellPaddingMm })}
              />
              <NumberField
                label={t('editor.daySize')}
                value={node.daySizePt}
                min={4}
                step={1}
                onChange={(daySizePt) => onChange(node.id, { daySizePt })}
              />
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={node.showGridLines}
                  onChange={(event) => onChange(node.id, { showGridLines: event.target.checked })}
                />
                {t('editor.gridLines')}
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={node.highlightToday}
                  onChange={(event) => onChange(node.id, { highlightToday: event.target.checked })}
                />
                {t('editor.highlightToday')}
              </label>
            </div>
          ) : null}

          {node.kind === 'birthday' ? (
            <div className="space-y-2">
              <label className="block">
                <span className="pcs-label">{t('events.person')}</span>
                <input
                  className="pcs-input"
                  value={node.person}
                  onChange={(event) => onChange(node.id, { person: event.target.value })}
                />
              </label>
              <label className="block">
                <span className="pcs-label">{t('events.label')}</span>
                <input
                  className="pcs-input"
                  value={node.dayLabel}
                  onChange={(event) => onChange(node.id, { dayLabel: event.target.value })}
                />
              </label>
              <NumberField
                label={t('editor.fontSize')}
                value={node.fontSizePt}
                min={4}
                step={1}
                onChange={(fontSizePt) => onChange(node.id, { fontSizePt })}
              />
            </div>
          ) : null}

          {node.kind === 'qr' ? (
            <label className="block">
              <span className="pcs-label">{t('editor.qrValue')}</span>
              <input
                className="pcs-input"
                value={node.value}
                onChange={(event) => onChange(node.id, { value: event.target.value })}
              />
            </label>
          ) : null}

          <div className="grid grid-cols-2 gap-1 border-t border-[var(--border)] pt-2">
            <button type="button" className="pcs-btn text-xs" onClick={onBringFront}>
              <ArrowUp size={13} /> {t('editor.bringFront')}
            </button>
            <button type="button" className="pcs-btn text-xs" onClick={onSendBack}>
              <ArrowDown size={13} /> {t('editor.sendBack')}
            </button>
            <button type="button" className="pcs-btn text-xs" onClick={onDuplicate}>
              <Copy size={13} /> {t('common.duplicate')}
            </button>
            <button type="button" className="pcs-btn pcs-btn--danger text-xs" onClick={onDelete}>
              <Trash2 size={13} /> {t('common.delete')}
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
