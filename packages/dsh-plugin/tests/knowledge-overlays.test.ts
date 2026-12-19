import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { afterEach, describe, expect, it } from "vitest";
import { applyOverlayText, knowledgeOverlaysForTests } from "../knowledge-overlays.js";

const execFileAsync = promisify(execFile);
const knowledgeRoot = resolve(import.meta.dirname, "..", "..", "..", "packages/knowledge/oh-story");
const knowledgePath = (file: string): string => join(knowledgeRoot, file.replace(/^oh-story\//u, ""));

const roots: string[] = [];

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe("knowledge overlays (per-volume outline lookup)", () => {
  it("replaces every anchor exactly once and keeps the old flat lookup code out", async () => {
    for (const overlay of knowledgeOverlaysForTests) {
      const original = await readFile(knowledgePath(overlay.file), "utf8");
      const applied = applyOverlayText(overlay, original);
      for (const { find, replaceWith } of overlay.replacements) {
        expect(applied.includes(find), `${overlay.file}: stale anchor should be replaced`).toBe(false);
        expect(applied.includes(replaceWith), `${overlay.file}: overlay code should be present`).toBe(true);
      }
      // Every replacement rewrites a flat readdir lookup into a recursive dirent walk.
      expect(applied.includes("withFileTypes: true"), `${overlay.file}: recursive walk should be present`).toBe(true);
    }
    // The wordcount error prefix stays verbatim for storyctl.js's pattern.search translation.
    const wordcountOverlay = knowledgeOverlaysForTests.find((overlay) =>
      overlay.file.endsWith("wordcount_core.js")
    );
    expect(wordcountOverlay?.replacements[0]?.replaceWith).toContain("must have exactly one");
  });

  it("applies cleanly on top of the pristine knowledge copies with JS syntax intact", async () => {
    const root = await mkdtemp(join(tmpdir(), "oh-story-overlay-"));
    roots.push(root);
    for (const overlay of knowledgeOverlaysForTests) {
      const applied = applyOverlayText(overlay, await readFile(knowledgePath(overlay.file), "utf8"));
      const file = join(root, overlay.file.replaceAll("/", "-"));
      await writeFile(file, applied);
      await expect(execFileAsync(process.execPath, ["--check", file])).resolves.toBeDefined();
    }
  });

  it("keeps the storyctl.js plain-error prefixes intact inside the patched wordcount core", async () => {
    const overlay = knowledgeOverlaysForTests.find((entry) => entry.file.endsWith("wordcount_core.js"));
    expect(overlay).toBeDefined();
    const applied = applyOverlayText(overlay!, await readFile(knowledgePath(overlay!.file), "utf8"));
    // storyctl.js _PLAIN_ERRORS matches the RUNTIME message with
    // /chapter (\d+) must have exactly one outline file/ — the source only needs the
    // concatenation form whose runtime result interpolates label into that shape.
    expect(applied.includes("'chapter ' + chapter + ' must have exactly one ' + label + ' file'"),
      "patched wordcount_core.js should keep the runtime error shape storyctl.js translates").toBe(true);
  });
});
