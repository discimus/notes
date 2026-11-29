import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChainTab } from '@presentation/state/EditorStore.js';
import { appState } from '@presentation/state/AppState.js';
import { mountChainDocument } from '@presentation/components/ChainDocument.js';

function makeTab(): ChainTab {
  return {
    kind: 'chain',
    id: 'tab-chain',
    chainId: 'chain-1',
    title: 'Projeto',
    notes: [],
    noteTabs: [{ id: 'note-tab-1', content: 'Nova nota', contentType: 'text' }],
    activeNoteTabId: 'note-tab-1',
    composerCollapsed: false,
    status: 'loaded',
  };
}

function press(
  target: EventTarget,
  key: string,
  init: KeyboardEventInit = {}
): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

describe('Atalhos do compositor da coleção', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    appState.set({ chainSummaries: [] });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('Ctrl+Enter adiciona e recolhe o compositor', () => {
    const onSaveNote = vi.fn();
    const view = mountChainDocument(makeTab(), {
      onNoteInput: vi.fn(),
      onSaveNote,
      onCreateNote: vi.fn(),
      onSelectNote: vi.fn(),
      onCloseNote: vi.fn(),
    });
    const composer = view.element.querySelector<HTMLTextAreaElement>(
      '#chain-composer-input'
    );
    if (!composer) throw new Error('Compositor não encontrado');

    const event = press(composer, 'Enter', { ctrlKey: true });

    expect(event.defaultPrevented).toBe(true);
    expect(onSaveNote).toHaveBeenCalledWith('note-tab-1', {
      closeEditor: true,
    });
    view.destroy();
  });

  it('Ctrl+S adiciona mantendo o compositor aberto', () => {
    const onSaveNote = vi.fn();
    const view = mountChainDocument(makeTab(), {
      onNoteInput: vi.fn(),
      onSaveNote,
      onCreateNote: vi.fn(),
      onSelectNote: vi.fn(),
      onCloseNote: vi.fn(),
    });
    const composer = view.element.querySelector<HTMLTextAreaElement>(
      '#chain-composer-input'
    );
    if (!composer) throw new Error('Compositor não encontrado');

    const event = press(composer, 's', { ctrlKey: true });

    expect(event.defaultPrevented).toBe(true);
    expect(onSaveNote).toHaveBeenCalledWith('note-tab-1', {
      closeEditor: false,
    });
    view.destroy();
  });

  it('o botão Adicionar usa o fluxo padrão de salvamento', () => {
    const onSaveNote = vi.fn();
    const view = mountChainDocument(makeTab(), {
      onNoteInput: vi.fn(),
      onSaveNote,
      onCreateNote: vi.fn(),
      onSelectNote: vi.fn(),
      onCloseNote: vi.fn(),
    });

    view.element
      .querySelector<HTMLButtonElement>('#chain-composer-save')
      ?.click();

    expect(onSaveNote).toHaveBeenCalledWith('note-tab-1');
    view.destroy();
  });
});
