import json
import os
import unittest
from unittest.mock import patch
import saig_chat as gateway

class TestSAIG(unittest.TestCase):
    def setUp(self):
        context = patch.dict(os.environ, {"SAIG_API_KEY": "unit-test-only"})
        context.start()
        self.addCleanup(context.stop)
        self.raw = json.dumps({"model": gateway.MODEL, "messages": []}).encode()

    @patch("urllib.request.build_opener")
    def test_model_and_endpoint(self, mock):
        response = mock.return_value.open.return_value.__enter__.return_value
        response.read.return_value = json.dumps({"model": "deepseek-v4.1-flash-1214",
            "choices": [{"message": {"content": "OK"}, "finish_reason": "stop"}]}).encode()
        self.assertEqual(gateway.complete(self.raw), "OK")
        req = mock.return_value.open.call_args.args[0]
        self.assertEqual(req.full_url, "https://llm.markyin.com/v1/chat/completions")
        self.assertNotIn(b"unit-test-only", req.data)

    @patch("urllib.request.build_opener")
    def test_wrong_model_and_nonfinal_answers(self, mock):
        response = mock.return_value.open.return_value.__enter__.return_value
        for model, text, reason in [("wrong", "OK", "stop"), (gateway.MODEL, "short", "length"),
                                    (gateway.MODEL, "unit-test-only", "stop")]:
            response.read.return_value = json.dumps({"model": model, "choices":
                [{"message": {"content": text}, "finish_reason": reason}]}).encode()
            with self.assertRaises(ValueError):
                gateway.complete(self.raw)

    def test_no_config_no_external_request(self):
        os.environ.pop("SAIG_API_KEY")
        self.assertFalse(gateway.configured())
        with self.assertRaises(ValueError):
            gateway.complete(self.raw)
        with self.assertRaises(ValueError):
            gateway.NoRedirect().redirect_request()
