'use client';

import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { ProjectDoc } from '@/types';
import { CreateWizard } from './CreateWizard';

const DRAFT_PREFIX = 'pcs.activeProject.';

function readDraft(id: string): ProjectDoc | null {
  if (!id) return null;
  try {
    const raw = window.localStorage.getItem(`${DRAFT_PREFIX}${id}`);
    if (!raw) return null;
    const doc = JSON.parse(raw) as ProjectDoc;
    return doc?.pages?.length ? doc : null;
  } catch {
    return null;
  }
}

export function CreateWizardPage() {
  const searchParams = useSearchParams();
  const [initialProject] = useState(() => readDraft(searchParams?.get('project') ?? ''));
  return <CreateWizard initialProject={initialProject} />;
}
