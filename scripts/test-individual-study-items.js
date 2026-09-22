const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const cache = new Map();
let client;
function load(file) {
  file = path.resolve(root, file);
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} }; cache.set(file, module);
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const localRequire = (name) => {
    if (name === '@/lib/supabase') return { get supabase() { return client; } };
    if (name.startsWith('@/') || name.startsWith('.')) {
      const resolved = name.startsWith('@/') ? path.join(root, 'src', name.slice(2)) : path.resolve(path.dirname(file), name);
      return load(resolved.endsWith('.ts') ? resolved : resolved + '.ts');
    }
    return require(name);
  };
  new Function('require', 'module', 'exports', source)(localRequire, module, module.exports);
  return module.exports;
}

const original = load('src/data/tcego-a01-2026.ts');
const data = load('src/data/tcego-study-catalog.ts');
const nodes = data.tcegoStudyCatalogNodes;
const active = nodes.filter(node => node.activeForStudy !== false);
const byId = new Map(nodes.map(node => [node.id, node]));
const byLabel = (label) => byId.get(Object.keys(data.tcegoStudyDisplayByNodeId).find(id => data.tcegoStudyDisplayByNodeId[id].label === label));
const { buildNoticeReadingOutline } = load('src/domain/notice-reading-outline.ts');
const { buildCatalogPresentation, displayCatalogLabel } = load('src/domain/catalog-presentation.ts');
const cycle = load('src/domain/study-cycle.ts');
assert.deepEqual(['SECTION','SUBJECT','TOPIC','SUBTOPIC'].map(kind => active.filter(n => n.kind === kind).length), [2,14,195,44]);
assert.equal(Object.keys(data.tcegoStudyReadingNodeIds).length, 239);
assert.equal(new Set(Object.values(data.tcegoStudyReadingNodeIds)).size, 239, 'Every displayed unit has a distinct persisted identity');
assert.equal(data.tcegoStudyCatalogV12Nodes.length,251);
assert.equal(data.tcegoStudyCatalogV13Nodes.length,261);
for (const node of data.tcegoStudyCatalogV12Nodes) assert.deepEqual(byId.get(node.id),node,'01300 must not change any of the 251 prior identities or fields');
assert.equal(data.tcegoLegislationNewNodes.length,10);
assert.deepEqual([...buildNoticeReadingOutline(nodes)], [...buildNoticeReadingOutline(original.tcegoA01SyllabusNodes)], 'Adding operational nodes never repeats or changes the reading source');
for (const old of original.tcegoA01SyllabusNodes) {
  const { activeForStudy, ...current } = byId.get(old.id);
  assert.deepEqual(current, old, 'Original identities and full content remain intact for historical references');
}
for (const node of active) if (node.parentId) assert.notEqual(byId.get(node.parentId)?.activeForStudy, false);
const presentation = buildCatalogPresentation(nodes);
const reverse = buildCatalogPresentation([...nodes].reverse());
assert.equal(displayCatalogLabel(byLabel('9.2.2'), presentation), '9.2.2');
assert.deepEqual([...presentation.labelById].sort(), [...reverse.labelById].sort(), 'Query order never changes editorial numbering');
const behavior = active.find(n => n.kind === 'SUBJECT' && n.stableKey.endsWith('subject:comportamento-organizacional'));
assert.equal(presentation.childrenByParent.get(behavior.id).length, 9);
assert.equal(new Set(presentation.childrenByParent.get(behavior.id).map(n => n.id)).size, 9);
assert.match(byLabel('13.2').canonicalText, /valores, atitudes e satisfação/);
const legislation = active.find(n => n.kind === 'SUBJECT' && n.stableKey.endsWith('subject:legislacao-institucional'));
assert.equal(presentation.childrenByParent.get(legislation.id).length,8,'Institutional legislation still has exactly eight parent topics');
assert.equal(presentation.childrenByParent.get(byLabel('3.1').id).length,3);
assert.equal(presentation.childrenByParent.get(byLabel('3.8').id).length,7);
for(const node of data.tcegoLegislationNewNodes){assert.equal(node.kind,'SUBTOPIC');assert.equal(node.originalReference,null);assert(data.tcegoStudyCatalogV12Nodes.some(parent=>parent.id===node.parentId),'Each new subtopic uses its unchanged real parent');}
assert.notEqual(byLabel('3.8.3').id,byLabel('3.8.5').id,'Normative 5/2024 and Administrative 5/2024 are distinct resolutions');
assert.match(byLabel('3.8.3').rawSourceText,/Resolução Normativa nº 5\/2024/);
assert.match(byLabel('3.8.5').rawSourceText,/Resolução Administrativa nº 5\/2024/);
const oldAggregate = nodes.find(n => n.parentId === behavior.id && n.activeForStudy === false);
assert(oldAggregate);

