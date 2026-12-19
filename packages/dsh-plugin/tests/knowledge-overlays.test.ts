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
  it("replaces every anchor exactly once and keeps the old lookup code out", async () => {
    for (const overlay of knowledgeOverlaysForTests) {
      const original = await readFile(knowledgePath(overlay.file), "utf8");
      const applied = applyOverlayText(overlay, original);
      for (const { find, replaceWith } of overlay.replacements) {
        expect(applied.includes(find), `${overlay.file}: stale anchor should be replaced`).toBe(false);
        expect(applied.includes(replaceWith), `${overlay.file}: overlay code should be present`).toBe(true);
      }
      if (overlay.file.endsWith(".py")) expect(applied).toContain("rglob");
    }
  });

  it("applies cleanly on top of the pristine knowledge copies with JS syntax intact", async () => {
    const root = await mkdtemp(join(tmpdir(), "oh-story-overlay-"));
    roots.push(root);
    for (const overlay of knowledgeOverlaysForTests) {
      if (!overlay.file.endsWith(".js")) continue;
      const applied = applyOverlayText(overlay, await readFile(knowledgePath(overlay.file), "utf8"));
      const file = join(root, overlay.file.replaceAll("/", "-"));
      await writeFile(file, applied);
      await expect(execFileAsync(process.execPath, ["--check", file])).resolves.toBeDefined();
    }
  });

  it("keeps the patched Python scripts compilable when a Python 3 is available", async () => {
    const candidates = process.env.DRAMA_PYTHON !== undefined
      ? [process.env.DRAMA_PYTHON]
      : ["python", "python3"];
    let python: string | undefined;
    for (const candidate of candidates) {
      await execFileAsync(candidate, ["--version"]).then(() => {
        python = candidate;
      }, () => undefined);
      if (python !== undefined) break;
    }
    if (python === undefined) return; // environments without Python (as in parts of CI) skip this check
    const root = await mkdtemp(join(tmpdir(), "oh-story-overlay-py-"));
    roots.push(root);
    for (const overlay of knowledgeOverlaysForTests) {
      if (!overlay.file.endsWith(".py")) continue;
      const applied = applyOverlayText(overlay, await readFile(knowledgePath(overlay.file), "utf8"));
      const file = join(root, overlay.file.replaceAll("/", "-"));
      await writeFile(file, applied);
      await expect(execFileAsync(python, ["-B", "-m", "py_compile", file])).resolves.toBeDefined();
    }
  });
});
