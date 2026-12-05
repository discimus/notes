import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteDTO } from '@application/dto/index.js';
import type { ChainTab } from '@presentation/state/EditorStore.js';
import { appState } from '@presentation/state/AppState.js';
import { mountChainDocument } from '@presentation/components/ChainDocument.js';

function makeNote(overrides: Partial<NoteDTO> = {}): NoteDTO {
  return {
    id: 'note-1',
    content: 'Conteúdo da nota',
    chainId: 'chain-1',
    position: 0,
    role: 'header',
    createdAt: '2026-01-02T10:00:00.000Z',
    updatedAt: '2026-01-02T10:00:00.000Z',
    ...overrides,
  };
}

function makeTab(): ChainTab {
  return {
    kind: 'chain',
    id: 'tab-chain',
    chainId: 'chain-1',
    title: 'Projeto',
    notes: [
      makeNote(),
      makeNote({
        id: 'note-2',
        content: 'Segunda nota',
        position: 1,
        role: 'tail',
        createdAt: '2026-01-03T10:00:00.000Z',
      }),
    ],
    noteTabs: [{ id: 'note-tab-1', content: '' }],
    activeNoteTabId: 'note-tab-1',
    composerCollapsed: true,
    status: 'loaded',
  };
}

function makeHandlers() {
  return {
    onNoteInput: vi.fn(),
    onSaveNote: vi.fn(),
    onCreateNote: vi.fn(),
    onSelectNote: vi.fn(),
    onCloseNote: vi.fn(),
    onNewDocument: vi.fn(),
  };
}

describe('Chain header stability', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
    appState.set({
      chainSummaries: [
        {
          id: 'chain-1',
          displayTitle: 'Projeto',
          noteCount: 2,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-03T00:00:00.000Z',
          tagIds: [],
          tags: [],
          headerExcerpt: '',
        },
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  function mount() {
    vi.useFakeTimers();
    let now = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      return window.setTimeout(() => callback(0), 0) as unknown as number;
    });

    const view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);
    vi.advanceTimersByTime(0);
    now = 200;

    const scroll = view.element.querySelector<HTMLElement>(
      '#chain-document-scroll'
    );
    if (!scroll) throw new Error('Scroll da coleção não encontrado');

    return { view, scroll };
  }

  it('mantém o header visível ao rolar e apenas eleva a barra', () => {
    const { view, scroll } = mount();
    const root = view.element;

    expect(root.classList.contains('chain-document--header-hidden')).toBe(false);
    expect(root.classList.contains('chain-document--header-scrolled')).toBe(
      false
    );

    scroll.scrollTop = 200;
    scroll.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(0);

    expect(root.classList.contains('chain-document--header-hidden')).toBe(false);
    expect(root.classList.contains('chain-document--header-scrolled')).toBe(
      true
    );

    vi.advanceTimersByTime(120);
    expect(root.classList.contains('chain-document--actions-compact')).toBe(
      true
    );
  });

  it('remove a elevação imediatamente ao voltar ao topo', () => {
    const { view, scroll } = mount();
    const root = view.element;

    scroll.scrollTop = 200;
    scroll.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(0);
    expect(root.classList.contains('chain-document--header-scrolled')).toBe(
      true
    );

    scroll.scrollTop = 0;
    scroll.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(0);
    expect(root.classList.contains('chain-document--header-scrolled')).toBe(
      false
    );
    expect(root.classList.contains('chain-document--header-hidden')).toBe(false);
  });

  it('mantém o header focável e as tags no DOM durante o scroll', () => {
    const { view, scroll } = mount();
    const root = view.element;
    const more = view.element.querySelector<HTMLButtonElement>('#chain-more');
    const tags = view.element.querySelector<HTMLElement>('#chain-tags');

    if (!more) throw new Error('Menu da coleção não encontrado');
    if (!tags) throw new Error('Tags da coleção não encontradas');

    more.focus();
    expect(document.activeElement).toBe(more);

    scroll.scrollTop = 200;
    scroll.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(0);

    expect(document.activeElement).toBe(more);
    expect(more.isConnected).toBe(true);
    expect(tags.isConnected).toBe(true);
    expect(root.classList.contains('chain-document--header-hidden')).toBe(false);
  });
});
