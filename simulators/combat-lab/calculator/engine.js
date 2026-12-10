/* Browser stress engine v0.2. No arena win-rate claims. Standard-library only.
   Constants: data/model.json; mechanics audit: data/audit.json.
   Deliberately independent RNG from the archived Python experiment. */
(function(global){
'use strict';
function valid(r,trees,total=null){
 const all=trees.flatMap(t=>t.talents), by=Object.fromEntries(all.map(t=>[t.en,t]));
 let errors=[];
 for(const [name,n] of Object.entries(r))if(!by[name]||!Number.isInteger(n)||n<0||n>by[name].max)errors.push('Недопустимый ранг: '+name);
 let spent=Object.values(r).reduce((a,b)=>a+b,0);
 if(spent>51)errors.push('Больше 51 очка');
 if(total!==null&&spent!==total)errors.push('Нужно распределить ровно '+total+' очко');
 for(const tr of trees)for(const t of tr.talents)if(r[t.en]){
  let above=tr.talents.filter(x=>x.row<t.row).reduce((s,x)=>s+(r[x.en]||0),0);
  if(above<t.reqPoints)errors.push(t.ru+': нужно '+t.reqPoints+' очков выше');
  for(const dep of t.req){let p=all.find(x=>x.id===dep.id);if((r[p.en]||0)<dep.qty)errors.push(t.ru+': требуется '+p.ru);}
 }
 return errors;
}
function random(seed){let x=seed|0;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296;};}
function transfer(d,hp,active){let p=active?Math.min(hp,d*.3):0;return {owner:d-p,pet:p,hp:hp-p};}
function advance(dot,dt,speed=1){dot.progress+=dt*speed;let n=Math.floor((dot.progress+1e-9)/dot.interval);dot.progress-=n*dot.interval;return n;}
function one(r,config,options,seed,trace=false){
 const a={...config.assumptions,...options.stats},sc=config.scenarios[options.scenario],ex=config.execution[options.execution],rnd=random(seed),R=n=>r[n]||0;
 const opponent=options.opponent||null,horizon=options.horizon||sc.horizon||60;
 const dt=.1,maxHp=a.health+a.stamina*.03*R('Demonic Embrace')*10,maxMana=a.mana*(1+.05*R('Fel Vitality')),maxPet=a.pet_health*(1+.05*R('Fel Vitality'));
 let hp=maxHp,mana=maxMana,pet=maxPet,t=0,ready=0,gcd=0,cast=null,channel=null,damage=0,healing=0,petDamage=0,control=0,spent=0,failures=0,stone=false,nightfall=false;
 let sacrificed=null,petKind='succubus',sl=!!R('Soul Link'),petBusy=0,ccStart=0,ccEnd=0,nextPet=2,nextCC=0,nextEnv=0,moving=false,los=false,procReady=0,regen=4,summons=0,drCount=0,drEnd=-100;
 let cd={},lock={},buff={},dots={},windows={},log=[],by={},hpCurve=[],dmgCurve=[],castSeconds=0;
 const event=(e,extra={})=>{if(trace)log.push({t:Math.round(t*10)/10,event:e,...extra});};
 const heal=v=>{let actual=Math.max(0,Math.min(v,maxHp-hp));hp+=actual;healing+=actual;};
 if(options.preparation==='pact_heal'&&R('Demonic Pact'))sacrificed='felhunter';
 if(options.preparation==='sac_fire'&&R('Demonic Sacrifice')){sacrificed='succubus';pet=0;petKind=null;sl=false;}
 const power=()=>a.spell_power+(pet>0?[0,.33,.67,1][R('Demonic Knowledge')]*60:0);
 function spell(n){let s={...config.spells[n]};
  if(['Shadow Bolt','Immolate','Incinerate'].includes(n))s.cast-=.1*R('Bane');
  if(n==='Corruption')s.cast=Math.max(0,2-.4*R('Improved Corruption'));
  if(n==='Shadow Bolt'&&nightfall)s.cast=0;
  if(s.tree==='destruction')s.mana*=1-[0,.03,.06,.1][R('Cataclysm')];
  return s;
 }
 const key=(target,n)=>target+'|'+n;
 function mult(n,s,target,tick){let m=1;
  if(s.school==='shadow')m*=1+.02*R('Shadow Mastery');
  if(sl&&pet>0)m*=1.03;
  if(sacrificed===(s.school==='fire'?'succubus':'imp'))m*=1.15;
  if(pet>0&&petKind===(s.school==='shadow'?'succubus':'imp'))m*=1+.02*R('Master Demonologist');
  if((buff[s.school]||0)>t)m*=1+.04*R('Shadow and Flame');
  if(s.tree==='destruction')m*=1+[0,.03,.07,.1][R('Agonizing Flames')];
  if(n==='Corruption')m*=1+.02*R('Improved Corruption');
  if(n==='Bane of Agony')m*=1+.05*R('Improved Bane of Agony');
  if(n==='Immolate'&&!tick)m*=1+.1*R('Aftermath');
  if(n==='Incinerate'&&dots[key(target,'Immolate')])m*=1.25;
  if(['Drain Life','Wrack'].includes(n)){
   let count=['Corruption','Bane of Agony','Siphon Life'].filter(x=>dots[key(target,x)]).length;
   m*=1+.04*R('Soul Siphon')*count;
   if(n==='Drain Life')m*=1+[0,.07,.13,.2][R('Improved Drains')];
  }
  if(n==='Wrack')m*=a.wrack_multiplier;
  if(s.school==='shadow'&&(buff.isb||0)>t)m*=1+.04*R('Improved Shadow Bolt');
  return m;
 }
 function deal(n,target,tick=false,factor=1){let s=spell(n),prefix=tick?'tick_':'',amount=(s[prefix+'base']+s[prefix+'coefficient']*power())*mult(n,s,target,tick)*factor;
  let crit=a.crit+(s.school==='shadow'?.01*R('Malevolence'):0)+(n==='Conflagrate'?[0,.08,.17,.25][R('Fire and Brimstone')]:0);
  if(n==='Searing Pain')crit+=[0,.03,.07,.1][R('Agonizing Flames')];
  if(rnd()<crit&&!options.noCrit){let bonus=.5*(s.tree==='destruction'?1+.2*R('Ruin'):tick?1+[0,.33,.67,1][R('Pandemic')]:1);amount*=1+bonus;if(n==='Shadow Bolt')buff.isb=t+12;}
  amount*=1-a.resistance_fraction;if(opponent)amount=opponent.hit(amount,t);damage+=amount;by[n]=(by[n]||0)+amount;
  if(s.heal)heal(amount);
  if(pet>0)pet=Math.min(maxPet,pet+amount*[0,.08,.15][R('Demonic Energies')]);
  if(tick&&['Corruption','Drain Life','Wrack'].includes(n)&&rnd()<.02*R('Nightfall')&&!options.noRandomProcs)nightfall=rnd()>=ex.missed_proc;
  event('Урон',{spell:n,amount:Math.round(amount),target:target+1});
 }
 function finish(n,target){let s=spell(n);
  if(opponent?.immune(t)){event('Иммунитет',{spell:n});return;}
  if(los||rnd()>Math.min(.99,a.hit+.01*R('Suppression'))){failures++;event('Не попало / LoS',{spell:n});return;}
  if(s.base)deal(n,target);
  if(s.duration)dots[key(target,n)]={name:n,target,expires:t+s.duration,interval:s.interval,progress:0,started:t};
  if(s.channel)channel={name:n,target,end:t+s.channel};
  if(n==='Shadowburn')buff.fire=t+20;
  if(n==='Conflagrate'){buff.shadow=t+20;if(rnd()>=.2*R('Shadow and Flame'))delete dots[key(target,'Immolate')];}
  if(t>=procReady&&rnd()<.3&&!options.noRandomProcs){let v=maxHp*.05;if(opponent)v=opponent.hit(v,t);damage+=v;heal(v);by['Touch of the Grave']=(by['Touch of the Grave']||0)+v;procReady=t+15;}
 }
 function stop(){if(channel)delete dots[key(channel.target,channel.name)];channel=null;cast=null;ready=Math.max(t,gcd);}
 function can(n,target){let s=spell(n),range=(n==='Shadowburn'?a.shadowburn_range:a.spell_range)*(1+.1*R(s.tree==='destruction'?'Destructive Reach':'Grim Reach'));
  return !opponent?.immune(t)&&!(s.requires&&!R(s.requires))&&mana>=s.mana&&(cd[n]||0)<=t+1e-8&&(lock[s.school]||0)<=t&&!(moving&&(s.cast||s.channel))&&!los&&a.distance<=range&&(n!=='Conflagrate'||!!dots[key(target,'Immolate')]);
 }
 function choose(){
  if(options.policy==='sustain'&&hp<maxHp*.7&&can('Drain Life',0))return ['Drain Life',0];
  if(options.policy==='burst')for(const n of ['Shadowburn','Conflagrate','Immolate'])if(!(n==='Immolate'&&dots[key(0,n)])&&can(n,0))return [n,0];
  for(let k=0;k<sc.targets;k++)for(const n of ['Corruption','Bane of Agony','Siphon Life'])if(!dots[key(k,n)]&&can(n,k))return [n,k];
  for(const n of ['Shadowburn','Conflagrate','Immolate','Wrack']){
   if(n==='Immolate'&&dots[key(0,n)])continue;
   if(can(n,0))return [n,0];
  }
  let available=['Incinerate','Shadow Bolt','Searing Pain','Drain Life'].filter(n=>can(n,0));
  const val=n=>{let s=spell(n);return (s.base+s.coefficient*power())*mult(n,s,0,false)/Math.max(a.gcd,s.cast,s.channel||0);};
  available.sort((x,y)=>val(y)-val(x));return available.length?[available[0],0]:null;
 }
 for(let i=0;i<Math.round(horizon/dt);i++){
  t=i*dt;
  if(opponent&&pet>0&&t>=ccStart&&t<ccEnd&&!opponent.controlStarted){opponent.control(t,ccEnd-t);opponent.controlStarted=true;}
  const enemy=opponent?opponent.tick(t,dt,hp/maxHp):null;
  if(enemy?.cleanse){dots={};channel=null;}
  if(enemy?.stunned&&(cast||channel)){stop();failures++;event('Оглушение: отмена');}
  if(t+1e-8>=nextEnv){nextEnv++;
   moving=rnd()<sc.move;los=rnd()<sc.los;
   if(moving&&(cast||channel)){stop();failures++;event('Движение: отмена');}
   let active=cast?cast.name:channel?channel.name:null;
   if(active&&active!=='summon'&&!opponent?.controlled(t)&&!opponent?.cast&&(cd.enemyKick||0)<=t&&rnd()<sc.interrupt){lock[spell(active).school]=t+4;cd.enemyKick=t+12;stop();failures++;event('Прерывание',{spell:active});}
   const removable=Object.keys(dots).filter(k=>!['Wrack','Drain Life'].includes(dots[k].name));
   if(removable.length&&rnd()<sc.dispel){let k=removable[Math.floor(rnd()*removable.length)];event('Dispel',{spell:dots[k].name});delete dots[k];}
  }
  if(enemy?.retreat){moving=true;if(cast||channel){stop();failures++;event('Отход от бурста');}}
  let controlled=opponent?opponent.controlled(t):pet>0&&t>=ccStart&&t<ccEnd;
  if(controlled)control+=dt;
  let inc=(enemy?enemy.dps:sc.incoming_dps)*dt*(!opponent&&controlled?.5:1)*(1-.02*R('Molten Skin'));
  let tr=transfer(inc,pet,sl&&pet>0);hp-=tr.owner;pet=tr.hp;
  if(pet>0){pet=Math.max(0,pet-sc.incoming_dps*sc.pet_focus*dt);if(!pet){sl=false;petKind=null;event('Демон погиб');}}
  if(hp<=0)break;
  if(cast&&t+1e-8>=cast.end){let c=cast;cast=null;if(c.name==='summon'){pet=maxPet;petKind='succubus';sl=false;if(!R('Demonic Pact')||sacrificed==='succubus')sacrificed=null;event('Демон призван');}else finish(c.name,c.target);}
  for(const [k,d] of Object.entries(dots)){
   let wrack=channel&&channel.name==='Wrack'&&channel.target===d.target&&t<channel.end;
   let speed=wrack&&['Corruption','Bane of Agony','Siphon Life'].includes(d.name)?2:1;
   let count=advance(d,Math.max(0,Math.min(dt,d.expires-t)),speed);
   for(let j=0;j<count;j++)deal(d.name,d.target,true,d.name==='Bane of Agony'?(t-d.started<8?.5:t-d.started<16?1:1.5):1);
   if(t+dt>=d.expires-1e-8)delete dots[k];
  }
  if(channel&&t+dt>=channel.end-1e-8)channel=null;
  if(t>=regen){regen+=4;if(sacrificed==='felhunter')heal(maxHp*.03);if(sacrificed==='voidwalker')mana=Math.min(maxMana,mana+maxMana*.02);}
  if(pet>0&&t>=nextPet){nextPet=t+2;if(t>=petBusy){let v=2*a.pet_dps*(1+.02*R('Unholy Power'))*(sl?1.03:1);if(opponent)v=opponent.hit(v,t);damage+=v;petDamage+=v;}}
  if(pet>0&&petKind==='succubus'&&sc.incoming_dps&&t>=nextCC&&t>=petBusy&&!opponent?.immune(t)){nextCC=t+20;if(rnd()>=ex.pet_error){ccStart=t+a.seduction_cast;if(ccStart>=drEnd+a.dr_reset)drCount=0;let duration=a.seduction_duration*[1,.5,.25,0][Math.min(3,drCount++)];ccEnd=ccStart+duration;drEnd=ccEnd;petBusy=ccEnd;if(opponent)opponent.controlStarted=false;event(opponent?'Seduction: дуэльная цель':'Seduction: условный контроль второй цели',{duration});}}
  if(opponent&&opponent.controlStarted&&!opponent.controlled(t))petBusy=Math.min(petBusy,t);
  if(opponent?.hp<=0)break;
  for(const sec of [3,5,10,20,60])if(t+dt>=sec-1e-8&&windows[sec]===undefined)windows[sec]=damage;
  if(i%10===0){hpCurve.push([t,Math.max(0,hp)]);dmgCurve.push([t,damage]);}
  if(enemy?.stunned||cast||channel||t+1e-8<ready||t+1e-8<gcd)continue;
  let delay=ex.delay+Math.max(0,a.latency_ms-a.spell_queue_ms)/1000;
  if(rnd()<ex.error){ready=t+a.gcd;event('Ошибка решения');continue;}
  if(hp<maxHp*.35&&!stone){heal(a.healthstone);stone=true;event('Healthstone');}
  if(pet<=0&&R('Soul Link')&&summons<1&&mana>=a.summon_mana&&!moving){summons++;let dur=Math.max(.5,a.summon_time-2*R('Master Summoner')-(R('Fel Domination')?5.5:0));mana-=a.summon_mana;spent+=a.summon_mana;cast={name:'summon',end:t+dur};gcd=t+a.gcd;ready=t+Math.max(dur,a.gcd)+delay;event('Призыв демона');continue;}
  if(pet>0&&!sl&&R('Soul Link')&&mana>=a.base_mana*.2){mana-=a.base_mana*.2;spent+=a.base_mana*.2;sl=true;gcd=t+a.gcd;ready=gcd+delay;event('Soul Link');continue;}
  if(mana<450&&hp>maxHp*.45){let v=(424+a.spirit)*(1+.1*R('Improved Life Tap'));hp-=v;mana=Math.min(maxMana,mana+v);gcd=t+a.gcd;ready=gcd+delay;event('Life Tap');continue;}
  let choice=choose();if(!choice){ready=t+.2;continue;}
  let [name,target]=choice,s=spell(name),duration=s.channel||s.cast;
  mana-=s.mana;spent+=s.mana;gcd=t+a.gcd;ready=t+Math.max(a.gcd,duration)+delay;cd[name]=t+s.cooldown;castSeconds+=duration;
  if(name==='Shadow Bolt')nightfall=false;
  event('Начало',{spell:name,target:target+1,duration});
  if(s.cast)cast={name,target,end:t+s.cast};else finish(name,target);
 }
 for(const sec of [3,5,10,20,60])if(windows[sec]===undefined)windows[sec]=damage;
 return {damage,healing,petDamage,control,manaSpent:spent,survival:Math.min(horizon,t+dt),windows,failures,castSeconds,log,by,hpCurve,dmgCurve,...(opponent?{outcome:hp<=0?'defeat':opponent.hp<=0?'victory':'timeout',enemyHealth:opponent.hp,enemyHealing:opponent.healed,enemyEvents:opponent.events}: {})};
}
function stats(xs){let mean=xs.reduce((s,x)=>s+x,0)/xs.length,v=xs.reduce((s,x)=>s+(x-mean)**2,0)/Math.max(1,xs.length-1);return {mean,half:1.96*Math.sqrt(v/xs.length)};}
function batch(r,c,o,n=100){let runs=[];for(let i=0;i<n;i++)runs.push(one(r,c,o,731003+i));let out={n};for(const key of ['damage','healing','petDamage','control','manaSpent','survival','failures','castSeconds'])out[key]=stats(runs.map(x=>x[key]));out.windows={};for(const sec of [3,5,10,20,60])out.windows[sec]=stats(runs.map(x=>x.windows[sec]));out.example=one(r,c,o,731003,true);return out;}
global.WowLab={valid,one,batch,transfer,advance};
})(globalThis);
