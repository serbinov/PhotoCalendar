'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useEditorStore } from '@/stores/editorStore';
import { useT } from '@/components/ui/I18nProvider';
import { findProfile, getProfile, DEFAULT_PROFILE_ID } from '@/core/print/printProfiles';
import { createDraftProject } from './draftProject';
import { buildKrasochnoPages } from '@/core/templates/krasochno';
import { EditorToolbar } from './EditorToolbar';
import { LeftSidebar } from './LeftSidebar';
import { RightSidebar } from './RightSidebar';
import { PageStrip } from './PageStrip';
import {
  createBirthdayNode,
  createCalendarNode,
  createDecorNode,
  createPhotoNode,
  createQrNode,
  createTextNode,
} from '@/core/editor/nodeFactory';
import { openAnyFile, saveFile, savePack } from '@/core/projects/projectFile';
import { exportDocumentPdf } from '@/core/export/exportDocument';
import { deserializeProject } from '@/core/projects/projectService';
import { localDb } from '@/services/localDb';
import type { ObjNode, PhotoRef, ProjectDoc } from '@/types';
import { uid } from '@/lib/utils';
import { isLocale } from '@/lib/i18n';
import { flags } from '@/lib/flags';

const CanvasStage = dynamic(() => import('./CanvasStage').then((m) => m.CanvasStage), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center text-sm text-[var(--muted)]">…</div>
  ),
});

const DRAFT_KEY = 'pcs.activeProject';

function queryNumber(value: string | null, fallback: number): number {
  if (value === null || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

async function readDimensions(file: File): Promise<{ width: number; height: number }> {
  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file);
      const size = { width: bitmap.width, height: bitmap.height };
      bitmap.close?.();
      return size;
    }
  } catch {
    /* fall through */
  }
  return { width: 0, height: 0 };
}

