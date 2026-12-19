"use strict";
const phone = document.documentElement.dataset.phone === "true";
let handsetTicket = "",
  handsetRoom = "demo",
  connecting = false;
if (phone) {
  try {
    handsetTicket = sessionStorage.getItem("tb34.ticket") || "";
    handsetRoom =
      sessionStorage.getItem("tb34.room") === "system" ? "system" : "demo";
  } catch {}
}
function resetTicket() {
  try {
    sessionStorage.removeItem("tb34.ticket");
    sessionStorage.removeItem("tb34.room");
  } catch {}
  handsetTicket = "";
  handsetRoom = "demo";
}
async function requestAPI(path, opts = {}) {
  const headers = { ...opts.headers };
  const sentWith = phone ? handsetTicket : "";
  if (sentWith) headers["X-Device"] = sentWith;
  const res = await fetch(path, {
    ...opts,
    headers,
    cache: "no-store",
    redirect: "error",
  });
  if (sentWith && sentWith !== handsetTicket) {
    throw new Error("原会话已结束，请核对当前页面。");
  }
  if (sentWith && res.status === 401) {
    resetTicket();
    window.speechSynthesis?.cancel();
    state = null;
    panel.close();
    showPairForm("配对已失效，请向电脑重新获取配对码。");
    throw Error("unpaired");
  }
  return res;
}
async function postJson(path, obj, timeout = 8000) {
  const res = await requestAPI(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Tongban": "34" },
    signal: AbortSignal.timeout(timeout),
    body: JSON.stringify(obj),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "请求失败，请稍后再试。");
  return data;
}
const themeButton = () =>
  btn(
    "theme",
    "<span>外观</span>",
    "Palette",
    "appearance",
    'aria-label="外观"',
  );
