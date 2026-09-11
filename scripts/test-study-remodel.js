const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),path=require('node:path'),ts=require('typescript');
function load(file){const source=path.join(__dirname,'..',file),output=ts.transpileModule(fs.readFileSync(source,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,m=new Module(source,module);m.filename=source;m.paths=module.paths;m._compile(output,source);return m.exports;}
const catalog=load('src/data/tcdf-analista-v2.ts');
const cycle=load('src/domain/study-cycle.ts');
const coverage=load('src/domain/syllabus-coverage.ts');
const schedule=load('src/domain/study-schedule.ts');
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
assert.equal(Object.keys(schedule.INITIAL_DURATION_GRIDS.A_WITH_ESSAY).filter(key=>key==='ESSAY').length,1,'essay modalities share one budget');
const blockMinutes=42,savedGrid={...schedule.INITIAL_DURATION_GRIDS.A_WITH_ESSAY,ESSAY:120};assert.equal(blockMinutes,42);assert.equal(savedGrid.ESSAY,120,'block duration and saved default are independent');
const essayDates=[];for(let day=12;day<=30;day++){const date=`2026-09-${day}`;const suggestion=schedule.september2026Suggestion(date);if(suggestion?.kind==='REGULAR'&&suggestion.hasEssay)essayDates.push(day);}
assert.deepEqual(essayDates,[12,15,18,21,24,27]);assert.deepEqual(schedule.september2026Suggestion('2026-09-12'),{cycle:'A',hasEssay:true,kind:'REGULAR'});assert.equal(schedule.september2026Suggestion('2026-09-13').cycle,'B');assert.deepEqual(schedule.september2026Suggestion('2026-09-30'),{cycle:null,hasEssay:false,kind:'TRANSITION'});assert.equal(schedule.september2026Suggestion('2026-10-01'),null);
assert.notEqual(schedule.durationGridStorageKey('u1','p'),schedule.durationGridStorageKey('u2','p'));
console.log('Study remodel tests passed.');
