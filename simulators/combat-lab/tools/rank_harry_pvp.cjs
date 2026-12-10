// Run from the combat-lab root. Screen the archived legal allocations, then
// repeat the comparison on fresh seeds at median and upper-quartile pressure.
const fs = require('node:fs');
require('../calculator/engine.js');
const data = require('../calculator/data.json');
const {profiles} = require('../data/harry-pvp.json');
const original = {id:'harry_original', ...require('../data/user-planned-0-21-30.json')};
const presets = data.builds.filter(b=>!b.id.startsWith('harry_'));
const pool = [original, require('../results/user-build-review/recommended.json'),
  ...presets, ...require('../results/pair-sweep-v01/builds.json').builds];
const unique = new Map();
for (const b of pool) {
  const ranks = Object.fromEntries(Object.entries(b.ranks).filter(([,n])=>n));
  const key = JSON.stringify(Object.entries(ranks).sort());
  if (!unique.has(key)) {
    const errors = WowLab.valid(ranks,data.trees,51);
    if (errors.length) throw Error(b.id+': '+errors.join(', '));
    unique.set(key,{id:b.id,ranks});
  }
}
function compare(builds, n, seed, pressures) {
  const totals = new Map(builds.map(b=>[b.id,{build:b,score:0,byMode:{}}]));
  for (const [mode,p] of Object.entries(profiles)) for (const pressure of pressures) {
    const scenario = {...data.config.scenarios[p.base],targets:p.targets,incoming_dps:p[pressure]};
    const config = {...data.config,scenarios:{test:scenario}};
    // Decompose observed HP assuming the archived Harry build's 5/5 Embrace.
    const options = {scenario:'test', execution:'ordinary', preparation:'none',horizon:p.horizon,
      stats:{health:p.observed_hp-data.config.assumptions.stamina*0.03*10*original.ranks['Demonic Embrace']}};
    for (const b of builds) {
      const row = totals.get(b.id);
      const policy = b.ranks.Conflagrate ? 'burst':'pressure';
      let damage=0, survival=0;
      for(let i=0;i<n;i++) {
        const r=WowLab.one(b.ranks,config,{...options,policy},seed+i);
        damage+=r.damage;survival+=r.survival;
      }
      const cell={damage:damage/n,survival:survival/n};
      const key=mode+'_'+pressure;
      row.byMode[key]=cell;
      const base=totals.get(original.id).byMode[key];
      row.score+=(0.6*cell.damage/base.damage+0.4*cell.survival/base.survival)/(Object.keys(profiles).length*pressures.length);
    }
  }
  return [...totals.values()].sort((a,b)=>b.score-a.score);
}
const all=[...unique.values()];
const screen=compare(all,4,12511,['incoming_dps','high_dps']);
const shortlist=new Set([original.id,...pool.slice(1,2+presets.length).map(b=>b.id),...screen.slice(0,40).map(x=>x.build.id)]);
for(const key of Object.keys(screen[0].byMode)){
  const best=[...screen].sort((a,b)=>b.byMode[key].damage-a.byMode[key].damage);
  best.slice(0,3).forEach(x=>shortlist.add(x.build.id));
}
const finalists=all.filter(b=>shortlist.has(b.id));
const results=compare(finalists,128,86291,['incoming_dps','high_dps']);
const winner=results[0].build;
winner.distribution=data.trees.map(t=>t.talents.reduce((s,x)=>s+(winner.ranks[x.en]||0),0));
winner.url='https://wowcamp.fun/ru/tools/talents/warlock/#wc20261103:v2'+data.trees.map(t=>t.talents.map(x=>winner.ranks[x.en]||0).join('').replace(/0+$/,'')).join('-').replace(/-+$/,'')+'_t0';
const report={candidates:all.length,finalists:finalists.length,screenSeeds:4,finalSeeds:128,simulations:6*(4*all.length+128*finalists.length),winner,results};
fs.writeFileSync('results/harry-pvp.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({candidates:all.length,finalists:finalists.length,winner,score:results[0].score,original:results.findIndex(r=>r.build.id===original.id)+1}));
