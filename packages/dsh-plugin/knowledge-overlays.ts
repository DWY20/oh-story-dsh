import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Build-time DSH adaptations applied to the bundled Oh Story knowledge copy
 * after it is copied into lib/. `packages/knowledge/` stays byte-identical to
 * the pinned upstream commit (manifest hashes and `pnpm assets:check` keep
 * passing); the shipped lib diverges exactly here, the way it already does for
 * per-root package.json injection and excluded platform glue.
 *
 * Every replacement anchor must occur exactly once in the target file: zero or
 * multiple hits throw at build time so an upstream change can never be silently
 * swallowed by a stale overlay.
 */

interface OverlayReplacement {
  readonly find: string;
  readonly replaceWith: string;
}

interface KnowledgeOverlay {
  /** Path relative to the plugin lib root. */
  readonly file: string;
  readonly description: string;
  readonly replacements: readonly OverlayReplacement[];
}

/**
 * 细纲按卷分目录（大纲/第一卷/细纲/…）：把 story-long-write 脚本里只在
 * 大纲/ 顶层、非递归的细纲查找改成任意深度递归；同章命中多份时明确报错
 * 列出全部候选，不静默取第一个。平铺布局（大纲/细纲_第NNN章.md）不变。
 */
const outlineVolumeOverlays: readonly KnowledgeOverlay[] = [
  {
    file: "oh-story/skills/story-long-write/scripts/tracking_commit.py",
    description: "draft_transaction 章名预填的细纲查找改为递归，多命中报错",
    replacements: [{
      find: String.raw`    for outline in sorted((project / "大纲").glob(f"细纲_第{chapter:03d}章*.md")):`,
      replaceWith: String.raw`    outline_matches = sorted((project / "大纲").rglob(f"细纲_第{chapter:03d}章*.md"))
    require(len(outline_matches) <= 1,
            f"第 {chapter} 章细纲在大纲目录下命中多份：{'; '.join(str(p) for p in outline_matches)}，同一章号只保留一份细纲")
    for outline in outline_matches:`
    }]
  },
  {
    file: "oh-story/skills/story-long-write/scripts/wordcount_core.py",
    description: "find_chapter_file 细纲/正文查找改为递归，多命中附候选清单",
    replacements: [{
      find: String.raw`    matches = sorted(
        path for path in directory.iterdir()
        if path.is_file() and _chapter_number_from_name(path.name, outline=outline) == chapter
    )
    label = "outline" if outline else "body"
    require(len(matches) == 1, f"chapter {chapter} must have exactly one {label} file")
    return matches[0]`,
      // The "chapter N must have exactly one outline file" prefix must stay verbatim:
      // storyctl.py's _PLAIN_ERRORS translates it via pattern.search.
      replaceWith: String.raw`    matches = sorted(
        path for path in directory.rglob("*.md")
        if path.is_file() and _chapter_number_from_name(path.name, outline=outline) == chapter
    )
    label = "outline" if outline else "body"
    require(len(matches) == 1, f"chapter {chapter} must have exactly one {label} file"
            + ("" if len(matches) < 2 else
               f"（多份候选：{'; '.join(str(path.relative_to(directory)) for path in matches)}）"))
    return matches[0]`
    }]
  },
  {
    file: "oh-story/skills/story-long-write/scripts/check-outline-contract.js",
    description: "resolveBookRoot 沿祖先找 大纲 目录，resolveChapter 递归并多命中报错",
    replacements: [{
      find: String.raw`function resolveBookRoot(file, projectRoot) {
  if (projectRoot) return path.resolve(projectRoot)
  const parent = path.dirname(path.resolve(file))
  if (path.basename(parent) === '大纲') return path.dirname(parent)
  return null
}`,
      replaceWith: String.raw`function resolveBookRoot(file, projectRoot) {
  if (projectRoot) return path.resolve(projectRoot)
  // DSH overlay: 细纲可按卷分目录存放（大纲/<卷>/细纲/…），沿祖先找名为 大纲 的目录。
  let current = path.dirname(path.resolve(file))
  while (path.basename(current) !== '大纲') {
    const parent = path.dirname(current)
    if (parent === current) return null
    current = parent
  }
  return path.dirname(current)
}`
    }, {
      // Anchored on the upstream template-literal lines verbatim; escapes keep
      // the backticks and ${dir} interpolations literal inside this TS literal.
      find: `function resolveChapter(project, chapter) {
  const dir = path.join(project, '大纲')
  let entries
  try {
    entries = fs.readdirSync(dir)
  } catch (error) {
    return { error: \`无法读取 \${dir}：\${error.message}\` }
  }
  const wanted = Number(chapter)
  const hit = entries.find((entry) => {
    const match = entry.match(/^细纲_第0*(\\d+)章.*\\.md$/)
    return match && Number(match[1]) === wanted
  })
  if (!hit) return { error: \`\${dir} 下没有第 \${wanted} 章细纲\` }
  return { file: path.join(dir, hit) }
}`,
      replaceWith: String.raw`function resolveChapter(project, chapter) {
  const dir = path.join(project, '大纲')
  // DSH overlay: 递归收集 大纲/ 任意层下的同章细纲；同章多份时报错列出全部候选，不静默取第一个。
  const wanted = Number(chapter)
  const hits = []
  const walk = (current) => {
    for (const dirent of fs.readdirSync(current, { withFileTypes: true })) {
      if (dirent.isDirectory()) {
        walk(path.join(current, dirent.name))
        continue
      }
      const match = dirent.name.match(/^细纲_第0*(\d+)章.*\.md$/)
      if (match && Number(match[1]) === wanted) hits.push(path.join(current, dirent.name))
    }
  }
  try {
    walk(dir)
  } catch (error) {
    return { error: '无法读取 ' + dir + '：' + error.message }
  }
  if (!hits.length) return { error: '' + dir + ' 下没有第 ' + wanted + ' 章细纲' }
  if (hits.length > 1) {
    return { error: '第 ' + wanted + ' 章细纲命中多份：' + hits.join('、') + '；同一章号只保留一份细纲' }
  }
  return { file: hits[0] }
}`
    }]
  },
  {
    file: "oh-story/skills/story-long-write/scripts/check-outline-copy.js",
    description: "findOutline 递归并多命中报错（可用 --outline 显式消歧）",
    replacements: [{
      find: String.raw`  const m = base.match(/^第\s*0*(\d+)\s*章/)
  if (!m) return null
  const chapter = m[1]
  const dir = path.join(path.dirname(path.dirname(proseFile)), '大纲')
  try {
    for (const file of fs.readdirSync(dir)) {
      const fm = file.match(/^细纲_第0*(\d+)章.*\.md$/)
      if (fm && fm[1] === chapter) return path.join(dir, file)
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  return null
}`,
      replaceWith: String.raw`  const m = base.match(/^第\s*0*(\d+)\s*章/)
  if (!m) return null
  const chapter = m[1]
  const dir = path.join(path.dirname(path.dirname(proseFile)), '大纲')
  // DSH overlay: 递归收集 大纲/ 任意层下的同章细纲；同章多份时列出全部候选，不静默取第一个。
  const hits = []
  const walk = (current) => {
    let dirents
    try {
      dirents = fs.readdirSync(current, { withFileTypes: true })
    } catch (error) {
      if (error.code === 'ENOENT') return
      throw error
    }
    for (const dirent of dirents) {
      if (dirent.isDirectory()) {
        walk(path.join(current, dirent.name))
        continue
      }
      const fm = dirent.name.match(/^细纲_第0*(\d+)章.*\.md$/)
      if (fm && fm[1] === chapter) hits.push(path.join(current, dirent.name))
    }
  }
  try {
    walk(dir)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  if (hits.length > 1) {
    throw new Error('第 ' + chapter + ' 章细纲在大纲目录下命中多份：' + hits.join('、')
      + '；同一章号只保留一份，或用 --outline 显式指定')
  }
  return hits[0] ?? null
}`
    }]
  }
];

/**
 * Apply one overlay file's replacements to a text buffer. Exported for tests:
 * they run the overlays in memory against the pristine knowledge copies.
 */
export function applyOverlayText(overlay: KnowledgeOverlay, text: string): string {
  let result = text;
  for (const { find, replaceWith } of overlay.replacements) {
    const count = result.split(find).length - 1;
    if (count !== 1) {
      throw new Error(`Knowledge overlay for ${overlay.file} (${overlay.description}) expected exactly one anchor, found ${String(count)}.`);
    }
    result = result.replace(find, replaceWith);
  }
  return result;
}

export async function applyKnowledgeOverlays(outputRoot: string): Promise<void> {
  for (const overlay of outlineVolumeOverlays) {
    const file = join(outputRoot, overlay.file);
    await writeFile(file, applyOverlayText(overlay, await readFile(file, "utf8")));
  }
}

export const knowledgeOverlaysForTests = outlineVolumeOverlays;