const toRow = node => ({ id:node.id, official_notice_id:node.officialNoticeId, parent_id:node.parentId, stable_key:node.stableKey, kind:node.kind, raw_source_text:node.rawSourceText,canonical_text:node.canonicalText,position:node.position,depth:node.depth,order_path:node.orderPath,raw_source_text_hash:node.rawSourceTextHash, ...(node.activeForStudy === undefined ? {} : {active_for_study:node.activeForStudy}) });
const catalog = load('src/data/repositories/catalog-repository.ts');
assert.equal(catalog.validateStudyCatalogRows(original.tcegoA01SyllabusNodes.map(toRow)), false, 'Before 01200 the old catalogue is recognized explicitly');
assert.equal(catalog.validateStudyCatalogRows(data.tcegoStudyCatalogV12Nodes.map(toRow)),true,'01200 remains valid while only the ten new institutional subtopics are unavailable');
assert.equal(catalog.validateStudyCatalogVersion(original.tcegoA01SyllabusNodes.map(toRow)),'ORIGINAL');
assert.equal(catalog.validateStudyCatalogVersion(data.tcegoStudyCatalogV12Nodes.map(toRow)),'01200');
assert.equal(catalog.validateStudyCatalogVersion(nodes.map(toRow)),'01300');
assert.equal(catalog.validateStudyCatalogRows(nodes.map(toRow)), true);
assert.throws(() => catalog.validateStudyCatalogRows(nodes.slice(0,-1).map(toRow)), /incompleto/);
const incorrect = nodes.map(toRow); incorrect[0].raw_source_text_hash = '0'.repeat(64);
assert.throws(() => catalog.validateStudyCatalogRows(incorrect), /não corresponde/);
const staleHash = nodes.map(toRow); staleHash[0].raw_source_text += ' fonte alterada';
assert.throws(() => catalog.validateStudyCatalogRows(staleHash), /não corresponde/, 'Text changes cannot hide behind an unchanged stored hash');

const planId = '97000000-0000-4000-8000-000000000001';
const userId = '97000000-0000-4000-8000-000000000002';
const plan = {id:planId,user_id:userId,official_notice_id:original.tcegoA01Notice.id,stable_key:`study-plan:${original.tcegoA01Notice.stableKey}`,name:'Teste',status:'ACTIVE'};
let nextId = 100;
const itemRows = new Map();
function addItem(node, extra={}) {
  const row = {id:`97000000-0000-4000-8000-${String(nextId++).padStart(12,'0')}`,study_plan_id:planId,official_notice_id:node.officialNoticeId,syllabus_node_id:node.id,current_study_state:'NOT_STARTED',declared_mastery_level:null,included_in_plan:true,study_cycle:null,topic_priority:null,difficulty:null,volume:null,provenance_kind:'USER_DECLARED',provenance_recorded_at:'2026-09-22T00:00:00Z',...extra};
  itemRows.set(node.id,row); return row;
}
active.filter(n => n.kind === 'SUBJECT').forEach(n => addItem(n));
const historical = addItem(oldAggregate,{current_study_state:'MASTERED',declared_mastery_level:4});
const sibling = addItem(byLabel('9.2.1'),{current_study_state:'CONSOLIDATING'});
const child = addItem(byLabel('9.2.2'),{difficulty:4.5,volume:3.5});
const previous = JSON.stringify([...itemRows]);
const mappedItems = [...itemRows.values()].map(row => ({id:row.id,syllabusNodeId:row.syllabus_node_id,includedInPlan:row.included_in_plan,studyCycle:row.study_cycle}));
assert(!cycle.filterPlanItemsForStudyCycle(mappedItems,nodes,'ALL').some(item => item.id === historical.id), 'Retired aggregates are not offered for new blocks');
assert.equal(cycle.resolveEffectiveStudyCycle(mappedItems.find(item => item.id === child.id),mappedItems,nodes).cycle,'A');

