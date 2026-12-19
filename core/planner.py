"""同班排班器。只使用匿名编号、可用时段和接班上限，不收集个人情况。"""
from collections import Counter, defaultdict, deque
from dataclasses import dataclass

DAYS, WINDOWS, POSTS = 7, 5, 2


def seed():
    """虚构练习数据。日期从第 1 天起，时段从 0 起，周上限按班次记。"""
    profiles = (
        # 昵称  可用日     每个可用日的时段   周上限
        ("林晓", "12345", "01", 4),
        ("晴禾", "12467", "012", 4),
        ("小枝", "134567", "01", 5),
        ("松果", "123456", "02", 4),
        ("星河", "23567", "12", 4),
        ("夏至", "234567", "012", 5),
        ("清茶", "12367", "13", 4),
        ("抹茶", "13456", "123", 5),
        ("白露", "124567", "012", 5),
        ("云朵", "1234567", "123", 6),
        ("秋实", "23457", "23", 4),
        ("远山", "13467", "24", 4),
        ("小满", "123457", "234", 5),
        ("可可", "24567", "34", 4),
        ("麦芽", "123567", "34", 5),
        ("初雪", "134567", "234", 5),
        ("海风", "12346", "34", 4),
        ("橙子", "12457", "04", 4),
        ("青柠", "1234567", "34", 6),
        ("南风", "234567", "1234", 5),
    )
    return [
        dict(id=i, name=name, limit=limit,
             available=[(int(d) - 1) * WINDOWS + int(w) for d in days for w in windows])
        for i, (name, days, windows, limit) in enumerate(profiles, start=1)
    ]


@dataclass
class _Edge:
    to: int
    rev: int
    capacity: int
    cost: int


class _Flow:
    def __init__(self):
        self.graph = []

    def node(self):
        self.graph.append([])
        return len(self.graph) - 1

    def add(self, u, v, capacity=1, cost=0):
        a, b = self.graph[u], self.graph[v]
        edge = _Edge(v, len(b), capacity, cost)
        b.append(_Edge(u, len(a), 0, -cost))
        a.append(edge)
        return edge

    def solve(self, start, end):
        # 逐次最短增广路。反向边允许为更受限的同事腾出时段，费用可为负。
        # 每条路径经过容量为 1 的员工日节点，故每次只增广一班。
        n = len(self.graph)
        while True:
            dist = [float("inf")] * n
            parent = [None] * n
            queued = [False] * n
            dist[start] = 0
            todo = deque([start])
            while todo:
                u = todo.popleft()
                queued[u] = False
                if u == end:
                    continue
                for edge in self.graph[u]:
                    v = edge.to
                    if edge.capacity and dist[u] + edge.cost < dist[v]:
                        dist[v] = dist[u] + edge.cost
                        parent[v] = (u, edge)
                        if not queued[v]:
                            queued[v] = True
                            todo.append(v)
            if parent[end] is None:
                return
            v = end
            while v != start:
                u, edge = parent[v]
                edge.capacity -= 1
                self.graph[v][edge.rev].capacity += 1
                v = u


def plan(staff, locked=None, previous=None):
    """返回 70 个岗位的员工编号或 None。岗位 = 日序号 × 10 + 时段 × 2 + 岗位序号。

    locked 映射中的 None 保留空缺。先最大化覆盖数，再最小化含锁定班次的
    员工班数平方和。若传入 previous，同样均衡时先保留员工原时段，再保留
    原岗位。接待和出品共用可用时段，员工每日最多一班。
    """
    people = {p["id"]: p for p in staff}
    if len(people) != len(staff):
        raise ValueError("员工编号重复")
    allowed = {pid: set(p["available"]) for pid, p in people.items()}
    result = dict.fromkeys(range(DAYS * WINDOWS * POSTS))
    locked = locked or {}
    counts = Counter()
    occupied = set()
    for job, pid in locked.items():
        if job not in result:
            raise ValueError("锁定岗位超出本周范围")
        if pid is None:
            continue
        window = job // POSTS
        if window not in allowed.get(pid, ()):
            raise ValueError("无法移除已锁定班次的可用时段")
        key = (pid, window // WINDOWS)
        if key in occupied:
            raise ValueError("同一天只能锁定一个班次")
        occupied.add(key)
        counts[pid] += 1
        if counts[pid] > people[pid]["limit"]:
            raise ValueError("接班上限不能低于已锁定的班次")
        result[job] = pid

    flow = _Flow()
    source, sink = flow.node(), flow.node()
    free = defaultdict(list)
    for job in result:
        if job not in locked:
            free[job // POSTS].append(job)
    windows = {}
    for w, jobs in free.items():
        windows[w] = flow.node()
        flow.add(windows[w], sink, len(jobs))

    previous = previous or {}
    # 每个低优先级指标至多损失 70，进位基数 71 可保证高优先级绝不被抵消。
    base = len(result) + 1
    scale = base ** 2 if previous else 1
    old_windows = {(job // POSTS, pid) for job, pid in previous.items() if pid is not None}
    picks = []
    for pid in sorted(people):
        person = flow.node()
        # 第 k+1 班的增量成本为 (k+1)²-k²，优先照顾班次较少的员工。
        for k in range(counts[pid], people[pid]["limit"]):
            flow.add(source, person, cost=(2 * k + 1) * scale)
        days = {}
        for w in sorted(allowed[pid]):
            day = w // WINDOWS
            if w not in windows or (pid, day) in occupied:
                continue
            if day not in days:
                days[day] = flow.node()
                flow.add(person, days[day])
            same = next((job for job in free[w] if previous.get(job) == pid), None)
            cost = 0
            if previous:
                if (w, pid) not in old_windows:
                    cost += base
                if same is None:
                    cost += 1
            picks.append((pid, w, same, flow.add(days[day], windows[w], cost=cost)))

    flow.solve(source, sink)
    # 同一时段内，优先分配能原岗保留的人，避免新排入的员工占用该岗。
    pending = []
    for pid, w, same, edge in picks:
        if edge.capacity:
            continue
        if same is None:
            pending.append((pid, w))
        else:
            result[same] = pid
            free[w].remove(same)
    for pid, w in pending:
        result[free[w].pop(0)] = pid
    return result
