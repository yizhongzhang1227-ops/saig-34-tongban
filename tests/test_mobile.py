import unittest, json
import mobile
from service import fresh

class Mobile(unittest.TestCase):
    def test_self_only(self):
        for action in ('approve','reset','jump','advance','next','other','schedule'):
            with self.assertRaises(PermissionError):
                mobile.restrict(dict(id=2,rev=1,action=action),2)
        with self.assertRaises(PermissionError):
            mobile.restrict(dict(id=1,rev=1,action='finish'),2)
        with self.assertRaises(PermissionError):
            mobile.restrict(dict(id=2,rev=1,action='schedule',who=1),2)
        mobile.restrict(dict(id=2,rev=1,action='schedule',who=2,available=[1],limit=1),2)
    def test_personal_view(self):
        s=fresh(1800000000000,'demo')
        s.update(events=[dict(name='manager')],locked=[0,1],rev=3,room='demo',
                 now=1000,logs=[dict(id=2,cents=900)],delta=[[0,1,2]])
        data=mobile.view(s,1)
        self.assertEqual(data['logs'],[])
        self.assertEqual(data['locked'],[0])
        self.assertEqual(set(data['plan']),{1,None})
        self.assertNotIn('晴禾',json.dumps(data,ensure_ascii=False))
        self.assertFalse(set(data)&{'events','offset','verified','delta'})
