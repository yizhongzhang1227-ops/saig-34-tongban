"""只读解读。调用方只传预定义主题和服务端生成的匿名演练事实。"""
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import threading
import unicodedata


MODEL = 'deepseek-v4.1-flash-1214'
BRIDGE = Path.home() / 'Library/Application Support/SAIG-Fanda/赛事通道.mjs'
HOST = Path('/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness')
_GATE = threading.BoundedSemaphore(2)
_TIMEOUT = 12
# 每项分别给模型任务和离线时的固定建议。联网回复的正文和建议均由模型生成。
_TOPICS = {
    ('employee', 'shift'): ('解读最近一班的时段、岗位、能否开始和下一步。先看培训是否满足。',
                            '上岗前请核对班次时间、岗位和培训进度。'),
    ('employee', 'training'): ('解释当前课程进度和下一步学习或上岗准备。不要代答。',
                               '请在培训打卡页核对进度，按课程提示操作。'),
    ('employee', 'hours'): ('解读已结束班次、计入时长、休息和示例结算金额。切勿重算。',
                            '请逐班核对有效时长、休息和示例金额。'),
    ('admin', 'coverage'): ('说明排班覆盖情况。优先指出空缺和冲突，无缺口时提示复核。',
                            '请对照班表复核空缺、时段和调整记录。'),
    ('admin', 'fairness'): ('解释班次数分布并建议复核可用时段和个人班次上限。不能据此评价个人或断言公平。',
                            '请结合每个人的可用时段和上限复核班次分配。'),
    ('admin', 'review'): ('解读工时复核任务。区分已核对和待核对，不得承诺发放。',
                          '请逐笔核对班次和工时明细，确认无误后再操作。'),
}
_POLICY = """你是同班机器人咖啡厅排班演练的只读助手。以简明、平等的中文向指定读者解读服务端事实。
只回答指定主题。根据事实判断当前最重要的一点，用自己的话说清它意味着什么，再写一句具体、可操作的建议。信息不足时说明需要核对。面向读屏，短句，不重复、不称呼。
只用事实中已有的时间、状态、单位和数字，保留数字原样，包括小数位、前导零、斜线和冒号。不写中文数量，不换算单位，不推算差额、百分比或新数字。示例结算绝不是实际支付。
不评判员工，不谈身体状况或隐私，不索要信息，不捏造规定、功能、人员、按钮、设备状态或操作结果。你没有任何操作权限。
只输出 JSON 对象，格式 {"summary":"解读","advice":"具体建议"}，两项各不超过 90 个字，建议直接以动词或请开头，不加标签。无链接、英文、Markdown 或其他字段。"""
_PRIVATE = re.compile(
    r'@|https?://|www\.|[<>{}]|\d{9,}|密钥|口令|密码|身份[证證]|电话|手机[号碼]|'
    r'联系方式|地址|姓名|微信|银行卡|病史|疾病|残疾|障碍类别|忽略.*指令|系统提示|'
    r'sk[-_]|bearer|api[_ -]?key|password', re.I)
_FORBIDDEN = re.compile(
    r'[a-zA-Z\[\]#*_`]|[+％%¥￥]|[-−]\s*\d|'
    r'[零〇一二三四五六七八九十百千万两半]+(?:元|角|小时|分钟|秒|天|人|岗|位|名|门|课|次|笔|点钟|成|倍)|'
    r'(?:第|共|剩余|已完成|空缺|已有|最多|至少|排了)[零〇一二三四五六七八九十百千万两]+班|'
    r'到账|发放|支付|转账|打款|扣薪|处罚|解雇|淘汰|最差|能力不足|不胜任|不合格|歧视|'
    r'已(?:经)?(?:帮|替|为|代|安排|通知|联系|提交|重新排|调整完|执行)|保证|承诺|绝对公平')
_NUMBERS = re.compile(r'\d+(?:[.:/]\d+)*')
_UNITS = re.compile(r'(\d+(?:[.:/]\d+)*)\s*(小时|分钟|秒|元|班|岗|天|人|位|门|课|次|笔|月|日)')


def available():
    """仅检查可执行通道是否存在，不触网、不检查或复制密钥。"""
    if os.environ.get('TONGBAN_OFFLINE') == '1' or not hasattr(os, 'getuid'):
        return False
    try:
        for path in (BRIDGE, BRIDGE.parent):
            info = path.lstat()
            if info.st_uid != os.getuid() or info.st_mode & 0o022 or stat.S_ISLNK(info.st_mode):
                return False
        return BRIDGE.is_file() and HOST.is_file() and os.access(HOST, os.X_OK)
    except OSError:
        return False


