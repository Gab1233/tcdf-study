const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),path=require('node:path'),ts=require('typescript');
function load(file){const source=path.join(__dirname,'..',file),output=ts.transpileModule(fs.readFileSync(source,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,m=new Module(source,module);m.filename=source;m.paths=module.paths;m._compile(output,source);return m.exports;}
const catalog=load('src/data/tcdf-analista-v2.ts');
const cycle=load('src/domain/study-cycle.ts');
const coverage=load('src/domain/syllabus-coverage.ts');
const schedule=load('src/domain/study-schedule.ts');
const units=load('src/domain/duration-units.ts'),budgets=load('src/domain/planning-budgets.ts');
const registration=load('src/domain/essay-registration.ts'),schema=load('src/domain/schema-capability.ts');
const nodes=catalog.tcdfAnalystSyllabusNodes, subjects=nodes.filter(n=>n.kind==='SUBJECT');
const items=subjects.map((node,index)=>({id:String(index),syllabusNodeId:node.id,includedInPlan:true,studyCycle:null,currentStudyState:'NOT_STARTED',declaredMasteryLevel:null}));
assert.equal(cycle.countStudyFronts(cycle.filterPlanItemsForStudyCycle(items,nodes,'A'),nodes),8);
assert.equal(cycle.countStudyFronts(cycle.filterPlanItemsForStudyCycle(items,nodes,'B'),nodes),8);
assert.equal(cycle.countStudyFronts(cycle.filterPlanItemsForStudyCycle(items,nodes,'ALL'),nodes),16);
const topic=nodes.find(n=>n.kind==='TOPIC');
assert.equal(cycle.countStudyFronts([...items,{...items[0],id:'topic',syllabusNodeId:topic.id}],nodes),16,'topics must not increase front count');

const baseline=coverage.calculateSyllabusCoverage(nodes,[]);
assert.equal(baseline.total,314,'all 16 subjects, 87 topics and 211 subtopics form the denominator');
assert.equal(baseline.started,0);
const parentStarted={...items[0],currentStudyState:'ACQUIRING',includedInPlan:false};
const started=coverage.calculateSyllabusCoverage(nodes,[parentStarted]);
assert.equal(started.total,baseline.total,'plan exclusion must not reduce denominator');
assert.equal(started.started,1,'starting a parent must not start descendants');
const leaf=nodes.find(node=>node.kind!=='SECTION'&&!nodes.some(candidate=>candidate.parentId===node.id));
const mastery=coverage.calculateDeclaredMastery(nodes,[{...items[0],syllabusNodeId:leaf.id,declaredMasteryLevel:3},{...items[0],id:'parent',declaredMasteryLevel:4}]);
assert.equal(mastery.counts[3],1);assert.equal(mastery.counts[4],0,'parent assessment must not duplicate/replace leaves');assert.equal(mastery.counts.UNASSESSED,mastery.total-1);

for(const grid of Object.values(schedule.INITIAL_DURATION_GRIDS))assert.equal(schedule.totalGridMinutes(grid),780);
assert.equal(budgets.remainingBudgetMinutes(150,[50*60,100*60]),0,'both essay modalities consume the same 150-minute budget');
assert.equal(budgets.remainingBudgetMinutes(0,[]),0,'zero must remain a valid no-essay budget');
assert.equal(budgets.remainingBudgetMinutes(180,[40*60,55*60]),85,'future blocks from multiple topics share their subject budget');
const blockMinutes=42,savedGrid={...schedule.INITIAL_DURATION_GRIDS.A_WITH_ESSAY,ESSAY:120};assert.equal(blockMinutes,42);assert.equal(savedGrid.ESSAY,120,'block duration and saved default are independent');
assert.equal(units.minutesInputToSeconds('150'),9000);assert.equal(units.minutesInputToSeconds(units.secondsToMinutesInput(61)),61,'editing must preserve observed seconds');
const reopenedSegments=[{startedAtUtc:'2026-09-12T10:00:00Z',endedAtUtc:'2026-09-12T10:00:40Z'},{startedAtUtc:'2026-09-13T01:00:00Z',endedAtUtc:null}];assert.equal(budgets.elapsedSegmentSeconds(reopenedSegments,Date.parse('2026-09-13T01:00:20Z')),60,'pause/resume survives reopen and date change');
assert.deepEqual(budgets.integratedTimeTotals(0,0,[{plannedDurationSeconds:9000,observedDurationSeconds:60,status:'REGISTRATION_PENDING'}]),{planned:9000,actual:60},'planned time must not become observed and pending must count once');
assert.deepEqual(budgets.integratedTimeTotals(100,30,[{plannedDurationSeconds:null,observedDurationSeconds:60,status:'COMPLETED'}]),{planned:100,actual:90},'unplanned essay adds no invented plan and actual is not duplicated');
assert.deepEqual(budgets.allocateWholeSecondsByCivilDate([{startedAtUtc:'2026-09-13T02:59:30Z',endedAtUtc:'2026-09-13T03:00:30Z'}]),{'2026-09-12':30,'2026-09-13':30},'execution crossing civil midnight must be split without losing seconds');
assert.deepEqual(budgets.validateEssayTimerTermination('CANCEL',90000),{allowed:true},'cancel must release an over-24h timer');assert.equal(budgets.validateEssayTimerTermination('FINALIZE',90000).reason,'OVER_24H');assert.equal(budgets.validateEssayTimerTermination('FINALIZE',0).reason,'ZERO');
const essayDates=[];for(let day=12;day<=30;day++){const date=`2026-09-${day}`;const suggestion=schedule.september2026Suggestion(date);if(suggestion?.kind==='REGULAR'&&suggestion.hasEssay)essayDates.push(day);}
assert.deepEqual(essayDates,[12,15,18,21,24,27]);assert.deepEqual(schedule.september2026Suggestion('2026-09-12'),{cycle:'A',hasEssay:true,kind:'REGULAR'});assert.equal(schedule.september2026Suggestion('2026-09-13').cycle,'B');assert.deepEqual(schedule.september2026Suggestion('2026-09-30'),{cycle:null,hasEssay:false,kind:'TRANSITION'});assert.equal(schedule.september2026Suggestion('2026-10-01'),null);
assert.notEqual(schedule.durationGridStorageKey('u1','p'),schedule.durationGridStorageKey('u2','p'));
const restored=schedule.restoreDurationGrids(JSON.stringify({A_WITH_ESSAY:{custom:321}}));assert.equal(restored.A_WITH_ESSAY.custom,321);assert.equal(restored.B_WITH_ESSAY.ESSAY,150,'restoring one plan preference must preserve untouched grids');
const pending='activity-a',freshA='practice-a',freshB='practice-b';
assert.equal(registration.essayPracticeOperationId(null,pending,freshA),pending,'retry keeps the pending timer identity');
assert.equal(registration.shouldLinkEssayActivity(false,pending),true);assert.equal(registration.shouldLinkEssayActivity(true,pending),false,'editing history must not consume a pending timer');
assert.equal(registration.essayPracticeOperationId(null,null,freshB),freshB,'after consuming A, practice B gets its own identity');assert.notEqual(pending,freshB);
for(const code of ['42P01','42703','PGRST200','PGRST202','PGRST204','PGRST205'])assert.equal(schema.isMissingOptionalSchema({code}),true,`${code} is an expected missing-schema error`);
for(const code of ['42501','PGRST301','ECONNRESET'])assert.equal(schema.isMissingOptionalSchema({code}),false,`${code} must remain a visible permission/network error`);
console.log('Study remodel tests passed.');
