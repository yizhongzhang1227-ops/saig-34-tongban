import unittest
import threading
from urllib.request import Request, urlopen
from urllib.error import HTTPError
import json
import server

class TestHTTP(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app=server.ThreadingHTTPServer(('127.0.0.1',0),server.App)
        cls.url='http://127.0.0.1:'+str(cls.app.server_port)
        threading.Thread(target=cls.app.serve_forever,daemon=True).start()

    @classmethod
    def tearDownClass(cls):
        cls.app.shutdown()
        cls.app.server_close()

    def test_health(self):
        with urlopen(self.url+'/api/health') as response:
            self.assertEqual(json.load(response)['name'],'tongban34')
    def test_protect(self):
        for path,headers,body,status in [
            ('/server.py',{},None,404),('/../data/tongban.sqlite3',{},None,404),
            ('/api/state',{},b'{}',403),('/api/state',{'Origin':'https://test.invalid','X-Tongban':'34'},b'{}',403),
            ('/api/state',{'Host':'other.invalid'},None,403)]:
            with self.assertRaises(HTTPError) as e:
                urlopen(Request(self.url+path,body,headers))
            self.assertEqual(e.exception.code,status)
