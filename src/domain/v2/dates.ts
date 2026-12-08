// Datas civis 'AAAA-MM-DD' no fuso do aparelho.
import { addDays } from './reviews';

export { addDays };

const pad = (n: number) => String(n).padStart(2, '0');

export function todayISO(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Dias de a até b (b − a). */
export function daysBetween(a: string, b: string): number {
  const toUtc = (d: string) => {
    const [y, m, day] = d.split('-').map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

/** '2026-12-08' → '08/12'. */
export function dayMonth(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

/** '08/12/2026' ou '08/12' (ano de referência) → '2026-12-08'; null se inválida. */
export function parseBrDate(text: string, referenceYear: number): string | null {
  const m = text.trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2}|\d{4}))?$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  let year = m[3] ? Number(m[3]) : referenceYear;
  if (year < 100) year += 2000;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** "Hoje", "Ontem" ou "seg 07/12". */
export function dayTitle(iso: string, today: string): string {
  const diff = daysBetween(iso, today);
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Ontem';
  const [y, m, d] = iso.split('-').map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${dayMonth(iso)}`;
}

/** Situação de uma revisão em relação a hoje: "hoje", "atrasada 2 dias", "em 3 dias". */
export function dueLabel(dueOn: string, today: string): string {
  const diff = daysBetween(today, dueOn);
  if (diff === 0) return 'hoje';
  if (diff < 0) return `atrasada ${-diff} ${diff === -1 ? 'dia' : 'dias'}`;
  return diff === 1 ? 'amanhã' : `em ${diff} dias`;
}

/** 178 → "2h58"; 45 → "0h45". */
export function hoursMinutes(minutes: number): string {
  return `${Math.floor(minutes / 60)}h${pad(minutes % 60)}`;
}
