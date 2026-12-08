'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Copy, FolderOpen, Plus, Trash2 } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import type { Locale } from '@/lib/i18n';
import type { ProjectDoc } from '@/types';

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

export function ProjectsPage() {
  const { t, locale } = useT();
  const router = useRouter();
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);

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
    <div className="mx-auto w-full max-w-5xl px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="pcs-display text-3xl">{t('projects.title')}</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">{t('projects.subtitle')}</p>
        </div>
        <Link prefetch={false} href="/gallery" className="pcs-btn pcs-btn--primary">
          <Plus size={16} /> {t('projects.new')}
        </Link>
      </div>

      {drafts.length === 0 ? (
        <div className="pcs-card mt-8 p-8 text-center text-sm text-[var(--muted)]">
          <p>{t('projects.empty')}</p>
          <Link prefetch={false} href="/gallery" className="pcs-btn pcs-btn--primary mt-4">
            {t('landing.start')}
          </Link>
        </div>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {drafts.map((draft) => {
            const displayTitle =
              draft.title === String(draft.year)
                ? t('projects.untitled', { year: draft.year })
                : draft.title;
            return (
              <li key={draft.id} className="pcs-card flex flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <button type="button" className="text-left" onClick={() => onOpen(draft.id)}>
                    <span className="block text-base font-semibold">{displayTitle}</span>
                    <span className="mt-1 block text-xs text-[var(--muted)]">
                      {t('projects.pagesCount', { count: draft.pages })} · {draft.year}
                    </span>
                  </button>
                </div>
                <p className="mt-2 text-xs text-[var(--muted)]">
                  {draft.updatedAt
                    ? t('projects.updatedAt', {
                        date: formatUpdatedAt(draft.updatedAt, locale),
                      })
                    : ''}
                </p>
                <div className="mt-3 flex gap-1">
                  <button
                    type="button"
                    className="pcs-btn flex-1 text-xs"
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
