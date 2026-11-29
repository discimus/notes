import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChainTab } from '@presentation/state/EditorStore.js';
import { appState } from '@presentation/state/AppState.js';
import { mountChainDocument } from '@presentation/components/ChainDocument.js';
import type { ChainDocumentView } from '@presentation/components/ChainDocument.js';

function makeTab(overrides: Partial<ChainTab> = {}): ChainTab {
  return {
    kind: 'chain',
    id: 'tab-chain',
    chainId: 'chain-1',
    title: 'Projeto',
    notes: [],
    noteTabs: [],
    activeNoteTabId: null,
    composerCollapsed: false,
    status: 'loaded',
    ...overrides,
  };
}

function makeHandlers() {
  return {
    onNoteInput: vi.fn(),
    onSaveNote: vi.fn(),
    onCreateNote: vi.fn(),
    onSelectNote: vi.fn(),
    onCloseNote: vi.fn(),
  };
}

describe('Estado vazio do compositor da coleção', () => {
  let view: ChainDocumentView | null = null;

  beforeEach(() => {
    document.body.innerHTML = '';
    appState.set({ chainSummaries: [], allTags: [] });
  });

  afterEach(() => {
    view?.destroy();
    view = null;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('oculta o estado vazio quando existem abas mas nenhuma está ativa', () => {
    view = mountChainDocument(
      makeTab({
        noteTabs: [{ id: 'note-tab-1', content: '', contentType: 'text' }],
        activeNoteTabId: null,
      }),
      makeHandlers()
    );

    expect(
      view.element.querySelector<HTMLElement>('#chain-note-empty')?.hidden
    ).toBe(true);
    expect(
      view.element.querySelector<HTMLTextAreaElement>('#chain-composer-input')
        ?.hidden
    ).toBe(true);
  });

  it('mostra o estado vazio quando não há nenhuma aba de nota', () => {
    view = mountChainDocument(makeTab(), makeHandlers());

    expect(
      view.element.querySelector<HTMLElement>('#chain-note-empty')?.hidden
    ).toBe(false);
  });
});
