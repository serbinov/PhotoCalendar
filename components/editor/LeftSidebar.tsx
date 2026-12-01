'use client';

import {
  CalendarRange,
  Image as ImageIcon,
  QrCode,
  Sparkles,
  Square,
  Type,
  Cake,
} from 'lucide-react';
import type { PhotoRef } from '@/types';
import { useT } from '@/components/ui/I18nProvider';
import { formatBytes } from '@/lib/utils';

export interface LeftSidebarProps {
  photos: PhotoRef[];
  getUrl: (photoId: string) => string | undefined;
  onImport: (files: FileList | null) => void;
  onAddPhoto: (photoId: string) => void;
  onAddText: () => void;
  onAddCalendar: () => void;
  onAddBirthday: () => void;
  onAddShape: () => void;
  onAddQr: () => void;
  onApplyKrasochno: () => void;
}

const ACTIONS = [
  { key: 'text', icon: Type, labelKey: 'editor.addText' },
  { key: 'calendar', icon: CalendarRange, labelKey: 'editor.calendarBlock' },
  { key: 'birthday', icon: Cake, labelKey: 'editor.birthday' },
  { key: 'shape', icon: Square, labelKey: 'editor.shape' },
  { key: 'qr', icon: QrCode, labelKey: 'editor.qrValue' },
] as const;

export function LeftSidebar({
  photos,
  getUrl,
  onImport,
  onAddPhoto,
  onAddText,
  onAddCalendar,
  onAddBirthday,
  onAddShape,
  onAddQr,
  onApplyKrasochno,
}: LeftSidebarProps) {
  const { t } = useT();

  const handlers: Record<(typeof ACTIONS)[number]['key'], () => void> = {
    text: onAddText,
    calendar: onAddCalendar,
    birthday: onAddBirthday,
    shape: onAddShape,
    qr: onAddQr,
  };

  return (
    <aside className="pcs-no-print flex w-64 shrink-0 flex-col gap-3 overflow-y-auto border-r border-[var(--border)] bg-[var(--surface)] p-3">
      <section>
        <h2 className="pcs-label">{t('editor.photos')}</h2>
        <label className="pcs-btn w-full cursor-pointer">
          <ImageIcon size={16} />
          {t('editor.addPhoto')}
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(event) => onImport(event.target.files)}
          />
        </label>
        {photos.length === 0 ? (
          <p className="mt-3 text-xs text-[var(--muted)]">{t('photos.empty')}</p>
        ) : (
          <div className="mt-3 grid grid-cols-3 gap-1.5">
            {photos.map((photo) => {
              const url = getUrl(photo.id);
              return (
                <button
                  key={photo.id}
                  type="button"
                  className="group relative aspect-square overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface-2)]"
                  onClick={() => onAddPhoto(photo.id)}
                  title={`${photo.fileName} · ${formatBytes(photo.size)}`}
                >
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt={photo.fileName} className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-[10px] text-[var(--muted)]">
                      {photo.width}×{photo.height}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section>
        <h2 className="pcs-label">{t('editor.addText')}</h2>
        <div className="grid grid-cols-2 gap-1.5">
          {ACTIONS.map(({ key, icon: Icon, labelKey }) => (
            <button
              key={key}
              type="button"
              className="pcs-btn justify-start text-xs"
              onClick={handlers[key]}
            >
              <Icon size={14} /> <span className="truncate">{t(labelKey)}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className="pcs-label">{t('editor.templates')}</h2>
        <button
          type="button"
          className="pcs-btn w-full justify-start text-xs"
          onClick={onApplyKrasochno}
        >
          <Sparkles size={14} /> <span className="truncate">{t('editor.krasochnoTemplate')}</span>
        </button>
      </section>

      <section className="mt-auto rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2 text-xs leading-relaxed text-[var(--muted)]">
        {t('editor.dragHint')}
      </section>
    </aside>
  );
}
