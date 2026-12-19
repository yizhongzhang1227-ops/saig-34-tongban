"use strict";
function admin() {
  const done = state.logs.filter((r) => r.end),
    counts = state.staff.map(
      (p) => state.plan.filter((x) => x === p.id).length,
    );
  const tabs = {
    board: "七日班表",
    people: "员工时段",
    paylog: "结算复核",
    audit: "操作记录",
  };
  let stats = [
    ["CalendarCheck", "已排岗位", state.verified + " / 70"],
    [
      "Users",
      "每人班次",
      Math.min(...counts) + " – " + Math.max(...counts) + " 班",
    ],
    [
      "ShieldCheck",
      "时段冲突",
      70 - state.verified - state.plan.filter((x) => x === null).length + " 项",
    ],
    ["FileCheck2", "待核对", done.filter((r) => !r.approved).length + " 笔"],
  ];
  return (
    intro(
      "排班管理",
      date(state.base, true) +
        " 至 " +
        date(daily(6)) +
        "　·　20 位虚构员工，每日 5 段双岗",
    ) +
    `<section aria-label="排班概览" class="stats">${stats.map(([ic, t, v]) => `<div class="card"><span class="tile">${icon(ic, 25)}</span><div><small>${t}</small><strong>${v}</strong></div></div>`).join("")}</section>
 <div class="between tabbar"><div class="row tabs">${Object.entries(tabs)
   .map(([k, t]) =>
     btn(
       "tab:" + k,
       t,
       "",
       tab === k ? "primary" : "",
       'aria-pressed="' + (tab === k) + '"',
     ),
   )
   .join("")}</div>
 <div class="row">${tab === "paylog" ? btn("csvall", "导出结算", "Download", "line") : btn("export", "导出班表", "Download", "line")}${btn("plan", "自动排班", "CalendarCog", "primary")}</div></div>
 ${tab === "board" ? board() : tab === "people" ? staffList() : tab === "paylog" ? `<div class="dashboard"><section class="card">${head("全部工时", "Wallet", pill((demo ? "演练" : "系统") + "账本"))}${ledger(state.logs, true)}</section><div class="stack"><section class="card">${head("本周结算", "ReceiptText")}<div class="amount">${money(sum(done, (r) => r.cents))}</div><p>有效工时 ${dur(sum(done, (r) => r.worked))}　·　共 ${done.length} 班</p></section>${rules()}</div></div>` : audit()}`
  );
}
function board() {
  const delta = state.delta || [],
    vacant = state.plan
      .map((p, i) => (p === null ? i : -1))
      .filter((i) => i >= 0);
  return `<div class="boardlayout"><section class="card board">${head("岗位安排", "CalendarRange", pill(state.locked.length + " 岗已锁定"))}
 <div class="scroll" role="region" aria-label="按方向键可横向查看班表" tabindex="0"><table><caption class="sr">每日两岗班次，选择员工可查看和更新可用时段</caption>
 <thead><tr><th scope="col">时段</th>${Array.from({ length: 7 }, (_, d) => `<th scope="col">${weekday(daily(d))}<small>${date(daily(d))}</small></th>`).join("")}</tr></thead>
 <tbody>${Array.from(
   { length: 5 },
   (_, w) =>
     `<tr><th scope="row">${pad(w * 2 + 9)}:00<small>至 ${w * 2 + 11}:00</small></th>` +
     Array.from({ length: 7 }, (_, d) => {
       let idx = d * 10 + w * 2;
       return (
         "<td>" +
         [idx, idx + 1]
           .map((i) => {
             let id = state.plan[i],
               locked = state.locked.includes(i),
               change = delta.find((row) => row[0] === i);
             return !id
               ? '<span class="vacant">空缺</span>'
               : btn(
                   "edit:" + id,
                   (locked ? "✓ " : "") + names(id),
                   "",
                   "cell " + (i % 2 ? "brew " : "") + (change ? "changed" : ""),
                   `aria-label="${date(start(i))} ${range(i)} ${job(i)} ${names(id)}${locked ? " 已锁定" : ""}，查看时段"`,
                 );
           })
           .join("") +
         "</td>"
       );
     }).join("") +
     "</tr>",
 ).join("")}</tbody></table></div>
 <div class="legend"><span>上行 · 迎宾接待</span><span>下行 · 咖啡出品</span><span>✓ 已锁定</span></div></section>
 <aside class="stack"><section class="card">${head("排班检查", "ShieldCheck")}<p>${state.verified} 岗通过时段和上限检查，${vacant.length ? "<b>" + vacant.length + " 岗空缺。</b>" : "所有岗位已排满。"}</p><small>每人每天最多一班。先尽量排满，再均分班次并保留原安排。已计时和到期岗位锁定。</small>
 ${vacant.length ? "<details open><summary>空缺明细</summary>" + vacant.map((i) => "<p>" + date(start(i)) + " " + range(i) + " " + job(i) + "</p>").join("") + "</details>" : ""}
 </section><section class="card">${head("最近一次排班", "History")}<p>${state.delta ? "变动 " + delta.length + " 岗" : "初始排班已生成"}</p>
 ${delta.map(([i, a, b]) => `<div class="diff"><small>${date(start(i))} ${range(i)} · ${job(i)}</small>${names(a)} → ${names(b)}</div>`).join("") || "<small>点班表上的名字可以调整可用时段。金色边框标出刚刚调整的岗位。</small>"}</section></aside></div>`;
}
function staffList() {
  return `<section class="card">${head("员工时段", "Users", pill("20 人"))}<p>只记录可工作时间和接班上限，无需说明原因。选择员工查看或修改。</p><div class="roster">
 ${state.staff.map((p) => `<button data-act="edit:${p.id}" class="person"><span class="avatar">${p.name[1]}</span><span><strong>${p.name}　${state.plan.filter((v) => v === p.id).length}/${p.limit} 班</strong><small>${p.available.length} 段可用 · 培训 ${p.passed.length}/2</small></span>${icon("ChevronRight", 18)}</button>`).join("")}</div></section>`;
}
function audit() {
  return `<section class="card">${head("本周期操作记录", "History", pill("SQLite · 版本 " + state.rev))}<p>按保存顺序显示最近 150 项。演练允许跳转到未完成的班次，时间可能不连续。</p>
 ${state.events.map((e) => `<div class="between diff"><span>${fmt(e.at)}　·　${e.id ? names(e.id) : "全店"}</span><strong>${e.name}</strong><span>${e.post != null ? date(start(e.post)) + " " + range(e.post) + " " + job(e.post) : ""}</span></div>`).join("") || "<p>还没有操作记录。</p>"}</section>`;
}
function edit(id) {
  selected = id;
  editing = true;
  const p = state.staff[id - 1];
  const locks = state.locked
    .filter((i) => state.plan[i] === id)
    .map((i) => Math.floor(i / 2));
  modal(
    p.name + "的可用时段",
    `<p>选中表示可工作。每格两小时，同一天最多安排一班。已锁定的班次不能移除。</p>
 <div class="slotGrid"><span>开始</span>${[9, 11, 13, 15, 17].map((h) => "<span>" + pad(h) + "时</span>").join("")}
 ${Array.from(
   { length: 7 },
   (_, d) =>
     `<span>${date(daily(d))}</span>` +
     Array.from({ length: 5 }, (_, w) => {
       const a = d * 5 + w;
       return `<label><input type="checkbox" value="${a}" aria-label="${date(daily(d))} ${weekday(daily(d))} ${range(a * 2)}" ${p.available.includes(a) ? "checked" : ""} ${locks.includes(a) ? "disabled" : ""}><span>${icon("Check", 22)}</span></label>`;
     }).join(""),
 ).join("")}</div>
 <div class="between"><label>本周接班上限 <select id="limit">${Array.from({ length: 8 }, (_, n) => `<option ${p.limit === n ? "selected" : ""} ${n < locks.length ? "disabled" : ""} value="${n}">${n} 班</option>`).join("")}</select></label>${btn("clear", "清空可改时段", "", "link")}</div>
 <p>保存后将自动重排全店班表，优先保留原时段。可以不选择任何时段。</p>
 <div class="row">${btn("save", "保存并重排", "Check", "primary")}${btn("close", "取消", "", "line")}</div>`,
  );
}
function adminAction(k, v) {
  const n = Number(v);
  if (k === "edit") return edit(n);
  if (k === "clear")
    return panel
      .querySelectorAll("input:not(:disabled)")
      .forEach((c) => (c.checked = false));
  if (k === "save")
    return update(
      "schedule",
      {
        who: selected,
        available: Array.from(panel.querySelectorAll("input:checked")).map(
          (c) => +c.value,
        ),
        limit: +$("#limit").value,
      },
      "",
      page === "home" ? "home" : "admin",
    );
  if (k === "tab") {
    tab = v;
    render();
    document
      .querySelector('[data-act="tab:' + tab + '"]')
      .focus({ preventScroll: true });
    return;
  }
  if (k === "plan")
    return confirmBox(
      "重新自动排班？",
      "将使用全部 20 位员工当前的可用时段和上限。已经计时和到期的岗位保持不变，无人可接的岗位保留空缺。",
      "确认排班",
      "replan",
    );
  if (k === "replan") {
    tab = "board";
    return update("schedule", {}, "", "admin");
  }
  if (k === "approve") {
    const r = byPost(n);
    return confirmBox(
      "确认工时核对无误？",
      names(r.id) +
        "　" +
        date(r.start) +
        "　" +
        dur(r.worked) +
        "　" +
        money(r.cents) +
        "。本操作只记录核对状态。",
      "确认核对",
      "checked:" + n,
    );
  }
  if (k === "checked")
    return update("approve", { post: n, id: byPost(n).id }, "已记录核对结果。");
  if (k === "csvall") return csv(true);
  if (k === "export")
    return download("七日班表", [
      "日期,开始,结束,岗位,员工,状态",
      ...state.plan.map((p, i) =>
        [
          date(start(i), true),
          time(start(i)),
          time(start(i) + 7200000),
          job(i),
          names(p),
          state.locked.includes(i) ? "锁定" : p ? "已排" : "空缺",
        ].join(","),
      ),
    ]);
}
