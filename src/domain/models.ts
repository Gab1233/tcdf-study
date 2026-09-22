export type UUID = `${string}-${string}-${string}-${string}-${string}`;
export type ISOInstant = string;
export type LocalDate = string;
export type StableKey = string;
export type Percentage = number;

export type StudyCycle = 'A' | 'B';
export type TopicPriority = 'A' | 'B' | 'C';
export type StudyState = 'NOT_STARTED' | 'ACQUIRING' | 'CONSOLIDATING' | 'MASTERED';
export type DeclaredMasteryLevel = 1 | 2 | 3 | 4;
export type ImportExecutionStatus = 'PENDING' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
export type ImportReviewStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
export type QuestionOutcome = 'CORRECT' | 'WRONG' | 'BLANK';
export type QuestionExposure = 'FIRST_SEEN' | 'REPEATED';
export type StudyActivityKind = 'THEORY' | 'QUESTIONS' | 'REVIEW' | 'MIXED';
export type DiagnosticErrorCode = 'C' | 'CC' | 'L' | 'I' | 'A' | 'CAL' | 'EX' | 'T';
export type ProvenanceKind =
  | 'OFFICIAL_SOURCE'
  | 'USER_DECLARED'
  | 'USER_STRATEGY'
  | 'OBSERVED_ACTIVITY'
  | 'DERIVED_CALCULATION';

export const STUDY_TIME_ZONE = 'America/Fortaleza' as const;

export interface DataProvenance {
  kind: ProvenanceKind;
  sourceEntityId: UUID | null;
  sourceField: string | null;
  methodologyVersion: string | null;
  recordedAt: ISOInstant;
}

export interface OfficialNotice {
  id: UUID;
  stableKey: StableKey;
  authority: string;
  exam: string;
  role: string;
  versionLabel: string;
  sourceFileName: string;
  sourceChecksumSha256: string;
  supersedesNoticeId: UUID | null;
  createdAt: ISOInstant;
}

export interface NoticeImport {
  id: UUID;
  officialNoticeId: UUID;
  sourceChecksumSha256: string;
  parserVersion: string;
  stableKeyAlgorithmVersion: number;
  executionStatus: ImportExecutionStatus;
  reviewStatus: ImportReviewStatus;
  startedAt: ISOInstant | null;
  finishedAt: ISOInstant | null;
  reviewedAt: ISOInstant | null;
  reviewedBy: string | null;
  reviewNote: string | null;
  insertedCount: number;
  updatedCount: number;
  unchangedCount: number;
  rejectedCount: number;
  technicalErrorSummary: string | null;
}

export type SyllabusNodeKind = 'SECTION' | 'SUBJECT' | 'TOPIC' | 'SUBTOPIC';

export interface SyllabusNode {
  id: UUID;
  /** False keeps a former aggregate available to history without selecting it as a current unit. */
  activeForStudy?: boolean;
  officialNoticeId: UUID;
  parentId: UUID | null;
  stableKey: StableKey;
  kind: SyllabusNodeKind;
  originalReference: string | null;
  rawSourceText: string;
  canonicalText: string;
  position: number;
  depth: number;
  orderPath: string;
  sourceStartLine: number;
  sourceEndLine: number;
  rawSourceTextHash: string;
  createdByImportId: UUID;
  lastSeenImportId: UUID;
  provenance: DataProvenance;
}

export interface StudyPlan {
  id: UUID;
  userId: UUID;
  stableKey: StableKey;
  officialNoticeId: UUID;
  name: string;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  startsOn: LocalDate | null;
  targetDate: LocalDate | null;
  createdAt: ISOInstant;
  updatedAt: ISOInstant;
}

export interface StudyPlanItem {
  id: UUID;
  studyPlanId: UUID;
  officialNoticeId: UUID;
  syllabusNodeId: UUID;
  difficulty: number | null;
  volume: number | null;
  topicPriority: TopicPriority | null;
  studyCycle: StudyCycle | null;
  currentStudyState: StudyState;
  declaredMasteryLevel: DeclaredMasteryLevel | null;
  includedInPlan: boolean;
  provenance: DataProvenance;
}

export interface StructuralPriorityCalculation {
  id: UUID;
  studyPlanItemId: UUID;
  methodologyVersion: string;
  scaleMin: 0;
  scaleMax: 100;
  computedIpe: Percentage | null;
  calculatedAt: ISOInstant | null;
  provenance: DataProvenance;
}

