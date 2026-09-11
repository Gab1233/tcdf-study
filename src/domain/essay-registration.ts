export function essayPracticeOperationId(editingOperationId: string | null, pendingActivityId: string | null, newOperationId: string) {
  return editingOperationId ?? pendingActivityId ?? newOperationId;
}
export function shouldLinkEssayActivity(editing: boolean, pendingActivityId: string | null) { return !editing && pendingActivityId !== null; }
