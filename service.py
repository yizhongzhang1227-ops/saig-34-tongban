"""同班 | single-machine edition. Each mutation and its revision commit together."""
import json
import sqlite3
import time
from pathlib import Path
import os
import planner
from clockwork import HOUR, midnight, require, begin, find_active, change, close_due, bounds

DB = Path(os.environ.get('TONGBAN_DB',Path(__file__).parent/'data'/'tongban.sqlite3'))
LABELS = dict(train='培训打卡',schedule='自动排班',start='上岗',pause='暂停',resume='继续',
              finish='下岗结算',approve='核对通过',jump='切换演练班次',advance='演练快进',
              reset='新建演练',next='新周期')

def fresh(wall, room, staff=None):
    base=midnight(wall)
    if staff is None:
        staff=planner.seed()
        for p in staff:
            p.update(passed=[])
    return dict(base=base, offset=(base+9*HOUR-wall if room=='demo' else 0),
                staff=staff, plan=list(planner.plan(staff).values()), logs=[], events=[])

def event(s, name, now, person=None, post=None, channel="system"):
    s['events'].insert(0,dict(name=name, at=now, id=person, post=post, channel=channel))
    del s['events'][150:]

def locks(s, now):
    done={r['post'] for r in s['logs']}
    return {i:v for i,v in enumerate(s['plan']) if i in done or bounds(s['base'],i)[1]<=now}

def validate(s):
    people=s['staff']
    days=set()
    checked=0
    for i,pid in enumerate(s['plan']):
        if pid is None:
            continue
        require(i//2 in people[pid-1]['available'], '发现时段冲突。')
        require((pid,i//10) not in days, '发现同日重复。')
        days.add((pid,i//10))
        require(s['plan'].count(pid)<=people[pid-1]['limit'],'超出个人上限。')
        checked+=1
    return checked

def mutate(s, room, body, wall, channel="desktop"):
    now=wall+s['offset']
    name=body.get('action')
    require(isinstance(name,str) and name in LABELS,'操作不可用。')
    pid=body.get('id')
    require(type(pid) is int and 1<=pid<=20,'请从虚构名单中选择。')
    person=s['staff'][pid-1]
    post=body.get('post')
    active=find_active(s,pid)
    if name in ['start','jump','approve']:
        require(type(post) is int and 0<=post<70 and s['plan'][post]==pid,'班次有变化，请重新选择。')
    else:
        post=None
    if name=='train':
        i=body.get('lesson')
        require(type(i) is int and i==len(person['passed']) and i<2, '请按顺序完成培训，已通过的课程无需重复。')
        answer=body.get('answer')
        require(type(answer) is int and answer==[1,0][i], ['先暂停设备并联系现场伙伴，再确认是否可以恢复。请再试一次。','休息前暂停计时，回来后再继续。请再试一次。'][i])
        person['passed'].append(now)
    elif name=='schedule':
        who=body.get('who')
        if who is not None:
            require(type(who) is int and 1<=who<=20, '请重新选择员工。')
            a,m=body.get('available'),body.get('limit')
            require(isinstance(a,list) and len(a)<=35 and all(type(x) is int and 0<=x<35 for x in a) and len(set(a))==len(a),'时段无效。')
            require(type(m) is int and 0<=m<=7,'接班上限应为 0 到 7 班。')
            s['staff'][who-1].update(available=sorted(a),limit=m)
        old=s['plan']
        s['plan']=list(planner.plan(s['staff'],locks(s,now),dict(enumerate(old))).values())
        s['delta']=[[i,v,s['plan'][i]] for i,v in enumerate(old) if v!=s['plan'][i]]
        pid=who
    elif name=='start':
        begin(s,pid,post,now)
    elif name in ['pause','resume','finish']:
        change(active,name,now)
        post=active['post']
    elif name=='approve':
        r=next((x for x in s['logs'] if x['post']==post),None)
        require(r and r['end'] and not r['approved'],'仅可核对未确认的已结束工时。')
        r['approved']=now
    elif name=='next':
        require(now>=s['base']+7*24*HOUR, '本周期还没有结束。')
        new=fresh(wall,room,s['staff'])
        s.clear()
        s.update(new)
        now=wall+s['offset']
        pid=None
    else:
        require(room=='demo','系统时钟下不能模拟时间。')
        running=[r for r in s['logs'] if r['end'] is None]
        if name=='advance':
            require(active,'请先上岗。')
            s['offset']+=min(15*60000,active['until']-now)
            post=active['post']
        else:
            require(not running,'请先结束所有进行中的班次。')
            if name=='reset':
                s.clear()
                s.update(fresh(wall,room))
                pid=None
            else:
                require(not any(r['post']==post for r in s['logs']),'请选择未完成的班次。')
                s['offset']=bounds(s['base'],post)[0]-wall
        now=wall+s['offset']
    event(s,LABELS[name],now,pid,post,channel)
    validate(s)

def expire(s,now):
    rows=close_due(s,now)
    for r in rows:
        event(s,'到点下岗',r['end'],r['id'],r['post'])
    return bool(rows)

def setup():
    DB.parent.mkdir(exist_ok=True,parents=True)
    with sqlite3.connect(DB) as c:
        c.execute("CREATE TABLE IF NOT EXISTS snapshots(room TEXT, rev INTEGER, wall INTEGER, data TEXT, PRIMARY KEY(room, rev))")

class Conflict(ValueError):
    pass

def request(room, body=None, at=None, *, phone=False):
    require(room in ('demo','system'),'无效时钟。')
    c=sqlite3.connect(DB, timeout=5)
    try:
        c.execute('BEGIN IMMEDIATE')
        wall=time.time_ns()//1_000_000 if at is None else at
        row=c.execute('SELECT rev,data FROM snapshots WHERE room=? ORDER BY rev DESC LIMIT 1',(room,)).fetchone()
        rev,s=(row[0],json.loads(row[1])) if row else (0,fresh(wall,room))
        changed=expire(s,wall+s['offset']) or not row
        if body is not None:
            require(isinstance(body,dict),'请求格式不正确。')
            if rev!=body.get('rev'):
                raise Conflict('另一页已更新，已刷新，请核对后再操作。')
            mutate(s,room,body,wall,"mobile" if phone else "desktop")
            expire(s,wall+s['offset'])
            changed=True
        if changed:
            rev+=1
            c.execute('INSERT INTO snapshots VALUES(?,?,?,?)',(room,rev,wall,json.dumps(s,ensure_ascii=False,separators=(',',':'))))
        c.commit()
        return dict(**s, rev=rev, now=wall+s['offset'],room=room,
                    locked=list(locks(s,wall+s['offset'])), verified=validate(s))
    finally:
        c.close()
