const fs = require('fs');
const vm = require('vm');
const ts = require('typescript');
const assert = require('assert/strict');

function load(file, helpers = {}) {
  const source = fs.readFileSync(file, 'utf8').replace(/^import[^;]+;$/gm, '');
  const box = { exports: {}, module: { exports: {} }, require: () => ({}), console, Intl, Date, ...helpers };
  box.exports = box.module.exports;
  vm.runInNewContext(ts.transpile(source, { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }), box, { filename: file });
  return box.module.exports;
}
const coverage = load('src/domain/syllabus-coverage.ts');
const metrics = load('src/domain/dashboard-metrics.ts');
const pagination = load('src/data/repositories/pagination.ts');
const schema = load('src/domain/schema-capability.ts');
const diagnosticDomain = load('src/domain/diagnostic.ts', metrics);
const cycle = load('src/domain/study-cycle.ts');

const node = (id, kind, parentId, activeForStudy = true) => ({ id, kind, parentId, activeForStudy, canonicalText: id, stableKey: id });
const nodes = [node('subject', 'SUBJECT', null), node('topic', 'TOPIC', 'subject'), node('child-a', 'SUBTOPIC', 'topic'), node('child-b', 'SUBTOPIC', 'topic'), node('old-group', 'TOPIC', 'subject', false)];
const item = (id, syllabusNodeId, currentStudyState, declaredMasteryLevel) => ({ id, syllabusNodeId, currentStudyState, declaredMasteryLevel, includedInPlan: true });
const items = [item('item-topic', 'topic', 'IN_PROGRESS', 4), item('item-a', 'child-a', 'IN_PROGRESS', 2), item('item-old', 'old-group', 'IN_PROGRESS', 4)];
const currentCoverage = coverage.calculateSyllabusCoverage(nodes, items);
assert.equal(currentCoverage.total, 4);
assert.equal(currentCoverage.started, 2, 'Retired aggregate does not increase current progress');
assert.equal(currentCoverage.byLevel.SUBTOPIC.total, 2);
assert.equal(currentCoverage.byLevel.SUBTOPIC.started, 1, 'Parent state is not applied to either child');
const currentMastery = coverage.calculateDeclaredMastery(nodes, items);
assert.equal(currentMastery.total, 2);
assert.equal(currentMastery.counts[2], 1);
assert.equal(currentMastery.counts.UNASSESSED, 1);
assert.equal(currentMastery.counts[4], 0, 'Neither old aggregate mastery nor current parent mastery propagates');
const preMigrationNode = node('legacy', 'TOPIC', null);
delete preMigrationNode.activeForStudy;
assert.equal(coverage.calculateSyllabusCoverage([preMigrationNode], []).total, 1, 'Nodes without the migration field remain compatible');

