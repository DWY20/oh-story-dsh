# oh-story-dsh 项目报告

> 对象：`D:\gitHub\oh-story-dsh`，分支 `main`，HEAD `5d26afd`（2026-11-22 09:05），工作树干净。
> 历史：94 个提交、28 个 `v0.1.x` tag、首发 2026-08-20、最新发布 `v0.1.27`（2026-11-17）。
> 方法：通读 Host 层 17 个模块（约 3,010 行）、Client 层 38 个文件（约 6,700 行 TS/TSX + 1,759 行 CSS）、36 个测试文件（5,013 行、269 个用例）、`scripts/` 全部工具链（约 6,000 行）、4 个 GitHub Workflow、4 套上游知识资产及其 manifest、39 篇决策笔记、`README`/`DESIGN`/`ARCHITECTURE`/`VALIDATION`/`SECURITY`/`CONTRIBUTING`/`CHANGELOG` 全部文档。
> 边界：本机当前没有安装 `node_modules`，因此**没有**实际执行 `pnpm verify`。涉及「测试通过/构建通过」的结论有两种来源，文中都会标明：一类是我从源码与脚本直接确认的机制，另一类是 `docs/VALIDATION.md` 记录的发布证据（2026-11-17 全绿，270 个用例 / 36 文件）。

---

## 1. 一页速览

| 项 | 内容 |
| --- | --- |
| 项目名 | `oh-story-dsh`（唯一发布包 `@oh-story/dsh`） |
| 形态 | DeepSeek Harness（DSH）的 Cordis 插件，一条 Host 入口 + 一条 Browser 入口 |
| 一句话 | 给 DSH Web 装上「小说 / 短剧 / 互动游戏 / 视频解说」四个创作工作台，把四套上游 Skill 包固定版本打包进来，作品以普通文件存在本地工作区 |
| 当前版本 | `0.1.27`（根 `package.json` 与 `packages/dsh-plugin/package.json` 同步） |
| 默认宿主 | DSH `0.2.2-rc.1`（npm `latest`），Cordis `4.1.0`，Schemastery `3.19.0` |
| 兼容宿主 | `0.2.0-rc.2` 线、`0.2.1-alpha.1~rc.5` 线、`0.2.2-alpha.2~rc.3` 线（三段 semver 分别比较） |
| 运行环境 | Node.js ≥ 24（README 建议 24.9+）、pnpm 11.7.0；短剧/视频需要 Python 3.9+ / 3.10+ 与 `ffmpeg`/`ffprobe` |
| 代码规模 | Host ≈3.0k 行、Client ≈6.7k 行 TS/TSX、CSS ≈1.8k 行、脚本 ≈6.0k 行、测试 ≈5.0k 行 |
| 知识资产 | 33 个 Skills（14 + 12 + 5 + 2）、7 个 Roles、133 个 Python 脚本（≈6.5 万行）、约 2.3 万行 Markdown |
| 依赖面 | 生产依赖为 0（Peer 依赖 20 个 `@deepseek-ai/*` + React 18 + zod 4 + Schemastery 3）；构建期用 esbuild/tsx/vitest/eslint |
| 质量门禁 | `pnpm verify` 7 道（lint / 类型 / 资产 parity / DSH 边界 / 两组脚本测试 / 270 个单测与契约 / 构建）；`verify:release` 再加 3 条宿主线的打包 Chrome 集成测试 |
| 包体预算 | Host 单文件 ESM + Browser 单文件 CJS（`window.__ModuleLoader__` 契约），浏览器包硬上限 400,000 字节，实测 328,775 / 372,734 |
| 许可 | MIT（上游资产各有自己的 LICENSE，随包保留） |

---

## 2. 它是什么，以及刻意不是什么

这个仓库的定位非常清楚：**它只贡献「创作领域能力」，把宿主能力全部留给 DSH**。`docs/ARCHITECTURE.md` 用一张归属表把边界钉死，插件的每个模块都在兑现这张表：

| 表面 | 归属 |
| --- | --- |
| 工作区、会话、持久历史 | DSH |
| Agent 循环、provider、模型、凭据 | DSH |
| 预设、沙箱、工具、权限、审批 | DSH |
| Chat / 轨迹 / Todo / Composer | DSH 会话 UI |
| 小说、短剧、游戏、视频的工艺流程与项目契约 | 四套固定版本的上游 Skills |
| 创作文件树、编辑器、生产视图、游戏/视频预览、文件跟随 | `@oh-story/dsh` 的 Browser 贡献 |

配套的产品边界（写在 `ARCHITECTURE.md`「Product boundaries」与 `SECURITY.md`）：

1. **不新建第二套状态源**：没有后台数据库、没有第二个 Agent Runtime、没有独立 dashboard、没有渲染队列、没有 timeline store。
2. **付费生成必须显式确认**：`short-drama-produce` 先在 Chat 里给出预检与参数，创作者点确认后才调外部付费接口；`oh_story_production` 只做 UI 投影，绝不算确认。
3. **代码仓库零打扰**：只有工作区真的存在创作文件时，工作台才接管会话布局；随时可收起回原生 DSH。
4. **凭据只存在进程环境变量**：预检接口只回答「某个环境变量是否非空」，从不回传值，也不写进项目文件或 Skill 文本。
5. **不打包上游的运行期旁路**：登录型榜单抓取器、CDP 脚本、`dashboard_server.py` 在同步阶段就被排除，构建阶段还会再断言一次「不许出现」。

---

## 3. 仓库结构与体量

```
oh-story-dsh/
├─ packages/
│  ├─ dsh-plugin/            # 唯一产品包 @oh-story/dsh
│  │  ├─ src/                # Host 17 个 .ts + Client 38 个文件
│  │  ├─ tests/              # 36 个 *.test.ts(x) / *.contract.test.ts(x)
│  │  ├─ cordis.patch.yml    # 只做一件事：insert id=oh-story, name=@oh-story/dsh
│  │  ├─ build-path-policy.ts# 构建过滤 __pycache__/.pyc/.DS_Store/.omc/.omx
│  │  └─ package.json        # exports "." 与 "./client"；dsh.bundle/client 声明
│  └─ knowledge/             # 四套固定资产（不许手改）
│     ├─ oh-story/           # 14 Skills + 7 Roles + manifest(sha256/文件)
│     ├─ drama/              # 12 Skills + manifest
│     ├─ novel-to-game/      # 5 Skills + manifest
│     └─ video-recap/        # 2 Skills + manifest
├─ scripts/                  # 构建、同步、校验、冒烟、发布、演示录制
├─ docs/                     # ARCHITECTURE / VALIDATION / RELEASING / 9 张演示图
├─ .agents/notes/            # 39 篇决策笔记（implemented/*）
├─ .github/                  # 4 个 release/CI workflow + dependabot
└─ README(.md/_EN.md)、DESIGN.md、SECURITY.md、CONTRIBUTING.md、AGENTS.md、CHANGELOG.md
```

体量统计（不含 `node_modules`/`.git`/`lib`/`dist`）：

| 维度 | 数字 |
| --- | --- |
| 文件总数 | 895（`.md` 521、`.py` 133、`.ts` 85、`.tsx` 36、`.js` 34、其它 86） |
| 工作树大小 | 21.2 MB（`.git` pack 66 MB） |
| 四套知识资产 | oh-story 3.3 MB / drama 1.6 MB / video-recap 1.3 MB / novel-to-game 0.13 MB |
| 测试 | 36 文件 / 269 用例 / 5,013 行 |
| 决策笔记 | 39 篇 / 815 行 |
| 主文档 | README 235 行 + README_EN 291 行 + DESIGN 126 + ARCHITECTURE 97 + VALIDATION 376 + CONTRIBUTING 71 + SECURITY 33 + CHANGELOG 28 个版本条目 |

代码分布很不平均，这是一个**「薄插件 + 厚知识资产」**的项目：插件本体只有约 1.2 万行（含测试），而随包的上游 Markdown/Python 是它的近 7 倍。

---

## 4. 技术栈与版本策略

| 层 | 选择 | 版本 |
| --- | --- | --- |
| 运行时 | Node.js | ≥24（`engines.node`），目标 `node24` |
| 包管理 | pnpm | `11.7.0`（`packageManager` 固定） |
| 语言 | TypeScript | 6.0.3（`moduleResolution: Bundler`，`jsx: react-jsx`） |
| UI | React 18.3.1（peer）+ 原生 DOM/CSS | 不引入组件库、不引入状态库 |
| 宿主插件框架 | Cordis / Schemastery | 4.1.0 / 3.19.0（peer 区间 `^4.0.4`、`^3.18.4` 起） |
| 参数校验 | zod 4.4.3（peer） + Schemastery `Config` | — |
| 构建 | esbuild 0.28.2 + tsc（只出 .d.ts） | — |
| 测试 | Vitest 4.1.11、@playwright/test 1.62.1 | — |
| Lint | ESLint 10.8.1 + typescript-eslint 8.67.0，`--max-warnings=0` | — |

几个值得单独点出的版本决策：

