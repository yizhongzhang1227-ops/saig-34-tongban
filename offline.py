"""中文短口令。依赖外置的 Vosk 0.3.44 macOS 库与小中文 0.22 模型。"""
import ctypes as c
import json
import os
from pathlib import Path

ROOT = Path(os.environ.get('TONGBAN_SPEECH', Path(__file__).parent/'models'))
lib = c.CDLL(str((ROOT/'vosk/libvosk.dyld').resolve()))
P, B, I, F = c.c_void_p, c.c_char_p, c.c_int, c.c_float

def api(name, result, *args):
    fn = getattr(lib, 'vosk_' + name)
    fn.restype, fn.argtypes = result, args
    return fn

api('set_log_level', None, I)(-1)
model = api('model_new', P, B)(os.fsencode(ROOT/'vosk-model-small-cn-0.22'))
if not model:
    raise RuntimeError('缺少或无法加载离线语音识别模型')
word = api('model_find_word', I, P, B)
new = api('recognizer_new_grm', P, P, F, B)
accept = api('recognizer_accept_waveform', I, P, B, I)
result = api('recognizer_final_result', B, P)
free = api('recognizer_free', None, P)

def tokens(text):
    parts = []
    while text:
        size = next((n for n in range(len(text), 0, -1)
                     if word(model, text[:n].encode()) >= 0), 1)
        parts.append(text[:size])
        text = text[size:]
    return ' '.join(parts)

COMMANDS = '我的班次 去培训 选择第一项 选择第二项 开始上岗 暂停计时 继续计时 结束上岗 确认结束 查看结算 打开大字 关闭大字 朗读本页 排班管理'.split()
# 让否定与近音词也能解码，再按完整白名单过滤，避免把「确认接收」误作「确认结束」。
REJECT = '不要 不想 不能 取消 算了 不 确认接收 确认接受 我不想 我要 离开'.split()
GRAMMAR = json.dumps([tokens(t) for t in COMMANDS + REJECT] + ['[unk]'], ensure_ascii=False).encode()

def recognize(pcm):
    """输入 16 kHz 单声道 s16le 裸字节，不落盘。"""
    if not isinstance(pcm, bytes) or not 3200 <= len(pcm) <= 32000*10 or len(pcm) % 2:
        raise ValueError('要求 0.1 至 10 秒，16 kHz 单声道有符号 16 位 PCM')
    rec = new(model, 16000, GRAMMAR)
    if not rec:
        raise RuntimeError('无法创建识别器')
    try:
        if accept(rec, pcm, len(pcm)) < 0:
            raise RuntimeError('无法识别')
        text = json.loads(result(rec)).get('text', '').replace(' ', '')
        return text if text in COMMANDS else ''
    finally:
        free(rec)
