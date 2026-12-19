"use strict";
const $ = (q) => document.querySelector(q),
  main = $("#main"),
  panel = $("#panel");
const read = (k, def = "") => {
  try {
    return localStorage.getItem("tb34." + k) || def;
  } catch {
    return def;
  }
};
const remember = (k, v) => {
  try {
    localStorage.setItem("tb34." + k, v);
  } catch {}
};
let demo, room, endpoint;
function setRoom(value) {
  room = value === "system" ? "system" : "demo";
  demo = room === "demo";
  endpoint = "/api/state?room=" + room;
}
setRoom(phone ? handsetRoom : new URLSearchParams(location.search).get("room"));
const navs = {
  home: ["House", "我的工作台"],
  train: ["GraduationCap", "培训打卡"],
  pay: ["Wallet", "工时结算"],
  admin: ["CalendarRange", "排班管理"],
};
if (phone) delete navs.admin;
const themes = {
  native: "原生风格",
  auto: "跟随系统",
  light: "浅色白",
  dark: "深色黑",
};
let page = Object.hasOwn(navs, location.hash.slice(1))
  ? location.hash.slice(1)
  : location.pathname === "/admin"
    ? "admin"
    : "home";
let state,
  stamp,
  user = Number(read(room + ".id", 1)) || 1,
  busy = false,
  big = read("big") === "true",
  theme = Object.hasOwn(themes, read("theme")) ? read("theme") : "native",
  noticeTimer;
let day = -1,
  tab = "board",
  selected = 1,
  editing = false,
  endIntent = null;
function look() {
  document.documentElement.dataset.theme = theme;
  document.documentElement.classList.toggle("big", big);
  remember("big", big);
  remember("theme", theme);
}
look();
const icon = (name, size = 20) =>
  '<svg aria-hidden="true" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.9">' +
  art[name] +
  "</svg>";
const btn = (key, txt, ic = "", cls = "", attrs = "") =>
  `<button data-act="${key}" class="${cls}" ${attrs}>${ic ? icon(ic) : ""}${txt}</button>`;
const pill = (text, cls = "") => `<span class="tag ${cls}">${text}</span>`;
const head = (title, ic, extra = "") =>
  `<div class="between"><h2>${icon(ic, 22)}${title}</h2>${extra}</div>`;
const names = (id) => state.staff[id - 1]?.name || "空缺";
const me = () => state.staff[user - 1];
const mine = () => state.logs.filter((r) => r.id === user);
const active = () => mine().find((r) => r.end === null);
const daily = (i) => state.base + i * 86400000;
const wall = (t) => new Date(t + 28800000);
const pad = (n) => String(n).padStart(2, "0");
const date = (t, full = false) =>
  (full ? wall(t).getUTCFullYear() + "/" : "") +
  (wall(t).getUTCMonth() + 1) +
  "/" +
  wall(t).getUTCDate();
const weekday = (t) => "周" + "日一二三四五六"[wall(t).getUTCDay()];
const time = (t, sec = false) =>
  wall(t)
    .toISOString()
    .slice(11, sec ? 19 : 16);
const dur = (ms) =>
  [
    Math.floor(ms / 3600000),
    Math.floor(ms / 60000) % 60,
    Math.floor(ms / 1000) % 60,
  ]
    .map(pad)
    .join(":");
const money = (c) => "¥" + (c / 100).toFixed(2);
const clock = () => Math.floor(state.now + performance.now() - stamp);
const start = (i) =>
  daily(Math.floor(i / 10)) + (9 + 2 * (Math.floor(i / 2) % 5)) * 3600000;
const range = (i) => time(start(i)) + " – " + time(start(i) + 7200000);
const job = (i) => (i % 2 ? "咖啡出品" : "迎宾接待");
const robot = (i) => "0" + ((i % 2) + 1) + " 号机器人";
const buddy = (i) => (phone ? "现场伙伴" : names(state.plan[i ^ 1]));
const byPost = (i) => state.logs.find((l) => l.post === i);
const assignments = () =>
  state.plan.map((p, i) => (p === user ? i : -1)).filter((i) => i >= 0);
