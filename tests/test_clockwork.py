import unittest
import clockwork as c

class TestTime(unittest.TestCase):
    def setUp(self):
        self.st=dict(base=0, logs=[], plan=[1]*70, staff=[dict(passed=[1,2])])
        self.t=9*c.HOUR
        c.begin(self.st,1,0,self.t)
        self.r=self.st['logs'][0]

    def test_split(self):
        c.change(self.r,'pause',self.t+252)
        c.change(self.r,'resume',self.t+5000)
        c.change(self.r,'finish',self.t+5248)
        self.assertEqual((self.r['worked'],self.r['cents']),(500,1))

    def test_break(self):
        c.change(self.r,'pause',self.t+15*60000)
        c.change(self.r,'resume',self.t+25*60000)
        c.change(self.r,'finish',self.t+40*60000)
        self.assertEqual(self.r['cents'],1800)
        with self.assertRaises(ValueError): c.begin(self.st,1,0,self.t)

    def test_invalid(self):
        for action,offset in [('resume',100),('pause',-1)]:
            with self.assertRaises(ValueError): c.change(self.r, action, self.t+offset)
        with self.assertRaises(ValueError): c.begin(self.st,1,0,self.t)
        with self.assertRaises(ValueError): c.begin(self.st,1,2,self.t-1)

    def test_paused_close(self):
        c.change(self.r,'pause',self.t+12000)
        self.assertEqual(len(c.close_due(self.st,self.t+3*c.HOUR)),1)
        self.assertEqual(self.r['worked'],12000)
        self.assertEqual(self.r['end'],self.t+2*c.HOUR)
        self.assertEqual(c.close_due(self.st,self.t+4*c.HOUR),[])

    def test_full(self):
        c.close_due(self.st,self.t+24*c.HOUR)
        self.assertEqual(self.r['cents'],7200)
