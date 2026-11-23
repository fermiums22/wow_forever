import itertools,pathlib,sys,unittest,random
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'tools'))
from sample_pair_builds import TreeSpace,TREE,validate

class SpaceTests(unittest.TestCase):
 def test_count_matches_brute_force(self):
  ts=[dict(id=1,en='a',row=0,max=5,req=[]),dict(id=2,en='b',row=0,max=3,req=[]),dict(id=3,en='c',row=1,max=2,req=[dict(id=1,qty=3)]),dict(id=4,en='d',row=2,max=1,req=[dict(id=3,qty=2)])]
  s=TreeSpace(dict(talents=ts));counts={n:0 for n in range(52)}
  for a,b,c,d in itertools.product(range(6),range(4),range(3),range(2)):
   if c and (a+b<5 or a<3):continue
   if d and (a+b+c<10 or c<2):continue
   counts[a+b+c+d]+=1
  self.assertEqual(s.counts,counts)
 def test_real_samples_are_legal(self):
  spaces=[TreeSpace(t) for t in TREE['trees']];rng=random.Random(14)
  for a,b in [(0,1),(0,2),(1,2)]:
   for n in range(1,51):
    if spaces[a].counts[n] and spaces[b].counts[51-n]:
     self.assertFalse(validate({**spaces[a].sample(n,rng),**spaces[b].sample(51-n,rng)}))
 def test_no_fifty_one_in_one_tree(self):
  for t in TREE['trees']:self.assertEqual(TreeSpace(t).counts[51],0)
if __name__=='__main__':unittest.main()
