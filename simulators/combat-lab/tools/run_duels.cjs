const fs=require('node:fs'),path=require('node:path');
require('../calculator/engine.js');
const {Opponent}=require('../research/duel-opponent.cjs');
const root=path.join(__dirname,'..');
const d=JSON.parse(fs.readFileSync(path.join(root,'calculator/data.json'),'utf8'));
const profiles=JSON.parse(fs.readFileSync(path.join(root,'data/duel-profiles.json'),'utf8'));
const ids=['new_destro','new_pact','new_sl_conflag','new_pact_conflag','published_7','published_4','published_1','published_2','published_6'];
const n=200,rows=[],raw=[];
const quant=(a,p)=>a.length?a.slice().sort((x,y)=>x-y)[Math.floor((a.length-1)*p)]:null;
for(const id of ids)for(const [name,p]of Object.entries(profiles.profiles))for(const scale of [.8,1,1.2]){
 const b=d.builds.find(b=>b.id===id),r=b.ranks;
 const c=structuredClone(d.config);c.scenarios.duel={...p,incoming_dps:p.dps*scale,targets:1};
 const preparation=r['Demonic Pact']?'pact_heal':id==='new_destro'||id==='published_4'||id==='published_7'?'sac_fire':'none';
 const policy=r['Conflagrate']?'burst':'pressure';
 let counts={victory:0,defeat:0,timeout:0},wins=[],losses=[];
 for(let i=0;i<n;i++){
  const enemy=new Opponent(p,null,scale);
  const result=WowLab.one(r,c,{scenario:'duel',execution:'ordinary',policy,preparation,stats:{spell_power:400,health:5500,pet_health:3000,distance:20},opponent:enemy,horizon:120},731003+i,i===0);
  counts[result.outcome]++;if(result.outcome==='victory')wins.push(result.survival);if(result.outcome==='defeat')losses.push(result.survival);
  raw.push({id,opponent:name,scale,seed:731003+i,outcome:result.outcome,time:result.survival,enemyHealth:result.enemyHealth,enemyHealing:result.enemyHealing});
  if(i===0&&scale===1){fs.mkdirSync(path.join(root,'results/duel-v01/traces'),{recursive:true});fs.writeFileSync(path.join(root,`results/duel-v01/traces/${id}-${name}.json`),JSON.stringify(result,null,2));}
 }
 rows.push({id,opponent:name,scale,n,preparation,policy,...counts,winMedian:quant(wins,.5),winP10:quant(wins,.1),winP90:quant(wins,.9),lossMedian:quant(losses,.5)});
}
fs.mkdirSync(path.join(root,'results/duel-v01'),{recursive:true});
fs.writeFileSync(path.join(root,'results/duel-v01/results.json'),JSON.stringify({version:profiles.version,seedStart:731003,n,horizon:120,rows},null,2));
fs.writeFileSync(path.join(root,'results/duel-v01/runs.jsonl'),raw.map(x=>JSON.stringify(x)).join('\n'));
for(const row of rows.filter(x=>x.scale===1))console.log(JSON.stringify(row));
