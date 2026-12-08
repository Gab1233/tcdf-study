// Tipos dos registros da v2 (tabelas da migração 20261208001400_v2_registros.sql).
// Datas civis vão como 'AAAA-MM-DD'; instantes como ISO 8601.
import type { ReviewRating } from '@/domain/v2/reviews';

export type { ReviewRating };
export type ISODate = string;
export type DayKind = 'FOLGA' | 'PLANTAO';
export type Variant = 'A' | 'B';
export type Activity = 'TEORIA' | 'QUESTOES' | 'REVISAO_LIVRE' | 'MISTO';
export type QuestionOrigin = 'INEDITA' | 'REPETIDA' | 'IA';
export type ReviewMode = 'MEMORIA' | 'QUESTOES' | 'AUDIO';
export type EditalStatus = 'INICIADO' | 'CONSOLIDADO' | 'DOMINADO';

export interface DayLog {
  day: ISODate;
  kind: DayKind;
  variant: Variant;
}

export interface StudyInput {
  studyDate: ISODate;
  frenteId: string;
  topicRef: string | null;
  subtopicRefs: string[];
  minutes: number;
  activity: Activity;
  extra: boolean;
  notes: string | null;
}

export interface StudyLog extends StudyInput {
  id: string;
  createdAt: string;
}

/** Um lote de questões como é digitado: data e frente vêm do estudo ou da revisão. */
export interface QuestionLotInput {
  subtopicRef: string | null;
  origin: QuestionOrigin;
  correct: number;
  wrong: number;
  blank: number;
  source: string | null;
}

export interface QuestionLot extends QuestionLotInput {
  id: string;
  studyLogId: string | null;
  reviewId: string | null;
  logDate: ISODate;
  frenteId: string;
}

export interface SpacedReview {
  id: string;
  frenteId: string;
  subtopicRef: string;
  intervalDays: number;
  dueOn: ISODate;
  previousId: string | null;
  sourceStudyLogId: string | null;
  doneOn: ISODate | null;
  minutes: number | null;
  mode: ReviewMode | null;
  explained: boolean | null;
  rating: ReviewRating | null;
  notes: string | null;
}

export interface ExamBlock {
  bloco: string;
  correct: number;
  wrong: number;
  blank: number;
}

export interface PracticeExamInput {
  examDate: ISODate;
  title: string;
  minutes: number | null;
  blocks: ExamBlock[];
  errorCauses: Record<string, number>;
  notes: string | null;
}

export interface PracticeExam extends PracticeExamInput {
  id: string;
}

export interface EssayInput {
  essayDate: ISODate;
  theme: string;
  minutes: number | null;
  lines: number | null;
  cac: number | null;
  ot: number | null;
  dlp: number | null;
  score: number | null;
  correctedBy: string | null;
  body: string | null;
}

export interface Essay extends EssayInput {
  id: string;
}

export interface JournalEntry {
  entryDate: ISODate;
  body: string;
  updatedAt: string;
}

export interface EditalProgress {
  subtopicRef: string;
  status: EditalStatus;
  markedAt: string;
}
