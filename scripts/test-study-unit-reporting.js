const fs = require('fs');
const vm = require('vm');
const ts = require('typescript');
const assert = require('assert/strict');
const path = require('path');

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
  // Regression for 01300: real legal catalogue parents remain the owners of
  // earlier history while the ten new children start with no inferred evidence.
  const catalogueCache = new Map();
  function loadCatalogue(file) {
    const absolute = path.resolve(file);
    if (catalogueCache.has(absolute)) return catalogueCache.get(absolute);
    const module = { exports: {} };
    catalogueCache.set(absolute, module.exports);
    vm.runInNewContext(ts.transpile(fs.readFileSync(absolute, 'utf8'), { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }), {
      module, exports: module.exports,
      require(id) { return loadCatalogue(`${id.startsWith('@/') ? path.resolve('src', id.slice(2)) : path.resolve(path.dirname(absolute), id)}.ts`); },
    }, { filename: absolute });
    return module.exports;
  }
  const catalogue = loadCatalogue('src/data/tcego-study-catalog.ts');
  const originalCatalogue = loadCatalogue('src/data/tcego-a01-2026.ts');
  const legislationKey = 'official-notice:tcego:a01:edital-01-2026/section:gerais/subject:legislacao-institucional';
  const legislation = catalogue.tcegoStudyCatalogNodes.filter(n => n.stableKey === legislationKey || n.stableKey.startsWith(`${legislationKey}/`));
  const parentIds = ['001', '008'].map(number => catalogue.tcegoStudyCatalogNodes.find(n => n.stableKey === `${legislationKey}/topic:${number}`).id);
  const newChildren = catalogue.tcegoStudyCatalogNodes.filter(n => n.kind === 'SUBTOPIC' && parentIds.includes(n.parentId));
  assert.equal(newChildren.length, 10, 'Legislation has three Constitution and seven policy subtopics');
  assert.equal(newChildren.filter(n => n.parentId === parentIds[0]).length, 3);
  assert.equal(newChildren.filter(n => n.parentId === parentIds[1]).length, 7);
  for (const parentId of parentIds) {
    const previous = originalCatalogue.tcegoA01SyllabusNodes.find(n => n.id === parentId);
    const current = catalogue.tcegoStudyCatalogNodes.find(n => n.id === parentId);
    assert.equal(current.canonicalText, previous.canonicalText, 'The full original parent text and ID are retained');
    assert.notEqual(current.activeForStudy, false, 'These parents remain active, unlike retired aggregate nodes');
  }
  const legislationItems = [
    ...parentIds.map((id, index) => item(`leg-parent-${index}`, id, 'IN_PROGRESS', 4)),
    item('leg-child', newChildren[0].id, 'NOT_STARTED', null),
  ];
  const legislationData = {
    study_plans: rows.study_plans,
    syllabus_nodes: catalogue.tcegoStudyCatalogNodes.map(n => ({ id: n.id, kind: n.kind, parent_id: n.parentId, active_for_study: n.activeForStudy, canonical_text: n.canonicalText, stable_key: n.stableKey, official_notice_id: 'notice' })),
    study_plan_items: legislationItems.map(i => ({ id: i.id, syllabus_node_id: i.syllabusNodeId, current_study_state: i.currentStudyState, declared_mastery_level: i.declaredMasteryLevel, included_in_plan: true, study_plan_id: 'plan', official_notice_id: 'notice', provenance_kind: 'USER_DECLARED' })),
    question_batches: rows.question_batches.map((batch, index) => ({ ...batch, study_plan_item_id: `leg-parent-${index}` })),
    study_session_day_allocations: rows.study_session_day_allocations.map((allocation, index) => ({ ...allocation, study_sessions: { ...allocation.study_sessions, study_session_items: [{ study_plan_item_id: `leg-parent-${index}`, actual_duration_seconds: allocation.actual_duration_seconds }] } })),
  };
  const legislationCoverage = coverage.calculateSyllabusCoverage(legislation, legislationItems);
  assert.equal(legislationCoverage.started, 2);
  assert.equal(legislationCoverage.byLevel.SUBTOPIC.total, 10);
  assert.equal(legislationCoverage.byLevel.SUBTOPIC.started, 0);
  const legislationMastery = coverage.calculateDeclaredMastery(legislation, legislationItems);
  assert.equal(legislationMastery.total, 16, 'Six unsplit topics plus ten leaf subtopics');
  assert.equal(legislationMastery.counts[4], 0, 'Old mastery stays on its parent, without assigning mastery to the new leaves');
  assert.equal(legislationMastery.counts.UNASSESSED, 16);
  const legislationSupabase = clientFor(legislationData);
  const legislationAnalytics = load('src/data/repositories/analytics-repository.ts', { ...coverage, ...metrics, ...pagination, ...schema, supabase: legislationSupabase, RepositoryError: Error, scoringPolicyForNotice: () => 'FCC_CORRECT_COUNT' });
  const legislationDashboard = await legislationAnalytics.getDashboardSnapshot('user', range);
  assert.equal(legislationDashboard.actualSeconds, 4800);
  assert.equal(legislationDashboard.subjectTimes.length, 1);
  assert.equal(legislationDashboard.questions.total, 30, 'Adding ten subtopics does not multiply previous parent questions');
  const legislationDiagnostics = load('src/data/repositories/diagnostic-repository.ts', { ...legislationAnalytics, ...diagnosticDomain, ...schema, ...metrics, ...cycle, supabase: legislationSupabase, RepositoryError: Error, getActualDurationSeconds: async () => 0, getDailyJournalEntries: async () => [] });
  const legislationSnapshot = await legislationDiagnostics.getDiagnosticSnapshot('user', range);
  assert.equal(legislationSnapshot.questionDetails.length, 2);
  assert(legislationSnapshot.questionDetails.every(detail => /^leg-parent-/.test(detail.id)), 'Historical evidence keeps its original parent association');
  assert(legislationSnapshot.questionDetails.every(detail => !detail.label.includes('registro anterior agrupado')), 'Active parents are not incorrectly labelled as retired aggregates');

  const exportRepository = load('src/data/repositories/data-export-repository.ts', {
    ...pagination, ...cycle, tcegoStudySourceNodeIds: catalogue.tcegoStudySourceNodeIds,
    AsyncStorage: { getItem: async () => null }, durationGridStorageKey: () => 'grid', tcegoDurationDefaultsStorageKey: () => 'duration',
    TCEGO_PLAN_REFERENCES: {}, TCEGO_SUBJECT_STRATEGY: [], supabase: null,
  });
  const exportData = {
    ...legislationData,
    study_plans: [{ ...rows.study_plans[0], stable_key: 'study-plan:official-notice:tcego:a01:edital-01-2026' }],
    study_session_day_allocations: [],
    question_batches: legislationData.question_batches.map(batch => ({ ...batch, study_session_id: null })),
    official_notices: [{ id: 'notice', stable_key: 'official-notice:tcego:a01:edital-01-2026' }],
  };
  const exported = await exportRepository.exportPersonalData('user', 'test', () => new Date('2026-09-22T12:00:00Z'), async request => {
    let data = exportData[request.table] ?? [];
    if (request.filter) {
      const [field, value] = request.filter;
      data = data.filter(row => Array.isArray(value) ? value.includes(row[field]) : row[field] === value);
    }
    return { data: data.slice(request.from, request.to + 1), error: null };
  });
  assert.equal(exported.format_version, '1.2.0', 'The additive catalogue does not change the export contract');
  assert.equal(exported.records.study_plan_items.length, 3, 'Export does not manufacture items for unsaved children');
  assert.equal(exported.records.question_batches.reduce((sum, batch) => sum + batch.total_count, 0), 30);
  assert.equal(exported.records.study_plan_items.find(i => i.id === 'leg-child').declared_mastery_level, null);
  for (let index = 0; index < parentIds.length; index++) {
    const savedParent = exported.records.study_plan_items.find(i => i.id === `leg-parent-${index}`);
    assert.equal(savedParent.syllabus_node_id, parentIds[index]);
    assert.equal(savedParent.declared_mastery_level, 4);
    assert.equal(savedParent.current_study_state, 'IN_PROGRESS');
  }
  const references = new Map(exported.catalog_references.syllabus_nodes.map(n => [n.id, n]));
  assert(references.has(newChildren[0].id));
  for (const reference of references.values()) if (reference.parent_id) assert(references.has(reference.parent_id), 'Every exported node retains its ancestor reference');
  for (const sourceId of catalogue.tcegoStudySourceNodeIds[newChildren[0].id]) assert(references.has(sourceId), 'Source evidence remains in the export');
  console.log('Legislation 01300: independent leaf progress, original parent history, unduplicated metrics and closed export references passed.');
  console.log('Independent study-unit coverage, mastery, historical time/questions and diagnostic fixture tests passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
