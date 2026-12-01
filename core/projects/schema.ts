import type { Page, ObjNode, PageRole, ObjectTransform } from '@/types/editor';
import type { EventItem, PhotoRef, ProjectDoc } from '@/types/project';
import type { PrintFamily } from '@/types/print';
import { findProfile, getProfile } from '@/core/print/printProfiles';
import { uid } from '@/lib/utils';

export const CURRENT_SCHEMA_VERSION = 1;

/** Oldest schema version this build is able to migrate from (pre-versioned docs). */
export const MIN_SCHEMA_VERSION = 0;

export const EMPTY_PROJECT_DEFAULTS = {
  year: 2027,
  weekStartsOn: 1 as const,
  firstMonth: 0,
  locale: 'ru',
} as const;

export const PAGE_ROLES: readonly PageRole[] = ['cover', 'month', 'final', 'backing', 'ribbon', 'base'];

const OBJECT_KINDS = [
  'photo',
  'text',
  'calendar',
  'decor',
  'background',
  'birthday',
  'eventIcon',
  'qr',
  'dieline',
  'sticker',
] as const;

const EVENT_KINDS = ['birthday', 'anniversary', 'holiday', 'custom'] as const;
const EVENT_DISPLAY = ['cell', 'label'] as const;
const TEMPLATE_ROLES = ['cover', 'month', 'final', 'poster'] as const;
const PRINT_FAMILIES = ['flip', 'desk', 'poster'] as const;

const POLLUTION_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export type ValidationResult = { ok: true; doc: ProjectDoc } | { ok: false; errors: string[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function hasPollutionKey(value: unknown, path = '$'): string | undefined {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const found = hasPollutionKey(value[i], `${path}[${i}]`);
      if (found) return found;
    }
    return undefined;
  }
  if (isRecord(value)) {
    for (const key of Object.keys(value)) {
      if (POLLUTION_KEYS.has(key)) return `${path}.${key}`;
      const found = hasPollutionKey(value[key], `${path}.${key}`);
      if (found) return found;
    }
  }
  return undefined;
}

function cloneTransform(value: unknown): ObjectTransform | undefined {
  if (!isRecord(value)) return undefined;
  const { x, y, w, h, rotation } = value;
  if (
    isFiniteNumber(x) &&
    isFiniteNumber(y) &&
    isFiniteNumber(w) &&
    isFiniteNumber(h) &&
    isFiniteNumber(rotation)
  ) {
    return { x, y, w, h, rotation };
  }
  return undefined;
}

export function sanitizePhotoRef(input: unknown): PhotoRef | undefined {
  if (!isRecord(input)) return undefined;
  const { id, fileName, mimeType, width, height, size, capturedAt, camera, createdAt } = input;
  if (!isNonEmptyString(id)) return undefined;
  if (typeof fileName !== 'string' || typeof mimeType !== 'string') return undefined;
  if (!isFiniteNumber(width) || !isFiniteNumber(height) || !isFiniteNumber(size)) return undefined;
  if (typeof createdAt !== 'string') return undefined;
  const ref: PhotoRef = {
    id,
    fileName,
    mimeType,
    width,
    height,
    size,
    createdAt,
  };
  if (typeof capturedAt === 'string') ref.capturedAt = capturedAt;
  if (typeof camera === 'string') ref.camera = camera;
  return ref;
}

export function sanitizePage(input: unknown): Page | undefined {
  if (!isRecord(input)) return undefined;
  const { id, role } = input;
  if (!isNonEmptyString(id)) return undefined;
  if (typeof role !== 'string' || !PAGE_ROLES.includes(role as PageRole)) return undefined;
  if (!Array.isArray(input.objects)) return undefined;

  const objects: ObjNode[] = [];
  for (const raw of input.objects) {
    if (!isRecord(raw)) return undefined;
    if (!isNonEmptyString(raw.id)) return undefined;
    if (!isNonEmptyString(raw.kind)) return undefined;
    if (!OBJECT_KINDS.includes(raw.kind as (typeof OBJECT_KINDS)[number])) return undefined;
    const transform = cloneTransform(raw.transform);
    if (!transform) return undefined;
    objects.push({ ...(raw as unknown as ObjNode), transform });
  }

  const components: Page['components'] =
    isRecord(input.components) && isNonEmptyString(input.components.kind)
      ? { ...(input.components as unknown as Page['components']) }
      : { kind: role as Page['components']['kind'] };

  const page: Page = {
    ...(input as unknown as Page),
    id,
    role: role as PageRole,
    month: isFiniteNumber(input.month) ? input.month : undefined,
    components,
    objects,
    background: typeof input.background === 'string' ? input.background : '#ffffff',
  };
  return page;
}