export interface StructuralPriorityComponent {
  id: UUID;
  structuralPriorityCalculationId: UUID;
  componentCode: string;
  componentLabel: string;
  rawValue: number | null;
  rawScaleMin: number;
  rawScaleMax: number;
  normalizedValue: Percentage | null;
  weight: number;
  weightedContribution: number | null;
  normalizationMethod: string;
  methodologyVersion: string;
  provenance: DataProvenance;
}

export interface EssayPriorityAdjustment {
  id: UUID;
  studyPlanItemId: UUID;
  adjustmentValue: number;
  rationale: string | null;
  methodologyVersion: string;
  createdAt: ISOInstant;
  provenance: DataProvenance;
}

export interface MasteryTarget {
  id: UUID;
  studyPlanItemId: UUID;
  targetValue: Percentage | null;
  targetDate: LocalDate | null;
  provenance: DataProvenance;
}

export interface PerceivedMasteryMeasurement {
  id: UUID;
  studyPlanItemId: UUID;
  value: Percentage | null;
  measuredAtUtc: ISOInstant;
  studyDate: LocalDate;
  timeZone: typeof STUDY_TIME_ZONE;
  note: string | null;
  provenance: DataProvenance;
}

export interface ObservedPerformanceMeasurement {
  id: UUID;
  studyPlanItemId: UUID;
  // CEBRASPE_NET_PERCENT aceita -100..100; as demais métricas aceitam 0..100.
  value: number | null;
  metricCode: 'GROSS_ACCURACY' | 'ANSWERED_ACCURACY' | 'CEBRASPE_NET_PERCENT' | 'RETENTION_ACCURACY';
  windowStartUtc: ISOInstant;
  windowEndUtc: ISOInstant;
  sampleSize: number;
  sampleSufficient: boolean;
  methodologyVersion: string;
  provenance: DataProvenance;
}

export interface StudyStateTransition {
  id: UUID;
  studyPlanItemId: UUID;
  fromState: StudyState;
  toState: StudyState;
  effectiveAtUtc: ISOInstant;
  studyDate: LocalDate;
  timeZone: typeof STUDY_TIME_ZONE;
  trigger: 'USER_CONFIRMED' | 'AUTHORIZED_RULE';
  reason: string | null;
  provenance: DataProvenance;
}

export interface StudyStateRecommendation {
  id: UUID;
  studyPlanItemId: UUID;
  currentStateAtEvaluation: StudyState;
  recommendedState: StudyState;
  status: 'PENDING' | 'ACCEPTED' | 'DISMISSED' | 'EXPIRED';
  rationale: string;
  methodologyVersion: string;
  generatedAtUtc: ISOInstant;
  decidedAtUtc: ISOInstant | null;
  resultingTransitionId: UUID | null;
  provenance: DataProvenance;
}

export interface StudyActivityProgress {
  id: UUID;
  studyPlanItemId: UUID;
  activityKind: 'THEORY' | 'QUESTIONS' | 'REVIEW';
  startedAtUtc: ISOInstant | null;
  completedAtUtc: ISOInstant | null;
  completionRatio: number | null;
  lastActivityAtUtc: ISOInstant | null;
  provenance: DataProvenance;
}

export interface PlannedStudyBlock {
  id: UUID;
  studyPlanId: UUID;
  plannedStudyDate: LocalDate;
  timeZone: typeof STUDY_TIME_ZONE;
  plannedLocalStartTime: string | null;
  plannedDurationSeconds: number;
  status: 'PLANNED' | 'CANCELLED' | 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'RESCHEDULED';
  provenance: DataProvenance;
}

export interface PlannedStudyBlockItem {
  plannedStudyBlockId: UUID;
  studyPlanItemId: UUID;
  plannedDurationSeconds: number | null;
  allocationWeight: number | null;
  note: string | null;
}

export interface StudySession {
  id: UUID;
  studyPlanId: UUID;
  plannedStudyBlockId: UUID | null;
  activityKind: StudyActivityKind;
  startedAtUtc: ISOInstant | null;
  endedAtUtc: ISOInstant | null;
  studyDate: LocalDate;
  timeZone: typeof STUDY_TIME_ZONE;
  actualDurationSeconds: number | null;
  note: string | null;
  provenance: DataProvenance;
}

export interface StudySessionItem {
  studySessionId: UUID;
  studyPlanItemId: UUID;
  actualDurationSeconds: number | null;
  emphasisWeight: number | null;
  note: string | null;
}

