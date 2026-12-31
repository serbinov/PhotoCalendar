'use client';

import { useRef, useState, type ReactNode } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  CalendarDays,
  ChevronDown,
  Italic,
  Underline,
  X,
  Pencil,
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  Crop,
  Eye,
  EyeOff,
  Images,
  Trash2,
  RotateCcw,
  ImageUp,
} from 'lucide-react';
import type {
  CalendarNode,
  DecorativeNode,
  EmojiNode,
  ObjNode,
  ObjectEdit,
  ObjectTransform,
  PhotoNode,
  ProjectDoc,
  TableNode,
  TextNode,
} from '@/types';
import { useT } from '@/components/ui/I18nProvider';
import { cn } from '@/lib/utils';
import { PanelSection } from './PanelSection';
import { PhotoModeControl, type PhotoMode } from './PhotoModeControl';
import { getProfile } from '@/core/print/printProfiles';
import { EDITOR_FONTS as FONTS } from './editorFonts';
import { objectLabelKey } from '@/core/editor/objectLabels';
import { monthName, monthNameCapitalized } from '@/lib/dateFormat';
import { applyColorToRange, selectionColor, shiftRuns } from '@/core/editor/textRuns';
import {
  BOTANY_SHAPES,
  HOLIDAY_SHAPES,
  BRUSH_SHAPES,
  FIGURE_SHAPES,
  LABEL_SHAPES,
  MARKER_SHAPES,
} from '@/core/editor/drawnShapes';
import { layerMove, layerOrder, type LayerStep } from '@/core/editor/layerOrder';
import { hasSharedLook, isMonthPage } from '@/core/editor/monthSync';
import { clampNodeTransform, objectType } from '@/core/editor/objectRules';

const FIELD =
  'min-h-10 w-full rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)]';

function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = Number.isFinite(value) ? String(Math.round(value * 100) / 100) : '0';
  return (
    <label className="block">
      <span className="pcs-label">{label}</span>
      <span className="relative block">
        <input
          type="number"
          value={draft ?? shown}
          min={min}
          max={max}
          step={step}
          aria-label={suffix ? `${label}, ${suffix}` : label}
          onChange={(event) => {
            const raw = event.target.value;
            setDraft(raw);
            if (!raw.trim()) return;
            const next = Number(raw);
            if (!Number.isFinite(next)) return;
            onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, next)));
          }}
          onBlur={() => setDraft(null)}
          className={cn(FIELD, suffix && 'pr-9')}
        />
        {suffix ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-[11px] text-[var(--muted)]"
          >
            {suffix}
          </span>
        ) : null}
      </span>
    </label>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 text-sm">
      <span>{label}</span>
      <input
        type="color"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-9 w-11 cursor-pointer rounded-[var(--radius)] border border-[var(--border)] bg-transparent p-0.5"
      />
    </label>
  );
}

function CheckField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="accent-[var(--primary)]"
      />
      {label}
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="pcs-label">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={FIELD}
      >
        {children}
      </select>
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <PanelSection title={title}>{children}</PanelSection>;
}

function ToggleButton({
  label,
  pressed,
  onClick,
  children,
}: {
  label: string;
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 w-8 items-center justify-center rounded-lg transition',
        pressed
          ? 'bg-[var(--primary)]/15 text-[var(--primary)]'
          : 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
      )}
    >
      {children}
    </button>
  );
}

function HeaderAction({
  label,
  onClick,
  danger,
  testId,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        'inline-flex size-9 shrink-0 items-center justify-center rounded-full transition hover:bg-[var(--surface-2)] pointer-coarse:size-11',
        danger ? 'text-[var(--danger)]' : 'text-[var(--muted)] hover:text-[var(--text)]',
      )}
    >
      {children}
    </button>
  );
}

export interface ObjectInspectorProps {
  doc: ProjectDoc;
  pageIndex: number;
  selectedIndex: number | null;
  selection: { start: number; end: number };
  onSelectionChange: (range: { start: number; end: number }) => void;
  onEditText?: (index: number | null) => void;
  onEditPhoto?: (index: number) => void;
  onPhotoMode?: (index: number, mode: PhotoMode) => void;
  onPlacePhoto?: (index: number, photoId: string) => void;
  onPhotoLookToAll?: (index: number) => void;
  onSelect?: (index: number) => void;
  onDuplicate?: (index: number) => void;
  onAllMonths?: (index: number, everywhere: boolean) => void;
  onLayer?: (index: number, step: LayerStep) => void;
  onPatch: (
    pageIndex: number,
    objectIndex: number,
    node: ObjNode,
    edit: ObjectEdit,
    custom: boolean,
  ) => void;
  onDelete: (pageIndex: number, objectIndex: number, node: ObjNode, custom: boolean) => void;
  calendarDesign?: ReactNode;
  badgeDesign?: ReactNode;
  emptyContent?: ReactNode;
  emptyTitle?: string;
  emptySubtitle?: string;
  onClose?: () => void;
  /** Closes the whole panel on a phone. */
  closePanel?: ReactNode;
  onReplacePhoto?: () => void;
  onResetEdits?: () => void;
  onEditYear?: () => void;
}

