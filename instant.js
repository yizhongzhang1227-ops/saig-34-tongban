"use strict";
const SEED = [
  {
    id: 1,
    name: "林晓",
    limit: 4,
    available: [0, 1, 5, 6, 10, 11, 15, 16, 20, 21],
    passed: [],
  },
  {
    id: 2,
    name: "晴禾",
    limit: 4,
    available: [0, 1, 2, 5, 6, 7, 15, 16, 17, 25, 26, 27, 30, 31, 32],
    passed: [],
  },
  {
    id: 3,
    name: "小枝",
    limit: 5,
    available: [0, 1, 10, 11, 15, 16, 20, 21, 25, 26, 30, 31],
    passed: [],
  },
  {
    id: 4,
    name: "松果",
    limit: 4,
    available: [0, 2, 5, 7, 10, 12, 15, 17, 20, 22, 25, 27],
    passed: [],
  },
  {
    id: 5,
    name: "星河",
    limit: 4,
    available: [6, 7, 11, 12, 21, 22, 26, 27, 31, 32],
    passed: [],
  },
  {
    id: 6,
    name: "夏至",
    limit: 5,
    available: [
      5, 6, 7, 10, 11, 12, 15, 16, 17, 20, 21, 22, 25, 26, 27, 30, 31, 32,
    ],
    passed: [],
  },
  {
    id: 7,
    name: "清茶",
    limit: 4,
    available: [1, 3, 6, 8, 11, 13, 26, 28, 31, 33],
    passed: [],
  },
  {
    id: 8,
    name: "抹茶",
    limit: 5,
    available: [1, 2, 3, 11, 12, 13, 16, 17, 18, 21, 22, 23, 26, 27, 28],
    passed: [],
  },
  {
    id: 9,
    name: "白露",
    limit: 5,
    available: [
      0, 1, 2, 5, 6, 7, 15, 16, 17, 20, 21, 22, 25, 26, 27, 30, 31, 32,
    ],
    passed: [],
  },
  {
    id: 10,
    name: "云朵",
    limit: 6,
    available: [
      1, 2, 3, 6, 7, 8, 11, 12, 13, 16, 17, 18, 21, 22, 23, 26, 27, 28, 31, 32,
      33,
    ],
    passed: [],
  },
  {
    id: 11,
    name: "秋实",
    limit: 4,
    available: [7, 8, 12, 13, 17, 18, 22, 23, 32, 33],
    passed: [],
  },
  {
    id: 12,
    name: "远山",
    limit: 4,
    available: [2, 4, 12, 14, 17, 19, 27, 29, 32, 34],
    passed: [],
  },
  {
    id: 13,
    name: "小满",
    limit: 5,
    available: [
      2, 3, 4, 7, 8, 9, 12, 13, 14, 17, 18, 19, 22, 23, 24, 32, 33, 34,
    ],
    passed: [],
  },
  {
    id: 14,
    name: "可可",
    limit: 4,
    available: [8, 9, 18, 19, 23, 24, 28, 29, 33, 34],
    passed: [],
  },
  {
    id: 15,
    name: "麦芽",
    limit: 5,
    available: [3, 4, 8, 9, 13, 14, 23, 24, 28, 29, 33, 34],
    passed: [],
  },
  {
    id: 16,
    name: "初雪",
    limit: 5,
    available: [
      2, 3, 4, 12, 13, 14, 17, 18, 19, 22, 23, 24, 27, 28, 29, 32, 33, 34,
    ],
    passed: [],
  },
  {
    id: 17,
    name: "海风",
    limit: 4,
    available: [3, 4, 8, 9, 13, 14, 18, 19, 28, 29],
    passed: [],
  },
  {
    id: 18,
    name: "橙子",
    limit: 4,
    available: [0, 4, 5, 9, 15, 19, 20, 24, 30, 34],
    passed: [],
  },
  {
    id: 19,
    name: "青柠",
    limit: 6,
    available: [3, 4, 8, 9, 13, 14, 18, 19, 23, 24, 28, 29, 33, 34],
    passed: [],
  },
  {
    id: 20,
    name: "南风",
    limit: 5,
    available: [
      6, 7, 8, 9, 11, 12, 13, 14, 16, 17, 18, 19, 21, 22, 23, 24, 26, 27, 28,
      29, 31, 32, 33, 34,
    ],
    passed: [],
  },
];

/* Browser implementation of the 1.2.0 planner and service. Integer times and cents.
   Data are fictional. No data leave this origin. */
