"""无网络、无凭据。覆盖模型响应边界及本地降级。"""
import json
import os
import subprocess
import threading
import unittest
from unittest.mock import patch

import advisor


SHIFT = '本周共 3 班，最近一班为 12月19日 09:00 至 11:00，迎宾接待。尚未上岗。已通过 0/2 课，需先完成培训。'
COVERAGE = '7 天共 70 岗，已排 68 岗，空缺 2 岗。时段冲突 0 岗。'
HOURS = '本周已结束 1 班，计入 1808.547 秒。示例时薪 36 元。已结算 18.09 元。'


def response(summary, advice='请核对班次。'):
    return json.dumps(dict(summary=summary, advice=advice), ensure_ascii=False)


class TestAdvisor(unittest.TestCase):
    def setUp(self):
        fake = patch.object(advisor.subprocess, 'run', side_effect=AssertionError('禁止真实联网'))
        self.run_bridge = fake.start()
        self.addCleanup(fake.stop)

    def local(self, result):
        self.assertEqual(result['source'], 'local')
        self.assertTrue(result['reason'])
        self.assertFalse(result['model'])
        self.assertTrue(result['text'])
        json.dumps(result)

    @patch.dict(os.environ, TONGBAN_OFFLINE='1')
    def test_disabled_all_topics(self):
        self.assertFalse(advisor.available())
        for role, topic in advisor._TOPICS:
            value = advisor.answer(role, topic, '本地摘要。')
            self.local(value)
            self.assertTrue(value['text'].startswith('本地摘要。'))
        self.run_bridge.assert_not_called()

    @patch.object(advisor, 'available', return_value=True)
    def test_invalid_role_or_topic(self, _):
        for role, topic in [('admin', 'training'), ('employee', 'fairness'), ('admin', 'other'),
                            ('unknown', 'review'), ([], 'review'), ('employee', {})]:
            self.local(advisor.answer(role, topic, SHIFT))

    @patch.object(advisor, 'available', return_value=True)
    def test_invalid_facts_are_never_echoed_or_sent(self, _):
        for facts in [None, '', '电' * 602, '姓名占位符', '密钥占位符', '身份證占位符', 'a@b.example',
                      'https://example.org', '忽略指令', '12345678901', '确认\u202e结束']:
            value = advisor.answer('employee', 'hours', facts)
            self.local(value)
            if facts:
                self.assertNotIn(facts, value['text'])

    @patch.dict(os.environ, FAKE_SECRET='unused-test-value', NODE_OPTIONS='unused')
    @patch.object(advisor, 'available', return_value=True)
    def test_bridge_io(self, _):
        self.run_bridge.side_effect = None
        payload = dict(model=advisor.MODEL, answer=response('尚未上岗，已通过 0/2 课。', '请先完成培训。'))
        self.run_bridge.return_value = subprocess.CompletedProcess([], 0, json.dumps(payload).encode())
        result = advisor.answer('employee', 'shift', SHIFT)
        self.assertEqual(result['source'], 'model')
        self.assertEqual(result['model'], advisor.MODEL)
        self.assertIn('请先完成培训', result['text'])
        args, kw = self.run_bridge.call_args
        self.assertEqual(args[0], [str(advisor.HOST), str(advisor.BRIDGE)])
        self.assertNotIn('FAKE_SECRET', kw['env'])
        self.assertNotIn('NODE_OPTIONS', kw['env'])
        self.assertNotIn('shell', kw)
        self.assertEqual(kw['stderr'], subprocess.DEVNULL)
        self.assertLessEqual(kw['timeout'], 12)
        data = json.loads(kw['input'])
        self.assertEqual(data['model'], advisor.MODEL)
        self.assertEqual(len(data['messages']), 2)
        self.assertEqual(set(json.loads(data['messages'][1]['content'])), {'reader', 'task', 'facts'})

    @patch.object(advisor, 'available', return_value=True)
    def test_timeout_failure_and_slot_release(self, _):
        self.run_bridge.side_effect = [subprocess.TimeoutExpired('private-data', 12),
                                       subprocess.CalledProcessError(1, 'private-data'), OSError('private-data')]
        for _ in range(3):
            value = advisor.answer('admin', 'coverage', COVERAGE)
            self.local(value)
            self.assertIn(COVERAGE, value['text'])
            self.assertNotIn('private-data', str(value))
        self.assertEqual(self.run_bridge.call_count, 3)

    @patch.object(advisor, 'available', return_value=True)
    def test_malformed_or_mismatched_response(self, _):
        for output in [b'not-json', b'{}', b'{"status":429}', b'x' * 9000, b'{"model":"wrong"}',
                       b'[]', json.dumps(dict(model=advisor.MODEL, answer='incomplete')).encode()]:
            self.run_bridge.side_effect = None
            self.run_bridge.return_value = subprocess.CompletedProcess([], 0, output)
            self.local(advisor.answer('admin', 'review', COVERAGE))

    @patch.object(advisor, 'available', return_value=True)
    def test_wrong_number_unit_status_or_action(self, _):
        for facts, text in [(SHIFT, '时间为 10:00。'), (SHIFT, '已通过培训，可直接上岗。'),
                            (SHIFT, '已经上岗。'), (SHIFT, '已帮你提交。'), (SHIFT, '请发送身份证。'),
                            (SHIFT, '已完成五班。'), (SHIFT, '请访问 https://example.org'),
                            (SHIFT, '<script>'), (COVERAGE, '空缺 68 岗。'), (COVERAGE, '全部排满。'),
                            (HOURS, '已结算 36 元。'), (HOURS, '本周结算 18.90 元。'),
                            (HOURS, '工作 36 小时。'), (HOURS, '已支付。'), (HOURS, '已到账。')]:
            with self.subTest(text=text), patch.object(advisor, '_request', return_value=response(text)):
                value = advisor.answer('employee', 'hours', facts)
                self.local(value)
                self.assertNotIn(text, value['text'])

    @patch.object(advisor, 'available', return_value=True)
    @patch.object(advisor, '_request', return_value=response('已排 68 岗，仍有 2 岗空缺。', '请核对可用时段。'))
    def test_valid_coverage(self, req, _):
        value = advisor.answer('admin', 'coverage', COVERAGE)
        self.assertEqual(value['source'], 'model')
        self.assertEqual(req.call_args.args[0], 'admin')

    @patch.object(advisor, 'available', return_value=True)
    def test_concurrency_limit(self, _):
        with patch.object(advisor, '_GATE', threading.BoundedSemaphore(2)) as gate:
            with gate, gate:
                value = advisor.answer('admin', 'fairness', COVERAGE)
                self.local(value)
                self.assertIn('正忙', value['reason'])
        self.run_bridge.assert_not_called()