export function ObjectInspector({
  doc,
  pageIndex,
  selectedIndex,
  selection,
  onSelectionChange,
  onEditText,
  onEditPhoto,
  onPhotoMode,
  onPlacePhoto,
  onPhotoLookToAll,
  onSelect,
  onDuplicate,
  onAllMonths,
  onLayer,
  onPatch,
  onDelete,
  calendarDesign,
  badgeDesign,
  emptyContent,
  emptyTitle,
  emptySubtitle,
  onClose,
  closePanel,
  onReplacePhoto,
  onResetEdits,
  onEditYear,
}: ObjectInspectorProps) {
  const { t, locale } = useT();
  const page = doc.pages[pageIndex];
  const profile = getProfile(doc.printProfileId);
  const component = profile.components.find((item) => item.kind === page?.components.kind);
  const pageSize = component?.trimMm ?? profile.pageTrimMm;
  const objects = page?.objects ?? [];
  const node = selectedIndex !== null ? objects[selectedIndex] : undefined;
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [selectionColorValue, setSelectionColorValue] = useState('#ef4444');
  const range = selection;
  const setRange = onSelectionChange;
  const customIds = new Set(
    Object.values(doc.meta.customObjects ?? {})
      .flat()
      .map((item) => item.id),
  );

  const monthNames = Array.from({ length: 12 }, (_, month) => monthName(month, locale));
  const labelFor = (item: ObjNode): string => {
    const known = page ? objectLabelKey(item, page, monthNames) : null;
    const type = known
      ? t(`objectEditor.label.${known}`)
      : t(`objectEditor.type.${objectType(item)}`);
    const name = item.name?.trim();
    if (!name || /^[a-z0-9_-]+$/.test(name)) return type;
    return `${type} — ${name}`;
  };

  if (!page) return null;

  const patch = (edit: ObjectEdit, target: ObjNode = node!) => {
    if (!target) return;
    onPatch(pageIndex, selectedIndex!, target, edit, customIds.has(target.id));
  };

  const isBadge = Boolean(
    badgeDesign && node && node.name?.startsWith('month-badge-') && !customIds.has(node.id),
  );
  const hiddenCount = page.objects.filter((item) => item.visible === false).length;

  const patchTransform = (key: keyof ObjectTransform, value: number) => {
    if (!node) return;
    patch({
      transform: clampNodeTransform(
        { ...node, transform: { ...node.transform, [key]: value } },
        pageSize,
      ),
    });
  };

  return (
    <div data-testid="properties" className="min-w-0">
      <header
        data-testid={node ? 'object-actions' : 'document-header'}
        className="sticky top-0 z-10 flex min-h-16 items-center gap-0.5 bg-[var(--surface)] px-3 pb-1 pt-3 xl:px-4 xl:pt-4"
      >
        <div className="mr-auto min-w-0">
          <p className="text-[0.8125rem] text-[var(--muted)]">
            {node ? t('create.propertiesObject') : emptySubtitle}
          </p>
          <h2
            className={cn(
              'pcs-display leading-tight',
              node ? 'text-[1.125rem]' : 'text-[1.375rem]',
            )}
          >
            {node ? labelFor(node) : emptyTitle}
          </h2>
        </div>
        {node ? (
          <>
            {node.kind === 'photo' && onReplacePhoto && !customIds.has(node.id) ? (
              <HeaderAction label={t('objectEditor.replacePhoto')} onClick={onReplacePhoto}>
                <ImageUp size={16} />
              </HeaderAction>
            ) : null}
            {onResetEdits ? (
              <HeaderAction
                label={t('create.resetHere')}
                testId="page-edited"
                onClick={onResetEdits}
              >
                <RotateCcw size={16} />
              </HeaderAction>
            ) : null}
            {node.kind === 'calendar' && !customIds.has(node.id) ? null : (
              <HeaderAction
                label={t('objectEditor.delete')}
                danger
                onClick={() => onDelete(pageIndex, selectedIndex!, node, customIds.has(node.id))}
              >
                <Trash2 size={16} />
              </HeaderAction>
            )}
            {onClose ? (
              <span className="flex max-lg:hidden">
                <HeaderAction label={t('objectEditor.clearSelection')} onClick={onClose}>
                  <X size={16} />
                </HeaderAction>
              </span>
            ) : null}
          </>
        ) : null}
        {closePanel}
      </header>

      {node ? (
        <>
          <div
            data-testid="object-arrange"
            className="mx-3 mb-3 grid grid-cols-3 gap-1 rounded-[var(--radius-lg)] bg-[var(--surface-2)] p-1 xl:mx-4"
          >
            <ArrangeButton
              label={t('objectEditor.duplicate')}
              onClick={() => onDuplicate?.(selectedIndex!)}
            >
              <Copy size={16} />
            </ArrangeButton>
            <ArrangeButton
              label={t('objectEditor.layerUp')}
              hint={t('objectEditor.layerUpHint')}
              disabled={!layerMove(page.objects, selectedIndex!, 1).length}
              onClick={() => onLayer?.(selectedIndex!, 1)}
            >
              <ArrowUpToLine size={16} />
            </ArrangeButton>
            <ArrangeButton
              label={t('objectEditor.layerDown')}
              hint={t('objectEditor.layerDownHint')}
              disabled={!layerMove(page.objects, selectedIndex!, -1).length}
              onClick={() => onLayer?.(selectedIndex!, -1)}
            >
              <ArrowDownToLine size={16} />
            </ArrangeButton>
          </div>
          {isMonthPage(page) && customIds.has(node.id) && onAllMonths ? (
            <div className="px-3 pb-3 xl:px-4">
              <CheckField
                label={t('objectEditor.onAllMonths')}
                checked={Boolean(node.monthGroup)}
                onChange={(checked) => onAllMonths(selectedIndex!, checked)}
              />
            </div>
          ) : null}
          {isMonthPage(page) && !customIds.has(node.id) && node.kind !== 'background' ? (
            <p
              data-testid="shared-placement"
              className="px-3 pb-2 text-xs leading-snug text-[var(--muted)] xl:px-4"
            >
              {t(
                hasSharedLook(node)
                  ? node.kind === 'text'
                    ? 'objectEditor.sharedTextHint'
                    : 'objectEditor.sharedLookHint'
                  : 'objectEditor.sharedPlacementHint',
              )}
            </p>
          ) : null}
          {node.kind === 'photo' ? (
            <PhotoSection
              node={node}
              photos={doc.photos}
              patch={patch}
              onEditPhoto={() => {
                if (selectedIndex !== null) onEditPhoto?.(selectedIndex);
              }}
              onMode={(mode) => {
                if (selectedIndex !== null) onPhotoMode?.(selectedIndex, mode);
              }}
              onPlace={(photoId) => {
                if (selectedIndex !== null) onPlacePhoto?.(selectedIndex, photoId);
              }}
              onLookToAll={
                onPhotoLookToAll && selectedIndex !== null && !customIds.has(node.id)
                  ? () => onPhotoLookToAll(selectedIndex)
                  : undefined
              }
            />
          ) : null}

          {node.kind === 'text' ? (
            <TextSection
              key={String(selectedIndex)}
              node={node}
              textRef={textRef}
              range={range}
              setRange={setRange}
              selectionColorValue={selectionColorValue}
              setSelectionColorValue={setSelectionColorValue}
              patch={patch}
              onEditOnCanvas={() => {
                if (selectedIndex !== null) onEditText?.(selectedIndex);
              }}
              onEditYear={
                onEditYear &&
                !customIds.has(node.id) &&
                objectLabelKey(node, page, monthNames) === 'year'
                  ? onEditYear
                  : undefined
              }
            />
          ) : null}

          {node.kind === 'calendar' ? (
            customIds.has(node.id) || !calendarDesign ? (
              <CalendarSection node={node} patch={patch} />
            ) : (
              <PanelSection title={t('create.panelMonthsLook')} testId="calendar-look">
                <p className="text-xs leading-snug text-[var(--muted)]">
                  {t('objectEditor.calendarLookHint')}
                </p>
                <div className="space-y-4">{calendarDesign}</div>
              </PanelSection>
            )
          ) : null}
          {node.kind === 'table' ? <TableSection node={node} patch={patch} /> : null}
          {isBadge ? (
            <PanelSection title={t('create.panelBadge')} testId="badge-look">
              <div className="space-y-4">{badgeDesign}</div>
            </PanelSection>
          ) : node.kind === 'decor' ? (
            <ShapeSection node={node} patch={patch} />
          ) : null}
          {node.kind === 'emoji' ? <EmojiSection node={node} patch={patch} /> : null}
          <PanelSection
            title={t('objectEditor.placement')}
            testId="object-geometry"
            defaultOpen={node.kind === 'table'}
          >
            <div className="space-y-2">
              {isBadge ? null : (
                <input
                  value={node.name ?? ''}
                  onChange={(event) => patch({ patch: { name: event.target.value } })}
                  placeholder={t('objectEditor.name')}
                  aria-label={t('objectEditor.name')}
                  className={FIELD}
                />
              )}
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label={t('objectEditor.x')}
                  value={node.transform.x}
                  step={0.5}
                  suffix={t('common.mm')}
                  onChange={(value) => patchTransform('x', value)}
                />
                <NumberField
                  label={t('objectEditor.y')}
                  value={node.transform.y}
                  step={0.5}
                  suffix={t('common.mm')}
                  onChange={(value) => patchTransform('y', value)}
                />
                <NumberField
                  label={t('objectEditor.w')}
                  value={node.transform.w}
                  min={0.1}
                  step={0.5}
                  suffix={t('common.mm')}
                  onChange={(value) => patchTransform('w', value)}
                />
                <NumberField
                  label={t('objectEditor.h')}
                  value={node.transform.h}
                  min={0.1}
                  step={0.5}
                  suffix={t('common.mm')}
                  onChange={(value) => patchTransform('h', value)}
                />
                <NumberField
                  label={t('objectEditor.rotation')}
                  value={node.transform.rotation}
                  min={-180}
                  max={180}
                  step={1}
                  suffix="°"
                  onChange={(value) => patchTransform('rotation', value)}
                />
                <NumberField
                  label={t('objectEditor.opacity')}
                  value={node.opacity * 100}
                  min={0}
                  max={100}
                  step={1}
                  suffix="%"
                  onChange={(value) => patch({ opacity: Math.max(0, Math.min(1, value / 100)) })}
                />
              </div>
              <div className="flex flex-wrap gap-3">
                <CheckField
                  label={t('objectEditor.visible')}
                  checked={node.visible !== false}
                  onChange={(checked) => patch({ visible: checked })}
                />
                <CheckField
                  label={t('objectEditor.locked')}
                  checked={node.locked === true}
                  onChange={(checked) => patch({ locked: checked })}
                />
              </div>
            </div>
          </PanelSection>
        </>
      ) : (
        <>
          {emptyContent}
          <PanelSection
            key={pageIndex}
            title={
              hiddenCount
                ? t('objectEditor.objectListHidden', { count: hiddenCount })
                : t('objectEditor.objectList')
            }
            testId="object-list"
            defaultOpen={false}
          >
            <p className="text-xs leading-snug text-[var(--muted)]">
              {t('objectEditor.objectListHint')}
            </p>
            <ul className="space-y-1">
              {layerOrder(page.objects)
                .reverse()
                .filter((index) => page.objects[index]!.kind !== 'background')
                .map((index) => {
                  const item = page.objects[index]!;
                  const shown = item.visible !== false;
                  const label = labelFor(item);
                  const month =
                    item.cell && page.role === 'poster'
                      ? monthNameCapitalized(item.cell.index, locale)
                      : null;
                  const action = t(shown ? 'objectEditor.hide' : 'objectEditor.show');
                  return (
                    <li key={`${item.id}:${index}`} className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!shown}
                        className="min-h-10 min-w-0 flex-1 truncate rounded-[var(--radius)] px-2 text-left text-[0.8125rem] hover:bg-[var(--surface-2)] disabled:text-[var(--muted)] disabled:line-through"
                        onClick={() => onSelect?.(index)}
                      >
                        {month && !label.includes(month) ? `${label} · ${month}` : label}
                      </button>
                      <HeaderAction
                        label={`${action}: ${label}`}
                        onClick={() =>
                          onPatch(
                            pageIndex,
                            index,
                            item,
                            { visible: !shown },
                            customIds.has(item.id),
                          )
                        }
                      >
                        {shown ? <Eye size={16} /> : <EyeOff size={16} />}
                      </HeaderAction>
                    </li>
                  );
                })}
            </ul>
          </PanelSection>
        </>
      )}
    </div>
  );
}

