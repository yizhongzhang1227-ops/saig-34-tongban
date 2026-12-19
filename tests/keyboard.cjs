const { chromium } = require("playwright"),
  assert = require("node:assert/strict");
(async () => {
  assert.equal(process.env.TONGBAN_TEST, "isolated");
  const b = await chromium.launch({ channel: "chrome" });
  let desk = await b.newPage(),
    p = await b.newPage({
      isMobile: true,
      hasTouch: true,
      viewport: { width: 390, height: 844 },
    });
  p.setDefaultTimeout(4800);
  p.on("pageerror", (e) => console.error(e));
  const base = "http://127.0.0.1:19335";
  try {
    const info = await (await desk.request.get(base + "/api/health")).json();
    assert(!info.assistant && info.phone.endsWith(":19345/"));
    assert.equal(
      (await (await desk.request.get(base + "/api/state")).json()).rev,
      1,
    );
    await desk.goto(base);
    await desk.locator("[data-act=devices]").click();
    await desk.locator("[data-act=issue]").click();
    const pin = await desk.locator("#pairSecret:not(:empty)").innerText();
    await p.goto(info.phone);
    await p.waitForSelector("#pairNumber");
    await p.keyboard.type(pin);
    await p.keyboard.press("Enter");
    await p.waitForSelector(".hero");
    await p.locator("#quickBarText").evaluate((el) => {
      el.dispatchEvent(
        new CompositionEvent("compositionstart", { bubbles: true }),
      );
      el.value = "T";
      el.form.requestSubmit();
      el.value = "";
      el.dispatchEvent(
        new CompositionEvent("compositionend", { bubbles: true }),
      );
    });
    assert.equal(await p.locator(".hero").count(), 1);
    let snap = async (name) => {
      if (process.env.OUT)
        await p.screenshot({
          path: process.env.OUT + "/" + name + ".png",
          fullPage: true,
        });
    };
    const run = async (cmd, selector) => {
      console.log(
        "Key",
        cmd,
        await p.evaluate(() => document.activeElement.id),
      );
      await p.waitForFunction(() =>
        document.activeElement.id.endsWith("BarText"),
      );
      await p.keyboard.type(cmd);
      await p.keyboard.press("Enter");
      await p
        .locator(selector)
        .first()
        .waitFor({ timeout: 2000 })
        .catch(async (e) => {
          console.log(
            await p.evaluate(() => [
              document.activeElement.id,
              document.querySelector("h1")?.innerText,
              document.querySelector("#notice")?.innerText,
              document.querySelector("#quickBarText")?.value,
              document.querySelector("#dialogBarText")?.value,
              document.querySelector("dialog")?.open,
              document.querySelector("#quickBarHint")?.innerText,
            ]),
          );
          throw e;
        });
    };
    await snap("home");
    await run("A", "[data-act=ask]:enabled");
    await run("Q", "#advice");
    await snap("guide");
    await run("X", ".hero");
    for (let i = 0; i < 4; i++) {
      await run("M", '[data-act="look:native"]');
      await run("N", ".hero");
    }
    await run("T", ".course");
    await run("1", "#feedback:not(:empty)");
    await run("2", "text=第 02 课");
    await run("1", ".success");
    await run("H", "[data-act=start]");
    await run("S", "[data-act=pause]");
    await run("P", "[data-act=resume]");
    await run("M", '[data-act="look:dark"]');
    await run("D", "html[data-theme=dark]");
    await run("B", "html.big");
    await snap("rest");
    await p.reload();
    await p.waitForSelector("[data-act=resume]");
    await run("B", "html:not(.big)");
    await run("M", '[data-act="look:native"]');
    await run("N", "html[data-theme=native]");
    await run("R", "[data-act=pause]");
    await run("E", "[data-act=confirmEnd]");
    await run("OK", ".entry");
    await snap("pay");
    await p.locator("#quickBarText").fill("test");
    await p
      .locator("#quickBarText")
      .evaluate((el) => el.setSelectionRange(1, 3));
    await desk.reload();
    await desk.locator('nav a[href="#admin"]').click();
    for (let k of ["tab:paylog", "approve:0", "checked:0"])
      await desk.locator('[data-act="' + k + '"]').click();
    await p.getByText("已核对", { exact: true }).waitFor({ timeout: 11000 });
    assert.deepEqual(
      await p
        .locator("#quickBarText")
        .evaluate((el) => [
          el.value,
          el.selectionStart,
          el.selectionEnd,
          document.activeElement === el,
        ]),
      ["test", 1, 3, true],
    );
    await p.locator("#quickBarText").fill("");
    await run("I", "[data-act=disconnect]");
    await run("OUT", "#pairNumber");
    console.log(
      "PASS command bar, focus, composition, refresh, approved sync and disconnect",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
