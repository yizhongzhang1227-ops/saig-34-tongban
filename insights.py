"""Generate a bounded, name-free description from a committed snapshot."""
from clockwork import bounds, CST
from datetime import datetime
import threading
import time

TOPICS={'employee':('shift','training','hours'), 'admin':('coverage','fairness','review')}

def summary(s, uid, role, topic):
    if role not in TOPICS or topic not in TOPICS[role]:
        raise ValueError('请在当前视角选择问题。')
    if type(uid) is not int or uid<1 or uid>20:
        raise ValueError('员工编号无效。')
    if role=='admin':
        plans=s['plan']
        counts=[plans.count(i) for i in range(1,21)]
        if topic=='coverage':
            missing=plans.count(None)
            extra=''
            if missing:
                post=plans.index(None)
                duty='咖啡出品' if post%2 else '迎宾接待'
                extra=f'首个空缺是第 {post//10+1} 天 {9+(post//2%5)*2:02}:00 的{duty}。'
            return (f'7 天共 70 岗，已排 {70-missing} 岗，空缺 {missing} 岗。'
                    +extra+f'时段冲突 0 岗。最近一次排班变动 {len(s.get("delta",[]))} 岗。'
                    '无人可接时保留空岗，不能超出个人可用时段。')
        if topic=='fairness':
            histogram='，'.join(f'{counts.count(n)} 人各 {n} 班' for n in sorted(set(counts)))
            return (f'全店 20 人，至少 {min(counts)} 班，最多 {max(counts)} 班。'
                    f'班次分布为{histogram}。每人每天最多 1 班，受个人上限与可用时段约束。'
                    '先尽量覆盖，再均衡班数，尽量少改旧班。')
        done=[r for r in s['logs'] if r['end'] is not None]
        return (f'已结束 {len(done)} 班，待核对 {sum(r["approved"] is None for r in done)} 笔，'
                f'尚未结束 {len(s["logs"])-len(done)} 班。'
                '每班先合计有效工作区间，剔除休息，再四舍五入到分。复核只记录状态，不触发支付。')
    n=len(s['staff'][uid-1]['passed'])
    passed=f'已完成 {n}/2 课，'+('培训已通过。' if n==2 else '需通过两课后才能上岗。')
    if topic=='training':
        return passed+('画面卡住要暂停操作并联系现场伙伴，双方确认后恢复。'
              '离岗前先交接并暂停计时，回来后继续，班末自动停止。')
    logs=[r for r in s['logs'] if r['id']==uid]
    done=[r for r in logs if r['end'] is not None]
    if topic=='hours':
        work=sum(r['worked'] for r in done)
        rest=sum(r['end']-r['start']-r['worked'] for r in done)
        cents=sum(r['cents'] for r in done)
        return (f'本周已结束 {len(done)} 班，计入 {work/1000:.3f} 秒，扣除休息 {rest/1000:.3f} 秒。'
                f'示例时薪 36 元，逐班四舍五入到分。已结算 {cents/100:.2f} 元。'
                '进行中的班次暂不计入。')
    assigned=[i for i,v in enumerate(s['plan']) if v==uid]
    next_up=next((i for i in assigned if bounds(s['base'],i)[1]>s['now']
                  and not any(r['post']==i for r in done)),None)
    line=f'本周共 {len(assigned)} 班。'
    if next_up is None:
        return line+'暂无待上班次，可在工作台更新可用时段。'+passed
    a,b=bounds(s['base'],next_up)
    status='班次尚未开始' if s['now']<a else '已到班次时间，尚未上岗'
    for r in logs:
        if r['end'] is None:
            status='正在计时' if r['spans'][-1][1] is None else '已暂停计时'
    duty='咖啡出品' if next_up%2 else '迎宾接待'
    return (line+datetime.fromtimestamp(a/1000,CST).strftime('最近的待完成班次为 %m月%d日 %H:%M 至 ')
            +datetime.fromtimestamp(b/1000,CST).strftime('%H:%M')+f'，{duty}。{status}。'+passed)

class Quota:
    """A bounded sliding window for the shared model bridge, separate from pairing."""
    def __init__(self):
        self.calls=[]
        self.lock=threading.Lock()

    def take(self, device):
        with self.lock:
            now=time.monotonic()
            self.calls=[(d,t) for d,t in self.calls if t>now-60]
            if len(self.calls)>=24 or sum(d==device for d,t in self.calls)>=8:
                return False
            self.calls.append((device,now))
            return True