1. **三段 semver 区间**。`engines.dsh` 与 20 个 peer 都写作 `>=0.2.0-rc.2 <0.2.1-0 || >=0.2.1-alpha.1 <0.2.2-0 || >=0.2.2-alpha.2 <0.2.3-0`。原因写在 `ARCHITECTURE.md`：semver 只会在同一 `major.minor.patch` 上匹配 prerelease，所以每条旗标线必须各自给一段比较子。`engines.dsh` 给 0.2.1+ 宿主读，peerDependencies 给更老的宿主读。
2. **overrides 全量钉宿主**。`pnpm-workspace.yaml` 把 40+ 个 `@deepseek-ai/*` 与 3 个 Cordis 插件统一钉到 `0.2.2-rc.1` / `1.1.0`，避免混版本。
3. **Dependabot 不碰宿主**。`dependabot.yml` 用 `ignore: @deepseek-ai/*` 把 DSH 版本交给人工与 `upstream-updates.yml` 跟踪；同时设 `cooldown.default-days: 3`（actions 7 天），对齐 pnpm 11 的 `minimumReleaseAge` 供应链成熟度门槛——这是 2026-11-21 那篇 `testing/` 笔记的产物。
4. **生产依赖为 0**。除 peer 外没有运行时依赖，插件打包后只带自己的代码与知识资产。

---

## 5. 运行时架构

### 5.1 Host 装配：`apply()` 做的九件事

`src/index.ts`（77 行）是全部 Host 逻辑的入口，`inject = ["skills", "subagents", "tools", "typert", "webServer"]`，`apply()` 依次：

1. 校验 `trustedHosts` 条目格式（坏的直接让插件加载失败，而不是静默放宽）；
2. `settings.configure({ auto: false })` —— 关掉 DSH 自动生成的设置卡，改由 Browser 侧在「插件」页渲染 `welcomeGuide` 开关；
3. ~ 6. 注册 4 个 Skill provider（`oh-story` / `short-drama` / `novel-to-game` / `video-recap`）；
7. `registerOhStoryHooks()` —— 3 个 DSH 工具钩子；
8. `registerOhStoryProductionTool()` + `await registerOhStoryRoleTool()` —— `oh_story_production` 与 `oh_story_role` / `oh_story_bundled_reference` 两个工具；
9. `registerWorkspaceRoute()` —— 把 `/oh-story` 前缀挂到 DSH 自己的 web server 扩展点上；最后 `ensureDramaAdapterConfig()` 为当前宿主写一份**无凭据**的媒体适配器配置（argv + 超时），让首次 `short-drama-produce` 有文件可传。

`Config` 只有三个字段：`editorMaxBytes`（默认 2 MiB，范围 64 KiB–8 MiB）、`trustedHosts`（默认 `[]`）、`welcomeGuide`（默认 `true`，`volatile()`，支持 `{get}` 动态读）。

### 5.2 Skills：注册、桥接与「原生改写」

四个 provider 共用 `createBundledSkillProvider()`：扫描包内 `skills/` 目录、解析 YAML frontmatter（name / description / `user-invocable`）、要求目录名与 frontmatter 名严格一致、`get()` 时再次校验 locator 未逃逸出包根。这是最朴素也最安全的一种实现——没有索引、没有缓存、没有外部路径。

真正的工程量在**内容改写层**（`skill-provider.ts`，330 行，其中大半是文本）：

- `DSH_SKILL_BRIDGE`：给每个小说 Skill 前置 12 条 DSH 集成约束，核心是「DSH 拥有 workspace/模型/权限/子代理/UI，别起第二个运行时」「Role 只能经 `oh_story_role` 进入，不要走通用 subagent/Task/`subagent_type`」「不要检查 `.claude`/`.codex`/`.opencode`/`.zcode`/`.story-deployed`」「不要手改打包的 Skill 文件，脚本报错就停下来给作者看命令」。
- `DSH_SKILL_OVERRIDES`：按 Skill 名注入 `<skill-specific-dsh-override>`，逐条把上游面向 Claude Code/Codex 的做法翻译成 DSH 做法。例如 `story-setup` 明确「只初始化小说数据，不部署任何 Agent 平台文件」；`story-review` 要求「降级为 solo 时说清原因是 Role 运行时不可用，而不是告诉作者评审员没装」；`story-publish` 明确「只准备发布资料，绝不登录平台后台」。
- `DSH_NATIVE_SKILLS`：有 5 个 Skill（`story`、`story-setup`、`browser-cdp`、`story-long-scan`、`story-short-scan`）**整篇替换**为 DSH 原生版本（中文、带路由表与「当前书」定位规则），因为上游这几个 Skill 的主体是脚本驱动或平台部署，在 DSH 里根本没有对应物。
- 短剧侧用 `DSH_DRAMA_BRIDGE` + `DSH_DRAMA_OVERRIDES`，其中 `short-drama-produce` 与 `short-drama-edit` 的 override 是**函数**（运行时拼入适配器配置路径），这是全仓库唯一按宿主环境动态生成 Skill 文本的地方。
- 游戏与视频侧各有一个 bridge，把上游的 `dashboard_server.py`、`--edit-mode dub`、已删除的 `final_qc` schema 等「已不存在的东西」显式标成「不许跑/不许传」。

这套设计的效果：**上游文件逐字节固定（有哈希），行为却按 DSH 语义偏移**。代价是这 300 多行英文/中英混排的提示词本身成了需要维护的「第二套 Skill」。

### 5.3 Roles：7 个专家角色

`role-provider.ts` + `role-tool.ts` + `role-identity.ts` 合成一条完整链路：

- **载入**：从 `oh-story/roles/*.md` 去掉 frontmatter，前置 `OH_STORY_DSH_ROLE:<name>` 与 6 条边界（「你是原生 DSH 专家，工作区与可见工具就是你的全部权限边界」「必须用 `oh_story_bundled_reference` 读打包参考，不许退回旧平台路径」）。
- **工具白名单**：7 个角色各有固定 allow 列表并被调用方可见工具集求交集。`chapter-extractor` 只有 `read/glob/grep/write/edit`（无 bash）；`story-researcher` 最宽（含 `bash`、`web_search`、`web_fetch`）。
- **启动**：`startRole()` 兼容两种 DSH 子代理接口——有 `startActivation`（0.2.2 起的托管子代理）就用它，否则退回 `start("spawn", request)`。托管路径下，插件在 `agent/created` 事件里给子 Agent 打 persona（写 `deployment:persona-prefix` 段落）、`tools.restrict(allow)`、登记 Role 身份；若 DSH 没在发布前初始化该子 Agent，则 dispose 并报错，而不是带着未配置的子 Agent 跑。
- **双写参数**：`ManagedRoleSpec` 同时把 `parent/prompt/maxDepth` 平铺在顶层**并**放进 `request`。这是为 `0.2.2-rc.2` 的接口变更做的兼容（`.agents/notes/implemented/architecture/2026-11-12-role-activation-spec-both-shapes.md` 有完整取舍：不探测版本、不放弃旧宿主）。
- **身份识别**：`role-identity.ts` 用 `WeakMap<Session, Role>` 记身份，来源是 DSH 持久化在 `subagent/descriptor.label` 里的 `oh-story:<role>` 前缀。这让 `native-hooks` 能在子 Agent 第一次调工具之前就知道「这是 chapter-extractor」，从而套用写入围栏。
- **参考工具**：`oh_story_bundled_reference` 只服务 `story-setup/references/agent-references/**` 的白名单（realpath + 相对路径双重包含校验），并用 `tools.guard` 拒绝被同名 scoped 工具遮蔽——防止项目级 Skill 劫持或注入 Role 指令。

### 5.4 Hooks：三道闸门

`native-hooks.ts`（392 行）把上游 Oh Story 的写作纪律搬进 DSH 的 typed tool waterfall，同时刻意**只搬了一部分**（注释里逐条列出没搬的：Tracking checkpoint、毒性短语债、短篇闸门、shell 重定向写入）：

| 钩子 | 触发 | 行为 |
| --- | --- | --- |
| 长篇细纲闸门（`tools/pre-execute`） | `write`/`edit`/`str_replace_editor` 写 `正文/第N章*.md` 且文件尚不存在、且该书有 `大纲/` 或 `追踪/` | 必须存在非空 `大纲/细纲_第N章*.md`（去 BOM、去行首 `#`、去空白后 ≥30 字，与上游 `OUTLINE_MIN_CHARS` 对齐）；否则 deny 并给出补细纲的指令 |
| 导入窗口豁免 | 同上 | 书里没有 `追踪/_tracking-state.json` 且存在 DSH 自己的 `.story/work/导入中.md`（或上游的 `拆文库/<书名>`）时不拦——这是 `story-import` 复制正文的合法窗口 |
| 提取器写入围栏（`tools/pre-execute`） | 子 Agent 身份是 `chapter-extractor` 且写文件 | 只允许 `{拆文目录}/_analysis_cache/输入-{RAW\|REUSE}-{起}-{止}.md`；要求上级目录含 `chapter_index.csv` 或 `_progress.md`、路径在工作区内、章号区间有效；任何一条不满足就 deny 并给出规则原文 |
| 写后追踪提醒（`tools/post-execute`） | 非 Role 子会话成功写入长篇 `正文/` | 追加一条 `oh-story-post-write` 用户消息（DSH 类型化 source），提醒「这条提醒不代表本章完成」并给出 `tracking_commit.py draft` / `storyctl.py chapter commit` 的收尾路径 |

