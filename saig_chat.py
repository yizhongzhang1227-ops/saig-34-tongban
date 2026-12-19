"""Server-side SAIG text adapter. A request contains only app-approved text fields."""
import json
import os
import urllib.request

MODEL = "deepseek-v4.1-flash-1214"
URL = "https://llm.markyin.com/v1/chat/completions"


def configured():
    return bool(os.environ.get("SAIG_API_KEY", "").strip())


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError("unexpected gateway redirect")


def complete(raw, timeout=12):
    key = os.environ.get("SAIG_API_KEY", "").strip()
    data = json.loads(raw)
    if not key or data.get("model") != MODEL or not isinstance(data.get("messages"), list):
        raise ValueError("invalid model request")
    request = urllib.request.Request(URL, data=raw, headers={
        "Content-Type": "application/json", "Authorization": "Bearer " + key
    })
    with urllib.request.build_opener(NoRedirect()).open(request, timeout=timeout) as response:
        result = json.loads(response.read(131072))
    if result.get("model") != MODEL:
        raise ValueError("unexpected model")
    choice = result["choices"][0]
    answer = choice["message"]["content"]
    if choice.get("finish_reason") != "stop" or not isinstance(answer, str) or not answer.strip() or key in answer:
        raise ValueError("invalid response")
    return answer
