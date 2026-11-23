// Scenario engine, not a client emulator. All numeric effects are explicit model assumptions.
const A=require('./arena-engine.js');
const TALENTS={
 'Soul Link':{class:'WARLOCK',max:1,description:'30% damage transfer to a finite demon',kind:'transfer'},
 'Demonic Embrace':{class:'WARLOCK',max:5,description:'+1.5% health per rank',kind:'health'},
 'Improved Corruption':{class:'WARLOCK',max:5,description:'Corruption cast reduced by 0.4s per rank',spell:'Corruption',castRank:.4},
 'Demonic Energies':{class:'WARLOCK',max:2,description:'Demon recovers 8%/15% of owner damage',kind:'petHeal'},
 'Improved Fear':{class:'WARLOCK',max:2,description:'Scenario assumption: fear duration +10% per rank',spell:'Fear',durationRank:.1},
 'Repentance':{class:'PALADIN',max:1,description:'Unlocks off-target incapacitation',unlock:'Repentance'},
 'Concussion Blow':{class:'WARRIOR',max:1,description:'Unlocks stun',unlock:'Concussion Blow'},
 'Mortal Strike':{class:'WARRIOR',max:1,description:'Unlocks strike with 50% healing reduction',unlock:'Mortal Strike'},
 'Thundering Strikes':{class:'SHAMAN',max:5,description:'+1 percentage point critical chance per rank',kind:'crit'},
 'Improved Ghost Wolf':{class:'SHAMAN',max:2,description:'Scenario assumption: movement speed +4% per rank',kind:'movement'},
 'Silence':{class:'PRIEST',max:1,description:'Unlocks ranged interruption',unlock:'Silence'},
 'Wyvern Sting':{class:'HUNTER',max:1,description:'Unlocks off-target incapacitation',unlock:'Wyvern Sting'},
 'Hemorrhage':{class:'ROGUE',max:1,description:'Unlocks alternative combo builder; assumed +10% damage',kind:'builder'},
 'Ice Block':{class:'MAGE',max:1,description:'Unlocks defensive immunity',unlock:'Ice Block'},
};
function validate(f){if(f.role&&!['damage','healer'].includes(f.role))throw Error('Invalid role');if(f.stats)for(const k of ['health','damageScale','skill'])if(f.stats[k]!==undefined&&(!Number.isFinite(f.stats[k])||f.stats[k]<=0))throw Error('Invalid stat '+k);if(f.ranks)for(const [k,v] of Object.entries(f.ranks)){const t=TALENTS[k];if(!t||t.class!==f.class)throw Error('Unsupported talent for '+f.class+': '+k);if(!Number.isInteger(v)||v<0||v>t.max)throw Error('Invalid rank: '+k);}}
function make(f,id,team,params){
 validate(f);const ranks=f.ranks||{},u=A.actor({...f,ranks:{}},id,params);
 Object.assign(u,{team,role:f.role||'damage',ranks,maxHp:u.maxHp*(1+.015*(ranks['Demonic Embrace']||0)),soulLink:!!ranks['Soul Link'],petLeech:[0,.08,.15][ranks['Demonic Energies']||0],critBonus:.01*(ranks['Thundering Strikes']||0),moveBonus:.04*(ranks['Improved Ghost Wolf']||0),x:team?24:0,nextDecision:0,ccUntil:0,ccCategory:null,dr:{},lastTarget:null});u.hp=u.maxHp;
 // Kits provide basic spec identity. Explicitly supported unlocks are controlled by ranks.
 u.spells=u.spells.filter(s=>!Object.values(TALENTS).some(v=>v.unlock===s.name));
 for(const [k,rank] of Object.entries(ranks)){if(!rank)continue;const talent=TALENTS[k];if(talent.unlock){const found=[0,1,2].flatMap(s=>A.kit(f.class,s,f.level||30)).find(s=>s.name===talent.unlock);if(found)u.spells.push({...found});}}
 const corruption=u.spells.find(s=>s.name==='Corruption');if(corruption)corruption.cast=Math.max(0,2-.4*(ranks['Improved Corruption']||0));
 for(const s of u.spells){if(s.name==='Fear')s.amount*=1+.1*(ranks['Improved Fear']||0);if(s.generateCombo&&ranks.Hemorrhage){s.name='Hemorrhage';s.amount*=1.1;}}
 return u;
}
function simulate(teams,options={}){
 if(!Array.isArray(teams)||teams.length!==2||teams.some(t=>!t.length||t.length>2))throw Error('Expected two teams with 1 or 2 fighters');
 if(options.horizon!==undefined&&(!Number.isFinite(options.horizon)||options.horizon<=0||options.horizon>600))throw Error('Horizon must be between 0 and 600 seconds');
 const params={...A.defaults(),...options.params,damage:{...A.defaults().damage,...options.params?.damage}},seed=options.seed||1,dt=.25,horizon=options.horizon||120;
 // Independent keyed random streams preserve paired comparisons when action counts change.
 const random=(id,t,salt)=>A.rng((seed^Math.imul(id+1,2654435761)^Math.imul(Math.round(t*4)+1,1597334677)^Math.imul(salt+1,2246822519))>>>0)();
 const units=teams.flatMap((team,ti)=>team.map((f,i)=>make(f,ti*2+i,ti,params))),log=[],windows=[[],[]],metrics=[0,1].map(()=>({damage:0,healing:0,prevented:0,ccSeconds:0,windowSeconds:0,windowDamage:0,firstKill:null}));
 const scenario={coordination:.75,error:.08,reaction:.5,...options.scenario};let t=0;
 const alive=team=>units.filter(u=>u.team===team&&u.hp>0),dist=(a,b)=>Math.abs(a.x-b.x),emit=(u,type,extra={})=>{if(options.trace)log.push({t,actor:u.id,team:u.team,type,...extra});};
 function heal(a,b,n){if(b.hp<=0)return;const value=Math.min(b.maxHp-b.hp,n*(b.mortal>t?.5:1));b.hp+=value;metrics[a.team].healing+=value;emit(a,'heal',{target:b.id,amount:value});}
 function hit(a,b,n,s,periodic=false){if(a.hp<=0||b.hp<=0)return;if(b.immune>t){metrics[b.team].prevented+=n;return;}
  if(!periodic&&random(a.id,t,17+b.id)<.04)return;
  if(s.school==='physical'&&b.evade>t&&random(a.id,t,19)<.65)return;
  if(s.school!=='physical'&&!periodic&&b.ground>t){b.ground=0;metrics[b.team].prevented+=n;return;}
  let value=n*a.damageScale*(s.school==='physical'?1-Math.min(.7,b.armor):.94)*(a.immune>t?a.immuneMultiplier:1);
  if(!periodic&&random(a.id,t,23)<.08+a.critBonus)value*=1.5;
  const absorbed=Math.min(b.absorb,value);b.absorb-=absorbed;value-=absorbed;metrics[b.team].prevented+=absorbed;
  if(b.soulLink&&b.petHp>0){const transfer=Math.min(b.petHp,value*.3);b.petHp-=transfer;value-=transfer;metrics[b.team].prevented+=transfer;}
  value=Math.min(value,b.hp);b.hp-=value;metrics[a.team].damage+=value;if(a.petLeech&&a.petHp>0)a.petHp=Math.min(a.maxPet,a.petHp+value*a.petLeech);
  if(b.ccUntil>t&&(b.ccCategory==='incap'||b.ccCategory==='fear')){b.ccDamage+=value;if(b.ccCategory==='incap'||b.ccDamage>b.maxHp*.07)b.ccUntil=t;}
  if(s.mortal)b.mortal=t+s.mortal;if(s.slow)b.slow=t+s.slow;if(s.leech)heal(a,a,value*s.leech);
  if(b.hp===0&&metrics[a.team].firstKill===null)metrics[a.team].firstKill=t;
  emit(a,'damage',{target:b.id,name:s.name,amount:value});
 }
 function resolve(a,b,s){if(a.hp<=0||b.hp<=0)return;emit(a,'resolve',{target:b.id,name:s.name});const amount=s.amount*a.scale;
  if(b.team!==a.team&&b.immune>t)return;
  switch(s.kind){
   case 'damage':hit(a,b,amount,s);break;
   case 'dot':b.dots=b.dots.filter(d=>d.name!==s.name||d.owner!==a.id);b.dots.push({...s,owner:a.id,end:t+s.duration,next:t+s.interval});if(s.initial)hit(a,b,s.initial*a.scale,s);break;
   case 'heal':heal(a,b,amount*params.healing);break;
   case 'hot':b.hots=b.hots.filter(h=>h.name!==s.name||h.owner!==a.id);b.hots.push({...s,owner:a.id,end:t+s.duration,next:t+s.interval});break;
   case 'absorb':b.absorb=amount;break;
   case 'immune':a.immune=t+s.amount;a.immuneMultiplier=s.outgoing;a.dots=[];a.ccUntil=t;a.root=0;break;
   case 'evade':a.evade=t+s.amount;break;
   case 'ground':a.ground=t+10;break;
   case 'dispel':{const i=b.dots.findIndex(d=>d.school!=='physical');if(i>=0)b.dots.splice(i,1);break;}
   case 'interrupt':if(b.cast){b.cast=null;b.lockUntil=t+s.lock;emit(a,'interrupt',{target:b.id});}if(amount)hit(a,b,amount,s);break;
   case 'cc':case 'root':{const cat=s.category||'root',d=b.dr[cat]||{n:0,reset:0};if(t>=d.reset)d.n=0;const duration=s.amount*params.control*[1,.5,.25,0][Math.min(d.n,3)];b.dr[cat]={n:d.n+1,reset:t+duration+18};if(s.kind==='root')b.root=t+duration;else if(duration>0){b.ccUntil=t+duration;b.ccCategory=cat;b.ccDamage=0;b.cast=null;b.trinketAt=t+scenario.reaction;}emit(a,'control',{target:b.id,duration});break;}
   case 'gap':a.x=b.x+(a.team?-3:3);a.rage=Math.min(100,a.rage+15);break;
   case 'escape':a.x=Math.max(-20,Math.min(44,a.x+(a.x<b.x?-s.amount:s.amount)));a.root=0;break;
  }
 }
 function focus(team){const enemies=alive(1-team);return enemies.sort((a,b)=>(a.role==='healer'?1:0)-(b.role==='healer'?1:0)||a.hp/a.maxHp-b.hp/b.maxHp)[0];}
 function decision(a){const friends=alive(a.team),enemies=alive(1-a.team),main=focus(a.team);if(!main)return null;
  const target=random(a.id,t,31)<scenario.coordination?main:enemies[Math.floor(random(a.id,t,32)*enemies.length)];
  const weak=friends.slice().sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];let best=null,score=-Infinity;
  for(const s of a.spells){if((a.cd[s.name]||0)>t||(a.lockUntil>t&&s.school!=='physical'))continue;
   let b=target,value=40;const selfOnly=['Healthstone','Bandage'].includes(s.name);
   if(['heal','hot','absorb','dispel'].includes(s.kind))b=selfOnly?a:weak;
   if(['immune','evade','ground'].includes(s.kind))b=a;
   if(s.kind==='cc'){b=enemies.find(e=>e!==main&&e.ccUntil<=t)||target;value=75+(b.role==='healer'?30:0);if(b.ccUntil>t)continue;}
   if(s.kind==='interrupt'){b=enemies.find(e=>e.cast&&t-e.cast.start>=scenario.reaction);if(!b)continue;value=150;}
   if(s.kind==='root'){if(!b.melee||b.root>t||dist(a,b)>12)continue;value=90;}
   if(b.team!==a.team&&b.immune>t)continue;
   if(dist(a,b)>(s.range||30)||(s.minRange&&dist(a,b)<s.minRange))continue;
   if(s.threshold&&b.hp/b.maxHp>s.threshold)continue;
   if(s.opener&&t>8||s.execute&&b.hp/b.maxHp>.2||s.combo&&a.combo<s.combo)continue;
   if(s.requiresControl&&(target.ccUntil-t<s.cast||a.dots.length))continue;
   const resource=a.class==='ROGUE'?a.energy:a.class==='WARRIOR'?a.rage:a.mana/a.scale;if(resource<s.cost)continue;
   if(['immune','evade'].includes(s.kind))value=160;
   if(s.kind==='heal')value=70+(1-b.hp/b.maxHp)*90+(a.role==='healer'?20:0);
   if(s.kind==='hot'){if(b.hots.some(h=>h.name===s.name))continue;value=95;}
   if(s.kind==='absorb'){if(b.absorb>50*a.scale)continue;value=100;}
   if(s.kind==='dispel'){if(!b.dots.some(d=>d.school!=='physical'))continue;value=88;}
   if(s.kind==='dot'){if(b.dots.some(d=>d.name===s.name&&d.owner===a.id))continue;value=65;}
   if(s.kind==='ground'){if(!enemies.some(e=>e.cast)||a.ground>t)continue;value=115;}
   if(s.kind==='escape'){if(dist(a,target)>8)continue;value=110;}
   if(s.kind==='gap')value=115;
   if(s.kind==='damage')value=s.execute?120:s.combo?90:s.cd?60:40;
   if(b.ccUntil>t&&b.ccCategory==='incap'&&['damage','dot'].includes(s.kind))continue;
   if(value>score){score=value;best={s,b};}
  }return best;
 }
 for(t=0;t<horizon&&alive(0).length&&alive(1).length;t+=dt){
  const before=metrics.map(m=>m.damage);
  for(const a of units){if(a.hp<=0)continue;a.mana=Math.min(a.maxMana,a.mana+dt*a.maxMana*.0025*params.manaRegen);a.energy=Math.min(100,a.energy+10*dt);a.rage=Math.min(100,a.rage+3*dt);
   if(a.ccUntil>t&&a.trinket<=t&&a.trinketAt<=t){a.ccUntil=t;a.trinket=t+120;emit(a,'trinket');}if(a.ccUntil>t)metrics[1-a.team].ccSeconds+=dt;
   for(const d of a.dots)if(t>=d.next&&t<=d.end){d.next+=d.interval;const owner=units.find(u=>u.id===d.owner);hit(owner,a,d.amount*owner.scale,d,true);}a.dots=a.dots.filter(d=>d.end>t);
   for(const h of a.hots)if(t>=h.next&&t<=h.end){h.next+=h.interval;const owner=units.find(u=>u.id===h.owner);if(owner.hp>0)heal(owner,a,h.amount*owner.scale*params.healing);}a.hots=a.hots.filter(h=>h.end>t);
  }
  const order=units.slice().sort((a,b)=>random(a.id,t,41)-random(b.id,t,41));
  for(const a of order){if(a.hp<=0)continue;const target=focus(a.team);if(!target)break;
   if(a.petHp>0&&t>=a.nextPet){a.nextPet=t+2;if(!(target.ccUntil>t&&target.ccCategory==='incap'))hit(a,target,45*a.scale*params.petDamage,{name:'Pet',school:'physical'});}
   if(a.ccUntil>t)continue;
   if(a.cast&&a.cast.end<=t){const cast=a.cast;a.cast=null;if(dist(a,cast.target)<=cast.spell.range)resolve(a,cast.target,cast.spell);}
   if(a.immune>t&&a.immuneMultiplier===0)continue;
   if(!a.cast&&a.root<=t){const desired=a.melee?3:22,delta=dist(a,target)-desired;if(Math.abs(delta)>1)a.x+=Math.sign(target.x-a.x)*Math.sign(delta)*7*dt*(a.slow>t?.5:1)*(1+a.moveBonus);}
   if(a.auto&&t>=a.nextAuto&&(a.class==='HUNTER'?dist(a,target)>=8&&dist(a,target)<=35:dist(a,target)<=5)&&!(target.ccUntil>t&&target.ccCategory==='incap')){a.nextAuto=t+2;hit(a,target,a.auto,{name:'Auto',school:'physical'});if(a.class==='ROGUE')target.slow=t+6;}
   if(a.cast||a.gcd>t||a.nextDecision>t)continue;
   if(random(a.id,t,43)<scenario.error){a.nextDecision=t+.75;continue;}
   const selected=decision(a);if(!selected)continue;const {s,b}=selected;
   if(a.class==='ROGUE')a.energy-=s.cost;else if(a.class==='WARRIOR')a.rage-=s.cost;else a.mana-=s.cost*a.scale;
   if(s.combo)a.combo=0;if(s.generateCombo)a.combo=Math.min(5,a.combo+1);a.gcd=t+1.5;a.cd[s.name]=t+s.cd;emit(a,'cast',{name:s.name,target:b.id});
   if(s.cast)a.cast={spell:s,target:b,start:t,end:t+s.cast};else resolve(a,b,s);
  }
  for(const team of [0,1]){const enemies=alive(1-team),main=focus(team),support=enemies.find(e=>e!==main);const open=main&&main.immune<=t&&(support?(support.ccUntil>t||support.lockUntil>t):false);
   if(open){metrics[team].windowSeconds+=dt;metrics[team].windowDamage+=metrics[team].damage-before[team];const last=windows[team].at(-1);if(last&&last.end===t)last.end=t+dt;else windows[team].push({start:t,end:t+dt,target:main.id});}
  }
 }
 const winner=alive(0).length&&!alive(1).length?0:alive(1).length&&!alive(0).length?1:null;
 return {winner,duration:Math.min(t,horizon),metrics,windows,log,units:units.map(u=>({id:u.id,team:u.team,hp:u.hp,maxHp:u.maxHp,mana:u.mana,maxMana:u.maxMana,petHp:u.petHp}))};
}
function template(c,s=0,level=30,role='damage'){
 const ranks={};if(c==='WARLOCK'&&s===1)Object.assign(ranks,{'Soul Link':1,'Demonic Embrace':5,'Improved Corruption':5,'Demonic Energies':2});
 if(c==='PALADIN'&&s===2)ranks.Repentance=1;if(c==='WARRIOR'&&s===2)ranks['Concussion Blow']=1;if(c==='WARRIOR'&&s===0&&level>=40)ranks['Mortal Strike']=1;
 if(c==='MAGE'&&s===2)ranks['Ice Block']=1;if(c==='SHAMAN'&&s===1)Object.assign(ranks,{'Thundering Strikes':5,'Improved Ghost Wolf':2});
 if(c==='HUNTER'&&s===2)ranks['Wyvern Sting']=1;if(c==='PRIEST'&&s===2&&level>=40)ranks.Silence=1;if(c==='ROGUE'&&s===2)ranks.Hemorrhage=1;
 return {class:c,spec:s,level,role,ranks};
}
module.exports={simulate,TALENTS,validate,template};