这三道闸门的价值在于：**把「模型应该遵守的流程」变成「宿主不放行的约束」**，且决策出现在 DSH 原生的审批/工具 UI 里，而不是被某个脚本静默吞掉。

### 5.5 工作区 HTTP API

`workspace-route.ts`（710 行）是全仓库最重的 Host 模块，把 8 条路由挂在 `/oh-story` 前缀上：

| 路由 | 方法 | 作用 | 关键防护 |
| --- | --- | --- | --- |
| `/oh-story/game-preview/:session/:project/*` | GET | 流式返回游戏 `build/app/**` | 独立信任判定（允许 loopback 别名跨站导航）+ 双层包含校验（root→app→target）+ 单文件 32 MiB + 每个响应都带 CSP |
| `/oh-story/config` | GET | `welcomeGuide` 实时状态 | 同浏览器信任边界 |
| `/oh-story/workspace` | GET | 文件清单 + 游戏/视频项目摘要 + 元数据错误 + welcomeGuide | 会话解析、1,000 文件上限、`skipVideoDirectory` |
| `/oh-story/file` | GET | 读创作文件（含 opaque version） | 扩展名白名单 + 根目录白名单 + 会话沙箱 |
| `/oh-story/file` | PUT | 原子写（`replaceIfVersion`） | 必须带 `baseVersion`；`editorMaxBytes` 上限；子会话一律 403 |
| `/oh-story/media` | GET/HEAD | 媒体字节流 | 扩展名白名单、`Range` 语义（RFC 9110）、本地流式 / 远端 256 MiB 回退 |
| `/oh-story/video-preflight` | GET | Python/ffmpeg/libass/ffprobe/凭据**存在性** | 30 秒缓存；只回布尔 |
| `/oh-story/drama-preflight` | GET | Python + 适配器配置 + 5 个适配器就绪状态 | 30 秒缓存 + in-flight 合并，避免并发重复探测 |

安全模型有四个明确层次：

1. **浏览器信任**（`workspace-request-trust.ts`）：`Host` 必须是 loopback 或显式 `trustedHosts`；`Sec-Fetch-Site: cross-site` 拒绝；`Origin` 必须与 `Host` 同源。游戏预览额外允许「从 loopback 别名 A 跳到 B 的文档导航」，因为预览 iframe 就是靠这个拿到独立 origin 的 `localStorage`。
2. **会话绑定**：路径从 DSH Session 拿 `cwd`，不接受请求方传入的工作目录；`agent.session.header.parentSession !== undefined || origin === "subagent"` 的子会话拿不到编辑器路由。
3. **路径包含**：`FsTarget` 解析 + `fs.contains()`，外加创作根目录与扩展名白名单（`creative-paths.ts`）。
4. **并发写**：读返回 DSH 的不透明 version，写用 `replaceIfVersion`，版本落后返回 412 让前端走冲突提示；`readVersionedFile()` 还会在「读→stat」窗口内重试 3 次，避免读到撕裂内容。

几处容易被忽略但很讲究的细节：

- `parseByteRange()` 严格按 RFC 9110：**畸形或不支持的 Range 当作没传（返回 200 全量），只有良构但越界才 416**。
- 媒体路由先试「宿主进程直接开文件流」（`nodeRealpath` + `realpath(root)` 再做 `relative` 包含校验，并要求 `size` 与 FS 报告一致），失败才回落到 DSH 的有界字节 API——这样远程后端不会把 256 MiB 读进内存，本地后端也不会二次拷贝。
- `previewContentSecurityPolicy()` 对**每个预览响应**都发，不只是 HTML：因为 `.svg` 以 `image/svg+xml` 提供，是活动文档类型，一个自导航的脚本 SVG 否则会落进无策略文档。
- 预检结果里 `MIMO_VIDEO_API_KEY` 被刻意排除（0.7.0 已不读它），`index-tts` 要求两个变量同时存在——这些是照上游实现读出来的，不是猜的。

### 5.6 Browser 侧

Client 入口 `src/client/index.tsx` 2,250 行，`inject = ["slots", "sessions", "conversation"]`，只注册三个**官方** slot：

| Slot | 贡献 |
| --- | --- |
| `shell.overlay` | 挂载 `oh-story-workspace`（session 作用域），即整个创作工作台；`SessionProvider empty` 时渲染欢迎引导 |
| `plugins.bundle.config` | 「插件 → `@oh-story/dsh`」页里的 `welcomeGuide` 开关 |
| `tool.call.toolview`（两个 key） | `oh_story_role` 与 `oh_story_production` 的紧凑卡片 |

工作台本身是「portal 进原生会话」的桥：用 `[data-conversation-content][data-conversation-session=…]:not([data-sidebar-chat] *) [data-conversation-scroll] > [data-slot='conversation.session']` 找到锚点，`createPortal` 进去，右侧永远是原生 Chat。**Chat、输入框、附件、草稿从不被替换**——这是整个前端设计里最硬的一条约束（`chat-context.ts` 只做「把上下文塞进输入框且不覆盖已有草稿」）。

纯逻辑与 UI 的分层做得比较克制，可以直接按文件读：

- `file-activity.ts`（408 行）：把 `chat.timeline` 里正在流的 tool-call 投影成 `FileMutationActivity`，**自己写了一个能读未闭合 JSON 字符串的 `jsonStringPrefix()`**，于是模型还在吐 `content` 时编辑器就能逐字显示；`undispatchedCalls()` 处理「Assistant step 已 settled 但 `tool/call` 事件还没到」的窗口（pre-execute 钩子与审批期间工具行不可见），`previewMutation()` 把流式 mutation 叠到磁盘快照上。
- `production-runtime.ts`（363 行）：付费任务状态机（`awaiting_confirmation → pending → running → succeeded/failed/canceled/dispatched_unknown`）的全部判定。`reconcileProductionJobs()` 用「DSH Queue 里有没有这一行 + Turn 是否在跑 + 工作区有没有新产物」三源对账；`dispatched_unknown` 的含义是「Turn 结束但没找到成果，别自动重试，先刷新避免重复计费」。它还有两处很细的保护：`settleSupersededCompositions()` 防止两次合成共用同一个成片路径互相「顶完成」；`outputsForJob()` 用 `supersededOutputIds` 防止旧的成片完成新的任务。
- `canvas-viewport.ts`（95 行）：无限画布的纯数学——`zoomAt`（锚点不动）、`wheelZoomFactor`（区分 deltaMode 的像素/行/页）、`fitRects`、`initialReadableViewport`（不是硬 fit，而是先保证 ≥0.65 可读）。
- `workbench-presence.ts` / `workbench-settings.ts`：按工作区记「展开/收起」与「哪些页卡可见」；读浏览器存储全程 try/catch（隐私模式、被禁站点数据都不能让工作台崩），并且**显式选择优先于工作区内容探测**。
- `game-preview-state.ts`（54 行）：把「iframe 触发 load ≠ 构建可用」这件事写成状态函数；探测请求打到**页面自己 origin**（跨站探测会被路由正确拒绝），构建中/有新版本优先于「探测失败」显示。
- `markdown-preview.tsx` / `jsonl-preview.tsx`：React 里安全渲染（隐藏代码块外的 HTML 注释、原生 HTML 当文本、外链只放行 http/https）、JSONL 逐行独立解析（一行坏不影响整篇）。
- 样式：`plugin.css` 1,505 行是主力，`game-canvas.css` / `video-studio.css` / `tool-card.css` 按区域拆；构建时用 esbuild 的 `?inline` 插件把 CSS 文本内联进 JS，工作台只注入一个 `<style>`，工具卡样式单独注入。

**组件树与状态源**（读 `index.tsx` 得到的实际分层）：

```
apply(context)
└─ shell.overlay → WorkbenchSeat(SessionProvider empty=WorkbenchWelcome)
   └─ oh-story.workspace (store: createWorkbenchStore, inject: conversation 四动作)
      └─ CreativeSplitBridge  key={sessionId}   一 Session 一挂载
         └─ SessionWorkbenchMemory              hydrated 前不渲染，先 restore 页面级副本
            └─ SessionWorkbenchBridge           MutationObserver 找锚点 → createPortal
               └─ CreativeWorkbench             主组件（单函数 1,195 行）
```

