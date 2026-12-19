"use strict";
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
function availabilityAction(k, v) {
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
}
