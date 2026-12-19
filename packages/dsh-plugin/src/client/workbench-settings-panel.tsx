import { useEffect, useId, useRef } from "react";
import { workbenchLabel, type WorkbenchMode } from "./file-activity.js";
import { markTailCarry } from "./chat-resizer.js";
import { CHAT_SIDES, chatSideLabel, visibleWorkbenchModes, WORKBENCH_MODES, type ChatSide } from "./workbench-settings.js";

export function WorkbenchSettingsButton({ onClick }: { readonly onClick: () => void }) {
  return <button className="oh-workbench-settings-toggle" type="button" aria-label="工作台设置" aria-haspopup="dialog" title="工作台设置" onClick={onClick}>⚙</button>;
}

/** One click swaps the native Chat column to the other edge of the writing surface. */
export function ChatSideToggle({ side, onToggle }: { readonly side: ChatSide; readonly onToggle: () => void }) {
  const label = side === "left" ? "把对话移到右侧" : "把对话移到左侧";
  return <button className="oh-workbench-settings-toggle" type="button" aria-label={label} title={label} onClick={onToggle}>⇆</button>;
}

interface SettingsProps {
  readonly modes: readonly WorkbenchMode[];
  readonly onChange: (modes: readonly WorkbenchMode[]) => void;
  readonly chatSide: ChatSide;
  readonly onChangeChatSide: (side: ChatSide) => void;
  readonly chatWidth: number | undefined;
  readonly onResetChatWidth: () => void;
}

export function WorkbenchSettingsForm({ modes, onChange, chatSide, onChangeChatSide, chatWidth, onResetChatWidth }: SettingsProps) {
  return <>
    <fieldset>
      <legend>显示的页卡</legend>
      <p>只保留常用的工作台。隐藏不删除项目，也不影响 Skills 或制作任务。</p>
      <div className="oh-workbench-settings-options">{WORKBENCH_MODES.map((mode) => <label key={mode}>
        <input type="checkbox" checked={modes.includes(mode)} disabled={modes.length === 1 && modes.includes(mode)} onChange={(event) => {
          onChange(visibleWorkbenchModes(event.target.checked ? [...modes, mode] : modes.filter((item) => item !== mode)));
        }} />
        <span>{workbenchLabel(mode)}</span>
      </label>)}</div>
      <p>至少保留一个页卡。选择在当前浏览器中按工作区记住。</p>
      <button type="button" onClick={() => { onChange(WORKBENCH_MODES); }}>显示全部</button>
    </fieldset>
    <fieldset>
      <legend>对话位置</legend>
      <p>原生 Chat 停在哪一侧。窄屏下两栏会切换成「制作 / 对话」单选，此项只影响宽屏。</p>
      <div className="oh-workbench-settings-options">{CHAT_SIDES.map((side) => <label key={side}>
        <input type="radio" name="oh-story-chat-side" checked={chatSide === side} onChange={() => { onChangeChatSide(side); }} />
        <span>{chatSideLabel(side)}</span>
      </label>)}</div>
      <p>也可以点页卡栏的 ⇆ 一键切换。选择按工作区记住。</p>
    </fieldset>
    <fieldset>
      <legend>对话区宽度</legend>
      <p>拖动对话区与中间预览区之间的分隔条即可调整；中间区始终保留最小可读宽度，窄屏下不显示分隔条。</p>
      <p>{chatWidth === undefined ? "当前：跟随窗口自动宽度。" : `当前：固定 ${String(chatWidth)} 像素。`}</p>
      <button type="button" disabled={chatWidth === undefined} onClick={(event) => { markTailCarry(event.currentTarget.closest<HTMLElement>("[data-conversation-scroll]") ?? undefined); onResetChatWidth(); }}>恢复自动宽度</button>
    </fieldset>
    <section aria-label="模型与 API 配置说明">
      <h3>模型与 API</h3>
      <p>对话模型与 API 在 DSH 设置中管理。</p>
      <p>图片、视频生成与配音使用各制作工具的供应商配置，不会自动复用对话模型。请按「制作详情」中的提示，在启动 DSH 的环境里配置；Agent 使用沙箱或远程环境时，需在对应执行环境配置。</p>
    </section>
  </>;
}

export function WorkbenchSettingsPanel({ modes, onChange, chatSide, onChangeChatSide, chatWidth, onResetChatWidth, onClose }: SettingsProps & { readonly onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="oh-workbench-settings" aria-labelledby={titleId} onClose={onClose}>
    <header><h2 id={titleId}>工作台设置</h2><button type="button" aria-label="关闭工作台设置" onClick={() => { dialog.current?.close(); }}>×</button></header>
    <WorkbenchSettingsForm modes={modes} onChange={onChange} chatSide={chatSide} onChangeChatSide={onChangeChatSide} chatWidth={chatWidth} onResetChatWidth={onResetChatWidth} />
  </dialog>;
}