- 座位不是 slot 直接给的：桥接层用 `MutationObserver(document.body)` 反复查找 `[data-conversation-content][data-conversation-session=…]:not([data-sidebar-chat] *) [data-conversation-scroll] > [data-slot='conversation.session']`，找到后 `createPortal` 进去，并往 scroller 上发布 `--oh-story-scroll-height`、`--oh-story-composer-height`、`data-oh-story-layout`、`data-oh-story-workbench` 等变量/数据集（含「读者停在尾部时跨重排保持贴底」的处理）。
- 状态四源：① `defineStore` 的 `WorkbenchMemory`（35 字段：草稿缓冲、四台页签、生产任务、画布坐标与视口）；② `useChat` 选择器读 timeline；③ `useSession` / `useProjection("inbox","next-turn")` 读运行态、空白态与队列；④ 本地 state + `localStorage`（按 `cwd` 记工作台开合与页卡可见性）。
- **页面级 `Map<sessionId, WorkbenchMemory>` 是对 DSH 0.1.7「按 generation 丢弃 Session Store」的补偿**，`restore` 时还会清掉残留的 `saving` 标记。这是整层最脆的一处（升级宿主时最先碎）。
- 响应式**不用 `@media`**：桥接层每轮测量把布局写成 `data-oh-story-layout="compact|medium|wide"`（小说/短剧 620/900，游戏/视频 720/960），CSS 全部按属性选择器分支；Studio 另有 340 px 自测打 `data-oh-game-narrow` 与 `@container (max-width:420px)`。文档与冒烟里反复出现的「500 px」是**场景**（DSH 侧栏展开后视口 500 px、会话中列仅剩 212 px），不是断点值。

---

## 6. 四个工作台

四个工作台共享同一套「发现 → 投影 → 编辑 → 跟随」骨架，但各自的领域模型不同。

### 6.1 小说（story）

- **发现**：`正文/ 大纲/ 设定/ 追踪/ 对标/ 参考资料/` 六个目录，或根目录三件套 `正文.md / 设定.md / 小节大纲.md`（短篇）。
- **交互**：递归文件树 + Markdown 编辑器 + 原生 Chat；Agent 写文件时编辑器实时跟进，用户未保存草稿优先于 Agent/磁盘更新。
- **领域约束**：细纲闸门（5.4）、写后追踪提醒、`story-*` 14 个 Skill 与 7 个 Role。
- **默认打开**：`正文/*.md` → `正文.md` → `小节大纲.md` → `大纲/*.md`。

### 6.2 短剧（drama）

- **数据源**：每集的五份创作者文档（`剧本.md`、`视觉设定.md`、`分镜.md`、`图片提示词.md`、`视频提示词.md`），外加 `剪辑单.md`（v0.7 的装配记录，**不是**第六份创作真相）。
- **解析**：`drama-production.ts`（436 行）以四份文档为输入（`分镜.md`→`SHOT-*`、`图片提示词.md`→`IMG-*`、`视频提示词.md`→`MOTION-*`/`GROUP-*`、`视觉设定.md`→按标题推断 `VISUAL-*`），按 `## ` 切片并保留 `offset`，建 `targets: ID → (path, offset)` 索引；场景 ID 还要回 `剧本.md` 反查。`validateProductionProtocol()` 输出**带行号**的四类诊断：`duplicate_id`、`malformed_heading`、`unknown_reference`、`multiple_motions`。它明确「宁可报诊断也不猜」，且容错旧字段（`### 冻结关键帧提示词` 回落、`开场画面`/`动作过程`）。视图侧再叠三张派生态：`versions`（工作区媒体按文件名归到 target）、`sequence`（成片顺序）、`jobs`（任务卡）。
- **视图**：默认进入按集隔离的无限画布（故事场次 / 角色与场景参考 / 分镜关键帧 / 视频片段 / 可玩成片），顶部有「画布 / 素材 / 生成记录 / 成片」与「镜头清单」；点卡片能跳回原文、切换采用版本、把镜头送进 Chat。
- **付费链路**：卡片上的「准备生成」只发一条 **prepare-only** 的 `/short-drama-produce` 提示词；任务停在 `awaiting_confirmation`，创作者在 Chat 里确认后，Agent 才通过 `oh_story_production` 用同一个 jobId 注册；`oh_story_production` 只更新 UI 投影（`open_section` / `focus_target` / `set_sequence` / `track_job`），零文件、零网络、零计费副作用。
- **成片**：`/short-drama-edit` 先写 `剪辑单.md`，再跑 `edit_tool.py check`，最后渲染到 `剧集/<EP>/制作成果/成片/`；未采用镜头必须显式列在 `- 未采用镜头：` 一行，画幅不一致会被拦下，同画幅不同分辨率/帧率会自动统一。

### 6.3 游戏（game）

- **数据源**：`game-adaptations/<project>/`，可玩入口固定 `build/app/index.html`，QA 唯一真相是 `qa/verification.json`。画布只认 6 个约定路径的 Markdown（初始坐标写死在 `KNOWN_CREATIVE_DOCUMENTS`），`design/GAME_DESIGN.md` 的标题再切出角色/世界派生节点。
- **发现**：Host 侧 `previewDigest()` 递归算 `build/app` 的 sha256（截断 16 位）作为构建版本；`gameProjectTitle()` 从 `PRODUCT_BRIEF.md` 首个标题剥出项目名（去掉 `PRODUCT_BRIEF —` 与书名号，因为 UI 自己会加）。
- **视图**：「试玩 / 创作画布 / 文稿」。试玩是独立沙箱 iframe，跑在 loopback 别名上（`127.0.0.1 ↔ localhost` 互换）以获得隔离 `localStorage`；无法隔离时降级 iframe sandbox 去掉 `allow-same-origin` 并如实提示「存档不可用」。
- **关键交互**：Agent 重建期间左侧继续跑旧版；新版就绪只提示「新的试玩版本已准备好」，由创作者点「载入新版本」——避免自动刷新冲掉试玩进度。试玩反馈直接进原生 Chat，不设第二套笔记接口。
- **边界**：没有 QA 页卡、通过率徽章或评分卡；`PLAYTEST_NOTES.md`（如果存在）就是普通文件。

### 6.4 视频解说（video）

- **数据源**：`video-recaps/<project>/`，原片 `sources/`、工作区 `work/`、成片 `outputs/`；跳过 `frames/ tts_segments/ asr_chunks/ chunks/ cache/ tmp/ .subtitle_measure`。
- **投影**：`video-project.ts`（252 行）读 7 个 JSON（`project / recap_run_manifest / assembly_manifest / narration / clip_plan_validated / visual_audio_board / recap_story_plan`），产出 4 态（`not-started / working / waiting / ready`）与阶段标签；`video-narrative.ts`（258 行）把解说稿与保留原声段投影成统一时间线。创作画布把「核心悬念 / 原片依据 / 开场钩子 / 转折 / 情绪落点 / 保留原声 / 成片」排成三列网格，**只有 `videoSourceRange` 能证明的 source↔segment 才连边**——时间轴只画有证据的关系。
- **双时钟纪律**：这是全项目最讲究的一处领域逻辑。剪辑模式下 `narration.json` 记的是**成片时间**，要跳回原片必须由 `clip_plan_validated.json` 的区间重叠换算（`mappedSourceRanges()` 会检查覆盖连续性、按比例缩放、上限 32 段）；映射缺失/时间基准未知/一段跨多处原片时**禁用跳转并如实提示**，绝不硬凑时间点。
- **编辑**：逐段改解说词只更新 `narration.json` 对应字段的文字，保留起止时间与其它元数据，走共享缓冲区 + CAS 原子保存；改完标为草稿，**不会自动重跑配音**，也不会替换正在播放的视频。
- **边界**：明确不是非线性编辑器——不做多轨时间线，不伪造音频波形与逐字时间轴；`制作详情` 只展示运行清单与宿主预检（并声明 `scripts/doctor.py` 在 Agent 执行环境里才是权威）。

---

## 7. 文件与项目协议

`creative-paths.ts`（53 行）是「什么算创作文件」的唯一真源：

| 常量 | 内容 |
| --- | --- |
| `STORY_DIRECTORIES` | `正文 大纲 设定 追踪 对标 参考资料` |
| `DRAMA_DIRECTORIES` | `输入 项目开发 设定集 剧集 交付 创作者决策 审查` |
| `GAME_DIRECTORY` / `VIDEO_DIRECTORY` | `game-adaptations` / `video-recaps` |
| `SHORT_STORY_FILES` | `正文.md 设定.md 小节大纲.md` |
| `ROOT_FILES` | `short-drama.json` + 短篇三件套 |
| 可编辑扩展名 | `.md .txt .json .jsonl`（游戏另加 `.html .css .js .mjs .cjs .ts .tsx .jsx`，视频另加 `.srt .ass`） |
| 媒体扩展名 | png/jpg/jpeg/webp/gif + mp4/webm/mov/mkv + mp3/wav/m4a/aac/flac |

`CREATIVE_DIRECTORIES` 的顺序是有意的：视频与游戏排在小说/短剧之前，让 manifest 驱动的两个 Studio 先被发现，避免一个巨大的文字工作区吃掉 1,000 文件的共享预算。

---

## 8. 上游知识资产与同步机制

四套资产都是**固定副本**，`manifest.json` 记录上游仓库、commit、release 版本、Skills/Roles 列表，以及**逐文件 sha256 + 字节数**（oh-story 还记 `agentsVersion`）。

| 资产 | 版本 | commit | 内容 |
| --- | --- | --- | --- |
| oh-story | 0.10.5 | `41a9b6c8…` | 14 Skills、7 Roles、`agents_version` 44 |
| drama | 0.12.1 | `37232f6d…` | 12 Skills（7 个带脚本自测） |
| novel-to-game | 0.9.0 | `48328cd7…` | 5 Skills（不含上游示例游戏） |
| video-recap | 0.7.1 | `36df69fe…` | `video-recap` + `video-reference`（都可用户唤起） |

