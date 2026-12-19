"""仅 macOS。用本地合成音回归可选的中文离线指令，不开麦、不外放、不联网。"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import subprocess
import sys
import tempfile
import wave

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from offline import COMMANDS, recognize

NEGATIVES = ('不要确认结束 我不想结束上岗 不要暂停计时 请不要打开大字 我不去培训 取消确认结束 '
             '我想下班 暂时停止 开始计时 确认接收 查看收益 帮我结算 点击第一项 继续上岗 '
             '我要培训 今天的班次 天气不错 要喝点什么 今天天气怎么样 你好 设置闹钟').split()

def synth(text, voice):
    with tempfile.TemporaryDirectory() as temp:
        source, out = (str(Path(temp) / name) for name in ('sample.aiff', 'sample.wav'))
        subprocess.run(['say', '-v', voice, '-o', source, text], check=True)
        subprocess.run(['afconvert', '-f', 'WAVE', '-d', 'LEI16@16000', '-c', '1', source, out], check=True)
        with wave.open(out, 'rb') as audio:
            assert (audio.getframerate(), audio.getsampwidth(), audio.getnchannels()) == (16000, 2, 1)
            return audio.readframes(audio.getnframes())

def main():
    for voice in ['Tingting', 'Eddy (中文（中国大陆）)']:
        chunks = [bytes(12000) + synth(command, voice) + bytes(22000) for command in COMMANDS]
        with ThreadPoolExecutor(max_workers=3) as pool:
            results = list(pool.map(recognize, chunks))
        misses = [(a, b) for a, b in zip(COMMANDS, results) if a != b]
        print(voice, len(COMMANDS)-len(misses), '/', len(COMMANDS), '准确')
        assert not misses, misses
    false_actions = [(t, r) for t in NEGATIVES if (r := recognize(synth(t, 'Tingting')))]
    assert not false_actions, false_actions
    assert not recognize(bytes(32000))
    print(len(NEGATIVES), '条非指令及 1 条静音全部拒绝')
    for invalid in [b'abc', bytes(3201), bytes(320002), None]:
        try:
            recognize(invalid)
        except ValueError:
            continue
        raise AssertionError('未拒绝非法输入')
    print('4 类异常输入均按预期拒绝')

if __name__ == '__main__':
    main()
