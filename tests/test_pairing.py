"""配对码、会话和监听地址。测试用虚拟时钟及示例私网，不开启网络端口。"""
from concurrent.futures import ThreadPoolExecutor
import unittest
from unittest.mock import patch

import pairing


class PairingTests(unittest.TestCase):
    def setUp(self):
        self.store = pairing.Pairing()
        self.peer = '192.168.5.10'
        self.now = 1000
        timer = patch.object(pairing.time, 'monotonic', side_effect=lambda: self.now)
        timer.start()
        self.addCleanup(timer.stop)

    def test_identity_and_overwrite(self):
        for uid, room in ((True, 'demo'), (0, 'demo'), (21, 'demo'), ('1', 'demo'),
                          (1, 'admin'), (1, [])):
            with self.assertRaises(ValueError):
                self.store.issue(uid, room)
        with patch.object(pairing.secrets, 'randbelow', return_value=0):
            a = self.store.issue(1, 'demo')
            b = self.store.issue(20, 'system')
        self.assertEqual(a, '00000000')
        self.assertNotEqual(a, b)
        for code in (a, None, [], int(b), ' ' + b, '０００００００１', b + '\n'):
            with self.assertRaises(ValueError):
                self.store.redeem(code, self.peer)
        token = self.store.redeem(b, self.peer)
        self.assertRegex(token, r'^[0-9A-Za-z_-]{43}$')
        self.assertEqual(self.store.auth(token), (20, 'system'))
        with self.assertRaises(ValueError):
            self.store.redeem(b, self.peer)
        self.assertEqual(self.store.count(), 1)
        for invalid in ([], None, token[:-1], token + 'x', 'a' * 43):
            self.assertIsNone(self.store.auth(invalid))

    def test_ttl_boundaries(self):
        a = self.store.issue(3, 'system')
        self.now += 300
        with self.assertRaises(ValueError):
            self.store.redeem(a, self.peer)
        b = self.store.issue(1, 'demo')
        self.now += 299.999
        token = self.store.redeem(b, self.peer)
        start = self.now
        self.now = start + 7199
        self.assertEqual(self.store.auth(token), (1, 'demo'))
        self.now = start + 7200
        self.assertIsNone(self.store.auth(token))
        self.assertEqual(self.store.count(), 0)

    def test_public_status_only_tracks_pending_marker_and_count(self):
        idle = {'count': 0, 'pendingId': None}
        self.assertEqual(self.store.status(), idle)
        self.store.issue(1, 'demo')
        first = self.store.status()
        self.assertEqual(set(first), set(idle))
        self.assertRegex(first['pendingId'], r'^[a-f0-9]{24}$')
        self.assertEqual(self.store.status(), first)
        code = self.store.issue(1, 'demo')
        second = self.store.status()
        self.assertNotEqual(first['pendingId'], second['pendingId'])
        self.assertNotIn(code, second.values())
        with self.assertRaises(ValueError):
            self.store.redeem('invalid', self.peer)
        self.assertEqual(self.store.status(), second)
        token = self.store.redeem(code, self.peer)
        self.assertEqual(self.store.status(), dict(count=1, pendingId=None))
        self.store.logout(token)
        self.assertEqual(self.store.status(), idle)
        self.store.issue(3, 'system')
        self.now += 300
        self.assertEqual(self.store.status(), idle)
        self.store.issue(3, 'system')
        self.store.revoke()
        self.assertEqual(self.store.status(), idle)

    def test_logout_and_revoke(self):
        a, b = [self.store.redeem(self.store.issue(uid, 'demo'), self.peer)
                for uid in (1, 2)]
        code = self.store.issue(1, 'system')
        self.store.logout(a)
        self.store.logout(a)
        self.assertIsNone(self.store.auth(a))
        self.assertEqual(self.store.auth(b), (2, 'demo'))
        self.assertEqual(self.store.count(), 1)
        self.store.revoke()
        self.assertEqual(self.store.count(), 0)
        self.assertIsNone(self.store.auth(b))
        with self.assertRaises(ValueError):
            self.store.redeem(code, self.peer)

    def test_once_even_with_concurrent_clients(self):
        code = self.store.issue(2, 'system')

        def attempt(_):
            try:
                return self.store.redeem(code, self.peer)
            except ValueError:
                return None

        with ThreadPoolExecutor(8) as pool:
            sessions = list(filter(None, pool.map(attempt, range(24))))
        self.assertEqual(len(sessions), 1)
        self.assertEqual(self.store.auth(sessions[0]), (2, 'system'))
        self.assertEqual(self.store.count(), 1)

    def test_rate_limits(self):
        for suffix in range(1, 6):
            peer = f'192.168.5.{suffix}'
            for _ in range(8):
                with self.assertRaisesRegex(ValueError, '无效'):
                    self.store.redeem('x', peer)
            code = self.store.issue(1, 'demo')
            with self.assertRaisesRegex(ValueError, '尝试过多'):
                self.store.redeem(code, peer)
        self.now += 59
        with self.assertRaisesRegex(ValueError, '尝试过多'):
            self.store.redeem(code, self.peer)
        self.now += 1
        self.assertEqual(self.store.auth(self.store.redeem(code, self.peer)), (1, 'demo'))


