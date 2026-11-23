const assert=require('node:assert/strict'),E=require('../research/team-engine.cjs'),V=require('../research/talent-evaluator.cjs');
const team=[E.template('WARLOCK',1,60),E.template('PRIEST',0,60,'healer')],enemy=[E.template('WARRIOR',0,60),E.template('PALADIN',0,60,'healer')];
const r=E.simulate([team,enemy],{seed:12,trace:true});assert.deepEqual(r,E.simulate([team,enemy],{seed:12,trace:true}));
assert.ok(r.log.some(e=>e.type==='heal'&&e.target!==e.actor));assert.ok(r.log.some(e=>e.type==='control'));assert.ok(r.windows.some(w=>w.length));
for(const seed of [1,2,7,12,50]){const x=E.simulate([team,enemy],{seed});for(const u of x.units){assert.ok(u.hp>=0&&u.hp<=u.maxHp);assert.ok(u.mana>=-1e-8&&u.mana<=u.maxMana);assert.ok(u.petHp>=0);}if(x.winner!==null)assert.ok(x.units.filter(u=>u.team!==x.winner).every(u=>u.hp===0));}
for(const id of [0,1,2,3]){const casts=r.log.filter(e=>e.type==='cast'&&e.actor===id);for(let i=1;i<casts.length;i++)assert.ok(casts[i].t-casts[i-1].t>=1.5);}
assert.throws(()=>E.simulate([[{...team[0],ranks:{Fake:1}}],enemy]),/Unsupported/);
const baseline=structuredClone(team);baseline[0].ranks={};const rows=V.scenarios([{class:'WARRIOR',spec:0,weight:1}],60,2),study=V.compare(baseline,rows,undefined,['Soul Link','Demonic Embrace']);
assert.equal(study.mainEffects.length,2);assert.equal(study.interactions.length,1);assert.ok(study.mainEffects.every(e=>Number.isFinite(e.score)));
const identical=V.evaluate(baseline,rows);assert.equal(V.delta(identical,identical).score,0);
assert.throws(()=>V.compare(team,rows,undefined,['Soul Link']),/zero candidate/);
assert.throws(()=>V.evaluate(team,rows,undefined,{outcome:-1}),/weights/);
assert.throws(()=>E.simulate([team,enemy],{horizon:Infinity}),/Horizon/);
const report=require('../results/team-v01/talent-study.json');assert.ok(report.study.interactions.find(x=>x.a==='Soul Link'&&x.b==='Demonic Energies').synergy>0);
const {JSDOM}=require('../report_assets/node_modules/jsdom'),fs=require('node:fs'),path=require('node:path');const doc=new JSDOM(fs.readFileSync(path.join(__dirname,'../results/team-v01/report.html'),'utf8')).window.document;
assert.equal(doc.querySelectorAll('table').length,6);assert.ok(doc.querySelector('pre').textContent.includes('heal'));assert.ok(!doc.body.textContent.includes('NaN'));
console.log('Team checks passed: replay, ally healing, control windows, bounded resources, GCD, unsupported ranks, paired comparison and factorial baseline.');
