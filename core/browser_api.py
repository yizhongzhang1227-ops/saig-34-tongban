"""Local worker adapter. SQLite uses a browser filesystem, no server account."""
import service,insights
from urllib.parse import urlsplit,parse_qs
service.setup()
def dispatch(msg):
    u = urlsplit(msg['url'])
    data=msg['body']
    room=parse_qs(u.query).get('room',['demo'])[0]
    if u.path=='/api/devices':return {'url':''}
    if u.path=='/api/state':
        return dict(**service.request(room,data),version='1.2.0',offline=False,assistant=False)
    if u.path=='/api/guide':
        s=service.request(room)
        if data['rev']!=s['rev']:raise service.Conflict('排班已更新，请刷新后重试。')
        return dict(facts=insights.summary(s,data['id'],data['role'],data['topic']),ready=False,version=s['rev'])
    raise ValueError('此功能请在桌面版使用。')

import json
def request(raw):
    try:
        payload=dispatch(json.loads(raw))
        res=200,payload
    except (ValueError,TypeError,KeyError) as err:
        code=409 if type(err).__name__=='Conflict' or str(err)=='conflict' else 400
        res=code,dict(error=str(err))
    return json.dumps(res,ensure_ascii=False,allow_nan=False)
