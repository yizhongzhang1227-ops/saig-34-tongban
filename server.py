"""Local only, one origin. No credential, payment or robot control endpoints."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
import os
from pathlib import Path
import threading
from urllib.parse import urlsplit, parse_qs
import webbrowser
import service

ROOT=Path(__file__).resolve().parent
VERSION='1.0.0'
recognize=None
if os.environ.get('TONGBAN_SPEECH') or (ROOT/'models/vosk/libvosk.dyld').is_file():
    try:
        from offline import recognize
    except (OSError, RuntimeError, AttributeError):
        print('本机语音模块未能启动。可改用浏览器语音或键入指令。')

class App(BaseHTTPRequestHandler):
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
        self.send_header('Permissions-Policy','microphone=(self), camera=(), geolocation=()')
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        try:
            host=self.headers.get('Host','')
            port=self.server.server_port
            if host not in [f'127.0.0.1:{port}',f'localhost:{port}']:
                return self.send(403,dict(error='请使用本机地址。'))
            url=urlsplit(self.path)
            route=url.path
            room=parse_qs(url.query).get('room',['demo'])[0]
            body=None
            if self.command=='POST':
                if (self.headers.get('Origin','http://'+host)!='http://'+host or
                        self.headers.get('X-Tongban')!='34'):
                    return self.send(403,dict(error='请从同班页面操作。'))
                n=int(self.headers.get('Content-Length','-1'))
                if route=='/api/speech':
                    if not recognize or not 3200<=n<=320000:
                        return self.send(400,dict(error='请检查离线语音模块或录音时长。'))
                    return self.send(200,dict(text=recognize(self.rfile.read(n))))
                if route!='/api/state' or not 0<n<=4096:
                    return self.send(400,dict(error='无效操作。'))
                body=json.loads(self.rfile.read(n))
                if not isinstance(body,dict):
                    raise ValueError('操作格式不正确。')
            if route=='/api/state':
                data=service.request(room,body)
                return self.send(200,dict(**data,version=VERSION,offline=bool(recognize)))
            if route=='/api/health':
                return self.send(200,dict(name='tongban34',version=VERSION,offline=bool(recognize)))
            if route in ('/','/admin'):
                route='/index.html'
            file=ROOT/'web'/route[1:]
            if file.parent==ROOT/'web' and file.is_file() and file.suffix in ('.js','.css','.html','.svg'):
                return self.send(200,file.read_bytes(),mimetypes.guess_type(str(file))[0])
            self.send(404,dict(error='未找到页面。'))
        except service.Conflict as e:
            self.send(409,dict(error=str(e)))
        except (ValueError,RecursionError) as e:
            self.send(400,dict(error=str(e)))
        except (BrokenPipeError,ConnectionResetError):
            pass
        except Exception:
            self.send(500,dict(error='未能完成操作，请重新打开页面核对。'))
    do_POST=do_GET

def run():
    parser=argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=18334)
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
                print('已打开本机正在运行的同班。如需运行另一份，请更换端口。')
                return
        except Exception:
            pass
        raise SystemExit('端口已被使用。请使用 python3 server.py --open --port 19334')
    if opt.open:
        threading.Timer(.35,webbrowser.open,args=(url,)).start()
    print('同班 '+VERSION+'  '+url+'   Ctrl+C 停止',flush=True)
    try:
        app.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        app.server_close()

if __name__=='__main__':
    run()
