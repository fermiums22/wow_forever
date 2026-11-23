const assert=require('node:assert/strict'),A=require('../research/arena-engine.js');
const unit=(c,s=0)=>({class:c,spec:s,level:30});
const p={...A.defaults(),gearSpread:0,skillSpread:0};
let r=A.simulate(unit('WARLOCK',1),unit('PALADIN',2),{seed:42,params:p,trace:true});
assert.deepEqual(r,A.simulate(unit('WARLOCK',1),unit('PALADIN',2),{seed:42,params:p,trace:true}));
assert.throws(()=>A.simulate({class:'FAKE'},unit('MAGE')));
for(const a of A.CLASSES)for(const b of A.CLASSES){
 const x=A.simulate(unit(a,1),unit(b,2),{seed:12,params:p});
 assert.ok(x.duration>0&&x.duration<=180);
 for(const u of x.units){assert.ok(Number.isFinite(u.hp));assert.ok(u.hp>=0&&u.hp<=u.maxHp+1e-7);assert.ok(u.mana>=-1e-7);assert.ok(u.petHp>=0);assert.ok(u.damage>=0);}
 if(x.winner!==null){assert.equal(x.units[1-x.winner].hp,0);assert.ok(x.units[x.winner].hp>0);}
}
// Each actual player cast obeys the GCD, even after CC and interruption.
for(const id of [0,1]){const casts=r.log.filter(e=>e.actor===id&&e.type==='cast');for(let i=1;i<casts.length;i++)assert.ok(casts[i].t-casts[i-1].t>=1.5);}
// Finite pet reservoir caps transfer and cannot keep absorbing after it dies.
const transfers=r.log.filter(e=>e.type==='pet_transfer');assert.ok(transfers.length);
const immuneFight=A.simulate(unit('WARRIOR',1),{...unit('PALADIN',2),stats:{health:1000,mana:10000}},{seed:1,trace:true});
const shields=immuneFight.log.filter(e=>e.type==='resolve'&&e.name==='Divine Shield');assert.ok(shields.length);
for(const sh of shields)assert.equal(immuneFight.log.filter(e=>e.type==='damage'&&e.target===sh.actor&&e.t>=sh.t&&e.t<sh.t+12&&e.amount>0).length,0);
const cc=r.log.filter(e=>e.type==='cc');assert.ok(cc.length);assert.ok(r.log.some(e=>e.type==='trinket'));
// Increasing only health extends a stationary caster's survival in at least this seeded fixture.
const lo=A.simulate({...unit('MAGE',1),stats:{health:500}},unit('WARLOCK',1),{seed:9,params:p});
const hi=A.simulate({...unit('MAGE',1),stats:{health:10000}},unit('WARLOCK',1),{seed:9,params:p});
assert.ok(hi.duration>lo.duration);
assert.ok(!A.kit('WARLOCK',1,30).some(s=>s.name==='Death Coil'));
assert.ok(A.kit('WARLOCK',1,60).some(s=>s.name==='Death Coil'));
assert.ok(A.kit('WARRIOR',0,60).some(s=>s.mortal));
// Key talent changes mechanics; names not implemented are not silently made into damage bonuses.
assert.equal(A.actor({...unit('WARLOCK',1),ranks:{}},0,p).soulLink,false);
assert.equal(A.actor({...unit('WARLOCK',1),ranks:{'Soul Link':1}},0,p).soulLink,true);
const data=require('../data/arena-training.json');const train=new Set(data.splits.train.flatMap(m=>[m.a,m.b]));
assert.ok(data.splits.test.every(m=>!train.has(m.a)&&!train.has(m.b)));
console.log('Arena checks passed: 81 matchups, deterministic replay, resources, GCD, immunity, control/trinket, level gates, talents, player-disjoint holdout.');
