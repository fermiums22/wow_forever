import unittest
from research.mechanics import PetState, Periodic, DiminishingReturns, ActionClock
from research.builds import candidates, validate, link, decode
from research.engine import Battle

class Mechanics(unittest.TestCase):
    def test_link_conserves_damage(self):
        p=PetState(link=True);owner,pet=p.damage(1000)
        self.assertEqual((owner,pet,p.hp),(700,300,2700))
    def test_finite_pet_pool(self):
        p=PetState(hp=100,link=True);self.assertEqual(p.damage(1000),(900,100))
        self.assertIsNone(p.kind);self.assertFalse(p.link);self.assertEqual(p.damage(1000),(1000,0))
    def test_sacrifice_clears_link(self):
        p=PetState(link=True);p.sacrifice();self.assertFalse(p.link);self.assertIsNone(p.kind)
    def test_pact_other_pet(self):
        p=PetState(pact=True);p.sacrifice();p.summon('felhunter',3000)
        self.assertEqual(p.sacrificed,'succubus');self.assertFalse(p.link)
    def test_pact_same_pet(self):
        p=PetState(pact=True);p.sacrifice();p.summon('succubus',3000);self.assertIsNone(p.sacrificed)
    def test_no_pact(self):
        p=PetState();p.sacrifice();p.summon('felhunter',3000);self.assertIsNone(p.sacrificed)
    def test_wrack_keeps_fraction_after_interrupt(self):
        p=Periodic(18,3);self.assertEqual(p.advance(0,1,2),0)
        self.assertEqual(p.advance(1,2,1),1);self.assertEqual(p.expires,18)
    def test_wrack_not_halving_duration(self):
        p=Periodic(18,3);self.assertEqual(p.advance(0,6,2),4)
        self.assertEqual(p.advance(6,18),4);self.assertEqual(p.ticks,8)
    def test_dot_expiry(self):
        p=Periodic(3,3);self.assertEqual(p.advance(0,10),1)
    def test_no_simultaneous_gcd(self):
        c=ActionClock();c.start('a',0)
        with self.assertRaises(ValueError):c.start('b',0)
        self.assertTrue(c.available('b',1.5))
    def test_cast_longer_than_gcd(self):
        c=ActionClock();c.start('a',0,cast=3)
        self.assertFalse(c.available('b',1.5));self.assertTrue(c.available('b',3))
    def test_cooldown(self):
        c=ActionClock();c.start('a',0,cooldown=10)
        self.assertFalse(c.available('a',9));self.assertTrue(c.available('a',10))
    def test_dr_reset_from_end(self):
        d=DiminishingReturns(15)
        self.assertEqual(d.apply(0,'fear',0,8),8)
        self.assertEqual(d.apply(0,'fear',8,8),4)
        self.assertEqual(d.apply(0,'fear',12,8),2)
        self.assertEqual(d.apply(0,'fear',14,8),0)
        self.assertEqual(d.apply(0,'fear',29,8),8)
    def test_dr_target_separate(self):
        d=DiminishingReturns();d.apply(0,'fear',0,8);self.assertEqual(d.apply(1,'fear',0,8),8)
    def test_builds_and_urls(self):
        for b in candidates():
            self.assertEqual(validate(b['ranks']),[],b['name'])
            self.assertEqual(decode(link(b['ranks'])),b['ranks'])
    def test_prerequisite(self):
        self.assertTrue(validate({'Demonic Pact':1},total=1))
    def test_replay(self):
        r=candidates()[-1]['ranks']
        self.assertEqual(Battle(r,seed=9).run(),Battle(r,seed=9).run())
    def test_conflagrate_requires_dot_and_talent(self):
        b=Battle(next(b for b in candidates() if b['id']=='new_destro')['ranks']);self.assertFalse(b.can('Conflagrate',0))
        b.dots[0,'Immolate']=Periodic(15,3);self.assertTrue(b.can('Conflagrate',0))
    def test_full_shadow_flame_preserves_immolate(self):
        b=Battle(next(b for b in candidates() if b['id']=='new_destro')['ranks'],overrides={'hit':1});b.dots[0,'Immolate']=Periodic(15,3)
        b.finish('Conflagrate',0);self.assertIn((0,'Immolate'),b.dots)
    def test_motion_and_school_lock(self):
        b=Battle(next(b for b in candidates() if b['id']=='new_destro')['ranks']);b.moving=True;self.assertFalse(b.can('Shadow Bolt',0))
        b.moving=False;b.locks['shadow']=4;self.assertFalse(b.can('Shadow Bolt',0));self.assertTrue(b.can('Immolate',0))
    def test_low_mana(self):
        b=Battle(next(b for b in candidates() if b['id']=='new_destro')['ranks']);b.mana=0;self.assertFalse(b.can('Immolate',0))
    def test_independent_pet_clock(self):
        b=Battle(candidates()[-1]['ranks'],trace=True);x=b.run(5)
        self.assertGreater(x['pet_damage'],0)
    def test_damage_no_negative_resources(self):
        for b in candidates():
            battle=Battle(b['ranks'],seed=3,scenario='pet_focus');x=battle.run()
            self.assertGreaterEqual(battle.mana,0);self.assertGreaterEqual(battle.pet.hp,0)
            self.assertLessEqual(battle.hp,battle.hpmax);self.assertGreaterEqual(x['healing'],0)

if __name__=='__main__':unittest.main()

