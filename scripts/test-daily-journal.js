const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

function tsLoader(stubs = {}) {
  const cache = new Map();
  function load(file) {
    file = path.resolve(file);
    if (cache.has(file)) return cache.get(file).exports;
    const module = { exports: {} }; cache.set(file, module);
    const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
    function localRequire(specifier) {
      if (Object.hasOwn(stubs, specifier)) return stubs[specifier];
      if (specifier.startsWith('.') || specifier.startsWith('@/')) {
        const resolved = specifier.startsWith('@/') ? path.resolve('src', specifier.slice(2)) : path.resolve(path.dirname(file), specifier);
        return load(`${resolved}.ts`);
      }
      return require(specifier);
    }
    new Function('require', 'module', 'exports', source)(localRequire, module, module.exports);
    return module.exports;
  }
  return load;
}


const load = tsLoader();
const journal = load('src/domain/daily-journal.ts');
assert.deepEqual(journal.dailyJournalRange('2026-09-22'), { start: '2026-09-22', end: '2026-09-22' });
assert.throws(() => journal.dailyJournalRange('2026-02-30'), /válida/);
assert.equal(journal.shiftJournalDate('2026-09-30', 1), '2026-10-01');
assert.equal(journal.shiftJournalDate('2026-10-01', -1), '2026-09-30');
const note = (date, text, extra={}) => ({ id: date, date, text, difficulties: 'Preservar dificuldade', updatedAt: 'v1', ...extra });
const entries = [note('2026-09-25', 'Continuar licitações.'), note('2026-09-22', 'Parei em CASP.'), note('2026-10-01', 'Outro mês'), note('2026-09-24', '   ')];
assert.deepEqual(journal.journalEntriesForReport(entries, '2026-09-19', '2026-09-25').map(row=>row.date), ['2026-09-22','2026-09-25']);
assert.equal(journal.formatDailyJournal(entries, '2026-09-22', '2026-09-22'), '', 'same-day editor owns the note; no duplicate');
assert.match(journal.formatDailyJournal([], '2026-09-19', '2026-09-25', 'Falha de rede'), /INDISPONÍVEL\nFalha de rede/);
assert(!journal.formatDailyJournal(entries, '2026-09-19', '2026-09-25').includes('Outro mês'));
const { buildDiagnosticText } = load('src/domain/diagnostic-text.ts');
const metrics = { total: 0, correct: 0, wrong: 0, blank: 0, firstSeen: 0, repeated: 0, net: 0, grossPercent: null, netPercent: null, scoringPolicyCode: 'FCC_CORRECT_COUNT' };
const snapshot = {
  plan: { id:'plan', name:'TCE-GO' }, range: {start:'2026-09-19',end:'2026-09-25'}, collectedAt:'2026-09-22T12:00:00Z',
  dashboard: { plannedSeconds:0,actualSeconds:0,questions:metrics,questionsBySubject:[],subjectTimes:[],reviews:{completed:0,overdueNow:0,scheduled:0,results:{POOR:0,PARTIAL:0,GOOD:0,STRONG:0}},coverage:{started:0,total:170,percent:0},masteryAvailable:true,mastery:{total:156,counts:{UNASSESSED:156,1:0,2:0,3:0,4:0}} },
  pendingEssays:[],reviews:[],questionDetails:[],questionPracticeTransparency:{aiGenerated:[],unknownOriginCount:0},errors:{counts:{},classified:0,unclassified:0},mockExams:[],essayPractices:[],planContext:[],suggestion:{text:'Referência existente',rule:'Regra existente'},notesAvailable:true,limitations:[],dailyJournal:entries,
};
const input = {difficulties:'',adjustments:'Resumo da semana.',dirty:false,generatedAt:snapshot.collectedAt};
let rendered = buildDiagnosticText(snapshot,input);
assert(rendered.includes('Parei em CASP.') && rendered.includes('Continuar licitações.') && rendered.includes('Resumo da semana.'));
assert(!rendered.includes('420 inéditas') && !rendered.includes('METAS E EXECUÇÃO'), 'no automatic phase targets in the report');
rendered=buildDiagnosticText({...snapshot,range:{start:'2026-09-22',end:'2026-09-22'}},{...input,adjustments:'Parei em CASP.',dirty:true});
assert.equal(rendered.split('Parei em CASP.').length-1,1);
assert(rendered.includes('RASCUNHO NÃO SALVO'));
assert.match(buildDiagnosticText({...snapshot,dailyJournalError:'Consulta indisponível'},input), /DIÁRIO GERAL — INDISPONÍVEL/);

