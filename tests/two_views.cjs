const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const desktop = "http://127.0.0.1:19336",
  dir =
    process.env.OUT ||
    require("node:os").tmpdir() + "/tb34-views-" + Date.now();
fs.mkdirSync(dir, { recursive: true });
(async () => {
  const b = await chromium.launch();
  const d = await b.newPage({
      viewport: { width: 1440, height: 970 },
      locale: "zh-CN",
    }),
    m = await b.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      locale: "zh-CN",
    });
  let errors = [];
  for (const p of [d, m]) {
    p.setDefaultTimeout(6000);
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.error("JS error", e.message);
    });
    p.on("request", (r) => {
      if (!/^http:\/\/(127\.0\.0\.1|172\.|192\.168\.|10\.)/.test(r.url()))
        errors.push("unexpected external URL");
    });
    await p.addInitScript({ path: require.resolve("axe-core/axe.min.js") });
  }
  const tap = (p, key) =>
    p
      .locator('[data-act="' + key + '"]')
      .first()
      .click();
  const shot = async (p, key, fullPage = true) => {
    await p.mouse.move(1, 1);
    await p.screenshot({ path: dir + "/" + key + ".png", fullPage });
  };
  const wait = async (p, fn) =>
    p.waitForFunction(fn, undefined, { timeout: 12000 });
  async function axe(p, name) {
    const issues = await p.evaluate(async () =>
      (
        await axe.run(document, {
          runOnly: {
            type: "tag",
            values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"],
          },
        })
      ).violations.map((x) => [
        x.id,
        x.nodes.length,
        x.nodes[0].html,
        x.nodes[0].failureSummary,
      ]),
    );
    console.log("axe", name, JSON.stringify(issues));
    if (issues.length) errors.push(name);
  }
  async function guide(p, topic, name, custom) {
    await tap(p, "advisor");
    if (custom) {
      await p.click(".askLocal summary");
      await p.fill("#findTopic", custom);
      await tap(p, "match");
    } else await tap(p, "topic:" + topic);
    await p.waitForSelector('[data-act="ask"]:enabled');
    assert.equal(await p.locator("#guide").getAttribute("data-topic"), topic);
    const before = await p.evaluate(() => state.rev);
    {
      const r = p.waitForResponse(
        (r) =>
          r.url().includes("/api/guide") && r.request().postDataJSON().send,
        { timeout: 18000 },
      );
      await tap(p, "ask");
      const response = await r,
        data = await response.json();
      console.log(name, data.source, data.model, data.text, data.reason);
      assert.equal(data.version, before);
      assert.equal(data.source, "local");
      assert.equal(data.model, "");
      assert(!custom || !response.request().postData().includes(custom));
      await p.locator("#advice").waitFor();
    }
    await axe(p, name);
    await shot(p, name, false);
    await tap(p, "close");
  }
  try {
    assert.equal(process.env.TONGBAN_TEST, "isolated");
    const info = await (await d.request.get(desktop + "/api/health")).json();
    assert.equal(info.assistant, false);
    assert(info.phone.endsWith(":19346/"));
    assert.equal(
      (await (await d.request.get(desktop + "/api/state")).json()).rev,
      1,
    );
    await d.goto(desktop);
    await d.waitForSelector(".hero");
    if (!(await d.evaluate(() => state?.room === "demo")))
      throw Error("test-room");
    if (await d.evaluate(() => state.logs.some((r) => !r.end)))
      throw Error("use clean test db");
    await tap(d, "mode");
    await tap(d, "resetBox");
    await tap(d, "reset");
    await d.waitForSelector(".hero");
    await d.waitForTimeout(300);
    await axe(d, "home");
    await shot(d, "01-员工工作台");
    await tap(d, "devices");
    await d.waitForSelector("#pairQr");
    await axe(d, "二维码");
    const url = await d.locator("#lanAddress").innerText();
    assert.equal(url, info.phone);
    await m.goto(url);
    await m.waitForSelector("#pairNumber");
    await axe(m, "配对");
    await shot(m, "05-手机配对", false);
    await tap(d, "issue");
    await d.waitForSelector("#pairSecret:not(:empty)");
    await m.fill("#pairNumber", await d.locator("#pairSecret").innerText());
    await m.click("form button");
    await m.waitForSelector(".hero");
    await tap(d, "close");
    await m.reload();
    await m.waitForSelector(".hero");
    await axe(m, "手机首页");
    await shot(m, "06-手机员工端", false);
    assert.equal(await m.locator("nav a").count(), 3);
    await m.evaluate(() => (location.hash = "admin"));
    await m.waitForTimeout(200);
    assert.equal(await m.evaluate(() => page), "home");
    await guide(d, "shift", "02-员工助手", "我现在几点上班");
    await d.click('nav a[href="#admin"]');
    await d.locator(".cell").first().click();
    await d.locator('.slotGrid input[value="5"]').uncheck();
    await tap(d, "save");
    await wait(d, () => state.delta?.length === 2);
    await shot(d, "03-后台自动补位");
    await guide(d, "fairness", "04-管理助手");
    await m.reload();
    await m.waitForSelector(".hero");
    await guide(m, "training", "07-手机助手");
    await tap(m, "go:train");
    await tap(m, "answer:1");
    await wait(m, () => me().passed.length === 1);
    await m.reload();
    await m.waitForSelector(".course");
    await tap(m, "answer:0");
    await wait(m, () => me().passed.length === 2);
    await tap(m, "go:home");
    await tap(m, "start");
    await m.waitForSelector("#counter");
    await tap(m, "pause");
    await m.waitForSelector("[data-act=resume]");
    await m.reload();
    await m.waitForSelector("[data-act=resume]");
    await tap(m, "theme");
    await shot(m, "08-手机外观选择", false);
    await tap(m, "look:dark");
    await tap(m, "big");
    await m.reload();
    await m.waitForSelector(".hero");
    assert(await m.evaluate(() => big && theme === "dark"));
    await shot(m, "09-手机大字暂停");
    await tap(m, "resume");
    await m.waitForSelector("[data-act=pause]");
    await tap(m, "finish");
    await tap(m, "confirmEnd");
    await m.waitForSelector(".entry");
    await m.click("summary");
    await shot(m, "10-手机工时明细");
    await d.reload();
    await d.waitForSelector(".stats");
    await tap(d, "tab:paylog");
    await tap(d, "approve:0");
    await tap(d, "checked:0");
    await wait(d, () => !!state.logs[0].approved);
    await d.click(".entry summary");
    await shot(d, "11-管理端核对");
    await d.locator("[data-act=theme]").click();
    await shot(d, "12-电脑外观选择", false);
    await tap(d, "close");
    await m.reload();
    await m.waitForSelector(".entry");
    assert(await m.evaluate(() => state.logs[0].approved !== null));
    for (let mode of ["light", "auto", "native", "dark"]) {
      await tap(m, "theme");
      await tap(m, "look:" + mode);
      await m.reload();
      await m.waitForSelector(".entry");
      assert.equal(await m.evaluate(() => theme), mode);
    }
    for (let width of [320, 360, 390, 414, 768, 1064, 1240, 1280, 1440]) {
      for (let p of [m, d]) {
        await p.setViewportSize({ width, height: 844 });
        const dx = await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        if (dx > 1)
          errors.push(
            "overflow " +
              width +
              " " +
              (p === d ? "desktop" : "mobile") +
              " " +
              dx,
          );
      }
    }
    await tap(d, "devices");
    await tap(d, "revoke");
    await tap(d, "revokeNow");
    await m.reload();
    await m.waitForSelector("#pairNumber");
    console.log(
      "sync cross-device, clock reset, all themes and revoke",
      errors,
    );
    assert.equal(errors.length, 0);
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
