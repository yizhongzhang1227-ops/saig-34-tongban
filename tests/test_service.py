import unittest,tempfile,concurrent.futures
from pathlib import Path
import service as a
from clockwork import HOUR

class TestStore(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        old=a.DB
        self.addCleanup(setattr,a,'DB',old)
        a.DB=Path(self.temp.name)/'test.sqlite'
        a.setup()
        self.t=1800000000000
        self.s=a.request('demo',at=self.t)
    def act(self,action,**kw):
        self.s=a.request('demo',dict(id=1,rev=self.s['rev'],action=action,**kw),at=self.t)
    def trained(self):
        for i in range(2):
            self.act('train',lesson=i,answer=1-i)
    def test_work(self):
        with self.assertRaises(ValueError): self.act('start',post=0)
        with self.assertRaises(ValueError): self.act('train',lesson=0,answer=0)
        self.trained()
        self.act('start',post=0)
        with self.assertRaises(ValueError): self.act('reset')
        self.act('advance')
        self.act('pause')
        self.act('advance')
        a.setup()
        self.s=a.request('demo',at=self.t)
        self.act('resume')
        self.act('advance')
        self.act('finish')
        self.act('approve',post=0)
        self.assertEqual(self.s['logs'][0]['cents'],1800)
        with self.assertRaises(ValueError): self.act('approve',post=0)
        with self.assertRaises(ValueError): self.act('schedule',who=1,limit=0,available=[])
        self.assertEqual(a.request('demo',at=self.t)['rev'],self.s['rev'])
    def test_two_windows(self):
        self.trained()
        def attempt(n):
            try:
                a.request('demo',dict(id=1,rev=self.s['rev'],action='start',post=0),at=self.t)
                return 1
            except a.Conflict:
                return 0
        with concurrent.futures.ThreadPoolExecutor(2) as pool:
            self.assertEqual(sum(pool.map(attempt,range(2))),1)
        self.assertEqual(len(a.request('demo',at=self.t)['logs']),1)
    def test_room(self):
        other=a.request('system',at=self.t)
        self.assertEqual(other['now'],self.t)
        with self.assertRaises(ValueError): a.request('system',dict(rev=1,id=1,action='jump',post=0),at=self.t)
        self.trained()
        self.assertEqual(a.request('system',at=self.t)['rev'],1)
        self.act('start',post=0)
        self.t+=4*HOUR
        self.s=a.request('demo',at=self.t)
        self.assertEqual(self.s['logs'][0]['cents'],7200)
    def test_reschedule(self):
        self.act('schedule',who=1,limit=0,available=[])
        self.assertNotIn(1,self.s['plan'])
        self.assertEqual(self.s['verified'],70)
        for who in range(2,21):
            self.act('schedule',who=who,limit=0,available=[])
        self.assertEqual(self.s['verified'],0)
        self.act('reset')
        self.assertEqual(self.s['verified'],70)

    def test_audit_channel_is_not_taken_from_payload(self):
        body=dict(action='train',id=1,rev=self.s['rev'],answer=1,lesson=0,channel='mobile')
        s=a.request('demo',body,self.t)
        self.assertEqual(s['events'][0]['channel'],'desktop')
        s=a.request('demo',dict(body,rev=s['rev'],answer=0,lesson=1),self.t,phone=True)
        self.assertEqual(s['events'][0]['channel'],'mobile')
        self.assertEqual(set(s['events'][0]),{'name','at','id','post','channel'})
