import unittest
from service import fresh
from insights import summary, Quota, TOPICS

class InsightsTests(unittest.TestCase):
    def setUp(self):
        self.s=fresh(1800000000000,'demo')
        self.s.update(now=self.s['base']+9*3600000)
    def test_no_names(self):
        for role in TOPICS:
            for t in TOPICS[role]:
                text=summary(self.s,1,role,t)
                self.assertTrue(text and all(p['name'] not in text for p in self.s['staff']))
        self.assertIn('09:00',summary(self.s,1,'employee','shift'))
        with self.assertRaises(ValueError):summary(self.s,1,'employee','coverage')
    def test_scope(self):
        self.s['logs']=[dict(id=i,worked=i*12000,start=100,end=30100,cents=i*12,approved=None) for i in [1,2]]
        self.assertIn('0.12 元',summary(self.s,1,'employee','hours'))
        self.assertIn('待核对 2 笔',summary(self.s,1,'admin','review'))
        self.s['plan'][3]=None
        self.assertIn('11:00 的咖啡出品',summary(self.s,1,'admin','coverage'))
    def test_limits(self):
        q=Quota()
        for key in ('one','two','three'):
            self.assertTrue(all(q.take(key) for i in range(8)))
            self.assertFalse(q.take(key))
        self.assertFalse(q.take('four'))
