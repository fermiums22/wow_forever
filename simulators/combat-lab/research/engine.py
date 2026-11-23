"""Time-step stress laboratory. Opponents are pressures, NOT simulated WoW classes.

The model deliberately does not emit win rates. Reported damage is target-dummy
damage under configurable pressure. This prevents dressing a DPS model as arena.
"""
import copy, json, pathlib, random
from .mechanics import ActionClock, Periodic, PetState, DiminishingReturns
ROOT=pathlib.Path(__file__).resolve().parents[1]
CONFIG=json.loads((ROOT/'data/model.json').read_text(encoding='utf-8'))

class Battle:
    def __init__(self,ranks,seed=1,scenario='free_cast',execution='ideal',policy='pressure',pet='succubus',sacrifice=None,overrides=None,trace=False):
        self.r=ranks;self.rng=random.Random(seed);self.policy=policy
        self.a=copy.deepcopy(CONFIG['assumptions']);self.a.update(overrides or {})
        self.sc=copy.deepcopy(CONFIG['scenarios'][scenario]);self.ex=CONFIG['execution'][execution]
        self.t=0.;self.dt=.05;self.clock=ActionClock();self.ready=0.;self.cast=None;self.channel=None
        self.hpmax=self.a['health']+self.a['stamina']*.03*ranks.get('Demonic Embrace',0)*10
        self.hp=self.hpmax;self.mana_max=self.a['mana']*(1+.05*ranks.get('Fel Vitality',0));self.mana=self.mana_max
        php=self.a['pet_health']*(1+.05*ranks.get('Fel Vitality',0))
        self.pet=PetState(pet,php,php,pact=bool(ranks.get('Demonic Pact')))
        if sacrifice and ranks.get('Demonic Sacrifice'):
            self.pet.kind=sacrifice;self.pet.sacrifice()
            if self.pet.pact:self.pet.summon(pet,php)
        # Precombat preparation is explicit: initial pet and Soul Link assumed ready.
        self.pet.link=bool(self.pet.kind and ranks.get('Soul Link'))
        self.dots={};self.cooldowns={};self.locks={};self.buffs={};self.nightfall=False
        self.dr=DiminishingReturns(self.a['dr_reset']);self.cc_until=0.;self.cc_start=0.;self.pet_busy=0.;self.pet_cc_ready=0.;self.pet_attack=2.
        self.damage=0.;self.healed=0.;self.pet_damage=0.;self.mana_spent=0.;self.control=0.;self.cast_time=0.;self.failed_casts=0;self.errors=0
        self.samples={};self.log=[];self.trace=trace;self.target_damage=[0.]*self.sc['targets'];self.ttk=None;self.next_env=0.;self.moving=False;self.los=False
        self.stone=False;self.resummons=0;self.proc_ready=0.;self.next_regen=4.;self.pet_healed=0.;self.by_spell={};self.target=0
    def event(self,event,**kw):
        if self.trace:self.log.append(dict(t=round(self.t,3),event=event,**kw))
    def heal(self,amount):
        v=min(amount,self.hpmax-self.hp);self.hp+=v;self.healed+=v
    def power(self):
        return self.a['spell_power']+([0,.33,.67,1][self.r.get('Demonic Knowledge',0)]*60 if self.pet.kind else 0)
    def spell(self,name):
        s=copy.copy(CONFIG['spells'][name])
        if name in ['Shadow Bolt','Immolate','Incinerate']:s['cast']-=.1*self.r.get('Bane',0)
        if name=='Corruption':s['cast']=max(0,2-.4*self.r.get('Improved Corruption',0))
        if name=='Shadow Bolt' and self.nightfall:s['cast']=0
        if s['tree']=='destruction':s['mana']*=1-[0,.03,.06,.1][self.r.get('Cataclysm',0)]
        return s
    def multiplier(self,name,s,target,tick=False):
        m=1.;school=s['school']
        if school=='shadow':m*=1+.02*self.r.get('Shadow Mastery',0)
        if self.pet.link:m*=1.03
        if self.pet.sacrificed==('imp' if school=='shadow' else 'succubus'):m*=1.15
        if self.pet.kind==('succubus' if school=='shadow' else 'imp'):m*=1+.02*self.r.get('Master Demonologist',0)
        if self.buffs.get(school,0)>self.t:m*=1+.04*self.r.get('Shadow and Flame',0)
        if s['tree']=='destruction':m*=1+[0,.03,.07,.1][self.r.get('Agonizing Flames',0)]
        if name=='Corruption':m*=1+.02*self.r.get('Improved Corruption',0)
        if name=='Bane of Agony':m*=1+.05*self.r.get('Improved Bane of Agony',0)
        if name=='Immolate' and not tick:m*=1+.1*self.r.get('Aftermath',0)
        if name=='Incinerate' and (target,'Immolate') in self.dots:m*=1.25
        if name in ['Drain Life','Wrack']:
            n=sum((target,x) in self.dots for x in ['Corruption','Siphon Life','Bane of Agony'])
            m*=1+.04*self.r.get('Soul Siphon',0)*n
            if name=='Drain Life':m*=1+[0,.07,.13,.2][self.r.get('Improved Drains',0)]
        if name=='Wrack':m*=self.a['wrack_multiplier']
        if school=='shadow' and self.buffs.get('isb',0)>self.t:m*=1+.04*self.r.get('Improved Shadow Bolt',0)
        return m
    def deal(self,name,target=0,tick=False,amount=None):
        s=self.spell(name)
        if amount is None:
            key='tick_' if tick else ''
            amount=(s[key+'base']+s[key+'coefficient']*self.power())*self.multiplier(name,s,target,tick)
            crit=self.a['crit']+(.01*self.r.get('Malevolence',0) if s['school']=='shadow' else 0)
            if name=='Conflagrate':crit += [0,.08,.17,.25][self.r.get('Fire and Brimstone',0)]
            if self.rng.random()<crit:
                bonus=.5
                if s['tree']=='destruction':bonus*=1+.2*self.r.get('Ruin',0)
                elif tick:bonus*=1+[0,.33,.67,1][self.r.get('Pandemic',0)]
                amount*=1+bonus
                if name=='Shadow Bolt':self.buffs['isb']=self.t+12
        amount*=1-self.a['resistance_fraction']
        if name=='Bane of Agony' and tick:
            if self.rng.random()<self.a['crit']+.01*self.r.get('Malevolence',0):
                amount*=1+.5*(1+[0,.33,.67,1][self.r.get('Pandemic',0)])
        self.damage+=amount;self.target_damage[target]+=amount;self.by_spell[name]=self.by_spell.get(name,0)+amount
        if self.ttk is None and self.target_damage[0]>=6000:self.ttk=self.t
        if s.get('heal'):self.heal(amount)
        if self.pet.kind:
            healing=amount*[0,.08,.15][self.r.get('Demonic Energies',0)]
            effective=min(healing,self.pet.max_hp-self.pet.hp);self.pet.hp+=effective;self.pet_healed+=effective
        if tick and name in ['Corruption','Drain Life','Wrack'] and self.rng.random()<.02*self.r.get('Nightfall',0):
            self.nightfall=self.rng.random()>=self.ex['missed_proc'];self.event('nightfall',noticed=self.nightfall)
        self.event('damage',spell=name,target=target,amount=round(amount,2),tick=tick)
    def finish(self,name,target):
        s=self.spell(name)
        if self.los:
            self.event('failed_los',spell=name);self.failed_casts+=1;return
        if self.rng.random()>min(.99,self.a['hit']+.01*self.r.get('Suppression',0)):
            self.event('resist',spell=name);return
        if s['base']:self.deal(name,target)
        if 'duration' in s:self.dots[target,name]=Periodic(self.t+s['duration'],s['interval'])
        if s.get('channel'):self.channel=(name,target,self.t+s['channel'])
        if name=='Shadowburn':self.buffs['fire']=self.t+20
        if name=='Conflagrate':
            self.buffs['shadow']=self.t+20
            if self.rng.random()>=.2*self.r.get('Shadow and Flame',0):self.dots.pop((target,'Immolate'),None)
        # Touch of the Grave: only damaging casts, not periodic ticks. Provisional proc magnitude.
        if self.t>=self.proc_ready and self.rng.random()<.3:
            v=self.hpmax*.05;self.damage+=v;self.target_damage[target]+=v;self.heal(v);self.proc_ready=self.t+15
            self.by_spell['Touch of the Grave']=self.by_spell.get('Touch of the Grave',0)+v
    def stop_channel(self):
        if self.channel:self.dots.pop((self.channel[1],self.channel[0]),None)
        self.channel=None;self.clock.busy_until=self.t
    def env(self):
        self.moving=self.rng.random()<self.sc['move'];self.los=self.rng.random()<self.sc['los']
        if self.moving and (self.cast or self.channel or getattr(self,'summon_pending',None)):
            self.cast=None;self.stop_channel();self.summon_pending=None;self.ready=max(self.t,self.clock.gcd_until);self.failed_casts+=1;self.event('movement_cancel')
        active=self.cast[0] if self.cast else self.channel[0] if self.channel else None
        if active and self.t>=self.cooldowns.get('enemy_kick',0) and self.rng.random()<self.sc['interrupt']:
            self.locks[self.spell(active)['school']]=self.t+4
            self.cast=None;self.stop_channel();self.ready=max(self.t,self.clock.gcd_until);self.cooldowns['enemy_kick']=self.t+12;self.failed_casts+=1;self.event('interrupt',spell=active)
        if self.dots and self.rng.random()<self.sc['dispel']:
            choices=[k for k in self.dots if k[1] not in ['Wrack','Drain Life']]
            if choices:
                k=self.rng.choice(choices);self.dots.pop(k);self.event('dispel',spell=k[1],target=k[0])
    def can(self,name,target):
        s=self.spell(name)
        if s.get('requires') and not self.r.get(s['requires']):return False
        if not self.clock.available(name,self.t) or self.mana<s['mana'] or self.locks.get(s['school'],0)>self.t:return False
        if self.moving and (s['cast'] or s.get('channel')):return False
        if self.los:return False
        distance=self.a['distance']
        reach=self.r.get('Destructive Reach' if s['tree']=='destruction' else 'Grim Reach',0)
        # Shadowburn's shorter range is explicitly a scenario assumption.
        ran=self.a['shadowburn_range'] if name=='Shadowburn' else self.a['spell_range']
        if distance>ran*(1+.1*reach):return False
        if name=='Conflagrate' and (target,'Immolate') not in self.dots:return False
        return True
    def choose(self):
        if self.policy=='sustain' and self.hp<.70*self.hpmax and self.can('Drain Life',0):return 'Drain Life',0
        burst=['Shadowburn','Conflagrate','Immolate']
        if self.policy in ['burst','burst_sac']:
            for n in burst:
                if n=='Immolate' and (0,n) in self.dots:continue
                if self.can(n,0):return n,0
        for target in range(self.sc['targets']):
            for n in ['Corruption','Bane of Agony','Siphon Life']:
                if (target,n) not in self.dots and self.can(n,target):return n,target
        for n in ['Shadowburn','Conflagrate','Immolate','Wrack']:
            if n=='Immolate' and ((0,n) in self.dots or not self.r.get('Conflagrate')):continue
            if self.can(n,0):return n,0
        fillers=[n for n in ['Incinerate','Shadow Bolt','Searing Pain','Drain Life'] if self.can(n,0)]
        if fillers:
            def value(n):
                s=self.spell(n)
                return (s['base']+s['coefficient']*self.power())*self.multiplier(n,s,0)/max(self.a['gcd'],s['cast'],s.get('channel',0))
            return max(fillers,key=value),0
        return None
    def step(self):
        t=self.t;dt=self.dt
        if t+1e-8>=self.next_env:self.env();self.next_env+=1
        # Incoming pressure is exogenous, unlike a class-specific opponent rotation.
        controlled=self.cc_start<=t<self.cc_until and self.pet.kind=='succubus'
        incoming=self.sc['incoming_dps']*dt*(0.5 if controlled else 1)
        if controlled:self.control+=dt
        incoming*=1-.02*self.r.get('Molten Skin',0)
        owner,transferred=self.pet.damage(incoming);self.hp-=owner
        if self.pet.kind:
            self.pet.hp-=self.sc['incoming_dps']*self.sc['pet_focus']*dt
            if self.pet.hp<=0:self.pet.hp=0;self.pet.kind=None;self.pet.link=False;self.event('pet_death')
        if self.hp<=0:return
        if self.cast and t+1e-8>=self.cast[2]:
            n,target,_=self.cast;self.cast=None;self.finish(n,target)
        for key,dot in list(self.dots.items()):
            target,name=key
            wrack=bool(self.channel and self.channel[0]=='Wrack' and self.channel[1]==target and self.channel[2]>t)
            speed=2 if wrack and name in ['Corruption','Bane of Agony','Siphon Life'] else 1
            for _ in range(dot.advance(t,t+dt,speed)):
                if name=='Bane of Agony':
                    # Phase determined by elapsed duration, not tick index, during accelerated ticks.
                    elapsed=24-(dot.expires-t);factor=.5 if elapsed<8 else 1 if elapsed<16 else 1.5
                    s=self.spell(name);v=(s['tick_base']+s['tick_coefficient']*self.power())*self.multiplier(name,s,target,True)*factor
                    # Agony phase crit handling shares deal(), with scaled base model below.
                    self.deal(name,target,True,amount=v)
                else:self.deal(name,target,True)
            if t+dt>=dot.expires-1e-8:self.dots.pop(key,None)
        if self.channel and t+dt>=self.channel[2]-1e-8:self.channel=None
        if self.pet.sacrificed and t>=self.next_regen:
            if self.pet.sacrificed=='felhunter':self.heal(.03*self.hpmax)
            if self.pet.sacrificed=='voidwalker':self.mana=min(self.mana_max,self.mana+.02*self.mana_max)
            self.next_regen+=4
        if self.pet.kind and t>=self.pet_attack:
            self.pet_attack=t+2
            if t>=self.pet_busy:
                amount=2*self.a['pet_dps']*(1+.02*self.r.get('Unholy Power',0))*(1.03 if self.pet.link else 1)
                self.damage+=amount;self.pet_damage+=amount;self.target_damage[0]+=amount
        if self.pet.kind=='succubus' and self.sc['incoming_dps'] and t>=self.pet_cc_ready and t>=self.pet_busy:
            self.pet_cc_ready=t+20
            if self.rng.random()>=self.ex['pet_error']:
                duration=self.dr.apply('offtarget','fear_charm',t+self.a['seduction_cast'],self.a['seduction_duration'])
                self.pet_busy=t+self.a['seduction_cast']+duration
                # Simplified off-target reduction, not two fully simulated enemies.
                self.cc_start=t+self.a['seduction_cast'];self.cc_until=max(self.cc_until,self.pet_busy);self.event('seduction',duration=duration)
        if self.cast or self.channel or t+1e-8<self.ready or not self.clock.available('_',t):return
        if self.rng.random()<self.ex['error']:
            self.ready=t+self.a['gcd'];self.errors+=1;self.event('decision_error');return
        delay=self.ex['delay']+max(0,self.a['latency_ms']-self.a['spell_queue_ms'])/1000
        if self.hp<self.hpmax*.35 and not self.stone:
            self.heal(self.a['healthstone']);self.stone=True;self.event('healthstone')
        if self.policy=='burst_sac' and self.r.get('Demonic Sacrifice') and self.pet.kind=='succubus' and (0,'Immolate') in self.dots:
            self.pet.sacrifice();self.cc_until=t;self.event('sacrifice',pet='succubus')
            if self.a['sacrifice_gcd']:
                self.clock.start('Demonic Sacrifice',t,gcd=self.a['sacrifice_gcd']);self.ready=t+self.a['sacrifice_gcd']+delay
            return
        if not self.pet.kind and self.r.get('Soul Link') and self.resummons<1:
            self.resummons+=1
            duration=max(.5,self.a['summon_time']-2*self.r.get('Master Summoner',0)-(5.5 if self.r.get('Fel Domination') else 0))
            # Summon is a distinct pending action, including interruption handled below in run().
            self.clock.start('summon',t,cast=duration,gcd=self.a['gcd']);self.ready=t+max(duration,self.a['gcd'])+delay
            self.summon_pending=(t+duration,'succubus');self.mana-=min(self.mana,self.a['summon_mana']);self.event('summon_start');return
        if self.pet.kind and not self.pet.link and self.r.get('Soul Link'):
            cost=self.a['base_mana']*.2
            if self.mana>=cost:
                self.mana-=cost;self.mana_spent+=cost;self.clock.start('Soul Link',t,gcd=self.a['gcd']);self.pet.link=True;self.ready=t+self.a['gcd']+delay;self.event('Soul Link');return
        if self.mana<450 and self.hp>self.hpmax*.45:
            v=(424+self.a['spirit'])*(1+.1*self.r.get('Improved Life Tap',0))
            self.hp-=v;self.mana=min(self.mana_max,self.mana+v);self.clock.start('Life Tap',t,gcd=self.a['gcd']);self.ready=t+self.a['gcd']+delay;self.event('Life Tap');return
        choice=self.choose()
        if not choice:self.ready=t+.2;return
        name,target=choice;s=self.spell(name)
        if target!=self.target:
            self.target=target;self.ready=t+delay;self.event('target_change',target=target)
            if delay:return
        duration=s.get('channel',s['cast'])
        self.clock.start(name,t,cast=duration,gcd=self.a['gcd'],cooldown=s['cooldown'])
        self.ready=t+max(duration,self.a['gcd'])+delay;self.mana-=s['mana'];self.mana_spent+=s['mana'];self.cast_time+=duration
        if name=='Shadow Bolt':self.nightfall=False
        self.event('cast_start',spell=name,target=target,cast=s['cast'],channel=s.get('channel',0))
        if s['cast']:self.cast=(name,target,t+s['cast'])
        else:self.finish(name,target)
    def run(self,duration=60):
        for i in range(round(duration/self.dt)):
            self.t=i*self.dt
            if getattr(self,'summon_pending',None):
                finish,kind=self.summon_pending
                if self.t>=finish:
                    self.pet.summon(kind,self.pet.max_hp);self.summon_pending=None;self.event('summon_complete')
            self.step()
            for sec in [3,5,10,20,60]:
                if self.t+self.dt>=sec-1e-8 and str(sec) not in self.samples:self.samples[str(sec)]=self.damage
            if self.hp<=0:break
        lived=min(duration,self.t+self.dt)
        for sec in [3,5,10,20,60]:self.samples.setdefault(str(sec),self.damage)
        return dict(damage=self.damage,damage_windows=self.samples,healing=self.healed,survival=lived,pet_damage=self.pet_damage,pet_healing=self.pet_healed,mana_spent=self.mana_spent,control=self.control,cast_time=self.cast_time,failed_casts=self.failed_casts,errors=self.errors,virtual_6000_damage_time=self.ttk,by_spell=self.by_spell,log=self.log)
