import { describe, expect, it } from 'vitest';
import type { ProjectDoc } from '@/types/project';
import { CURRENT_SCHEMA_VERSION, createEmptyProject, validateProjectDoc } from './schema';
import { ProjectMigrationError, migrateProject } from './migrate';

function validDoc(): ProjectDoc {
  return createEmptyProject({
    printProfileId: 'flip-a4-portrait-wall',
    meta: { title: 'Hello', productFamily: 'flip', construction: 'wall', locale: 'ru' },
    pages: [
      {
        id: 'pg_1',
        role: 'month',
        components: { kind: 'month' },
        background: '#fff',
        objects: [],
      },
    ],
  });
}

describe('createEmptyProject', () => {
  it('fills defaults and validates the profile', () => {
    const doc = createEmptyProject({ printProfileId: 'poster-a3-year' });
    expect(doc.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(doc.calendar.year).toBe(2027);
    expect(doc.calendar.weekStartsOn).toBe(1);
    expect(doc.calendar.firstMonth).toBe(0);
    expect(doc.meta.locale).toBe('ru');
    expect(doc.pages).toEqual([]);
    expect(doc.events).toEqual([]);
    expect(typeof doc.createdAt).toBe('string');
    expect(validateProjectDoc(doc).ok).toBe(true);
  });

  it('throws on an unknown profile', () => {
    expect(() => createEmptyProject({ printProfileId: 'nope' })).toThrow();
  });
});

describe('validateProjectDoc', () => {
  it('accepts a valid project', () => {
    const result = validateProjectDoc(validDoc());
    expect(result.ok).toBe(true);
  });

  it('reports unknown-print-profile', () => {
    const doc = { ...validDoc(), printProfileId: 'missing-profile' };
    const result = validateProjectDoc(doc);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toContain('unknown-print-profile');
  });

  it('rejects calendar ranges out of bounds', () => {
    const doc = validDoc();
    doc.calendar.year = 1800;
    const result = validateProjectDoc(doc);
    expect(result.ok).toBe(false);
  });

  it('rejects objects with an invalid transform', () => {
    const doc = validDoc();
    (doc.pages[0] as unknown as { objects: unknown[] }).objects = [
      { id: 'o1', kind: 'text', transform: { x: 0, y: 0, w: 1, h: 1 } },
    ];
    expect(validateProjectDoc(doc).ok).toBe(false);
  });

  it('rejects a __proto__ key anywhere in the JSON', () => {
    const payload = JSON.parse('{"__proto__": {"polluted": true}}');
    const doc = { ...validDoc(), extra: payload };
    const result = validateProjectDoc(doc);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toContain('forbidden-key');
  });
});

describe('migrateProject', () => {
  it('applies the v1-baseline step to a fresh doc', () => {
    const doc = { ...validDoc(), schemaVersion: 0 };
    const { doc: migrated, applied } = migrateProject(doc);
    expect(applied).toContain('v1-baseline');
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.calendar.year).toBe(2027);
    expect(migrated.calendar.weekStartsOn).toBe(1);
  });

  it('is deterministic and does not share references with input', () => {
    const input = JSON.parse(JSON.stringify(validDoc())) as ProjectDoc;
    const first = migrateProject(input);
    const second = migrateProject(input);
    expect(first.doc).toEqual(second.doc);

    first.doc.meta.title = 'mutated';
    (first.doc.pages[0] as { objects: unknown[] }).objects.push({});
    expect(input.meta.title).toBe('Hello');
    expect(input.pages[0]?.objects).toEqual([]);
  });

  it('throws unsupported-version for a future schema', () => {
    const doc = { ...validDoc(), schemaVersion: CURRENT_SCHEMA_VERSION + 1 };
    try {
      migrateProject(doc);
      expect.unreachable('should throw');
    } catch (error) {
      expect(error).toBeInstanceOf(ProjectMigrationError);
      expect((error as ProjectMigrationError).code).toBe('unsupported-version');
    }
  });

  it('throws corrupt when the version is below the minimum', () => {
    const doc = { ...validDoc(), schemaVersion: -1 };
    try {
      migrateProject(doc);
      expect.unreachable('should throw');
    } catch (error) {
      expect((error as ProjectMigrationError).code).toBe('corrupt');
    }
  });

  it('fills missing meta and creates pages/events arrays', () => {
    const input = { ...validDoc() } as Partial<ProjectDoc> as Record<string, unknown>;
    delete input.meta;
    delete input.pages;
    delete input.events;
    input.schemaVersion = 0;
    const { doc } = migrateProject(input);
    expect(doc.meta.locale).toBe('ru');
    expect(doc.meta.title).toBeTruthy();
    expect(doc.pages).toEqual([]);
    expect(doc.events).toEqual([]);
  });

  it('keeps an unknown profile and reports it through validation', () => {
    const { doc } = migrateProject({ ...validDoc(), printProfileId: 'gone', schemaVersion: 0 });
    const result = validateProjectDoc(doc);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors).toContain('unknown-print-profile');
  });
});
