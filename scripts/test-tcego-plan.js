require('typescript');
const fs = require('fs');
const assert = require('assert');

function loadTs(file, exports) {
  let source = fs.readFileSync(file, 'utf8')
    .replace(/^import[^;]+;$/gm, '')
    .replace(/export /g, '');
  source += `\nmodule.exports={${exports.join(',')}};`;
  const js = require('typescript').transpile(source, { module: require('typescript').ModuleKind.CommonJS, target: require('typescript').ScriptTarget.ES2022 });
  const module = { exports: {} }; new Function('require','module','exports',js)(require,module,module.exports); return module.exports;
}
const catalog = loadTs('src/data/tcego-a01-2026.ts',['tcegoA01Notice','tcegoA01NoticeImport','tcegoA01SyllabusNodes']);
const plan = loadTs('src/domain/tcego-plan.ts',['TCEGO_SUBJECT_STRATEGY','tcegoDaySuggestion','tcegoPlannedTotals','calculateReferenceIpe']);
const scoring = loadTs('src/domain/calculations.ts',['calculateQuestionResult']);
const nodes = catalog.tcegoA01SyllabusNodes;
assert.equal(nodes.filter(n=>n.kind==='SECTION').length,2);
assert.equal(nodes.filter(n=>n.kind==='SUBJECT').length,14);
assert(!nodes.some(n=>/B02|Tecnologia da Informação|Engenharia de Software/i.test(n.rawSourceText)));
assert.equal(new Set(nodes.map(n=>n.id)).size,nodes.length);
assert.equal(new Set(nodes.map(n=>n.stableKey)).size,nodes.length);
assert.equal(plan.TCEGO_SUBJECT_STRATEGY.filter(x=>x.cycle==='A').length,7);
assert.equal(plan.TCEGO_SUBJECT_STRATEGY.filter(x=>x.cycle==='B').length,7);
for(const entry of plan.TCEGO_SUBJECT_STRATEGY){ assert(nodes.some(n=>n.stableKey===entry.stableKey),entry.stableKey); assert.equal(plan.calculateReferenceIpe(entry.examQuestions,entry.group,entry.volume,entry.difficulty),entry.referenceIpe); }
for(const date of ['2026-09-19','2026-09-25','2026-09-30','2026-10-01','2026-10-02']) assert.equal(Object.values(plan.tcegoDaySuggestion(date).subjectMinutes).reduce((a,b)=>a+b,0)+plan.tcegoDaySuggestion(date).transverse.reduce((a,b)=>a+b.minutes,0),780,date);
assert.deepEqual(plan.tcegoPlannedTotals(),{subjectMinutes:10245,transverseMinutes:675,totalMinutes:10920});
let september=0,october=0;for(let d=19;d<=30;d++){const x=plan.tcegoDaySuggestion(`2026-09-${d}`);september+=Object.values(x.subjectMinutes).reduce((a,b)=>a+b,0)+x.transverse.reduce((a,b)=>a+b.minutes,0)}for(let d=1;d<=2;d++){const x=plan.tcegoDaySuggestion(`2026-10-0${d}`);october+=Object.values(x.subjectMinutes).reduce((a,b)=>a+b,0)+x.transverse.reduce((a,b)=>a+b.minutes,0)}assert.equal(september,156*60);assert.equal(october,26*60);
assert.equal(plan.tcegoDaySuggestion('2026-09-19').cycle,'A'); assert.equal(plan.tcegoDaySuggestion('2026-09-30').cycle,'B'); assert.equal(plan.tcegoDaySuggestion('2026-10-01').cycle,'A'); assert.equal(plan.tcegoDaySuggestion('2026-10-03'),null);
const sample=['CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','CORRECT','WRONG','WRONG','WRONG','WRONG','BLANK'];
const fcc=scoring.calculateQuestionResult(sample,'FCC_CORRECT_COUNT'),cebraspe=scoring.calculateQuestionResult(sample,'CEBRASPE_RIGHT_MINUS_WRONG');
assert.equal(fcc.score,15); assert.equal(fcc.scorePercent,75); assert(Math.abs(fcc.answeredAccuracyPercent-78.947368)<0.0001); assert.equal(cebraspe.score,11); assert(Math.abs(cebraspe.scorePercent-55)<0.0001);
console.log(`TCE-GO validado: ${nodes.length} nós, 14 disciplinas, ciclos 7+7, fase 182h.`);
