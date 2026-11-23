"""Exact counts and uniform samples of legal rank vectors, stratified by tree totals."""
import itertools,json,pathlib,random,sys
from collections import defaultdict
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from research.builds import TREE,validate,link

class TreeSpace:
 def __init__(self,tree):
  self.tree=tree
  deps=sorted({(d['id'],d['qty']) for t in tree['talents'] for d in t['req']})
  self.bits={d:1<<i for i,d in enumerate(deps)}
  self.options=[];self.layers=[{(0,0):1}]
  for row in range(7):
   ts=[t for t in tree['talents'] if t['row']==row];opts=[]
   for ranks in itertools.product(*(range(t['max']+1) for t in ts)):
    cost=sum(ranks);need=grant=0
    for t,n in zip(ts,ranks):
     if n:
      for dep in t['req']:need|=self.bits[(dep['id'],dep['qty'])]
     for (ident,qty),bit in self.bits.items():
      if t['id']==ident and n>=qty:grant|=bit
    opts.append((cost,need,grant,dict((t['en'],n) for t,n in zip(ts,ranks) if n)))
   self.options.append(opts);nxt=defaultdict(int)
   for (spent,mask),ways in self.layers[-1].items():
    for cost,need,grant,_ in opts:
     if spent+cost<=51 and (not cost or spent>=row*5) and mask&need==need:nxt[(spent+cost,mask|grant)]+=ways
   self.layers.append(dict(nxt))
  self.counts={n:sum(v for (s,m),v in self.layers[-1].items() if s==n) for n in range(52)}
  self.back={}
 def sample(self,total,rng):
  def pick(items):
   k=rng.randrange(sum(w for _,w in items))
   for item,w in items:
    if k<w:return item
    k-=w
  state=pick([(s,w) for s,w in self.layers[-1].items() if s[0]==total]);out={}
  for row in reversed(range(7)):
   cachekey=(row,state)
   if cachekey not in self.back:
    choices=[];spent,mask=state
    for idx,(cost,need,grant,_) in enumerate(self.options[row]):
     prev=spent-cost
     if prev<0 or (cost and prev<row*5):continue
     for pm in range(1<<len(self.bits)):
      ways=self.layers[row].get((prev,pm),0)
      if ways and pm&need==need and pm|grant==mask:choices.append((((prev,pm),idx),ways))
    self.back[cachekey]=choices
   state,idx=pick(self.back[cachekey]);out.update(self.options[row][idx][3])
  return out

def main():
 spaces=[TreeSpace(t) for t in TREE['trees']];rng=random.Random(20261113);builds=[];groups=[]
 for name,a,b in [('aff_destro',0,2),('demo_destro',1,2),('aff_demo',0,1)]:
  count=0;splits=[]
  for n in range(1,51):
   ways=spaces[a].counts[n]*spaces[b].counts[51-n]
   if not ways:continue
   count+=ways;splits.append(n);seen=set();samples=min(12,ways)
   while len(seen)<samples:
    ranks={**spaces[a].sample(n,rng),**spaces[b].sample(51-n,rng)};key=tuple(sorted(ranks.items()))
    if key in seen:continue
    seen.add(key);assert not validate(ranks)
    builds.append(dict(id=f'{name}-{n}-{len(seen)}',group=name,split=n,ranks=ranks,url=link(ranks)))
  groups.append(dict(group=name,legalBuilds=str(count),splits=splits))
 for name,i in [('pure_aff',0),('pure_demo',1),('pure_destro',2)]:
  cap=sum(t['max'] for t in spaces[i].tree['talents']);remaining=51-cap;a,b=[j for j in range(3) if j!=i];count=0;seen=set()
  for n in range(remaining+1):
   ways=spaces[a].counts[n]*spaces[b].counts[remaining-n];count+=ways
   subtotal=set()
   while len(subtotal)<min(120,ways):
    ranks={**spaces[i].sample(cap,rng),**spaces[a].sample(n,rng),**spaces[b].sample(remaining-n,rng)};key=tuple(sorted(ranks.items()))
    if key in subtotal:continue
    subtotal.add(key);seen.add(key);assert not validate(ranks)
    builds.append(dict(id=f'{name}-{len(seen)}',group=name,split=cap,ranks=ranks,url=link(ranks)))
  groups.append(dict(group=name,legalBuilds=str(count),splits=[cap],remaining=remaining))
 target=ROOT/'results/pair-sweep-v01';target.mkdir(exist_ok=True)
 (target/'builds.json').write_text(json.dumps(dict(seed=20261113,method='Exact DP count; uniform rank vectors within each total split; up to 12 per mixed split; primary tree fully filled, up to 120 per leftover split. No selection by performance.',groups=groups,builds=builds),ensure_ascii=False),encoding='utf-8')
 print(json.dumps(dict(groups=groups,sampled=len(builds)),indent=2))
if __name__=='__main__':main()