export interface StudySessionDayAllocation {
  studySessionId: UUID;
  studyDate: LocalDate;
  timeZone: typeof STUDY_TIME_ZONE;
  actualDurationSeconds: number;
}

export type StudyTimerStatus = 'RUNNING' | 'PAUSED' | 'FINALIZED' | 'CANCELLED';

export interface StudyTimerSegment {
  id: UUID;
  timerRunId: UUID;
  startedAtUtc: ISOInstant;
  endedAtUtc: ISOInstant | null;
  createdAt: ISOInstant;
}

export interface StudyTimerRun {
  id: UUID;
  studyPlanId: UUID;
  studyPlanItemId: UUID;
  plannedStudyBlockId: UUID | null;
  activityKind: StudyActivityKind;
  status: StudyTimerStatus;
  creationOperationId: UUID;
  startedAtUtc: ISOInstant;
  finalizedAtUtc: ISOInstant | null;
  finalizedSessionId: UUID | null;
  timeZone: typeof STUDY_TIME_ZONE;
  createdAt: ISOInstant;
  updatedAt: ISOInstant;
  provenance: DataProvenance;
}

export interface QuestionBatch {
  id: UUID;
  studyPlanId: UUID;
  studyPlanItemId: UUID;
  studySessionId: UUID | null;
  scoringPolicyCode: 'CEBRASPE_RIGHT_MINUS_WRONG' | 'FCC_CORRECT_COUNT';
  scoringPolicyVersion: string;
  studyDate: LocalDate;
  timeZone: typeof STUDY_TIME_ZONE;
  sourceLabel: string;
  totalCount: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  firstSeenCount: number;
  repeatedCount: number;
  originKind: 'PRACTICE' | 'AI_GENERATED';
  sourceKind?: 'REFERENCE_MATERIAL' | 'AI_GENERATED' | 'UNKNOWN';
  status: 'ACTIVE' | 'VOIDED';
  creationOperationId: UUID;
  createdAt: ISOInstant;
  updatedAt: ISOInstant;
  provenance: DataProvenance;
}

export interface QuestionBatchErrorCount {
  questionBatchId: UUID;
  errorCode: DiagnosticErrorCode;
  errorCount: number;
  note: string | null;
  updatedAt: ISOInstant;
}

export interface QuestionAttempt {
  id: UUID;
  questionBatchId: UUID;
  externalQuestionKey: string | null;
  outcome: QuestionOutcome;
  exposure: QuestionExposure;
  repeatedFromAttemptId: UUID | null;
  priorExposureCount: number;
  answeredAtUtc: ISOInstant;
  sequence: number;
  provenance: DataProvenance;
}

export interface QuestionAttemptStudyItem {
  questionAttemptId: UUID;
  studyPlanItemId: UUID;
  attributionWeight: number;
  isPrimary: boolean;
}

export interface QuestionResultSnapshot {
  id: UUID;
  questionBatchId: UUID;
  studyPlanItemId: UUID | null;
  totalCount: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  grossAccuracyPercent: Percentage | null;
  answeredAccuracyPercent: Percentage | null;
  cebraspeNetScore: number;
  cebraspeNetPercent: number | null;
  firstSeenCount: number;
  repeatedCount: number;
  methodologyVersion: string;
  calculatedAt: ISOInstant;
  provenance: DataProvenance;
}

export interface QuestionAttemptErrorClassification {
  id: UUID;
  questionAttemptId: UUID;
  code: DiagnosticErrorCode;
  note: string | null;
  classifiedAt: ISOInstant;
  provenance: DataProvenance;
}

export interface Review {
  id: UUID;
  studyPlanId: UUID;
  studyPlanItemId: UUID;
  sourceStudySessionId: UUID | null;
  sourceQuestionBatchId: UUID | null;
  rescheduledFromReviewId: UUID | null;
  scheduledDate: LocalDate;
  timeZone: typeof STUDY_TIME_ZONE;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | 'RESCHEDULED';
  completedAtUtc: ISOInstant | null;
  reviewMethod: string | null;
  resultKind: 'POOR' | 'PARTIAL' | 'GOOD' | 'STRONG' | null;
  note: string | null;
  creationOperationId: UUID;
  createdAt: ISOInstant;
  updatedAt: ISOInstant;
  provenance: DataProvenance;
}