function ArrangeButton({
  label,
  hint,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  hint?: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={hint ?? label}
      disabled={disabled}
      onClick={onClick}
      className="flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-[var(--radius)] px-1 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface)] disabled:pointer-events-none disabled:opacity-45"
    >
      {children}
      {label}
    </button>
  );
}

interface PatchFn {
  (edit: ObjectEdit, target?: ObjNode): void;
}

function TextSection({
  node,
  textRef,
  range,
  setRange,
  selectionColorValue,
  setSelectionColorValue,
  patch,
  onEditOnCanvas,
  onEditYear,
}: {
  node: TextNode;
  textRef: React.RefObject<HTMLTextAreaElement | null>;
  range: { start: number; end: number };
  setRange: (range: { start: number; end: number }) => void;
  selectionColorValue: string;
  setSelectionColorValue: (color: string) => void;
  patch: PatchFn;
  onEditOnCanvas: () => void;
  onEditYear?: () => void;
}) {
  const { t } = useT();
  const activeColor = selectionColor(node.text, node.runs, node.color, range.start, range.end);
  const updateRange = () => {
    const element = textRef.current;
    if (!element) return;
    setRange({ start: element.selectionStart, end: element.selectionEnd });
  };
  return (
    <Section title={t('objectEditor.type.text')}>
      {onEditYear ? (
        <div data-testid="year-linked" className="space-y-2">
          <p className="text-xs text-[var(--muted)]">{t('objectEditor.yearLinked')}</p>
          <button type="button" className="pcs-btn w-full text-xs" onClick={onEditYear}>
            <CalendarDays size={13} /> {t('objectEditor.editYear')}
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm">{t('objectEditor.text')}</span>
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline"
              aria-label={t('objectEditor.editOnCanvas')}
              onClick={onEditOnCanvas}
            >
              <Pencil size={12} /> {t('objectEditor.onSheet')}
            </button>
          </div>
          <textarea
            ref={textRef}
            value={node.text}
            onChange={(event) => {
              const text = event.target.value;
              patch({
                patch: {
                  text,
                  runs: shiftRuns(node.runs, node.text, text),
                },
              });
            }}
            onSelect={updateRange}
            onKeyUp={updateRange}
            onMouseUp={updateRange}
            rows={3}
            aria-label={t('objectEditor.text')}
            className={FIELD}
            placeholder={t('objectEditor.text')}
          />
        </>
      )}
      <SelectField
        label={t('objectEditor.font')}
        value={node.fontFamily}
        onChange={(value) => patch({ patch: { fontFamily: value } })}
      >
        {FONTS.map((font) => (
          <option key={font.value} value={font.value}>
            {font.label}
          </option>
        ))}
      </SelectField>
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label={t('objectEditor.sizePt')}
          value={node.fontSizePt}
          min={1}
          step={0.5}
          suffix="pt"
          onChange={(value) => patch({ patch: { fontSizePt: value } })}
        />
        <NumberField
          label={t('objectEditor.lineHeight')}
          value={node.lineHeight}
          min={0.6}
          step={0.05}
          onChange={(value) => patch({ patch: { lineHeight: value } })}
        />
      </div>
      <div className="flex flex-wrap items-center gap-1" data-testid="text-style-row">
        <label className="mr-1 inline-flex items-center" title={t('objectEditor.colorAll')}>
          <span className="sr-only">{t('objectEditor.colorAll')}</span>
          <input
            type="color"
            value={node.color}
            onChange={(event) => patch({ patch: { color: event.target.value, runs: [] } })}
            className="h-8 w-8 cursor-pointer rounded-lg border border-[var(--border)] bg-transparent p-0.5"
          />
        </label>
        <ToggleButton
          label={t('objectEditor.bold')}
          pressed={node.bold}
          onClick={() => patch({ patch: { bold: !node.bold } })}
        >
          <Bold size={15} />
        </ToggleButton>
        <ToggleButton
          label={t('objectEditor.italic')}
          pressed={node.italic}
          onClick={() => patch({ patch: { italic: !node.italic } })}
        >
          <Italic size={15} />
        </ToggleButton>
        <ToggleButton
          label={t('objectEditor.underline')}
          pressed={Boolean(node.underline)}
          onClick={() => patch({ patch: { underline: !node.underline } })}
        >
          <Underline size={15} />
        </ToggleButton>
        <span className="mx-1 h-5 w-px bg-[var(--border)]" aria-hidden="true" />
        <div role="group" aria-label={t('objectEditor.align')} className="flex items-center">
          {(
            [
              ['left', AlignLeft, 'objectEditor.alignLeft'],
              ['center', AlignCenter, 'objectEditor.alignCenter'],
              ['right', AlignRight, 'objectEditor.alignRight'],
            ] as const
          ).map(([value, Icon, key]) => (
            <ToggleButton
              key={value}
              label={t(key)}
              pressed={node.align === value}
              onClick={() => patch({ patch: { align: value } })}
            >
              <Icon size={15} />
            </ToggleButton>
          ))}
        </div>
      </div>
      <details className="group/part" open={range.end > range.start ? true : undefined}>
        <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-semibold text-[var(--muted)] hover:text-[var(--text)] [&::-webkit-details-marker]:hidden">
          <ChevronDown size={12} className="transition-transform group-open/part:rotate-180" />
          {t('objectEditor.selection')}
        </summary>
        <div className="mt-2 space-y-2 rounded-lg bg-[var(--surface-2)]/60 p-2">
          <p className="text-[10px] text-[var(--muted)]">
            {t('objectEditor.selectionHint', {
              start: range.start,
              end: range.end,
              color: activeColor,
            })}
          </p>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={selectionColorValue}
              onChange={(event) => setSelectionColorValue(event.target.value)}
              className="h-9 w-11 cursor-pointer rounded-[var(--radius)] border border-[var(--border)] bg-transparent p-0.5"
            />
            <button
              type="button"
              className="pcs-btn flex-1 text-xs"
              disabled={range.end <= range.start}
              onClick={() =>
                patch({
                  patch: {
                    runs: applyColorToRange(
                      node.text,
                      node.runs,
                      range.start,
                      range.end,
                      selectionColorValue,
                    ),
                  },
                })
              }
            >
              {t('objectEditor.applySelection')}
            </button>
          </div>
          {node.runs?.length ? (
            <button
              type="button"
              className="text-[11px] font-semibold text-[var(--primary)]"
              onClick={() => patch({ patch: { runs: [] } })}
            >
              {t('objectEditor.clearRuns')}
            </button>
          ) : null}
        </div>
      </details>
    </Section>
  );
}

