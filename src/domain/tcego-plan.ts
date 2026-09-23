import type { StudyCycle } from './models';

export const TCEGO_NOTICE_PREFIX = 'official-notice:tcego:a01:edital-01-2026';
const general = `${TCEGO_NOTICE_PREFIX}/section:gerais/subject:`;
const specific = `${TCEGO_NOTICE_PREFIX}/section:especificos-a01/subject:`;

export type TcegoSubjectStrategy = {
  stableKey: string; shortName: string; cycle: StudyCycle; normalMinutes: number;
  group: 'GERAIS' | 'ESPECIFICOS'; examQuestions: number; volume: number; difficulty: number;
  referenceIpe: number; newQuestionsPeriod1: number; newQuestionsPeriod2: number;
};

export const TCEGO_SUBJECT_STRATEGY: readonly TcegoSubjectStrategy[] = [
  [specific+'nocoes-de-direito-constitucional','Constitucional','A',90,'ESPECIFICOS',3,4,3.5,67.5,20,20],
  [specific+'nocoes-de-direito-administrativo','Administrativo','A',120,'ESPECIFICOS',5,4.5,4,92.5,35,35],
  [specific+'contabilidade-aplicada-ao-setor-publico','CASP','A',180,'ESPECIFICOS',5,5,5,100,45,50],
  [general+'lingua-portuguesa','Português','A',120,'GERAIS',10,4,4,90,40,45],
  [specific+'administracao-geral','Administração Geral','A',90,'ESPECIFICOS',4,3.5,3,72.5,30,30],
  [general+'legislacao-institucional','Legislação Institucional','A',120,'GERAIS',5,5,3.5,67.5,35,40],
  [specific+'administracao-estrategica','Administração Estratégica','A',60,'ESPECIFICOS',3,2.5,3,57.5,15,20],
  [specific+'nocoes-de-administracao-financeira-e-orcamentaria','AFO','B',150,'ESPECIFICOS',5,4.5,4.5,95,35,45],
  [specific+'licitacoes-e-contratos-administrativos','Licitações e Contratos Administrativos','B',135,'ESPECIFICOS',5,4,4,90,35,40],
  [general+'matematica-e-raciocinio-logico','Matemática e Raciocínio Lógico','B',150,'GERAIS',10,3,4,85,40,45],
  [specific+'nocoes-de-controle-externo','Controle Externo','B',105,'ESPECIFICOS',4,4,4,80,30,35],
  [specific+'nocoes-de-administracao-publica','Administração Pública','B',90,'ESPECIFICOS',5,4,3.5,87.5,25,30],
  [specific+'comportamento-organizacional','Comportamento Organizacional','B',75,'ESPECIFICOS',3,3,3.5,62.5,15,20],
  [specific+'gestao-de-pessoas','Gestão de Pessoas','B',75,'ESPECIFICOS',3,4,3.5,67.5,20,25],
].map(([stableKey,shortName,cycle,normalMinutes,group,examQuestions,volume,difficulty,referenceIpe,newQuestionsPeriod1,newQuestionsPeriod2]) => ({ stableKey,shortName,cycle,normalMinutes,group,examQuestions,volume,difficulty,referenceIpe,newQuestionsPeriod1,newQuestionsPeriod2 })) as readonly TcegoSubjectStrategy[];