client = {from(table) {
  const filters = []; let writing = null;
  const q = {
    select(){return q;}, eq(field,value){filters.push(row => row[field] === value);return q;}, in(field,values){filters.push(row => values.includes(row[field]));return q;},
    upsert(row){writing=row;return q;}, single(){return q.execute(true);}, maybeSingle(){return q.execute(true);},
    then(resolve,reject){return q.execute(false).then(resolve,reject);},
    async execute(single) {
      if(writing){assert.equal(table,'study_plan_items');assert(!Array.isArray(writing),'No bootstrap or grouped write is necessary');const old=itemRows.get(writing.syllabus_node_id);const value={...old,...writing,id:old?.id??`new-${nextId++}`};itemRows.set(value.syllabus_node_id,value);return{data:value,error:null};}
      const rows=table==='study_plans'?[plan]:table==='study_plan_items'?[...itemRows.values()]:table==='syllabus_nodes'?nodes.map(toRow):[];
      const selected=rows.filter(row=>filters.every(filter=>filter(row)));
      return{data:single?selected[0]??null:selected,error:null};
    }
  };return q;
}};

(async()=>{
  const repository=load('src/data/repositories/study-plan-repository.ts');
  const values={currentStudyState:'ACQUIRING',declaredMasteryLevel:2,difficulty:4.5,volume:3.5,includedInPlan:true,studyCycle:null,topicPriority:null};
  const saved=await repository.saveStudyPlanItem(userId,original.tcegoA01Notice,byLabel('9.2.2'),values);
  assert.equal(saved.id,child.id);assert.equal(saved.syllabusNodeId,byLabel('9.2.2').id);
  assert.equal(saved.currentStudyState,'ACQUIRING');assert.equal(saved.difficulty,4.5);assert.equal(saved.volume,3.5);
  assert.deepEqual(itemRows.get(sibling.syllabus_node_id),sibling,'Saving a child does not update its sibling');
  assert.deepEqual(itemRows.get(historical.syllabus_node_id),historical,'Saving a child does not rewrite an old aggregate');
  const changed=JSON.parse(previous).filter(([id,row])=>JSON.stringify(itemRows.get(id))!==JSON.stringify(row));
  assert.equal(changed.length,1);
  const count=itemRows.size;const retry=await repository.saveStudyPlanItem(userId,original.tcegoA01Notice,byLabel('9.2.2'),values);
  assert.equal(retry.id,saved.id);assert.equal(itemRows.size,count,'Repeated save does not duplicate an individual item');
  const legislationParent=addItem(byLabel('3.8'),{current_study_state:'MASTERED',declared_mastery_level:4,difficulty:4.5});
  const institutionalSibling=addItem(byLabel('3.8.3'),{current_study_state:'CONSOLIDATING',declared_mastery_level:3});
  const institutionalChild=addItem(byLabel('3.8.5'));
  const institutionSaved=await repository.saveStudyPlanItem(userId,original.tcegoA01Notice,byLabel('3.8.5'),{...values,declaredMasteryLevel:1,difficulty:2});
  assert.equal(institutionSaved.id,institutionalChild.id);
  assert.equal(institutionSaved.syllabusNodeId,byLabel('3.8.5').id);
  assert.equal(institutionSaved.declaredMasteryLevel,1);
  assert.deepEqual(itemRows.get(legislationParent.syllabus_node_id),legislationParent,'Saving a resolution leaves its previous aggregate configuration unchanged');
  assert.deepEqual(itemRows.get(institutionalSibling.syllabus_node_id),institutionalSibling,'Saving Administrative 5/2024 leaves Normative 5/2024 unchanged');
  console.log('Individual study items: real unique identities, same reading outline, source preservation, independent repository save, fractional values, retry, numbering, legacy filtering and pre-migration compatibility passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
