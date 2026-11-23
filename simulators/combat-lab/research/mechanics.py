"""Small, explicit mechanics with no implicit Classic fallback."""
from dataclasses import dataclass, field

@dataclass
class PetState:
    kind: str|None = 'succubus'
    hp: float = 3000
    max_hp: float = 3000
    sacrificed: str|None = None
    link: bool = False
    pact: bool = False
    def sacrifice(self):
        if self.kind is None or self.hp<=0: raise ValueError('No living pet')
        self.sacrificed=self.kind; self.kind=None; self.hp=0; self.link=False
    def summon(self, kind, hp):
        if not self.pact or kind==self.sacrificed: self.sacrificed=None
        self.kind=kind; self.hp=hp; self.max_hp=hp; self.link=False
    def damage(self, amount):
        if amount<0: raise ValueError('Negative damage')
        if not self.link or self.kind is None or self.hp<=0:return amount,0
        # Finite pet pool; overflow is returned to owner. Server overkill ordering is uncertain.
        transferred=min(self.hp,amount*.3)
        self.hp-=transferred
        if self.hp<=0:self.kind=None;self.link=False
        return amount-transferred,transferred

@dataclass
class Periodic:
    expires: float
    interval: float
    progress: float = 0
    ticks: int = 0
    def advance(self, start, end, speed=1):
        dt=max(0,min(end,self.expires)-start)
        self.progress += dt*speed
        n=int((self.progress+1e-9)/self.interval)
        self.progress-=n*self.interval;self.ticks+=n
        return n

@dataclass
class DiminishingReturns:
    reset: float = 15  # scenario assumption, not a verified Forever PvP rule
    state: dict = field(default_factory=dict)
    def apply(self, target, category, now, duration):
        key=(target,category);count,ends=self.state.get(key,(0,-1e9))
        if now>=ends+self.reset: count=0
        result=duration*[1,.5,.25,0][min(count,3)]
        self.state[key]=(min(3,count+1),now+result)
        return result
    def break_effect(self,target,category,now):
        key=(target,category)
        if key in self.state:self.state[key]=(self.state[key][0],now)

@dataclass
class ActionClock:
    gcd_until: float = 0
    busy_until: float = 0
    cooldowns: dict = field(default_factory=dict)
    def available(self,name,now):
        return now+1e-8>=max(self.gcd_until,self.busy_until,self.cooldowns.get(name,0))
    def start(self,name,now,cast=0,gcd=1.5,cooldown=0):
        if not self.available(name,now):raise ValueError('Action unavailable')
        self.gcd_until=now+gcd; self.busy_until=now+cast
        self.cooldowns[name]=now+cooldown
        return now+max(gcd,cast)
