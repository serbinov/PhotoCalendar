import { describe, expect, it } from 'vitest';
import type { ProjectDoc } from '@/types';
import {
  PROJECT_FILE_VERSION,
  cloneImportedProject,
  parseProjectFile,
  projectFileName,
} from './projectFile';

function validDoc(): ProjectDoc {
  return {
    schemaVersion: PROJECT_FILE_VERSION,
    id: 'project-1',
    meta: {
      title: 'Ивановы',
      productFamily: 'flip',
      construction: 'wire-wall',
    },
    printProfileId: 'flip-a4-portrait-wall',
    photos: [],
    pages: [{ id: 'page-1' }],
    events: [],
    calendar: { year: 2027 },
  } as unknown as ProjectDoc;
}

describe('project file', () => {
  it('parses a valid project and normalizes missing events', () => {
    const doc = validDoc() as unknown as Record<string, unknown>;
    delete doc['events'];
    const result = parseProjectFile(JSON.stringify(doc));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.doc.events).toEqual([]);
  });

  it('rejects broken and incomplete files', () => {
    expect(parseProjectFile('not json')).toEqual({ ok: false, reason: 'invalid' });
    expect(parseProjectFile(JSON.stringify({ id: 'x' }))).toEqual({
      ok: false,
      reason: 'invalid',
    });
    const withoutPages = { ...validDoc(), pages: [] };
    expect(parseProjectFile(JSON.stringify(withoutPages))).toEqual({
      ok: false,
      reason: 'invalid',
    });
  });

  it('reports unsupported schema versions', () => {
    const doc = { ...validDoc(), schemaVersion: 99 };
    expect(parseProjectFile(JSON.stringify(doc))).toEqual({
      ok: false,
      reason: 'unsupported',
      version: 99,
    });
  });

  it('clones an imported project with a new id', () => {
    const clone = cloneImportedProject(validDoc(), Date.UTC(2027, 0, 2));
    expect(clone.id).not.toBe('project-1');
    expect(clone.updatedAt).toBe('2027-01-02T00:00:00.000Z');
  });

  it('builds a readable sanitized file name', () => {
    expect(projectFileName(validDoc())).toBe('Ивановы - 2027.pcal');
    const quoted = { ...validDoc(), meta: { ...validDoc().meta, title: 'Семья "Ивановы"' } };
    expect(projectFileName(quoted)).toBe('Семья Ивановы - 2027.pcal');
    expect(projectFileName({ ...validDoc(), meta: { ...validDoc().meta, title: '' } })).toBe(
      '2027.pcal',
    );
  });
});
