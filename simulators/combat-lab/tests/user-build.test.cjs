const assert=require('node:assert/strict');require('../calculator/engine.js');const d=require('../calculator/data.json'),b=require('../results/user-build-review/recommended.json');
assert.deepEqual(WowLab.valid(b.ranks,d.trees,51),[]);assert.deepEqual(b.distribution,[0,21,30]);
const opts={scenario:'free_cast',execution:'ideal',policy:'burst',preparation:'none',stats:{},noRandomProcs:true};
const a=WowLab.batch(b.ranks,d.config,{...opts,noCrit:true},20),c=WowLab.batch(b.ranks,d.config,{...opts,noCrit:false},20);
assert.ok(c.damage.mean>a.damage.mean);assert.ok(!('Touch of the Grave' in a.example.by));
const code=b.url.split(':v2')[1].split('_')[0].split('-'),decoded={};d.trees.forEach((t,i)=>t.talents.forEach((v,j)=>{if(+code[i]?.[j])decoded[v.en]=+code[i][j];}));
assert.deepEqual(decoded,Object.fromEntries(Object.entries(b.ranks).filter(([,n])=>n>0)));
const r=require('../results/user-build-review/comparison.json');assert.equal(r.rows.length,32);assert.ok(r.rows.every(r=>Number.isFinite(r.best6)&&r.survival<=60));
console.log('User build checks passed: legal 51 points, 0/21/30, no-crits/procs mode, share-link roundtrip, 32 comparison cells.');
