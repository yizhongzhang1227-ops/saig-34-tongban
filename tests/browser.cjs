const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  fs = require("fs");
(async () => {
  const browser = await chromium.launch(),
    url = "http://127.0.0.1:19338",
    p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [],
    out =
      process.env.OUT ||
      require("node:os").tmpdir() + "/tb34-tests-" + Date.now();
  fs.mkdirSync(out, { recursive: true });
  p.setDefaultTimeout(2600);
  p.on("pageerror", (e) => {
    console.error(e);
    errors.push(e.message);
  });
  const act = (k) => p.locator('[data-act="' + k + '"]').first(),
    tap = (k) => act(k).click(),
    nav = (k) => p.locator('nav [href="#' + k + '"]').click(),
    snap = (k) =>
      p.screenshot({ path: out + "/" + k + ".png", fullPage: true });
  const data = async () => await p.evaluate(() => state);
  async function axe(key) {
    if (!(await p.evaluate(() => Boolean(window.axe))))
      await p.addScriptTag({
        content: fs.readFileSync(
          require.resolve("axe-core/axe.min.js"),
          "utf8",
        ),
      });
    const violations = await p.evaluate(async () =>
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
    console.log("AXE", key, JSON.stringify(violations));
    if (violations.length) errors.push("axe " + key);
  }
  const wait = async (fn) => p.waitForFunction(fn);
  const cmd = async (s) => {
    await tap("voice");
    await p.fill("#phrase", s);
    await p.press("#phrase", "Enter");
  };
  const get = async () => (await p.request.get(url + "/api/state")).json();
  try {
    let before = await get();
    if (
      process.env.TONGBAN_TEST !== "isolated" ||
      before.rev !== 1 ||
      before.logs.length
    )
      throw Error("仅适用于全新的独立测试库，请查阅 README。");
    const actApi = async (a, body = {}) => {
      const rev = (await get()).rev;
      return p.request.post(url + "/api/state", {
        headers: { "X-Tongban": "34" },
        data: { rev, id: 1, action: a, ...body },
      });
    };
    for (let r of before.logs.filter((r) => !r.end))
      await actApi("finish", { id: r.id });
    assert((await actApi("reset")).ok());
    await p.addInitScript({ path: require.resolve("axe-core/axe.min.js") });
    await p.goto(url);
    await p.waitForSelector("h1");
    await axe("home");
    await snap("01");
    await p.keyboard.press("Tab");
    assert.equal(
      await p.evaluate(() => document.activeElement.className),
      "skip",
    );
    await p.keyboard.press("Enter");
    assert.equal(await p.evaluate(() => document.activeElement.id), "main");
    await tap("edit:1");
    await axe("editor");
    await snap("02");
    await p.keyboard.press("Escape");
    await tap("voice");
    await axe("voice");
    await snap("03");
    await tap("close");
    await cmd("去培训");
    await wait(() => page === "train");
    await axe("train");
    await tap("answer:0");
    await p.waitForSelector("#feedback:not(:empty)");
    assert.equal((await data()).staff[0].passed.length, 0);
    await cmd("选择第二项");
    await wait(() => me().passed.length === 1);
    await p.reload();
    await p.waitForSelector(".course");
    assert.equal((await data()).staff[0].passed.length, 1);
    await snap("04");
    await cmd("选择第一项");
    await wait(() => me().passed.length === 2);
    await cmd("开始上岗");
    await wait(() => !!active());
    await tap("advance");
    await wait(() => elapsed(active()) >= 900000);
    await cmd("暂停计时");
    await wait(() => paused(active()));
    await snap("05");
    const prev = await p.evaluate(() => elapsed(active()));
    await tap("advance");
    await wait(() => state.events[0].name === "演练快进");
    await p.reload();
    await p.waitForSelector("#counter");
    assert.equal(await p.evaluate(() => elapsed(active())), prev);
    await cmd("继续计时");
    await wait(() => !paused(active()));
    await tap("advance");
    await wait(() => elapsed(active()) >= 1800000);
    await snap("06");
    await cmd("结束上岗");
    await p.waitForSelector("[data-act=confirmEnd]");
    await p.waitForTimeout(100);
    console.log("endIntent", await p.evaluate(() => endIntent));
    await tap("confirmEnd");
    await wait(() => page === "pay");
    assert(Math.abs((await data()).logs[0].cents - 1800) < 6);
    console.log("receipt", JSON.stringify((await data()).logs[0]));
    await p.locator(".entry summary").click();
    await snap("07");
    await axe("payment");
    const dl = p.waitForEvent("download");
    await tap("csv");
    const file = await dl;
    assert(fs.readFileSync(await file.path(), "utf8").includes("林晓"));
    await nav("admin");
    await axe("admin");
    await tap("edit:1");
    assert(await p.locator('.slotGrid input[value="0"]').isDisabled());
    await p.locator('.slotGrid input[value="5"]').uncheck();
    await tap("save");
    await wait(() => state.delta?.length > 0);
    assert.equal((await data()).plan[0], 1);
    assert.notEqual((await data()).plan[10], 1);
    console.log("rescheduled", (await data()).delta);
    await snap("08");
    await tap("tab:paylog");
    await tap("approve:0");
    await tap("checked:0");
    await wait(() => state.logs[0].approved !== null);
    await snap("09");
    await tap("tab:audit");
    await snap("10");
    await tap("tab:people");
    await axe("staff");
    await tap("user");
    await tap("who:2");
    await wait(() => user === 2);
    assert.equal(await p.evaluate(() => mine().length), 0);
    await tap("theme");
    await tap("look:dark");
    await tap("big");
    await p.reload();
    await p.waitForSelector("h1");
    assert(await p.evaluate(() => big && theme === "dark" && user === 2));
    await axe("bigdark");
    await snap("11");
    for (let width of [
      320, 375, 390, 680, 768, 920, 1064, 1150, 1240, 1280, 1440,
    ]) {
      await p.setViewportSize({ width, height: 850 });
      for (let page of ["home", "train", "pay", "admin"]) {
        await nav(page);
        const dx = await p.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        if (dx > 1) {
          console.log("overflow", width, page, dx);
          errors.push("overflow");
        }
      }
    }
    await p.setViewportSize({ width: 390, height: 850 });
    await nav("home");
    await snap("12");
    await tap("edit:2");
    await snap("13");
    await tap("close");
    await tap("big");
    for (let key of ["light", "dark", "auto", "native"]) {
      await tap("theme");
      await tap("look:" + key);
      await p.reload();
      await p.waitForSelector("h1");
      assert.equal(await p.evaluate(() => theme), key);
    }
    console.log("themes ok");
    await p.goto(url + "/?room=system");
    await p.waitForSelector("h1");
    assert.equal(await p.evaluate(() => state.room), "system");
    assert(!(await act("advance").count()));
    console.log("completed", errors);
    assert.equal(errors.length, 0);
  } catch (e) {
    console.error(e);
    await snap("failed");
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})();
