import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleTextareaTabKey } from '@presentation/components/textareaIndent.js';

function mountTextarea(
  value: string,
  start: number,
  end = start
): HTMLTextAreaElement {
  const textarea = document.createElement('textarea');
  textarea.value = value;
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.setSelectionRange(start, end);
  return textarea;
}

function pressTab(
  textarea: HTMLTextAreaElement,
  options: { shiftKey?: boolean; ctrlKey?: boolean } = {}
): { event: KeyboardEvent; handled: boolean } {
  const event = new KeyboardEvent('keydown', {
    key: 'Tab',
    shiftKey: options.shiftKey === true,
    ctrlKey: options.ctrlKey === true,
    bubbles: true,
    cancelable: true,
  });
  const handled = handleTextareaTabKey(event, textarea);
  return { event, handled };
}

describe('Tab em textareas de Código e Markdown', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('insere dois espaços no cursor', () => {
    const textarea = mountTextarea('abc', 1);
    const input = vi.fn();
    textarea.addEventListener('input', input);

    const { event, handled } = pressTab(textarea);

    expect(handled).toBe(true);
    expect(event.defaultPrevented).toBe(true);
    expect(textarea.value).toBe('a  bc');
    expect(textarea.selectionStart).toBe(3);
    expect(textarea.selectionEnd).toBe(3);
    expect(input).toHaveBeenCalledOnce();
  });

  it('remove a indentação com Shift+Tab', () => {
    const textarea = mountTextarea('  abc', 5);

    const { handled } = pressTab(textarea, { shiftKey: true });

    expect(handled).toBe(true);
    expect(textarea.value).toBe('abc');
    expect(textarea.selectionStart).toBe(3);
  });

  it('indenta todas as linhas selecionadas', () => {
    const textarea = mountTextarea('a\nb', 0, 3);

    pressTab(textarea);

    expect(textarea.value).toBe('  a\n  b');
    expect(textarea.selectionStart).toBe(0);
    expect(textarea.selectionEnd).toBe(7);
  });

  it('remove a indentação de todas as linhas selecionadas', () => {
    const textarea = mountTextarea('  a\n  b', 0, 7);

    pressTab(textarea, { shiftKey: true });

    expect(textarea.value).toBe('a\nb');
    expect(textarea.selectionStart).toBe(0);
    expect(textarea.selectionEnd).toBe(3);
  });

  it('não altera nem dispara input quando não há indentação para remover', () => {
    const textarea = mountTextarea('abc', 1);
    const input = vi.fn();
    textarea.addEventListener('input', input);

    const { handled } = pressTab(textarea, { shiftKey: true });

    expect(handled).toBe(true);
    expect(textarea.value).toBe('abc');
    expect(input).not.toHaveBeenCalled();
  });

  it('não intercepta combinações com Ctrl', () => {
    const textarea = mountTextarea('abc', 1);

    const { event, handled } = pressTab(textarea, { ctrlKey: true });

    expect(handled).toBe(false);
    expect(event.defaultPrevented).toBe(false);
    expect(textarea.value).toBe('abc');
  });
});
