import type { WorkbenchMode } from "./file-activity.js";
import type { WorkbenchPreferenceStorage } from "./workbench-presence.js";

export const WORKBENCH_MODES = ["story", "drama", "game", "video"] as const satisfies readonly WorkbenchMode[];

/** Keep canonical order and a reachable navigation even after invalid site data. */
export function visibleWorkbenchModes(value: unknown): readonly WorkbenchMode[] {
  if (!Array.isArray(value)) return WORKBENCH_MODES;
  const modes = WORKBENCH_MODES.filter((mode) => value.includes(mode));
  return modes.length > 0 ? modes : WORKBENCH_MODES;
}

export function resolveVisibleWorkbench(current: WorkbenchMode, modes: readonly WorkbenchMode[]): WorkbenchMode {
  return modes.includes(current) ? current : modes[0] ?? "story";
}

export function workbenchModesKey(cwd: string): string {
  return `oh-story.workbench-modes.${cwd}`;
}

export function readWorkbenchModes(storage: WorkbenchPreferenceStorage | undefined, cwd: string | undefined): readonly WorkbenchMode[] {
  if (storage === undefined || cwd === undefined) return WORKBENCH_MODES;
  try {
    const value = storage.getItem(workbenchModesKey(cwd));
    return visibleWorkbenchModes(value === null ? undefined : JSON.parse(value) as unknown);
  } catch { return WORKBENCH_MODES; }
}

export function writeWorkbenchModes(storage: WorkbenchPreferenceStorage | undefined, cwd: string | undefined, modes: readonly WorkbenchMode[]): void {
  if (storage === undefined || cwd === undefined) return;
  try { storage.setItem(workbenchModesKey(cwd), JSON.stringify(visibleWorkbenchModes(modes))); }
  catch { /* The workspace store keeps the choice in page memory when site storage is blocked. */ }
}

/**
 * Which side of the writing surface the native Chat column occupies. Creators who read
 * between a draft and a conversation prefer the conversation first; the geometry itself is
 * CSS (mirror-image grid templates), so the whole feature is one attribute plus this value.
 */
export type ChatSide = "right" | "left";

export const CHAT_SIDES: readonly ChatSide[] = ["right", "left"];

export function visibleChatSide(value: unknown): ChatSide {
  return value === "left" ? "left" : "right";
}

export function chatSideKey(cwd: string): string {
  return `oh-story.chat-side.${cwd}`;
}

export function readChatSide(storage: WorkbenchPreferenceStorage | undefined, cwd: string | undefined): ChatSide {
  if (storage === undefined || cwd === undefined) return "right";
  try { return visibleChatSide(storage.getItem(chatSideKey(cwd))); }
  catch { return "right"; }
}

export function writeChatSide(storage: WorkbenchPreferenceStorage | undefined, cwd: string | undefined, side: ChatSide): void {
  if (storage === undefined || cwd === undefined) return;
  try { storage.setItem(chatSideKey(cwd), visibleChatSide(side)); }
  catch { /* the Session keeps the choice when site storage is blocked */ }
}

export function chatSideLabel(side: ChatSide): string {
  return side === "left" ? "对话在左" : "对话在右";
}

/** Same page-lifetime-per-workspace shape as the pager store below. */
export function createChatSideStore(storage: WorkbenchPreferenceStorage | undefined) {  const values = new Map<string, ChatSide>();
  const listeners = new Map<string, Set<() => void>>();
  return {
    get(cwd: string | undefined): ChatSide {
      if (cwd === undefined) return "right";
      let side = values.get(cwd);
      if (side === undefined) {
        side = readChatSide(storage, cwd);
        values.set(cwd, side);
      }
      return side;
    },
    set(cwd: string | undefined, side: ChatSide): void {
      if (cwd === undefined) return;
      const next = visibleChatSide(side);
      values.set(cwd, next);
      writeChatSide(storage, cwd, next);
      listeners.get(cwd)?.forEach((notify) => { notify(); });
    },
    subscribe(cwd: string | undefined, notify: () => void): () => void {
      if (cwd === undefined) return () => {};
      let subscribers = listeners.get(cwd);
      if (subscribers === undefined) {
        subscribers = new Set();
        listeners.set(cwd, subscribers);
      }
      subscribers.add(notify);
      return () => { subscribers.delete(notify); };
    }
  };
}

