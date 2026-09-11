const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('assert');
function load(file,exports){let source=fs.readFileSync(file,'utf8').replace(/^import[^;]+;$/gm,'');source=ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022});const box={module:{exports:{}},exports:{},require:(id)=>{if(id.includes('analytics-repository'))return{};throw Error(id)},Intl,Date,console};box.exports=box.module.exports;vm.runInNewContext(source,box);return box.module.exports;}
const d=load('src/domain/diagnostic.ts');
assert.deepStrictEqual({...d.weekContaining('2026-09-11')},{start:'2026-09-07',end:'2026-09-13'});
assert.deepStrictEqual({...d.shiftWeek({start:'2026-09-07',end:'2026-09-13'},-1)},{start:'2026-08-31',end:'2026-09-06'});
const m=d.aggregateQuestionMetrics([{total_count:10,correct_count:8,wrong_count:1,blank_count:1},{total_count:30,correct_count:12,wrong_count:12,blank_count:6,first_seen_count:10,repeated_count:20}]);assert.equal(m.netPercent,17.5);assert.equal(m.grossPercent,50);assert.equal(m.answeredAccuracyPercent,20/33*100);assert.equal(m.repeated,20);
assert.equal(d.aggregateQuestionMetrics([]).netPercent,null);
assert.match(d.chooseSuggestion({overdueReviews:2,subjects:[]}).text,/2/);
assert.match(d.chooseSuggestion({overdueReviews:0,subjects:[{id:'b',name:'B',included:true,studiedSeconds:1,metrics:{...m,total:19}},{id:'a',name:'A',included:true,studiedSeconds:1,metrics:{...m,total:20,netPercent:-1}}]}).text,/A/);
console.log('Diagnostic domain tests passed.');
