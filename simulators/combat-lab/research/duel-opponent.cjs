// Scenario opponents, not complete implementations of player classes.
// All profile numbers and decision thresholds are explicit assumptions in duel-profiles.json.
class Opponent {
 constructor(profile,rng,scale=1){this.p=profile;this.rng=rng;this.maxHp=profile.hp*scale;this.hp=this.maxHp;this.mana=profile.mana||0;this.nextHeal=0;this.cast=null;this.immuneUntil=0;this.usedShield=false;this.usedRegen=false;this.regenUntil=0;this.rage=0;this.nextStun=profile.stunAt??Infinity;this.stunUntil=0;this.trinketUsed=false;this.nextBurst=profile.burstAt??Infinity;this.retreatUntil=0;this.burstUntil=0;this.healed=0;this.blocked=0;this.controlUntil=0;this.events=[];this.scale=scale;}
 immune(t){return t<this.immuneUntil;}
 controlled(t){return t<this.controlUntil;}
 control(t,duration){if(this.immune(t))return;this.controlUntil=t+duration;this.cast=null;}
 hit(amount,t){if(this.immune(t)){this.blocked+=amount;return 0;}this.controlUntil=0;if(this.absorb>0){const v=Math.min(amount,this.absorb);amount-=v;this.absorb-=v;this.blocked+=v;}if(this.enemyPetHp>0){const v=Math.min(amount*.3,this.enemyPetHp);amount-=v;this.enemyPetHp-=v;}const dealt=Math.min(this.hp,amount);this.hp-=dealt;return dealt;}
 heal(amount){const v=Math.max(0,Math.min(amount,this.maxHp-this.hp));this.hp+=v;this.healed+=v;}
 tick(t,dt,playerHealthFraction){
  const p=this.p;
  if(this.enemyPetHp===undefined)this.enemyPetHp=p.enemyPetHp||0;
  if(this.hp<=0)return {dps:0,stunned:false,retreat:false,cleanse:false};
  let cleanse=false;
  if(!this.controlled(t)){
   if(p.absorbAmount&&t>=(this.nextAbsorb||0)&&this.mana>=p.absorbCost&&this.hp<this.maxHp*.8){this.absorb=p.absorbAmount;this.mana-=p.absorbCost;this.nextAbsorb=t+p.absorbCooldown;this.events.push({t,event:'absorb'});}
   if(p.shieldDuration&&!this.usedShield&&this.hp<this.maxHp*p.shieldThreshold){this.usedShield=true;this.immuneUntil=t+p.shieldDuration;this.cast=null;cleanse=true;this.events.push({t,event:'shield'});}
   if(p.regenDuration&&!this.usedRegen&&this.hp<this.maxHp*.5){this.usedRegen=true;this.regenUntil=t+p.regenDuration;this.events.push({t,event:'regeneration'});}
   if(t>=this.nextStun){this.nextStun=t+p.stunCooldown;this.stunUntil=t+p.stunDuration;this.events.push({t,event:'stun'});if(!this.trinketUsed){this.trinketUsed=true;this.stunUntil=t+p.trinketReaction;this.events.push({t:t+p.trinketReaction,event:'player_trinket'});}}
   if(t>=this.nextBurst){this.nextBurst=t+p.burstCooldown;this.burstUntil=t+p.burstDuration;this.retreatUntil=t+p.retreatDuration;this.events.push({t,event:'melee_burst_and_retreat'});}
   if(this.cast&&t>=this.cast.end){this.heal(p.healAmount*this.scale);this.cast=null;this.nextHeal=t+p.healPause;}
   if(!this.cast&&p.healAmount&&this.hp<this.maxHp*p.healThreshold&&this.mana>=p.healCost&&t>=this.nextHeal){this.mana-=p.healCost;this.cast={end:t+p.healCast};this.events.push({t,event:'heal_start'});}
  }
  this.rage=Math.min(p.rageCap||0,this.rage+(p.ragePerSecond||0)*dt);
  if(t<this.regenUntil){const spent=Math.min(this.rage,10*dt);this.rage-=spent;this.heal(spent*.01*this.maxHp);}
  let dps=p.dps*this.scale;
  if(this.controlled(t)||this.cast)dps=0;
  if(this.immune(t))dps*=p.shieldDamageMultiplier??.5;
  if(t<this.burstUntil)dps*=p.burstMultiplier;
  if(t<this.retreatUntil)dps*=p.retreatDamageFraction;
  if(playerHealthFraction<.2)dps*=p.executeMultiplier||1;
  return {dps,stunned:t<this.stunUntil,retreat:t<this.retreatUntil,cleanse};
 }
}
module.exports={Opponent};
