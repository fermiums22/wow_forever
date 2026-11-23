/* Approximate symmetric PvP sandbox. Values are model assumptions, not client data. */
(function(root){
'use strict';
const CLASSES=['WARRIOR','PALADIN','HUNTER','ROGUE','PRIEST','SHAMAN','MAGE','WARLOCK','DRUID'];
const SPECS={WARRIOR:['Arms','Fury','Protection'],PALADIN:['Holy','Protection','Retribution'],HUNTER:['Beast Mastery','Marksmanship','Survival'],ROGUE:['Assassination','Combat','Subtlety'],PRIEST:['Discipline','Holy','Shadow'],SHAMAN:['Elemental','Enhancement','Restoration'],MAGE:['Arcane','Fire','Frost'],WARLOCK:['Affliction','Demonology','Destruction'],DRUID:['Balance','Feral','Restoration']};
const BASE={WARRIOR:[2550,0,.30,90],PALADIN:[2450,2100,.28,65],HUNTER:[2300,1900,.18,68],ROGUE:[2250,0,.18,65],PRIEST:[2200,2800,.10,0],SHAMAN:[2400,2300,.22,65],MAGE:[2100,2700,.10,0],WARLOCK:[2500,2450,.12,0],DRUID:[2250,2700,.18,55]};
function rng(seed){let x=seed>>>0||1;return()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return(x>>>0)/4294967296;};}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const defaults=()=>({damage:Object.fromEntries(CLASSES.map(c=>[c,1])),healing:1,petDamage:1,control:1,manaRegen:1,gearSpread:.12,skillSpread:.12});
const spell=(name,kind,amount,cost=0,cast=0,cd=0,extra={})=>({name,kind,amount,cost,cast,cd,range:30,school:'magic',...extra});
function kit(c,s,level,r={}){
 const S=spell, list=[];
 const add=(...xs)=>list.push(...xs);
 if(c==='WARRIOR'){
  add(S('Charge','gap',0,0,0,15,{range:30,minRange:8,resourceGain:15}),S('Pummel','interrupt',0,10,0,10,{range:5,lock:4}),S('Intimidating Shout','cc',6,20,0,120,{range:8,category:'fear'}));
  if(s===2)add(S('Concussion Blow','cc',4,15,0,30,{range:5,category:'stun'}));
  add(S('Rend','dot',34,10,0,0,{range:5,school:'physical',duration:15,interval:3}));
  add(S(level>=40&&s===0?'Mortal Strike':'Heroic Strike','damage',s===1?170:150,25,0,6,{range:5,school:'physical',mortal:level>=40&&s===0?10:0}));
  add(S('Execute','damage',310,30,0,6,{range:5,school:'physical',execute:true}));
 }
 if(c==='PALADIN'){
  add(S('Divine Shield','immune',12,100,0,300,{threshold:.30,outgoing:.5}),S('Hammer of Justice','cc',5,70,0,60,{range:10,category:'stun'}),S('Cleanse','dispel',0,55,0,8));
  if(s===2)add(S('Repentance','cc',6,80,0,60,{category:'incap'}));
  add(S('Holy Light','heal',s===0?650:510,230,2.5,0,{threshold:s===0?.78:.56}),S('Judgement','damage',s===2?230:150,95,0,8),S('Crusader Strike','damage',s===2?180:120,80,0,6,{range:5,school:'physical'}));
 }
 if(c==='HUNTER'){
  add(S('Freezing Trap','cc',7,80,0,30,{range:7,category:'incap'}),S('Concussive Shot','root',3,50,0,12,{range:35}));
  if(s===2)add(S('Wyvern Sting','cc',5,100,0,45,{category:'incap'}));
  add(S('Serpent Sting','dot',32,100,0,0,{duration:15,interval:3}),S('Arcane Shot','damage',160,90,0,6),S('Aimed Shot','damage',s===1?330:260,150,2.5,8));
 }
 if(c==='ROGUE'){
  add(S('Cheap Shot','cc',4,40,0,120,{range:5,category:'stun',opener:true}),S('Kick','interrupt',0,25,0,10,{range:5,lock:4}),S('Kidney Shot','cc',5,25,0,25,{range:5,category:'stun',combo:4}),S('Evasion','evade',10,0,0,120,{threshold:.6}));
  add(S('Rupture','dot',50,25,0,0,{range:5,school:'physical',duration:12,interval:3,combo:3}),S('Eviscerate','damage',290,35,0,0,{range:5,school:'physical',combo:4}),S(s===0?'Mutilate':s===2?'Hemorrhage':'Sinister Strike','damage',s===0?170:125,40,0,0,{range:5,school:'physical',generateCombo:1}));
  add(S('Blind','cc',7,20,0,120,{range:10,category:'incap',threshold:.45}),S('Bandage','heal',420,0,3,60,{threshold:.45,requiresControl:true}));
 }
 if(c==='PRIEST'){
  add(S('Power Word: Shield','absorb',s===0?360:280,160,0,15,{threshold:.9}),S('Psychic Scream','cc',7,90,0,30,{range:8,category:'fear'}),S('Dispel Magic','dispel',0,75,0,8),S('Flash Heal','heal',s===1?470:380,200,1.5,0,{threshold:.65}));
  if(s===2&&level>=40)add(S('Silence','interrupt',0,100,0,45,{lock:5}));
  add(S('Shadow Word: Pain','dot',s===2?55:38,110,0,0,{duration:18,interval:3}),S('Mind Blast','damage',s===2?270:210,140,1.5,8),S('Smite','damage',190,100,2));
 }
 if(c==='SHAMAN'){
  add(S('Earth Shock','interrupt',65,80,0,6,{range:20,lock:2}),S('Grounding Totem','ground',1,60,0,15),S('Healing Wave','heal',s===2?650:490,220,s===2?2:2.5,0,{threshold:s===2?.75:.55}),S('Flame Shock','dot',30,85,0,6,{duration:12,interval:3}));
  if(s===1)add(S('Stormstrike','damage',235,95,0,8,{range:5,school:'physical'}));
  else add(S('Lightning Bolt','damage',s===0?265:180,110,2.5));
 }
 if(c==='MAGE'){
  add(S('Ice Block','immune',8,70,0,300,{threshold:.23,outgoing:0}),S('Counterspell','interrupt',0,70,0,24,{lock:5}),S('Frost Nova','root',6,90,0,25,{range:10}),S('Blink','escape',16,110,0,15),S('Polymorph','cc',7,130,1.5,20,{category:'incap'}),S('Mana Shield','absorb',280,190,0,20,{threshold:.7}));
  add(S(s===1?'Fire Blast':'Cone of Cold','damage',210,100,0,8,{range:s===1?30:10}),S(s===1?'Fireball':s===0?'Arcane Blast':'Frostbolt','damage',s===1?260:220,100,s===2?2:2.5,0,{slow:s===2?4:0}));
 }
 if(c==='WARLOCK'){
  add(S('Death Coil','cc',3,120,0,120,{category:'horror',threshold:.55,minLevel:42,healSelf:150}),S('Fear','cc',7,90,1.5,16,{category:'fear'}),S('Healthstone','heal',400,0,0,120,{threshold:.30}));
  add(S('Corruption','dot',s===0?47:38,100,s===2?2:0,0,{duration:18,interval:3}),S('Curse of Agony','dot',34,80,0,0,{duration:24,interval:3}));
  if(s===0)add(S('Siphon Life','dot',24,110,0,0,{duration:24,interval:3,leech:1}));
  add(S('Drain Life','damage',110,75,2,0,{leech:1,threshold:.65}),S(s===2?'Incinerate':'Shadow Bolt','damage',s===2?270:220,120,2.5));
 }
 if(c==='DRUID'){
  add(S('Bash','cc',4,65,0,45,{range:5,category:'stun'}),S('Entangling Roots','root',6,90,1.5,15),S('Rejuvenation','hot',s===2?85:55,160,0,12,{duration:12,interval:3,threshold:.8}),S('Healing Touch','heal',s===2?700:480,260,2.5,0,{threshold:s===2?.65:.45}));
  if(s===1)add(S('Primal Bite','damage',210,90,0,6,{range:5,school:'physical'}));
  else add(S('Moonfire','dot',32,100,0,0,{initial:80,duration:12,interval:3}),S('Wrath','damage',s===0?230:160,90,2));
 }
 return list.filter(x=>level>=(x.minLevel||1));
}
function actor(input,id,params){
 const c=input.class;if(!BASE[c])throw Error('Unknown class '+c);
 const level=input.level??30;if(![30,60].includes(level))throw Error('Supported levels: 30, 60');
 const s=input.spec??0;if(!Number.isInteger(s)||s<0||s>2)throw Error('Invalid spec');
 const b=BASE[c],scale=level===60?2.35:1,r=input.ranks||{},stats=input.stats||{};
 const melee=['WARRIOR','PALADIN','ROGUE'].includes(c)||(c==='SHAMAN'&&s===1)||(c==='DRUID'&&s===1);
 let hp=(stats.health??b[0]*scale),mana=(stats.mana??b[1]*scale);
 // Explicitly supported talent ranks override inferred spec mechanics where applicable.
 const inferred=!input.ranks;
 if(r['Demonic Embrace'])hp*=1+.015*r['Demonic Embrace'];
 if(c==='WARRIOR'&&s===2)hp*=1.12;
 if(c==='DRUID'&&s===1)hp*=1.12;
 const pet=c==='HUNTER'||c==='WARLOCK';
 const a={id,class:c,spec:s,level,scale,ranks:r,inferred,melee,maxHp:hp,hp,maxMana:mana,mana,energy:100,rage:c==='WARRIOR'?15:0,combo:0,armor:b[2]+(c==='WARRIOR'&&s===2?.12:0),auto:b[3]*scale,
 petHp:pet?hp*.55:0,maxPet:pet?hp*.55:0,petKind:input.pet||(c==='WARLOCK'?'succubus':'beast'),soulLink:c==='WARLOCK'&&(inferred?s===1:!!r['Soul Link']),
 spells:kit(c,s,level,r),cd:{},dots:[],hots:[],dr:{},cc:null,root:0,slow:0,immune:0,immuneMultiplier:1,evade:0,absorb:0,ground:0,mortal:0,cast:null,lockUntil:0,gcd:0,nextAuto:2,nextPet:2,petCC:0,trinket:0,trinketAt:Infinity,resummoned:false,damage:0,healing:0,absorbed:0,casts:0,interrupts:0,ccSeconds:0,manaSpent:0,
 damageScale:params.damage[c]*(stats.damageScale??1),healScale:params.healing,skill:stats.skill??1};
 if(r['Thundering Strikes'])a.critBonus=.01*r['Thundering Strikes'];
 if(r['Guardian Totems'])a.armor+=.015*r['Guardian Totems'];
 if(r['Toughness'])a.armor+=.01*r['Toughness'];
 if(r['Improved Ghost Wolf'])a.moveBonus=.04*r['Improved Ghost Wolf'];
 if(r['Improved Corruption']){const dot=a.spells.find(x=>x.name==='Corruption');if(dot)dot.cast=Math.max(0,2-.4*r['Improved Corruption']);}
 if(r['Demonic Energies'])a.petLeech=[0,.08,.15][Math.min(2,r['Demonic Energies'])];
 return a;
}
function simulate(left,right,options={}){
 const params={...defaults(),...options.params,damage:{...defaults().damage,...options.params?.damage}},rand=rng(options.seed??1),dt=.25,horizon=options.horizon??180;
 const units=[actor(left,0,params),actor(right,1,params)];let distance=options.distance??20,t=0;const log=[],curve=[];
 // Tournament rogue opener: begin in melee after the uncontested stealth approach.
 const rogueOpener=units.findIndex(a=>a.class==='ROGUE');
 if(rogueOpener>=0&&units[1-rogueOpener].class!=='ROGUE'){distance=3;units[1-rogueOpener].gcd=1.5;}
 const event=(a,type,name,extra={})=>{if(options.trace)log.push({t:+t.toFixed(2),actor:a.id,type,name,...extra});};
 // Unknown equipment and execution are latent scenario variables, shared distributions across classes.
 for(const a of units){const g=1+(rand()*2-1)*params.gearSpread;a.maxHp*=g;a.hp=a.maxHp;a.damageScale*=g;a.skill*=1+(rand()*2-1)*params.skillSpread;}
 function heal(a,value,name){if(a.hp<=0)return 0;const h=Math.min(a.maxHp-a.hp,value*(a.mortal>t?.5:1));a.hp+=h;a.healing+=h;event(a,'heal',name,{amount:+h.toFixed(1)});return h;}
 function hit(a,b,value,name,physical=false,periodic=false){
  if(a.hp<=0||b.hp<=0||b.immune>t)return 0;
  if(!periodic&&rand()>.96)return 0;
  if(!periodic&&physical&&b.evade>t&&rand()<.65)return 0;
  if(!physical&&!periodic&&b.ground>t){b.ground=0;event(b,'grounded',name);return 0;}
  let d=value*a.damageScale*(a.immune>t?a.immuneMultiplier:1)*(physical?1-clamp(b.armor,0,.7):.94);
  if(!periodic&&rand()<.08+(a.critBonus||0))d*=1.5;
  const absorb=Math.min(d,b.absorb);b.absorb-=absorb;b.absorbed+=absorb;d-=absorb;
  if(b.soulLink&&b.petHp>0){const tr=Math.min(b.petHp,d*.3);b.petHp-=tr;d-=tr;event(b,'pet_transfer',name,{amount:+tr.toFixed(1)});}
  const dealt=Math.min(b.hp,d);b.hp=Math.max(0,b.hp-d);a.damage+=dealt;
  if(b.class==='WARRIOR')b.rage=Math.min(100,b.rage+dealt/b.maxHp*80);
  if(a.petLeech&&a.petHp>0)a.petHp=Math.min(a.maxPet,a.petHp+dealt*a.petLeech);
  if(b.cc&&b.cc.category!=='stun'&&b.cc.category!=='horror'){
   b.cc.damage+=dealt;if(b.cc.damage>b.maxHp*.07||(b.cc.category==='incap'&&dealt>0)){event(b,'cc_break',b.cc.name);b.cc=null;}
  }
  event(a,'damage',name,{target:b.id,amount:+dealt.toFixed(1)});return dealt;
 }
 function control(a,b,s){
  if(b.immune>t||b.hp<=0)return;
  const category=s.category||'root',old=b.dr[category]||{count:0,reset:0};if(t>=old.reset)old.count=0;
  const duration=s.amount*params.control*[1,.5,.25,0][Math.min(old.count,3)];b.dr[category]={count:old.count+1,reset:t+duration+18};
  if(duration<=0){event(a,'dr_immune',s.name);return;}
  if(s.kind==='root'){b.root=t+duration;event(a,'root',s.name,{duration});return;}
  b.cc={until:t+duration,category,name:s.name,damage:0};b.cast=null;
  if(b.trinket<=t&&duration>2)b.trinketAt=t+.5/b.skill;
  event(a,'cc',s.name,{duration});
 }
 function resolve(a,b,s){
  event(a,'resolve',s.name);
  const v=s.amount*a.scale;
  if(['damage','dot','cc','root','interrupt'].includes(s.kind)&&b.immune>t)return;
  switch(s.kind){
   case 'damage':{const d=hit(a,b,v,s.name,s.school==='physical');if(s.leech)heal(a,d*s.leech,s.name);if(d&&s.mortal)b.mortal=t+s.mortal;if(d&&s.slow)b.slow=t+s.slow;break;}
   case 'dot':if(s.initial)hit(a,b,s.initial*a.scale,s.name);b.dots=b.dots.filter(d=>d.name!==s.name||d.owner!==a.id);b.dots.push({...s,owner:a.id,end:t+s.duration,next:t+s.interval});break;
   case 'heal':heal(a,v*a.healScale,s.name);break;
   case 'hot':a.hots=a.hots.filter(d=>d.name!==s.name);a.hots.push({...s,end:t+s.duration,next:t+s.interval});break;
   case 'cc':case 'root':control(a,b,s);if(s.healSelf)heal(a,s.healSelf*a.scale,s.name);break;
   case 'interrupt':if(b.cast){b.cast=null;b.lockUntil=t+s.lock;a.interrupts++;event(a,'interrupt',s.name,{lock:s.lock});}if(s.amount)hit(a,b,v,s.name);break;
   case 'immune':a.immune=t+s.amount;a.immuneMultiplier=s.outgoing;a.dots=[];a.cc=null;a.root=0;a.cast=null;break;
   case 'evade':a.evade=t+s.amount;break;
   case 'absorb':a.absorb=v;break;
   case 'ground':a.ground=t+10;break;
   case 'dispel':{const i=a.dots.findIndex(d=>d.school!=='physical');if(i>=0)a.dots.splice(i,1);break;}
   case 'gap':distance=3;a.rage=Math.min(100,a.rage+(s.resourceGain||0));break;
   case 'escape':distance=Math.min(38,distance+s.amount);a.root=0;break;
  }
 }
 function available(a,b,s){
  if((a.cd[s.name]||0)>t||a.gcd>t||a.cast||a.cc||a.hp<=0)return false;
  if(a.lockUntil>t&&s.school!=='physical')return false;
  if(a.immune>t&&a.immuneMultiplier===0)return false;
  if(s.range<distance&&!['heal','hot','immune','absorb','evade','dispel','ground'].includes(s.kind))return false;
  if(s.minRange&&distance<s.minRange)return false;
  if(s.execute&&b.hp/b.maxHp>.2)return false;
  if(s.combo&&a.combo<s.combo)return false;
  if(s.threshold&&a.hp/a.maxHp>s.threshold)return false;
  if(s.requiresControl&&(!b.cc||b.cc.until-t<s.cast||a.dots.length))return false;
  if(a.class==='WARRIOR')return a.rage>=s.cost;
  if(a.class==='ROGUE')return a.energy>=s.cost;
  return a.mana>=s.cost*a.scale;
 }
 function choose(a,b){
  let best=null,score=-Infinity;
  for(const s of a.spells){
   if(!available(a,b,s))continue;
   if(b.immune>t&&['damage','dot','cc','root','interrupt'].includes(s.kind))continue;
   let value=0;
   switch(s.kind){
    case 'immune':case 'evade':value=130;break;
    case 'heal':value=75+(1-a.hp/a.maxHp)*60;break;
    case 'hot':if(a.hots.some(d=>d.name===s.name))continue;value=85;break;
    case 'absorb':if(a.absorb>50*a.scale)continue;value=95;break;
    case 'interrupt':if(!b.cast||t-b.cast.start<.35/a.skill)continue;value=150;break;
    case 'cc':if(b.cc)continue;if(s.opener&&t>8)continue;value=s.opener?140:s.name==='Blind'?135:s.combo?105:b.cast?125:!a.melee&&distance<10?100:60;break;
    case 'root':if(b.root>t||!b.melee||distance>12)continue;value=110;break;
    case 'escape':if(distance>8)continue;value=115;break;
    case 'gap':value=120;break;
    case 'dispel':if(!a.dots.some(d=>d.school!=='physical'))continue;value=88;break;
    case 'ground':if(!b.cast||b.melee||a.ground>t)continue;value=120;break;
    case 'dot':if(b.dots.some(d=>d.name===s.name&&d.owner===a.id))continue;value=65;break;
    case 'damage':value=s.execute?115:s.combo?85:s.cd?55:40;if(s.leech&&a.hp/a.maxHp<.5)value=100;break;
   }
   // Preserve breakable control while healing/repositioning; do not blindly damage it.
   if(b.cc&&['fear','incap'].includes(b.cc.category)&&['damage','dot'].includes(s.kind)&&a.hp/a.maxHp<.7)continue;
   if(value>score){score=value;best=s;}
  }return best;
 }
 for(t=0;t<horizon&&units.every(a=>a.hp>0);t+=dt){
  for(const a of units){
   if(a.cc&&a.cc.until<=t)a.cc=null;
   if(a.cc&&a.trinketAt<=t){a.cc=null;a.trinket=t+120;a.trinketAt=Infinity;event(a,'trinket','PvP trinket');}
   if(a.cc)a.ccSeconds+=dt;
   a.mana=Math.min(a.maxMana,a.mana+dt*a.maxMana*.0025*params.manaRegen);
   a.energy=Math.min(100,a.energy+10*dt);
   a.rage=Math.min(100,a.rage+dt*1.5);
   for(const d of a.dots){if(t>=d.next&&t<=d.end){d.next+=d.interval;const owner=units[d.owner];const dealt=hit(owner,a,d.amount*owner.scale,d.name,d.school==='physical',true);if(d.leech)heal(owner,dealt*d.leech,d.name);}}
   a.dots=a.dots.filter(d=>d.end>t);
   for(const h of a.hots)if(t>=h.next&&t<=h.end){h.next+=h.interval;heal(a,h.amount*a.scale*a.healScale,h.name);}
   a.hots=a.hots.filter(d=>d.end>t);
  }
  if(units.some(a=>a.hp<=0))break;
  let change=0;
  for(const a of units){if(a.cc||a.root>t||a.cast||a.hp<=0)continue;const desired=a.melee?3:23;if(Math.abs(distance-desired)>1)change+=(distance>desired?-1:1)*7*(1+(a.moveBonus||0))*(a.slow>t?.5:1)*dt;}
  distance=clamp(distance+change,2,40);
  const order=rand()<.5?[0,1]:[1,0];
  for(const index of order){
   const a=units[index],b=units[1-index];if(a.hp<=0||b.hp<=0)continue;
   if(a.cast&&a.cast.end<=t&&!a.cc){const s=a.cast.spell;a.cast=null;resolve(a,b,s);}
   if(a.petHp>0&&t>=a.nextPet){a.nextPet=t+2;if(a.petCC<=t&&!(b.cc&&b.cc.category==='incap'))hit(a,b,(a.class==='HUNTER'?(a.spec===0?70:45):42)*a.scale*params.petDamage,'Pet attack',true);}
   if(a.class==='WARLOCK'&&a.petHp>0&&a.petKind==='succubus'&&(a.cd.Seduction||0)<=t&&!b.cc&&a.hp/a.maxHp<.7){a.cd.Seduction=t+30;a.petCC=t+4;control(a,b,{name:'Seduction',kind:'cc',amount:6,category:'incap'});}
   if(a.class==='WARLOCK'&&a.petHp>0&&a.petKind==='felhunter'&&b.cast&&(a.cd.SpellLock||0)<=t){a.cd.SpellLock=t+24;b.cast=null;b.lockUntil=t+4;a.interrupts++;event(a,'interrupt','Spell Lock');}
   if(a.cc||a.hp<=0||b.hp<=0)continue;
   if(a.auto&&t>=a.nextAuto&&((a.class==='HUNTER'&&distance>=8)||distance<=5)&&!(b.cc&&b.cc.category==='incap')&&!(a.immune>t&&a.immuneMultiplier===0)){
    a.nextAuto=t+2;const dealt=hit(a,b,a.auto,'Auto attack',true);if(a.class==='WARRIOR')a.rage=Math.min(100,a.rage+12);if(a.class==='ROGUE'&&dealt>0)b.slow=t+6;
   }
   if(a.cast||a.gcd>t)continue;
   if(a.class==='WARLOCK'&&a.petHp<=0&&!a.resummoned&&a.mana>300*a.scale&&a.hp/a.maxHp>.35){a.resummoned=true;a.petHp=a.maxPet;a.mana-=300*a.scale;a.gcd=t+3;event(a,'summon','Demon (abstract 3s recovery)');continue;}
   if(a.class==='WARLOCK'&&a.mana<a.maxMana*.18&&a.hp/a.maxHp>.5){const v=180*a.scale;a.hp-=v;a.mana=Math.min(a.maxMana,a.mana+v*1.2);a.gcd=t+1.5;event(a,'resource','Life Tap');continue;}
   const s=choose(a,b);if(!s)continue;
   if(a.class==='WARRIOR')a.rage-=s.cost;else if(a.class==='ROGUE')a.energy-=s.cost;else{a.mana-=s.cost*a.scale;a.manaSpent+=s.cost*a.scale;}
   if(s.combo)a.combo=0;if(s.generateCombo)a.combo=Math.min(5,a.combo+s.generateCombo);
   a.cd[s.name]=t+s.cd;a.gcd=t+1.5+.15/a.skill;a.casts++;
   event(a,'cast',s.name,{duration:s.cast,distance:+distance.toFixed(1)});
   if(s.cast)a.cast={spell:s,start:t,end:t+s.cast};else resolve(a,b,s);
  }
  if(options.trace&&Math.round(t/dt)%4===0)curve.push([+t.toFixed(2),units[0].hp,units[1].hp,distance]);
 }
 const alive=units.map(a=>a.hp>0),winner=alive[0]&&!alive[1]?0:alive[1]&&!alive[0]?1:null;
 return {winner,outcome:winner===null?'timeout_or_draw':'victory',duration:Math.min(t,horizon),units:units.map(a=>({class:a.class,spec:a.spec,hp:a.hp,maxHp:a.maxHp,mana:a.mana,petHp:a.petHp,damage:a.damage,healing:a.healing,absorbed:a.absorbed,casts:a.casts,interrupts:a.interrupts,ccSeconds:a.ccSeconds,manaSpent:a.manaSpent})),log,curve};
}
const api={CLASSES,SPECS,defaults,kit,actor,simulate,rng};root.ForeverArena=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
