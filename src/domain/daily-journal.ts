import type { UUID } from './models';
import { isValidCivilDate } from './dashboard-metrics';

export type DailyJournalNote = {
  id: UUID; date: string; text: string; difficulties: string; updatedAt: string;
};

export function dailyJournalRange(date: string) {
  if (!isValidCivilDate(date)) throw new Error('Informe uma data válida no formato AAAA-MM-DD.');
  return { start: date, end: date };
}

export function shiftJournalDate(date: string, days: number): string {
  dailyJournalRange(date);
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** The single-day report already contains its editable daily note. */
export function journalEntriesForReport(entries: readonly DailyJournalNote[], start: string, end: string) {
  dailyJournalRange(start); dailyJournalRange(end);
  if (start > end) throw new Error('Intervalo inválido.');
  if (start === end) return [];
  return entries.filter(note => note.date >= start && note.date <= end && Boolean(note.text.trim()))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

export function formatDailyJournal(entries: readonly DailyJournalNote[], start: string, end: string, error?: string | null) {
  if (error) return `DIÁRIO GERAL — INDISPONÍVEL\n${error}`;
  if (start === end) return '';
  const rows = journalEntriesForReport(entries, start, end);
  return `DIÁRIO GERAL — OBSERVAÇÕES DO PERÍODO\n${rows.length
    ? rows.map(note => `${note.date}\n${note.text}`).join('\n\n')
    : 'Nenhuma observação diária salva neste período.'}`;
}
