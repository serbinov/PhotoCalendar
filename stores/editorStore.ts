'use client';

import { create } from 'zustand';
import { applyPatches, enablePatches, produceWithPatches, type Patch } from 'immer';
import type { ObjNode, ObjectId, Page, ProjectDoc } from '@/types';
import { HistoryStack } from '@/core/editor/history';
import { uid } from '@/lib/utils';

enablePatches();

export type EditorTool = 'select' | 'hand' | 'text';

interface EditorState {
  doc: ProjectDoc | null;
  pageIndex: number;
  selectedIds: ObjectId[];
  tool: EditorTool;
  zoom: number;
  guidesVisible: boolean;
  snappingEnabled: boolean;
  dirty: boolean;

  setDoc: (doc: ProjectDoc) => void;
  setPageIndex: (index: number) => void;
  setTool: (tool: EditorTool) => void;
  setZoom: (zoom: number) => void;
  toggleSnapping: () => void;
  toggleGuides: () => void;
  select: (ids: ObjectId[]) => void;
  selectOne: (id: ObjectId) => void;
  clearSelection: () => void;
  mutatePage: (recipe: (page: Page, doc: ProjectDoc) => void, label: string) => void;
  addObject: (node: ObjNode, label?: string) => void;
  updateObject: (id: ObjectId, patch: Partial<ObjNode>, label?: string) => void;
  addPhoto: (ref: import('@/types').PhotoRef) => void;
  removeSelected: () => void;
  duplicateSelected: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: () => boolean;
  canRedo: () => boolean;
  currentPage: () => Page | null;
  selectedObjects: () => ObjNode[];
}

const history = new HistoryStack(100);

export const useEditorStore = create<EditorState>()((set, get) => {
  const mutatePage: EditorState['mutatePage'] = (recipe, label) => {
    const state = get();
    if (!state.doc) return;
    const pageIndex = state.pageIndex;
    const [next, patches, inverse] = produceWithPatches(state.doc, (draft) => {
      const page = draft.pages[pageIndex];
      if (page) recipe(page as Page, draft as ProjectDoc);
    });
    if (!patches.length) return;
    const redo = patches as Patch[];
    const undo = inverse as Patch[];
    history.push({
      label,
      redo: () => set({ doc: applyPatches(get().doc as ProjectDoc, redo) as ProjectDoc, selectedIds: [] }),
      undo: () => set({ doc: applyPatches(get().doc as ProjectDoc, undo) as ProjectDoc, selectedIds: [] }),
    });
    set({ doc: next as ProjectDoc, dirty: true });
  };

  return {
    doc: null,
    pageIndex: 0,
    selectedIds: [],
    tool: 'select',
    zoom: 1,
    guidesVisible: true,
    snappingEnabled: true,
    dirty: false,

    setDoc: (doc) => set({ doc, pageIndex: 0, selectedIds: [], dirty: false }),
    setPageIndex: (pageIndex) => set({ pageIndex, selectedIds: [] }),
    setTool: (tool) => set({ tool }),
    setZoom: (zoom) => set({ zoom: Math.min(4, Math.max(0.25, zoom)) }),
    toggleSnapping: () => set({ snappingEnabled: !get().snappingEnabled }),
    toggleGuides: () => set({ guidesVisible: !get().guidesVisible }),
    select: (ids) => set({ selectedIds: ids }),
    selectOne: (id) => set({ selectedIds: [id] }),
    clearSelection: () => set({ selectedIds: [] }),

    mutatePage,

    addObject: (node, label = 'add') => {
      mutatePage((page) => {
        page.objects.push({ ...node, z: page.objects.length });
      }, label);
      set({ selectedIds: [node.id] });
    },

    updateObject: (id, patch, label = 'update') => {
      mutatePage((page) => {
        const node = page.objects.find((o) => o.id === id);
        if (node) Object.assign(node, patch);
      }, label);
    },

    addPhoto: (ref) => {
      const state = get();
      if (!state.doc) return;
      if (state.doc.photos.some((p) => p.id === ref.id)) return;
      set({ doc: { ...state.doc, photos: [...state.doc.photos, ref], updatedAt: new Date().toISOString() }, dirty: true });
    },

    removeSelected: () => {
      const ids = get().selectedIds;
      if (!ids.length) return;
      mutatePage((page) => {
        page.objects = page.objects.filter((o) => !ids.includes(o.id));
      }, 'delete');
      set({ selectedIds: [] });
    },

    duplicateSelected: () => {
      const ids = get().selectedIds;
      if (!ids.length) return;
      const newIds: ObjectId[] = [];
      mutatePage((page) => {
        const copies = page.objects
          .filter((o) => ids.includes(o.id))
          .map((o) => {
            const copy = structuredClone(o) as ObjNode;
            copy.id = uid(o.kind);
            copy.transform = { ...copy.transform, x: copy.transform.x + 5, y: copy.transform.y + 5 };
            copy.z = page.objects.length + newIds.length;
            newIds.push(copy.id);
            return copy;
          });
        page.objects.push(...copies);
      }, 'duplicate');
      set({ selectedIds: newIds });
    },

    undo: () => {
      history.undo();
    },
    redo: () => {
      history.redo();
    },
    canUndo: () => history.canUndo,
    canRedo: () => history.canRedo,

    currentPage: () => get().doc?.pages[get().pageIndex] ?? null,
    selectedObjects: () => {
      const page = get().doc?.pages[get().pageIndex];
      if (!page) return [];
      const ids = get().selectedIds;
      return page.objects.filter((o) => ids.includes(o.id));
    },
  };
});
