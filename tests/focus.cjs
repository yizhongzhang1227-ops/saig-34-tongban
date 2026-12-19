/** Run against a fresh isolated server, never the user's device or current ledger. */
const assert = require("node:assert/strict"),
  { chromium } = require("playwright");
(async () => {
  assert.equal(process.env.TONGBAN_TEST, "isolated");
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const d = await b.newPage(),
      p = await b.newPage({
        isMobile: true,
        hasTouch: true,
        viewport: { width: 390, height: 844 },
      });
    const base = "http://127.0.0.1:19335";
    const inf = await (await d.request.get(base + "/api/health")).json();
    assert(!inf.assistant && inf.phone.endsWith(":19345/"));
    assert.equal(
      (await (await d.request.get(base + "/api/state")).json()).rev,
      1,
    );
    await d.goto(base);
    await d.locator("[data-act=devices]").click();
    await d.locator("[data-act=issue]").click();
    const code = await d.locator("#pairSecret:not(:empty)").innerText();
    let calls = 0;
    p.on("request", (r) => {
      if (r.url().endsWith("/api/pair")) calls++;
    });
    await p.goto(inf.phone);
    const f = p.locator("#pairNumber");
    await f.waitFor();
    await f.fill("０１２ ３-４");
    assert.equal(await f.inputValue(), "01234");
    await f.press("Enter");
    assert.equal(calls, 0);
    assert((await p.locator("#joinError").innerText()).includes("5 个"));
    await p.locator("#focusCode").tap();
    assert.equal(
      await f.evaluate((el) => el.selectionEnd - el.selectionStart),
      5,
    );
    await f.fill("12");
    await f.evaluate((el) => el.blur());
    await p.keyboard.press("3");
    assert.equal(await f.inputValue(), "123");
    await p.locator("#keypad summary").tap();
    const tap = (key) => p.locator('[data-digit="' + key + '"]').tap();
    await tap("退格");
    assert.equal(await f.inputValue(), "12");
    await tap("清空");
    for (const n of code) await tap(n);
    assert((await f.inputValue()) === code);
    await p.locator("#joinNow").tap();
    await p.waitForSelector(".hero");
    assert.equal(calls, 1);
    await d.waitForSelector("#pairSecret:empty", {
      state: "attached",
      timeout: 5500,
    });
    assert.match(await d.locator("#connections").innerText(), /1 台/);
    console.log(
      "PASS numeric normalization, short code, selection, defocus, keypad and automatic code removal",
    );
    await p.reload();
    await p.waitForSelector(".hero");
    await d.locator("[data-act=revoke]").click();
    await d.locator("[data-act=revokeNow]").click();
    await p.waitForSelector("#pairNumber", { timeout: 10500 });
    await f.fill("０９９");
    await p.waitForTimeout(4700);
    assert.equal(await f.inputValue(), "099");
    console.log(
      "PASS authorization expiry, refresh and retained draft after next poll",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
