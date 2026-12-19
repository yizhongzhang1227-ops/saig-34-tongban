"""Time accounting. All times are milliseconds on one server clock, money is in fen."""
import datetime as dt

CST = dt.timezone(dt.timedelta(hours=8))
HOUR = 3_600_000
RATE = 3600

def midnight(now):
    return int(dt.datetime.fromtimestamp(now/1000, CST).replace(
        hour=0, minute=0, second=0, microsecond=0).timestamp()) * 1000

def bounds(base, post):
    day, slot = divmod(post//2, 5)
    start = base + (24*day + 9 + slot*2)*HOUR
    return start, start+2*HOUR

def require(ok, message):
    if not ok:
        raise ValueError(message)

def find_active(state, person):
    return next((r for r in state['logs'] if r['id']==person and r['end'] is None), None)

def begin(state, person, post, now):
    require(type(post) is int and 0<=post<70 and state['plan'][post]==person, '请先查看自己的班次。')
    require(len(state['staff'][person-1]['passed'])==2, '请先完成两课培训。')
    start, stop = bounds(state['base'], post)
    require(start<=now<stop, '当前时间不在这个班次内。')
    require(not find_active(state,person), '已有进行中的班次。')
    require(not any(r['post']==post for r in state['logs']), '这个岗位已打卡，不能重复计时。')
    state['logs'].append(dict(id=person, post=post, start=now, end=None, until=stop,
                              spans=[[now, None]], cents=None, worked=None, approved=None))

def change(row, action, now):
    require(row and row['end'] is None, '暂无进行中的班次。')
    now = min(row['until'], now)
    a, b = row['spans'][-1]
    require(now >= (a if b is None else b), '时钟异常，请核对电脑时间。')
    if action=='resume':
        require(b is not None and now<row['until'], '当前不能继续计时。')
        row['spans'].append([now, None])
        return
    if b is None:
        row['spans'][-1][-1] = now
    else:
        require(action=='finish', '当前已经暂停。')
    if action=='finish':
        row['end'] = now
        row['worked'] = sum(end-start for start,end in row['spans'])
        row['cents'] = (row['worked']*RATE + HOUR//2)//HOUR

def close_due(state, now):
    closed=[]
    for r in state['logs']:
        if r['end'] is None and now>=r['until']:
            change(r,'finish',now)
            r['auto']=True
            closed.append(r)
    return closed
