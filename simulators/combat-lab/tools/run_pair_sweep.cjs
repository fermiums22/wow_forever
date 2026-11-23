const fs=require('node:fs'),path=require('node:path');
require('../calculator/engine.js');const {Opponent}=require('../research/duel-opponent.cjs');
const root=path.join(__dirname,'..'),out=path.join(root,'results/pair-sweep-v01');
const load=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const d=load('calculator/data.json'),sample=load('results/pair-sweep-v01/builds.json');
const profiles={...load('data/duel-profiles.json').profiles,...load('data/duel-extra-profiles.json').profiles};
const seeds=8,seedStart=951000,configs={};
for(const [name,p]of Object.entries(profiles)){const c=structuredClone(d.config);c.scenarios.duel={...p,incoming_dps:p.dps,targets:1};configs[name]=c;}
const counts={};for(const b of sample.builds){const key=b.group+'|'+b.split;counts[key]=(counts[key]||0)+1;}
const splitCounts=Object.fromEntries(sample.groups.map(g=>[g.group,g.splits.length]));
const agg={},rows=[],fd=fs.openSync(path.join(out,'runs.csv'),'w');fs.writeSync(fd,'build,opponent,policy,preparation,seed,outcome,seconds\n');let total=0;
for(let bi=0;bi<sample.builds.length;bi++){
 const b=sample.builds[bi],r=b.ranks;const preps=['none'];if(r['Demonic Sacrifice'])preps.push('sac_fire');if(r['Demonic Pact'])preps.push('pact_heal');
 const weight=1/(counts[b.group+'|'+b.split]*splitCounts[b.group]*2*preps.length*seeds);
 for(const [name,p] of Object.entries(profiles)){
  const k=b.group+'|'+name;const a=agg[k]||(agg[k]={group:b.group,opponent:name,victory:0,defeat:0,timeout:0,weightedVictory:0,weightedDefeat:0,weightedTimeout:0,times:[],capped:0});
  const local={id:b.id,group:b.group,split:b.split,opponent:name,victory:0,defeat:0,timeout:0,wins:[],runs:0};let lines='';
  for(const policy of ['pressure','burst'])for(const preparation of preps)for(let i=0;i<seeds;i++){
   const result=WowLab.one(r,configs[name],{scenario:'duel',execution:'ordinary',policy,preparation,stats:{spell_power:400,health:5500,pet_health:3000,distance:20},opponent:new Opponent(p),horizon:120},seedStart+i);
   if(!Number.isFinite(result.survival)||!['victory','defeat','timeout'].includes(result.outcome))throw Error('invalid outcome');
   a[result.outcome]++;a['weighted'+result.outcome[0].toUpperCase()+result.outcome.slice(1)]+=weight;
   a.capped+=weight*(result.outcome==='victory'?result.survival:120);
   if(result.outcome==='victory'){a.times.push([result.survival,weight]);local.wins.push(result.survival);}
   local[result.outcome]++;local.runs++;total++;
   lines+=[b.id,name,policy,preparation,seedStart+i,result.outcome,result.survival.toFixed(1)].join(',')+'\n';
  }
  fs.writeSync(fd,lines);local.meanWinSeconds=local.wins.length?local.wins.reduce((a,b)=>a+b,0)/local.wins.length:null;delete local.wins;rows.push(local);
 }
 if((bi+1)%200===0)console.log(`${bi+1}/${sample.builds.length} builds; ${total} fights`);
}
fs.closeSync(fd);
const quant=(xs,p)=>{const sum=xs.reduce((s,x)=>s+x[1],0);if(!sum)return null;let n=0;for(const [t,w]of xs){n+=w;if(n>=sum*p)return t;}return xs.at(-1)[0];};
const summary=Object.values(agg).map(a=>{a.times.sort((x,y)=>x[0]-y[0]);const mean=a.weightedVictory?a.times.reduce((s,x)=>s+x[0]*x[1],0)/a.weightedVictory:null;const x={...a,meanWinSeconds:mean,medianWinSeconds:quant(a.times,.5),winP10:quant(a.times,.1),winP90:quant(a.times,.9)};delete x.times;return x;});
fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify({runs:total,builds:sample.builds.length,seeds,seedStart,horizon:120,weighting:'Equal mixed splits, equal sampled builds within split, equal policies and available preparations per build. Pure variants equally weighted. Not population win rates.',summary},null,2));
fs.writeFileSync(path.join(out,'per-build.json'),JSON.stringify(rows));
console.log('DONE '+total+' fights');for(const r of summary)console.log(JSON.stringify({group:r.group,enemy:r.opponent,mean:r.meanWinSeconds===null?null:Math.round(r.meanWinSeconds),wins:Math.round(r.weightedVictory*100),timeouts:Math.round(r.weightedTimeout*100)}));