同步与校验是两组脚本：

- **同步**：`pnpm assets:sync:{story,drama,game,video}`（或 `assets:sync` 全量），从相邻 checkout 复制，同时写 manifest；同步时拒绝 `__pycache__`、`.pyc`、`.DS_Store`，并按各上游的排除名单剔掉平台胶水（drama 的 dashboard、video-recap 的审片台、oh-story 的 CDP 登录抓榜器与 `deploy-*.md`）。
- **校验**：`pnpm assets:check` 跑四个 parity 脚本 —— 逐文件哈希、目录清单、Skill 数量、排除项必须不存在、drama 的 7 个脚本自测、视频的清单字段与上游 writer 对齐。

`CONTRIBUTING.md` 对同步提交有硬要求：必须连同 manifest 一起评审，不能手工改固定资产，不能绕过哈希校验；若上游含破坏性变更，PR 还要说明旧项目迁移边界，并同步更新 DSH 桥接说明、演示样例、浏览器测试与真实接口回归脚本——「不能只核对 Skill 目录数量，也不能因为旧脚本还在就继续沿用旧流程」。

---

## 9. 质量工程

### 9.1 测试分层

| 层 | 命令 | 覆盖 | 我的核对 |
| --- | --- | --- | --- |
| 确定性门禁 | `pnpm verify` | lint（类型感知规则 + `--max-warnings=0`）+ typecheck（strict + `noUncheckedIndexedAccess` + `exactOptionalPropertyTypes` + `verbatimModuleSyntax`）+ 4 份资产 parity（含 7 个 Python selftest）+ DSH 边界（递归扫 `packages/`、`scripts/`，扫到 0 文件也算失败）+ 发布脚本 15 例 / 上游更新 3 例 + 270 个单测 + 构建 | 逐项串在 `package.json:39`；任一环失败即红 |
| Cordis 契约 | `pnpm test:contract` | 真实 Context/Fiber/provide/inject 拓扑（`*.contract.test.ts`） | 有 3 个契约测试文件（role-tool-context、welcome-guide、role-provider） |
| 跨平台 | `pnpm verify:portable` | macOS（Intel 26）+ Windows 上 type/asset/单测/构建 | `ci.yml` portability job 使用 |
| 打包集成 | `pnpm test:dsh` | 打 tarball → 装进隔离 DSH home/profile → 起官方 Web → Chrome 断言 | `native-dsh-smoke.ts` 3,182 行 |
| 真实 provider | `pnpm test:dsh:real` | 付费 DeepSeek 兼容性观察（2 次 Role 调用、durable events、项目摘要不变、日志脱敏） | `native-dsh-real.ts` 236 行；手动 workflow |
| 发布门禁 | `pnpm verify:release` | verify + 三条宿主线的打包 Chrome | `release.yml` 唯一发布前置 |

### 9.2 单测与契约测试

36 个文件、270 个用例（269 个 `it()` + 1 组 `it.each` 展开 2 例，其中 13 个是 `*.contract.*`）、5,013 行。分布上能看出团队把测试压在「有状态机/有解析/有安全判定」的地方：`native-hooks`（629 行、31 例）、`production-runtime`（24）、`file-activity`（20）、`drama-adapters`（16）、`drama-production`（14）、`game-preview-state`（11）、`skill-provider`（9）、`role-tool`（8）+ 契约（7）。几乎所有安全与状态机逻辑都是**纯函数 + 单测**。

一个刻意的取舍：仓库**没有 vitest 配置文件**，`.tsx` 用例全部走 `react-dom/server` 的 `renderToStaticMarkup` 做静态渲染断言，不做 jsdom 交互测试——所有 DOM/交互契约都交给原生 Chrome 冒烟独占（见 9.3），这样避免了两套不一致的 DOM 环境，代价是组件交互没有便宜的单测兜底。

### 9.3 打包冒烟（`native-dsh-smoke.ts`）

这是这个项目最不寻常的一份资产：一个 3,182 行的脚本，做的是「把插件真的打包、真的装进一个新 DSH、真的用 Chrome 点一遍」。它验证的清单（来自 `docs/VALIDATION.md`「Native DSH Web audit」）覆盖：

- 能力目录：14+12+5+2 个 Skill 全部从 `@oh-story/dsh/lib/` 解析到；
- 工作区安全：会话作用域读、20 写者原子 CAS 竞争、陈旧写拒绝、路径穿越拒绝、媒体字节区间、生成游戏 CSP 拦内联脚本；
- 编辑器并发：编辑→保存→重读→冲突→恢复真实文件；
- 文件跟随：流式 write 预览、磁盘对账、人类草稿保护、Chat 文件链接跳转；
- `oh_story_role` 端到端（narrative-writer 子代理读打包参考再回父会话）；
- 欢迎引导：空白会话渲染、500 px 容器内、持久关闭写进 `profiles/web/cordis.patch.yml`、从插件页重新开启、开始对话后自动退役；
- 工作台设置：按工作区隐藏/恢复、最后一个页卡保护、Session A/B/A 共享、刷新持久、工作区隔离；
- 小说/短剧页卡切换、五份文档互斥、Markdown 安全预览；
- 游戏：真实 iframe 输入、CSP 拦截、别名 origin 存档/读档、显式载入新版本、跨视图不丢进度、500×900 切换、无 QA 页卡；
- 视频：空状态运行环境预检、原片/剪后/成片切换、分段导航、显式载入新版本；
- 短剧：两集隔离、画布平移缩放与节点拖动、跨集素材复用、prepare-only 派发、队列移除与 Turn 取消、`oh_story_production` 焦点回放、混静态/视频合成；
- 桌面与 500 px 三栏几何、长回复滚动时 Composer 定位。

它的 fixture provider 也值得一提：本地起一个 Anthropic 兼容的 `/v1/messages` SSE 服务，按当前轮 prompt 文本路由剧本（写文件、todo、Role 父子、production focus、长答复、视频构建），把 `tool_use` 的 `arguments` 拆成 14 字符一个的 `input_json_delta` ——**目的就是让工具卡在真正执行前就开始流式渲染**，从而能测「pre-dispatch 窗口」；对 Role 子 Agent 读打包参考的行为还做了**负向断言**（拿不到含指定原文的 `tool_result` 就返回 422）。整套脚本没有用 Playwright 的 `expect`，而是 256 处手写 `throw`，失败时打印脱敏 stack + mock 请求流水 + DSH 日志尾 16 KB，成功时打印 40+ 字段的 JSON 契约（如 `workbenchTabs: per-workspace-hide-restore-persist`、`atomicCasWriters`、`roleToolE2e`）。

### 9.4 构建期的 6 类硬护栏（`scripts/build-dsh-plugin.ts`）

1. Host 包体不得含 `dsh-sdk-jsonrpc` / `DeepSeekHarness` / `FakeRuntimeAdapter` / `NativeDshRuntimeAdapter` / `EventSource`（禁止平行运行时残留）；
2. Browser 包体不得含 `react-dom.development` / `react.development` / `process.env.NODE_ENV`；
3. Browser 包体 ≤ 400 KB（超了直接失败）；
4. 排除项（抓榜器、dashboard）不得出现在产物里；
5. 每个知识根写一份**无 `type` 字段**的 `package.json`，否则 require-based 检查器会被当 ESM 加载而崩；
6. 真的 spawn 一次 `check-outline-contract.js`，确认 CommonJS 检查器能加载。

第 5、6 条来自 `0.1.17` 的那次真实事故（审计发现四个随包检查器在 DSH 里全部 `require is not defined`），现在变成了构建期回归。产物形态补充：Host 是单文件 ESM `lib/index.js`（external `@deepseek-ai/*`，`target: node24`）；Browser 是单文件 **CommonJS** `lib/client.js`，被 banner/footer 包成 `window.__ModuleLoader__.load({id:"@oh-story/dsh",factory:…})`——这是 DSH 浏览器模块加载器的硬契约；类型声明由 `tsconfig.build.json` 以 `emitDeclarationOnly` 单独输出到 `lib/types/`；`files` 只发 `cordis.patch.yml` + `lib/**/*` + LICENSE + README。

一条小瑕疵：Host 包生成 sourcemap 后又剥掉了行尾空白（`build-dsh-plugin.ts:57`），sourcemap 的列映射因此与最终字节有极小偏移，线上报错定位可能差几列。

---

## 10. CI/CD 与发布链

### 10.1 四类 workflow

