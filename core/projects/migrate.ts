import type { Page } from '@/types/editor';
import type { EventItem, ProjectDoc, TemplateRef } from '@/types/project';
import { uid } from '@/lib/utils';
import {
  CURRENT_SCHEMA_VERSION,
  EMPTY_PROJECT_DEFAULTS,
  MIN_SCHEMA_VERSION,
  validateProjectDoc,
  type ValidationResult,
} from './schema';

export type ProjectMigrationErrorCode = 'unsupported-version' | 'corrupt';

export class ProjectMigrationError extends Error {
  readonly code: ProjectMigrationErrorCode;

  constructor(code: ProjectMigrationErrorCode, message: string) {
    super(message);
    this.name = 'ProjectMigrationError';
    this.code = code;
  }
}

export interface MigrationStep {
  to: number;
  name: string;
  migrate(doc: ProjectDoc): ProjectDoc;
}

type UnknownDoc = Record<string, unknown>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function normalizePage(raw: unknown): Page {
  const page = isRecord(raw) ? raw : {};
  const role = typeof page.role === 'string' ? (page.role as Page['role']) : 'month';
  return {
    ...(page as unknown as Page),
    id: typeof page.id === 'string' ? page.id : uid('pg'),
    components: isRecord(page.components)
      ? (page.components as unknown as Page['components'])
      : { kind: role as Page['components']['kind'] },
    objects: Array.isArray(page.objects) ? (page.objects as Page['objects']) : [],
    background: typeof page.background === 'string' ? page.background : '#ffffff',
  };
}

function normalizeEvent(raw: unknown): EventItem {
  const event = isRecord(raw) ? raw : {};
  return {
    ...(event as unknown as EventItem),
    id: typeof event.id === 'string' ? event.id : uid('evt'),
  };
}

function normalizeTemplate(raw: unknown): TemplateRef {
  const template = isRecord(raw) ? raw : {};
  return {
    ...(template as unknown as TemplateRef),
    id: typeof template.id === 'string' ? template.id : uid('tpl'),
  };
}

function normalizeBaseline(doc: UnknownDoc): ProjectDoc {
  const now = new Date().toISOString();
  const meta = isRecord(doc.meta) ? doc.meta : {};
  const calendar = isRecord(doc.calendar) ? doc.calendar : {};

  const pages = Array.isArray(doc.pages) ? doc.pages.map(normalizePage) : [];
  const events = Array.isArray(doc.events) ? doc.events.map(normalizeEvent) : [];
  const photos = Array.isArray(doc.photos) ? doc.photos : [];
  const customTemplates = Array.isArray(doc.customTemplates)
    ? doc.customTemplates.map(normalizeTemplate)
    : [];

  return {
    ...(doc as unknown as ProjectDoc),
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: typeof doc.id === 'string' ? doc.id : uid('prj'),
    meta: {
      title: typeof meta.title === 'string' ? meta.title : 'Мой календарь',
      productFamily: (typeof meta.productFamily === 'string' ? meta.productFamily : 'flip') as ProjectDoc['meta']['productFamily'],
      construction: typeof meta.construction === 'string' ? meta.construction : '',
      locale: typeof meta.locale === 'string' ? meta.locale : EMPTY_PROJECT_DEFAULTS.locale,
      ...meta,
    },
    calendar: {
      year: typeof calendar.year === 'number' ? calendar.year : EMPTY_PROJECT_DEFAULTS.year,
      firstMonth:
        typeof calendar.firstMonth === 'number' ? calendar.firstMonth : EMPTY_PROJECT_DEFAULTS.firstMonth,
      weekStartsOn: calendar.weekStartsOn === 0 ? 0 : EMPTY_PROJECT_DEFAULTS.weekStartsOn,
      highlightToday: typeof calendar.highlightToday === 'boolean' ? calendar.highlightToday : true,
      ...calendar,
    },
    printProfileId: typeof doc.printProfileId === 'string' ? doc.printProfileId : '',
    photos: photos as ProjectDoc['photos'],
    pages,
    events,
    customTemplates,
    seed: typeof doc.seed === 'number' ? doc.seed : 1,
    updatedAt: typeof doc.updatedAt === 'string' ? doc.updatedAt : now,
    createdAt: typeof doc.createdAt === 'string' ? doc.createdAt : now,
  };
}

/**
 * Ordered migration registry. Each step upgrades a document *to* its `to`
 * version. The v1 baseline only normalises defaults; schemaVersion was
 * introduced together with it.
 */
export const MIGRATIONS: MigrationStep[] = [
  {
    to: 1,
    name: 'v1-baseline',
    migrate: (doc) => normalizeBaseline(doc as unknown as UnknownDoc),
  },
];

export interface MigrationResult {
  doc: ProjectDoc;
  applied: string[];
}

export function migrateProject(input: unknown): MigrationResult {
  if (!isRecord(input)) {
    throw new ProjectMigrationError('corrupt', 'Project document must be a JSON object');
  }

  const rawVersion = input.schemaVersion ?? 1;
  if (typeof rawVersion !== 'number' || !Number.isFinite(rawVersion) || !Number.isInteger(rawVersion)) {
    throw new ProjectMigrationError('corrupt', 'Project schemaVersion must be an integer');
  }
  if (rawVersion > CURRENT_SCHEMA_VERSION) {
    throw new ProjectMigrationError(
      'unsupported-version',
      `Project schema version ${rawVersion} is newer than supported ${CURRENT_SCHEMA_VERSION}`,
    );
  }
  if (rawVersion < MIN_SCHEMA_VERSION) {
    throw new ProjectMigrationError(
      'corrupt',
      `Project schema version ${rawVersion} is below the minimum supported ${MIN_SCHEMA_VERSION}`,
    );
  }

  let doc = deepClone(input) as unknown as ProjectDoc;
  const applied: string[] = [];

  for (const step of MIGRATIONS) {
    if (step.to > CURRENT_SCHEMA_VERSION) break;
    if ((rawVersion as number) < step.to) {
      doc = step.migrate(doc);
      doc.schemaVersion = step.to;
      applied.push(step.name);
    }
  }

  doc.schemaVersion = CURRENT_SCHEMA_VERSION;
  return { doc: deepClone(doc), applied };
}

export function tryValidateProject(doc: unknown): ValidationResult {
  return validateProjectDoc(doc);
}