("use strict");
const HOUR = 3600000,
  DAY = 24 * HOUR,
  zone = 8 * HOUR;
const labels = {
  train: "培训打卡",
  schedule: "自动排班",
  start: "上岗",
  pause: "暂停",
  resume: "继续",
  finish: "下岗结算",
  approve: "核对通过",
  jump: "切换演练班次",
  advance: "演练快进",
  reset: "新建演练",
  next: "新周期",
};
const requireThat = (ok, msg) => {
  if (!ok) throw Error(msg);
};
const int = (n, a, b) => Number.isInteger(n) && n >= a && n <= b;
const clone = (obj) => JSON.parse(JSON.stringify(obj));
const clock0 = (now) => Math.floor((now + zone) / DAY) * DAY - zone;
const bounds = (s, i) => {
  const start =
    s.base +
    Math.floor(i / 10) * DAY +
    (9 + (Math.floor(i / 2) % 5) * 2) * HOUR;
  return [start, start + 2 * HOUR];
};
const sum = (arr) => arr.reduce((a, b) => a + b, 0);
const byTime = (s, now) =>
  Object.fromEntries(
    s.plan.flatMap((v, i) =>
      bounds(s, i)[1] <= now || s.logs.some((l) => l.post === i)
        ? [[i, v]]
        : [],
    ),
  );