| 文件 | 触发 | 结构 |
| --- | --- | --- |
| `ci.yml` | push `main` + 所有 PR | `Quality gate`（Ubuntu，15 min，`pnpm verify`）→ `Portability`（macOS 26 Intel + Windows，20 min，`verify:portable`）→ `Packaged DSH Web integration`（needs quality，25 min，装 Chrome，`test:dsh` + `test:dsh:rc`）；PR 上 `cancel-in-progress: true` |
| `real-provider.yml` | 手动 | `credential-preflight` → `deepseek` → `summary`；summary 永远运行并把结果归入 `EXECUTED_AND_PASSED / EXECUTED_AND_FAILED / SKIPPED_NO_CREDENTIAL / PREFLIGHT_FAILED / PROVIDER_JOB_NOT_COMPLETED`，**只有第一种返回 0** |
| `release.yml` | push `v*` tag / 手动（仅 `main`，非发布演练） | `verify`（35 min：tag 形态校验 → `release.mjs check` 版本与 CHANGELOG → `release.mjs ci-proof` 证明**该 commit 的最新 main CI 四 Job 全过** → `verify:release` → `pack` → 生成 `RELEASE-MANIFEST.json` → `PROMOTION-PROOF` / `ci-proof` 摘要 → 上传唯一可提升产物）→ `github-release` 与 `npm`（都先 `verify-manifest` 重新校验字节）→ `verify-public`（匿名字节比对、npm integrity、隔离安装） |
| `upstream-updates.yml` | 每日 01:17 UTC + 手动 | 跑 `upstream-updates.mjs`，对四套 Skill 与 DSH 的新版本开 issue（支持 `--dry-run`）；用 GitHub compare 判 `ahead/diverged`、DSH 走 npm dist-tags，每个「依赖@版本」用 body 里的 HTML 注释 marker 去重，**关掉的 issue 视为永久拒绝** |

一个容易忽略的细节：`ci.yml` 的 `Portability` matrix 里 `os` 值仍写 `macos-latest`，实际 runner 用 `macos-26-intel`——因为分支保护的必需检查名必须保持不变。

### 10.2 发布过程的证据链

`scripts/release.mjs`（707 行，另 438 行测试）不是「build + publish」的壳，而是一套**来源绑定**机制：

- `check`：tag 名必须等于包版本，CHANGELOG 必须有对应条目；
- `ci-proof`：通过 GitHub API 确认该 SHA 的最新 main CI 尝试里四个 Job 全绿。细节相当硬：HEAD 必须等于输入 SHA 且是 `origin/main` 祖先；仓库必须是公共 `zenstory-ai/oh-story-dsh` 且 `main` 受保护；远程 tag 不得被移动；只采信**同一 SHA 最新一次** main push run（旧的成功不算）；check-suite 来源 app 必须是 15368；四个必需 Job 名（`Quality gate`、`Portability (macos-latest)`、`Portability (windows-latest)`、`Packaged DSH Web integration`）各自唯一且成功；最后重取一次 run 防止 attempt N+1 竞态；
- `manifest` / `digests` / `verify-manifest`：清单绑定 tarball 哈希、`GITHUB_SHA`、run id/attempt、artifact 名，并把三份记录的摘要跨 Job 传递后再核对；
- `github-publish`：只追加，已存在且字节一致则跳过，不一致直接失败（绝不覆盖已发布资产）；
- `npm-publish`：优先 Trusted Publishing（OIDC），有 `NPM_TOKEN` 时走 0600 临时 npmrc 的兜底；
- `verify-public`：匿名下载 GitHub 资产逐字节比对 + npm integrity + 隔离目录真实安装（12 次 × 10 s 等 npm 传播，再 `--ignore-scripts --legacy-peer-deps` 干净安装校验版本）。

两处真实但轻微的不一致（值得记一笔，不影响产物正确性）：`v0.1.26` 的 tag 打在 `ba5e6d9`（#127 文档 PR）而不是 `e455ca5`「release: 0.1.26」；`v0.1.27` 的提交时间是 11-18 02:46，而 CHANGELOG 标题写 `[0.1.27] - 2026-11-17`。

这套设计回答了一个具体的历史教训（`VALIDATION.md` 里 0.1.13 的记录）：tag 工作流的 npm 相对路径参数失败，恢复时**复用同一份 producer artifact**，并用 manifest 把包源码绑到 `f207fa9…`，而不是重新构建一个「看起来一样」的包。

### 10.3 依赖与供应链卫生

- Actions 全部按 **commit SHA** 固定（`actions/checkout@3d3c42e…` 等），并注明版本注释；
- Dependabot：npm 周更 + 3 天 cooldown + `ignore: @deepseek-ai/*`；actions 周更 + 7 天 cooldown；
- `pnpm install --frozen-lockfile` 全链路；
- `publishConfig.provenance: true`。

---

## 11. 安全与隐私模型

威胁面很小但被认真对待：插件**不开自己的网络监听**，只挂 DSH 已有 web server 的 `/oh-story` 前缀；进程内不读凭据值。

| 风险 | 处理 |
| --- | --- |
| 跨站请求伪造 / DNS rebinding | Host + Origin + `Sec-Fetch-Site` 三重校验，默认只信 loopback；非 loopback 必须在 `trustedHosts` 显式列出，坏格式让插件加载失败 |
| 子 Agent 越权编辑 | 子会话拿不到编辑器路由（403）；`chapter-extractor` 子代理的写入被围栏到单个批次文件 |
| 路径穿越 | `safeRelativePath()` + 创作根白名单 + `fs.contains()`；游戏预览额外做 app 目录与 target 双重包含 |
| 恶意游戏构建 | 预览每个响应带 CSP（`default-src 'none'`、`object-src 'none'`、`base-uri 'none'`、`form-action 'none'`、`frame-ancestors` 只放行自身与 loopback），并以 `sandbox` 指令自限 |
| 并发写覆盖 | `replaceIfVersion` + 412 冲突提示 + 人类草稿优先 |
| 大文件 / 大目录拖死进程 | 编辑器 2 MiB、媒体 256 MiB、预览单文件 32 MiB、清单 1,000 文件、预览遍历 5,000 项 |
| 凭据泄漏 | 预检只回布尔；适配器配置只有 argv 与超时，写在 `0o700` 私有目录、`0o600` 文件、temp+rename 原子替换，且目录必须属于当前 uid，符号链接/他人目录一律拒绝 |
| 紧耦合的 prompt 注入面 | `oh_story_bundled_reference` 白名单 + guard 拒绝被同名工具遮蔽；Skill 桥接显式禁止读 `.claude`/`.codex` 等外部 Agent 目录 |
| 上游资产夹带 | 同步排除 + parity 校验 + 构建期断言，三层 |

隐私上还有一条产品承诺：**插件自身不发起隐藏的模型请求**，Token 消耗全部由 DSH 原生统计；媒体 API 是用户自己配的外部服务。

---

## 12. 演进史

### 12.1 时间线（关键节点）

| 时间 | 版本/提交 | 主题 |
| --- | --- | --- |
| 2026-08-20 | `a79710d` | 首个提交：原生小说 + 短剧工作台（文件树 + Markdown/JSONL 编辑器 + 原生 Chat） |
| 2026-08-21 | v0.1.0 / 0.1.1 / 0.1.2 | 同日三发；随包 13 个小说 Skill、7 个 Role、10 个短剧 Skill |
| 2026-09-02 | 0.1.5 | 视频工作台 + 游戏面板 + 短剧「生产」视图；付费生产定为「预检 → 明确确认 → 登记同一任务 → 执行」 |
| 2026-09-04 | 0.1.7 | **工作台不再接管每一次会话**（#29）：只有工作区真有创作项目才接管布局 |
| 2026-09-16 | PR #46/#47 | 决策笔记制度建立（最早两篇是 README 相关） |
| 2026-09-25 | 0.1.10 | 修 DSH 0.1.7 导致的**整页空白**（#50：读已删除的 `SessionSnapshot.queue` 抛错，Slot 被错误边界收走）；peer 收紧为 `>=0.1.7-rc.2 <0.1.8-0` |
| 2026-09-28 | 0.1.12 | 兼容线整体移到 DSH 0.2.0-rc.1，确立「一段比较子只覆盖一条补丁线」的写法 |
| 2026-10-03 | 0.1.13 | **发布流水线重写**（Tag/版本/CHANGELOG/受保护 main/同 SHA CI 五证 + SHA-256/512 绑定 + promotion proof）；npm 发布事故与公开渠道恢复 |
| 2026-10-08 | 0.1.14 | 短剧无限画布、生产视图状态胶囊 |
| 2026-10-19 | 0.1.17 / 0.1.18 | DSH 0.2.1-rc.2、Oh Story 0.9.0；新用户审计发现 4 个插件缺陷并修复（ESM/CommonJS 检查器、短篇工作台不可见、空白页卡、欢迎卡误导） |
| 2026-10-27 | 0.1.19 | DSH 0.2.1-rc.4、Oh Story 0.9.1、Drama 0.9.2、NovelToGame 0.6.1 |
| 2026-10-30 | 0.1.21 | `/story-publish` 上线（只准备资料不登录后台） |
| 2026-11-04~05 | `d180874` / 0.1.23 | **工作台大改版**：短剧无限画布、游戏与视频改三视图 Studio；不再随包内置示例游戏（省 ~18 MB） |
| 2026-11-12 | 0.1.25 | DSH 0.2.2-rc.1 成为默认；video-recap 0.7.0 六技能合一、NovelToGame 0.8.0 七→五技能；Role 双形态激活兼容 |
| 2026-11-15 | 0.1.26 | 四套资产全量同步（Oh Story 0.10.5、Drama 0.12.0、NovelToGame 0.9.0、video-recap 0.7.1）；代码冗余与边界清理 |
| 2026-11-17 | 0.1.27 | 工作台设置（页卡显隐）、欢迎引导可持久关闭、Drama 0.12.1 |
| 2026-11-21/22 | `5d26afd` | Dependabot cooldown 对齐 pnpm `minimumReleaseAge`、CI 并发策略、文档中文润色 |