function PhotoSection({
  node,
  photos,
  patch,
  onEditPhoto,
  onMode,
  onPlace,
  onLookToAll,
}: {
  node: PhotoNode;
  photos: ProjectDoc['photos'];
  patch: PatchFn;
  onEditPhoto: () => void;
  onMode: (mode: PhotoMode) => void;
  onPlace: (photoId: string) => void;
  onLookToAll?: () => void;
}) {
  const { t } = useT();
  const hasPhoto = photos.some((photo) => photo.id === node.photoId);
  return (
    <Section title={t('objectEditor.type.photo')}>
      <button
        type="button"
        className="pcs-btn pcs-btn--primary w-full text-xs"
        disabled={!hasPhoto}
        onClick={onEditPhoto}
      >
        <Crop size={14} /> {t('objectEditor.editPhoto')}
      </button>
      <p className="text-[11px] leading-snug text-[var(--muted)]">
        {t('objectEditor.photoEditorHint')}
      </p>
      {node.cropRect && !node.cropAuto ? (
        <p className="text-[11px] font-semibold text-[var(--primary)]">
          {t('objectEditor.manualCrop')}
        </p>
      ) : null}
      <PhotoModeControl value={node.crop} onChange={onMode} />
      {onLookToAll ? (
        <button
          type="button"
          className="pcs-btn min-h-11 w-full rounded-full! text-xs"
          disabled={!hasPhoto}
          onClick={onLookToAll}
        >
          <Images size={14} /> {t('objectEditor.photoToAll')}
        </button>
      ) : null}
      <SelectField label={t('objectEditor.photo')} value={node.photoId} onChange={onPlace}>
        {!photos.some((photo) => photo.id === node.photoId) ? (
          <option value={node.photoId}>{t('objectEditor.photoPlaceholder')}</option>
        ) : null}
        {photos.map((photo) => (
          <option key={photo.id} value={photo.id}>
            {photo.fileName}
          </option>
        ))}
      </SelectField>
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label={t('objectEditor.borderWidth')}
          value={node.border?.widthMm ?? 0}
          min={0}
          step={0.1}
          suffix={t('common.mm')}
          onChange={(value) =>
            patch({
              patch: {
                border: {
                  ...node.border,
                  widthMm: value,
                  color: node.border?.color ?? '#ffffff',
                  radiusMm: node.border?.radiusMm ?? 0,
                },
              },
            })
          }
        />
        <NumberField
          label={t('objectEditor.radius')}
          value={node.border?.radiusMm ?? 0}
          min={0}
          step={0.5}
          suffix={t('common.mm')}
          onChange={(value) =>
            patch({
              patch: {
                border: {
                  ...node.border,
                  widthMm: node.border?.widthMm ?? 0,
                  color: node.border?.color ?? '#ffffff',
                  radiusMm: value,
                },
              },
            })
          }
        />
      </div>
      <ColorField
        label={t('objectEditor.borderColor')}
        value={node.border?.color ?? '#ffffff'}
        onChange={(color) =>
          patch({
            patch: {
              border: {
                ...node.border,
                widthMm: node.border?.widthMm ?? 0,
                color,
                radiusMm: node.border?.radiusMm ?? 0,
              },
            },
          })
        }
      />
    </Section>
  );
}

