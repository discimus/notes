import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteDTO } from '@application/dto/index.js';
import type { ChainTab } from '@presentation/state/EditorStore.js';
import { appState } from '@presentation/state/AppState.js';
import { mountChainDocument } from '@presentation/components/ChainDocument.js';
import type { ChainDocumentView } from '@presentation/components/ChainDocument.js';

function makeNote(overrides: Partial<NoteDTO> = {}): NoteDTO {
  return {
    id: 'note-1',
    content: 'Primeira nota',
    chainId: 'chain-1',
    position: 0,
    role: 'header',
    createdAt: '2026-01-02T10:00:00.000Z',
    updatedAt: '2026-01-02T10:00:00.000Z',
    ...overrides,
  };
}

const first = makeNote();
const second = makeNote({
  id: 'note-2',
  content: 'Segunda nota',
  position: 1,
  role: 'tail',
  createdAt: '2026-01-02T11:00:00.000Z',
  updatedAt: '2026-01-02T11:00:00.000Z',
});

function makeTab(overrides: Partial<ChainTab> = {}): ChainTab {
  return {
    kind: 'chain',
    id: 'tab-chain',
    chainId: 'chain-1',
    title: 'Projeto',
    notes: [first, second],
    noteTabs: [{ id: 'note-tab-1', content: '', contentType: 'text' }],
    activeNoteTabId: 'note-tab-1',
    composerCollapsed: true,
    status: 'loaded',
    ...overrides,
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
    onSetComposerCollapsed: vi.fn(),
  };
}

describe('Clique por superfície no ChainDocument', () => {
  let view: ChainDocumentView | null = null;

  beforeEach(() => {
    document.body.innerHTML = '';
    appState.set({ chainSummaries: [], allTags: [] });
    window.getSelection()?.removeAllRanges();
  });

  afterEach(() => {
    view?.destroy();
    view = null;
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  function mount(tab: ChainTab = makeTab(), handlers = makeHandlers()) {
    view = mountChainDocument(tab, handlers);
    document.body.appendChild(view.element);
    return view;
  }

  it('abre a prévia ao clicar em qualquer área não interativa do card', () => {
    const mounted = mount();
    const meta = mounted.element.querySelector<HTMLElement>(
      '[data-note-id="note-1"] .chain-note__meta'
    );

    meta?.click();

    expect(
      mounted.element.classList.contains('chain-document--preview-open')
    ).toBe(true);
    expect(
      mounted.element.querySelector('#chain-note-preview')?.textContent
    ).toContain('Primeira nota');
  });

  it('não fecha a prévia ao clicar dentro do painel de prévia', () => {
    const mounted = mount();
    mounted.previewNote('note-1');
    const preview = mounted.element.querySelector<HTMLElement>(
      '#chain-note-preview'
    );

    preview?.click();

    expect(
      mounted.element.classList.contains('chain-document--preview-open')
    ).toBe(true);
  });

  it('não abre a prévia quando há texto selecionado no card', () => {
    const mounted = mount();
    const text = mounted.element.querySelector<HTMLElement>(
      '[data-note-id="note-1"] .chain-note__text'
    );
    if (!text) throw new Error('Texto da nota não encontrado');

    const range = document.createRange();
    range.selectNodeContents(text);
    const selection = window.getSelection();
    if (!selection) throw new Error('Seleção não disponível');
    selection.removeAllRanges();
    selection.addRange(range);

    text.click();

    expect(
      mounted.element.classList.contains('chain-document--preview-open')
    ).toBe(false);
  });

  it('no modo de seleção o card alterna a marcação sem abrir a prévia', () => {
    const mounted = mount();
    const toggle = mounted.element.querySelector<HTMLButtonElement>(
      '#chain-note-select-toggle'
    );
    const card = mounted.element.querySelector<HTMLElement>(
      '[data-note-id="note-1"]'
    );
    const checkbox = mounted.element.querySelector<HTMLInputElement>(
      '[data-note-select="note-1"]'
    );

    toggle?.click();
    card?.click();

    expect(card?.classList.contains('chain-note--marked')).toBe(true);
    expect(checkbox?.checked).toBe(true);
    expect(
      mounted.element.classList.contains('chain-document--preview-open')
    ).toBe(false);
  });

  it('devolve o foco ao card ao fechar a prévia pelo espaço vazio', async () => {
    const mounted = mount();
    mounted.previewNote('note-1');

    mounted.element.querySelector<HTMLElement>('#chain-history')?.click();

    await vi.waitFor(() => {
      expect(
        document.activeElement
      ).toBe(
        mounted.element.querySelector<HTMLElement>('[data-note-id="note-1"]')
      );
    });
    expect(
      mounted.element.classList.contains('chain-document--preview-open')
    ).toBe(false);
  });

  it('devolve o foco ao FAB Documento ao recolher o compositor pelo espaço vazio', async () => {
    const mounted = mount(makeTab({ composerCollapsed: false }));

    mounted.element.querySelector<HTMLElement>('#chain-history')?.click();

    await vi.waitFor(() => {
      expect(document.activeElement).toBe(
        mounted.element.querySelector<HTMLElement>('#chain-action-document')
      );
    });
  });

  it('marca aria-current no card em prévia e limpa ao fechar', () => {
    const mounted = mount();
    const card = mounted.element.querySelector<HTMLElement>(
      '[data-note-id="note-1"]'
    );

    mounted.previewNote('note-1');
    expect(card?.getAttribute('aria-current')).toBe('true');

    mounted.element.querySelector<HTMLElement>('#chain-history')?.click();
    expect(card?.getAttribute('aria-current')).toBe('false');
  });
});
