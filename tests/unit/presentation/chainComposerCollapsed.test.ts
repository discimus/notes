import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChainTab } from '@presentation/state/EditorStore.js';
import { appState } from '@presentation/state/AppState.js';
import { mountChainDocument } from '@presentation/components/ChainDocument.js';
import type { ChainDocumentView } from '@presentation/components/ChainDocument.js';

function makeTab(
  composerCollapsed: boolean,
  content = ''
): ChainTab {
  return {
    kind: 'chain',
    id: 'tab-chain',
    chainId: 'chain-1',
    title: 'Projeto',
    notes: [],
    noteTabs: [{ id: 'note-tab-1', content, contentType: 'text' }],
    activeNoteTabId: 'note-tab-1',
    composerCollapsed,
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

describe('Compositor recolhido da coleção', () => {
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

  it('mostra uma linha com placeholder e ações dentro do compositor', () => {
    view = mountChainDocument(makeTab(true), makeHandlers());
    const root = view.element;
    const composer = root.querySelector<HTMLElement>('#chain-composer');
    const body = root.querySelector<HTMLElement>('#chain-composer-body');
    const placeholder = root.querySelector<HTMLButtonElement>(
      '#chain-composer-placeholder'
    );

    expect(root.classList.contains('chain-document--notes-collapsed')).toBe(true);
    expect(composer?.classList.contains('chain-composer--collapsed')).toBe(true);
    expect(composer?.hidden).toBe(false);
    expect(body?.hidden).toBe(true);
    expect(placeholder?.hidden).toBe(false);
    expect(placeholder?.textContent).toBe('Escreva uma nova nota…');
    expect(root.querySelector('.chain-document__footer')).toBeNull();
    expect(
      root.querySelectorAll('.chain-composer__footer .chain-quick-action')
    ).toHaveLength(4);
    expect(
      root.querySelector('.chain-quick-actions')?.classList.contains(
        'chain-quick-actions--composer'
      )
    ).toBe(true);
  });

  it('expande ao clicar no placeholder e usa o texto do rascunho', () => {
    const handlers = makeHandlers();
    view = mountChainDocument(makeTab(true, 'Rascunho salvo'), handlers);
    const root = view.element;
    const placeholder = root.querySelector<HTMLButtonElement>(
      '#chain-composer-placeholder'
    );

    expect(placeholder?.textContent).toBe('Rascunho salvo');
    placeholder?.click();
    expect(handlers.onNewDocument).toHaveBeenCalledTimes(1);

    view.update(makeTab(false, 'Rascunho salvo'));

    expect(root.classList.contains('chain-document--notes-collapsed')).toBe(false);
    expect(
      root.querySelector('#chain-composer-body')?.hasAttribute('hidden')
    ).toBe(false);
    expect(
      root.querySelector<HTMLElement>('#chain-composer-placeholder')?.hidden
    ).toBe(true);
    expect(
      root.querySelector('#chain-composer')?.classList.contains(
        'chain-composer--expanded'
      )
    ).toBe(true);
  });

  it('alterna tela cheia e recolhe preservando o rascunho', () => {
    const handlers = makeHandlers();
    view = mountChainDocument(makeTab(false, 'Texto longo'), handlers);
    const root = view.element;
    const composer = root.querySelector<HTMLTextAreaElement>(
      '#chain-composer-input'
    );
    const fullscreen = root.querySelector<HTMLButtonElement>(
      '#chain-composer-fullscreen'
    );
    if (!composer || !fullscreen) throw new Error('Compositor não encontrado');

    fullscreen.click();
    expect(
      root.querySelector('#chain-composer')?.classList.contains(
        'chain-composer--fullscreen'
      )
    ).toBe(true);
    expect(fullscreen.getAttribute('aria-pressed')).toBe('true');

    composer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      })
    );
    expect(
      root.querySelector('#chain-composer')?.classList.contains(
        'chain-composer--fullscreen'
      )
    ).toBe(false);
    expect(handlers.onCollapseComposer).not.toHaveBeenCalled();

    composer.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      })
    );
    expect(handlers.onCollapseComposer).toHaveBeenCalledTimes(1);
  });
});
