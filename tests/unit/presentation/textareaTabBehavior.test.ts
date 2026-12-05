import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteContentType } from '@application/dto/index.js';
import { mountChainDocument } from '@presentation/components/ChainDocument.js';
import { mountDraftDocument } from '@presentation/components/DraftDocument.js';
import type { ChainTab, DraftTab } from '@presentation/state/EditorStore.js';

function makeDraft(contentType: NoteContentType): DraftTab {
  return {
    kind: 'draft',
    id: 'draft-1',
    title: 'Sem título',
    content: 'abc',
    contentType,
    savedContent: '',
    savedContentType: contentType,
    target: null,
  };
}

function makeChainTab(contentType: NoteContentType): ChainTab {
  return {
    kind: 'chain',
    id: 'tab-chain',
    chainId: 'chain-1',
    title: 'Projeto',
    notes: [],
    noteTabs: [{ id: 'note-tab-1', content: 'abc', contentType }],
    activeNoteTabId: 'note-tab-1',
    composerCollapsed: false,
    status: 'loaded',
  };
}

function makeHandlers() {
  return {
    initialEditorMode: 'none' as const,
    onNoteInput: vi.fn(),
    onSaveNote: vi.fn(),
    onCreateNote: vi.fn(),
    onSelectNote: vi.fn(),
    onCloseNote: vi.fn(),
  };
}

function keydown(key: string): KeyboardEvent {
  return new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
  });
}

describe('Tab nos editores de Código e Markdown', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('indenta o documento em Código e atualiza o conteúdo', () => {
    const onInput = vi.fn();
    const view = mountDraftDocument(makeDraft('code'), { onInput });
    document.body.appendChild(view.element);
    const textarea = view.element.querySelector<HTMLTextAreaElement>(
      '#draft-textarea'
    )!;
    textarea.focus();
    textarea.setSelectionRange(1, 1);

    const event = keydown('Tab');
    textarea.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(textarea.value).toBe('a  bc');
    expect(onInput).toHaveBeenCalledWith('a  bc');
    view.destroy();
  });

  it('não intercepta Tab no documento em Texto', () => {
    const view = mountDraftDocument(makeDraft('text'), { onInput: vi.fn() });
    document.body.appendChild(view.element);
    const textarea = view.element.querySelector<HTMLTextAreaElement>(
      '#draft-textarea'
    )!;
    textarea.focus();
    textarea.setSelectionRange(1, 1);

    const event = keydown('Tab');
    textarea.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(textarea.value).toBe('abc');
    view.destroy();
  });

  it('Escape desfoca o documento em Markdown', () => {
    const view = mountDraftDocument(makeDraft('markdown'), {
      onInput: vi.fn(),
    });
    document.body.appendChild(view.element);
    const textarea = view.element.querySelector<HTMLTextAreaElement>(
      '#draft-textarea'
    )!;
    textarea.focus();

    textarea.dispatchEvent(keydown('Escape'));

    expect(document.activeElement).not.toBe(textarea);
    view.destroy();
  });

  it('indenta a nota em Código no compositor da coleção', () => {
    const handlers = makeHandlers();
    const view = mountChainDocument(makeChainTab('code'), handlers);
    document.body.appendChild(view.element);
    const composer = view.element.querySelector<HTMLTextAreaElement>(
      '#chain-composer-input'
    )!;
    composer.focus();
    composer.setSelectionRange(1, 1);

    const event = keydown('Tab');
    composer.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(composer.value).toBe('a  bc');
    expect(handlers.onNoteInput).toHaveBeenCalledWith('note-tab-1', 'a  bc');
    view.destroy();
  });

  it('não intercepta Tab na nota em Texto', () => {
    const handlers = makeHandlers();
    const view = mountChainDocument(makeChainTab('text'), handlers);
    document.body.appendChild(view.element);
    const composer = view.element.querySelector<HTMLTextAreaElement>(
      '#chain-composer-input'
    )!;
    composer.focus();
    composer.setSelectionRange(1, 1);

    const event = keydown('Tab');
    composer.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(false);
    expect(composer.value).toBe('abc');
    expect(handlers.onNoteInput).not.toHaveBeenCalled();
    view.destroy();
  });
});
