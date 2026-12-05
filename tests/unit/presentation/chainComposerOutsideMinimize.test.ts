import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteDTO } from '@application/dto/index.js';
import type { ChainTab } from '@presentation/state/EditorStore.js';
import { appState } from '@presentation/state/AppState.js';
import { mountChainDocument } from '@presentation/components/ChainDocument.js';
import type { ChainDocumentView } from '@presentation/components/ChainDocument.js';

const note: NoteDTO = {
  id: 'note-1',
  content: 'Conteúdo da nota',
  chainId: 'chain-1',
  position: 1,
  role: 'tail',
  createdAt: '2026-01-02T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
};

function makeTab(content: string): ChainTab {
  return {
    kind: 'chain',
    id: 'tab-chain',
    chainId: 'chain-1',
    title: 'Projeto',
    notes: [note],
    noteTabs: [{ id: 'note-tab-1', content, contentType: 'text' }],
    activeNoteTabId: 'note-tab-1',
    composerCollapsed: false,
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
    onExpandComposer: vi.fn(),
  };
}

describe('Clique fora do compositor minimiza sem reexpandir', () => {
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

  function mount(content: string) {
    let current = makeTab(content);
    const onSetComposerCollapsed = vi.fn((collapsed: boolean) => {
      current = { ...current, composerCollapsed: collapsed };
      view?.update(current);
    });
    const handlers = { ...makeHandlers(), onSetComposerCollapsed };
    view = mountChainDocument(current, handlers);
    document.body.appendChild(view.element);
    return { mounted: view, handlers, getTab: () => current };
  }

  it('não reabre o compositor ao fechar a prévia pelo espaço vazio', () => {
    const { mounted, getTab } = mount('Rascunho');

    mounted.previewNote('note-1');
    expect(getTab().composerCollapsed).toBe(true);

    mounted.element.querySelector<HTMLElement>('#chain-history')?.click();

    expect(
      mounted.element.classList.contains('chain-document--preview-open')
    ).toBe(false);
    expect(getTab().composerCollapsed).toBe(true);
  });

  it('mantém o Esc como ação explícita de voltar ao compositor', () => {
    const { mounted, getTab } = mount('Rascunho');

    mounted.previewNote('note-1');
    expect(getTab().composerCollapsed).toBe(true);

    mounted.element.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      })
    );

    expect(getTab().composerCollapsed).toBe(false);
  });

  it('usa o mesmo feedback de rascunho ao minimizar pelo espaço vazio', () => {
    const { mounted, handlers, getTab } = mount('Rascunho');

    mounted.element.querySelector<HTMLElement>('#chain-history')?.click();

    expect(handlers.onSetComposerCollapsed).toHaveBeenCalledWith(true);
    expect(getTab().composerCollapsed).toBe(true);
    expect(document.querySelector('.snackbar')?.textContent).toContain(
      '1 nota não salva'
    );
  });
});