class Flow {
  graph = [];
  node() {
    this.graph.push([]);
    return this.graph.length - 1;
  }
  add(u, v, cap = 1, cost = 0) {
    const a = this.graph[u],
      b = this.graph[v];
    const edge = { v, rev: b.length, cap, cost };
    b.push({ v: u, rev: a.length, cap: 0, cost: -cost });
    a.push(edge);
    return edge;
  }
  solve(start, end) {
    const n = this.graph.length;
    for (;;) {
      const d = Array(n).fill(Infinity),
        parent = Array(n),
        queued = Array(n).fill(false),
        q = [start];
      d[start] = 0;
      for (let i = 0; i < q.length; i++) {
        const u = q[i];
        queued[u] = false;
        if (u === end) continue;
        for (const edge of this.graph[u]) {
          const v = edge.v;
          if (!edge.cap || d[u] + edge.cost >= d[v]) continue;
          d[v] = d[u] + edge.cost;
          parent[v] = [u, edge];
          if (!queued[v]) {
            queued[v] = true;
            q.push(v);
          }
        }
      }
      if (!parent[end]) return;
      for (let v = end; v !== start;) {
        const [u, e] = parent[v];
        e.cap--;
        this.graph[v][e.rev].cap++;
        v = u;
      }
    }
  }
}
function plan(staff, locked = {}, previous = null) {
  const output = Array(70).fill(null),
    counts = Array(21).fill(0),
    occupied = new Set(),
    free = new Map(),
    win = new Map();
  const tag = (pid, day) => pid * 7 + day;
  for (const key of Object.keys(locked)) {
    const i = +key,
      id = locked[key];
    if (id == null) continue;
    const w = Math.floor(i / 2),
      k = tag(id, Math.floor(i / 10));
    requireThat(
      staff[id - 1].available.includes(w),
      "无法移除已锁定班次的可用时段",
    );
    requireThat(!occupied.has(k), "同一天只能锁定一个班次");
    occupied.add(k);
    requireThat(
      ++counts[id] <= staff[id - 1].limit,
      "接班上限不能低于已锁定的班次",
    );
    output[i] = id;
  }
  for (let i = 0; i < 70; i++)
    if (!Object.hasOwn(locked, i)) {
      const w = Math.floor(i / 2);
      if (!free.has(w)) free.set(w, []);
      free.get(w).push(i);
    }
  const flow = new Flow(),
    source = flow.node(),
    sink = flow.node(),
    picks = [];
  for (const [w, slots] of free) {
    const node = flow.node();
    win.set(w, node);
    flow.add(node, sink, slots.length);
  }
  const scale = previous ? 71 * 71 : 1;
  for (const p of staff) {
    const node = flow.node(),
      days = new Map();
    for (let k = counts[p.id]; k < p.limit; k++)
      flow.add(source, node, 1, (2 * k + 1) * scale);
    for (const w of [...p.available].sort((a, b) => a - b)) {
      const day = Math.floor(w / 5);
      if (!win.has(w) || occupied.has(tag(p.id, day))) continue;
      if (!days.has(day)) {
        days.set(day, flow.node());
        flow.add(node, days.get(day));
      }
      const same = free.get(w).find((i) => previous?.[i] === p.id);
      const cost = previous
        ? (previous[w * 2] !== p.id && previous[w * 2 + 1] !== p.id ? 71 : 0) +
          (same === undefined ? 1 : 0)
        : 0;
      picks.push({
        id: p.id,
        w,
        same,
        e: flow.add(days.get(day), win.get(w), 1, cost),
      });
    }
  }
  flow.solve(source, sink);
  const rest = [];
  for (const { id, w, same, e } of picks)
    if (!e.cap) {
      if (same === undefined) rest.push({ id, w });
      else {
        output[same] = id;
        const list = free.get(w);
        list.splice(list.indexOf(same), 1);
      }
    }
  for (const { id, w } of rest) output[free.get(w).shift()] = id;
  return output;
}
function fresh(wall, room, staff = clone(SEED)) {
  const base = clock0(wall);
  return {
    base,
    offset: room === "demo" ? base + 9 * HOUR - wall : 0,
    staff,
    plan: plan(staff),
    logs: [],
    events: [],
  };
}
function event(s, name, at, id = null, post = null, channel = "system") {
  s.events.unshift({ name, at, id, post, channel });
  if (s.events.length > 150) s.events.pop();
}
function validate(s) {
  const days = new Set(),
    count = Array(21).fill(0);
  s.plan.forEach((id, i) => {
    if (id == null) return;
    const day = id * 7 + Math.floor(i / 10),
      worker = s.staff[id - 1];
    requireThat(worker.available.includes(Math.floor(i / 2)), "发现时段冲突。");
    requireThat(!days.has(day), "发现同日重复。");
    days.add(day);
    requireThat(++count[id] <= worker.limit, "超出个人上限。");
  });
  return sum(count);
}
function change(row, action, now) {
  requireThat(row && row.end === null, "暂无进行中的班次。");
  now = Math.min(row.until, now);
  const previous = row.spans.at(-1);
  requireThat(
    now >= (previous[1] ?? previous[0]),
    "时钟异常，请核对电脑时间。",
  );
  if (action === "resume") {
    requireThat(previous[1] !== null && now < row.until, "当前不能继续计时。");
    row.spans.push([now, null]);
    return;
  }
  if (previous[1] === null) previous[1] = now;
  else requireThat(action === "finish", "当前已经暂停。");
  if (action === "finish") {
    row.end = now;
    row.worked = sum(row.spans.map(([start, end]) => end - start));
    row.cents = Math.floor((row.worked * 3600 + HOUR / 2) / HOUR);
  }
}
function expire(s, now) {
  let changed = false;
  for (const row of s.logs)
    if (row.end === null && now >= row.until) {
      change(row, "finish", now);
      row.auto = true;
      event(s, "到点下岗", row.end, row.id, row.post);
      changed = true;
    }
  return changed;
}
function mutate(s, room, body, wall) {
  let { id, action, post } = body,
    now = wall + s.offset;
  requireThat(
    Object.hasOwn(labels, action) && int(id, 1, 20),
    "请从虚构名单中选择。",
  );
  const p = s.staff[id - 1],
    active = s.logs.find((a) => a.id === id && a.end === null);
  if (["start", "jump", "approve"].includes(action))
    requireThat(
      int(post, 0, 69) && s.plan[post] === id,
      "班次有变化，请重新选择。",
    );
  else post = null;
  switch (action) {
    case "train": {
      const { lesson, answer } = body;
      requireThat(
        lesson === p.passed.length && lesson < 2,
        "请按顺序完成培训，已通过的课程无需重复。",
      );
      requireThat(
        answer === [1, 0][lesson],
        [
          "先暂停设备并联系现场伙伴，再确认是否可以恢复。请再试一次。",
          "休息前暂停计时，回来后再继续。请再试一次。",
        ][lesson],
      );
      p.passed.push(now);
      break;
    }
    case "schedule": {
      const { who, available, limit } = body;
      if (who != null) {
        requireThat(int(who, 1, 20), "请重新选择员工。");
        requireThat(
          Array.isArray(available) &&
            available.length <= 35 &&
            available.every((n) => int(n, 0, 34)) &&
            new Set(available).size === available.length,
          "时段无效。",
        );
        requireThat(int(limit, 0, 7), "接班上限应为 0 到 7 班。");
        Object.assign(s.staff[who - 1], {
          available: [...available].sort((a, b) => a - b),
          limit,
        });
      }
      const old = s.plan;
      s.plan = plan(s.staff, byTime(s, now), old);
      s.delta = old.flatMap((v, i) =>
        v === s.plan[i] ? [] : [[i, v, s.plan[i]]],
      );
      id = who ?? null;
      break;
    }
    case "start": {
      requireThat(p.passed.length === 2, "请先完成两课培训。");
      const [a, b] = bounds(s, post);
      requireThat(now >= a && now < b, "当前时间不在这个班次内。");
      requireThat(!active, "已有进行中的班次。");
      requireThat(
        !s.logs.some((r) => r.post === post),
        "这个岗位已打卡，不能重复计时。",
      );
      s.logs.push({
        id,
        post,
        start: now,
        end: null,
        until: b,
        spans: [[now, null]],
        cents: null,
        worked: null,
        approved: null,
      });
      break;
    }
    case "pause":
    case "resume":
    case "finish":
      change(active, action, now);
      post = active.post;
      break;
    case "approve": {
      const row = s.logs.find((r) => r.post === post);
      requireThat(row?.end && !row.approved, "仅可核对未确认的已结束工时。");
      row.approved = now;
      break;
    }
    case "next":
      requireThat(now >= s.base + 7 * DAY, "本周期还没有结束。");
      s = fresh(wall, room, s.staff);
      id = null;
      break;
    default:
      requireThat(room === "demo", "系统时钟下不能模拟时间。");
      if (action === "advance") {
        requireThat(active, "请先上岗。");
        s.offset += Math.min(900000, active.until - now);
        post = active.post;
      } else {
        requireThat(
          !s.logs.some((r) => r.end === null),
          "请先结束所有进行中的班次。",
        );
        if (action === "reset") {
          s = fresh(wall, room);
          id = null;
        } else {
          requireThat(
            !s.logs.some((r) => r.post === post),
            "请选择未完成的班次。",
          );
          s.offset = bounds(s, post)[0] - wall;
        }
      }
  }
  event(s, labels[action], wall + s.offset, id, post, "desktop");
  validate(s);
  return s;
}
function summary(s, { id, role, topic }) {
  const count = s.plan.filter(Boolean).length;
  if (role === "admin") {
    if (topic === "coverage") {
      const i = s.plan.indexOf(null),
        extra =
          i < 0
            ? ""
            : "首个空缺是第 " +
              (Math.floor(i / 10) + 1) +
              " 天 " +
              String(9 + (Math.floor(i / 2) % 5) * 2).padStart(2, "0") +
              ":00 的" +
              (i % 2 ? "咖啡出品" : "迎宾接待") +
              "。";
      return (
        "7 天共 70 岗，已排 " +
        count +
        " 岗，空缺 " +
        (70 - count) +
        " 岗。" +
        extra +
        "最近一次排班变动 " +
        (s.delta?.length || 0) +
        " 岗。无人可接时保留空岗，不能超出个人可用时段。"
      );
    }
    if (topic === "fairness") {
      const cnt = s.staff.map((p) => s.plan.filter((i) => i === p.id).length);
      const hist = [...new Set(cnt)]
        .sort((a, b) => a - b)
        .map((k) => cnt.filter((n) => n === k).length + " 人各 " + k + " 班")
        .join("，");
      return (
        "全店 20 人，至少 " +
        Math.min(...cnt) +
        " 班，最多 " +
        Math.max(...cnt) +
        " 班。班次分布为" +
        hist +
        "。每人每天最多 1 班，受个人上限与可用时段约束。先尽量覆盖，再均衡班数，尽量少改旧班。"
      );
    }
    const done = s.logs.filter((r) => r.end);
    return (
      "已结束 " +
      done.length +
      " 班，待核对 " +
      done.filter((r) => !r.approved).length +
      " 笔，尚未结束 " +
      (s.logs.length - done.length) +
      " 班。每班先合计有效工作区间，剔除休息，再四舍五入到分。复核只记录状态，不触发支付。"
    );
  }
  requireThat(int(id, 1, 20), "员工编号无效。");
  const n = s.staff[id - 1].passed.length,
    passed =
      "已完成 " +
      n +
      "/2 课，" +
      (n === 2 ? "培训已通过。" : "需通过两课后才能上岗。");
  if (topic === "training")
    return (
      passed +
      "画面卡住要暂停操作并联系现场伙伴，双方确认后恢复。离岗前先交接并暂停计时，回来后继续，班末自动停止。"
    );
  const logs = s.logs.filter((r) => r.id === id),
    done = logs.filter((r) => r.end);
  if (topic === "hours") {
    const work = sum(done.map((r) => r.worked)),
      rest = sum(done.map((r) => r.end - r.start - r.worked)),
      cents = sum(done.map((r) => r.cents));
    return (
      "本周已结束 " +
      done.length +
      " 班，计入 " +
      (work / 1000).toFixed(3) +
      " 秒，扣除休息 " +
      (rest / 1000).toFixed(3) +
      " 秒。示例时薪 36 元，逐班四舍五入到分。已结算 " +
      (cents / 100).toFixed(2) +
      " 元。进行中的班次暂不计入。"
    );
  }
  const assigned = s.plan.flatMap((p, i) => (p === id ? [i] : [])),
    i = assigned.find(
      (k) => bounds(s, k)[1] > s.now && !done.some((r) => r.post === k),
    );
  const line = "本周共 " + assigned.length + " 班。";
  if (i === undefined)
    return line + "暂无待上班次，可在工作台更新可用时段。" + passed;
  const [a, b] = bounds(s, i),
    active = logs.find((r) => !r.end);
  const status = active
    ? active.spans.at(-1)[1] === null
      ? "正在计时"
      : "已暂停计时"
    : s.now < a
      ? "班次尚未开始"
      : "已到班次时间，尚未上岗";
  const fmt = (t) => new Date(t + zone).toISOString();
  return (
    line +
    "最近的待完成班次为 " +
    fmt(a).slice(5, 7) +
    "月" +
    fmt(a).slice(8, 10) +
    "日 " +
    fmt(a).slice(11, 16) +
    " 至 " +
    fmt(b).slice(11, 16) +
    "，" +
    (i % 2 ? "咖啡出品" : "迎宾接待") +
    "。" +
    status +
    "。" +
    passed
  );
}
function serve(row, room, body, guide, wall = Date.now()) {
  let rev = row?.rev || 0,
    s = row ? clone(row.data) : fresh(wall, room);
  let changed = expire(s, wall + s.offset) || !row;
  if (body && !guide) {
    requireThat(rev === body.rev, "另一页已更新，已刷新，请核对后再操作。");
    s = mutate(s, room, body, wall);
    expire(s, wall + s.offset);
    changed = true;
  }
  if (changed) rev++;
  const snapshot = {
    ...s,
    now: wall + s.offset,
    rev,
    room,
    locked: Object.keys(byTime(s, wall + s.offset)).map(Number),
    verified: validate(s),
    assistant: false,
    offline: false,
    version: "1.2.0",
  };
  let payload = snapshot;
  if (guide) {
    requireThat(rev === body.rev, "记录刚刚有变化，请关闭助手并刷新后再问。");
    payload = { facts: summary(snapshot, body), ready: false, version: rev };
  }
  return { payload, save: changed ? { rev, data: s } : null };
}

