"""同班手机配对。进程内一次性口令和短期会话，不写日志或数据库。"""
from collections import deque
from ipaddress import IPv4Address, IPv4Network
import re
import secrets
import subprocess
import sys
from threading import Lock
import time


class Pairing:
    CODE_TTL = 300
    SESSION_TTL = 7200

    def __init__(self):
        self._lock = Lock()
        self._pending = None
        self._sessions = {}
        self._failed = deque()

    def _prune(self):
        now = time.monotonic()
        if self._pending and self._pending[1] <= now:
            self._pending = None
        self._sessions = {k: v for k, v in self._sessions.items() if v[1] > now}
        while self._failed and self._failed[0][0] <= now - 60:
            self._failed.popleft()
        return now

    def issue(self, uid, room):
        if type(uid) is not int or not 1 <= uid <= 20 or room not in ('demo', 'system'):
            raise ValueError('请选择虚构员工和账本。')
        with self._lock:
            now = self._prune()
            # 换发时排除仍有效的旧码。允许以 0 开头，全程作为字符串。
            old = int(self._pending[0]) if self._pending else 100_000_000
            n = secrets.randbelow(99_999_999 if self._pending else 100_000_000)
            code = f'{n + (n >= old):08d}'
            # 公开状态仅携带独立随机标记。不同标签页可以据此判断旧码是否已被换掉。
            self._pending = code, now + self.CODE_TTL, (uid, room), secrets.token_hex(12)
            return code

    def redeem(self, code, ip):
        # ip 必须来自实际连接。服务端另用 allowed_client 核对局域网范围。
        if not isinstance(ip, str):
            raise ValueError('客户端地址无效。')
        try:
            peer = IPv4Address(ip)
        except ValueError:
            raise ValueError('客户端地址无效。') from None
        with self._lock:
            now = self._prune()
            # 按来源和全局双重限频。换发口令不会刷新失败额度。
            if len(self._failed) >= 40 or sum(addr == peer for _, addr in self._failed) >= 8:
                raise ValueError('尝试过多，请稍候一分钟再试。')
            if not (self._pending and isinstance(code, str) and len(code) == 8
                    and code.isascii() and code.isdigit()
                    and secrets.compare_digest(code, self._pending[0])):
                self._failed.append((now, peer))
                raise ValueError('配对码无效或已过期，请在电脑上重新获取。')
            token = secrets.token_urlsafe(32)
            self._sessions[token] = self._pending[2], now + self.SESSION_TTL
            self._pending = None
            return token

    def auth(self, token):
        if not isinstance(token, str) or len(token) != 43:
            return None
        with self._lock:
            self._prune()
            session = self._sessions.get(token)
            return session[0] if session else None

    def logout(self, token):
        if isinstance(token, str):
            with self._lock:
                self._sessions.pop(token, None)

    def revoke(self):
        with self._lock:
            self._pending = None
            self._sessions.clear()
            self._failed.clear()

    def count(self):
        return self.status()['count']

    def status(self):
        with self._lock:
            self._prune()
            return dict(count=len(self._sessions),
                        pendingId=self._pending[3] if self._pending else None)


_PRIVATE = tuple(map(IPv4Network, ('10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16')))
_scopes = {}
_scope_lock = Lock()


def _address(value):
    if isinstance(value, str):
        try:
            addr = IPv4Address(value)
        except ValueError:
            return None
        if str(addr) == value and any(addr in block for block in _PRIVATE):
            return addr
    return None


def _subnet(host, prefix):
    # 最宽只放行 /24。如果实际热点较小（例如 /28），采用真实边界。
    if not 1 <= prefix <= 30:
        return None
    scope = IPv4Network((host, max(prefix, 24)), strict=False)
    if host not in (scope.network_address, scope.broadcast_address):
        return scope
    return None


def allowed_client(ip, hostip):
    peer, host = _address(ip), _address(hostip)
    if peer is None or host is None:
        return False
    with _scope_lock:
        scope = _scopes.get(host) or _subnet(host, 24)
    return (scope is not None and peer in scope and
            peer not in (scope.network_address, scope.broadcast_address))


def _run(*args):
    try:
        return subprocess.run(args, capture_output=True, check=True, timeout=2,
                              text=True, errors='replace').stdout
    except (OSError, subprocess.SubprocessError):
        return ''


def _mac_lan():
    # 只从系统硬件端口选择物理以太网或 Wi-Fi。默认路由走 VPN 时仍可选 Wi-Fi。
    ports = _run('/usr/sbin/networksetup', '-listallhardwareports')
    names = re.findall(r'^Hardware Port: (.+)\nDevice: (en[0-9]+)$', ports, re.M)
    route = _run('/sbin/route', '-n', 'get', 'default')
    match = re.search(r'^\s*interface: (en[0-9]+)$', route, re.M)
    primary = match[1] if match else None
    for label, device in sorted(names, key=lambda x: x[1] != primary):
        wifi = label in ('Wi-Fi', 'AirPort')
        if not wifi and not (device == primary and re.search(r'Ethernet|\bLAN\b', label)):
            continue
        info = _run('/sbin/ifconfig', device)
        flags = re.search(r'^' + device + r': flags=\d+<([^>]+)>', info)
        if not flags or not re.search(r'^\s*status: active$', info, re.M):
            continue
        state = set(flags[1].split(','))
        if not {'UP', 'RUNNING', 'BROADCAST'} <= state or state & {'POINTOPOINT', 'LOOPBACK'}:
            continue
        address = _address(_run('/usr/sbin/ipconfig', 'getifaddr', device).strip())
        if not address:
            continue
        mask = re.search(r'^\s*inet ' + re.escape(str(address)) +
                         r' netmask (0x[0-9a-fA-F]{8})\b', info, re.M)
        if not mask:
            continue
        try:
            dotted = str(IPv4Address(int(mask[1], 16)))
            network = IPv4Network((address, dotted), strict=False)
            if str(network.netmask) != dotted:  # IPv4Network 还接受反掩码，此处只接受子网掩码。
                continue
            prefix = network.prefixlen
        except ValueError:
            continue
        scope = _subnet(address, prefix)
        if scope:
            return address, scope
    return None


def lan_ip():
    """仅在能确认物理网卡和私网掩码时提供监听地址。其他平台保留本机模式。"""
    found = _mac_lan() if sys.platform == 'darwin' else None
    if not found:
        return None
    address, scope = found
    with _scope_lock:
        _scopes[address] = scope
    return str(address)