节奏：**88 天 28 个版本**（2026-08-21 → 2026-11-17），平均约 3 天一个版本，但分布很不均匀——08-21 一天三发，08-23 → 09-01 静默 9 天，09-10 → 09-25 静默 15 天（最长），10-19 一天双发；11 月稳定在 2–4 天一版。提交数按月递减（8 月 32、9 月 27、10 月 21、11 月 14 至 22 日），而版本密度不降，说明提交被压成 squash PR、单个提交的信息量上升。前两个月是「把四个工作台立起来」，之后稳定在**每个版本跟一次上游同步或一次宿主兼容**的节拍上；0.1.27 发布后至今还有 5 天纯维护提交（Dependabot / CI / 文档）。

### 12.2 三条演进主线

1. **宿主跟进**：从 `0.2.0-rc.2` 一路跟到 `0.2.2-rc.3`，方式是「默认线 + 试用线 + 旧兼容线」同时验证，并且每遇到接口变更就写笔记（`2026-09-28`、`2026-10-16`、`2026-10-29`、`2026-11-12`、`2026-11-15`）。兼容不是口头承诺，而是 `test:dsh:rc` / `test:dsh:next` 两个打包冒烟 + semver 区间。
2. **上游 pin 跟进**：四套资产逐版本同步，每次 PR 都带 manifest 与迁移说明。可以看到上游自身的合并潮（video-recap 六→一、NovelToGame 七→五）如何被插件吸收：字段改名、路径语义、质检 schema 都要在工作台解析层同步。
3. **界面演进**：文件树 + 编辑器（小说/短剧 1.0）→ 无限画布（短剧）→ 三视图 Studio（游戏/视频）→ 工作台设置与页卡治理（0.1.27）。方向是「作品画面当主角、技术参数收进详情、付费先确认」。

### 12.3 主动砍掉的东西

`.agents/notes/implemented/simplification/` 与 CHANGELOG 的 `Removed` 段记录了这些减法，它们比加法更能说明产品判断：

- 随包示例游戏《金瓶梅 · 风月总账》（上游做成约 100 MB 的互动影游）→ 移除，安装包小约 18 MB；示例入口、项目列表分组、专用预览路由一并删掉。
- 宿主侧游戏 QA 状态机（`game-verification.ts` + 其单测）→ 删除，QA 只留 `/game-qa` 与 `qa/verification.json`。
- 一次性历史补发工作流 `recover-v0.1.13.yml` → 删除。
- 视频的 dub（英译中/克隆原声）、MiMo 解说评审、分片概览 → 随上游 0.7.0 一并下线，并明确「仍需要 dub 请单独用 0.6.2」。
- 短剧旧的 JSON/JSONL 检查器与 v0.5 结构化项目 → 只读保留，新项目一律 creator-first。
- 重复实现：创作路径归一化、随包路径解析、画布平移缩放、工具卡样式、同步/冒烟脚本的公共函数 → 各抽一个共享模块（代价是「读单个调用点要多跳一层导入」，笔记里如实写了）。

### 12.4 决策笔记制度

39 篇笔记全部处于 `implemented/`（**`proposed/` 与 `rejected/` 目录都不存在**），分类分布：process 15、feature 9、bug-fix 8、simplification 4、testing 2、architecture 1。制度是 2026-09-16 才建立的，比首版晚约 4 周，因此 0.1.0–0.1.9 的决策只能从 CHANGELOG 反推；94 个提交里有 26 个（28%）触及 `.agents/notes`，绝大多数笔记与代码/发版落在同一个 squash 提交里（例如 #131 同时带「工作台设置」「Drama 0.12.1」「macOS runner 容量」三篇）。

格式严格遵循 `AGENTS.md`（`# Agent Note:` + `Status:` + `## Problem` / `## Decision`（现在时）/ `## Alternatives considered` / `## Consequences` / 验证或来源），**质量稳定**：我抽读的「Role 双形态激活」与「冗余清理」两篇都写了被否掉的备选方案、跨版本取舍的代价、以及可复现的验证清单（含修复前会失败的具体报错）。决定反转也是真实执行的——用新笔记链旧笔记而不改旧 `## Decision`（试玩笔记整链被「工作台收敛」反转、无条件欢迎卡被「工作台设置」反转）。

三处可改进的元问题：① `proposed → implemented` 状态机从未启用，所有笔记都是「事后记录」；② 文件名日期与提交日期有 5 处差 1 天（11-03→11-04、11-04→11-05、10-08→10-09、11-15→11-16、11-17→11-18），严格按 `AGENTS.md`「日期取决定首次出现的提交」是待修项；③ 分类有漂移：`simplification/2026-10-15-reviewed-upstream-document-sync.md` 实为同步流程约束而非简化决策，而真正的架构决定（「不接管每个会话」、三视图职责边界）散落在 feature/process 里，architecture 只有 1 篇。

---

## 13. 工程实践亮点

1. **边界用文档钉死、用脚本断言**。归属表 → 模块划分 → `check-dsh-boundary.ts` 递归扫描 72 个非插件文件 → 构建期「禁止平行运行时字符串」。四层都在同一件事上发力。
2. **纯函数 + 薄 UI**。付费任务状态机、时间轴换算、画布数学、文件跟随投影、路径判定全部是无副作用的纯模块，并且在 `tests/` 里有对应用例；UI 只负责渲染与事件。
3. **失败要能看见、但不许骗人**。`dispatched_unknown`、`- 未采用镜头`、`预览载入失败 · 可重新载入`、`未测项一律报未测`、`SKIPPED_NO_CREDENTIAL 不算通过`——这套「宁可标不确定，也不给假绿」的口径贯穿插件、Skill 文本、CI 与发布。
4. **对「宿主 UI 的不稳定性」有纪律**。选择器一旦因 DSH 改版失效，笔记里会记录原因（`0.2.2-rc.2` 把滚动容器包进 `conversation.hero.frame`），并在冒烟里保住断言。
5. **上游同步是一等公民**。manifest + 哈希 + 排除项 + 自测 + 每日版本巡检 issue，把「跟进开源上游」做成可审计的流程而不是手工复制。
6. **发布可复现到字节**。来源绑定清单、CI 证明、promotion proof、匿名核对、隔离安装；重跑不覆盖已发布资产。
7. **提示词也是代码**。Skill 桥接与 override 写在 TS 里、有单测断言关键句子（例如 14 个 Skill 的目录、`story` 的路由、`story-setup` 的边界句），而不是散落在文档里。
8. **成本意识**。付费调用要确认、浏览器包 400 KB 预算、示例游戏因体积被砍、`preflight` 30 秒缓存并合并并发探测。

---

## 14. 风险与不足

### 14.1 结构性风险（高）

| # | 风险 | 证据 | 影响 |
| --- | --- | --- | --- |
| R1 | **与四套上游的隐式字段契约** | 工作台靠正则解析上游 Markdown（`### 首帧提示词`、`连戏锁`、`未采用镜头`…）与 JSON 字段；0.12.0 一次字段改名就要在工作台做兼容回落 | 上游任一次改名都可能让生产视图/成片链路报错；parity 只能证明「文件没变」，证明不了「解析仍然正确」 |
| R2 | **多宿主版本兼容是持续成本** | Role 参数双写、两套选择器、三段 semver、`overrides` 钉 40+ 包 | 每跟一个 rc 都要临时副本做类型检查 + 打包冒烟；双写字段在旧线退场后必须记得删 |
| R3 | **预发布依赖** | DSH `0.2.2-rc.1`、Cordis `4.1.0`、Schemastery `3.19.0` 均为 rc/新版本 | 宿主破坏性变更直接打断插件；只能靠「默认线 + 试用线」提前发现 |
| R4 | **总线因子 = 1** | `shortlog` 显示 `pitechen` 83 + `worldwonderer` 9 是**同一邮箱（`xtchen.pitt@gmail.com`）的两次改名**，`C3nHx` 2 次是唯一外部贡献，`dependabot[bot]` 14 次 | 实质是**单人项目**：任何中断都会让发布停摆；3,182 行冒烟、2,250 行客户端入口、707 行发布脚本这三个「只有一个人能改」的文件尤甚 |

### 14.2 代码级热点（中）

