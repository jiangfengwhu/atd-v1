interface CopyTextTextareaDefault
  extends CopyTextTextareaLike<CopyTextTextareaDefault> {}

export interface CopyTextTextareaLike<TTextarea = CopyTextTextareaDefault> {
  value: string;
  readOnly?: boolean;
  tabIndex?: number;
  style: Partial<CSSStyleDeclaration>;
  setAttribute?: (name: string, value: string) => void;
  focus: (options?: FocusOptions) => void;
  select: () => void;
  setSelectionRange?: (start: number, end: number) => void;
  parentNode?: {
    removeChild: (child: TTextarea) => unknown;
  } | null;
}

export interface CopyTextDocumentLike<
  TTextarea extends CopyTextTextareaLike<TTextarea> = CopyTextTextareaLike,
> {
  createElement: (tagName: 'textarea') => TTextarea;
  body: {
    appendChild: (node: TTextarea) => unknown;
    removeChild: (node: TTextarea) => unknown;
  } | null;
  execCommand?: (commandId: string) => boolean;
}

export interface CopyTextToClipboardOptions {
  clipboard?: Pick<Clipboard, 'writeText'> | null;
  document?: CopyTextDocumentLike | null;
  execCommand?: ((commandId: string) => boolean) | null;
}

function copyTextWithDocument<
  TTextarea extends CopyTextTextareaLike<TTextarea>,
>(
  text: string,
  doc: CopyTextDocumentLike<TTextarea> | null,
  execCommandOption: ((commandId: string) => boolean) | null | undefined,
): boolean {
  const execCommand =
    execCommandOption !== undefined
      ? execCommandOption
      : doc && typeof doc.execCommand === 'function'
        ? (commandId: string) => doc.execCommand?.(commandId) ?? false
        : null;

  if (!doc?.body || !execCommand) {
    return false;
  }

  let textarea: TTextarea | null = null;
  try {
    textarea = doc.createElement('textarea');
    textarea.value = text;
    textarea.readOnly = true;
    textarea.tabIndex = -1;
    textarea.setAttribute?.('readonly', '');
    textarea.setAttribute?.('aria-hidden', 'true');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';

    doc.body.appendChild(textarea);
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange?.(0, text.length);

    return Boolean(execCommand('copy'));
  } catch {
    return false;
  } finally {
    if (textarea) {
      try {
        if (textarea.parentNode) {
          textarea.parentNode.removeChild(textarea);
        } else {
          doc.body.removeChild(textarea);
        }
      } catch {
        // 忽略清理已移除节点时的异常
      }
    }
  }
}

export async function copyTextToClipboard(
  text: string,
  options: CopyTextToClipboardOptions = {},
): Promise<boolean> {
  const clipboard =
    options.clipboard !== undefined
      ? options.clipboard
      : typeof navigator !== 'undefined'
        ? navigator.clipboard
        : null;

  if (clipboard?.writeText) {
    try {
      await clipboard.writeText(text);
      return true;
    } catch {
      // 降级到临时只读隐藏 textarea + document.execCommand('copy')
    }
  }

  if (options.document !== undefined) {
    return copyTextWithDocument(text, options.document, options.execCommand);
  }

  if (typeof document !== 'undefined') {
    return copyTextWithDocument<HTMLTextAreaElement>(
      text,
      document,
      options.execCommand,
    );
  }

  return false;
}
