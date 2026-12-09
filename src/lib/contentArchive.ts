export interface ContentArchivePatch {
  archived_at: string | null;
  is_active?: boolean | null;
}

/** Removal is separate from publication: restoring must bring back the exact prior active state. */
export function contentArchivePatch(at: string, wasActive?: boolean | null): ContentArchivePatch {
  return {
    archived_at: at,
    ...(wasActive !== undefined ? { is_active: false } : {}),
  };
}

export function contentRestorePatch(wasActive?: boolean | null): ContentArchivePatch {
  return {
    archived_at: null,
    ...(wasActive !== undefined ? { is_active: wasActive } : {}),
  };
}