/**
 * The Chat column is draggable. A stored width wins over the CSS `clamp()` default, and the
 * drag is bounded so the middle column (the editor) can never be squeezed away: the ceiling is
 * whatever remains after the narrow file-tree column and {@link CHAT_WIDTH_MIDDLE_MIN}.
 */
export const CHAT_WIDTH_MIN = 320;
export const CHAT_WIDTH_MIDDLE_MIN = 360;

export function clampChatWidth(value: number, ceiling: number): number {
  const max = Math.max(CHAT_WIDTH_MIN, ceiling);
  return Math.min(max, Math.max(CHAT_WIDTH_MIN, Math.round(value)));
}

export function chatWidthKey(cwd: string): string {
  return `oh-story.chat-width.${cwd}`;
}

export function readChatWidth(storage: WorkbenchPreferenceStorage | undefined, cwd: string | undefined): number | undefined {
  if (storage === undefined || cwd === undefined) return undefined;
  try {
    const raw = storage.getItem(chatWidthKey(cwd));
    const value = raw === null ? Number.NaN : Number.parseInt(raw, 10);
    return Number.isFinite(value) && value >= CHAT_WIDTH_MIN ? clampChatWidth(value, Number.MAX_SAFE_INTEGER) : undefined;
  } catch { return undefined; }
}

export function writeChatWidth(storage: WorkbenchPreferenceStorage | undefined, cwd: string | undefined, width: number): void {
  if (storage === undefined || cwd === undefined) return;
  try { storage.setItem(chatWidthKey(cwd), String(Math.round(width))); }
  catch { /* the Session keeps the width when site storage is blocked */ }
}

export function createChatWidthStore(storage: WorkbenchPreferenceStorage | undefined) {
  const values = new Map<string, number | undefined>();
  const listeners = new Map<string, Set<() => void>>();
  const notify = (cwd: string): void => { listeners.get(cwd)?.forEach((listener) => { listener(); }); };
  return {
    get(cwd: string | undefined): number | undefined {
      if (cwd === undefined) return undefined;
      if (!values.has(cwd)) values.set(cwd, readChatWidth(storage, cwd));
      return values.get(cwd);
    },
    set(cwd: string | undefined, width: number): void {
      if (cwd === undefined) return;
      values.set(cwd, clampChatWidth(width, Number.MAX_SAFE_INTEGER));
      writeChatWidth(storage, cwd, values.get(cwd)!);
      notify(cwd);
    },
    clear(cwd: string | undefined): void {
      if (cwd === undefined) return;
      values.set(cwd, undefined);
      try { storage?.setItem(chatWidthKey(cwd), ""); } catch { /* ignore blocked storage */ }
      notify(cwd);
    },
    subscribe(cwd: string | undefined, listener: () => void): () => void {
      if (cwd === undefined) return () => {};
      let subscribers = listeners.get(cwd);
      if (subscribers === undefined) {
        subscribers = new Set();
        listeners.set(cwd, subscribers);
      }
      subscribers.add(listener);
      return () => { subscribers.delete(listener); };
    }
  };
}

/** One page-lifetime snapshot per workspace, not one restored preference per Session. */
export function createWorkbenchModesStore(storage: WorkbenchPreferenceStorage | undefined) {
  const values = new Map<string, readonly WorkbenchMode[]>();
  const listeners = new Map<string, Set<() => void>>();
  return {
    get(cwd: string | undefined): readonly WorkbenchMode[] {
      if (cwd === undefined) return WORKBENCH_MODES;
      let modes = values.get(cwd);
      if (modes === undefined) {
        modes = readWorkbenchModes(storage, cwd);
        values.set(cwd, modes);
      }
      return modes;
    },
    set(cwd: string | undefined, modes: readonly WorkbenchMode[]): void {
      if (cwd === undefined) return;
      const next = visibleWorkbenchModes(modes);
      values.set(cwd, next);
      writeWorkbenchModes(storage, cwd, next);
      listeners.get(cwd)?.forEach((notify) => { notify(); });
    },
    subscribe(cwd: string | undefined, notify: () => void): () => void {
      if (cwd === undefined) return () => {};
      let subscribers = listeners.get(cwd);
      if (subscribers === undefined) {
        subscribers = new Set();
        listeners.set(cwd, subscribers);
      }
      subscribers.add(notify);
      return () => { subscribers.delete(notify); };
    }
  };
}
