# 同班 · 互动网页版

[打开项目](https://yizhongzhang1227-ops.github.io/saig-34-tongban/) · [桌面版源码](https://github.com/yizhongzhang1227-ops/saig-34-tongban)

选择「培训打卡」完成两节课，然后试试上岗、暂停、结算。进入「排班管理」可调整时段并重新生成班表。

虚构员工演练 · 班表保留在当前浏览器，跨设备配对请使用桌面版。 本页采用原项目的前端和 Python 业务模块，Web Worker 中通过 Pyodide 0.27.7 执行。运行时与源码同站提供。用户操作由 bridge.js 在浏览器中交给本页的 worker，不向网站发送业务表单。公共版不调用云端大模型，也不附带任何密钥。

使用原版排班、培训、计时与结算逻辑，SQLite 快照驻留此浏览器的 IndexedDB，隐私模式或禁止存储时仅当前标签有效。同一时刻请在一个标签内操作。可选语音由浏览器实现并可能联网，需自行开启。未启用 Vosk、DeepSeek 和真实手机配对。详见应用里的模型信息。

在此目录运行 `python3 -m http.server 8080 --bind 127.0.0.1`，用现代浏览器访问本机端口 8080。Python 只提供静态文件。运行时来自 [Pyodide](https://github.com/pyodide/pyodide/tree/0.27.7)，许可见 runtime 目录。
