'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Download, FileArchive, FolderOpen, Plus, Trash2, Upload } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import { photoManager } from '@/core/photos/photoManager';
import { buildProjectBundle, parseProjectBundle, rewriteImportedPhotos } from '@/lib/projectBundle';
import { cloneImportedProject, parseProjectFile, projectFileName } from '@/lib/projectFile';
import { uid } from '@/lib/utils';
import type { Locale } from '@/lib/i18n';
import type { PhotoRef, ProjectDoc } from '@/types';

const PREFIX = 'pcs.activeProject.';

function formatUpdatedAt(value: string, locale: Locale): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale === 'ru' ? 'ru-RU' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

interface DraftSummary {
  id: string;
  title: string;
  updatedAt: string;
  pages: number;
  year: number;
}

function readDrafts(): DraftSummary[] {
  if (typeof window === 'undefined') return [];
  const result: DraftSummary[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (!key?.startsWith(PREFIX)) continue;
    try {
      const doc = JSON.parse(localStorage.getItem(key) ?? '') as ProjectDoc;
      if (!doc?.id) continue;
      result.push({
        id: doc.id,
        title: doc.meta?.title || doc.id,
        updatedAt: doc.updatedAt || doc.createdAt || '',
        pages: Array.isArray(doc.pages) ? doc.pages.length : 0,
        year: doc.calendar?.year ?? 2027,
      });
    } catch {
      /* skip corrupt draft */
    }
  }
  return result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function downloadFile(name: string, data: BlobPart, mime: string): void {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadProject(doc: ProjectDoc): void {
  downloadFile(projectFileName(doc), JSON.stringify(doc, null, 2), 'application/json');
}

export function ProjectsPage() {
  const { t, locale } = useT();
  const router = useRouter();
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [notice, setNotice] = useState<{ error: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(() => {
    requestAnimationFrame(() => setDrafts(readDrafts()));
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const onOpen = (id: string) => router.push(`/gallery/?project=${id}`);

  const onDelete = (id: string, title: string) => {
    if (!window.confirm(t('projects.confirmDelete', { title }))) return;
    localStorage.removeItem(`${PREFIX}${id}`);
    refresh();
  };

  const persistImported = (doc: ProjectDoc) => {
    const merged = Boolean(localStorage.getItem(`${PREFIX}${doc.id}`));
    const next = merged ? cloneImportedProject(doc) : doc;
    localStorage.setItem(`${PREFIX}${next.id}`, JSON.stringify(next));
    setNotice({
      error: false,
      text: t(merged ? 'projects.importedWithMerge' : 'projects.imported'),
    });
    refresh();
  };

  const onSave = (id: string) => {
    try {
      const doc = JSON.parse(localStorage.getItem(`${PREFIX}${id}`) ?? '') as ProjectDoc;
      downloadProject(doc);
      setNotice({ error: false, text: t('projects.fileSaved') });
    } catch {
      setNotice({ error: true, text: t('projects.invalidFile') });
    }
  };

  const onPack = async (id: string) => {
    try {
      const doc = JSON.parse(localStorage.getItem(`${PREFIX}${id}`) ?? '') as ProjectDoc;
      const bytes = await buildProjectBundle(doc, (photoId) => photoManager.getPhotoBlob(photoId));
      downloadFile(projectFileName(doc, 'pcalz'), bytes.buffer as ArrayBuffer, 'application/zip');
      setNotice({ error: false, text: t('projects.fileSaved') });
    } catch {
      setNotice({ error: true, text: t('projects.invalidFile') });
    }
  };

  const onImportFile = async (file: File) => {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b;
    if (isZip) {
      const result = parseProjectBundle(bytes);
      if (!result.ok) {
        setNotice({
          error: true,
          text:
            result.reason === 'unsupported'
              ? t('projects.unsupportedVersion', { version: result.version })
              : t('projects.invalidFile'),
        });
        return;
      }
      let doc = result.bundle.doc;
      const copies: Array<{ oldId: string; newRef: PhotoRef }> = [];
      for (const photo of result.bundle.photos) {
        const old = doc.photos.find((ref) => ref.id === photo.id);
        const newRef: PhotoRef = {
          id: uid('photo'),
          fileName: photo.fileName,
          mimeType: photo.mimeType,
          width: old?.width ?? 0,
          height: old?.height ?? 0,
          size: photo.data.byteLength,
          createdAt: old?.createdAt ?? new Date().toISOString(),
        };
        await photoManager.savePhotoBlob(
          newRef,
          new Blob([photo.data.slice().buffer as ArrayBuffer], { type: photo.mimeType }),
        );
        copies.push({ oldId: photo.id, newRef });
      }
      if (copies.length) doc = rewriteImportedPhotos(doc, copies);
      persistImported(doc);
      return;
    }

    const result = parseProjectFile(new TextDecoder().decode(bytes));
    if (!result.ok) {
      setNotice({
        error: true,
        text:
          result.reason === 'unsupported'
            ? t('projects.unsupportedVersion', { version: result.version })
            : t('projects.invalidFile'),
      });
      return;
    }
    persistImported(result.doc);
  };

  const onDuplicate = (id: string) => {
    try {
      const doc = JSON.parse(localStorage.getItem(`${PREFIX}${id}`) ?? '') as ProjectDoc;
      const copy: ProjectDoc = {
        ...doc,
        id: `${doc.id}_copy_${Date.now().toString(36)}`,
        meta: { ...doc.meta, title: `${doc.meta.title}${t('projects.copySuffix')}` },
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(`${PREFIX}${copy.id}`, JSON.stringify(copy));
      refresh();
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="pcs-wrap py-14 lg:py-20">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="pcs-display pcs-h2">{t('projects.title')}</h1>
          <p className="pcs-lead mt-3 text-[var(--muted)]">{t('projects.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="pcs-btn pcs-btn--secondary pcs-btn--pill"
            onClick={() => fileRef.current?.click()}
          >
            <Upload size={16} /> {t('projects.openFile')}
          </button>
          <Link prefetch={false} href="/gallery" className="pcs-btn pcs-btn--primary pcs-btn--pill">
            <Plus size={16} /> {t('projects.new')}
          </Link>
          <input
            ref={fileRef}
            type="file"
            accept=".pcal,.pcalz,.json,application/json,application/zip"
            data-testid="project-file-input"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void onImportFile(file);
            }}
          />
        </div>
      </div>

      {notice ? (
        <p
          role="status"
          className={
            notice.error
              ? 'mt-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800'
              : 'mt-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm'
          }
        >
          {notice.text}
        </p>
      ) : null}

      {drafts.length === 0 ? (
        <div className="mt-10 rounded-3xl bg-[var(--surface-2)] px-6 py-16 text-center text-[var(--muted)]">
          <p>{t('projects.empty')}</p>
          <Link
            prefetch={false}
            href="/gallery"
            className="pcs-btn pcs-btn--primary pcs-btn--pill mt-6"
          >
            {t('landing.start')}
          </Link>
        </div>
      ) : (
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {drafts.map((draft) => {
            const displayTitle =
              draft.title === String(draft.year)
                ? t('projects.untitled', { year: draft.year })
                : draft.title;
            return (
              <li key={draft.id} className="flex flex-col rounded-2xl bg-[var(--surface-2)] p-5">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" className="text-left" onClick={() => onOpen(draft.id)}>
                    <span className="pcs-display block text-[1.25rem] leading-tight">
                      {displayTitle}
                    </span>
                    <span className="mt-1 block text-sm text-[var(--muted)]">
                      {t('projects.pagesCount', { count: draft.pages })} · {draft.year}
                    </span>
                  </button>
                </div>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  {draft.updatedAt
                    ? t('projects.updatedAt', {
                        date: formatUpdatedAt(draft.updatedAt, locale),
                      })
                    : ''}
                </p>
                <div className="mt-auto flex flex-wrap items-center gap-1 pt-4">
                  <button
                    type="button"
                    className="pcs-btn pcs-btn--pill flex-1 text-sm"
                    onClick={() => onOpen(draft.id)}
                  >
                    <FolderOpen size={14} /> {t('projects.open')}
                  </button>
                  <button
                    type="button"
                    className="pcs-btn pcs-btn--ghost pcs-btn--icon"
                    onClick={() => onDuplicate(draft.id)}
                    aria-label={t('projects.duplicate')}
                    title={t('projects.duplicate')}
                  >
                    <Copy size={14} />
                  </button>
                  <button
                    type="button"
                    className="pcs-btn pcs-btn--ghost pcs-btn--icon"
                    onClick={() => onSave(draft.id)}
                    aria-label={t('projects.saveToFile')}
                    title={t('projects.saveToFile')}
                  >
                    <Download size={14} />
                  </button>
                  <button
                    type="button"
                    className="pcs-btn pcs-btn--ghost pcs-btn--icon"
                    onClick={() => void onPack(draft.id)}
                    aria-label={t('projects.packFile')}
                    title={t('projects.packFile')}
                  >
                    <FileArchive size={14} />
                  </button>
                  <button
                    type="button"
                    className="pcs-btn pcs-btn--ghost pcs-btn--icon pcs-btn--danger"
                    onClick={() => onDelete(draft.id, displayTitle)}
                    aria-label={t('projects.delete')}
                    title={t('projects.delete')}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
