import type { ChecklistAnswer } from '../_shared/ownerChecklist.ts';

/** Keep already-open published checklists working while the phased UI rolls out. */
export function saveResponse<T extends { answers: ChecklistAnswer[] }>(view: T, answer: ChecklistAnswer) {
  return { ...view, answer };
}