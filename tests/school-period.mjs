import assert from 'node:assert/strict'
import {build} from 'esbuild'
const result=await build({entryPoints:['lib/counts.ts'],bundle:true,platform:'node',format:'esm',write:false});const {overview}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const teachers=[{id:'t1',archived:false},{id:'t2',archived:false},{id:'t3',archived:false},{id:'old',archived:true}];
const counts=[{teacher:'t1',day:'2026-12-23',value:10},{teacher:'t2',day:'2026-12-23',value:7},{teacher:'t3',day:'2026-12-23',value:0},{teacher:'old',day:'2026-12-23',value:100},{teacher:'t1',day:'2026-10-01',value:8},{teacher:null,source:'v',day:'2026-12-23',value:24}];
const s=overview({teachers,counts},'2026-10-01','2026-12-23');assert.equal(s.knownSum,17);assert.equal(s.connections,17);assert.equal(s.knownCount,3);assert.equal(s.total,undefined);assert.equal(s.active[0].day,'2026-12-23');assert.equal(s.series.length,0);assert.equal(s.active[2].value,0);
const single=overview({teachers,counts:[{teacher:null,source:null,day:'2026-12-23',value:15},...counts]},'2026-10-01','2026-12-23');assert.equal(single.total,15);assert.equal(single.series.length,1);assert.equal(single.knownSum,17);
const partial=overview({teachers,counts:counts.filter(c=>c.teacher!=='t2')},'2026-10-01','2026-12-23');assert.equal(partial.connections,null);assert.equal(partial.knownSum,10);assert.equal(partial.knownCount,2);
const past=overview({teachers,counts},'2026-10-01','2026-10-01');assert.equal(past.knownSum,8);assert.equal(past.knownCount,1);
const empty=overview({teachers,counts},'2026-09-01','2026-09-30');assert.equal(empty.knownSum,null);assert.equal(empty.connections,null);console.log('PASS school period: one slice, current teacher sum, genuine zero, partial counts, archived teacher exclusion, source exclusion and date bounds');
