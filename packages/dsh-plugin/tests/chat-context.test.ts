import { describe, expect, it, vi } from "vitest";
import { chatLink, focusChatContext } from "../src/client/chat-context.js";

describe("native Chat context compatibility", () => {
  it("uses the host keep-draft transaction before focusing on current DSH", () => {
    const binding = { ctx: {} };
    const order: string[] = [];
    const initialize = vi.fn(() => { order.push("initialize"); return "applied" as const; });
    expect(focusChatContext({ requestDraftInitialization: initialize, for: () => ({ focus: () => { order.push("focus"); } }) }, binding, "讨论这个角色")).toBe(true);
    expect(initialize).toHaveBeenCalledWith(binding, { prompt: "讨论这个角色", whenDraftExists: "keep" });
    expect(order).toEqual(["initialize", "focus"]);
  });
  it.each(["preserved", "blocked"] as const)("keeps the new context visible when the host reports %s", (result) => {
    const focus = vi.fn();
    expect(focusChatContext({ requestDraftInitialization: () => result, for: () => ({ focus }) }, { ctx: {} }, "保留为可复制内容")).toBe(false);
    expect(focus).toHaveBeenCalledOnce();
  });
  it("retains context for a visible fallback without replacing legacy drafts, references or attachments", () => {
    const focus = vi.fn();
    const setDraft = vi.fn(() => { throw new Error("Legacy replacement would clear references"); });
    const input = { for: () => ({ focus, setDraft }) };
    const binding = { ctx: {} };
    expect(focusChatContext(input, binding, "讨论这段解说")).toBe(false);
    expect(setDraft).not.toHaveBeenCalled();
    expect(focus).toHaveBeenCalledOnce();
    expect(focusChatContext(input, binding)).toBe(true);
  });
});

describe("chatLink", () => {
  it("renders the plain relative link the composer chip carries", () => {
    expect(chatLink("DESIGN.md", "设定/DESIGN.md")).toBe("[DESIGN.md](./设定/DESIGN.md)");
  });
  it("wraps destinations with spaces or brackets in angle brackets", () => {
    expect(chatLink("a b.md", "目录/a b.md")).toBe("[a b.md](<./目录/a b.md>)");
    expect(chatLink("x(1).md", "x(1).md")).toBe("[x(1).md](<./x(1).md>)");
    expect(chatLink("a<b>.md", "a<b>.md")).toBe("[a<b>.md](<./a<b>.md>)");
  });
  it("percent-encodes %, # and ? per segment, not the separators", () => {
    expect(chatLink("50%.md", "目录/50%.md")).toBe("[50%.md](./目录/50%25.md)");
    expect(chatLink("a#b.md", "a#b.md")).toBe("[a#b.md](./a%23b.md)");
    expect(chatLink("a?b.md", "a?b.md")).toBe("[a?b.md](./a%3Fb.md)");
    expect(chatLink("c.md", "设#定/c.md")).toBe("[c.md](./设%23定/c.md)");
  });
});
