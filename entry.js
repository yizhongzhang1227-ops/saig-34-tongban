(() => {
  const get = (id) => document.getElementById(id);
  const host = get("host"),
    card = get("loading"),
    button = get("switch"),
    status = get("status");
  const waiting = new Map();
  let count = 0,
    desk = false;
  const canonical =
    new URLSearchParams(location.search).get("core") === "python";
  const worker = new Worker(canonical ? "./worker.js" : "./instant.js");
  if (canonical) {
    status.textContent = "正在准备原 Python 模块，首次约 13 MB…";
    get("hint").textContent =
      "Python 演练 · 独立环境，返回默认版请移除网址参数。";
  }
  const engineLink = get("engine");
  if (engineLink && canonical) {
    engineLink.href = "./";
    engineLink.textContent = "返回标准版";
  }
  get("retry").onclick = () => location.reload();
  const slow = setTimeout(() => {
    status.textContent = "网络较慢，正在加载本地程序。可等待或重试。";
    get("retry").hidden = false;
  }, 24000);
  const failure = () => {
    clearTimeout(slow);
    status.textContent =
      "启动未完成，请检查网络或使用支持 WebAssembly 的浏览器。";
    get("retry").hidden = false;
    card.querySelector("progress").hidden = true;
    for (const [id, resolve] of waiting) {
      resolve({ status: 500, body: { error: "请刷新重试" } });
      waiting.delete(id);
    }
  };
  worker.onerror = failure;
  window.invokeLocal = (payload) =>
    new Promise((resolve) => {
      const id = ++count;
      waiting.set(id, resolve);
      worker.postMessage({ id, payload });
    });
  const add = (id, url, title) => {
    const view = document.createElement("iframe");
    view.title = title;
    view.id = id;
    view.src = url;
    view.onload = () => {
      card.hidden = true;
    };
    host.append(view);
    return view;
  };
  window.showDesk = (value) => {
    if (!get("guest") || !button) return;
    const front = get("desk") || add("desk", "./desk.html", "前台工作台");
    desk = value;
    front.hidden = !desk;
    get("guest").hidden = desk;
    button.textContent = desk ? "← 返回住客端" : "前台工作台 ↗";
    button.setAttribute("aria-pressed", String(desk));
    (desk ? front : get("guest")).focus();
  };
  if (button) {
    button.disabled = true;
    button.onclick = () => window.showDesk(!desk);
  }
  worker.onmessage = ({ data: d }) => {
    if (d.ephemeral)
      get("hint").textContent = "当前无法持久保存班表，仅本页有效。";
    if (d.message) status.textContent = d.message;
    if (d.failed) return failure();
    if (d.ready) {
      clearTimeout(slow);
      status.textContent = "正在打开工作台…";
      add(
        "guest",
        "./view.html" + location.search + location.hash,
        document.title,
      );
      if (button) button.disabled = false;
    } else if (d.id) {
      waiting.get(d.id)?.(d);
      waiting.delete(d.id);
    }
  };
})();
