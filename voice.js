"use strict";
const commands = {
  我的班次: "go:home",
  去培训: "go:train",
  选择第一项: "answer:0",
  选择第二项: "answer:1",
  开始上岗: "start",
  暂停计时: "pause",
  继续计时: "resume",
  结束上岗: "finish",
  确认结束: "confirmEnd",
  查看结算: "go:pay",
  打开大字: "big",
  关闭大字: "big",
  朗读本页: "read",
  排班管理: "go:admin",
};
if (phone) delete commands["排班管理"];
let recorder,
  voiceRun = 0;
function stopVoice() {
  voiceRun++;
  if (recorder) {
    recorder();
    recorder = null;
  }
}
function speak(text) {
  if (!("speechSynthesis" in window))
    return notify("当前浏览器不支持朗读，可使用系统读屏。");
  const synth = window.speechSynthesis;
  if (synth.speaking || synth.pending) {
    synth.cancel();
    return;
  }
  const msg = new SpeechSynthesisUtterance(text);
  msg.lang = "zh-CN";
  msg.rate = 0.95;
  const zh = synth
    .getVoices()
    .find((v) => v.localService && v.lang.replace("_", "-") === "zh-CN");
  if (zh) msg.voice = zh;
  msg.onerror = (e) => {
    if (!["canceled", "interrupted"].includes(e.error))
      notify("未能朗读，请检查系统中文语音或使用读屏。");
  };
  synth.speak(msg);
}
function handleVoice(text) {
  stopVoice();
  const phrase = text.replace(/[\s，。,.！!]/g, "");
  const key = Object.hasOwn(commands, phrase) ? commands[phrase] : null;
  if (!key) return notify("没有听清，请使用列表里的完整口令。");
  if (endIntent) {
    if (key !== "confirmEnd") return notify("请说“确认结束”，或选择取消。");
    return action("confirmEnd");
  }
  if (key === "confirmEnd") return notify("请先选择结束上岗。");
  if (panel.open && key !== "finish") panel.close();
  if (key === "big" && big === (phrase === "打开大字"))
    return notify("已经是这个字号。");
  if (["pause", "resume", "start"].includes(key) && page !== "home") go("home");
  action(key);
}
async function listen() {
  stopVoice();
  const session = voiceRun,
    control = panel.querySelector("[data-act=listen]");
  if (!control) return;
  if (window.speechSynthesis) window.speechSynthesis.cancel();
  const show = (t) => {
    if (session === voiceRun && panel.open) notify(t);
  };
  const result = (t) => {
    if (session !== voiceRun || !panel.open) return;
    if (!Object.hasOwn(commands, t.replace(/[\s，。,.！!]/g, "")))
      return show("未匹配口令，请重试或键入指令。");
    if ($("#phrase")) $("#phrase").value = t;
    handleVoice(t);
  };
  if (!state.offline) {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return show("此浏览器没有语音识别。请使用系统听写或键入指令。");
    const rec = new SR();
    rec.lang = "zh-CN";
    rec.interimResults = false;
    rec.continuous = false;
    recorder = () => rec.abort();
    rec.onresult = (e) => result(e.results[0][0].transcript);
    rec.onerror = () =>
      show("语音服务不可用，请检查麦克风授权，或改用输入框。");
    rec.onnomatch = () => show("没有听清，请再试一次。");
    try {
      rec.start();
      show("正在听，请说一句指令。");
    } catch {
      show("无法启动识别。");
    }
    return;
  }
  let stream, ctx, source, proc, timer;
  const cleanup = () => {
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    proc?.disconnect();
    source?.disconnect();
    if (ctx && ctx.state !== "closed") ctx.close().catch(() => {});
  };
  try {
    show("请允许麦克风访问，准备开始。");
    ctx = new AudioContext({ sampleRate: 16000 });
    await ctx.resume();
    if (session !== voiceRun || !panel.open) return cleanup();
    recorder = cleanup;
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true },
      video: false,
    });
    if (session !== voiceRun || !panel.open) return cleanup();
    if (ctx.sampleRate !== 16000) throw Error();
    source = ctx.createMediaStreamSource(stream);
    proc = ctx.createScriptProcessor(2048, 1, 1);
    const parts = [];
    proc.onaudioprocess = (e) =>
      parts.push(
        Int16Array.from(e.inputBuffer.getChannelData(0), (v) =>
          Math.max(-32768, Math.min(32767, Math.round(v * 32767))),
        ),
      );
    source.connect(proc);
    proc.connect(ctx.destination);
    show("正在听，请说一句指令。4 秒后自动停止。");
    timer = setTimeout(async () => {
      cleanup();
      recorder = null;
      if (session !== voiceRun) return;
      show("正在本机识别…");
      try {
        const res = await fetch("/api/speech", {
          method: "POST",
          headers: { "X-Tongban": "34" },
          body: new Blob(parts),
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) throw Error();
        result((await res.json()).text);
      } catch {
        show("识别失败，请重试或键入。");
      }
    }, 4000);
  } catch {
    cleanup();
    show("未能使用麦克风。请检查权限或改用下方口令输入。");
  }
}
function voiceAction(k, v) {
  if (k === "read") {
    const text =
      page !== "admin" || tab !== "board"
        ? main.innerText
        : [
            "七日班表",
            ...state.plan.flatMap((pid, i) =>
              i % 2
                ? []
                : [
                    date(start(i)) +
                      " " +
                      range(i) +
                      "，迎宾接待 " +
                      names(pid) +
                      "，咖啡出品 " +
                      names(state.plan[i + 1]),
                  ],
            ),
          ].join("。");
    return speak(text.replace(/\n+/g, "。"));
  }
  if (k === "listen") return listen();
  if (k === "voice") {
    modal(
      phone ? "听写与口令" : "语音操作",
      `<p>${phone ? "手机局域网页使用键盘听写。请在下方输入框调出系统键盘，使用听写后核对文字并按执行。听写服务由手机系统提供，可能联网。" : state.offline ? "本机离线识别 · Vosk 中文 0.22 [1][2]。仅在点击后收音 4 秒，音频不保存。" : "浏览器语音识别 [3] 可能把音频发送至外部服务。仅在你选择开启后使用。也可直接键入。"}</p>
  ${phone ? "" : `<div class="row">${btn("listen", state.offline ? "开始说话" : "启用浏览器识别", "Mic", "primary")}${btn("stop", "停止收音", "MicOff", "line")}</div>`}
  <p><label for="phrase">输入或使用系统听写</label></p><div class="inputRow"><input id="phrase" autocomplete="off" maxlength="20" placeholder="例如，去培训">${btn("runvoice", "执行", "", "primary")}</div>
  <p>${phone ? "也可以点选口令" : "按 Alt + M 收音，或点选以下口令"}</p><div class="cmds">${Object.keys(
    commands,
  )
    .filter((t) => t !== "确认结束")
    .map((t) => btn("command:" + t, t, "", "line"))
    .join("")}</div>
  <small>仅完整口令会执行。选择“结束上岗”后，请再次确认。识别可能有误，请核对屏幕提示。</small>`,
    );
    $("#phrase").onkeydown = (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        action("runvoice");
      }
    };
    return;
  }
  if (k === "stop") {
    stopVoice();
    return notify("已停止本次识别。");
  }
  if (k === "command" || k === "runvoice")
    return handleVoice(v || $("#phrase").value);
  if (k === "about") {
    const refs = [
      [
        "https://pypi.org/project/vosk/0.3.44/",
        "Alpha Cephei · Vosk API 0.3.44 (2022)",
      ],
      [
        "https://alphacephei.com/vosk/models",
        "Alpha Cephei · vosk-model-small-cn-0.22 (2022)",
      ],
      [
        "https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API",
        "MDN · Web Speech API",
      ],
      [
        "https://developers.google.com/optimization/flow/assignment_min_cost_flow",
        "Google · 最小费用流分配示例 (2024)",
      ],
      [
        "https://openai.com/index/introducing-codex/",
        "OpenAI · Introducing Codex (2025)",
      ],
      [
        "https://developers.openai.com/api/docs/guides/tools-image-generation",
        "OpenAI · Image generation",
      ],
      ["https://openai.com/index/gpt-6-astra/", "OpenAI · GPT-6 (2026)"],
      [
        "https://support.apple.com/guide/mac-help/mchlp2290/mac",
        "Apple · 系统合成音（测试）",
      ],
      [
        "https://api-docs.deepseek.com/news/news261214/",
        "DeepSeek · V4.1 Flash 1214 (2026-12-14)",
      ],
    ];
    modal(
      "关于同班 · " + state.version,
      `<p>SAIG 2026　T06 #34<br>助残机器人咖啡厅远程上岗排班</p>
 <p>仅有 20 位虚构员工。网页版只在当前浏览器运行，桌面版支持手机配对。只做虚构员工演示，未接入真实设备、生产账号或支付。请勿输入真实个人信息。</p>
 <h3>本机模型和算法</h3>
 <p>大模型助手 · DeepSeek-V4.1-Flash-1214 [9]，赛事通道请求型号 deepseek-v4.1-flash-1214。${state.assistant ? "已检测到本机赛事通道，实际连通性以回答来源为准。" : "本机赛事通道不可用，使用本地规则。"}点击解读才会发送固定主题和去名的虚构摘要。模型只解释，不写排班或工时。</p>
 <p>${phone ? "手机端不采集麦克风音频。可使用系统键盘听写。" : state.offline ? "已加载 Alpha Cephei Vosk API 0.3.44 + vosk-model-small-cn-0.22 [1][2]，用于本机识别 14 条普通话口令。" : "本机 Vosk 中文 0.22 [1][2] 未加载。手动启用浏览器语音识别 [3] 可能向外部服务发送音频。"}朗读用系统语音 [3]，具体模型和版本由设备决定。</p>
 <p>排班用自编最小费用最大流 [4]，培训、计时和结算用确定规则。开发辅助为 OpenAI Codex（GPT-6）[5][7]，宣传图用内置 image_gen [6]，生成后端版本未披露。两者不参与应用运行。</p>
 <h3>参考资料</h3>${refs.map(([url, t], i) => `<p><a href="${url}" target="_blank" rel="noopener noreferrer">[${i + 1}] ${t}</a></p>`).join("")}`,
    );
  }
}
