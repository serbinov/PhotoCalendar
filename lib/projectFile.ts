import type { ProjectDoc } from '@/types';

export const PROJECT_FILE_VERSION = 1;

export type ProjectFileResult =
  | { ok: true; doc: ProjectDoc }
  | { ok: false; reason: 'invalid' }
  | { ok: false; reason: 'unsupported'; version: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** Parses a `.pcal` (raw ProjectDoc JSON) payload without touching the DOM. */
export function parseProjectFile(text: string): ProjectFileResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  if (!isRecord(data)) return { ok: false, reason: 'invalid' };

  const version = data['schemaVersion'];
  if (typeof version !== 'number' || !Number.isFinite(version)) {
    return { ok: false, reason: 'invalid' };
  }
  if (version !== PROJECT_FILE_VERSION) {
    return { ok: false, reason: 'unsupported', version };
  }

  const meta = data['meta'];
  const calendar = data['calendar'];
  const pages = data['pages'];
  if (
    typeof data['id'] !== 'string' ||
    !data['id'] ||
    typeof data['printProfileId'] !== 'string' ||
    !data['printProfileId'] ||
    !isRecord(meta) ||
    typeof meta['title'] !== 'string' ||
    typeof meta['productFamily'] !== 'string' ||
    typeof meta['construction'] !== 'string' ||
    !Array.isArray(data['photos']) ||
    !Array.isArray(pages) ||
    pages.length === 0 ||
    !isRecord(calendar) ||
    typeof calendar['year'] !== 'number'
  ) {
    return { ok: false, reason: 'invalid' };
  }

  const doc = data as unknown as ProjectDoc;
  return {
    ok: true,
    doc: {
      ...doc,
      events: Array.isArray(doc.events) ? doc.events : [],
    },
  };
}

/** Avoids collisions when the same project id already exists locally. */
export function cloneImportedProject(doc: ProjectDoc, now = Date.now()): ProjectDoc {
  return {
    ...doc,
    id: `project_${now.toString(36)}`,
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
  };
}

/** `Ивановы - 2027.pcal` */
export function projectFileName(doc: ProjectDoc, extension: 'pcal' | 'pcalz' = 'pcal'): string {
  const title = (doc.meta?.title ?? '')
    .replace(/[^\p{L}\p{N}\s-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const year = doc.calendar?.year;
  const name = [title, year ? String(year) : ''].filter(Boolean).join(' - ').slice(0, 120).trim();
  return `${name || 'calendar-project'}.${extension}`;
}