function collectErrors(input: Record<string, unknown>): string[] {
  const errors: string[] = [];

  if (!isFiniteNumber(input.schemaVersion)) errors.push('schemaVersion');
  if (!isNonEmptyString(input.id)) errors.push('id');

  if (!isRecord(input.meta)) {
    errors.push('meta');
  } else {
    const meta = input.meta;
    if (typeof meta.title !== 'string') errors.push('meta.title');
    if (!PRINT_FAMILIES.includes(meta.productFamily as PrintFamily)) errors.push('meta.productFamily');
    if (typeof meta.construction !== 'string') errors.push('meta.construction');
    if (typeof meta.locale !== 'string') errors.push('meta.locale');
  }

  if (!isRecord(input.calendar)) {
    errors.push('calendar');
  } else {
    const calendar = input.calendar;
    if (!isFiniteNumber(calendar.year) || calendar.year < 1900 || calendar.year > 2200) {
      errors.push('calendar.year');
    }
    if (!isFiniteNumber(calendar.firstMonth) || calendar.firstMonth < 0 || calendar.firstMonth > 11) {
      errors.push('calendar.firstMonth');
    }
    if (calendar.weekStartsOn !== 0 && calendar.weekStartsOn !== 1) {
      errors.push('calendar.weekStartsOn');
    }
    if (typeof calendar.highlightToday !== 'boolean') errors.push('calendar.highlightToday');
  }

  if (typeof input.printProfileId !== 'string' || !findProfile(input.printProfileId)) {
    errors.push('unknown-print-profile');
  }

  if (!Array.isArray(input.photos)) {
    errors.push('photos');
  } else {
    input.photos.forEach((photo, index) => {
      if (!sanitizePhotoRef(photo)) errors.push(`photos[${index}]`);
    });
  }

  if (!Array.isArray(input.pages)) {
    errors.push('pages');
  } else {
    input.pages.forEach((page, index) => {
      if (!sanitizePage(page)) errors.push(`pages[${index}]`);
    });
  }

  if (!Array.isArray(input.events)) {
    errors.push('events');
  } else {
    input.events.forEach((event, index) => {
      if (!isRecord(event)) {
        errors.push(`events[${index}]`);
        return;
      }
      if (!isNonEmptyString(event.id)) errors.push(`events[${index}].id`);
      if (!EVENT_KINDS.includes(event.kind as (typeof EVENT_KINDS)[number])) {
        errors.push(`events[${index}].kind`);
      }
      if (!EVENT_DISPLAY.includes(event.display as (typeof EVENT_DISPLAY)[number])) {
        errors.push(`events[${index}].display`);
      }
      if (typeof event.repeatYearly !== 'boolean') errors.push(`events[${index}].repeatYearly`);
      const date = event.date;
      if (!isRecord(date) || !isFiniteNumber(date.day) || date.day < 1 || date.day > 31) {
        errors.push(`events[${index}].date.day`);
      }
      if (!isRecord(date) || !isFiniteNumber(date.month) || date.month < 0 || date.month > 11) {
        errors.push(`events[${index}].date.month`);
      }
    });
  }

  if (!Array.isArray(input.customTemplates)) {
    errors.push('customTemplates');
  } else {
    input.customTemplates.forEach((template, index) => {
      if (!isRecord(template)) {
        errors.push(`customTemplates[${index}]`);
        return;
      }
      if (!isNonEmptyString(template.id)) errors.push(`customTemplates[${index}].id`);
      if (typeof template.name !== 'string') errors.push(`customTemplates[${index}].name`);
      if (!TEMPLATE_ROLES.includes(template.role as (typeof TEMPLATE_ROLES)[number])) {
        errors.push(`customTemplates[${index}].role`);
      }
      if (typeof template.createdAt !== 'string') errors.push(`customTemplates[${index}].createdAt`);
      if (!isRecord(template.page)) errors.push(`customTemplates[${index}].page`);
    });
  }

  if (!isFiniteNumber(input.seed)) errors.push('seed');
  if (typeof input.updatedAt !== 'string') errors.push('updatedAt');
  if (typeof input.createdAt !== 'string') errors.push('createdAt');

  return errors;
}

export function validateProjectDoc(input: unknown): ValidationResult {
  if (!isRecord(input)) {
    return { ok: false, errors: ['root'] };
  }

  const pollutionPath = hasPollutionKey(input);
  if (pollutionPath) {
    return { ok: false, errors: [`forbidden-key:${pollutionPath}`] };
  }

  const errors = collectErrors(input);
  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return { ok: true, doc: input as unknown as ProjectDoc };
}

function defaultMeta(partial: Partial<ProjectDoc>): ProjectDoc['meta'] {
  return {
    title: 'Мой календарь',
    productFamily: 'flip',
    construction: '',
    locale: EMPTY_PROJECT_DEFAULTS.locale,
    ...(partial.meta ?? {}),
  };
}

export function createEmptyProject(
  partial: Partial<ProjectDoc> & { printProfileId: string },
): ProjectDoc {
  const profile = getProfile(partial.printProfileId);
  const now = new Date().toISOString();

  const doc: ProjectDoc = {
    schemaVersion: partial.schemaVersion ?? CURRENT_SCHEMA_VERSION,
    id: partial.id ?? uid('prj'),
    meta: defaultMeta(partial),
    calendar: {
      year: EMPTY_PROJECT_DEFAULTS.year,
      firstMonth: EMPTY_PROJECT_DEFAULTS.firstMonth,
      weekStartsOn: EMPTY_PROJECT_DEFAULTS.weekStartsOn,
      highlightToday: true,
      ...(partial.calendar ?? {}),
    },
    printProfileId: profile.id,
    photos: partial.photos ? [...partial.photos] : [],
    pages: partial.pages ? [...partial.pages] : [],
    events: partial.events ? [...partial.events] : [],
    customTemplates: partial.customTemplates ? [...partial.customTemplates] : [],
    seed: partial.seed ?? 1,
    updatedAt: partial.updatedAt ?? now,
    createdAt: partial.createdAt ?? now,
  };

  return doc;
}

export function isEventItem(value: unknown): value is EventItem {
  return isRecord(value) && isNonEmptyString(value.id) && isRecord(value.date);
}
