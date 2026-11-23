const fs=require('node:fs'),path=require('node:path');
const A=require('../research/arena-engine.js'),data=require('../data/arena-training.json');
const out=path.join(__dirname,'../results/arena-v01');fs.mkdirSync(out,{recursive:true});
const pool=data.splits.train.filter(m=>data.fighters[m.a].class!==data.fighters[m.b].class);
// Deterministic sample; test players never enter parameter search.
const train=pool.filter((_,i)=>i%Math.max(1,Math.floor(pool.length/500))===0).slice(0,600);
const hash=n=>(Math.imul(n+1,2654435761)>>>0);
function prediction(m,p,seeds){let win=0,timeout=0,time=0;
 for(let i=0;i<seeds;i++){
  const r=A.simulate(data.fighters[m.a],data.fighters[m.b],{params:p,seed:hash(m.id+i*100003)});
  win+=r.winner===0?1:r.winner===null?.5:0;timeout+=r.winner===null;time+=r.duration;
 }return {p:(win+1)/(seeds+2),timeout:timeout/seeds,duration:time/seeds};
}
function evaluate(rows,p,seeds,details=false){let brier=0,logloss=0,timeout=0,time=0,correct=0;const byClass={},pred=[];
 for(const m of rows){const q=prediction(m,p,seeds),y=m.winner===0?1:0;brier+=(q.p-y)**2;logloss-=y*Math.log(q.p)+(1-y)*Math.log(1-q.p);timeout+=q.timeout;time+=q.duration;correct+=q.p===.5?.5:(q.p>.5)==!!y?1:0;
  const a=data.fighters[m.a].class,b=data.fighters[m.b].class;
  if(a!==b)for(const [c,actual,expected] of [[a,y,q.p],[b,1-y,1-q.p]]){byClass[c]??={n:0,actual:0,predicted:0};byClass[c].n++;byClass[c].actual+=actual;byClass[c].predicted+=expected;}
  if(details)pred.push({...m,...q});
 }for(const v of Object.values(byClass)){v.actual/=v.n;v.predicted/=v.n;}
 return {n:rows.length,brier:brier/rows.length,logloss:logloss/rows.length,accuracy:correct/rows.length,timeoutRate:timeout/rows.length,meanDuration:time/rows.length,byClass,...(details?{predictions:pred}:{})};
}
function penalty(p){return .012*Object.values(p.damage).reduce((s,x)=>s+Math.log(x)**2,0)+.01*['healing','petDamage','control'].reduce((s,k)=>s+Math.log(p[k])**2,0);}
let best=A.defaults(),score=evaluate(train,best,2).brier+penalty(best);const history=[{step:'initial',objective:score}];
const dims=[...A.CLASSES,'healing','petDamage','control'];
for(const step of [.18,.09])for(const key of dims){
 let chosen=best,current=score;
 for(const sign of [-1,1]){const p=structuredClone(best),base=A.CLASSES.includes(key)?p.damage:p; // class coefficients scale dealt damage, never outcome probabilities
  base[key]=Math.max(.65,Math.min(1.5,base[key]+sign*step));const loss=evaluate(train,p,2).brier+penalty(p);
  if(loss<current){current=loss;chosen=p;}
 }
 best=chosen;score=current;history.push({step,key,objective:score});console.log(JSON.stringify(history.at(-1)));
}
// Freeze parameters before evaluating the player-disjoint holdout.
fs.writeFileSync(path.join(out,'parameters.json'),JSON.stringify(best,null,2));
const baseline=evaluate(data.splits.test,A.defaults(),12,true),fitted=evaluate(data.splits.test,best,12,true);
const prior=pool.reduce((s,m)=>s+(m.winner===0),0)/pool.length;
const naiveBrier=data.splits.test.reduce((s,m)=>s+(prior-(m.winner===0?1:0))**2,0)/data.splits.test.length;
const report={version:'arena-0.1',audit:data.audit,trainingSample:train.length,trainingSeedsPerMatch:2,testSeedsPerMatch:12,
 objective:'Player-disjoint training subset Brier + shrinkage. Damage coefficients bounded 0.65–1.5; healing, pet damage and CC global.',
 trainedParameters:best,history,baseline,fitted,naiveBrier,
 conclusion:fitted.brier<baseline.brier?'Improved over untuned simulator on held-out players.':'No held-out improvement: do not claim calibration success.',
 beatsNaive:fitted.brier<naiveBrier,
 evaluationCaveat:'Development diagnostic: this holdout has been inspected during development; confirm future predictive claims on a new tournament or untouched external set.',
 limitation:'Outcome calibration does not validate actions or durations; level 60 is unvalidated scenario extrapolation.'};
fs.writeFileSync(path.join(out,'calibration.json'),JSON.stringify(report,null,2));
const trace=A.simulate({class:'WARLOCK',spec:1,level:30},{class:'PALADIN',spec:2,level:30},{params:best,seed:42,trace:true});
fs.writeFileSync(path.join(out,'example-duel.json'),JSON.stringify(trace,null,2));
console.log(JSON.stringify({baselineBrier:baseline.brier,fittedBrier:fitted.brier,naiveBrier,testN:fitted.n,timeout:fitted.timeoutRate,conclusion:report.conclusion}));