function CalendarSection({ node, patch }: { node: CalendarNode; patch: PatchFn }) {
  const { t } = useT();
  return (
    <Section title={t('objectEditor.type.calendar')}>
      <ColorField
        label={t('objectEditor.dayColor')}
        value={node.color}
        onChange={(color) => patch({ patch: { color } })}
      />
      <ColorField
        label={t('objectEditor.weekendColor')}
        value={node.weekendColor}
        onChange={(color) => patch({ patch: { weekendColor: color } })}
      />
      <ColorField
        label={t('objectEditor.headerColor')}
        value={node.headerColor}
        onChange={(color) => patch({ patch: { headerColor: color } })}
      />
      <ColorField
        label={t('objectEditor.gridColor')}
        value={node.gridLineColor}
        onChange={(color) => patch({ patch: { gridLineColor: color } })}
      />
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label={t('objectEditor.daySize')}
          value={node.daySizePt}
          min={1}
          step={0.5}
          suffix="pt"
          onChange={(value) => patch({ patch: { daySizePt: value } })}
        />
        <NumberField
          label={t('objectEditor.headerSize')}
          value={node.headerSizePt}
          min={1}
          step={0.5}
          suffix="pt"
          onChange={(value) => patch({ patch: { headerSizePt: value } })}
        />
      </div>
      <CheckField
        label={t('objectEditor.showGrid')}
        checked={node.showGridLines}
        onChange={(checked) => patch({ patch: { showGridLines: checked } })}
      />
    </Section>
  );
}

