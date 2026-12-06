# Coursereel · 课映

**用你手边的 coding agent，把课程资料做成 3Blue1Brown 风格的动画讲解视频。**

放进课件、PDF、讲义、作业或往年题，选好 agent（Claude Code、Codex、Gemini CLI 或 OpenCode）、模型和音色，点**开始**。最后得到一整套带配音、烧录字幕的 1080p MP4，每集讲一个主题，每集还附一份带时间码的讲稿。

[English](README.md)

**Demo：**[从零读懂大语言模型](https://fenghaili.com/misc/resources/llm-learning/)，共 24 集，就是用这套流程做的。中文版 8 小时 17 分，英文版 11 小时 27 分。

| 中文配音 | 英文配音 |
|---|---|
| ![中文版画面：向量与点积](docs/images/frame-zh.jpg) | ![英文版画面：下一个词的概率](docs/images/frame-en.jpg) |

![网页界面](docs/images/ui-zh.png)

---

## 工作原理

**视频就是代码。**每一集是一个 JS 模块，交给一个确定性的 SVG 动画引擎播放，内容是一段段旁白（beat）和对应的动画。Coding agent 负责写这个模块，再对着截图检查自己写的东西，最后由渲染器逐帧截图，合成视频。

```mermaid
flowchart LR
  S[sources/<br>PDF · 课件 · 讲义] --> T[转写资料<br><i>agent</i>]
  T --> P[分集计划<br><i>agent</i>]
  P --> A{你确认计划}
  A --> W[编写分集<br><i>agent</i>]
  W --> C[检查<br>排版 + 截图]
  C --> F[事实核查<br><i>另一个 agent</i>]
  F --> X[修改<br><i>agent</i>]
  X --> V[配音<br>TTS + Whisper 校对]
  V --> R[渲染<br>Chromium → ffmpeg]
  R --> M[(MP4 + 讲稿<br>+ 字幕)]
```

1. **转写资料。**`sources/` 顶层的每个文件或文件夹交给一个 agent，转成带行号的 Markdown，放进 `docs/notes/`。公式转成 LaTeX，图用文字描述。
2. **分集计划。**一个 agent 写出两份文件：
   - `docs/PLAN.md`：一个关键概念一集，每集标好资料行号；
   - `docs/COURSE.md`：这门课专用的写作指南，包括记号、颜色含义、必须完整推导的内容，以及符号的念法。

   **流程会停在这里等你**：确认计划，或者提修改意见。
3. **制作分集。**先单独做第一集，定下画面风格，其余各集再并行制作。每一集依次经过这些步骤：
   - **编写**：agent 写 `episodes/epXX/*.js`，跑检查，逐张看截图拼图；
   - **检查**：排版检查，包括文字重叠、超出安全区、浏览器报错。不通过就让 agent 修一次；
   - **核查**：另一个 agent（可以换一个模型）重算每个例子，对照讲义核对每一句话；
   - **修改**：作者按核查报告改稿。这一步在配音之前做，这时还能随意增删 beat；
   - **配音**：每个 beat 生成一段 TTS。可选用 Whisper 逐段听写，坏段自动重做。然后按真实音频时长重排时间轴；
   - **渲染**：多个无头 Chromium 确定性地逐帧截图（没变化的帧直接复用），ffmpeg 编码成 MP4 并烧录字幕。

每一步都可以接着跑：随时停下，点**继续**，已完成的步骤会跳过。

## 快速开始

需要 **Node.js 20+**、**ffmpeg**、至少一个 **agent CLI**（已登录）和至少一个 **TTS**。Edge TTS 免费。

```bash
git clone <本仓库> coursereel
cd coursereel
npm run setup      # npm install，并安装 Playwright 的 Chromium
npm run doctor     # 检查本机装了什么，缺的会给出安装命令
npm start          # → http://localhost:4173（播放器和视频在 :4174）
```

在浏览器里依次操作：**新建课程** → 拖进资料 → 选 agent、模型和音色 → **开始** → 确认分集计划 → 在**视频**一栏等成片。

> 每个 agent CLI 都要先在终端里运行一次并登录。流水线是无头运行它们的，没法回答登录提示。

## Agent

| Agent | 安装 | 说明 |
|---|---|---|
| [Claude Code](https://docs.claude.com/en/docs/claude-code/overview) | `npm i -g @anthropic-ai/claude-code` | 日志最清楚，能实时看到每一步工具调用，每个任务都会报告费用。模型可填 `opus`、`sonnet`、`fable`、`haiku` 或完整的模型 id。 |
| [Codex CLI](https://github.com/openai/codex) | `npm i -g @openai/codex` | 标准权限下在 `workspace-write` 沙箱里运行。推理强度 `low`…`xhigh`。 |
| [Gemini CLI](https://github.com/google-gemini/gemini-cli) | `npm i -g @google/gemini-cli` | 模型列表读自 `gemini models list`。 |
| [OpenCode](https://opencode.ai/docs/) | `curl -fsSL https://opencode.ai/install \| bash` | 能接很多家模型。模型列表读自 `opencode models`，里面有免费模型。 |

事实核查可以换一个 agent 或模型来做。核查者没看过作者的思路，能抓出更多错误。

**Agent 权限**有两档：
- **标准**：Claude Code 可以改文件、运行白名单里的命令；Codex 在工作区沙箱里运行；Gemini 自动批准编辑。
- **完全放开**：不再询问任何操作，只建议在虚拟机或容器里用。

不管哪一档，agent 都在课程文件夹里工作。

## 配音（TTS）

| 提供方 | 费用 | 准备 | 说明 |
|---|---|---|---|
| **Edge TTS** | 免费 | `pip install edge-tts`（[仓库](https://github.com/rany2/edge-tts)） | 需要联网，不要 key，中英文神经音色都不错。**推荐先用它跑通。** |
| **macOS say** | 免费 | 系统自带 | 离线，声音比较机械，适合测试流程。 |
| **OpenAI 兼容** | 付费，或本地免费 | `OPENAI_API_KEY` 或 `OPENAI_TTS_BASE_URL` | 可以用 OpenAI 的 `gpt-4o-mini-tts`（支持风格提示词），也可以接任何 `/v1/audio/speech` 服务，比如 **[Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI)**（本地免费，`OPENAI_TTS_BASE_URL=http://localhost:8880/v1`，模型填 `kokoro`）。 |
| **小米 MiMo** | 付费 | `MIMO_API_KEY`（[平台](https://platform.xiaomimimo.com/)） | demo 课程用的就是它，音色“冰糖”和 Mia，支持风格提示词。 |

开始前可以点界面里的 **▶ 试听**。API key 在 **API key** 窗口里粘贴即可，保存在 `.env` 里，不会提交到 git，也不会再发回浏览器。

**Whisper 校对（可选）。**TTS 偶尔会在句末多念一段乱语，或者漏读。装好 `torch` 和 `transformers` 后（`COURSEREEL_PYTHON` 指向装了它们的 Python），每段配音都会被听写出来和稿子比对，有问题的段自动重做一次。“只查可疑片段”快得多：只听写语速明显偏慢的段，句末多念乱语时就会这样。

## 心里有个数

以下数据来自 demo 课程（24 集，MiMo 配音，Claude Code 和 Codex 制作）：

- 中文每集 **10–25 分钟**，英文旁白比中文长约 35%。
- 一集就是一次很长的 agent 会话：写 700–1600 行动画代码，并逐张检查截图。用 Codex 写一集大约 15–20 分钟，另外还有核查和修改两次会话。
- **同时运行的 agent 最好不超过 6 个。**一口气开 20 个，两次用光了 5 小时的订阅额度。
- 在空闲的笔记本上用 5 个渲染进程，一集 28 分钟的片子大约渲染 7 分钟。
- 独立核查很值得。没加这一步时，16 集里的 21 处事实错误到配音之后才发现，每一处都只能重新配音。

建议先拿一门小课（2–3 集）试一下，摸清你的 agent 和模型要花多少时间和费用。

## 命令行

网页界面和命令行驱动的是同一条流水线：

```bash
node pipeline/cli.mjs new linear-algebra --title "线性代数" --en "Linear Algebra" --style lecture --sources ~/Documents/la-course
node pipeline/cli.mjs run linear-algebra --agent claude --model sonnet --review-agent codex --tts edge --parallel 3
node pipeline/cli.mjs status linear-algebra
node pipeline/cli.mjs approve linear-algebra                     # 或者：--feedback "第 3、4 集合并"
node pipeline/cli.mjs run linear-algebra                         # 确认后继续
node pipeline/cli.mjs reset linear-algebra ep05 --from voice     # 某一集从某一步开始重做
```

在课程文件夹里，各个工具也可以单独用：

```bash
cd projects/linear-algebra
node tools/check.mjs ep03 --snap      # 排版检查，并在每个 beat 结束时截图 → out/snapshots/ep03/
node tools/tts.mjs ep03 --provider edge --voice zh-CN-YunxiNeural
node tools/align-audio.mjs ep03 && node tools/check.mjs ep03 --timings
node tools/render.mjs ep03 --workers 4
node tools/tts.mjs --audition --provider edge   # 每个预设音色念几句 → out/audition/
```

交互式预览有两种方式：
- 在界面里点某一集旁边的**预览**；
- 直接打开 `http://localhost:4174/p/<课程>/engine/player.html?ep=ep03`。

空格键播放或暂停，←/→ 键快退或快进。

## 目录结构

```
kit/            每个课程都会拷一份：引擎、工具、参考集、写作文档
  engine/       确定性的 SVG 动画引擎（时间轴、图元、部件、KaTeX、字幕、播放器）
  tools/        检查、渲染、配音（含各家 TTS）、音频对齐、asr_qa.py（Whisper）、读音修正
  docs/         AUTHORING.md（引擎 API 和讲法，agent 会读）、TRANSLATING.md
  episodes/     参考集 ref00 / ref00-en / ref07，以及测试集 smoke
pipeline/       流水线：agent 适配、调度、每集的步骤、环境检查、命令行
prompts/        每个 agent 拿到的任务说明（转写、计划、分集、核查、修改），以及风格和语言规则
web/            本地网页界面（无需构建）和它的 API 服务
projects/       你的课程（不进 git）：资料、笔记、分集、音频、视频
```

每个课程都是 `kit/` 的一份**拷贝**，所以就算以后引擎改了，做完的课程重新渲染也还是原来的样子。

## 自定义

- **任务说明**：改 `prompts/*.md`。`prompts/styles/` 里是“系列课”和“考试复习”两种风格的分集结构，要加风格就加一个文件，再在 `pipeline/project.mjs` 里登记。`prompts/lang/` 是各语言的旁白规则。
- **接别的 agent**：在 `pipeline/agents.mjs` 里加一个适配器，写明可执行文件、模型列表，以及返回无头命令行的 `build()`。
- **接别的 TTS**：在 `kit/tools/tts/providers.mjs` 里加一个提供方，实现 `synth({ text, voice, style, model })`，返回音频数据。
- **读音修正**：`kit/tools/pronounce.mjs` 只改送给 TTS 的文本，字幕保持原来的写法。
- **手写分集**：先读 `kit/docs/AUTHORING.md`，再从 `kit/episodes/ref00/` 开始改。

更多细节，以及做 demo 课程时总结的经验，见 [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md)（英文）。

## 安全

- 服务只监听 `127.0.0.1`。`Host` 不对的请求会被拒绝；所有 API 请求都必须带一个自定义请求头，以防 CSRF。
- Agent 写的分集代码只在一个**单独的预览源**（4174 端口）上运行。那个源上没有任何 API，所以就算课程资料里藏了提示词注入，也没法借播放器去调用控制接口。预览服务只提供 `engine/`、`episodes/`、`out/`、`vendor/`，不会提供 `.env`、`.coursereel/` 和 `sources/`。
- Agent 在课程文件夹里有文件读写权限，也能运行命令。在自己电脑上用“标准”权限，“完全放开”只在虚拟机或容器里用。
- API key 存在 `.env` 里（权限 600）。界面可以设置 key，但不会把 key 读回来。
- 课程资料、生成的分集和视频都留在 `projects/` 里，这个目录不进 git。用别人的资料做的视频，公开之前先确认资料的版权。

## 常见问题

| 问题 | 解决 |
|---|---|
| 任务马上失败，日志里要你登录 | 在终端里运行一次那个 agent CLI，登录。 |
| 缺 `Playwright Chromium` | 运行 `npx playwright install chromium`。 |
| Edge TTS 显示“未安装” | 运行 `python3 -m pip install edge-tts`，或者在 **API key** 窗口里把 `COURSEREEL_PYTHON` 设成装了它的 Python。 |
| 只有用 Codex 时检查失败 | 它的沙箱可能拦住了无头 Chromium。在虚拟机里改用“完全放开”，或者换一个 agent 写稿。 |
| 某一步失败了 | 在界面里看日志，解决问题后点**继续**，只会跑没完成的步骤。想重做已完成的步骤，用“从这一步重做……”。 |
| Windows | 没测试过，建议用 WSL2。macOS 和 Linux 可以直接用。 |

```bash
npm test     # 流水线、网页和引擎的测试（端到端测试需要 macOS 的 say）
```

## 致谢

动画引擎、工具和这套流程来自制作《从零读懂大语言模型》的过程。公式渲染用的是 [KaTeX](https://katex.org/)（MIT）。画面风格受 3Blue1Brown 启发，本项目与其没有关联。

## 许可证

[MIT](LICENSE)
