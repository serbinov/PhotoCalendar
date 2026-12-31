'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Copy,
  Download,
  FileArchive,
  FolderOpen,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { PageThumb } from '@/components/create/PageThumb';
import { FormatScene } from '@/components/marketing/FormatMockup';
import { InteriorPhoto } from '@/components/marketing/InteriorPhoto';
import { useT } from '@/components/ui/I18nProvider';
import { PageHero } from '@/components/ui/PageHero';
import { componentTrimMm, findProfile } from '@/core/print/printProfiles';
import { photoManager } from '@/core/photos/photoManager';
import { buildProjectBundle, parseProjectBundle, rewriteImportedPhotos } from '@/lib/projectBundle';
import { cloneImportedProject, parseProjectFile, projectFileName } from '@/lib/projectFile';
import { LANDING_PHOTOS } from '@/lib/landingPhotos';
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
  cover: ProjectDoc | null;
}

/** Only documents the renderer understands get a picture; the rest stay text-only. */
function coverDoc(doc: ProjectDoc): ProjectDoc | null {
  const page = doc.pages?.[0];
  const profile = findProfile(doc.printProfileId);
  if (!profile || !page?.components?.kind || !Array.isArray(page.objects)) return null;
  const trim = componentTrimMm(profile, page.components.kind);
  return trim.w === profile.pageTrimMm.w && trim.h === profile.pageTrimMm.h ? doc : null;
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
        cover: coverDoc(doc),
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
    <div>
      <PageHero
        title={t('projects.title')}
        subtitle={t('projects.subtitle')}
        photo={LANDING_PHOTOS.collection}
      >
        <Link
          prefetch={false}
          href="/gallery"
          className="pcs-btn pcs-btn--pill pcs-btn--hero pcs-btn--on-primary max-sm:w-full"
        >
          <Plus size={18} aria-hidden="true" /> {t('projects.new')}
        </Link>
        <button
          type="button"
          className="pcs-btn pcs-btn--pill pcs-btn--hero pcs-btn--on-dark max-sm:w-full"
          onClick={() => fileRef.current?.click()}
        >
          <Upload size={18} aria-hidden="true" /> {t('projects.openFile')}
        </button>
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
      </PageHero>

      <div className="pcs-wrap py-12 lg:py-16">
        {notice ? (
          <p
            role="status"
            className={
              notice.error
                ? 'mb-6 rounded-[var(--radius)] border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-4 py-2.5 text-sm text-[var(--danger)]'
                : 'mb-6 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-sm'
            }
          >
            {notice.text}
          </p>
        ) : null}

        {drafts.length === 0 ? (
          <div className="grid items-center gap-5 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 md:grid-cols-12 md:p-5 lg:gap-6 lg:p-6">
            <div className="aspect-[4/3] overflow-hidden rounded-[var(--radius-lg)] md:col-span-5">
              <InteriorPhoto
                photo={LANDING_PHOTOS.wallA3Portrait}
                sizes="(min-width: 1328px) 500px, (min-width: 768px) 40vw, 100vw"
              />
            </div>
            <div className="md:col-span-7 lg:pl-6">
              <h2 className="pcs-display pcs-h3">{t('projects.empty')}</h2>
              <p className="mt-3 text-[var(--muted)]">{t('projects.emptyHint')}</p>
              <Link
                prefetch={false}
                href="/gallery"
                className="pcs-btn pcs-btn--primary pcs-btn--pill pcs-btn--hero mt-6 max-sm:w-full"
              >
                {t('landing.start')}{' '}
                <ArrowRight size={18} className="pcs-arrow" aria-hidden="true" />
              </Link>
            </div>
          </div>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {drafts.map((draft) => {
              const displayTitle =
                draft.title === String(draft.year)
                  ? t('projects.untitled', { year: draft.year })
                  : draft.title;
              return (
                <li
                  key={draft.id}
                  className="flex flex-col rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-4 transition-colors hover:border-[var(--primary)]"
                >
                  {draft.cover ? (
                    <div className="relative mb-4 aspect-[4/3] overflow-hidden rounded-[var(--radius-lg)] bg-[var(--surface-2)]">
                      <FormatScene
                        profile={findProfile(draft.cover.printProfileId)!}
                        className="absolute inset-0"
                        face={
                          <PageThumb
                            doc={draft.cover}
                            pageIndex={0}
                            widthPx={320}
                            className="h-full w-full rounded-none"
                          />
                        }
                      />
                    </div>
                  ) : null}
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
    </div>
  );
}
