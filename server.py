"""Desktop loopback and independently paired LAN endpoint."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer as _HTTPServer
import json
import mimetypes
import os
from pathlib import Path
import threading
from urllib.parse import urlsplit, parse_qs
import webbrowser
import advisor
import insights
import mobile
import pairing
import service

ROOT = Path(__file__).resolve().parent
VERSION = '1.2.0'
quota = insights.Quota()
recognize = None
if os.environ.get('TONGBAN_SPEECH') or (ROOT/'models/vosk/libvosk.dyld').is_file():
    try:
        from offline import recognize
    except (OSError, RuntimeError, AttributeError):
        print('本机语音模块未能启动。可改用浏览器语音或键入指令。')

class ThreadingHTTPServer(_HTTPServer):
    # A cold browser opens several asset connections at once on each origin.
    request_queue_size=64

class App(BaseHTTPRequestHandler):
    timeout = 12
    phone = False
    def log_message(self,*args):
        pass

    def send(self,code,data,kind='application/json'):
        if isinstance(data,dict):
            data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header('Content-Length',str(len(data)))
        self.send_header('Content-Type',kind+'; charset=utf-8')
        self.send_header('X-Content-Type-Options','nosniff')
        self.send_header('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; style-src 'self' 'unsafe-inline'")
        self.send_header('Cache-Control','no-store')
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('Permissions-Policy','microphone=(), camera=(), geolocation=()' if self.phone else 'microphone=(self), camera=(), geolocation=()')
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        try:
            return self.handle_request()
        except PermissionError:
            self.send(403,dict(error='当前入口没有此权限。'))
        except service.Conflict as e:
            self.send(409,dict(error=str(e)))
        except (ValueError,RecursionError,TypeError):
            self.send(400,dict(error='操作无效，请检查所选项目。'))
        except (BrokenPipeError,ConnectionResetError,TimeoutError):
            pass
        except Exception:
            self.send(500,dict(error='未能完成操作，请重新打开页面核对。'))
    do_POST=do_GET

    def handle_request(self):
        host=self.headers.get('Host','')
        ip,port=self.server.server_address
        peer=self.client_address[0]
        hosts=[f'{ip}:{port}']
        if self.phone:
            if not pairing.allowed_client(peer,ip):
                raise PermissionError()
        else:
            hosts.append(f'localhost:{port}')
        if host not in hosts or self.headers.get('Origin','http://'+host)!='http://'+host:
            raise PermissionError()
        url=urlsplit(self.path)
        route=url.path
        room=parse_qs(url.query).get('room',['demo'])[0]
        body=None
        if self.command=='POST':
            if self.headers.get('X-Tongban')!='34':
                raise PermissionError()
            n=int(self.headers.get('Content-Length','-1'))
            if route=='/api/speech' and not self.phone:
                if not recognize or not 3200<=n<=320000:
                    return self.send(400,dict(error='请检查离线语音模块或录音时长。'))
                return self.send(200,dict(text=recognize(self.rfile.read(n))))
            if not 0<n<=4096:
                raise ValueError()
            body=json.loads(self.rfile.read(n))
            if not isinstance(body,dict):
                raise ValueError()
        if not route.startswith('/api/'):
            if body is not None:
                raise PermissionError()
            if route=='/' or (not self.phone and route=='/admin'):
                route='/index.html'
            if self.phone and route in ('/admin','/admin.js','/qr.js'):
                raise PermissionError()
            file=ROOT/'web'/route[1:]
            if file.parent==ROOT/'web' and file.is_file() and file.suffix in ('.js','.css','.html','.svg'):
                data=file.read_bytes()
                if self.phone and route=='/index.html':
                    data=data.replace(b'<html ',b'<html data-phone="true" ')
                    data=data.replace(b'<script defer src="/admin.js"></script>',b'').replace(b'<script defer src="/qr.js"></script>',b'')
                return self.send(200,data,mimetypes.guess_type(str(file))[0])
            return self.send(404,dict(error='未找到页面。'))

        token=self.headers.get('X-Device','')
        uid=None
        if self.phone:
            if route=='/api/pair' and body is not None:
                try:
                    with mobile.gate:
                        ticket=mobile.store.redeem(body.get('code'),peer)
                        _,account=mobile.store.auth(ticket)
                    return self.send(200,dict(token=ticket,room=account))
                except ValueError as e:
                    return self.send(400,dict(error=str(e)))
            auth=mobile.store.auth(token)
            if not auth:
                return self.send(401,dict(error='请重新配对。'))
            uid,bound=auth
            if route=='/api/logout' and body is not None:
                mobile.store.logout(token)
                return self.send(200,dict(ok=True))
            if room!=bound or route not in ('/api/state','/api/guide'):
                raise PermissionError()
        else:
            address=getattr(self.server,'mobile_url','')
            if route=='/api/health':
                return self.send(200,dict(name='tongban34',version=VERSION,offline=bool(recognize),
                                          phone=address,assistant=advisor.available()))
            if route=='/api/devices':
                info=dict(url=address)
                with mobile.gate:
                    if body is not None:
                        if body.get('action')=='issue' and address:
                            info['code']=mobile.store.issue(body.get('id'),room)
                        elif body.get('action')=='revoke':
                            mobile.store.revoke()
                        else:
                            raise ValueError()
                    info.update(mobile.store.status())
                return self.send(200,info)

        if route=='/api/guide' and body is not None:
            return self.guide(room,uid,token,body)
        if route=='/api/state':
            with mobile.gate:
                if self.phone:
                    if mobile.store.auth(token)!=(uid,room):
                        return self.send(401,dict(error='配对已过期。'))
                    if body is not None:
                        mobile.restrict(body,uid)
                try:
                    data=service.request(room,body,phone=self.phone)
                except service.Conflict:
                    raise
                except ValueError as e:
                    return self.send(400,dict(error=str(e)))
                if self.phone:
                    data=mobile.view(data,uid)
                elif body and body.get('action') in ('reset','next'):
                    mobile.store.revoke()
            return self.send(200,dict(**data,version=VERSION,offline=bool(recognize) and not self.phone,
                                      assistant=advisor.available()))
        return self.send(404,dict(error='未找到接口。'))

    def guide(self,room,uid,token,body):
        if set(body)!={'role','id','topic','rev','send'} or type(body.get('send')) is not bool:
            raise ValueError()
        role,pid,topic=body['role'],body['id'],body['topic']
        if self.phone and (uid!=pid or role!='employee'):
            raise PermissionError()
        s=service.request(room)
        if s['rev']!=body['rev']:
            raise service.Conflict('记录刚刚有变化，请关闭助手并刷新后再问。')
        facts=insights.summary(s,pid,role,topic)
        reply={'facts':facts,'ready':advisor.available(),'version':s['rev']}
        if body['send']:
            if not quota.take(token if self.phone else 'desktop'):
                return self.send(429,dict(error='请求太频繁，请稍后再试。本地数据仍可查看。'))
            reply.update(advisor.answer(role,topic,facts))
        if self.phone and mobile.store.auth(token)!=(uid,room):
            return self.send(401,dict(error='配对已过期。'))
        return self.send(200,reply)

class Handset(App):
    phone=True

def start_mobile(app,port):
    if not port:
        return
    ip=pairing.lan_ip()
    if not ip:
        print('未找到受支持的私网网卡，保留本机模式。')
        return
    try:
        lan=ThreadingHTTPServer((ip,port),Handset)
    except OSError:
        print('手机端口不可用，保留本机模式。')
        return
    app.mobile_url=f'http://{ip}:{port}/'
    threading.Thread(target=lan.serve_forever,daemon=True).start()
    print('手机配对入口  '+app.mobile_url,flush=True)
    return lan

def run():
    parser=argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=18334)
    parser.add_argument('--phone-port',type=int,help='默认 18344，传 0 关闭局域网。')
    parser.add_argument('--open',action='store_true')
    opt=parser.parse_args()
    url='http://127.0.0.1:'+str(opt.port)
    service.setup()
    try:
        app=ThreadingHTTPServer(('127.0.0.1',opt.port),App)
    except OSError:
        import urllib.request
        try:
            with urllib.request.urlopen(url+'/api/health',timeout=2) as response:
                running=json.load(response)
            if opt.open and running.get('name')=='tongban34' and running.get('version')==VERSION:
                webbrowser.open(url)
                print('已打开正在运行的同班。')
                return
        except Exception:
            pass
        raise SystemExit('端口已被使用。请使用 python3 server.py --open --port 19334 --phone-port 19344')
    pn=opt.phone_port if opt.phone_port is not None else (18344 if opt.port==18334 else 0)
    lan=start_mobile(app,pn)
    if opt.open:
        threading.Timer(.35,webbrowser.open,args=(url,)).start()
    print('同班 '+VERSION+'  '+url+'   Ctrl+C 停止',flush=True)
    try:
        app.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        if lan:
            lan.shutdown()
            lan.server_close()
        app.server_close()

if __name__=='__main__':
    run()
