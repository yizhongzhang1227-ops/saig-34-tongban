"use strict";
// Employee keyboard mode is available to anyone from the mobile toolbar.
// Commands are limited to the currently visible controls and respect their disabled state.
const shortcutLabels = {
  "go:home": ["H", "工作台"],
  "go:train": ["T", "培训"],
  "go:pay": ["W", "工时"],
  advisor: ["A", "助手"],
  theme: ["M", "外观"],
  big: ["B", "大字"],
  "answer:0": ["1", "第一项"],
  "answer:1": ["2", "第二项"],
  start: ["S", "上岗"],
  pause: ["P", "暂停"],
  resume: ["R", "继续"],
  finish: ["E", "下岗"],
  confirmEnd: ["OK", "确认结束"],
  close: ["X", "关闭"],
  "look:native": ["N", "原生"],
  "look:auto": ["F", "跟随系统"],
  "look:light": ["L", "浅色"],
  "look:dark": ["D", "深色"],
  "topic:shift": ["1", "班次"],
  "topic:training": ["2", "培训"],
  "topic:hours": ["3", "工时"],
  ask: ["Q", "发送摘要"],
  readAnswer: ["V", "朗读回答"],
  deviceInfo: ["I", "配对详情"],
  disconnect: ["OUT", "退出此手机"],
};
let quickMode = phone && read("quick") === "true";
let restoreBar = quickMode;
function visibleShortcuts() {
  const root = panel.open ? panel : document;
  const items = new Map();
  for (const el of root.querySelectorAll("button[data-act],nav a")) {
    const id = el.dataset.act || "go:" + el.hash.slice(1);
    if (!shortcutLabels[id] || items.has(id) || !el.getClientRects().length)
      continue;
    items.set(id, el);
  }
  return [...items].sort(([a], [b]) => rank(a) - rank(b));
  function rank(id) {
    if (
      [
        "start",
        "pause",
        "resume",
        "finish",
        "confirmEnd",
        "answer:0",
        "answer:1",
      ].includes(id)
    )
      return 0;
    if (id === "close" || id === "deviceInfo") return 3;
    return 1;
  }
}
function shortcutHint(form) {
  const list = visibleShortcuts();
  const hint = form.querySelector("small");
  const text = list.map(([id]) => shortcutLabels[id].join("\u00a0")).join("　");
  if (hint.textContent !== text) hint.textContent = text;
}
function restoreInput() {
  if (!quickMode || !state || !restoreBar) return;
  const bar = panel.open ? panel.querySelector(".shortcut") : $("#quickBar");
  if (!bar) return;
  const field = bar.querySelector("input");
  if (document.activeElement !== field) field.focus({ preventScroll: true });
  restoreBar = false;
}
function setQuick(enabled, focus = false) {
  if (!phone) return;
  quickMode = enabled;
  remember("quick", enabled);
  const toggle = $('[data-act="keys"]');
  if (toggle) toggle.setAttribute("aria-pressed", String(enabled));
  if (!enabled) {
    document.querySelectorAll(".shortcut").forEach((e) => e.remove());
    restoreBar = false;
    return;
  }
  restoreBar = focus;
  if (state) mountShortcut();
}
function mountShortcut() {
  if (!quickMode || !phone || !state) return;
  const parent = panel.open ? panel : document.body;
  const id = panel.open ? "dialogBar" : "quickBar";
  let bar = parent.querySelector("#" + id);
  if (!bar) {
    bar = document.createElement("form");
    bar.id = id;
    bar.className = "shortcut";
    bar.setAttribute("aria-label", "快捷口令");
    bar.innerHTML = `<div class="keyRow"><label for="${id}Text">快捷口令</label>
    <input id="${id}Text" type="text" maxlength="25" aria-describedby="${id}Hint" placeholder="输入文字或字母" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false">
    <button type="submit">执行</button></div><small id="${id}Hint"></small>`;
    if (panel.open) panel.firstElementChild.after(bar);
    else $("#bar").after(bar);
    const field = bar.querySelector("input");
    guardHardwareEntry(field, /^[a-z0-9]$/i);
    let composing = false;
    field.addEventListener("compositionstart", () => (composing = true));
    field.addEventListener("compositionend", () => (composing = false));
    field.onkeydown = (e) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        composing ||
        e.keyCode === 229 ||
        e.key !== "Enter"
      )
        return;
      e.preventDefault();
      if (!e.repeat) bar.requestSubmit();
    };
    bar.onsubmit = (e) => {
      e.preventDefault();
      if (composing || busy || !state || !quickMode) return;
      const text = field.value
        .normalize("NFKC")
        .trim()
        .replace(/[。！？! ]+$/g, "")
        .toUpperCase();
      if (!text) return;
      const choices = visibleShortcuts();
      const choice = choices.find(
        ([name, el]) =>
          shortcutLabels[name].includes(text) ||
          el.innerText.trim() === text ||
          (Object.hasOwn(commands, text) && commands[text] === name),
      );
      if (!choice || choice[1].disabled) {
        notify("请使用下方当前可用的口令。");
        field.select();
        return;
      }
      field.value = "";
      restoreBar = true;
      // Use the same native controls as a tap, including the confirmation dialog.
      choice[1].click();
      if (!busy) restoreInput();
    };
  }
  shortcutHint(bar);
  restoreInput();
}
function resetShortcuts() {
  document.querySelectorAll(".shortcut").forEach((el) => el.remove());
  restoreBar = false;
}
document.addEventListener("keydown", (e) => {
  if (
    !phone ||
    !state ||
    e.isComposing ||
    e.keyCode === 229 ||
    e.repeat ||
    e.defaultPrevented
  )
    return;
  if (e.altKey && e.code === "KeyK" && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    setQuick(true, true);
  }
});
