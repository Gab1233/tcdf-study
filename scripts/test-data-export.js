const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('assert');
function load(file,dependencies={}){let source=fs.readFileSync(file,'utf8').replace(/^import[^;]+;$/gm,'');source=ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022});const box={module:{exports:{}},exports:{},require:id=>dependencies[id]??{},Intl,Date,console,setTimeout,clearTimeout,JSON,Blob:global.Blob,URL:global.URL,document:global.document};Object.assign(box,...Object.values(dependencies));box.exports=box.module.exports;vm.runInNewContext(source,box);return box.module.exports;}
const pagination=load('src/data/repositories/pagination.ts');
const cycle=load('src/domain/study-cycle.ts');
const schedule=load('src/domain/study-schedule.ts');
const storage={requested:[],values:new Map(),async getItem(key){this.requested.push(key);return this.values.get(key)??null;}};
const helpers={AsyncStorage:storage,readAllPages:pagination.readAllPages,durationGridStorageKey:schedule.durationGridStorageKey,todayStudyCyclePreferenceKey:cycle.todayStudyCyclePreferenceKey,tcegoDurationDefaultsStorageKey:(user,plan)=>`tcdf-study:${user}:${plan}:tcego-duration-defaults-v1`,contestSelectionStorageKey:user=>`tcdf-study:${user??'guest'}:selected-contest`,TCEGO_PLAN_REFERENCES:{version:'test'},TCEGO_SUBJECT_STRATEGY:[],tcegoStudySourceNodeIds:{'node-unit':['node-aggregate']},supabase:null};
const repository=load('src/data/repositories/data-export-repository.ts',{helpers});
const controllerModule=load('src/domain/data-export-controller.ts');
class DummyFile{constructor(){this.uri='file://dummy';this.exists=false;}create(){}write(){}delete(){}}
const fileModule=load('src/lib/data-export-file.ts',{native:{File:DummyFile,Paths:{cache:{}},Sharing:{isAvailableAsync:async()=>true,shareAsync:async()=>{}},Platform:{OS:'android'}}});
const plan={id:'plan-1',user_id:'user-a',stable_key:'study-plan:official-notice:tcego:a01:edital-01-2026',official_notice_id:'notice-1',name:'Plano',status:'ARCHIVED',starts_on:null,target_date:null,created_at:'2026-01-01T00:00:00Z',updated_at:'2026-01-01T00:00:00Z'};
const item4={id:'item-4',study_plan_id:'plan-1',official_notice_id:'notice-1',syllabus_node_id:'node-1',declared_mastery_level:4};
const itemNull={...item4,id:'item-null',declared_mastery_level:null};
function completeFixture(){return {
 study_plans:[plan],study_plan_items:[item4,itemNull],
 planned_study_blocks:[{id:'block-1',study_plan_id:'plan-1',rescheduled_from_block_id:null},{id:'block-2',study_plan_id:'plan-1',rescheduled_from_block_id:'block-1'}],
 planned_study_block_items:[{planned_study_block_id:'block-1',study_plan_item_id:'item-4'}],
 study_sessions:[{id:'session-1',study_plan_id:'plan-1',planned_study_block_id:'block-1'}],
 study_session_items:[{study_session_id:'session-1',study_plan_item_id:'item-null'}],
 study_session_day_allocations:Array.from({length:1001},(_,i)=>({study_session_id:'session-1',study_date:`day-${String(i).padStart(4,'0')}`})),
 goals:[{id:'goal-1',study_plan_id:'plan-1',study_plan_item_id:null,supersedes_goal_id:null},{id:'goal-2',study_plan_id:'plan-1',study_plan_item_id:'item-4',supersedes_goal_id:'goal-1'}],
 study_timer_runs:[{id:'timer-1',study_plan_id:'plan-1',study_plan_item_id:'item-4',planned_study_block_id:'block-1',finalized_session_id:'session-1'}],
 essay_practices:[{id:'practice-1',study_plan_id:'plan-1',study_plan_item_id:null}],
 planned_essay_activities:[{id:'essay-activity-1',study_plan_id:'plan-1',practice_id:'practice-1'}],
 official_notices:[{id:'notice-1',stable_key:'notice:v1'}],syllabus_nodes:[{id:'node-root',official_notice_id:'notice-1',parent_id:null,stable_key:'root'},{id:'node-1',official_notice_id:'notice-1',parent_id:'node-root',stable_key:'node'}],
 };}
