'use client';

import { useRef, useState, type ReactNode } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Lock,
  Palette,
  Pencil,
  Shapes,
  SlidersHorizontal,
  Smile,
  Table2,
  Trash2,
  Type,
  Unlock,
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
import { getProfile } from '@/core/print/printProfiles';
import { objectLabelKey } from '@/core/editor/objectLabels';
import { monthName } from '@/lib/dateFormat';
import { applyColorToRange, selectionColor, shiftRuns } from '@/core/editor/textRuns';
import { clampTransformToPage, objectType } from '@/core/editor/objectRules';
import { cn } from '@/lib/utils';

const FIELD =
  'w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-sm text-[var(--text)] outline-none focus:border-[var(--primary)]';

const FONTS = [
  { value: "Nunito, 'Segoe UI', Arial, sans-serif", label: 'Nunito' },
  { value: "'PCS Playfair', 'Times New Roman', serif", label: 'Playfair Display' },
  { value: "'PCS Lora', Georgia, serif", label: 'Lora' },
  { value: "'PCS Caveat', 'Comic Sans MS', cursive", label: 'Caveat' },
  { value: "'PCS Montserrat', sans-serif", label: 'Montserrat' },
  { value: "'PCS Rubik', sans-serif", label: 'Rubik' },
  { value: "Georgia, 'Times New Roman', serif", label: 'Georgia' },
  { value: "'Trebuchet MS', Helvetica, sans-serif", label: 'Trebuchet MS' },
  { value: 'Verdana, Geneva, sans-serif', label: 'Verdana' },
  { value: "'Courier New', monospace", label: 'Courier New' },
];

function layerIcon(node: ObjNode) {
  switch (objectType(node)) {
    case 'text':
      return Type;
    case 'photo':
      return ImageIcon;
    case 'calendar':
      return CalendarDays;
    case 'table':
      return Table2;
    case 'shape':
      return Shapes;
    case 'emoji':
      return Smile;
    default:
      return Shapes;
  }
}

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
      <span className="pcs-label">
        <span className="flex items-center justify-between gap-1">
          <span>{label}</span>
          {suffix ? <span className="text-[10px]">{suffix}</span> : null}
        </span>
      </span>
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
        className={FIELD}
      />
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
        className="h-8 w-10 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0.5"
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
  return (
    <div className="space-y-2 rounded-xl border border-[var(--border)] p-2.5">
      <p className="text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">{title}</p>
      {children}
    </div>
  );
}

export interface ObjectInspectorProps {
  doc: ProjectDoc;
  pageIndex: number;
  selectedIndex: number | null;
  selection: { start: number; end: number };
  onSelectionChange: (range: { start: number; end: number }) => void;
  onSelect: (index: number | null) => void;
  onEditText?: (index: number | null) => void;
  onEditPhoto?: (index: number) => void;
  onPatch: (
    pageIndex: number,
    objectIndex: number,
    node: ObjNode,
    edit: ObjectEdit,
    custom: boolean,
  ) => void;
  onDelete: (pageIndex: number, objectIndex: number, node: ObjNode, custom: boolean) => void;
  onConfigureCalendar?: () => void;
  onEditYear?: () => void;
}