// Some hardware keyboards deliver down/up without text straight after a dialog.
// Recover just that editable key on release, never a shortcut or IME composition.
function guardHardwareEntry(input, allowed) {
  let pending = null;
  const cancel = () => {
    pending = null;
  };
  for (const event of [
    "input",
    "blur",
    "compositionstart",
    "paste",
    "beforeinput",
  ])
    input.addEventListener(event, cancel);
  input.addEventListener("keydown", (e) => {
    cancel();
    if (
      e.repeat ||
      e.defaultPrevented ||
      e.isComposing ||
      e.keyCode === 229 ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      !allowed.test(e.key) ||
      input.readOnly
    )
      return;
    pending = {
      key: e.key,
      start: input.selectionStart,
      end: input.selectionEnd,
    };
  });
  input.addEventListener("keyup", (e) => {
    const missed = pending;
    cancel();
    if (
      !missed ||
      e.defaultPrevented ||
      e.isComposing ||
      e.keyCode === 229 ||
      e.key !== missed.key ||
      document.activeElement !== input ||
      input.readOnly ||
      input.selectionStart !== missed.start ||
      input.selectionEnd !== missed.end ||
      (missed.start === missed.end && input.value.length >= input.maxLength)
    )
      return;
    input.setRangeText(missed.key, missed.start, missed.end, "end");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
function showPairForm(message = "") {
  if (!phone) return;
  resetShortcuts();
  if ($("#pairNumber")) {
    if (message) $("#joinError").textContent = message;
    return;
  }
  $("#bar").innerHTML =
    `<div class="wrap between joinBar"><a class="brand" href="./"><img src="./mark.svg" width="41" alt="">同班</a><div class="row">${btn("big", "大字", "", "", "aria-pressed=" + big)}${themeButton()}</div></div>`;
  $("#footer").innerHTML = "";
  $("#notice").textContent = "";
  document.title = "配对手机 · 同班";
  main.innerHTML = `<section class="join card">
    <div class="joinArt"><img src="./cafe.svg" alt=""></div>
    <div class="joinContent">${pill("员工端 · 本地网络")}<h1>连接咖啡厅</h1>
    <p id="pairHelp">电脑上点「手机扫码」生成配对码，5 分钟内有效。</p>
    <form id="pairForm" novalidate>
    <div class="between"><label for="pairNumber">8 位配对码</label><button id="focusCode" type="button" class="link">点此输入</button></div>
    <input id="pairNumber" type="text" aria-describedby="pairHelp joinError" autocomplete="one-time-code" inputmode="numeric" required pattern="[0-9]{8}" maxlength="20" placeholder="可粘贴或直接输入">
    <p id="joinError" role="alert"></p>
    <button class="primary" id="joinNow" type="submit">${icon("Laptop")}配对并进入</button></form>
    <small id="quickHelp">外接键盘按回车配对，进入后可用快捷口令。随时点「键盘」收起。</small>
    <details id="keypad"><summary>键盘没弹出？点这里用数字键</summary>
    <div class="padGrid">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "清空", 0, "退格"].map((x) => '<button type="button" data-digit="' + x + '">' + x + "</button>").join("")}</div></details>
    <small>同一可信 Wi-Fi · HTTP 未加密。请勿输入真实身份信息。</small></div></section>`;
  const number = $("#pairNumber"),
    form = $("#pairForm"),
    submit = $("#joinNow"),
    notice = $("#joinError");
  notice.textContent = message;
  let composing = false,
    keyboardEntry = false;
  function normalizeCode() {
    if (composing) return;
    const before = number.value,
      cursor = number.selectionStart ?? before.length;
    const clean = (v) => v.normalize("NFKC").replace(/[\s-]/g, "");
    if (before !== clean(before)) {
      number.value = clean(before);
      const point = clean(before.slice(0, cursor)).length;
      number.setSelectionRange(point, point);
    }
    number.removeAttribute("aria-invalid");
    notice.textContent = "";
  }
  function place() {
    number.focus({ preventScroll: true });
  }
  number.autofocus = true;
  guardHardwareEntry(number, /^[0-9]$/);
  $("#focusCode").onclick = () => {
    place();
    number.select();
  };
  number.addEventListener("compositionstart", () => (composing = true));
  number.addEventListener("compositionend", () => {
    composing = false;
    normalizeCode();
  });
  number.addEventListener("input", normalizeCode);
  form.addEventListener("keydown", (e) => {
    if (
      e.defaultPrevented ||
      e.isComposing ||
      composing ||
      e.keyCode === 229 ||
      e.repeat ||
      e.target !== number ||
      e.key !== "Enter"
    )
      return;
    e.preventDefault();
    keyboardEntry = true;
    form.requestSubmit();
  });
  $("#keypad").addEventListener("click", (e) => {
    const digit = e.target.dataset.digit;
    if (!digit || connecting) return;
    if (digit === "清空") number.value = "";
    else if (digit === "退格") number.value = number.value.slice(0, -1);
    else if (number.value.length < 8) number.value += digit;
    normalizeCode();
    notice.textContent = "已输入 " + number.value.length + " 位。";
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (connecting || composing) return;
    normalizeCode();
    if (!/^[0-9]{8}$/.test(number.value)) {
      notice.textContent =
        "请输入完整的 8 位数字。已输入 " + number.value.length + " 个字符。";
      number.setAttribute("aria-invalid", "true");
      place();
      return;
    }
    connecting = true;
    submit.disabled = true;
    number.readOnly = true;
    notice.textContent = "正在核对配对码…";
    try {
      const data = await postJson("/api/pair", { code: number.value });
      handsetTicket = data.token;
      try {
        sessionStorage.setItem("tb34.ticket", data.token);
        sessionStorage.setItem("tb34.room", data.room);
      } catch {}
      if (keyboardEntry) setQuick(true, true);
      setRoom(data.room);
      number.value = "";
      page = "home";
      day = -1;
      history.replaceState(null, "", "/#home");
      await load(true);
    } catch (error) {
      notice.textContent =
        error.message.includes("配对") || error.message.includes("尝试")
          ? error.message
          : "没有连上电脑，请核对 Wi-Fi 和当前地址。";
      number.select();
    } finally {
      connecting = false;
      submit.disabled = false;
      number.readOnly = false;
    }
  };
  if (document.activeElement === document.body) place();
}
// Only the idle pairing screen accepts external numeric keys outside a field.
// Never intercept browser shortcuts, composition, or input directed at a control.
document.addEventListener(
  "keydown",
  (e) => {
    if (
      !phone ||
      handsetTicket ||
      connecting ||
      panel.open ||
      e.defaultPrevented ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      e.shiftKey ||
      e.repeat ||
      e.isComposing ||
      e.keyCode === 229
    )
      return;
    const field = $("#pairNumber");
    if (
      !field ||
      ![document.body, document.documentElement, main].includes(e.target)
    )
      return;
    if (/^[0-9]$/.test(e.key) || e.key === "Backspace") {
      e.preventDefault();
      field.focus({ preventScroll: true });
      if (e.key === "Backspace") field.value = field.value.slice(0, -1);
      else if (field.value.length < 8) field.value += e.key;
      field.dispatchEvent(new Event("input", { bubbles: true }));
    } else if (e.key === "Enter" && field.value) {
      e.preventDefault();
      field.form.requestSubmit();
    }
  },
  true,
);
async function devices() {
  modal("手机扫码", '<div id="deviceBox"><p>正在检查本机入口…</p></div>');
  const box = $("#deviceBox");
  try {
    const res = await requestAPI("/api/devices");
    if (!res.ok) throw Error();
    const data = await res.json();
    if (!panel.open || !box.isConnected) return;
    if (!data.url) {
      box.innerHTML =
        "<p>请在手机浏览器打开同一网址，直接使用移动端布局。每个浏览器的班表独立。需要跨设备实时联动时，请从 GitHub 启动完整版，再用手机扫码配对。</p>";
      return;
    }
    box.innerHTML = `<p>让手机连接同一 Wi-Fi 后扫码，再输入一次性配对码。</p>
    <div class="qrBlock"><canvas id="pairQr" role="img" aria-label="手机入口二维码"></canvas><a id="lanAddress" target="_blank" rel="noreferrer"></a></div>
    <div class="pairMeta"><b>${me().name} · ${demo ? "演练时间" : "系统时间"}</b>${pill("只开放本人工作台")}</div>
    <div id="pairSecret" role="status"></div><div class="row">${btn("issue", "生成配对码", "Laptop", "primary")}${btn("revoke", "撤销全部配对", "X", "line")}</div>
    <p><span id="connections" role="status"></span> · 码限用一次，5 分钟内有效。会话 2 小时后失效。</p>
    <small>二维码只含网址。仅在可信同网演示，HTTP 未加密。管理、全店快进和切换身份仅在电脑上使用。</small>`;
    renderQR($("#pairQr"), data.url);
    $("#lanAddress").textContent = data.url;
    $("#lanAddress").href = data.url;
    watchDevices(box, data);
  } catch {
    box.textContent = "暂时无法读取手机入口，请确认本机服务已更新并启动。";
  }
}
function watchDevices(box, initial) {
  const secret = box.querySelector("#pairSecret");
  const issue = box.querySelector('[data-act="issue"]');
  const count = box.querySelector("#connections");
  const visible = () => panel.open && box.isConnected;
  let marker,
    deadline,
    previous = initial.count,
    polling = false,
    serial = 0;
  function clearCode() {
    secret.textContent = "";
    issue.textContent = "生成配对码";
  }
  function refresh(data) {
    // 旧版服务只返回台数，按新增会话与本地有效期判断。
    const changed =
      marker && "pendingId" in data
        ? marker !== data.pendingId
        : data.count > previous;
    if (secret.textContent && (changed || Date.now() >= deadline)) clearCode();
    previous = data.count;
    const label = "已配对 " + data.count + " 台";
    if (count.textContent !== label) count.textContent = label;
  }
  refresh(initial);
  box.issueCode = async () => {
    if (issue.disabled || !visible()) return;
    issue.disabled = true;
    serial++;
    clearCode();
    deadline = Date.now() + 300000;
    try {
      const data = await postJson("/api/devices?room=" + room, {
        action: "issue",
        id: user,
      });
      if (!visible()) return;
      refresh(data);
      marker = data.pendingId;
      secret.textContent = data.code;
      issue.textContent = "换一个码";
    } catch {
      if (visible()) notify("暂时无法生成配对码，请稍后重试。");
    } finally {
      issue.disabled = false;
    }
  };
  const timer = setInterval(async () => {
    if (!visible()) return clearInterval(timer);
    if (secret.textContent && Date.now() >= deadline) clearCode();
    if (polling || issue.disabled) return;
    polling = true;
    const at = serial;
    try {
      const res = await requestAPI("/api/devices", {
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw Error();
      const data = await res.json();
      // 发码之前开始的查询不能清除新码。
      if (visible() && at === serial) refresh(data);
    } catch {
      if (visible() && at === serial && count.textContent !== "正在重连…")
        count.textContent = "正在重连…";
    } finally {
      polling = false;
    }
  }, 2000);
  panel.addEventListener("close", () => clearInterval(timer), { once: true });
}
async function pairAction(key) {
  if (key === "devices") return devices();
  if (key === "disconnect") {
    try {
      await postJson("/api/logout", {});
    } catch {}
    resetTicket();
    location.replace("/");
    return;
  }
  if (key === "deviceInfo")
    return modal(
      "手机工作台",
      `<p>已绑定 ${me().name} · ${demo ? "演练时间" : "系统时间"}。更换员工需重新配对。退出不会停止上岗计时。</p>${btn("disconnect", "退出此手机", "X", "line")}`,
    );
  if (key === "revoke")
    return confirmBox(
      "撤销全部配对？",
      "所有已连手机会失去访问权，未使用的配对码也会作废。工时继续记录。",
      "确认撤销",
      "revokeNow",
    );
  if (key === "issue") return $("#deviceBox")?.issueCode?.();
  if (key === "revokeNow") {
    try {
      await postJson("/api/devices?room=" + room, {
        action: "revoke",
        id: user,
      });
      panel.close();
      return notify("已撤销全部手机配对。");
    } catch {
      notify("暂时无法更新配对，请稍后重试。");
    }
  }
}

const questions = {
  employee: {
    shift: [
      "我的下一班怎么准备？",
      "CalendarClock",
      /班|时间|上岗|岗位|工作|几时|几点/,
    ],
    training: [
      "培训还要做什么？",
      "GraduationCap",
      /培训|打卡|课程|学习|设备|画面/,
    ],
    hours: [
      "我的工时怎么算？",
      "Wallet",
      /工时|结算|薪|钱|休息|计时|工资|收入/,
    ],
  },
  admin: {
    coverage: [
      "哪些岗位需要补位？",
      "CalendarRange",
      /缺|岗位|补位|覆盖|缺口|排班|换班/,
    ],
    fairness: [
      "大家的班次均衡吗？",
      "Users",
      /均衡|上限|分布|公平|每人|几个班|人均/,
    ],
    review: [
      "还有哪些工时待核对？",
      "ClipboardCheck",
      /复核|工时|核对|结算|审核|薪/,
    ],
  },
};
function openGuide() {
  const role = page === "admin" ? "admin" : "employee";
  const list = questions[role];
  const first =
    role === "admin"
      ? tab === "paylog"
        ? "review"
        : "coverage"
      : page === "train"
        ? "training"
        : page === "pay"
          ? "hours"
          : "shift";
  modal(
    "大模型助手",
    `<div id="guide" data-role="${role}">
 <div class="between modelLine">${pill(role === "admin" ? "管理端 · 只读" : "员工端 · 只读")}<b>DeepSeek V4.1 Flash 1214 [9]</b></div>
 <div class="topicList">${Object.entries(list)
   .map(([k, [title, ic]]) =>
     btn("topic:" + k, title, ic, "", "aria-pressed=false"),
   )
   .join("")}</div>
 <details class="askLocal"><summary>用自己的话选问题</summary>
 <label for="findTopic">原句仅用于本页匹配，不会发送。</label>
 <div class="inputRow"><input maxlength="100" id="findTopic" placeholder="${role === "admin" ? "例如，还有多少工时待审核" : "例如，我几点上班"}">${btn("match", "匹配", "", "line")}</div></details>
 <div id="snapshot"><b>本机记录</b><p id="facts"></p></div>
 <small class="networkTip"></small>
 <div class="guideActions">${btn("ask", "发送摘要并解读", "Sparkles", "primary", "disabled")}</div>
 <div id="guideResult" role="status" aria-live="polite" aria-atomic="true"></div>
 </div>`,
  );
  $("#findTopic").onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229 && !e.repeat) {
      e.preventDefault();
      guideAction("match");
    }
  };
  return guideAction("topic", first);
}
async function guideAction(k, v) {
  if (k === "advisor") return openGuide();
  const box = $("#guide");
  if (!panel.open || !box) return;
  if (k === "readAnswer") return speak($("#advice").textContent);
  const role = box.dataset.role,
    input = $("#findTopic");
  if (k === "match") {
    const match = Object.entries(questions[role])
      .reverse()
      .find(([key, item]) => item[2].test(input.value));
    if (!match) return notify("目前支持上面三个问题，请选择一个。");
    input.value = "";
    box.querySelector("details").open = false;
    box.querySelector('[data-act="topic:' + match[0] + '"]').focus();
    return guideAction("topic", match[0]);
  }
  if (k === "topic") box.dataset.topic = v;
  const topic = box.dataset.topic,
    sending = k === "ask",
    answer = $("#guideResult"),
    btnAsk = box.querySelector("[data-act=ask]");
  if (!Object.hasOwn(questions[role], topic) || box.dataset.sending === "yes")
    return;
  box.dataset.sending = sending ? "yes" : "no";
  box.querySelectorAll(".topicList button").forEach((el) => {
    el.setAttribute("aria-pressed", el.dataset.act === "topic:" + topic);
    el.disabled = sending;
  });
  btnAsk.disabled = true;
  const sequence = (box.serial = (box.serial || 0) + 1);
  if (!sending) {
    $("#facts").textContent = "正在读取本机记录…";
    box.querySelector(".networkTip").textContent = "";
  }
  answer.textContent = sending
    ? "正在向赛事通道请求解读，原始记录不会被修改…"
    : "";
  try {
    const data = await postJson(
      "/api/guide?room=" + room,
      { role, id: user, topic, rev: state.rev, send: sending },
      16500,
    );
    if (!box.isConnected || !panel.open || box.serial !== sequence) return;
    $("#facts").textContent = data.facts;
    box.querySelector(".networkTip").textContent = data.ready
      ? "点击后仅发送角色、固定问题与上方虚构摘要至赛事通道。不会发送姓名、原始提问、录音、配对码或整份班表。"
      : "本机未启用赛事通道，将使用本地规则，不会联网。";
    btnAsk.textContent = data.ready
      ? sending
        ? "重新解读"
        : "发送摘要并解读"
      : "查看本地建议";
    if (sending) {
      const model = data.source === "model";
      answer.innerHTML = `<div class="between">${pill(model ? "模型回复" : "本地规则", model ? "" : "warm")}${btn("readAnswer", "朗读回答", "Volume2", "link")}</div><p id="advice"></p><small id="modelSource"></small>`;
      $("#advice").textContent = data.text;
      $("#modelSource").textContent = model
        ? data.model + " · 仅供参考，以本机记录为准。"
        : data.reason + " 已改用本地事实与规则。";
      answer.scrollIntoView({ block: "nearest" });
    }
    btnAsk.disabled = false;
  } catch (e) {
    if (!box.isConnected || box.serial !== sequence) return;
    if (!sending) $("#facts").textContent = "请刷新后重试。";
    answer.textContent = e.message.includes("记录")
      ? e.message
      : "暂时无法连接，请核对本机记录并重试。";
    btnAsk.disabled = !sending;
  } finally {
    if (panel.open && box.isConnected && $("#dialogBar"))
      shortcutHint($("#dialogBar"));
    if (box.serial === sequence) {
      box.dataset.sending = "no";
      box
        .querySelectorAll(".topicList button")
        .forEach((el) => (el.disabled = false));
    }
  }
}