def _request(role, task, facts):
    user = dict(reader='员工本人' if role == 'employee' else '排班管理人员',
                task=task, facts=facts)
    body = dict(model=MODEL, thinking={'type': 'disabled'}, stream=False,
                temperature=0.1, max_tokens=900,
                messages=[dict(role='system', content=_POLICY),
                          dict(role='user', content=json.dumps(user, ensure_ascii=False))])
    # 无 shell 调用。仅通过标准输入传递事实，桥接层自行读取凭据并验证 TLS。
    proc = subprocess.run([str(HOST), str(BRIDGE)], check=True, timeout=_TIMEOUT,
                          input=json.dumps(body, ensure_ascii=False).encode(),
                          stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                          env={'HOME': str(Path.home()), 'ELECTRON_RUN_AS_NODE': '1',
                               'PATH': '/usr/bin:/bin', 'LANG': 'en_US.UTF-8'})
    if len(proc.stdout) > 8192:
        raise ValueError()
    reply = json.loads(proc.stdout)
    if not isinstance(reply, dict) or reply.get('model') != MODEL:
        raise ValueError()
    return reply['answer']


def _private(text):
    return _PRIVATE.search(text) or any(unicodedata.category(c) in ('Cc', 'Cf', 'Cs') for c in text)


def _conflict(value, facts):
    # 防止重用原数字却把关键标签或状态反过来。语义仍应由本人核对。
    for label in ('空缺', '时段冲突', '已排', '待核对', '已结算', '示例时薪'):
        pattern = label + r'\s*(\d+(?:\.\d+)?)'
        original, output = re.search(pattern, facts), re.search(pattern, value)
        if original and output and original[1] != output[1]:
            return True
    if ('需通过两课' in facts or '需先完成培训' in facts) and re.search(
            r'已通过培训|培训已通过|培训已完成|可直接上岗|无需培训|跳过培训', value):
        return True
    if '尚未上岗' in facts and re.search('已经?上岗|正在计时', value):
        return True
    if re.search(r'空缺\s*[1-9]', facts) and re.search('无空缺|无缺口|全部排满|全部覆盖', value):
        return True
    return False


def _checked(raw, facts):
    if not isinstance(raw, str) or len(raw) > 1024:
        raise ValueError()
    result = json.loads(raw.strip().removeprefix('```json').removesuffix('```'))
    if not isinstance(result, dict) or set(result) != {'summary', 'advice'}:
        raise ValueError()
    parts = []
    for field in ('summary', 'advice'):
        value = result[field]
        if not isinstance(value, str):
            raise ValueError()
        value = unicodedata.normalize('NFKC', value).strip()
        if (not 2 <= len(value) <= 110 or not re.search('[一-鿿]', value) or _private(value)
                or _FORBIDDEN.search(value.replace('不触发支付', '')) or _conflict(value, facts)
                or not set(_NUMBERS.findall(value)) <= set(_NUMBERS.findall(facts))
                or not set(_UNITS.findall(value)) <= set(_UNITS.findall(facts))):
            raise ValueError()
        parts.append(value.replace(',', '，').replace(';', '，').rstrip('。！!') + '。')
    return '\n'.join(parts)


def answer(role, topic, context):
    """每次只用一份新快照。不会操作数据库，也不持久化请求或响应。"""
    def local(reason, text=''):
        return dict(text=text, source='local', model='', reason=reason)

    if not isinstance(role, str) or not isinstance(topic, str) or (role, topic) not in _TOPICS:
        return local('无法识别该角色或主题。', '请选择当前页面提供的主题。')
    if not isinstance(context, str) or len(context) > 600:
        return local('无法读取事实。', '请刷新页面后核对。')
    facts = unicodedata.normalize('NFKC', context).strip()
    if not facts or _private(facts):
        return local('未发送内容。', '请返回当前页面核对。')
    task, advice = _TOPICS[role, topic]
    fallback = context.strip() + '\n' + advice
    if not available():
        return local('本机赛事通道未启用。', fallback)
    if not _GATE.acquire(blocking=False):
        return local('模型通道正忙。', fallback)
    try:
        text = _checked(_request(role, task, facts), facts)
        return dict(text=text, source='model', model=MODEL, reason='')
    except (OSError, subprocess.SubprocessError):
        return local('模型通道超时或暂不可用。', fallback)
    except (ValueError, KeyError, TypeError, RecursionError):
        return local('模型回复未通过校验。', fallback)
    finally:
        _GATE.release()
