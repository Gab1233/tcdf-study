import type { DateRange, QuestionMetrics } from '@/data/repositories/analytics-repository';
import { isValidCivilDate } from './dashboard-metrics';

export const DIAGNOSTIC_TIME_ZONE = 'America/Fortaleza';
export const OPERATIONAL_SAMPLE_MINIMUM = 20;

export function currentFortalezaDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: DIAGNOSTIC_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function weekContaining(date: string): DateRange {
  if(!isValidCivilDate(date)) throw new Error('Data civil inválida.');
  const cursor = new Date(`${date}T12:00:00Z`);
  const mondayOffset = (cursor.getUTCDay() + 6) % 7;
  cursor.setUTCDate(cursor.getUTCDate() - mondayOffset);
  const start = cursor.toISOString().slice(0, 10);
  cursor.setUTCDate(cursor.getUTCDate() + 6);
  return { start, end: cursor.toISOString().slice(0, 10) };
}

export function shiftWeek(range: DateRange, weeks: number): DateRange {
  if(!isValidCivilDate(range.start)||!isValidCivilDate(range.end)||range.start>range.end)throw new Error('Intervalo civil inválido.');
  const cursor = new Date(`${range.start}T12:00:00Z`);
  cursor.setUTCDate(cursor.getUTCDate() + weeks * 7);
  return weekContaining(cursor.toISOString().slice(0, 10));
}

export function aggregateQuestionMetrics(rows: Array<{ total_count: number; correct_count: number; wrong_count: number; blank_count: number; first_seen_count?: number; repeated_count?: number }>, scoringPolicyCode: QuestionMetrics['scoringPolicyCode'] = 'CEBRASPE_RIGHT_MINUS_WRONG'): QuestionMetrics & { answeredAccuracyPercent: number | null } {
  const value = rows.reduce((a, row) => ({ total: a.total + Number(row.total_count), correct: a.correct + Number(row.correct_count), wrong: a.wrong + Number(row.wrong_count), blank: a.blank + Number(row.blank_count), firstSeen: a.firstSeen + Number(row.first_seen_count ?? 0), repeated: a.repeated + Number(row.repeated_count ?? 0) }), { total: 0, correct: 0, wrong: 0, blank: 0, firstSeen: 0, repeated: 0 });
  const answered = value.correct + value.wrong;
  const score = scoringPolicyCode === 'FCC_CORRECT_COUNT' ? value.correct : value.correct - value.wrong;
  return { ...value, scoringPolicyCode, net: score, grossPercent: value.total ? value.correct / value.total * 100 : null, netPercent: value.total ? score / value.total * 100 : null, answeredAccuracyPercent: answered ? value.correct / answered * 100 : null, firstSeenPercent: value.total ? value.firstSeen / value.total * 100 : null, repeatedPercent: value.total ? value.repeated / value.total * 100 : null };
}

export function chooseSuggestion(input: { overdueReviews: number; subjects: Array<{ id: string; name: string; included: boolean; studiedSeconds: number; metrics: QuestionMetrics }> }) {
  if (input.overdueReviews > 0) return { text: `Regularizar revisões atrasadas (${input.overdueReviews}).`, rule: 'Regra 1: existem revisões atualmente atrasadas.' };
  const eligible = input.subjects.filter((s) => s.included && s.metrics.total >= OPERATIONAL_SAMPLE_MINIMUM).sort((a, b) => (a.metrics.netPercent ?? Infinity) - (b.metrics.netPercent ?? Infinity) || a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id));
  if (eligible[0]) return { text: `Revisar o conteúdo de ${eligible[0].name} e realizar nova bateria.`, rule: 'Regra 2: menor percentual líquido entre disciplinas atualmente incluídas com ao menos 20 questões; desempate por nome e identificador.' };
  const studied = input.subjects.filter((s) => s.included && s.studiedSeconds > 0 && s.metrics.total < OPERATIONAL_SAMPLE_MINIMUM).sort((a, b) => a.metrics.total - b.metrics.total || a.name.localeCompare(b.name, 'pt-BR') || a.id.localeCompare(b.id));
  if (studied[0]) return { text: `Coletar evidência objetiva em ${studied[0].name}.`, rule: 'Regra 3: disciplina estudada e atualmente incluída com menos de 20 questões; desempate por menor amostra, nome e identificador.' };
  return { text: 'Continuar registrando estudo e questões.', rule: 'Regra 4: nenhuma condição anterior foi atendida.' };
}
export function reviewHistoryInPeriod(rows:Array<Record<string,any>>,range:DateRange){return{cancelled:rows.filter(r=>r.status==='CANCELLED'&&r.scheduled_date>=range.start&&r.scheduled_date<=range.end).length,rescheduled:rows.filter(r=>r.status==='RESCHEDULED'&&r.scheduled_date>=range.start&&r.scheduled_date<=range.end).length};}