function fixture({failPage=false,missing=false}={}) {
 const rows = Array.from({length:501},(_,i)=>({id:`note-${i}`,study_plan_id:'plan',period_start:'2026-09-22',period_end:'2026-09-22',time_zone:'America/Fortaleza',adjustments:`Texto ${i}`,difficulties:'Não apagar',updated_at:'v1'}));
 rows.push({id:'weekly',study_plan_id:'plan',period_start:'2026-09-19',period_end:'2026-09-25',time_zone:'America/Fortaleza',adjustments:'Semanal',difficulties:'',updated_at:'v1'});
 rows.push({id:'other',study_plan_id:'other-plan',period_start:'2026-09-22',period_end:'2026-09-22',time_zone:'America/Fortaleza',adjustments:'Outra conta',difficulties:'',updated_at:'v1'});
 const calls=[], operations=new Map(); let revision=1;
 const client={from(table){
  assert.equal(table,'diagnostic_notes');const filters=[];const q={select(){return q},eq(k,v){filters.push(r=>r[k]===v);return q},gte(k,v){filters.push(r=>r[k]>=v);return q},lte(k,v){filters.push(r=>r[k]<=v);return q},order(){return q},async maybeSingle(){calls.push({kind:'read'});return{data:rows.find(r=>filters.every(f=>f(r)))??null,error:missing?{code:'42P01'}:null}},async range(from,to){calls.push({kind:'page',from});return{data:rows.filter(r=>filters.every(f=>f(r))).slice(from,to+1),error:failPage&&from>0?{code:'NETWORK'}:null}}};return q;
 },async rpc(name,args){
  assert.equal(name,'save_diagnostic_note');calls.push({kind:'save',args});
  if(operations.has(args.p_operation_id)) return{data:operations.get(args.p_operation_id),error:null};
  if(args.p_expected_updated_at!==`v${revision}`)return{data:null,error:{code:'40001'}};
  revision++;
  const saved={id:args.p_id,period_start:args.p_period_start,period_end:args.p_period_end,difficulties:args.p_difficulties,adjustments:args.p_adjustments,updated_at:`v${revision}`};operations.set(args.p_operation_id,saved);return{data:saved,error:null};
 }};
 const repo=tsLoader({'@/lib/supabase':{supabase:client},'./catalog-repository':{RepositoryError:class RepositoryError extends Error{}}})('src/data/repositories/daily-journal-repository.ts');return{repo,calls,operations};
}
(async()=>{
 let f=fixture();
 assert.equal((await f.repo.getDailyJournalEntries('plan','2026-09-19','2026-09-25')).length,501);
 assert.deepEqual(f.calls.filter(x=>x.kind==='page').map(x=>x.from),[0,500]);
 assert.equal((await f.repo.getDailyJournalNote('plan','2026-09-22')).difficulties,'Não apagar');
 assert.equal(await f.repo.getDailyJournalNote('non-owner-plan','2026-09-22'),null);
 const payload={id:'note-0',operationId:'op',planId:'plan',date:'2026-09-22',text:'Onde parei.\nPróximo passo.',difficulties:'Não apagar',expectedUpdatedAt:'v1'};
 const saved=await f.repo.saveDailyJournalNote(payload);assert.equal(saved.text,payload.text);assert.equal(saved.difficulties,'Não apagar');
 assert.equal((await f.repo.saveDailyJournalNote(payload)).updatedAt,saved.updatedAt);assert.equal(f.operations.size,1,'retry preserves one operation');
 const params=f.calls.find(c=>c.kind==='save').args;assert.equal(params.p_period_start,params.p_period_end);assert.equal(params.p_difficulties,'Não apagar');
 await assert.rejects(()=>f.repo.saveDailyJournalNote({...payload,operationId:'different'}),/Conflito:/);
 await assert.rejects(()=>f.repo.saveDailyJournalNote({...payload,text:'x'.repeat(8001)}),/8.000/);
 await assert.rejects(()=>f.repo.getDailyJournalNote('plan','2026-02-30'),/válida/);
 f=fixture({failPage:true});await assert.rejects(()=>f.repo.getDailyJournalEntries('plan','2026-09-19','2026-09-25'),/Não foi possível/);
 f=fixture({missing:true});await assert.rejects(()=>f.repo.getDailyJournalNote('plan','2026-09-22'),/00900/);
 console.log('Diário geral: datas, preservação, retry/conflito, paginação, falhas e relatório diário/semanal aprovados.');
})().catch(error=>{console.error(error);process.exitCode=1});