function tableText(node: TableNode): string {
  return Array.from({ length: node.rows }, (_, row) =>
    Array.from({ length: node.cols }, (_, col) => node.cells[row * node.cols + col] ?? '').join(
      '\t',
    ),
  ).join('\n');
}

function TableSection({ node, patch }: { node: TableNode; patch: PatchFn }) {
  const { t } = useT();
  return (
    <Section title={t('objectEditor.type.table')}>
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label={t('objectEditor.rows')}
          value={node.rows}
          min={1}
          max={50}
          onChange={(value) => resizeTable(node, Math.round(value), node.cols, patch)}
        />
        <NumberField
          label={t('objectEditor.cols')}
          value={node.cols}
          min={1}
          max={20}
          onChange={(value) => resizeTable(node, node.rows, Math.round(value), patch)}
        />
      </div>
      <textarea
        value={tableText(node)}
        onChange={(event) => {
          const lines = event.target.value.split('\n');
          const rows = Math.max(1, lines.length);
          const cols = Math.max(1, ...lines.map((line) => line.split('\t').length));
          const cells = Array.from({ length: rows * cols }, (_, index) => {
            const row = Math.floor(index / cols);
            const col = index % cols;
            return lines[row]?.split('\t')[col] ?? '';
          });
          patch({ patch: { rows, cols, cells } });
        }}
        rows={4}
        className={FIELD}
        placeholder={t('objectEditor.cellsHint')}
      />
      <CheckField
        label={t('objectEditor.headerRow')}
        checked={node.headerRow}
        onChange={(checked) => patch({ patch: { headerRow: checked } })}
      />
      <NumberField
        label={t('objectEditor.sizePt')}
        value={node.fontSizePt}
        min={1}
        step={0.5}
        suffix="pt"
        onChange={(value) => patch({ patch: { fontSizePt: value } })}
      />
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label={t('objectEditor.borderWidth')}
          value={node.borderWidthMm}
          min={0}
          step={0.05}
          suffix={t('common.mm')}
          onChange={(value) => patch({ patch: { borderWidthMm: value } })}
        />
        <NumberField
          label={t('objectEditor.cellPadding')}
          value={node.cellPaddingMm}
          min={0}
          step={0.5}
          suffix={t('common.mm')}
          onChange={(value) => patch({ patch: { cellPaddingMm: value } })}
        />
      </div>
      <ColorField
        label={t('objectEditor.fill')}
        value={node.fill}
        onChange={(color) => patch({ patch: { fill: color } })}
      />
      <ColorField
        label={t('objectEditor.textColor')}
        value={node.color}
        onChange={(color) => patch({ patch: { color } })}
      />
      <ColorField
        label={t('objectEditor.headerFill')}
        value={node.headerFill}
        onChange={(color) => patch({ patch: { headerFill: color } })}
      />
      <ColorField
        label={t('objectEditor.headerText')}
        value={node.headerTextColor}
        onChange={(color) => patch({ patch: { headerTextColor: color } })}
      />
      <ColorField
        label={t('objectEditor.borderColor')}
        value={node.borderColor}
        onChange={(color) => patch({ patch: { borderColor: color } })}
      />
      <SelectField
        label={t('objectEditor.align')}
        value={node.align}
        onChange={(value) => patch({ patch: { align: value as TableNode['align'] } })}
      >
        <option value="left">{t('objectEditor.alignLeft')}</option>
        <option value="center">{t('objectEditor.alignCenter')}</option>
        <option value="right">{t('objectEditor.alignRight')}</option>
      </SelectField>
    </Section>
  );
}

