/** Public input capabilities differ between DSH 0.2.0 and 0.2.1. */
interface ChatInputSpan {
  readonly start: number;
  readonly end: number;
  readonly draftRev: number;
}

/** Structural slice of a structured reference chip (ui-conversation's ReferenceInsert). */
export interface ChatReferenceInsertRequest {
  readonly source: "reference";
  readonly ref: string;
  readonly label: string;
  readonly appearance?: "session" | "file" | "folder";
  readonly clipboardText: string;
}

interface ChatInput<Binding extends { readonly ctx: unknown }> {
  readonly requestDraftInitialization?: ((binding: Binding, initial: { readonly prompt: string; readonly whenDraftExists: "keep" }) => "applied" | "preserved" | "blocked") | undefined;
  for(context: Binding["ctx"]): {
    focus(): void;
    /** Present on DSH 0.2.1+; the chip insertion needs it and silently degrades without it. */
    readonly actions?: { readonly captureInsertion?: () => ChatInputSpan } | undefined;
    readonly insertReference?: ((reference: ChatReferenceInsertRequest, span: ChatInputSpan) => boolean) | undefined;
  };
}

/** False asks the workbench to retain the context visibly when the host did not apply it. */
export function focusChatContext<Binding extends { readonly ctx: unknown }>(input: ChatInput<Binding>, binding: Binding, prompt?: string): boolean {
  const canInitialize = typeof input.requestDraftInitialization === "function";
  const result = prompt !== undefined && canInitialize ? input.requestDraftInitialization?.(binding, { prompt, whenDraftExists: "keep" }) : undefined;
  input.for(binding.ctx).focus();
  // Legacy setDraft replaces reference chips and cannot see detached optimistic drafts.
  // Focus only: never replace text or send a message to emulate the newer transaction.
  return prompt === undefined || result === "applied";
}

/**
 * The source form of one Add to Chat reference: a Markdown link whose destination is
 * relative to the workspace root — the same shape the native file tree's menu produces.
 * A destination carrying spaces, parentheses, or angle brackets is wrapped in `<…>`;
 * `%`, `#`, and `?` are percent-encoded so they read as characters of the name.
 */
export function chatLink(label: string, relativePath: string): string {
  const encoded = relativePath.split("/").map(segment => segment
    .replace(/%/gu, "%25")
    .replace(/#/gu, "%23")
    .replace(/\?/gu, "%3F")).join("/");
  const destination = /[\s()<>]/u.test(encoded) ? `<./${encoded}>` : `./${encoded}`;
  return `[${label}](${destination})`;
}

/**
 * Insert one file reference chip into the Session's composer — the same structured chip
 * the native file tree's 添加到聊天 produces: a blue file-name chip in the editor, the
 * Markdown link as the model-visible source form. Uses the input shell's own capture
 * + insert pair, so the chip lands at the composer's current caret with the revision
 * guard the editor enforces.
 * @returns whether the composer accepted the chip.
 */
export function insertChatReference<Binding extends { readonly ctx: unknown }>(input: ChatInput<Binding>, binding: Binding, label: string, relativePath: string): boolean {
  const tag = "[oh-story:add-to-chat]";
  let face: ReturnType<ChatInput<Binding>["for"]>;
  try {
    face = input.for(binding.ctx);
  } catch (error) {
    console.warn(`${tag} input.for() threw`, error);
    return false;
  }
  const capture = face.actions?.captureInsertion;
  // insertReference is a shell PROTOTYPE method: extracting it bare loses its receiver
  // (`this.core` would explode on the call). Bind the face before stashing it.
  const insert = face.insertReference?.bind(face);
  if (capture === undefined || insert === undefined) {
    console.warn(`${tag} the DSH input face lacks the chip members`, {
      hasActions: face.actions !== undefined,
      hasCapture: capture !== undefined,
      hasInsert: insert !== undefined,
    });
    return false;
  }
  const ref = chatLink(label, relativePath);
  const span = capture();
  const applied = insert({ source: "reference", ref, label, appearance: "file", clipboardText: ref }, span);
  if (applied) console.info(`${tag} inserted`, { label, ref, span });
  else console.warn(`${tag} the composer refused the chip (phase/revision guard)`, { span });
  return applied;
}
