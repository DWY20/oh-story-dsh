import { describe, expect, it } from "vitest";
import { subagentSessionHeader } from "../src/workspace-route.js";

describe("subagent session gate", () => {
  it("opens the workbench for a plain main session", () => {
    expect(subagentSessionHeader({})).toBe(false);
  });

  it("opens the workbench for a user fork: parentSession alone is not a sub-agent marker", () => {
    // sessions.fork() writes exactly { cwd, parentSession, isSeeded } — no origin, no depth.
    const forkHeader = { parentSession: "session-0a17bdb0" };
    expect(subagentSessionHeader(forkHeader)).toBe(false);
  });

  it("excludes a managed child stamped origin: subagent", () => {
    expect(subagentSessionHeader({ origin: "subagent" })).toBe(true);
  });

  it("excludes a delegated child by depth even without the origin stamp", () => {
    expect(subagentSessionHeader({ delegationDepth: 1 })).toBe(true);
    expect(subagentSessionHeader({ delegationDepth: 3 })).toBe(true);
  });

  it("treats depth 0 or missing depth as a main session", () => {
    expect(subagentSessionHeader({ delegationDepth: 0 })).toBe(false);
  });

  it("excludes a sub-agent that also carries origin and depth together", () => {
    expect(subagentSessionHeader({ origin: "subagent", delegationDepth: 1 })).toBe(true);
  });
});