function resizeTable(node: TableNode, rows: number, cols: number, patch: PatchFn): void {
  const nextRows = Math.max(1, Math.min(50, rows));
  const nextCols = Math.max(1, Math.min(20, cols));
  const cells = Array.from({ length: nextRows * nextCols }, (_, index) => {
    const row = Math.floor(index / nextCols);
    const col = index % nextCols;
    return row < node.rows && col < node.cols ? (node.cells[row * node.cols + col] ?? '') : '';
  });
  patch({ patch: { rows: nextRows, cols: nextCols, cells } });
}

const SHAPE_GROUPS = [
  { key: 'badgeGroup.brush', shapes: BRUSH_SHAPES },
  { key: 'badgeGroup.marker', shapes: MARKER_SHAPES },
  { key: 'badgeGroup.figure', shapes: FIGURE_SHAPES },
  { key: 'badgeGroup.label', shapes: LABEL_SHAPES },
  { key: 'badgeGroup.botany', shapes: BOTANY_SHAPES },
  { key: 'badgeGroup.holidays', shapes: HOLIDAY_SHAPES },
] as const;

function ShapeSection({ node, patch }: { node: DecorativeNode; patch: PatchFn }) {
  const { t } = useT();
  return (
    <Section title={t('objectEditor.type.shape')}>
      <SelectField
        label={t('objectEditor.shape')}
        value={node.shape}
        onChange={(value) => patch({ patch: { shape: value as DecorativeNode['shape'] } })}
      >
        <option value="rect">{t('objectEditor.shapeRect')}</option>
        <option value="ellipse">{t('objectEditor.shapeEllipse')}</option>
        <option value="line">{t('objectEditor.shapeLine')}</option>
        <option value="triangle">{t('objectEditor.shapeTriangle')}</option>
        {SHAPE_GROUPS.map((group) => (
          <optgroup key={group.key} label={t(group.key)}>
            {group.shapes.map((shape) => (
              <option key={shape} value={shape}>
                {t(`badgeStyle.${shape}`)}
              </option>
            ))}
          </optgroup>
        ))}
      </SelectField>
      <ColorField
        label={t('objectEditor.fill')}
        value={node.fill === 'transparent' ? '#ffffff' : node.fill}
        onChange={(color) => patch({ patch: { fill: color } })}
      />
      <ColorField
        label={t('objectEditor.stroke')}
        value={node.stroke === 'transparent' ? '#111827' : node.stroke}
        onChange={(color) => patch({ patch: { stroke: color } })}
      />
      <div className="grid grid-cols-2 gap-2">
        <NumberField
          label={t('objectEditor.strokeWidth')}
          value={node.strokeWidthMm}
          min={0}
          step={0.1}
          suffix={t('common.mm')}
          onChange={(value) => patch({ patch: { strokeWidthMm: value } })}
        />
        <NumberField
          label={t('objectEditor.radius')}
          value={node.radiusMm ?? 0}
          min={0}
          step={0.5}
          suffix={t('common.mm')}
          onChange={(value) => patch({ patch: { radiusMm: value } })}
        />
      </div>
    </Section>
  );
}

function EmojiSection({ node, patch }: { node: EmojiNode; patch: PatchFn }) {
  const { t } = useT();
  return (
    <Section title={t('objectEditor.type.emoji')}>
      <label className="block">
        <span className="pcs-label">{t('objectEditor.glyph')}</span>
        <input
          value={node.glyph}
          onChange={(event) => patch({ patch: { glyph: event.target.value } })}
          className={FIELD}
        />
      </label>
      <NumberField
        label={t('objectEditor.sizePt')}
        value={node.fontSizePt}
        min={1}
        step={1}
        suffix="pt"
        onChange={(value) => patch({ patch: { fontSizePt: value } })}
      />
      <ColorField
        label={t('objectEditor.colorAll')}
        value={node.color}
        onChange={(color) => patch({ patch: { color } })}
      />
    </Section>
  );
}
