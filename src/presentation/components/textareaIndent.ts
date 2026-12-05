export const TEXTAREA_INDENT_UNIT = '  ';

function leadingIndentLength(line: string): number {
  if (line.startsWith('\t')) return 1;
  const spaces = /^ {1,2}/.exec(line);
  return spaces ? spaces[0].length : 0;
}

function commitTextareaChange(
  textarea: HTMLTextAreaElement,
  text: string,
  start: number,
  end: number,
  nextStart: number,
  nextEnd: number
): void {
  if (
    typeof document.execCommand === 'function' &&
    document.activeElement === textarea
  ) {
    textarea.setSelectionRange(start, end);
    try {
      if (document.execCommand('insertText', false, text)) {
        textarea.setSelectionRange(nextStart, nextEnd);
        return;
      }
    } catch {
      // Fall back to setRangeText below.
    }
  }

  textarea.setRangeText(text, start, end, 'preserve');
  textarea.setSelectionRange(nextStart, nextEnd);
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
}

/**
 * Aplica Tab/Shift+Tab em textareas de Código e Markdown.
 * Retorna true quando o evento foi tratado.
 */
export function handleTextareaTabKey(
  event: KeyboardEvent,
  textarea: HTMLTextAreaElement
): boolean {
  if (
    event.key !== 'Tab' ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.isComposing ||
    event.defaultPrevented
  ) {
    return false;
  }

  event.preventDefault();

  const value = textarea.value;
  const start = textarea.selectionStart;
  const end = textarea.selectionEnd;
  const outdent = event.shiftKey;
  const unit = TEXTAREA_INDENT_UNIT;

  if (!outdent && start === end) {
    commitTextareaChange(
      textarea,
      unit,
      start,
      end,
      start + unit.length,
      start + unit.length
    );
    return true;
  }

  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  const nextBreak = value.indexOf('\n', end);
  const lineEnd = nextBreak === -1 ? value.length : nextBreak;
  const block = value.slice(lineStart, lineEnd);
  const lines = block.split('\n');
  const multiline = value.slice(start, end).includes('\n');

  if (!outdent) {
    const nextBlock = lines.map((line) => unit + line).join('\n');
    if (multiline) {
      commitTextareaChange(
        textarea,
        nextBlock,
        lineStart,
        lineEnd,
        lineStart,
        lineStart + nextBlock.length
      );
    } else {
      commitTextareaChange(
        textarea,
        nextBlock,
        lineStart,
        lineEnd,
        start + unit.length,
        end + unit.length
      );
    }
    return true;
  }

  let removedFromFirstLine = 0;
  const nextLines = lines.map((line, index) => {
    const removed = leadingIndentLength(line);
    if (index === 0) removedFromFirstLine = removed;
    return removed > 0 ? line.slice(removed) : line;
  });
  const nextBlock = nextLines.join('\n');
  if (nextBlock === block) return true;

  if (multiline) {
    commitTextareaChange(
      textarea,
      nextBlock,
      lineStart,
      lineEnd,
      lineStart,
      lineStart + nextBlock.length
    );
    return true;
  }

  const nextStart = Math.max(lineStart, start - removedFromFirstLine);
  const nextEnd = Math.max(lineStart, end - removedFromFirstLine);
  commitTextareaChange(
    textarea,
    nextBlock,
    lineStart,
    lineEnd,
    nextStart,
    nextEnd
  );
  return true;
}
