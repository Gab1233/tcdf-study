const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const ts = require('typescript');

function loadTypeScriptModule(sourcePath) {
  const output = ts.transpileModule(fs.readFileSync(sourcePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const testModule = new Module(sourcePath, module);
  testModule.filename = sourcePath;
  testModule.paths = module.paths;
  testModule._compile(output, sourcePath);
  return testModule.exports;
}

const {
  CANONICAL_STUDY_CYCLE_BY_SUBJECT_STABLE_KEY,
  buildCanonicalSubjectBootstrapItems,
  filterPlanItemsForStudyCycle,
  resolveEffectiveStudyCycle,
  todayStudyCyclePreferenceKey,
} = loadTypeScriptModule(path.join(__dirname, '..', 'src', 'domain', 'study-cycle.ts'));
const { tcdfAnalystNoticeV2, tcdfAnalystSyllabusNodes } = loadTypeScriptModule(path.join(__dirname, '..', 'src', 'data', 'tcdf-analista-v2.ts'));

const canonicalEntries = Object.entries(CANONICAL_STUDY_CYCLE_BY_SUBJECT_STABLE_KEY);
const canonicalKeys = canonicalEntries.map(([stableKey]) => stableKey);
const tcdfEntries = canonicalEntries.filter(([key]) => key.startsWith(tcdfAnalystNoticeV2.stableKey));
const tcdfKeys = tcdfEntries.map(([key]) => key);
assert.equal(canonicalEntries.length, 30, 'the canonical map must contain both catalogs');
assert.equal(tcdfEntries.length, 16, 'TCDF must keep exactly 16 catalog subjects');
assert.equal(tcdfEntries.filter(([, cycle]) => cycle === 'A').length, 8, 'exactly 8 TCDF subjects must belong to A');
assert.equal(tcdfEntries.filter(([, cycle]) => cycle === 'B').length, 8, 'exactly 8 TCDF subjects must belong to B');
assert.equal(new Set(canonicalKeys).size, canonicalKeys.length, 'canonical subject stableKeys must not be duplicated');
const officialNodesByStableKey = new Map(tcdfAnalystSyllabusNodes.map((node) => [node.stableKey, node]));
const officialNodesById = new Map(tcdfAnalystSyllabusNodes.map((node) => [node.id, node]));
for (const stableKey of tcdfKeys) {
  assert.equal(officialNodesByStableKey.get(stableKey)?.kind, 'SUBJECT', `${stableKey} must be an exact official SUBJECT stableKey`);
}

const planId = '00000000-0000-4000-8000-000000000099';
const recordedAt = '2026-09-11T12:00:00.000Z';
const emptyBootstrap = buildCanonicalSubjectBootstrapItems(planId, tcdfAnalystNoticeV2.id, [], tcdfAnalystSyllabusNodes, recordedAt);
assert.equal(emptyBootstrap.length, 16, 'an empty plan must receive exactly 16 SUBJECT items');
assert.ok(emptyBootstrap.every((item) => item.studyCycle === null), 'bootstrap must keep study_cycle null');
assert.ok(emptyBootstrap.every((item) => officialNodesById.get(item.syllabusNodeId)?.kind === 'SUBJECT'), 'bootstrap must not create topics or subtopics');
assert.equal(emptyBootstrap.filter((item) => resolveEffectiveStudyCycle(item, emptyBootstrap, tcdfAnalystSyllabusNodes).cycle === 'A').length, 8);
assert.equal(emptyBootstrap.filter((item) => resolveEffectiveStudyCycle(item, emptyBootstrap, tcdfAnalystSyllabusNodes).cycle === 'B').length, 8);
assert.equal(buildCanonicalSubjectBootstrapItems(planId, tcdfAnalystNoticeV2.id, emptyBootstrap, tcdfAnalystSyllabusNodes, recordedAt).length, 0, 'a second bootstrap must be idempotent');

const preservedSubject = { ...emptyBootstrap[0], includedInPlan: false, studyCycle: 'B', currentStudyState: 'MASTERED', difficulty: 5, provenance: { ...emptyBootstrap[0].provenance, kind: 'USER_DECLARED' } };
const incompleteBootstrap = buildCanonicalSubjectBootstrapItems(planId, tcdfAnalystNoticeV2.id, [preservedSubject], tcdfAnalystSyllabusNodes, recordedAt);
assert.equal(incompleteBootstrap.length, 15, 'an incomplete plan must receive only missing SUBJECT items');
assert.equal(preservedSubject.includedInPlan, false, 'an explicitly excluded existing SUBJECT must remain excluded');
assert.equal(preservedSubject.currentStudyState, 'MASTERED', 'existing settings must not be overwritten');
assert.equal(preservedSubject.provenance.kind, 'USER_DECLARED', 'existing provenance must not be overwritten');
assert.ok(!incompleteBootstrap.some((item) => item.syllabusNodeId === preservedSubject.syllabusNodeId), 'an existing SUBJECT must not be recreated');

const id = (value) => `00000000-0000-4000-8000-${String(value).padStart(12, '0')}`;
const node = (number, parent, kind, stableKey) => ({ id: id(number), parentId: parent?.id ?? null, kind, stableKey });
const subjectA = node(1, null, 'SUBJECT', 'official-notice:tcdf:analista:v2/section:15.1.2/subject:direito-constitucional');
const topicA = node(2, subjectA, 'TOPIC', `${subjectA.stableKey}/item:1`);
const subtopic = node(3, topicA, 'SUBTOPIC', `${topicA.stableKey}/item:1.1`);
const subjectB = node(4, null, 'SUBJECT', 'official-notice:tcdf:analista:v2/section:15.1.2/subject:direito-previdenciario');
const unknownSubject = node(5, null, 'SUBJECT', 'custom:subject');
const nodes = [subjectA, topicA, subtopic, subjectB, unknownSubject];
const item = (number, syllabusNode, studyCycle = null, includedInPlan = true) => ({ id: id(number + 10), syllabusNodeId: syllabusNode.id, studyCycle, includedInPlan });

const canonicalA = item(1, subjectA);
const canonicalB = item(2, subjectB);
const inheritedTopic = item(3, topicA);
assert.equal(resolveEffectiveStudyCycle(canonicalA, [canonicalA], nodes).cycle, 'A');
assert.equal(resolveEffectiveStudyCycle(canonicalB, [canonicalB], nodes).cycle, 'B');
assert.equal(resolveEffectiveStudyCycle(inheritedTopic, [canonicalA, inheritedTopic], nodes).cycle, 'A');

const explicitTopicB = item(4, topicA, 'B');
const inheritedSubtopicB = item(5, subtopic);
assert.deepEqual(resolveEffectiveStudyCycle(explicitTopicB, [canonicalA, explicitTopicB], nodes), { cycle: 'B', source: 'ITEM' });
assert.deepEqual(resolveEffectiveStudyCycle(inheritedSubtopicB, [canonicalA, explicitTopicB, inheritedSubtopicB], nodes), { cycle: 'B', source: 'ANCESTOR' });

const explicitChildA = item(6, subtopic, 'A');
assert.equal(resolveEffectiveStudyCycle(explicitChildA, [explicitTopicB, explicitChildA], nodes).cycle, 'A');

const excluded = item(7, subjectA, null, false);
const unresolved = item(8, unknownSubject);
const choices = [canonicalA, canonicalB, excluded, unresolved];
assert.deepEqual(filterPlanItemsForStudyCycle(choices, nodes, 'A').map(({ id }) => id), [canonicalA.id]);
assert.deepEqual(filterPlanItemsForStudyCycle(choices, nodes, 'B').map(({ id }) => id), [canonicalB.id]);
assert.deepEqual(filterPlanItemsForStudyCycle(choices, nodes, 'ALL').map(({ id }) => id), [canonicalA.id, canonicalB.id, unresolved.id]);
assert.notEqual(todayStudyCyclePreferenceKey('account-one'), todayStudyCyclePreferenceKey('account-two'));
assert.notEqual(todayStudyCyclePreferenceKey('account-one','plan-tcdf'), todayStudyCyclePreferenceKey('account-one','plan-tcego'));
assert.notEqual(todayStudyCyclePreferenceKey('account-one'), todayStudyCyclePreferenceKey('account-one','plan-tcdf'));

console.log('Study-cycle domain tests passed.');