const current = () =>
  active()?.post ??
  assignments().find(
    (i) => !byPost(i) && start(i) <= clock() && start(i) + 7200000 > clock(),
  );
const nextPost = () =>
  current() ?? assignments().find((i) => !byPost(i) && start(i) > clock());
const sum = (arr, f) => arr.reduce((n, x) => n + f(x), 0);
const elapsed = (r) =>
  sum(r.spans, ([a, b]) => Math.max(0, (b ?? Math.min(r.until, clock())) - a));
const paused = (r) => r.spans.at(-1)[1] !== null;
const fmt = (t) => date(t) + " " + time(t, true);
function notify(t) {
  const el = panel.open ? $("#panelStatus") : $("#notice");
  el.textContent = t;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    el.textContent = "";
  }, 5400);
}
function modal(name, body) {
  panel.innerHTML = `<div class="between"><h2 id="dialogName">${name}</h2>${btn("close", "", "X", "square", 'aria-label="关闭"')}</div>${body}<div id="panelStatus" role="status" aria-atomic="true"></div>`;
  if (!panel.open) panel.showModal();
  mountShortcut();
}
function confirmBox(title, text, yes, action) {
  modal(
    title,
    `<p>${text}</p><div class="row">${btn("close", "取消", "", "line")}${btn(action, yes, "Check", "primary")}</div>`,
  );
}
function header() {
  $("#bar").innerHTML = `<div class="wrap top">
 <a class="brand" href="#home"><img width="44" height="44" alt="" src="./mark.svg">同班</a>
 <nav aria-label="主导航">${Object.entries(navs)
   .map(
     ([k, [ic, t]]) =>
       `<a href="#${k}" ${page === k ? 'aria-current="page"' : ""}>${icon(ic)}${t}</a>`,
   )
   .join("")}</nav>
 <div class="tools">${btn("big", '<span aria-hidden="true" class="aa">A<span>A</span></span>大字', "", "", 'aria-pressed="' + big + '"')}
 ${btn("read", "朗读", "Volume2")}${btn("voice", "语音", "Mic", "speak")}${themeButton()}${phone ? btn("keys", '<span aria-hidden="true">⌨</span>键盘', "", "keys-toggle", 'aria-pressed="' + quickMode + '" aria-label="键盘快捷口令"') : ""}</div>
 <button class="profile" data-act="${phone ? "deviceInfo" : "user"}" aria-label="${phone ? "手机配对详情" : "切换虚构员工"}，当前${me().name}"><span class="avatar">${me().name[1]}</span><b>${me().name}</b>${icon("ChevronDown", 16)}</button>
 </div>`;
  $("#footer").innerHTML =
    `<div class="wrap between"><span>同班 · 机器人咖啡厅　/　${phone ? "已配对员工 · " + me().name : "20 位虚构员工　·　本机保存"}</span><div class="row">${phone ? btn("deviceInfo", "配对详情", "Laptop") : btn("mode", demo ? "演练设置" : "时钟设置", "Settings2")}${btn("about", "模型与说明", "Info")}</div></div>`;
}
function intro(title, sub) {
  return `<section class="intro between"><div><h1 tabindex="-1">${title}</h1><p>${sub}</p></div>
 <div class="quick">
 ${phone ? "" : btn("devices", "手机版说明", "Laptop", "deviceBtn")}
 ${btn("advisor", "大模型助手", "Sparkles", "askBtn")}
 <button data-act="${phone ? "deviceInfo" : "mode"}" class="clock">${icon(demo ? "TimerReset" : "Clock3")}<span>${demo ? "演练时间" : "系统时间"}</span><strong id="time">${time(clock(), true)}</strong>${icon("ChevronDown", 16)}</button></div></section>`;
}
function hero() {
  const r = active(),
    i = nextPost(),
    here = current() !== undefined,
    trained = me().passed.length === 2,
    no = i === undefined;
  let label = no
    ? "本周安排"
    : here
      ? r
        ? paused(r)
          ? "休息中"
          : "正在上岗"
        : "当前班次"
      : "下一班 · " + date(start(i)) + " " + weekday(start(i));
  let action = no
    ? btn("edit:" + user, "填写可用时段", "CalendarPlus", "gold")
    : !trained
      ? btn("go:train", "去培训打卡", "GraduationCap", "gold")
      : here
        ? btn("start", "开始上岗", "Play", "gold")
        : demo && !phone
          ? btn("jump:" + i, "演练这一班", "TimerReset", "gold")
          : btn("edit:" + user, "调整可用时段", "CalendarPlus", "gold");
  if (r)
    action =
      btn(
        paused(r) ? "resume" : "pause",
        paused(r) ? "继续计时" : "暂停计时",
        paused(r) ? "Play" : "Pause",
        "gold",
      ) + btn("finish", "结束上岗", "Square", "glass");
  return `<section class="hero ${r ? "running" : ""}" aria-label="班次和计时"><div class="heroBody">
 <div class="eyebrow"><i></i>${label}</div>
 <h2 ${r ? 'id="counter" role="timer" aria-label="有效工时"' : ""}>${no ? "暂无待上班次" : r ? dur(elapsed(r)) : range(i)}</h2>
 <p>${no ? "有新的可用时间？随时可以调整。" : icon("Bot") + job(i) + "　·　" + robot(i)}</p>
 <p>${!no ? icon("Users") + "搭档 " + (buddy(i) === "空缺" ? "待安排" : buddy(i)) + (r ? "　·　" + range(i) : "") : ""}</p>
 <div class="row">${action}${r && demo && !phone ? btn("advance", "全店 +15 分钟", "ClockArrowUp", "fast") : ""}</div></div><img alt="" src="./cafe.svg"></section>`;
}
function ready() {
  let n = me().passed.length,
    r = active();
  return `<section class="card ready">${head("上岗准备", "ClipboardCheck", pill(n + "/2 课", n < 2 ? "warm" : ""))}
 <div class="steps">${["设备与交接", "休息与计时", "上岗计时"]
   .map((s, i) => {
     const ok = i < n || (i === 2 && r),
       on = i === n;
     return `<div class="step ${ok ? "done" : on ? "on" : ""}"><span>${ok ? icon("Check", 17) : i + 1}</span><div><strong>${s}</strong>
 <small>${i < 2 ? (ok ? "已打卡 · " + fmt(me().passed[i]) : i ? "学会正确记录工作时间" : "熟悉接待和异常处理") : r ? (paused(r) ? "已暂停，休息不计时" : "正在计时，班末自动结束") : n < 2 ? "通过两课后可上岗" : "到班次时间就能开始"}</small></div>
 ${i < 2 && on ? btn("go:train", "学习", "ArrowRight", "link flip") : ""}</div>`;
   })
   .join("")}</div></section>`;
}
function week() {
  let i = assignments().find((i) => Math.floor(i / 10) === day);
  return `<section class="card week">${head("我的班表", "CalendarDays", btn("edit:" + user, "可用时段", "SlidersHorizontal", "link"))}
 <div class="days">${Array.from({ length: 7 }, (_, d) => {
   let t = daily(d),
     has = assignments().some((i) => Math.floor(i / 10) === d);
   return btn(
     "day:" + d,
     `<small>${date(t) === date(clock()) ? "今天" : weekday(t)}</small><b>${wall(t).getUTCDate()}</b>${has ? "<i></i>" : ""}`,
     "",
     day === d ? "chosen" : "",
     `aria-pressed="${day === d}" aria-label="${date(t)} ${weekday(t)} ${has ? "有班" : "休息"}"`,
   );
 }).join("")}</div>
 <div class="shift">${
   i === undefined
     ? `<span>${date(daily(day))}　今天没有排班</span>`
     : `<span class="tile">${icon(i % 2 ? "Coffee" : "Bot", 24)}</span><div><strong>${range(i)}</strong><small>${job(i)} · 搭档${buddy(i)}</small></div>` +
       (byPost(i)
         ? pill(byPost(i).end ? "已完成" : "进行中")
         : current() === i
           ? pill("当前班次")
           : demo && !phone
             ? btn("jump:" + i, "演练此班", "TimerReset", "link")
             : pill(clock() > start(i) ? "已过" : "已排班"))
 }</div></section>`;
}
function summary() {
  const finished = mine().filter((r) => r.end);
  return `<section class="card summary">${head("本周工时", "Clock3", btn("go:pay", "明细", "ChevronRight", "link flip"))}
 <div class="amount">${dur(sum(finished, (r) => r.worked))}</div><small>已结算时长 · 共 ${finished.length} 班</small>
 <div class="between total"><span>结算合计</span><b>${money(sum(finished, (r) => r.cents))}</b></div></section>`;
}
function home() {
  let hr = wall(clock()).getUTCHours();
  if (day < 0)
    day = Math.min(
      6,
      Math.max(0, Math.floor((clock() - state.base) / 86400000)),
    );
  return (
    intro(
      (hr < 6
        ? "你好"
        : hr < 12
          ? "早上好"
          : hr < 14
            ? "中午好"
            : hr < 18
              ? "下午好"
              : "晚上好") +
        "，" +
        me().name +
        icon(hr < 18 ? "Sun" : "Moon", 31),
      (phone ? "机器人咖啡厅 · " : "机器人咖啡厅　·　") +
        date(clock(), true) +
        " " +
        weekday(clock()) +
        (phone ? " · 本周 " : "　·　这周安排了 ") +
        assignments().length +
        " 个班次",
    ) + `<div class="dashboard">${hero() + ready() + week() + summary()}</div>`
  );
}
const lessons = [
  [
    "设备与交接",
    "接班后，先与现场伙伴确认画面、声音和工作区。接待时先问好，再核对需求。发现画面卡顿或通道受阻，暂停设备操作并联系现场伙伴。双方确认后再恢复。",
    "画面突然卡住，接下来怎么做？",
    ["继续操作，等画面恢复", "暂停操作，联系现场伙伴"],
  ],
  [
    "休息与计时",
    "开始上岗后才会计时。离开工位前，与搭档交接并暂停计时。回来后选择继续，交班时结束上岗。班次到点自动停止，休息时段不计入工时。",
    "交接后准备休息，怎样记录工时？",
    ["先暂停计时，回来后继续", "让计时保持运行"],
  ],
];
function training() {
  const n = me().passed.length,
    i = Math.min(n, 1),
    [title, copy, q, opts] = lessons[i];
  return (
    intro("培训打卡", me().name + "　·　两节上岗前短课，一次通过即可保留记录") +
    `<div class="dashboard"><section class="card course">
 ${
   n < 2
     ? `<span class="overline">第 0${n + 1} 课　/　共 02 课</span><h2>${title}</h2><p>${copy}</p><hr><h3>${q}</h3>
 ${opts.map((t, k) => btn("answer:" + k, "<b>" + (k + 1) + "</b>" + t, "", "answer")).join("")}<p id="feedback" role="alert"></p><small>选择正确答案即可打卡。如需帮助，可以使用顶部朗读。</small>`
     : `<div class="success">${icon("CircleCheck", 52)}<h2>两课已通过</h2><p>打卡已保存。到班次时间就可以开始上岗。</p>${btn("go:home", "回到工作台", "ArrowRight", "primary flip")}</div>`
 }
 </section><div class="stack">${ready()}<section class="card">${head("复习课程", "BookOpen")}${lessons.map((l) => `<details><summary>${l[0]}</summary><p>${l[1]}</p></details>`).join("")}</section></div></div>`
  );
}
function ledger(rows, admin = false) {
  return rows.length
    ? rows
        .slice()
        .reverse()
        .map(
          (r) => `<article class="entry">
 <div class="between"><strong>${admin ? names(r.id) + "　" : ""}${date(r.start)}　${job(r.post)}</strong>${pill(r.approved ? "已核对" : r.end ? "待核对" : paused(r) ? "已暂停" : "进行中", r.approved ? "" : "warm")}</div>
 <div class="between"><span>${time(r.start, true)} – ${r.end ? time(r.end, true) : "尚未结束"}${r.auto ? " · 到点结束" : ""}</span><b>${r.end ? money(r.cents) : "计时中"}</b></div>
 <details><summary>工时明细 · <span data-work-post="${r.post}">${dur(elapsed(r))}</span></summary>
 ${r.spans.map(([a, b]) => `<p>${time(a, true)} – ${b === null ? "计时中" : time(b, true)}</p>`).join("")}
 ${r.end ? `<p>合计 ${(r.worked / 1000).toFixed(3)} 秒，扣除休息 ${((r.end - r.start - r.worked) / 1000).toFixed(3)} 秒。<br>有效秒数 × 36 ÷ 3600，结算 ${money(r.cents)}。</p>` : ""}
 </details>${admin && r.end && !r.approved ? btn("approve:" + r.post, "核对本班", "Check", "primary") : ""}</article>`,
        )
        .join("")
    : '<p class="empty">暂无工时记录。上岗后可以在这里查看明细。</p>';
}
function payment() {
  return (
    intro(
      "工时结算",
      me().name +
        "　·　" +
        date(state.base) +
        " 至 " +
        date(daily(6)) +
        "　·　" +
        (demo ? "演练账本" : "系统时钟账本"),
    ) +
    `<div class="dashboard"><section class="card">${head("我的记录", "ReceiptText", btn("csv", "导出明细", "Download", "link"))}${ledger(mine())}</section>
 <div class="stack">${summary()}${rules()}</div></div>`
  );
}
function rules() {
  return `<section class="card">${head("如何结算", "CircleHelp")}<p>示例时薪 ¥36.00。每班汇总有效毫秒，扣除休息，按时薪折算后四舍五入到分。计时器只显示整秒。</p><small>班末自动停止，重新打开也能接续。仅用于演示，不发放款项。</small></section>`;
}
function csv(all = false) {
  const rows = (all ? state.logs : mine()).filter((r) => r.end);
  if (!rows.length) return notify("暂无已结束的班次。");
  let lines = [
    "时钟,虚构员工,日期,岗位,开始,结束,有效秒,休息秒,示例时薪,结算元,复核状态",
    ...rows.map((r) =>
      [
        demo ? "演练" : "系统",
        names(r.id),
        date(r.start, true),
        job(r.post),
        time(r.start, true),
        time(r.end, true),
        r.worked / 1000,
        (r.end - r.start - r.worked) / 1000,
        36,
        (r.cents / 100).toFixed(2),
        r.approved ? "已核对" : "待核对",
      ].join(","),
    ),
  ];
  download("工时", lines);
}
function download(name, lines) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\ufeff" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8",
    }),
  );
  link.download = "同班-" + (demo ? "演练" : "系统") + "-" + name + ".csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
