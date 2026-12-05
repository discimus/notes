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

function makeTab(options: {
  content: string;
  withNote?: boolean;
}): ChainTab {
  return {
    kind: 'chain',
    id: 'tab-chain',
    chainId: 'chain-1',
    title: 'Projeto',
    notes: options.withNote ? [note] : [],
    noteTabs: [{ id: 'note-tab-1', content: options.content, contentType: 'text' }],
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

function collapseWithEscape(view: ChainDocumentView): void {
  view.element
    .querySelector<HTMLTextAreaElement>('#chain-composer-input')
    ?.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      })
    );
}

describe('Snackbar ao recolher o compositor com rascunho sujo', () => {
  let view: ChainDocumentView | null = null;

  beforeEach(() => {
    document.body.innerHTML = '';
    appState.set({
      chainSummaries: [
        {
          id: 'chain-1',
          displayTitle: 'Projeto',
          noteCount: 0,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          tagIds: [],
          tags: [],
          headerExcerpt: '',
        },
      ],
      allTags: [],
    });
  });

  afterEach(() => {
    view?.destroy();
    view = null;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('exibe snackbar com a quantidade e o botão Retomar ao recolher com nota suja', () => {
    const handlers = makeHandlers();
    view = mountChainDocument(makeTab({ content: 'Rascunho' }), handlers);

    collapseWithEscape(view);

    expect(handlers.onCollapseComposer).toHaveBeenCalledTimes(1);

    const snackbar = document.querySelector<HTMLElement>('.snackbar');
    expect(snackbar?.textContent).toContain('1 nota não salva');
    expect(snackbar?.querySelector('.snackbar__action')?.textContent).toBe(
      'Retomar'
    );
  });

  it('não exibe snackbar ao recolher sem nota suja', () => {
    const handlers = makeHandlers();
    view = mountChainDocument(makeTab({ content: '' }), handlers);

    collapseWithEscape(view);

    expect(handlers.onCollapseComposer).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.snackbar')).toBeNull();
  });

  it('chama onExpandComposer ao clicar em Retomar', () => {
    const handlers = makeHandlers();
    view = mountChainDocument(makeTab({ content: 'Rascunho' }), handlers);

    collapseWithEscape(view);
    document.querySelector<HTMLButtonElement>('.snackbar__action')?.click();

    expect(handlers.onExpandComposer).toHaveBeenCalledTimes(1);
  });

  it('exibe o mesmo snackbar ao abrir a prévia com rascunho sujo', () => {
    const handlers = makeHandlers();
    view = mountChainDocument(
      makeTab({ content: 'Rascunho', withNote: true }),
      handlers
    );

    view.previewNote('note-1');

    expect(handlers.onCollapseComposer).toHaveBeenCalledTimes(1);
    const snackbar = document.querySelector<HTMLElement>('.snackbar');
    expect(snackbar?.textContent).toContain('1 nota não salva');
    expect(snackbar?.querySelector('.snackbar__action')?.textContent).toBe(
      'Retomar'
    );
  });
});
