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
 * 上游已把这套脚本全部转成 JS，锚点全部打在 .js 上。
 */
const outlineVolumeOverlays: readonly KnowledgeOverlay[] = [
  {
    file: "oh-story/skills/story-long-write/scripts/tracking_commit.js",
    description: "draftTransaction 兜底细纲查找改为递归（单章+区间），同章多命中报错",
    replacements: [{
      find: String.raw`    const outlineDir = path.join(String(project), '大纲');
    if (isDir(outlineDir)) {
      const outlineRe = /^细纲_第(\d+)章/;
      const candidates = fs
        .readdirSync(outlineDir)
        .filter((n) => {
          const m = outlineRe.exec(n);
          return m && Number(m[1]) === chapter && n.endsWith('.md');
        })
        .sort();
      for (const name of candidates) {
        const match = titleRe.exec(fs.readFileSync(path.join(outlineDir, name), 'utf8'));
        if (match) {
          title = match[1].trim();
          break;
        }
      }
    }`,
      replaceWith: String.raw`    const outlineDir = path.join(String(project), '大纲');
    if (isDir(outlineDir)) {
      // DSH overlay: 细纲可按卷分目录（大纲/<卷>/细纲/…），递归收集；同章多份报错列出全部候选，不静默取第一个。
      const outlineRe = /^细纲_第(\d+)章.*\.md$/;
      const rangeRe = /^细纲_第(\d+)[-–—~～至到]第?(\d+)章.*\.md$/;
      const hits = [];
      const walk = (current) => {
        for (const dirent of fs.readdirSync(current, { withFileTypes: true })) {
          if (dirent.isDirectory()) {
            walk(path.join(current, dirent.name));
            continue;
          }
          const single = outlineRe.exec(dirent.name);
          const range = rangeRe.exec(dirent.name);
          const covered = (single && Number(single[1]) === chapter)
            || (range && Number.isInteger(Number(range[1])) && Number.isInteger(Number(range[2]))
              && Number(range[1]) <= chapter && chapter <= Number(range[2]));
          if (covered) hits.push(path.join(current, dirent.name));
        }
      };
      walk(outlineDir);
      hits.sort();
      requireCondition(
        hits.length <= 1,
        '第 ' + chapter + ' 章细纲在大纲目录下命中多份：' + hits.join('；') + '，同一章号只保留一份细纲'
      );
      for (const name of hits) {
        const match = titleRe.exec(fs.readFileSync(name, 'utf8'));
        if (match) {
          title = match[1].trim();
          break;
        }
      }
    }`
    }]
  },
  {
    file: "oh-story/skills/story-long-write/scripts/wordcount_core.js",
    description: "findChapterFile 单章/区间细纲与正文查找改为递归，多命中附候选清单",
    replacements: [{
      // Anchored on the upstream error lines verbatim; escapes keep the
      // backticks and ${chapter}/${label} interpolations literal inside this
      // TS literal.
      find: `  const entries = fs.readdirSync(directory).sort();
  const matches = [];
  for (const name of entries) {
    const fullPath = path.join(directory, name);
    if (_isFile(fullPath) && _chapterNumberFromName(name, { outline }) === chapter) {
      matches.push(fullPath);
    }
  }
  const label = outline ? 'outline' : 'body';
  if (matches.length === 1) {
    return matches[0];
  }
  if (outline && matches.length === 0) {
    const rangeMatches = [];
    for (const name of entries) {
      const fullPath = path.join(directory, name);
      if (!_isFile(fullPath)) continue;
      const range = _outlineRangeFromName(name);
      if (range && range.start <= chapter && chapter <= range.end) {
        rangeMatches.push(fullPath);
      }
    }
    requireCondition(rangeMatches.length === 1, \`chapter \${chapter} must have exactly one \${label} file\`);
    return rangeMatches[0];
  }
  requireCondition(false, \`chapter \${chapter} must have exactly one \${label} file\`);
}`,
      // The "chapter N must have exactly one outline file" prefix must stay verbatim:
      // storyctl.js translates it via pattern.search (storyctl.js _PLAIN_ERRORS).
      replaceWith: String.raw`  // DSH overlay: 递归收集任意子目录下的命中文件（目录名不参与匹配，只有 basename 参与），
  // 保留上游单章+区间双正则语义；多命中报错时在原前缀后追加全部候选的相对路径。
  const matches = [];
  const rangeMatches = [];
  const walk = (current) => {
    for (const dirent of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, dirent.name);
      if (dirent.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!_isFile(fullPath)) continue;
      if (_chapterNumberFromName(dirent.name, { outline }) === chapter) {
        matches.push(fullPath);
      }
      if (outline) {
        const range = _outlineRangeFromName(dirent.name);
        if (range && range.start <= chapter && chapter <= range.end) {
          rangeMatches.push(fullPath);
        }
      }
    }
  };
  walk(directory);
  matches.sort();
  rangeMatches.sort();
  const label = outline ? 'outline' : 'body';
  if (matches.length === 1) {
    return matches[0];
  }
  if (outline && matches.length === 0 && rangeMatches.length === 1) {
    return rangeMatches[0];
  }
  const candidates = matches.length > 0 ? matches : outline ? rangeMatches : [];
  const detail = candidates.length > 0
    ? '（多份候选：' + candidates.map((candidate) => path.relative(directory, candidate)).join('、') + '）'
    : '';
  requireCondition(false, 'chapter ' + chapter + ' must have exactly one ' + label + ' file' + detail);
}`
    }]
  },
  {
    file: "oh-story/skills/story-long-write/scripts/check-outline-contract.js",
    description: "resolveBookRoot 沿祖先找 大纲 目录，resolveChapter 递归并多命中报错",
    replacements: [{
      find: String.raw`function resolveBookRoot(file, projectRoot) {
  if (projectRoot) return path.resolve(projectRoot)
  const parent = path.dirname(path.resolve(file))
  return path.basename(parent) === '大纲' ? path.dirname(parent) : null
}`,
      replaceWith: String.raw`function resolveBookRoot(file, projectRoot) {
  if (projectRoot) return path.resolve(projectRoot)
  // DSH overlay: 细纲可按卷分目录（大纲/<卷>/细纲/…），沿祖先目录向上找名为 大纲 的目录，找不到返回 null。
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
      // the backticks and ${dir}/${wanted} interpolations literal inside this
      // TS literal.
      find: `function resolveChapter(project, chapter) {
  const dir = path.join(project, '大纲')
  let entries
  try { entries = fs.readdirSync(dir) } catch (error) { return { error: \`无法读取 \${dir}：\${error.message}\` } }
  const wanted = Number(chapter)
  const hit = entries.find((entry) => {
    const match = entry.match(/^细纲_第0*(\\d+)章.*\\.md$/)
    return match && Number(match[1]) === wanted
  })
  if (hit) return { file: path.join(dir, hit), fromRangeFile: false }
  const rangeHit = entries.find((entry) => {
    const match = entry.match(/^细纲_第0*(\\d+)[-–—~～至到]第?0*(\\d+)章.*\\.md$/)
    if (!match) return false
    const start = Number(match[1])
    const end = Number(match[2])
    return Number.isInteger(start) && Number.isInteger(end) && start <= wanted && wanted <= end
  })
  return rangeHit
    ? { file: path.join(dir, rangeHit), fromRangeFile: true }
    : { error: \`\${dir} 下没有第 \${wanted} 章细纲\` }
}`,
      replaceWith: String.raw`function resolveChapter(project, chapter) {
  const dir = path.join(project, '大纲')
  // DSH overlay: 递归收集 大纲/ 任意层下的同章细纲（单章+区间都算命中）；同章多份报错列出全部候选，不静默取第一个。
  const wanted = Number(chapter)
  const hits = []
  const walk = (current) => {
    for (const dirent of fs.readdirSync(current, { withFileTypes: true })) {
      if (dirent.isDirectory()) {
        walk(path.join(current, dirent.name))
        continue
      }
      const single = dirent.name.match(/^细纲_第0*(\d+)章.*\.md$/)
      const range = dirent.name.match(/^细纲_第0*(\d+)[-–—~～至到]第?0*(\d+)章.*\.md$/)
      const covered = (single && Number(single[1]) === wanted)
        || (range && Number.isInteger(Number(range[1])) && Number.isInteger(Number(range[2]))
          && Number(range[1]) <= wanted && wanted <= Number(range[2]))
      if (covered) hits.push(path.join(current, dirent.name))
    }
  }
  try {
    walk(dir)
  } catch (error) {
    return { error: '无法读取 ' + dir + '：' + error.message }
  }
  hits.sort()
  if (hits.length > 1) {
    return { error: '第 ' + wanted + ' 章细纲在大纲目录下命中多份：' + hits.join('、') + '；同一章号只保留一份细纲' }
  }
  if (!hits.length) return { error: dir + ' 下没有第 ' + wanted + ' 章细纲' }
  const hit = hits[0]
  const fromRangeFile = !path.basename(hit).match(/^细纲_第0*(\d+)章.*\.md$/)
  return { file: hit, fromRangeFile }
}`
    }]
  },
  {
    file: "oh-story/skills/story-long-write/scripts/check-outline-copy.js",
    description: "findOutline 递归并多命中报错（可用 --outline 显式消歧）",
    replacements: [{
      find: String.raw`  const dir = path.join(path.dirname(path.dirname(proseFile)), '大纲')
  try {
    const entries = fs.readdirSync(dir).sort()
    for (const file of entries) {
      const fm = file.match(/^细纲_第(\d+)章.*\.md$/)
      if (fm && Number(fm[1]) === wanted) {
        return { file: path.join(dir, file), chapter: wanted, fromRangeFile: false }
      }
    }
    for (const file of entries) {
      const rm = file.match(RANGE_OUTLINE_RE)
      if (!rm) continue
      const start = Number(rm[1])
      const end = Number(rm[2])
      if (Number.isInteger(start) && Number.isInteger(end) && start <= wanted && wanted <= end) {
        return { file: path.join(dir, file), chapter: wanted, fromRangeFile: true }
      }
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  return null
}`,
      replaceWith: String.raw`  const dir = path.join(path.dirname(path.dirname(proseFile)), '大纲')
  // DSH overlay: 递归收集 大纲/ 任意层下的同章细纲（单章+区间都算命中）；同章多份列出全部候选，可用 --outline 显式指定。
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
      const fm = dirent.name.match(/^细纲_第(\d+)章.*\.md$/)
      const rm = dirent.name.match(RANGE_OUTLINE_RE)
      const covered = (fm && Number(fm[1]) === wanted)
        || (rm && Number.isInteger(Number(rm[1])) && Number.isInteger(Number(rm[2]))
          && Number(rm[1]) <= wanted && wanted <= Number(rm[2]))
      if (covered) hits.push(path.join(current, dirent.name))
    }
  }
  try {
    walk(dir)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  hits.sort()
  if (hits.length > 1) {
    throw new Error('第 ' + wanted + ' 章细纲在大纲目录下命中多份：' + hits.join('、') + '；同一章号只保留一份，或用 --outline 显式指定')
  }
  if (!hits.length) return null
  const hit = hits[0]
  const fromRangeFile = !path.basename(hit).match(/^细纲_第(\d+)章.*\.md$/)
  return { file: hit, chapter: wanted, fromRangeFile }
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
