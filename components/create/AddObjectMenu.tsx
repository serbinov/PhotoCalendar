'use client';

import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ImagePlus, Plus, Shapes, Smile, Table2, Type } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import type { ObjectInsertType } from './ObjectEditor';

const ADD_OBJECTS: Array<{ type: ObjectInsertType; labelKey: string; icon: typeof Type }> = [
  { type: 'text', labelKey: 'objectEditor.addText', icon: Type },
  { type: 'photo', labelKey: 'objectEditor.addPhoto', icon: ImagePlus },
  { type: 'calendar', labelKey: 'objectEditor.addCalendar', icon: CalendarDays },
  { type: 'table', labelKey: 'objectEditor.addTable', icon: Table2 },
  { type: 'shape', labelKey: 'objectEditor.addShape', icon: Shapes },
  { type: 'emoji', labelKey: 'objectEditor.addEmoji', icon: Smile },
];

export function AddObjectMenu({ onInsert }: { onInsert: (type: ObjectInsertType) => void }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div ref={rootRef} data-testid="add-object" className="pcs-card relative p-3">
      <button
        type="button"
        className="pcs-btn pcs-btn--primary w-full"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Plus size={15} />
        {t('objectEditor.add')}
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute inset-x-3 top-full z-[200] mt-1 grid grid-cols-2 gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1.5 shadow-[var(--shadow-lift)]"
        >
          {ADD_OBJECTS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.type}
                type="button"
                role="menuitem"
                className="flex min-h-10 items-center gap-2 rounded-lg px-2 py-2 text-left text-sm font-semibold hover:bg-[var(--surface-2)]"
                onClick={() => {
                  setOpen(false);
                  onInsert(item.type);
                }}
              >
                <Icon size={16} className="text-[var(--primary)]" />
                {t(item.labelKey)}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
