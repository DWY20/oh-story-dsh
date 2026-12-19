import { useRef, useState, type KeyboardEvent } from "react";
import { CONVERSATION_SCROLL, SESSION_SLOT } from "./dsh-dom-contract.js";
import { CHAT_WIDTH_MIN, CHAT_WIDTH_MIDDLE_MIN, clampChatWidth, type ChatSide } from "./workbench-settings.js";

interface ChatResizerProps {
  readonly side: ChatSide;
  /** Committed width in px, or undefined while the CSS `clamp()` default is in charge. */
  readonly width: number | undefined;
  /** Called on every drag frame so the layout effect keeps the live value instead of overwriting it. */
  readonly onPreview: (width: number) => void;
  readonly onCommit: (width: number) => void;
  /** Double-click (or Home) drops back to the automatic width. */
  readonly onReset: () => void;
}

function scrollerOf(element: Element | null): HTMLElement | undefined {
  return element?.closest<HTMLElement>(CONVERSATION_SCROLL) ?? undefined;
}

/** The ceiling keeps the middle column readable: whatever remains after the file tree. */
function bounds(scroller: HTMLElement): { readonly min: number; readonly max: number } {
  const treeWidth = scroller.querySelector<HTMLElement>(".oh-story-tree")?.getBoundingClientRect().width ?? 0;
  return {
    min: CHAT_WIDTH_MIN,
    max: Math.max(CHAT_WIDTH_MIN, scroller.clientWidth - treeWidth - CHAT_WIDTH_MIDDLE_MIN - 12)
  };
}

function liveWidth(scroller: HTMLElement, width: number | undefined): number {
  if (width !== undefined) return width;
  const column = scroller.querySelector<HTMLElement>(`:scope > ${SESSION_SLOT} > :not(.oh-story-split-surface)`);
  return column?.getBoundingClientRect().width ?? CHAT_WIDTH_MIN;
}

/**
 * Record that the reader is parked at the scroll floor when a width gesture begins. The
 * width commit re-runs the bridge effect, which re-derives its `parked` flag from
 * geometry that has ALREADY re-wrapped — a narrowing drag moves the floor away and the
 * reader is stranded above it, leaving a blank band above the Composer. The flag rides
 * the scroller's dataset (it survives the effect re-run), and the bridge carries the
 * reader to the floor until it lands or a real reader gesture takes the scroll back.
 */
export function markTailCarry(scroller: HTMLElement | undefined): void {
  if (scroller === undefined) return;
  if (scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= 8) {
    scroller.dataset.ohStoryCarryTail = "true";
  }
}

/**
 * Drag handle on the seam between the Chat column and the editor. While dragging it writes the
 * CSS variable straight to the scroller (no React render per frame, no CSS transition), so the
 * seam tracks the pointer 1:1; the width is committed once on release and persisted per
 * workspace. Programmatic changes (toggle side, reset, reload) animate instead — that is why the
 * scroll host only runs its transition while `data-oh-story-resizing` is absent.
 */
export function ChatResizer({ side, width, onPreview, onCommit, onReset }: ChatResizerProps) {
  const drag = useRef<{ readonly startX: number; readonly startWidth: number; current: number; readonly scroller: HTMLElement }>();
  const [dragging, setDragging] = useState(false);

  const apply = (scroller: HTMLElement, next: number): number => {
    scroller.style.setProperty("--oh-story-chat-width", `${String(next)}px`);
    onPreview(next);
    return next;
  };

  const keyboard = (event: KeyboardEvent<HTMLDivElement>): void => {
    const scroller = scrollerOf(event.currentTarget);
    if (scroller === undefined) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home") return;
    event.preventDefault();
    if (event.key === "Home") { markTailCarry(scroller); onReset(); return; }
    const step = event.shiftKey ? 64 : 16;
    // Arrows move the seam, not the column: "away from the Chat" is wider for either side.
    const away = side === "left" ? (event.key === "ArrowRight" ? 1 : -1) : (event.key === "ArrowLeft" ? 1 : -1);
    const { max } = bounds(scroller);
    markTailCarry(scroller);
    onCommit(clampChatWidth(liveWidth(scroller, width) + away * step, max));
  };

  return <div
    className="oh-story-chat-resizer"
    role="separator"
    aria-orientation="vertical"
    aria-label="调整对话区宽度，双击恢复自动宽度"
    aria-valuemin={CHAT_WIDTH_MIN}
    {...(width === undefined ? {} : { "aria-valuenow": width })}
    tabIndex={0}
    data-side={side}
    data-dragging={dragging ? "true" : undefined}
    onDoubleClick={(event) => { markTailCarry(scrollerOf(event.currentTarget)); onReset(); }}
    onKeyDown={keyboard}
    onPointerDown={(event) => {
      if (event.button !== 0) return;
      const scroller = scrollerOf(event.currentTarget);
      if (scroller === undefined) return;
      const startWidth = liveWidth(scroller, width);
      drag.current = { startX: event.clientX, startWidth, current: startWidth, scroller };
      // Live resizing must not be eased: pin the transition off for the whole gesture.
      scroller.dataset.ohStoryResizing = "true";
      markTailCarry(scroller);
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    }}
    onPointerMove={(event) => {
      const state = drag.current;
      if (state === undefined) return;
      const delta = side === "left" ? event.clientX - state.startX : state.startX - event.clientX;
      const { max } = bounds(state.scroller);
      state.current = apply(state.scroller, clampChatWidth(state.startWidth + delta, max));
    }}
    onPointerUp={(event) => {
      const state = drag.current;
      drag.current = undefined;
      setDragging(false);
      if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      if (state === undefined) return;
      delete state.scroller.dataset.ohStoryResizing;
      onCommit(state.current);
    }}
    onPointerCancel={() => {
      const state = drag.current;
      drag.current = undefined;
      setDragging(false);
      if (state !== undefined) delete state.scroller.dataset.ohStoryResizing;
    }}
  />;
}