function download(name: string, bytes: Uint8Array, mime: string) {
  const blob = new Blob([bytes.slice().buffer], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function EditorPage() {
  const { t, locale } = useT();
  const searchParams = useSearchParams();
  const doc = useEditorStore((s) => s.doc);
  const pageIndex = useEditorStore((s) => s.pageIndex);
  const selectedIds = useEditorStore((s) => s.selectedIds);
  const zoom = useEditorStore((s) => s.zoom);
  const dirty = useEditorStore((s) => s.dirty);
  const setDoc = useEditorStore((s) => s.setDoc);
  const setPageIndex = useEditorStore((s) => s.setPageIndex);
  const setZoom = useEditorStore((s) => s.setZoom);
  const select = useEditorStore((s) => s.select);
  const selectOne = useEditorStore((s) => s.selectOne);
  const clearSelection = useEditorStore((s) => s.clearSelection);
  const addObject = useEditorStore((s) => s.addObject);
  const updateObject = useEditorStore((s) => s.updateObject);
  const removeSelected = useEditorStore((s) => s.removeSelected);
  const duplicateSelected = useEditorStore((s) => s.duplicateSelected);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const addPhoto = useEditorStore((s) => s.addPhoto);
  const mutatePage = useEditorStore((s) => s.mutatePage);

  const urlsRef = useRef(new Map<string, string>());
  const blobsRef = useRef(new Map<string, Blob>());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Initialize the document from query params or a stored draft.
  useEffect(() => {
    if (useEditorStore.getState().doc) return;
    let cancelled = false;

    const requestedPage = Math.max(0, queryNumber(searchParams?.get('page'), 0));
    const applyPage = (target: ProjectDoc) => {
      if (requestedPage <= 0 || !target.pages.length) return;
      setTimeout(() => {
        const index = Math.min(requestedPage, target.pages.length - 1);
        useEditorStore.getState().setPageIndex(Math.max(0, index));
      }, 0);
    };

    const load = async () => {
      const projectId = searchParams?.get('project');
      if (projectId) {
        try {
          const stored = localStorage.getItem(`${DRAFT_KEY}.${projectId}`);
          if (stored) {
            const parsed = deserializeProject(stored);
            if (parsed.ok && parsed.doc) {
              if (!cancelled) {
                setDoc(parsed.doc);
                applyPage(parsed.doc);
              }
              return;
            }
          }
        } catch {
          /* ignore */
        }
      }

      const photoIds = (searchParams?.get('photos') ?? '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);
      const photoRefs: PhotoRef[] = [];
      for (const id of photoIds) {
        try {
          const record = await localDb.getPhoto(id);
          if (record) photoRefs.push(record.ref);
        } catch {
          /* ignore a missing photo */
        }
      }
      if (cancelled) return;

      const profile =
        findProfile(searchParams?.get('profile') ?? '') ?? getProfile(DEFAULT_PROFILE_ID);
      const year = queryNumber(searchParams?.get('year'), 2027);
      const firstMonth = Math.min(11, Math.max(0, queryNumber(searchParams?.get('firstMonth'), 0)));
      const weekStartsOn = queryNumber(searchParams?.get('weekStartsOn'), 1) === 0 ? 0 : 1;
      const localeParam = searchParams?.get('locale');
      const docLocale = localeParam && isLocale(localeParam) ? localeParam : locale;
      const styleId = searchParams?.get('style') || undefined;
      const draft = createDraftProject({
        profile,
        year,
        firstMonth,
        weekStartsOn,
        locale: docLocale,
        auto: searchParams?.get('auto') === '1',
        author: searchParams?.get('author') ?? undefined,
        studio: searchParams?.get('studio') ?? undefined,
        title: searchParams?.get('title') ?? undefined,
        template: searchParams?.get('template') === 'krasochno' ? 'krasochno' : 'classic',
        styleId,
        photos: photoRefs,
      });
      setDoc(draft);
      applyPage(draft);
    };

    void load();
    return () => {
      cancelled = true;
    };
  }, [searchParams, setDoc, locale]);

  // Load photo bitmaps stored in IndexedDB (projects created by the wizard).
  const [, setPhotoTick] = useState(0);
  useEffect(() => {
    if (!doc) return;
    const missing = doc.photos.filter((photo) => !urlsRef.current.has(photo.id));
    if (!missing.length) return;
    let cancelled = false;
    void (async () => {
      let changed = false;
      for (const photo of missing) {
        try {
          const record = await localDb.getPhoto(photo.id);
          if (cancelled) return;
          if (record) {
            urlsRef.current.set(photo.id, URL.createObjectURL(record.blob));
            changed = true;
          }
        } catch {
          /* ignore */
        }
      }
      if (changed && !cancelled) setPhotoTick((tick) => tick + 1);
    })();
    return () => {
      cancelled = true;
    };
  }, [doc]);

  // Persist a working copy so a reload does not lose the project.
  useEffect(() => {
    if (!doc) return;
    try {
      localStorage.setItem(`${DRAFT_KEY}.${doc.id}`, JSON.stringify(doc));
    } catch {
      /* quota */
    }
  }, [doc]);

  const profile = useMemo(
    () =>
      doc
        ? (findProfile(doc.printProfileId) ?? getProfile(DEFAULT_PROFILE_ID))
        : getProfile(DEFAULT_PROFILE_ID),
    [doc],
  );
  const page = doc?.pages[pageIndex] ?? null;
  const selected = useMemo(
    () => (page ? page.objects.filter((o) => selectedIds.includes(o.id)) : []),
    [page, selectedIds],
  );
  const photos = doc?.photos ?? [];

  const getUrl = useCallback((photoId: string) => urlsRef.current.get(photoId), []);

  const onImport = useCallback(
    async (files: FileList | null) => {
      if (!files) return;
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) continue;
        const { width, height } = await readDimensions(file);
        const id = uid('photo');
        const url = URL.createObjectURL(file);
        urlsRef.current.set(id, url);
        blobsRef.current.set(id, file);
        const ref: PhotoRef = {
          id,
          fileName: file.name,
          mimeType: file.type || 'image/jpeg',
          width,
          height,
          size: file.size,
          createdAt: new Date().toISOString(),
        };
        addPhoto(ref);
      }
    },
    [addPhoto],
  );

  const addPhotoNode = useCallback(
    (photoId: string) => {
      if (!page) return;
      const w = profile.pageTrimMm.w * 0.5;
      const h = w * 0.66;
      addObject(
        createPhotoNode({
          photoId,
          transform: {
            x: (profile.pageTrimMm.w - w) / 2,
            y: (profile.pageTrimMm.h - h) / 2,
            w,
            h,
            rotation: 0,
          },
        }),
        'add-photo',
      );
    },
    [addObject, page, profile],
  );

  const addText = useCallback(() => {
    if (!page) return;
    addObject(
      createTextNode({
        text: t('editor.text'),
        transform: {
          x: profile.pageTrimMm.w * 0.2,
          y: profile.pageTrimMm.h * 0.45,
          w: profile.pageTrimMm.w * 0.6,
          h: 14,
          rotation: 0,
        },
      }),
      'add-text',
    );
  }, [addObject, page, profile, t]);

  const addCalendar = useCallback(() => {
    if (!page) return;
    addObject(
      createCalendarNode({
        layout: 'month',
        month: page.month ?? 0,
        weekStartsOn: doc?.calendar.weekStartsOn ?? 1,
        transform: {
          x: profile.safeMm,
          y: profile.pageTrimMm.h * 0.4,
          w: profile.pageTrimMm.w - profile.safeMm * 2,
          h: profile.pageTrimMm.h * 0.5,
          rotation: 0,
        },
      }),
      'add-calendar',
    );
  }, [addObject, doc, page, profile]);

  const addBirthday = useCallback(() => {
    if (!page) return;
    const event = doc?.events.find((e) => e.date.month === (page.month ?? 0));
    addObject(
      createBirthdayNode({
        eventId: event?.id ?? uid('event'),
        person: event?.person ?? t('editor.birthday'),
        dayLabel: t('editor.birthday'),
        transform: {
          x: profile.safeMm,
          y: profile.safeMm,
          w: profile.pageTrimMm.w * 0.4,
          h: 8,
          rotation: 0,
        },
      }),
      'add-birthday',
    );
  }, [addObject, doc, page, profile, t]);

  const addShape = useCallback(() => {
    if (!page) return;
    addObject(
      createDecorNode({
        shape: 'rect',
        fill: '#fde68a',
        transform: {
          x: profile.pageTrimMm.w * 0.3,
          y: profile.pageTrimMm.h * 0.3,
          w: 40,
          h: 20,
          rotation: 0,
        },
      }),
      'add-shape',
    );
  }, [addObject, page, profile]);

  const addQr = useCallback(() => {
    if (!page) return;
    addObject(
      createQrNode({
        value: '',
        transform: {
          x: profile.pageTrimMm.w - 35,
          y: profile.pageTrimMm.h - 35,
          w: 25,
          h: 25,
          rotation: 0,
        },
      }),
      'add-qr',
    );
  }, [addObject, page, profile]);

  const onChangeObject = useCallback(
    (id: string, patch: Partial<ObjNode>) => {
      updateObject(id, patch, 'transform');
    },
    [updateObject],
  );

  const onSave = useCallback(() => {
    if (!doc) return;
    download(`${doc.meta.title || 'calendar'}.pcal`, saveFile(doc), 'application/json');
  }, [doc]);

  const onSavePack = useCallback(async () => {
    if (!doc) return;
    const bytes = await savePack(doc, async (id) => {
      const blob = blobsRef.current.get(id);
      return blob ? new Uint8Array(await blob.arrayBuffer()) : undefined;
    });
    download(`${doc.meta.title || 'calendar'}.pcalz`, bytes, 'application/zip');
  }, [doc]);

  const onApplyKrasochno = useCallback(() => {
    if (!doc) return;
    const pages = buildKrasochnoPages({
      profile,
      year: doc.calendar.year,
      weekStartsOn: doc.calendar.weekStartsOn,
      locale,
      photos: doc.photos,
      author: doc.meta.author,
      studio: doc.meta.studio,
      title: doc.meta.title,
    });
    useEditorStore.setState((state) => ({
      ...state,
      doc: state.doc ? { ...state.doc, pages, updatedAt: new Date().toISOString() } : state.doc,
      pageIndex: 0,
      selectedIds: [],
      dirty: true,
    }));
    setBanner(t('editor.templateApplied'));
  }, [doc, profile, locale, t]);

  const onOpen = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const onFilePicked = useCallback(
    async (files: FileList | null) => {
      const file = files?.[0];
      if (!file) return;
      const bytes = new Uint8Array(await file.arrayBuffer());
      const result = await openAnyFile(file.name, bytes, async (id, data, mime) => {
        const blob = new Blob([data.slice().buffer], { type: mime });
        blobsRef.current.set(id, blob);
        urlsRef.current.set(id, URL.createObjectURL(blob));
      });
      if (result.ok && result.doc) {
        setDoc(result.doc);
        setBanner(t('projects.imported'));
      } else {
        setBanner(t('projects.invalidFile'));
      }
    },
    [setDoc, t],
  );

  const onExportPdf = useCallback(async () => {
    if (!doc) return;
    const dpi = flags.paymentsEnabled ? 300 : 96;
    setBanner(t('export.progress', { done: 0, total: doc.pages.length }));
    try {
      const result = await exportDocumentPdf(doc, {
        dpi,
        withCropMarks: true,
        loadImage: async (photoId) => {
          const url = urlsRef.current.get(photoId);
          if (!url) return undefined;
          return await new Promise<HTMLImageElement | undefined>((resolve) => {
            const img = new window.Image();
            img.onload = () => resolve(img);
            img.onerror = () => resolve(undefined);
            img.src = url;
          });
        },
      });
      download(`${doc.meta.title || 'calendar'}.pdf`, result.bytes, 'application/pdf');
      setBanner(
        flags.paymentsEnabled
          ? t('export.done', { name: `${doc.meta.title}.pdf` })
          : `${t('export.preview')}: ${t('export.previewWatermark')} · ${t('export.pdf')}`,
      );
    } catch {
      setBanner(t('export.failed'));
    }
  }, [doc, t]);

  // Keyboard shortcuts.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      )
        return;
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (mod && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      } else if (mod && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        duplicateSelected();
      } else if (event.key === 'Delete' || event.key === 'Backspace') {
        if (selectedIds.length) {
          event.preventDefault();
          removeSelected();
        }
      } else if (event.key === 'Escape') {
        clearSelection();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [undo, redo, duplicateSelected, removeSelected, clearSelection, selectedIds.length]);

  const onToggleLock = useCallback(
    (id: string, locked: boolean) => {
      updateObject(id, { locked }, 'lock');
    },
    [updateObject],
  );

  const onBringFront = useCallback(() => {
    if (!page || !selected.length) return;
    const maxZ = Math.max(...page.objects.map((o) => o.z), 0);
    mutatePage((p) => {
      selected.forEach((node, index) => {
        const target = p.objects.find((o) => o.id === node.id);
        if (target) target.z = maxZ + index + 1;
      });
    }, 'bring-front');
  }, [mutatePage, page, selected]);

  const onSendBack = useCallback(() => {
    if (!selected.length) return;
    mutatePage((p) => {
      selected.forEach((node, index) => {
        const target = p.objects.find((o) => o.id === node.id);
        if (target) target.z = -index - 1;
      });
    }, 'send-back');
  }, [mutatePage, selected]);

  const onDuplicatePage = useCallback(() => {
    if (!doc || !page) return;
    const copy = structuredClone(page);
    copy.id = uid('page');
    copy.objects = copy.objects.map((o) => ({ ...o, id: uid(o.kind) }));
    useEditorStore.setState((state) => {
      if (!state.doc) return state;
      const pages = [...state.doc.pages];
      pages.splice(pageIndex + 1, 0, copy);
      return {
        ...state,
        doc: { ...state.doc, pages, updatedAt: new Date().toISOString() },
        pageIndex: pageIndex + 1,
        selectedIds: [],
      };
    });
  }, [doc, page, pageIndex]);

  if (!doc || !page) {
    return (
      <div className="flex h-screen items-center justify-center text-sm text-[var(--muted)]">
        {t('common.loading')}
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-[var(--bg)]">
      <EditorToolbar
        title={doc.meta.title || t('editor.title')}
        dirty={dirty}
        canUndo={useEditorStore.getState().canUndo()}
        canRedo={useEditorStore.getState().canRedo()}
        zoom={zoom}
        onUndo={undo}
        onRedo={redo}
        onZoom={setZoom}
        onSave={onSave}
        onSavePack={onSavePack}
        onOpen={onOpen}
        onExportPdf={onExportPdf}
      />

      {banner ? (
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--surface-2)] px-4 py-2 text-xs">
          <span>{banner}</span>
          <button
            type="button"
            className="pcs-btn pcs-btn--ghost px-2 py-1"
            onClick={() => setBanner(null)}
          >
            {t('common.close')}
          </button>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        <LeftSidebar
          photos={photos}
          getUrl={getUrl}
          onImport={onImport}
          onAddPhoto={addPhotoNode}
          onAddText={addText}
          onAddCalendar={addCalendar}
          onAddBirthday={addBirthday}
          onAddShape={addShape}
          onAddQr={addQr}
          onApplyKrasochno={onApplyKrasochno}
        />

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-1 overflow-auto bg-[var(--surface-2)] p-4">
            <div className="m-auto">
              <CanvasStage
                page={page}
                profile={profile}
                year={doc.calendar.year}
                locale={locale}
                zoom={zoom}
                selectedIds={selectedIds}
                onSelect={(id, additive) =>
                  additive ? select([...new Set([...selectedIds, id])]) : selectOne(id)
                }
                onClearSelection={clearSelection}
                onChangeObject={onChangeObject}
                getPhotoUrl={getUrl}
              />
            </div>
          </div>
          <PageStrip
            pages={doc.pages}
            pageIndex={pageIndex}
            locale={locale}
            onSelect={setPageIndex}
            onDuplicate={onDuplicatePage}
          />
        </div>

        <RightSidebar
          page={page}
          profile={profile}
          selected={selected}
          onChange={onChangeObject}
          onDelete={removeSelected}
          onDuplicate={duplicateSelected}
          onBringFront={onBringFront}
          onSendBack={onSendBack}
          onToggleLock={onToggleLock}
        />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".pcal,.pcalz,application/json,application/zip"
        className="hidden"
        onChange={(event) => onFilePicked(event.target.files)}
      />
    </div>
  );
}
