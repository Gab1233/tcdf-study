require('typescript');
const fs = require('fs');
const assert = require('assert');
const crypto = require('crypto');

function loadTs(file, exports) {
  const path = require('node:path');
  const source = fs.readFileSync(file, 'utf8');
  const js = require('typescript').transpile(source, { module: require('typescript').ModuleKind.CommonJS, target: require('typescript').ScriptTarget.ES2022 });
  const module = { exports: {} };
  const localRequire = (name) => {
    if (name.startsWith('.') || name.startsWith('@/')) {
      const target = name.startsWith('@/') ? path.resolve('src', name.slice(2)) : path.resolve(path.dirname(file), name);
      return loadTs(target.endsWith('.ts') ? target : `${target}.ts`);
    }
    return require(name);
  };
  new Function('require','module','exports',js)(localRequire,module,module.exports); return module.exports;
}
const catalog = loadTs('src/data/tcego-a01-2026.ts',['tcegoA01Notice','tcegoA01NoticeImport','tcegoA01SyllabusNodes']);
const plan = loadTs('src/domain/tcego-plan.ts',['TCEGO_SUBJECT_STRATEGY','TCEGO_INITIAL_DURATION_DEFAULTS','restoreTcegoDurationDefaults','tcegoDaySuggestion','tcegoPlannedTotals','calculateReferenceIpe','tcegoEssayBudgetMinutes']);
const scoring = loadTs('src/domain/calculations.ts',['calculateQuestionResult']);
const presentationModule = loadTs('src/domain/catalog-presentation.ts',['buildCatalogPresentation','displayCatalogLabel','displayCatalogPath','ratingCategory','difficultyLabels','volumeLabels']);
const nodes = catalog.tcegoA01SyllabusNodes;
const providerSource=fs.readFileSync('src/providers/contest-provider.tsx','utf8');assert(providerSource.includes("catalogKey: 'TCEGO_A01_2026'"));assert(!providerSource.includes('TCDF_ANALYST_V2'));assert(!fs.readFileSync('src/components/app-screen.tsx','utf8').includes('radiogroup'));
assert.equal(nodes.filter(n=>n.kind==='SECTION').length,2);
assert.equal(nodes.filter(n=>n.kind==='SUBJECT').length,14);
assert.equal(nodes.filter(n=>n.kind==='TOPIC').length,156);assert.equal(nodes.filter(n=>n.kind==='SUBTOPIC').length,0);
assert(!nodes.some(n=>/B02|Tecnologia da Informação|Engenharia de Software/i.test(n.rawSourceText)));
assert.equal(new Set(nodes.map(n=>n.id)).size,nodes.length);
assert.equal(new Set(nodes.map(n=>n.stableKey)).size,nodes.length);
const childrenByParent=new Map();for(const node of nodes){if(!node.parentId)continue;const children=childrenByParent.get(node.parentId)??[];children.push(node);childrenByParent.set(node.parentId,children)}
for(const subject of nodes.filter(n=>n.kind==='SUBJECT')){const reconstructed=(childrenByParent.get(subject.id)??[]).map(n=>n.rawSourceText).join(' ');assert.equal(reconstructed,subject.rawSourceText,`texto integral perdido em ${subject.canonicalText}`)}
for(const node of nodes){assert.equal(crypto.createHash('sha256').update(node.rawSourceText).digest('hex'),node.rawSourceTextHash,`hash incoerente em ${node.stableKey}`)}
const topicTexts=nodes.filter(n=>n.kind==='TOPIC').map(n=>n.rawSourceText);for(const required of ['Lei nº 4.320/1964 e alterações.','Legislação aplicável ao servidor público estadual (Lei Estadual nº 20.756/2020).'])assert(topicTexts.includes(required),required);assert(topicTexts.some(t=>t.startsWith('Gestão da Qualidade: excelência nos serviços públicos')));assert(topicTexts.some(t=>t.startsWith('Receita Orçamentária. Conceito. Etapas. Estágios. Fontes.')));assert(topicTexts.some(t=>t.startsWith('Ato administrativo. Conceito, características e atributos.')&&t.includes('Formação e efeitos.')));assert(topicTexts.some(t=>t.startsWith('Despesa Orçamentária. Conceito. Etapas. Estágios. Estrutura programática.')));assert(!topicTexts.some(t=>/^\d+\/\d{4}/.test(t)));assert(!topicTexts.some(t=>/^(Conceito|Etapas|Estágios|Fontes|Conceito, características e atributos|Formação e efeitos)\.$/.test(t)));assert(nodes.filter(n=>n.kind==='TOPIC').every(n=>n.originalReference===null));
assert.equal(plan.TCEGO_SUBJECT_STRATEGY.filter(x=>x.cycle==='A').length,7);
assert.equal(plan.TCEGO_SUBJECT_STRATEGY.filter(x=>x.cycle==='B').length,7);
for(const entry of plan.TCEGO_SUBJECT_STRATEGY){ assert(nodes.some(n=>n.stableKey===entry.stableKey),entry.stableKey); assert.equal(plan.calculateReferenceIpe(entry.examQuestions,entry.group,entry.volume,entry.difficulty),entry.referenceIpe); }
for(const date of ['2026-09-19','2026-09-25','2026-09-30','2026-10-01','2026-10-02']) assert.equal(Object.values(plan.tcegoDaySuggestion(date).subjectMinutes).reduce((a,b)=>a+b,0)+plan.tcegoDaySuggestion(date).transverse.reduce((a,b)=>a+b.minutes,0),780,date);
assert.deepEqual(plan.tcegoPlannedTotals(),{subjectMinutes:10245,transverseMinutes:675,totalMinutes:10920});
let september=0,october=0;for(let d=19;d<=30;d++){const x=plan.tcegoDaySuggestion(`2026-09-${d}`);september+=Object.values(x.subjectMinutes).reduce((a,b)=>a+b,0)+x.transverse.reduce((a,b)=>a+b.minutes,0)}for(let d=1;d<=2;d++){const x=plan.tcegoDaySuggestion(`2026-10-0${d}`);october+=Object.values(x.subjectMinutes).reduce((a,b)=>a+b,0)+x.transverse.reduce((a,b)=>a+b.minutes,0)}assert.equal(september,156*60);assert.equal(october,26*60);
assert.equal(plan.tcegoDaySuggestion('2026-09-19').cycle,'A'); assert.equal(plan.tcegoDaySuggestion('2026-09-30').cycle,'B'); assert.equal(plan.tcegoDaySuggestion('2026-10-01').cycle,'A'); assert.equal(plan.tcegoDaySuggestion('2026-10-03'),null);
assert.equal(plan.tcegoEssayBudgetMinutes('2026-10-02'),0);assert.equal(plan.tcegoEssayBudgetMinutes('2026-10-03'),null);assert.equal(plan.tcegoEssayBudgetMinutes('2026-10-06'),null);
const edited=plan.restoreTcegoDurationDefaults(JSON.stringify({[plan.TCEGO_SUBJECT_STRATEGY[0].stableKey]:100}));assert.equal(plan.tcegoDaySuggestion('2026-09-19',edited).subjectMinutes[plan.TCEGO_SUBJECT_STRATEGY[0].stableKey],100);assert.equal(plan.tcegoDaySuggestion('2026-09-25',edited).subjectMinutes[plan.TCEGO_SUBJECT_STRATEGY[0].stableKey],45);assert.equal(plan.restoreTcegoDurationDefaults(null)[plan.TCEGO_SUBJECT_STRATEGY[0].stableKey],90);
const sample=['CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','WRONG','WRONG','WRONG','WRONG','BLANK'];
const fcc=scoring.calculateQuestionResult(sample,'FCC_CORRECT_COUNT'),cebraspe=scoring.calculateQuestionResult(sample,'CEBRASPE_RIGHT_MINUS_WRONG');
assert.equal(fcc.score,15); assert.equal(fcc.scorePercent,75); assert(Math.abs(fcc.answeredAccuracyPercent-78.947368)<0.0001); assert.equal(cebraspe.score,11); assert(Math.abs(cebraspe.scorePercent-55)<0.0001);
const presentation = presentationModule.buildCatalogPresentation(nodes);
const firstSubject = nodes.find(n => n.kind === 'SUBJECT');
const firstTopic = nodes.find(n => n.parentId === firstSubject.id);
assert.equal(presentationModule.displayCatalogLabel(firstSubject, presentation), '1');
assert.equal(presentationModule.displayCatalogLabel(firstTopic, presentation), '1.1');
const filtered = nodes.filter(n => n.canonicalText.includes(firstTopic.canonicalText));
assert.equal(presentationModule.displayCatalogLabel(filtered[0], presentation), '1.1');
assert.strictEqual(filtered[0], firstTopic);
const reversedPresentation = presentationModule.buildCatalogPresentation([...nodes].reverse());
assert.deepEqual([...reversedPresentation.labelById], [...presentation.labelById], 'numbering follows catalogue order, not query response order');
const syntheticSubtopic = {
  ...firstTopic,
  id: 'test-only-subtopic',
  stableKey: `${firstTopic.stableKey}/test-only-subtopic`,
  parentId: firstTopic.id,
  kind: 'SUBTOPIC',
  canonicalText: 'Detalhe sintético para teste de hierarquia',
  depth: firstTopic.depth + 1,
  orderPath: `${firstTopic.orderPath}.0001`,
  originalReference: 'Art. 1',
};
const syntheticPresentation = presentationModule.buildCatalogPresentation([...nodes, syntheticSubtopic]);
assert.equal(presentationModule.displayCatalogLabel(syntheticSubtopic, syntheticPresentation), 'Art. 1', 'official reference takes precedence over editorial numbering');
assert.equal(presentationModule.displayCatalogPath(syntheticSubtopic, syntheticPresentation), [firstSubject.canonicalText, firstTopic.canonicalText, syntheticSubtopic.canonicalText].join(' › '));
assert.equal(nodes.length, 172, 'presentation must not create coverage nodes');
assert.equal(nodes.filter(n => n.kind === 'SUBTOPIC').length, 0, 'synthetic fixture does not modify the production catalogue');
assert.equal(presentationModule.ratingCategory(null, presentationModule.difficultyLabels), 'Não definido');
assert.equal(presentationModule.ratingCategory(3.5, presentationModule.difficultyLabels), 'Alta');
assert.equal(presentationModule.ratingCategory(4.5, presentationModule.volumeLabels), 'Muito grande');
console.log(`TCE-GO validado: ${nodes.length} nós, 14 disciplinas, ciclos 7+7, fase 182h.`);
