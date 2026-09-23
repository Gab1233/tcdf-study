import { dailyJournalRange, type DailyJournalNote } from '@/domain/daily-journal';
import type { UUID } from '@/domain/models';
import { isMissingOptionalSchema } from '@/domain/schema-capability';
import { supabase } from '@/lib/supabase';
import { RepositoryError } from './catalog-repository';
import { readAllPages } from './pagination';

type NoteRow = { id: UUID; period_start: string; period_end: string; adjustments: string; difficulties: string; updated_at: string };
const fields = 'id,period_start,period_end,adjustments,difficulties,updated_at';
function mapNote(row: NoteRow): DailyJournalNote {
  return { id: row.id, date: row.period_start, text: row.adjustments, difficulties: row.difficulties, updatedAt: row.updated_at };
}
function required() {
  if (!supabase) throw new RepositoryError('Supabase não está configurado neste ambiente.');
  return supabase;
}
function failure(error: any, action: string): never {
  if (isMissingOptionalSchema(error)) throw new RepositoryError('Diário indisponível: a estrutura de anotações 00900 ainda não está disponível neste banco.');
  if (error?.code === '40001') throw new RepositoryError('Conflito: esta observação mudou em outro lugar. Compare os textos antes de salvar novamente.');
  throw new RepositoryError(`Não foi possível ${action}. Confira a conexão e tente novamente.`);
}

export async function getDailyJournalNote(planId: UUID, date: string): Promise<DailyJournalNote | null> {
  dailyJournalRange(date);
  const { data, error } = await required().from('diagnostic_notes').select(fields)
    .eq('study_plan_id', planId).eq('period_start', date).eq('period_end', date)
    .eq('time_zone', 'America/Fortaleza').maybeSingle();
  if (error) failure(error, 'carregar a observação');
  return data ? mapNote(data) : null;
}

export async function getDailyJournalEntries(planId: UUID, start: string, end: string): Promise<DailyJournalNote[]> {
  dailyJournalRange(start); dailyJournalRange(end);
  if (start > end) throw new RepositoryError('Intervalo inválido para o diário.');
  try {
    const rows = await readAllPages<NoteRow>((from, to) => required().from('diagnostic_notes').select(fields)
      .eq('study_plan_id', planId).eq('time_zone', 'America/Fortaleza')
      .gte('period_start', start).lte('period_end', end).order('period_start').order('id').range(from, to));
    return rows.filter(row => row.period_start === row.period_end).map(mapNote);
  } catch (error) { return failure(error, 'carregar as observações diárias'); }
}

/** Same row as the corresponding daily diagnostic; unrelated difficulties are preserved. */
export async function saveDailyJournalNote(input: {
  id: UUID; operationId: UUID; planId: UUID; date: string; text: string;
  difficulties: string; expectedUpdatedAt: string | null;
}): Promise<DailyJournalNote> {
  dailyJournalRange(input.date);
  if (input.text.length > 8000) throw new RepositoryError('A observação deve ter no máximo 8.000 caracteres.');
  const { data, error } = await required().rpc('save_diagnostic_note', {
    p_id: input.id, p_operation_id: input.operationId, p_study_plan_id: input.planId,
    p_period_start: input.date, p_period_end: input.date, p_time_zone: 'America/Fortaleza',
    p_difficulties: input.difficulties, p_adjustments: input.text, p_expected_updated_at: input.expectedUpdatedAt,
  });
  if (error) failure(error, 'salvar a observação');
  if (!data) throw new RepositoryError('O banco não confirmou a observação. Seu rascunho foi mantido.');
  return mapNote(data);
}