export type TcegoTransverseCategory = 'TEST' | 'CORRECTION' | 'CLOSING' | 'REPORT';
export type TcegoDurationDefaults = Readonly<Record<string, number>>;
export const TCEGO_INITIAL_DURATION_DEFAULTS: TcegoDurationDefaults = Object.fromEntries(TCEGO_SUBJECT_STRATEGY.map((entry)=>[entry.stableKey,entry.normalMinutes]));
export function tcegoDurationDefaultsStorageKey(userId:string,planId:string){return`tcdf-study:${userId}:${planId}:tcego-duration-defaults-v1`;}
export function tcegoEssayBudgetMinutes(date:string):0|null{return date>='2026-09-19'&&date<='2026-10-02'?0:null;}
export function restoreTcegoDurationDefaults(stored:string|null):TcegoDurationDefaults {const result={...TCEGO_INITIAL_DURATION_DEFAULTS};if(!stored)return result;const parsed=JSON.parse(stored) as Record<string,unknown>;for(const key of Object.keys(result)){const value=parsed[key];if(typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=1440)result[key]=value}return result;}
export type TcegoDaySuggestion = { date: string; kind: 'REGULAR' | 'SPECIAL'; cycle: StudyCycle; subjectMinutes: Readonly<Record<string, number>>; transverse: readonly { category: TcegoTransverseCategory; minutes: number; label: string }[] };
const special: Record<string, { subjects: number[]; transverse: TcegoDaySuggestion['transverse'] }> = {
  '2026-09-25': { subjects: [45,70,120,75,45,70,25], transverse: [{category:'TEST',minutes:165,label:'T1 · 70 novas (25 Gerais + 45 Específicos), dirigido até 24/09 · alvo 54/70'},{category:'CORRECTION',minutes:135,label:'Correção T1'},{category:'CLOSING',minutes:30,label:'Fechamento'}] },
  '2026-10-02': { subjects: [105,90,75,60,45,30,30], transverse: [{category:'TEST',minutes:165,label:'T2 · 70 novas (25 Gerais + 45 Específicos), amostra ampla · alvo 56/70'},{category:'CORRECTION',minutes:150,label:'Correção T2'},{category:'REPORT',minutes:30,label:'Relatório'}] },
};
export function tcegoDaySuggestion(date: string, durationDefaults: TcegoDurationDefaults = TCEGO_INITIAL_DURATION_DEFAULTS): TcegoDaySuggestion | null {
  if (date < '2026-09-19' || date > '2026-10-02') return null;
  const days = Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse('2026-09-19T12:00:00Z')) / 86400000);
  const cycle: StudyCycle = days % 2 === 0 ? 'A' : 'B';
  const subjects = TCEGO_SUBJECT_STRATEGY.filter((entry) => entry.cycle === cycle);
  const exception = special[date];
  return { date, kind: exception ? 'SPECIAL' : 'REGULAR', cycle, subjectMinutes: Object.fromEntries(subjects.map((entry, index) => [entry.stableKey, exception?.subjects[index] ?? durationDefaults[entry.stableKey] ?? entry.normalMinutes])), transverse: exception?.transverse ?? [] };
}
export const TCEGO_PLAN_REFERENCES = {
  provenance: 'USER_STRATEGY', version: 'fase-2026-09-19-a-2026-10-02-v1', examDate: '2027-01-17',
  periods: [
    { start: '2026-09-19', end: '2026-09-25', plannedHours: 91, studyNew: 420, testNew: 70, repeated: 60, performanceTarget: { percent: 78, minimumCorrect: 328, denominator: 420 }, recoveryTarget: '30/40' },
    { start: '2026-09-26', end: '2026-10-02', plannedHours: 91, studyNew: 480, testNew: 70, repeated: 80, performanceTarget: { percent: 82, minimumCorrect: 394, denominator: 480 }, recoveryTarget: '32/40' },
  ],
} as const;
export function calculateReferenceIpe(questions: number, group: 'GERAIS'|'ESPECIFICOS', volume: number, difficulty: number) { const p=100*(questions*(group==='GERAIS'?1:2))/10; return .5*p+.25*(20*volume)+.25*(20*difficulty); }
export function tcegoPlannedTotals() { let subject=0, transverse=0; for(let d=19;d<=30;d++){const s=tcegoDaySuggestion(`2026-09-${d}`)!;subject+=Object.values(s.subjectMinutes).reduce((a,b)=>a+b,0);transverse+=s.transverse.reduce((a,b)=>a+b.minutes,0);} for(let d=1;d<=2;d++){const s=tcegoDaySuggestion(`2026-10-0${d}`)!;subject+=Object.values(s.subjectMinutes).reduce((a,b)=>a+b,0);transverse+=s.transverse.reduce((a,b)=>a+b.minutes,0);} return {subjectMinutes:subject,transverseMinutes:transverse,totalMinutes:subject+transverse}; }