class LANTests(unittest.TestCase):
    def setUp(self):
        scopes = patch.dict(pairing._scopes, clear=True)
        scopes.start()
        self.addCleanup(scopes.stop)

    def test_rfc1918_only(self):
        check = pairing.allowed_client
        for prefix in ('192.168.1', '172.16.3', '172.31.0', '10.248.2'):
            with self.subTest(prefix=prefix):
                self.assertTrue(check(prefix + '.2', prefix + '.1'))
                self.assertFalse(check(prefix + '.0', prefix + '.1'))
                self.assertFalse(check(prefix + '.255', prefix + '.1'))
        self.assertFalse(check('192.168.3.4', '192.168.2.1'))
        for addr in ('0.0.0.0', '127.0.0.1', '169.254.1.5', '100.64.1.2', '172.15.2.3',
                     '172.32.1.1', '8.8.8.8', '::ffff:10.0.0.2', '10.0.0.2\n', None, 42):
            self.assertFalse(check(addr, addr))

    def detect(self, device='en0', label='Wi-Fi', primary='utun6', addr='10.1.0.18',
               mask='0xfffffff0', status='active', flags='UP,BROADCAST,RUNNING'):
        def run(command, *args):
            return {
                '/usr/sbin/networksetup': f'Hardware Port: {label}\nDevice: {device}\n',
                '/sbin/route': f'  interface: {primary}\n',
                '/sbin/ifconfig': (f'{device}: flags=123<{flags}>\n'
                                   f'\tinet {addr} netmask {mask}\n\tstatus: {status}\n'),
                '/usr/sbin/ipconfig': addr + '\n',
            }[command]

        with patch.object(pairing.sys, 'platform', 'darwin'), patch.object(pairing, '_run', run):
            return pairing.lan_ip()

    def test_narrow_hotspot_and_default_ethernet(self):
        host = self.detect()
        self.assertEqual(host, '10.1.0.18')
        self.assertTrue(pairing.allowed_client('10.1.0.17', host))
        self.assertFalse(pairing.allowed_client('10.1.0.32', host))
        self.assertFalse(pairing.allowed_client('10.1.0.31', host))
        self.assertEqual(self.detect('en5', 'Ethernet Adapter', 'en5', mask='0xffff0000'), host)
        self.assertFalse(pairing.allowed_client('10.1.1.18', host))

    def test_invalid_interface_is_never_a_fallback(self):
        for args in (dict(device='utun1'), dict(device='bridge0'), dict(label='VPN'),
                     dict(addr='8.8.8.8'), dict(addr='0.0.0.0'), dict(addr='100.80.1.1'),
                     dict(mask='0x000000ff'), dict(mask='0xffff00ff'), dict(mask='0xffffffff'), dict(mask='0x00000000'),
                     dict(status='inactive'), dict(flags='UP,BROADCAST,RUNNING,POINTOPOINT')):
            with self.subTest(args=args):
                self.assertIsNone(self.detect(**args))
        with patch.object(pairing.subprocess, 'run', side_effect=OSError):
            self.assertIsNone(pairing.lan_ip())
