import type { Page } from '@/types/editor';
import type { ProjectDoc } from '@/types/project';
import { uid } from '@/lib/utils';
import { CURRENT_SCHEMA_VERSION, validateProjectDoc } from './schema';
import { ProjectMigrationError, deepClone, migrateProject } from './migrate';

export interface DeserializeResult {
  ok: boolean;
  doc?: ProjectDoc;
  migrated: boolean;
  error?: string;
  errors?: string[];
}

const COPY_SUFFIX: Record<string, string> = {
  ru: ' (копия)',
  en: ' (copy)',
};

export function serializeProject(doc: ProjectDoc): string {
  return JSON.stringify(doc, null, 2);
}

export function deserializeProject(text: string): DeserializeResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return {
      ok: false,
      migrated: false,
      error: `invalid-json: ${error instanceof Error ? error.message : String(error)}`,
    };
  }

  const initial = validateProjectDoc(parsed);
  if (!initial.ok) {
    return { ok: false, migrated: false, error: 'invalid-document', errors: initial.errors };
  }
  const sourceVersion = initial.doc.schemaVersion;

  let migrated: ProjectDoc;
  let applied: string[];
  try {
    ({ doc: migrated, applied } = migrateProject(parsed));
  } catch (error) {
    if (error instanceof ProjectMigrationError) {
      return { ok: false, migrated: false, error: `${error.code}: ${error.message}` };
    }
    return {
      ok: false,
      migrated: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }

  const final = validateProjectDoc(migrated);
  if (!final.ok) {
    return { ok: false, migrated: applied.length > 0, error: 'invalid-document', errors: final.errors };
  }

  return {
    ok: true,
    doc: final.doc,
    migrated: applied.length > 0 || final.doc.schemaVersion !== sourceVersion,
  };
}

const ID_FIELDS = new Set(['id', 'photoId', 'eventId', 'objectId', 'imageId']);

function remapValue(value: unknown, map: Map<string, string>): unknown {
  if (typeof value === 'string') return map.get(value) ?? value;
  if (Array.isArray(value)) return value.map((item) => remapValue(item, map));
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      result[key] = remapValue(child, map);
    }
    return result;
  }
  return value;
}

function remapPage(page: Page, map: Map<string, string>): Page {
  const copy = deepClone(page);
  const objects = (copy.objects as unknown[]).map((obj) => {
    if (obj && typeof obj === 'object') {
      const record = obj as unknown as Record<string, unknown>;
      const next: Record<string, unknown> = { ...record, id: map.get(String(record.id)) ?? record.id };
      for (const key of Object.keys(next)) {
        if (ID_FIELDS.has(key) && typeof next[key] === 'string') {
          next[key] = map.get(next[key] as string) ?? next[key];
        }
      }
      return next;
    }
    return remapValue(obj, map);
  });
  return {
    ...copy,
    id: map.get(copy.id) ?? copy.id,
    objects: objects as Page['objects'],
  };
}

export function cloneProject(doc: ProjectDoc): ProjectDoc {
  const copy = deepClone(doc);
  const map = new Map<string, string>();
  const regenerate = (oldId: string, prefix: string) => {
    if (!map.has(oldId)) map.set(oldId, uid(prefix));
    return map.get(oldId) as string;
  };

  copy.id = uid('prj');
  copy.createdAt = new Date().toISOString();
  copy.updatedAt = copy.createdAt;

  const suffix = COPY_SUFFIX[doc.meta.locale] ?? COPY_SUFFIX.en;
  copy.meta = { ...copy.meta, title: `${copy.meta.title}${suffix}` };

  for (const photo of copy.photos) regenerate(photo.id, 'pho');
  for (const page of copy.pages) {
    regenerate(page.id, 'pg');
    for (const obj of page.objects) regenerate(obj.id, 'obj');
  }
  for (const event of copy.events) regenerate(event.id, 'evt');
  for (const template of copy.customTemplates) {
    regenerate(template.id, 'tpl');
    if (template.page && Array.isArray(template.page.objects)) {
      for (const obj of template.page.objects) regenerate(obj.id, 'obj');
    }
  }

  copy.photos = copy.photos.map((photo) => ({ ...photo, id: map.get(photo.id) ?? photo.id }));
  copy.pages = copy.pages.map((page) => remapPage(page, map));
  copy.events = remapValue(copy.events, map) as ProjectDoc['events'];
  copy.customTemplates = remapValue(copy.customTemplates, map) as ProjectDoc['customTemplates'];

  return copy;
}

export function duplicatePage(doc: ProjectDoc, pageId: string): ProjectDoc {
  const index = doc.pages.findIndex((page) => page.id === pageId);
  if (index === -1) return doc;

  const source = doc.pages[index] as Page;
  const map = new Map<string, string>();
  map.set(source.id, uid('pg'));
  for (const obj of source.objects) map.set(obj.id, uid('obj'));

  const page = deepClone(source);
  page.id = map.get(source.id) as string;
  page.objects = page.objects.map((obj) => {
    const next = { ...obj, id: map.get(obj.id) ?? obj.id } as Page['objects'][number];
    const record = next as unknown as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      if (ID_FIELDS.has(key)) {
        const current = record[key];
        if (typeof current === 'string' && map.has(current)) {
          record[key] = map.get(current);
        }
      }
    }
    return next;
  });

  const pages = [...doc.pages];
  pages.splice(index + 1, 0, page);
  return touch({ ...doc, pages });
}

export function removePage(doc: ProjectDoc, pageId: string): ProjectDoc {
  const pages = doc.pages.filter((page) => page.id !== pageId);
  if (pages.length === doc.pages.length) return doc;
  return touch({ ...doc, pages });
}

export function reorderPages(doc: ProjectDoc, from: number, to: number): ProjectDoc {
  if (from === to) return doc;
  if (from < 0 || from >= doc.pages.length || to < 0 || to >= doc.pages.length) return doc;
  const pages = [...doc.pages];
  const [moved] = pages.splice(from, 1);
  if (!moved) return doc;
  pages.splice(to, 0, moved);
  return touch({ ...doc, pages });
}

export function swapPages(doc: ProjectDoc, a: number, b: number): ProjectDoc {
  if (a === b) return doc;
  if (a < 0 || a >= doc.pages.length || b < 0 || b >= doc.pages.length) return doc;
  const pages = [...doc.pages];
  const first = pages[a] as Page;
  const second = pages[b] as Page;
  pages[a] = second;
  pages[b] = first;
  return touch({ ...doc, pages });
}

export function touch(doc: ProjectDoc, now: string = new Date().toISOString()): ProjectDoc {
  return { ...doc, schemaVersion: doc.schemaVersion ?? CURRENT_SCHEMA_VERSION, updatedAt: now };
}
