'use client';

import { CalendarDays, ImagePlus, Shapes, Smile, Table2, Type } from 'lucide-react';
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

export function AddObjectGrid({
  hint,
  onInsert,
}: {
  hint: string;
  onInsert: (type: ObjectInsertType) => void;
}) {
  const { t } = useT();
  return (
    <div data-testid="add-object" className="space-y-3">
      <p className="text-xs leading-snug text-[var(--muted)]">{hint}</p>
      <div className="grid grid-cols-2 gap-2">
        {ADD_OBJECTS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.type}
              type="button"
              className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-2 py-3 text-sm font-semibold transition hover:border-[var(--primary)]/60 hover:bg-[var(--primary)]/5 active:scale-[0.98]"
              onClick={() => onInsert(item.type)}
            >
              <Icon size={22} className="text-[var(--primary)]" aria-hidden="true" />
              {t(item.labelKey)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