export interface ConfidenceMeasurement {
  id: UUID;
  studyPlanItemId: UUID;
  value: Percentage | null;
  context: 'GENERAL' | 'BEFORE_QUESTION_BATCH' | 'AFTER_QUESTION_BATCH' | 'BEFORE_REVIEW' | 'AFTER_REVIEW';
  measuredAtUtc: ISOInstant;
  studyDate: LocalDate;
  timeZone: typeof STUDY_TIME_ZONE;
  note: string | null;
  provenance: DataProvenance;
}

export interface RetentionMeasurement {
  id: UUID;
  studyPlanItemId: UUID;
  sourceStudySessionId: UUID | null;
  sourceReviewId: UUID | null;
  sourceQuestionBatchId: UUID | null;
  retentionIntervalSeconds: number;
  measuredAtUtc: ISOInstant;
  value: Percentage | null;
  sampleSize: number;
  sampleSufficient: boolean;
  methodologyVersion: string;
  provenance: DataProvenance;
}

export interface Goal {
  id: UUID;
  studyPlanId: UUID;
  studyPlanItemId: UUID | null;
  kind: 'TIME' | 'QUESTIONS' | 'REVIEWS' | 'MASTERY';
  targetValue: number | null;
  targetUnit: 'SECONDS' | 'COUNT' | 'PERCENTAGE';
  startsOn: LocalDate;
  endsOn: LocalDate;
  timeZone: typeof STUDY_TIME_ZONE;
  status: 'ACTIVE' | 'SUPERSEDED' | 'CANCELLED';
  supersedesGoalId: UUID | null;
  creationOperationId: UUID;
  createdAt: ISOInstant;
  cancelledAt: ISOInstant | null;
  provenance: DataProvenance;
}

export interface MockExam {
  id: UUID;
  studyPlanId: UUID;
  examDate: LocalDate;
  timeZone: typeof STUDY_TIME_ZONE;
  mode: 'FULL' | 'PARTIAL';
  title: string | null;
  sourceLabel: string | null;
  durationSeconds: number | null;
  p1: ExamSection;
  p2: ExamSection;
  p3: ExamSection;
  scoringPolicyCode?: 'CEBRASPE_RIGHT_MINUS_WRONG' | 'FCC_CORRECT_COUNT';
  examStructureCode?: 'TCDF_P1_P2_P3' | 'TCEGO_GERAIS_ESPECIFICOS';
  scopeCode?: 'DIRECTED_UNTIL_2026_09_24' | 'WIDE_WITH_GAPS' | 'CUSTOM' | null;
  note: string | null;
  status: 'ACTIVE' | 'VOIDED';
  creationOperationId: UUID;
  createdAt: ISOInstant;
  updatedAt: ISOInstant;
  provenance: DataProvenance;
}

export interface ExamSection { total: number; correct: number; wrong: number; blank: number }

export interface MockExamStudyItem {
  mockExamId: UUID;
  studyPlanItemId: UUID;
  attributionWeight: number;
  isPrimary: boolean;
  observedScore: Percentage | null;
}

export interface EssayPractice {
  id: UUID;
  studyPlanId: UUID;
  studyPlanItemId: UUID | null;
  practiceDate: LocalDate;
  timeZone: typeof STUDY_TIME_ZONE;
  practiceKind: 'DISCURSIVE_QUESTION' | 'TECHNICAL_INFORMATION' | 'ARGUMENTATIVE_ESSAY';
  theme: string;
  prompt: string | null;
  sourceLabel: string | null;
  durationSeconds: number | null;
  lineCount: number | null;
  scoreValue: number | null;
  scoreMax: number | null;
  correctionSourceLabel: string | null;
  note: string | null;
  status: 'ACTIVE' | 'VOIDED';
  creationOperationId: UUID;
  createdAt: ISOInstant;
  updatedAt: ISOInstant;
  provenance: DataProvenance;
}

export interface EssayPracticeStudyItem {
  essayPracticeId: UUID;
  studyPlanItemId: UUID;
  attributionWeight: number;
  isPrimary: boolean;
  observedScore: Percentage | null;
}

export interface DiagnosisSnapshot {
  id: UUID;
  studyPlanId: UUID;
  generatedAtUtc: ISOInstant;
  dataStatus: 'WAITING_FOR_DATA' | 'INSUFFICIENT_DATA' | 'AVAILABLE';
  methodologyVersion: string;
  provenance: DataProvenance;
}