// Read the current revision and persist a mutation in one IndexedDB transaction.
const memory = new Map();
let db;
function openDB() {
  return new Promise((resolve) => {
    try {
      const q = indexedDB.open("tongban-public-web34-v1", 1);
      q.onupgradeneeded = () => q.result.createObjectStore("rooms");
      q.onsuccess = () => resolve(q.result);
      q.onerror = q.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}
function request(room, body, guide) {
  requireThat(room === "demo" || room === "system", "时钟无效。");
  if (!db) {
    const r = serve(memory.get(room), room, body, guide);
    if (r.save) memory.set(room, r.save);
    return r.payload;
  }
  return new Promise((resolve, reject) => {
    const t = db.transaction("rooms", "readwrite"),
      store = t.objectStore("rooms");
    const q = store.get(room);
    let value;
    q.onsuccess = () => {
      try {
        const r = serve(q.result, room, body, guide);
        if (r.save) store.put(r.save, room);
        value = r.payload;
      } catch (e) {
        reject(e);
        t.abort();
      }
    };
    t.oncomplete = () => resolve(value);
    t.onabort = () => reject(Error("浏览器未能保存，请检查存储空间。"));
  });
}
self.onmessage = async ({ data: { id, payload } }) => {
  try {
    const u = new URL(payload.url, self.location.href),
      room = u.searchParams.get("room") || "demo";
    const body =
      u.pathname === "/api/devices"
        ? { url: "" }
        : await request(room, payload.body, u.pathname === "/api/guide");
    postMessage({ id, status: 200, body });
  } catch (e) {
    postMessage({
      id,
      status: /另一页|记录刚刚/.test(e.message) ? 409 : 400,
      body: { error: e.message },
    });
  }
};
openDB().then((d) => {
  db = d;
  postMessage({ ready: true, ephemeral: !d });
});