function render(focus = false) {
  if (!state.staff[user - 1]) user = 1;
  header();
  main.innerHTML =
    (page === "admin"
      ? admin()
      : page === "train"
        ? training()
        : page === "pay"
          ? payment()
          : home()) +
    (!phone && clock() >= daily(7)
      ? `<section class="card"><p>本周已结束。请先导出工时，再进入下一周。</p>${btn("newWeek", "开启新周期", "CalendarPlus", "primary")}</section>`
      : "");
  document.title = navs[page][1] + " · 同班";
  mountShortcut();
  if (focus) {
    if (!quickMode || document.activeElement !== $("#quickBarText"))
      $("h1").focus({ preventScroll: true });
    scrollTo(0, 0);
  }
}
function go(p) {
  if (!Object.hasOwn(navs, p)) return;
  if (panel.open) panel.close();
  window.speechSynthesis?.cancel();
  if (p !== page) tab = "board";
  page = p;
  history.replaceState(null, "", "#" + p);
  render(true);
}
window.addEventListener("hashchange", () => {
  if (state) go(location.hash.slice(1));
});
function install(s) {
  state = s;
  if (phone) user = s.uid;
  stamp = performance.now();
}
async function load(initial = false) {
  if (phone && !handsetTicket) {
    if (initial) showPairForm();
    return;
  }
  if (busy || (!initial && (panel.open || editing || document.hidden))) return;
  try {
    let res = await requestAPI(endpoint, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw Error();
    let s = await res.json();
    if (busy || (!initial && (panel.open || editing))) return;
    if (!state || s.rev > state.rev) {
      install(s);
      render();
      if (!initial) notify("班表或工时已更新。");
    } else if (s.rev === state.rev) install(s);
  } catch {
    if (phone && !handsetTicket) return;
    if (initial)
      main.innerHTML =
        "<h1>连接不到同班</h1><p>请检查本机启动窗口，再试一次。</p>" +
        btn("retry", "重试", "RefreshCw", "primary");
    else notify("本机服务连接中断。恢复后请核对计时。");
  }
}
async function update(action, extra = {}, message = "", target = "") {
  if (busy) return;
  busy = true;
  try {
    const res = await requestAPI(endpoint, {
      method: "POST",
      headers: { "X-Tongban": "34", "Content-Type": "application/json" },
      body: JSON.stringify({ id: user, rev: state.rev, action, ...extra }),
      signal: AbortSignal.timeout(8000),
    });
    const data = await res.json();
    if (res.status === 409) {
      panel.close();
      editing = false;
      install(await (await requestAPI(endpoint)).json());
      render(true);
      notify(data.error);
      return;
    }
    if (!res.ok) {
      restoreBar = false;
      if (action === "train" && $("#feedback"))
        $("#feedback").textContent = data.error;
      else notify(data.error);
      return;
    }
    const oldFocus = document.activeElement?.dataset.act;
    install(data);
    panel.close();
    editing = false;
    if (action === "schedule")
      message = phone
        ? "已更新本人的可用时段并重排。"
        : "已重排 " +
          state.verified +
          " 个岗位，变动 " +
          state.delta.length +
          " 岗。";
    if (action === "advance" && !active()) message = "到达班末，已停止并结算。";
    if (action === "reset") {
      user = 1;
      day = 0;
      remember(room + ".id", 1);
      tab = "board";
    }
    if (action === "jump") day = Math.floor(extra.post / 10);
    if (target) go(target);
    else {
      render();
      let fallback = {
        start: "pause",
        pause: "resume",
        resume: "pause",
        train: "answer:0",
      }[action];
      let el =
        (oldFocus && document.querySelector('[data-act="' + oldFocus + '"]')) ||
        document.querySelector('[data-act="' + fallback + '"]') ||
        $("h1");
      if (!quickMode || document.activeElement !== $("#quickBarText"))
        el.focus({ preventScroll: true });
    }
    if (message) notify(message);
  } catch {
    notify("操作结果未确认，请刷新后核对记录。");
  } finally {
    busy = false;
    if (quickMode && document.activeElement?.matches("[data-act],h1"))
      restoreInput();
  }
}
function settings() {
  const mode = demo ? "演练时间" : "系统时间";
  modal(
    "时间与数据",
    `<p>${mode}　·　${fmt(clock())}（北京时间）</p>
 <p>${demo ? "演练按正常速度计时，可以跳到自己的班次或快进 15 分钟。切换班次会同步改变演练里所有人的时间。" : "跟随这台电脑的实际时间，无法快进或跳班。"}</p>
 <p>两套账本分别保存，均为虚构员工。在另一套账本中，当前计时仍会继续。</p>
 <div class="row"><a class="button primary" href="./?room=${demo ? "system" : "demo"}">切换到${demo ? "系统" : "演练"}时间</a>${demo ? btn("resetBox", "新建演练", "RotateCcw", "line") : ""}</div>`,
  );
}
function action(key) {
  const [k, v] = key.split(":"),
    n = Number(v);
  if (k === "close") {
    endIntent = null;
    stopVoice();
    return panel.close();
  }
  if (
    [
      "devices",
      "issue",
      "revoke",
      "revokeNow",
      "deviceInfo",
      "disconnect",
    ].includes(k)
  )
    return pairAction(k);
  if (["advisor", "topic", "ask", "match", "readAnswer"].includes(k))
    return guideAction(k, v);
  if (k === "keys") return setQuick(!quickMode, !quickMode);
  if (k === "retry") return load(true);
  if (k === "go") return go(v);
  if (k === "day") {
    day = n;
    $(".week").outerHTML = week();
    $(".chosen").focus({ preventScroll: true });
    return notify($(".shift").innerText.replace(/\n/g, "，"));
  }
  if (k === "theme")
    return modal(
      "界面外观",
      '<p>工作台和管理端共用，选择会保存在此浏览器。</p><div class="stack">' +
        Object.entries(themes)
          .map(([id, name]) =>
            btn(
              "look:" + id,
              name,
              theme === id
                ? "CircleCheck"
                : {
                    native: "Coffee",
                    light: "Sun",
                    dark: "Moon",
                    auto: "Monitor",
                  }[id],
              theme === id ? "primary" : "line",
              'aria-pressed="' + (theme === id) + '"',
            ),
          )
          .join("") +
        "</div>",
    );
  if (k === "look") {
    theme = v;
    look();
    panel.close();
    return notify("外观已设为" + themes[theme]);
  }
  if (k === "big") {
    big = !big;
    look();
    $("[data-act=big]").setAttribute("aria-pressed", big);
    return notify(big ? "已打开大字" : "已恢复标准字号");
  }
  if (k === "user")
    return modal(
      "切换虚构员工",
      `<p>仅供演示。每个人的打卡和工时单独保存。</p><div class="people">${state.staff.map((p) => btn("who:" + p.id, p.name, p.id === user ? "Check" : "", p.id === user ? "primary" : "line")).join("")}</div>`,
    );
  if (k === "who") {
    user = n;
    day = -1;
    remember(room + ".id", n);
    go("home");
    return notify("当前员工 " + names(n));
  }
  if (k === "mode") return settings();
  if (k === "resetBox")
    return confirmBox(
      "新建演练？",
      "当前演练将归档，回到林晓的第一班。当前界面将不再显示旧记录。如需保留明细，请先导出。系统时间账本不受影响。",
      "新建演练",
      "reset",
    );
  if (k === "reset") return update(k, {}, "已回到演练第一班。", "home");
  if (k === "newWeek")
    return confirmBox(
      "启用新周期？",
      "保留可用时段和培训记录，从今天起重新排七天。请先导出本周明细。",
      "确认换周",
      "next",
    );
  if (k === "next") {
    day = -1;
    return update(k, {}, "新周期已启用。", "home");
  }
  if (k === "answer") {
    if (page !== "train" || me().passed.length >= 2)
      return notify("先打开待完成的课程。");
    return update(
      "train",
      { lesson: me().passed.length, answer: n },
      me().passed.length ? "两课打卡完成。" : "已通过第一课，继续第二课。",
    );
  }
  if (k === "jump")
    return update(k, { post: n }, "已切换到所选演练班次。", "home");
  if (k === "start")
    return update(k, { post: current() }, "上岗成功，已开始计时。", "home");
  if (["pause", "resume", "advance"].includes(k))
    return update(
      k,
      {},
      {
        pause: "已暂停，休息时间不会计入。",
        resume: "已继续计时。",
        advance: "全店演练已快进 15 分钟。",
      }[k],
    );
  if (k === "finish") {
    if (!active()) return notify("没有进行中的班次。");
    endIntent = [user, active().post, state.rev, Date.now()];
    confirmBox(
      "结束上岗并结算？",
      "当前有效时长 " + dur(elapsed(active())) + "。结束后本班不能再次上岗。",
      "确认结束",
      "confirmEnd",
    );
    if (phone) return;
    panel
      .querySelector(".row")
      .insertAdjacentHTML(
        "beforeend",
        btn("listen", "语音确认", "Mic", "line"),
      );
    panel.insertAdjacentHTML(
      "beforeend",
      "<small>也可点击语音确认，说“确认结束”。</small>",
    );
    return;
  }
  if (k === "confirmEnd") {
    if (
      !panel.open ||
      !endIntent ||
      endIntent[0] !== user ||
      endIntent[1] !== active()?.post ||
      endIntent[2] !== state.rev ||
      Date.now() - endIntent[3] > 60000
    ) {
      panel.close();
      return notify("请重新选择结束上岗。");
    }
    endIntent = null;
    return update("finish", {}, "已生成本班结算明细。", "pay");
  }
  if (k === "csv") return csv();
  if (
    [
      "voice",
      "read",
      "listen",
      "stop",
      "command",
      "about",
      "runvoice",
    ].includes(k)
  )
    return voiceAction(k, v);
  if (["edit", "save", "clear"].includes(k)) return availabilityAction(k, v);
  if (!phone) adminAction(k, v);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]"),
    a = e.target.closest("nav a,.brand");
  if (a && state) {
    e.preventDefault();
    go(a.hash.slice(1));
  }
  if (e.target.closest(".skip")) {
    e.preventDefault();
    main.focus();
  }
  if (b && !busy) action(b.dataset.act);
});
panel.addEventListener("close", () => {
  if (panel.open) return;
  editing = false;
  endIntent = null;
  stopVoice();
  if ($("#pairSecret")) $("#pairSecret").textContent = "";
  $("#dialogBar")?.remove();
  if (quickMode && state) mountShortcut();
});
document.addEventListener("keydown", (e) => {
  if (
    !e.isComposing &&
    e.keyCode !== 229 &&
    !e.defaultPrevented &&
    !e.target.closest("input,textarea,select,[contenteditable]") &&
    e.altKey &&
    !e.ctrlKey &&
    !e.metaKey &&
    e.code === "KeyM" &&
    !e.repeat &&
    state
  ) {
    e.preventDefault();
    if (!panel.open) action("voice");
    if (!phone && $("[data-act=listen]")) action("listen");
  }
});
let lastSlot;
setInterval(() => {
  if (!state) return;
  if ($("#time")) $("#time").textContent = time(clock(), true);
  if ($("#counter") && active())
    $("#counter").textContent = dur(elapsed(active()));
  document.querySelectorAll("[data-work-post]").forEach((el) => {
    const r = byPost(+el.dataset.workPost);
    if (r && !r.end && !paused(r)) el.textContent = dur(elapsed(r));
  });
  const slot = Math.floor(clock() / 3600000);
  if (lastSlot !== slot) {
    if (lastSlot !== undefined && !panel.open && !busy && page === "home")
      render();
    lastSlot = slot;
  }
}, 400);
setInterval(() => load(), 4500);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) load();
});
window.addEventListener("DOMContentLoaded", () => load(true));
