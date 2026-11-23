const E=require('./team-engine.cjs');
const POLICIES=[{name:'coordinated',coordination:.95,error:.02,reaction:.25},{name:'ordinary',coordination:.7,error:.12,reaction:.75},{name:'disrupted',coordination:.35,error:.25,reaction:1.25}];
// Utility is a declared design preference, not an empirical win probability.
const WEIGHTS={outcome:40,survival:20,health:15,windows:15,resources:10};
function utility(r,weights=WEIGHTS){const own=r.units.filter(u=>u.team===0),mean=(xs,f)=>xs.reduce((s,x)=>s+f(x),0)/xs.length;
 const components={outcome:r.winner===0?1:r.winner===null?.5:0,survival:mean(own,u=>u.hp>0?1:0),health:mean(own,u=>u.hp/u.maxHp),windows:Math.min(1,r.metrics[0].windowSeconds/20),resources:mean(own,u=>u.hp>0?(u.maxMana?Math.min(1,u.mana/u.maxMana):1):0)};
 return {score:Object.entries(weights).reduce((s,[k,w])=>s+w*components[k],0),components};
}
function scenarios(distribution,level=30,seeds=6){const healers=[['PRIEST',0],['PALADIN',0],['SHAMAN',2],['DRUID',2]],rows=[];let id=0;
 for(const [i,d] of distribution.entries())for(const policy of POLICIES)for(let seed=1;seed<=seeds;seed++){const h=healers[i%healers.length];rows.push({id:id++,seed:seed*7919+i*104729,weight:d.weight/(POLICIES.length*seeds),label:d.class+'/'+h[0]+'/'+policy.name,policy,enemy:[E.template(d.class,d.spec,level),E.template(h[0],h[1],level,'healer')]});}return rows;
}
function evaluate(team,rows,params,weights=WEIGHTS){if(Object.keys(weights).some(k=>!(k in WEIGHTS))||Object.values(weights).some(v=>!Number.isFinite(v)||v<0)||Math.abs(Object.values(weights).reduce((a,b)=>a+b,0)-100)>1e-8)throw Error('Score weights must be nonnegative and sum to 100');const trials=rows.map(s=>{const r=E.simulate([team,s.enemy],{seed:s.seed,scenario:s.policy,params});return {id:s.id,label:s.label,weight:s.weight,...utility(r,weights),win:r.winner===0?1:r.winner===null?.5:0,timeout:r.winner===null?1:0,windows:r.metrics[0].windowSeconds,windowDamage:r.metrics[0].windowDamage,firstKill:r.metrics[0].firstKill,duration:r.duration};});
 const norm=trials.reduce((s,t)=>s+t.weight,0),mean=k=>trials.reduce((s,t)=>s+t[k]*t.weight,0)/norm;
 return {score:mean('score'),winCredit:mean('win'),timeout:mean('timeout'),windowSeconds:mean('windows'),windowDamage:mean('windowDamage'),duration:mean('duration'),trials};
}
function delta(base,variant){const norm=base.trials.reduce((s,t)=>s+t.weight,0),groups={};let sum=0;
 for(let i=0;i<base.trials.length;i++){const a=base.trials[i],b=variant.trials[i];if(a.id!==b.id)throw Error('Unpaired trials');const diff=b.score-a.score;sum+=diff*a.weight;const g=groups[a.label]??={sum:0,w:0};g.sum+=diff*a.weight;g.w+=a.weight;}
 const values=Object.values(groups).map(g=>g.sum/g.w).sort((a,b)=>a-b),q=p=>values[Math.floor((values.length-1)*p)];
 return {score:sum/norm,windowSeconds:variant.windowSeconds-base.windowSeconds,winCredit:variant.winCredit-base.winCredit,scenarioP10:q(.1),scenarioP90:q(.9),positiveScenarioFraction:values.filter(v=>v>0).length/values.length};
}
function compare(team,rows,params,candidates,weights=WEIGHTS){for(const t of candidates){if(!E.TALENTS[t]||E.TALENTS[t].class!==team[0].class)throw Error('Unsupported candidate '+t);if(team[0].ranks?.[t])throw Error('Factorial baseline must have zero candidate ranks: '+t);}const baseline=evaluate(team,rows,params,weights),variants={},mainEffects=[];
 for(const talent of candidates){const rank=E.TALENTS[talent].max,next=structuredClone(team);next[0].ranks={...next[0].ranks,[talent]:rank};const result=evaluate(next,rows,params,weights);variants[talent]=result;const difference=delta(baseline,result),cost=rank-(team[0].ranks?.[talent]||0);mainEffects.push({talent,rank,cost,...difference,scorePerPoint:cost?difference.score/cost:null});}
 const interactions=[];
 for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++){const a=candidates[i],b=candidates[j],next=structuredClone(team);next[0].ranks={...next[0].ranks,[a]:E.TALENTS[a].max,[b]:E.TALENTS[b].max};const result=evaluate(next,rows,params,weights),difference=delta(baseline,result);interactions.push({a,b,...difference,synergy:difference.score-(variants[a].score-baseline.score)-(variants[b].score-baseline.score)});}
 return {weights,baseline,mainEffects:mainEffects.sort((a,b)=>b.score-a.score),interactions:interactions.sort((a,b)=>b.synergy-a.synergy),scenarioCount:rows.length};
}
module.exports={POLICIES,WEIGHTS,utility,scenarios,evaluate,delta,compare};