export function ObjectInspector({
  doc,
  pageIndex,
  selectedIndex,
  selection,
  onSelectionChange,
  onSelect,
  onEditText,
  onEditPhoto,
  onPatch,
  onDelete,
  onConfigureCalendar,
  onEditYear,
}: ObjectInspectorProps) {
  const { t, locale } = useT();
  const page = doc.pages[pageIndex];
  const profile = getProfile(doc.printProfileId);
  const component = profile.components.find((item) => item.kind === page?.components.kind);
  const pageSize = component?.trimMm ?? profile.pageTrimMm;
  const objects = page?.objects ?? [];
  const editableObjects = objects
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.kind !== 'background');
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

  const patchTransform = (key: keyof ObjectTransform, value: number) => {
    if (!node) return;
    patch({
      transform: clampTransformToPage({ ...node.transform, [key]: value }, pageSize),
    });
  };

  const patchAt = (item: ObjNode, index: number, edit: ObjectEdit) => {
    onPatch(pageIndex, index, item, edit, customIds.has(item.id));
  };

  const layers = [...editableObjects].sort((a, b) => b.item.z - a.item.z || b.index - a.index);

  const moveLayer = (item: ObjNode, index: number, direction: -1 | 1) => {
    const position = layers.findIndex((entry) => entry.index === index);
    const target = layers[position + direction];
    if (!target) return;
    patchAt(item, index, {
      z: direction < 0 ? target.item.z + 0.5 : target.item.z - 0.5,
    });
  };

  return (
    <div className="space-y-2">
      <div className="pcs-card p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--muted)]">
            {t('objectEditor.objects', { count: editableObjects.length })}
          </span>
          {node ? (
            <button
              type="button"
              className="text-xs text-[var(--muted)] hover:text-[var(--text)]"
              onClick={() => onSelect(null)}
            >
              {t('objectEditor.clearSelection')}
            </button>
          ) : null}
        </div>
        <select
          value={selectedIndex ?? ''}
          onChange={(event) => {
            const value = event.target.value;
            onSelect(value === '' ? null : Number(value));
          }}
          className={`${FIELD} mt-2`}
          aria-label={t('objectEditor.selectObject')}
        >
          <option value="">{t('objectEditor.none')}</option>
          {editableObjects.map(({ item, index }) => (
            <option key={`${item.id}:${index}`} value={index}>
              {index + 1}. {labelFor(item)}
            </option>
          ))}
        </select>
        <details data-testid="layers" className="group mt-3 border-t border-[var(--border)] pt-2">
          <summary className="flex cursor-pointer list-none items-center justify-between px-1 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--muted)]">
            {t('objectEditor.layers')}
            <ChevronDown size={13} className="transition group-open:rotate-180" />
          </summary>
          <ul data-testid="layers-list" className="max-h-44 space-y-0.5 overflow-auto">
            {layers.map(({ item, index }) => {
              const Icon = layerIcon(item);
              const visible = item.visible !== false;
              const locked = item.locked === true;
              const selected = index === selectedIndex;
              const position = layers.findIndex((entry) => entry.index === index);
              const iconButton =
                'inline-flex h-6 w-6 items-center justify-center rounded text-[var(--muted)] transition hover:bg-[var(--surface-2)] hover:text-[var(--text)] disabled:opacity-30';
              return (
                <li key={`${item.id}:${index}`}>
                  <div
                    data-layer-row={index}
                    className={cn(
                      'flex items-center gap-0.5 rounded-md px-1 py-0.5',
                      selected && 'bg-[var(--surface-2)]',
                      !visible && 'opacity-55',
                    )}
                  >
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 items-center gap-1.5 rounded px-1 py-0.5 text-left text-xs"
                      onClick={() => onSelect(index)}
                    >
                      <Icon size={13} className="shrink-0 text-[var(--muted)]" />
                      <span className="truncate">
                        {index + 1}. {labelFor(item)}
                      </span>
                    </button>
                    <button
                      type="button"
                      className={iconButton}
                      aria-label={t(visible ? 'objectEditor.hide' : 'objectEditor.show')}
                      title={t(visible ? 'objectEditor.hide' : 'objectEditor.show')}
                      aria-pressed={visible}
                      onClick={() => patchAt(item, index, { visible: !visible })}
                    >
                      {visible ? <Eye size={13} /> : <EyeOff size={13} />}
                    </button>
                    <button
                      type="button"
                      className={iconButton}
                      aria-label={t(locked ? 'objectEditor.unlock' : 'objectEditor.lock')}
                      title={t(locked ? 'objectEditor.unlock' : 'objectEditor.lock')}
                      aria-pressed={locked}
                      onClick={() => patchAt(item, index, { locked: !locked })}
                    >
                      {locked ? <Lock size={13} /> : <Unlock size={13} />}
                    </button>
                    <button
                      type="button"
                      className={iconButton}
                      aria-label={t('objectEditor.layerUp')}
                      title={t('objectEditor.layerUp')}
                      disabled={position <= 0}
                      onClick={() => moveLayer(item, index, -1)}
                    >
                      <ChevronUp size={13} />
                    </button>
                    <button
                      type="button"
                      className={iconButton}
                      aria-label={t('objectEditor.layerDown')}
                      title={t('objectEditor.layerDown')}
                      disabled={position >= layers.length - 1}
                      onClick={() => moveLayer(item, index, 1)}
                    >
                      <ChevronDown size={13} />
                    </button>
                    <button
                      type="button"
                      className={cn(iconButton, 'hover:text-[var(--danger,#b42318)]')}
                      aria-label={t('common.delete')}
                      title={t('common.delete')}
                      onClick={() => onDelete(pageIndex, index, item, customIds.has(item.id))}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </details>
      </div>

      {node ? (
        <>
          {node.kind === 'photo' ? (
            <PhotoSection
              node={node}
              photos={doc.photos}
              patch={patch}
              onEditPhoto={() => {
                if (selectedIndex !== null) onEditPhoto?.(selectedIndex);
              }}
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
            customIds.has(node.id) || !onConfigureCalendar ? (
              <CalendarSection node={node} patch={patch} />
            ) : (
              <div
                data-testid="calendar-look-note"
                className="space-y-2 rounded-xl border border-[var(--border)] p-2.5 text-xs"
              >
                <p className="text-[var(--muted)]">{t('objectEditor.calendarLookHint')}</p>
                <button
                  type="button"
                  className="pcs-btn w-full text-xs"
                  onClick={onConfigureCalendar}
                >
                  <Palette size={13} /> {t('objectEditor.calendarLook')}
                </button>
              </div>
            )
          ) : null}
          {node.kind === 'table' ? <TableSection node={node} patch={patch} /> : null}
          {node.kind === 'decor' ? <ShapeSection node={node} patch={patch} /> : null}
          {node.kind === 'emoji' ? <EmojiSection node={node} patch={patch} /> : null}
          <details
            data-testid="object-geometry"
            className="group rounded-xl border border-[var(--border)] p-2.5"
            open={node.kind === 'calendar' || node.kind === 'table'}
          >
            <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-bold uppercase tracking-wide text-[var(--muted)]">
              {t('objectEditor.placement')}
              <ChevronDown size={13} className="transition group-open:rotate-180" />
            </summary>
            <div className="mt-2 space-y-2">
              <input
                value={node.name ?? ''}
                onChange={(event) => patch({ patch: { name: event.target.value } })}
                placeholder={t('objectEditor.name')}
                className={FIELD}
              />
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
              <button
                type="button"
                className="pcs-btn w-full text-xs text-red-600"
                onClick={() => onDelete(pageIndex, selectedIndex!, node, customIds.has(node.id))}
              >
                <Trash2 size={13} /> {t('objectEditor.delete')}
              </button>
            </div>
          </details>
        </>
      ) : null}
    </div>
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
            rows={4}
            className={FIELD}
            placeholder={t('objectEditor.text')}
          />
          <button type="button" className="pcs-btn w-full text-xs" onClick={onEditOnCanvas}>
            <Pencil size={13} /> {t('objectEditor.editOnCanvas')}
          </button>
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
      <ColorField
        label={t('objectEditor.colorAll')}
        value={node.color}
        onChange={(color) => patch({ patch: { color, runs: [] } })}
      />
      <div className="flex flex-wrap gap-3">
        <CheckField
          label={t('objectEditor.bold')}
          checked={node.bold}
          onChange={(checked) => patch({ patch: { bold: checked } })}
        />
        <CheckField
          label={t('objectEditor.italic')}
          checked={node.italic}
          onChange={(checked) => patch({ patch: { italic: checked } })}
        />
        <CheckField
          label={t('objectEditor.underline')}
          checked={Boolean(node.underline)}
          onChange={(checked) => patch({ patch: { underline: checked } })}
        />
      </div>
      <SelectField
        label={t('objectEditor.align')}
        value={node.align}
        onChange={(value) => patch({ patch: { align: value as TextNode['align'] } })}
      >
        <option value="left">{t('objectEditor.alignLeft')}</option>
        <option value="center">{t('objectEditor.alignCenter')}</option>
        <option value="right">{t('objectEditor.alignRight')}</option>
      </SelectField>
      <div className="space-y-2 rounded-lg bg-[var(--surface-2)]/60 p-2">
        <p className="text-[11px] font-semibold">{t('objectEditor.selection')}</p>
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
            className="h-8 w-10 cursor-pointer rounded border border-[var(--border)] bg-transparent p-0.5"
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
    </Section>
  );
}

function PhotoSection({
  node,
  photos,
  patch,
  onEditPhoto,
}: {
  node: PhotoNode;
  photos: ProjectDoc['photos'];
  patch: PatchFn;
  onEditPhoto: () => void;
}) {
  const { t } = useT();
  const hasPhoto = photos.some((photo) => photo.id === node.photoId);
  const resetPhotoFrame = {
    cropRect: undefined,
    cropAuto: false,
    contentRotation: undefined,
    filters: undefined,
    panX: 0,
    panY: 0,
    zoom: 1,
  } as const;
  return (
    <Section title={t('objectEditor.type.photo')}>
      <button
        type="button"
        className="pcs-btn pcs-btn--primary w-full text-xs"
        disabled={!hasPhoto}
        onClick={onEditPhoto}
      >
        <SlidersHorizontal size={14} /> {t('objectEditor.editPhoto')}
      </button>
      <p className="text-[11px] leading-snug text-[var(--muted)]">
        {t('objectEditor.photoEditorHint')}
      </p>
      {node.cropRect && !node.cropAuto ? (
        <p className="text-[11px] font-semibold text-[var(--primary)]">
          {t('objectEditor.manualCrop')}
        </p>
      ) : null}
      <SelectField
        label={t('objectEditor.photo')}
        value={node.photoId}
        onChange={(value) => patch({ patch: { photoId: value, ...resetPhotoFrame } })}
      >
        {!photos.some((photo) => photo.id === node.photoId) ? (
          <option value={node.photoId}>{t('objectEditor.photoPlaceholder')}</option>
        ) : null}
        {photos.map((photo) => (
          <option key={photo.id} value={photo.id}>
            {photo.fileName}
          </option>
        ))}
      </SelectField>
      <SelectField
        label={t('objectEditor.crop')}
        value={node.crop}
        onChange={(value) =>
          patch({
            patch: {
              crop: value as PhotoNode['crop'],
              cropRect: undefined,
              cropAuto: false,
              panX: 0,
              panY: 0,
              zoom: 1,
            },
          })
        }
      >
        <option value="cover">{t('objectEditor.cropCover')}</option>
        <option value="contain">{t('objectEditor.cropContain')}</option>
        {node.crop === 'stretch' ? (
          <option value="stretch">{t('objectEditor.cropStretch')}</option>
        ) : null}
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
      <SelectField
        label={t('objectEditor.numberAlign')}
        value={node.numberAlign ?? 'left'}
        onChange={(value) =>
          patch({ patch: { numberAlign: value as CalendarNode['numberAlign'] } })
        }
      >
        <option value="left">{t('objectEditor.alignLeft')}</option>
        <option value="center">{t('objectEditor.alignCenter')}</option>
      </SelectField>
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
        <option value="brush">{t('objectEditor.shapeBrush')}</option>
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
