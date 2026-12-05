import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChainTab } from '@presentation/state/EditorStore.js';
import { appState } from '@presentation/state/AppState.js';
import { mountChainDocument } from '@presentation/components/ChainDocument.js';
import type { ChainDocumentView } from '@presentation/components/ChainDocument.js';

const LONG_LINE = 'Uma linha muito longa '.repeat(40).trim();

function makeTab(content: string): ChainTab {
  return {
    kind: 'chain',
    id: 'tab-chain',
    chainId: 'chain-1',
    title: 'Projeto',
    notes: [],
    noteTabs: [{ id: 'note-tab-1', content, contentType: 'text' }],
    activeNoteTabId: 'note-tab-1',
    composerCollapsed: true,
    status: 'loaded',
  };
}

function makeHandlers() {
  return {
    onNoteInput: vi.fn(),
    onSaveNote: vi.fn(),
    onEditNote: vi.fn(),
    onCreateNote: vi.fn(),
    onSelectNote: vi.fn(),
    onCloseNote: vi.fn(),
    onNewDocument: vi.fn(),
    onCollapseComposer: vi.fn(),
  };
}

describe('Overflow do placeholder do compositor', () => {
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

  it('isola o texto em um único elemento truncável, sem nós soltos', () => {
    view = mountChainDocument(makeTab(LONG_LINE), makeHandlers());
    const button = view.element.querySelector<HTMLButtonElement>(
      '#chain-composer-placeholder'
    );
    const label = button?.querySelector<HTMLElement>(
      '.chain-composer__placeholder-text'
    );

    expect(button).not.toBeNull();
    expect(label).not.toBeNull();
    expect(label?.textContent).toBe(LONG_LINE);
    expect(button?.textContent).toBe(LONG_LINE);
    expect(button?.childNodes).toHaveLength(1);
    expect(button?.firstChild).toBe(label);
    expect(button?.getAttribute('title')).toBe(LONG_LINE);
  });

  it('mantém o rótulo truncável e o botão acessível com fallback vazio', () => {
    view = mountChainDocument(makeTab(''), makeHandlers());
    const button = view.element.querySelector<HTMLButtonElement>(
      '#chain-composer-placeholder'
    );
    const label = button?.querySelector<HTMLElement>(
      '.chain-composer__placeholder-text'
    );

    expect(label?.textContent).toBe('Escreva uma nova nota…');
    expect(button?.getAttribute('title')).toBe('');
    expect(button?.hidden).toBe(false);
  });
});
