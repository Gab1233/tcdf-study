export type PlannedBlockMetricInput = {
  plannedDurationSeconds: number;
  status: 'PLANNED' | 'PARTIALLY_COMPLETED' | 'COMPLETED' | 'CANCELLED' | 'RESCHEDULED';
  linkedSessionDurationSeconds: number[];
};

export function plannedBlockContribution(block: PlannedBlockMetricInput): number {
  if (block.status === 'CANCELLED') return 0;
  if (block.status !== 'RESCHEDULED') return block.plannedDurationSeconds;
  const consumed = block.linkedSessionDurationSeconds.reduce(
    (total, duration) => total + Math.max(0, duration),
    0,
  );
  return Math.min(block.plannedDurationSeconds, consumed);
}

export function isValidCivilDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

export function rangesIntersect(firstStart: string, firstEnd: string, secondStart: string, secondEnd: string): boolean {
  return firstStart <= secondEnd && firstEnd >= secondStart;
}
export function sortByCivilDateAndId<T extends Record<string,unknown>>(rows:T[],date:(row:T)=>string){return rows.sort((a,b)=>date(a).localeCompare(date(b))||String(a.id).localeCompare(String(b.id)));}
