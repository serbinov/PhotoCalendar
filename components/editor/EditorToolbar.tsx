'use client';

import {
  Download,
  FileJson,
  FolderOpen,
  Redo2,
  Save,
  Undo2,
  ZoomIn,
  ZoomOut,
  Maximize,
} from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import { LocaleSwitcher } from '@/components/ui/LocaleSwitcher';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { cn } from '@/lib/utils';

export interface EditorToolbarProps {
  title: string;
  dirty: boolean;
  canUndo: boolean;
  canRedo: boolean;
  zoom: number;
  onUndo: () => void;
  onRedo: () => void;
  onZoom: (zoom: number) => void;
  onSave: () => void;
  onSavePack: () => void;
  onOpen: () => void;
  onExportPdf: () => void;
}

export function EditorToolbar({
  title,
  dirty,
  canUndo,
  canRedo,
  zoom,
  onUndo,
  onRedo,
  onZoom,
  onSave,
  onSavePack,
  onOpen,
  onExportPdf,
}: EditorToolbarProps) {
  const { t } = useT();
  return (
    <header className="pcs-no-print flex h-14 items-center gap-2 border-b border-[var(--border)] bg-[var(--surface)] px-3">
      <div className="flex min-w-0 items-center gap-2">
        <span
          aria-hidden
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--primary)] text-xs font-bold text-[var(--primary-contrast)]"
        >
          27
        </span>
        <span className="truncate text-sm font-semibold">{title}</span>
        <span
          className={cn(
            'h-2 w-2 shrink-0 rounded-full',
            dirty ? 'bg-[var(--accent)]' : 'bg-[var(--success)]',
          )}
          title={dirty ? t('editor.autoSavePending') : t('editor.autoSaveSaved', { time: '' })}
        />
      </div>

      <div className="mx-2 flex items-center gap-1">
        <button
          type="button"
          className="pcs-btn pcs-btn--ghost pcs-btn--icon"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label={t('common.undo')}
          title={t('common.undo')}
        >
          <Undo2 size={16} />
        </button>
        <button
          type="button"
          className="pcs-btn pcs-btn--ghost pcs-btn--icon"
          onClick={onRedo}
          disabled={!canRedo}
          aria-label={t('common.redo')}
          title={t('common.redo')}
        >
          <Redo2 size={16} />
        </button>
      </div>

      <div className="hidden items-center gap-1 md:flex">
        <button
          type="button"
          className="pcs-btn pcs-btn--ghost pcs-btn--icon"
          onClick={() => onZoom(zoom - 0.1)}
          aria-label={t('common.zoomOut')}
        >
          <ZoomOut size={16} />
        </button>
        <button
          type="button"
          className="pcs-btn pcs-btn--ghost px-2 text-xs tabular-nums"
          onClick={() => onZoom(1)}
          title={t('editor.actualSize')}
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          className="pcs-btn pcs-btn--ghost pcs-btn--icon"
          onClick={() => onZoom(zoom + 0.1)}
          aria-label={t('common.zoomIn')}
        >
          <ZoomIn size={16} />
        </button>
        <button
          type="button"
          className="pcs-btn pcs-btn--ghost pcs-btn--icon"
          onClick={() => onZoom(0.75)}
          title={t('editor.fitPage')}
        >
          <Maximize size={16} />
        </button>
      </div>

      <div className="ml-auto flex items-center gap-1">
        <LocaleSwitcher />
        <ThemeToggle />
        <button type="button" className="pcs-btn" onClick={onOpen} title={t('projects.openFile')}>
          <FolderOpen size={16} />
          <span className="hidden lg:inline">{t('projects.open')}</span>
        </button>
        <button type="button" className="pcs-btn" onClick={onSave} title={t('projects.saveToFile')}>
          <Save size={16} />
          <span className="hidden lg:inline">{t('common.save')}</span>
        </button>
        <button
          type="button"
          className="pcs-btn hidden xl:inline-flex"
          onClick={onSavePack}
          title={t('projects.packFile')}
        >
          <FileJson size={16} />
        </button>
        <button type="button" className="pcs-btn pcs-btn--primary" onClick={onExportPdf}>
          <Download size={16} />
          <span className="hidden sm:inline">{t('export.pdf')}</span>
        </button>
      </div>
    </header>
  );
}
