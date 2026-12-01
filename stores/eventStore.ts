'use client';

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { createEvent, removeEvent, sortEvents, updateEvent } from '@/core/events/eventEngine';
import type { CreateEventInput } from '@/core/events/eventEngine';
import type { EventItem } from '@/types/project';

export const EVENTS_STORAGE_KEY = 'pcs.events';

/** Ids are derived from the person + date so the demo seed stays stable and import-safe. */
export const DEMO_EVENTS: readonly EventItem[] = [
  createEvent({ id: 'ev_demo_anna', person: 'Анна', kind: 'birthday', day: 12, month: 4 }),
  createEvent({ id: 'ev_demo_misha', person: 'Миша', kind: 'birthday', day: 3, month: 6 }),
  createEvent({ id: 'ev_demo_olga', person: 'Ольга', kind: 'birthday', day: 24, month: 10 }),
];

export type EventPatch = Parameters<typeof updateEvent>[2];

interface EventState {
  events: EventItem[];
  add: (input: CreateEventInput) => EventItem;
  addMany: (events: EventItem[]) => void;
  update: (id: string, patch: EventPatch) => void;
  remove: (id: string) => void;
  setAll: (events: EventItem[]) => void;
}

export const useEventStore = create<EventState>()(
  persist(
    (set) => ({
      events: [...DEMO_EVENTS],
      add: (input) => {
        const event = createEvent(input);
        set((state) => ({ events: sortEvents([...state.events, event]) }));
        return event;
      },
      addMany: (incoming) => {
        if (!incoming.length) return;
        set((state) => ({ events: sortEvents([...state.events, ...incoming]) }));
      },
      update: (id, patch) => {
        set((state) => ({ events: sortEvents(updateEvent(state.events, id, patch)) }));
      },
      remove: (id) => {
        set((state) => ({ events: removeEvent(state.events, id) }));
      },
      setAll: (next) => {
        set({ events: sortEvents(next) });
      },
    }),
    {
      name: EVENTS_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ events: state.events }),
      merge: (persisted, current) => {
        const stored = (persisted as Partial<EventState> | undefined)?.events;
        return {
          ...current,
          events: Array.isArray(stored) ? sortEvents(stored) : current.events,
        };
      },
    },
  ),
);
