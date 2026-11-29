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

function makeTab(composerCollapsed: boolean): ChainTab {
  return {
    kind: 'chain',
    id: 'tab-chain',
    chainId: 'chain-1',
    title: 'Projeto',
    notes: [note],
    noteTabs: [{ id: 'note-tab-1', content: 'Rascunho', contentType: 'text' }],
    activeNoteTabId: 'note-tab-1',
    composerCollapsed,
    status: 'loaded',
  };
}

describe('Preview coexistindo com o compositor', () => {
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

  function mount(tab: ChainTab, handlers: Record<string, unknown> = {}) {
    view = mountChainDocument(tab, {
      onNoteInput: vi.fn(),
      onSaveNote: vi.fn(),
      onEditNote: vi.fn(),
      onCreateNote: vi.fn(),
      onSelectNote: vi.fn(),
      onCloseNote: vi.fn(),
      ...handlers,
    });
    return view;
  }

  function mountWithComposerState(composerCollapsed: boolean) {
    let current = makeTab(composerCollapsed);
    const onSetComposerCollapsed = vi.fn((collapsed: boolean) => {
      current = { ...current, composerCollapsed: collapsed };
      view?.update(current);
    });
    const mounted = mount(current, { onSetComposerCollapsed });
    return { view: mounted, getTab: () => current, onSetComposerCollapsed };
  }

  it('recolhe o compositor ao abrir o preview e restaura o estado ao fechar', () => {
    const { view: mounted, getTab, onSetComposerCollapsed } =
      mountWithComposerState(false);

    mounted.previewNote('note-1');

    expect(onSetComposerCollapsed).toHaveBeenCalledWith(true);
    expect(getTab().composerCollapsed).toBe(true);
    expect(
      mounted.element.classList.contains('chain-document--preview-open')
    ).toBe(true);
    expect(
      mounted.element.querySelector<HTMLElement>('#chain-composer')?.hidden
    ).toBe(false);

    mounted.element.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      })
    );

    expect(getTab().composerCollapsed).toBe(false);
    expect(
      mounted.element.classList.contains('chain-document--preview-open')
    ).toBe(false);
  });

  it('mantém recolhido quando o preview é aberto a partir do compositor recolhido', () => {
    const { view: mounted, getTab } = mountWithComposerState(true);

    mounted.previewNote('note-1');

    expect(getTab().composerCollapsed).toBe(true);

    mounted.element
      .querySelector<HTMLButtonElement>('.timeline-preview__close')
      ?.click();

    expect(getTab().composerCollapsed).toBe(true);
  });

  it('não restaura o estado anterior ao abrir a edição pelo preview', () => {
    const onEditNote = vi.fn();
    let current = makeTab(false);
    const onSetComposerCollapsed = vi.fn((collapsed: boolean) => {
      current = { ...current, composerCollapsed: collapsed };
      view?.update(current);
    });
    const mounted = mount(current, {
      onEditNote,
      onSetComposerCollapsed,
    });

    mounted.previewNote('note-1');
    expect(current.composerCollapsed).toBe(true);

    mounted.element
      .querySelector<HTMLButtonElement>(
        '#chain-note-preview [aria-label="Editar nota"]'
      )
      ?.click();

    expect(onEditNote).toHaveBeenCalledWith('note-1');
    expect(onSetComposerCollapsed).toHaveBeenCalledTimes(1);
    expect(current.composerCollapsed).toBe(true);
  });
});
