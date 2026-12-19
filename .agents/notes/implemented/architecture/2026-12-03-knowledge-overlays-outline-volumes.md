# Agent Note: 细纲按卷分目录的查找走构建期 knowledge overlay

Status: implemented

## Problem

作者按卷组织大纲目录（`大纲/第一卷/细纲/细纲_第002章.md`），但 story-long-write 的细纲查找全部只在 `大纲/` 顶层、非递归：DSH 写入守卫（`native-hooks.ts` 的 `chapterOutlines`）只 `listDir` 一层；`tracking_commit.py` 用 `glob`，`wordcount_core.py` 用 `iterdir`，`check-outline-contract.js` 与 `check-outline-copy.js` 用 `readdirSync`。结果分卷布局下正文写入被拦（「未找到对应的 大纲/细纲_第00N章*.md」），收尾脚本找不到细纲。同一章号出现多份细纲时脚本静默取第一个。

## Decision

- 查找语义：`大纲/` 下任意深度的 `细纲_第0*(\d+)章*.md` 都算命中，卷目录名不参与匹配，章号是唯一键；平铺布局行为不变。命中 ≥2 份时明确报错并列出全部候选，不静默取第一个（`check-outline-copy.js` 的报错提示可用已有 `--outline` 显式指定）。
- 落地方式分两层：
  - DSH 写入守卫是插件代码，直接改 `chapterOutlines`（BFS 下钻 `listDir`）与 `validateStoryMutation`（多命中 deny、文案带书目相对路径）。
  - 四个脚本是 `packages/knowledge/` 的冻结上游副本（`manifest.json` 逐文件哈希锁定，`pnpm assets:check` 会拒绝任何手改），因此新增 `packages/dsh-plugin/knowledge-overlays.ts`：构建脚本 `build-dsh-plugin.ts` 在把 knowledge 复制进 `lib/` 之后对副本应用 `find → replaceWith` 补丁，knowledge 保持逐字节不动。每个锚点必须恰好命中一次，0 或多次命中在构建时抛错，上游改版不会被静默吞掉。
- `check-outline-contract.js` 的 `resolveBookRoot` 顺带改为沿祖先目录找名为 `大纲` 的目录：嵌套布局下原来的「父目录必须是 大纲」判定返回 null，导致项目引用检查与已落盘正文的字数放宽被静默跳过。
- `wordcount_core.find_chapter_file` 对细纲与正文一并递归：正文今天只会平铺，rglob 对既有项目零行为差异，顺带支持将来的分卷正文；报错保留 `chapter N must have exactly one outline file` 前缀并在其后追加候选清单，`storyctl.py` 的 `_PLAIN_ERRORS` 白话翻译用 `pattern.search` 匹配前缀，不受影响。

## Alternatives considered

- 直接手改 `packages/knowledge/` 并更新 manifest：被仓库规则与 `assets:check` 排除，且会把上游同步记录改假。
- 等上游实现后同步：远水不解近渴，且 DSH 守卫层本来就要自己实现同一语义。
- 运行时 shim/替换脚本：比构建期补丁更隐蔽，失败模式更难诊断。

## Consequences

- `lib/` 与 knowledge 在这几处按设计分叉，与既有的 per-root package.json 注入、平台胶水剔除同类；`assets:check` 与 parity 检查不受影响。
- 上游若改动这四个查找点，构建会在对应 overlay 锚点报错，需要人工把补丁迁移到新代码。
- 守卫从「任一命中非空即放行」改为「多命中即拦」：留有 `细纲_第002章_旧.md` 之类备份的书会被拦，报错文案引导清理到一份。
- `pnpm pack` 发布流程不变（prepack 里 `pnpm build` 已含 overlay）；profile 用户重装即生效。

## Verification

- `packages/dsh-plugin/tests/knowledge-overlays.test.ts`：锚点唯一性、旧代码清除、打补丁后的两个 JS checker `node --check` 可加载、两个 Python 脚本 `py_compile` 可编译（无 Python 的环境跳过 Python 检查）。
- `packages/dsh-plugin/tests/native-hooks.test.ts`：嵌套细纲放行、多命中 deny 且列出全部路径、平铺回归（既有用例改写为嵌套放行收尾）。
- 本机 fixture 验收（lib 产物上执行）：分卷布局 `storyctl.py chapter check --project <书> --chapter 2` 从嵌套细纲读到字数目标；`tracking_commit.py draft` 标题从嵌套细纲预填；平铺布局 init/draft/check 回归通过；同章两份细纲时 `tracking_commit.py draft`、`storyctl.py chapter check`、`check-outline-contract.js`、`check-outline-copy.js` 全部报错并列出两份路径，`--outline` 显式指定后正常执行。