| # | 热点 | 规模 | 观察 |
| --- | --- | --- | --- |
| R5 | `src/client/index.tsx` | 2,250 行，占 Client TS/TSX 的 33%；其中 `CreativeWorkbench` **单函数 1,195 行**，体内 28 个 `useStore`、18 个 `useEffect`，文件最长一行 773 字符 | 一个组件同时是四个工作台的控制器。另有三处可压缩的重复：`MediaPreview` 在 `production-canvas.tsx` 与 `drama-production-view.tsx` 各写一遍、`stopPointer` 三处、`WorkbenchMemory` 的 30 个 setter 是手写 `applyUpdate` 模板（可压成一个 `set(key, update)`）。`reconcileSequence` / `reconcileProductionJobs` 每次 render 都 `JSON.stringify` 全量比较，`useWorkspace` 4 秒轮询也是全量 stringify——文件多时是隐性成本 |
| R6 | `scripts/native-dsh-smoke.ts` | 3,182 行 | 单文件承载二十多组 Chrome 场景；失败定位成本高，也难以按场景并行 |
| R7 | `workspace-route.ts` | 710 行 | 8 条路由 + 安全 + 媒体 + 预览 + 预检集中在一处；虽然纯函数（`parseByteRange`、`previewContentSecurityPolicy`、`gameProjectTitle`）已可单测，handler 仍偏长 |
| R8 | `skill-provider.ts` 的提示词常量 | 约 250 行文本 | `short-drama-produce` 的 override 是超长单行字符串（含被截断的风险：单条就有数千字符），可读性与 diff 友好度都差 |
| R9 | 目录名硬编码 | `creative-paths.ts` 的 6+7 个中文目录 | 上游新增/改名目录必须改代码；没有与 manifest 的一致性断言 |

### 14.3 流程与验证缺口（中低）

| # | 缺口 | 说明 |
| --- | --- | --- |
| R10 | 真实 provider 只在发布前人工跑 | CI 里只有 stub/fixture；「模型实际怎么用这些 Skill」的回归靠 `test:dsh:real` 的少量角色调用，覆盖面窄，且要花钱 |
| R11 | 少数行为无自动化 | 例如「会话运行期间文件树定期刷新」（0.1.18 已注明无自动测试）；真实 `ffmpeg` 渲染路径依赖宿主环境 |
| R12 | 环境门槛 | 需要 Node 24 + pnpm 11.7 + Python 3 + Chrome；当前 checkout 连 `node_modules` 都没有（本次报告的验证边界即来自此） |
| R13 | 文档体量大且双语 | README 235 行 + EN 291 行 + DESIGN/ARCHITECTURE/VALIDATION 近 1,000 行，且需要与上游版本号、截图、演示 GIF 同步；历史上已多次因文案与事实不符而返工（0.1.27 的 #128） |

### 14.4 只从脚本层能看到的问题

| # | 问题 | 说明 |
| --- | --- | --- |
| R14 | **同一「排除语义」维护在 5 处** | `*-assets.ts` 的 glue 常量、各 `check-*-parity.ts` 里重复硬编码的禁止清单、`build-dsh-plugin.ts` 的派生清单、`build-path-policy.ts`、`asset-sync-utils.ts`，外加冒烟里的正则。任一处漏改就等于「越权代码进 tarball」；且 drama 与 video 的 glue 条目**相对根不同**（`skills/…` vs `video-recap/…`），拼接极易写错层级 |
| R15 | **最新宿主线不在 CI 门禁里** | `test:dsh:next`（0.2.2-rc.3）只在 `verify:release` 跑，`ci.yml` 的 native Job 只跑 default + rc；而 `ci-proof` 只认四个 CI Job 名——等于试用线在 PR/main 上是空白，只在发版那刻暴露 |
| R16 | **构建期排除断言覆盖不对称** | 「排除目录仍在即失败」只覆盖 oh-story/drama/video；novel-to-game 的 `examples/` 只靠 parity 与冒烟兜底，`story-long-analyze.zip` 还被从 build 的排除清单里 `filter` 掉，仅由 sync/parity 间接保证 |
| R17 | **版本字面量分散在 6+ 处** | 冒烟默认 `0.2.2-rc.1`、`package.json` 的 rc/next 脚本、`RELEASING.md`、`VALIDATION.md`、`upstream-updates.mjs` 的 issue 模板、20 个 peer 区间与 `engines.dsh` 双写；升级宿主线全靠人工同步，且 peer 区间没有脚本校验其与实际测试矩阵一致 |
| R18 | **平台与脚本单点** | `macos-26-intel` 是显式 pin 的 runner 标签，Intel 容量枯竭会直接卡住 `Portability` 与 release 的 ci-proof；`release.mjs` 一个文件混装 8 个子命令 + GitHub/npm 客户端 + 重试器，`github-publish` 与 `npm-publish` 各自再算一次 ci-proof（多耗 API 配额，两处失败语义需手工保持一致） |

---

## 15. 改进建议

**P0（直接降低回归风险）**

1. 给 Markdown 解析层建**上游契约回归库**：把四套资产里每个「被插件读取的字段/标题」固化成 fixture（当前只有 drama EP001 与 story demo 两套），字段缺失或改名的第一时间失败，而不是等到工作台白屏。可在 `assets:check` 里加一条「解析器能读通 pinned 资产」的断言。
2. 为 `creative-paths.ts` 的目录名单与四个 manifest 的目录结构加一致性断言（R9）。
3. 把 `native-dsh-smoke.ts` 按场景拆成多个模块 + 一个 runner（R6），让单个场景可独立重跑——这是摊薄 R4 最直接的动作。

**P1（可维护性）**

4. 继续拆 `index.tsx`：至少把「文件缓冲/编辑器状态」「生产任务与队列」「页卡与欢迎引导」拆成三个 hook 模块，主组件只留 portal 与布局（R5）。
5. 把 `workspace-route.ts` 的 8 个 handler 拆成独立文件，路由表只做分发（R7）；顺带把 `drama/video preflight` 的探测逻辑与其缓存策略独立成模块。
6. 把 `skill-provider.ts` 的提示词常量移到 `src/prompts/*.ts` 或 `.md` 资源文件（R8），并保留现有的关键句断言测试。
7. 记录「兼容线退场清单」：当 `>=0.2.0-rc.2 <0.2.1-0` 这一段下线时，需要删除的 `request` 双写、旧选择器回退、旧宿主冒烟都列成 issue/清单（笔记里已提出「要删掉 `request` 那一份」）。

**P2（体验与成本）**

8. 给 `test:dsh:real` 加**录制回放**（record/replay 一层 provider stub），把「模型如何用 Skill」的回归纳入 PR，而不需要付费调用。
9. 提供 `pnpm setup` / devcontainer，一条命令装好 Node 24 + pnpm + Python + Chrome（R12），降低外部贡献者门槛。
10. 把 `docs/VALIDATION.md` 的版本证据做成结构化数据（可脚本生成发布说明），避免 376 行手工维护。
11. 把「排除语义」收敛成单一数据源（R14）：由 `*-assets.ts` 生成 parity 与 build 用的清单，parity 只做断言不再重复硬编码。
12. 让 `test:dsh:next` 至少在 main 上跑（或加一个 nightly），把试用线的兼容问题从「发版才发现」提前到「合并前发现」（R15）。
13. 统一宿主版本字面量：从一个 `host-lines.json` 生成 peer 区间、冒烟默认值、文档表格与 issue 模板，并加一条测试断言「peer 区间覆盖的版本集合 == 实际测试矩阵」（R17）。

---

## 16. 结论

`oh-story-dsh` 是一个**工程纪律明显高于同类插件**的项目。它的核心判断是「插件只做领域投影，宿主能力一律不复制」，并把这个判断落实到了四个层次：文档里的归属表、模块划分（无数据库/无第二运行时/无自有网络监听）、构建期的字符串与目录断言、以及 CI 里的边界扫描。

它的技术含量集中在三个地方：**上半部分是提示词工程**（把四套面向 Claude Code/Codex 的 Skill 逐条改写成 DSH 语义，同时保持上游文件字节不变）；**中间是宿主适配层**（Role 启动双形态、工具 waterfall 闸门、会话作用域的 HTTP 路由与并发写保护）；**下半部分是领域投影**（短剧 Markdown → 稳定 ID 生产视图、视频双时钟换算、游戏构建指纹与隔离 origin 预览、付费任务三源对账状态机）。每一层都有对应单测，且关键行为有「打包进真实 DSH + Chrome」的冒烟兜底。

代码来源高度集中：`pitechen` 83 + `worldwonderer` 9 是同一邮箱的两次改名，`C3nHx` 2 次是唯一外部贡献，`dependabot[bot]` 14 次——**这是一个单人维护的项目**，它的全部质量保险（270 个用例、3,182 行打包冒烟、五证发布链、39 篇笔记）本质上是在为「一个人也能安全发版」下注。当前 94 个提交 / 28 个版本 / 3 个月的演进速度，是靠「每版都写决策笔记 + 每版都跑打包冒烟 + 发布可复现到字节」这套重流程撑住的；一旦要扩人或换人，优先补的应该是 R6（拆冒烟）、R1（上游字段回归库）和 R12（环境一键化），而不是继续加功能。

---

### 附：本次报告的验证边界与复现命令

- 未执行 `pnpm verify`：本机 checkout 无 `node_modules`（`packages/dsh-plugin/lib` 亦未构建）。执行 `pnpm install --frozen-lockfile` 后可按 `pnpm verify` → `pnpm test:dsh` → `pnpm verify:release` 逐层复现。
- 源码级结论（架构、路由、状态机、构建护栏、workflow 结构）均为我直接读文件确认；测试通过数量、Chrome 冒烟结果、付费观察结论引用自 `docs/VALIDATION.md`，并已在正文标注来源。
- 统计口径：文件数/行数排除 `node_modules`、`.git`、`lib`、`dist`、`release`；`git` 统计取 `main` 全部历史（94 commits、28 tags）。