function clone(data){return JSON.parse(JSON.stringify(data));}
function readerFor(data,fail){return async request=>{if(fail?.(request))return{data:null,error:new Error('page failed')};let rows=data[request.table]??[];if(request.filter){const [field,value]=request.filter;rows=Array.isArray(value)?rows.filter(row=>value.includes(row[field])):rows.filter(row=>row[field]===value);}rows=[...rows].sort((a,b)=>request.order.map(key=>String(a[key]??'')).join('\0').localeCompare(request.order.map(key=>String(b[key]??'')).join('\0')));return{data:rows.slice(request.from,request.to+1),error:null};};}
const fixedNow=()=>new Date('2026-09-11T12:00:00Z');
(async()=>{
 storage.values.set(cycle.todayStudyCyclePreferenceKey('user-a','plan-1'),'B');storage.values.set(schedule.durationGridStorageKey('user-a','plan-1'),JSON.stringify({A_WITHOUT_ESSAY:{PORTUGUESE:45}}));
 const data=completeFixture();const exported=await repository.exportPersonalData('user-a','1.0.0',fixedNow,readerFor(data));const json=JSON.parse(JSON.stringify(exported));
 assert.equal(json.records.study_plan_items[0].declared_mastery_level,4);assert.strictEqual(json.records.study_plan_items[1].declared_mastery_level,null);assert.equal(json.records.study_session_day_allocations.length,1001);assert.equal(json.counts_by_type.study_session_day_allocations,1001);assert.equal(new Set(json.records.study_session_day_allocations.map(row=>`${row.study_session_id}|${row.study_date}`)).size,1001);
 assert.equal(json.scope.contest,'TCEGO_A01_2026');assert.equal(json.scope.plans,'TCEGO_OWNED_INCLUDING_ARCHIVED');assert.equal(json.units.persisted_duration_fields,'SECONDS');assert.equal(json.units.local_duration_grid_values,'MINUTES');assert.equal(json.local_preferences.entries.find(entry=>entry.key.endsWith('duration-grids')).value.A_WITHOUT_ESSAY.PORTUGUESE,45);assert(storage.requested.includes('tcdf-study:user-a:plan-1:today-study-cycle'));assert(!storage.requested.some(key=>/token|auth|session/i.test(key)));
 const baseReader=readerFor(data);const legacy=await repository.exportPersonalData('user-a','1.0.0',fixedNow,request=>request.table==='study_sessions'&&request.fields.includes('transverse_category')?Promise.resolve({data:null,error:{code:'PGRST204',message:'column transverse_category is absent'}}):baseReader(request));assert.equal(legacy.records.study_sessions[0]._schema_compatibility,'PRE_TCEGO_MIGRATION');assert(legacy.limitations.some(value=>value.includes('migrations TCE-GO')));

 const independent=clone(data);
 independent.study_plan_items.push({...item4,id:'item-unit',syllabus_node_id:'node-unit',declared_mastery_level:null});
 independent.syllabus_nodes.push({id:'node-aggregate',official_notice_id:'notice-1',parent_id:'node-root',stable_key:'old-aggregate',active_for_study:false},{id:'node-unit',official_notice_id:'notice-1',parent_id:'node-1',stable_key:'independent-unit',active_for_study:true});
 const independentExport=await repository.exportPersonalData('user-a','1.0.0',fixedNow,readerFor(independent));
 assert.equal(independentExport.format_version,'1.2.0');
 assert.equal(independentExport.catalog_references.syllabus_nodes.find(node=>node.id==='node-unit').active_for_study,true);
 assert.equal(independentExport.catalog_references.syllabus_nodes.find(node=>node.id==='node-aggregate').active_for_study,false,'Source aggregate is preserved even without a saved item');
 assert(independentExport.catalog_references.syllabus_nodes.some(node=>node.id==='node-root'),'Ancestry stays complete');
 assert(independentExport.limitations.some(value=>value.includes('registros anteriores agrupados')));
 assert.equal(independentExport.records.study_plan_items.find(item=>item.id==='item-unit').declared_mastery_level,null,'No source mastery propagates into the child export');
 const missingFieldReader=readerFor(data);let legacyNodeRequests=0;
 const before01200=await repository.exportPersonalData('user-a','1.0.0',fixedNow,request=>{
  if(request.table==='syllabus_nodes'&&request.fields.includes('active_for_study'))return Promise.resolve({data:null,error:{code:'PGRST204',message:"Could not find the 'active_for_study' column of 'syllabus_nodes' in the schema cache"}});
  if(request.table==='syllabus_nodes')legacyNodeRequests++;
  return missingFieldReader(request);
 });
 assert(legacyNodeRequests>0);assert(before01200.catalog_references.syllabus_nodes.every(node=>node._schema_compatibility==='PRE_STUDY_UNITS_MIGRATION'&&!('active_for_study' in node)));
 assert(before01200.limitations.some(value=>value.includes('migration 01200')));
 for(const error of [{code:'42501',message:'permission denied for active_for_study'},{code:'PGRST204',message:"Could not find the 'unknown_column' column in the schema cache"},{message:'network unavailable'}]){
  let catalogCalls=0;await assert.rejects(()=>repository.exportPersonalData('user-a','1.0.0',fixedNow,request=>{if(request.table==='syllabus_nodes'){catalogCalls++;return Promise.resolve({data:null,error});}return missingFieldReader(request);}));assert.equal(catalogCalls,1,'Non-optional, permission, and network failures must not trigger fallback');
 }
 const circular=clone(data);circular.syllabus_nodes.find(node=>node.id==='node-root').parent_id='node-1';
 await assert.rejects(()=>repository.exportPersonalData('user-a','1.0.0',fixedNow,readerFor(circular)),/Ciclo inesperado/);
 const brokenEssay=clone(data);brokenEssay.planned_essay_activities[0].practice_id='missing';await assert.rejects(()=>repository.exportPersonalData('user-a','1.0.0',fixedNow,readerFor(brokenEssay)),/planned_essay_activities\.practice_id/);
 const brokenSessionItem=clone(data);brokenSessionItem.study_session_items[0].study_plan_item_id='missing';await assert.rejects(()=>repository.exportPersonalData('user-a','1.0.0',fixedNow,readerFor(brokenSessionItem)),/study_session_items\.study_plan_item_id/);
 const brokenBlockItem=clone(data);brokenBlockItem.planned_study_block_items[0].study_plan_item_id='missing';await assert.rejects(()=>repository.exportPersonalData('user-a','1.0.0',fixedNow,readerFor(brokenBlockItem)),/planned_study_block_items\.study_plan_item_id/);
 await assert.rejects(()=>repository.exportPersonalData('user-a','1.0.0',fixedNow,readerFor(data,r=>r.table==='study_session_day_allocations'&&r.from===500)),/page failed/);
 const empty=await repository.exportPersonalData('empty','1.0.0',fixedNow,readerFor({study_plans:[]}));assert.equal(empty.records.study_plans.length,0);
 let resolveA;const deferred=new Promise(resolve=>resolveA=resolve);const controller=new controllerModule.DataExportController(id=>id==='a'?deferred:Promise.resolve({...empty,scope:{account_id:id,contest:'TCEGO_A01_2026',plans:'TCEGO_OWNED_INCLUDING_ARCHIVED'}}));controller.setAccount('a');const stale=controller.run();controller.setAccount('b');const current=await controller.run();resolveA(empty);await assert.rejects(stale,/conta ou a operação mudou/i);assert.equal(controller.current('b'),current);
 let resolveFirst;const first=new Promise(resolve=>resolveFirst=resolve);let calls=0;const race=new controllerModule.DataExportController(()=>++calls===1?first:Promise.resolve(empty));race.setAccount('a');const slow=race.run();const fast=await race.run();resolveFirst(empty);await assert.rejects(slow,/operação mudou/i);assert.equal(race.current('a'),fast);
 let resolveHandler,rejectHandler;const pendingHandler=new Promise((resolve,reject)=>{resolveHandler=resolve;rejectHandler=reject});let handlerCurrent=true;const callbacks=[];const oldHandler=controllerModule.runCurrentExportAction({action:()=>pendingHandler,isCurrent:()=>handlerCurrent,onSuccess:()=>callbacks.push('success'),onError:()=>callbacks.push('error'),onFinally:()=>callbacks.push('finally')});handlerCurrent=false;rejectHandler(new Error('old error'));await oldHandler;assert.deepStrictEqual(callbacks,[]);
 let finishCurrent;const currentHandler=controllerModule.runCurrentExportAction({action:async()=>42,isCurrent:()=>true,onSuccess:value=>callbacks.push(`success:${value}`),onError:()=>callbacks.push('unexpected-error'),onFinally:()=>{finishCurrent=true}});await currentHandler;assert.deepStrictEqual(callbacks,['success:42']);assert.equal(finishCurrent,true);
 const result={accountId:'a',operationId:1,data:empty,json:'{"ok":true}\n',fileName:'export.json'};
 let valid=true,resolveAvailability,created=0;const availability=new Promise(resolve=>resolveAvailability=resolve);const duringAvailability=fileModule.saveOrShareExport(result,()=>{if(!valid)throw new Error('stale');},{platform:'android',downloadWeb(){},isSharingAvailable:()=>availability,createTemporaryFile(){created++;return{uri:'file://x',delete(){}}},share:async()=>{},retainAfterShare(){}});valid=false;resolveAvailability(true);await assert.rejects(duringAvailability,/stale/);assert.equal(created,0);
 let deleted=0;await assert.rejects(()=>fileModule.saveOrShareExport(result,()=>{}, {platform:'android',downloadWeb(){},isSharingAvailable:async()=>true,createTemporaryFile(){return{uri:'file://x',delete(){deleted++}}},share:async()=>{throw new Error('share failed')},retainAfterShare(){}}),/share failed/);assert.equal(deleted,1);
 valid=true;deleted=0;let shared=0;await assert.rejects(()=>fileModule.saveOrShareExport(result,()=>{if(!valid)throw new Error('invalidated')},{platform:'android',downloadWeb(){},isSharingAvailable:async()=>true,createTemporaryFile(){valid=false;return{uri:'file://x',delete(){deleted++}}},share:async()=>{shared++},retainAfterShare(){}}),/invalidated/);assert.equal(deleted,1);assert.equal(shared,0);
 let resolveShare;const sharing=new Promise(resolve=>resolveShare=resolve);let retained=0;deleted=0;const inUse=fileModule.saveOrShareExport(result,()=>{}, {platform:'android',downloadWeb(){},isSharingAvailable:async()=>true,createTemporaryFile(){return{uri:'file://x',delete(){deleted++}}},share:()=>sharing,retainAfterShare(){retained++}});await Promise.resolve();await Promise.resolve();assert.equal(deleted,0);assert.equal(retained,0);resolveShare();await inUse;assert.equal(deleted,0);assert.equal(retained,1);
 let downloads=0;const web=await fileModule.saveOrShareExport(result,()=>{}, {platform:'web',downloadWeb(){downloads++},isSharingAvailable:async()=>false,createTemporaryFile(){throw Error()},share:async()=>{},retainAfterShare(){}});assert.equal(web.kind,'DOWNLOADED');assert.equal(downloads,1);
 console.log('Data export repository, controller and file delivery fixture tests passed.');
})().catch(error=>{console.error(error);process.exitCode=1});
