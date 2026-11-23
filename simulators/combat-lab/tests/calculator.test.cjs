const fs=require('node:fs'),assert=require('node:assert/strict');
require('../calculator/engine.js');
const data=JSON.parse(fs.readFileSync(require('node:path').join(__dirname,'../calculator/data.json'),'utf8'));
const lab=globalThis.WowLab,build=id=>data.builds.find(x=>x.id===id).ranks;
const options={scenario:'melee_focus',execution:'ordinary',policy:'pressure',preparation:'pact_heal',stats:{}};
let checks=0;function test(n,f){f();checks++;console.log('OK',n);}
test('Every starting build is legal',()=>data.builds.forEach(b=>assert.deepEqual(lab.valid(b.ranks,data.trees,51),[])));
test('Reject unknown rank and fractional values',()=>{assert.ok(lab.valid({'fake':1},data.trees).length);assert.ok(lab.valid({'Demonic Embrace':1.5},data.trees).length);});
test('Reject missing prerequisites',()=>assert.ok(lab.valid({'Demonic Pact':1},data.trees).length));
test('Conserve Soul Link damage and exhaust finite pet HP',()=>{assert.deepEqual(lab.transfer(1000,100,true),{owner:900,pet:100,hp:0});assert.equal(lab.transfer(1000,0,false).owner,1000);});
test('Wrack progress survives interruption',()=>{let d={interval:3,progress:0};assert.equal(lab.advance(d,1,2),0);assert.equal(lab.advance(d,1,1),1);});
test('Seeded replay',()=>assert.deepEqual(lab.one(build('new_pact'),data.config,options,15),lab.one(build('new_pact'),data.config,options,15)));
test('GCD and cast exclusivity from an actual action trace',()=>{
 let result=lab.one(build('new_destro'),data.config,{...options,scenario:'free_cast',execution:'ideal'},32,true);
 let actions=result.log.filter(x=>x.event==='Начало');assert.ok(actions.length>10);
 for(let i=1;i<actions.length;i++)assert.ok(actions[i].t-actions[i-1].t+1e-7>=Math.max(1.5,actions[i-1].duration));
});
test('Spell power affects damage',()=>{
 let o={...options,scenario:'free_cast',execution:'ideal',preparation:'none'};
 assert.ok(lab.batch(build('new_destro'),data.config,{...o,stats:{spell_power:600}},20).damage.mean>lab.batch(build('new_destro'),data.config,{...o,stats:{spell_power:200}},20).damage.mean);
});
test('Lost demon changes survival',()=>{
 let x=lab.batch(build('new_pact'),data.config,options,20),y=lab.batch(build('new_pact'),data.config,{...options,preparation:'sac_fire'},20);
 assert.notEqual(x.survival.mean,y.survival.mean);
});
test('All combinations produce finite, bounded output',()=>{
 for(const b of data.builds)for(const scenario of Object.keys(data.config.scenarios)){
  let r=lab.one(b.ranks,data.config,{...options,scenario},21);
  for(const k of ['damage','healing','survival','manaSpent'])assert.ok(Number.isFinite(r[k])&&r[k]>=0,b.id+' '+k);
  assert.ok(r.survival<=60);let last=0;for(const w of [3,5,10,20,60]){assert.ok(r.windows[w]>=last);last=r.windows[w];}
 }
});
const results=[];
for(const id of ['new_pact','new_sl_conflag','new_destro','published_1'])for(const scenario of ['melee_focus','caster_interrupt','free_cast']){
 const res=lab.batch(build(id),data.config,{...options,scenario},200);delete res.example;results.push({id,scenario,...res});
}
fs.writeFileSync(require('node:path').join(__dirname,'../results/calculator-2400-runs.json'),JSON.stringify({version:'browser-v0.2',seed_start:731003,n:2400,results},null,2));
console.log(checks+' tests passed; 2400 browser-engine simulations saved.');