const rows = {
  study_plans: [{ id: 'plan', user_id: 'user', name: 'Fixture', official_notice_id: 'notice', status: 'ACTIVE', updated_at: '2026-09-22T00:00:00Z' }],
  syllabus_nodes: nodes.map(n => ({ id: n.id, kind: n.kind, parent_id: n.parentId, active_for_study: n.activeForStudy, canonical_text: n.canonicalText, stable_key: n.stableKey, official_notice_id: 'notice' })),
  study_plan_items: items.map(i => ({ id: i.id, syllabus_node_id: i.syllabusNodeId, current_study_state: i.currentStudyState, declared_mastery_level: i.declaredMasteryLevel, included_in_plan: i.includedInPlan, study_plan_id: 'plan', official_notice_id: 'notice', provenance_kind: 'USER_DECLARED' })),
  question_batches: [
    { id: 'batch-old', study_plan_item_id: 'item-old', total_count: 20, correct_count: 16, wrong_count: 3, blank_count: 1 },
    { id: 'batch-child', study_plan_item_id: 'item-a', total_count: 10, correct_count: 6, wrong_count: 4, blank_count: 0 },
  ].map(row => ({ ...row, study_plan_id: 'plan', study_date: '2026-09-22', status: 'ACTIVE', origin_kind: 'PRACTICE', first_seen_count: row.total_count, repeated_count: 0 })),
  study_session_day_allocations: [
    { study_session_id: 'session-old', actual_duration_seconds: 3600, itemId: 'item-old' },
    { study_session_id: 'session-child', actual_duration_seconds: 1200, itemId: 'item-a' },
  ].map(row => ({ ...row, study_date: '2026-09-22', study_sessions: { id: row.study_session_id, study_plan_id: 'plan', actual_duration_seconds: row.actual_duration_seconds, study_session_items: [{ study_plan_item_id: row.itemId, actual_duration_seconds: row.actual_duration_seconds }] } })),
};
function valueAt(row, path) { return path.split('.').reduce((value, key) => value?.[key], row); }
function clientFor(data) {
  return { from(table) {
    let selected = [...(data[table] ?? [])];
    const query = {
      select() { return query; }, order() { return query; },
      eq(field, value) { selected = selected.filter(row => valueAt(row, field) === value); return query; },
      neq(field, value) { selected = selected.filter(row => valueAt(row, field) !== value); return query; },
      in(field, values) { selected = selected.filter(row => values.includes(valueAt(row, field))); return query; },
      gte(field, value) { selected = selected.filter(row => valueAt(row, field) >= value); return query; },
      lte(field, value) { selected = selected.filter(row => valueAt(row, field) <= value); return query; },
      limit(count) { selected = selected.slice(0, count); return query; },
      maybeSingle() { return Promise.resolve({ data: selected[0] ?? null, error: null }); },
      range(from, to) { return Promise.resolve({ data: selected.slice(from, to + 1), error: null }); },
    };
    return query;
  } };
}
(async () => {
  const supabase = clientFor(rows);
  const analytics = load('src/data/repositories/analytics-repository.ts', {
    ...coverage, ...metrics, ...pagination, ...schema, supabase, RepositoryError: Error,
    scoringPolicyForNotice: () => 'FCC_CORRECT_COUNT',
  });
  const range = { start: '2026-09-22', end: '2026-09-22' };
  const dashboard = await analytics.getDashboardSnapshot('user', range);
  assert.equal(dashboard.coverage.total, 4, 'Repository maps the activity field before coverage');
  assert.equal(dashboard.mastery.total, 2);
  assert.equal(dashboard.mastery.counts.UNASSESSED, 1);
  assert.equal(dashboard.actualSeconds, 4800, 'Historical grouped time is preserved once');
  assert.equal(dashboard.subjectTimes.length, 1);
  assert.equal(dashboard.subjectTimes[0].seconds, 4800);
  assert.equal(dashboard.questions.total, 30, 'Historical grouped question batches are preserved once');
  assert.equal(dashboard.questionsBySubject[0].metrics.total, 30);

  const diagnostics = load('src/data/repositories/diagnostic-repository.ts', {
    ...analytics, ...diagnosticDomain, ...schema, ...metrics, ...cycle, supabase, RepositoryError: Error,
    getActualDurationSeconds: async () => { throw new Error('No goal query expected'); },
    getDailyJournalEntries: async () => [],
  });
  const snapshot = await diagnostics.getDiagnosticSnapshot('user', range);
  assert.equal(snapshot.questionDetails.length, 2, 'Old evidence is not copied to all new children');
  const old = snapshot.questionDetails.find(row => row.id === 'item-old');
  assert(old.label.includes('registro anterior agrupado'));
  assert(old.path.includes('registro anterior agrupado'));
  assert.equal(old.metrics.total, 20);
  assert.equal(old.included, false, 'A retired item does not imply inclusion in the current plan');
  assert.equal(snapshot.questionDetails.find(row => row.id === 'item-a').metrics.total, 10);
  assert(!snapshot.planContext.some(row => row.id === 'item-old'));
  assert(snapshot.limitations.some(value => value.includes('sem distribuir tempo, questões, estado ou domínio')));
  console.log('Independent study-unit coverage, mastery, historical time/questions and diagnostic fixture tests passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
