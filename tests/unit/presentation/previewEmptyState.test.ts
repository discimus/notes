import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChainSummaryDTO, NoteDTO, TagDTO } from '@application/dto/index.js';
import { renderNotePreviewEmptyState } from '@presentation/components/NotePreview.js';
import { mountChainDocument } from '@presentation/components/ChainDocument.js';
import type { ChainTab } from '@presentation/state/EditorStore.js';
import { appState } from '@presentation/state/AppState.js';
import type { AppState } from '@presentation/state/AppState.js';
import {
  renderTimelineLayout,
  updateTimelineLayout,
} from '@presentation/views/timeline.js';

const EMPTY_TITLE = 'Prévia da nota';
const EMPTY_BODY = 'Selecione uma nota para visualizar o conteúdo completo.';

function makeTab(): ChainTab {
  return {
    kind: 'chain',
    id: 'tab-chain',
    chainId: 'chain-1',
    title: 'Projeto',
    notes: [
      {
        id: 'note-1',
        content: 'Conteudo encontrado na busca',
        chainId: 'chain-1',
        position: 1,
        role: 'tail',
        createdAt: '2026-01-02T10:00:00.000Z',
        updatedAt: '2026-01-02T10:00:00.000Z',
      },
    ],
    noteTabs: [],
    activeNoteTabId: null,
    composerCollapsed: true,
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

function expectEmptyState(host: HTMLElement): void {
  expect(host.querySelector('.timeline-preview__empty')).not.toBeNull();
  expect(host.textContent).toContain(EMPTY_TITLE);
  expect(host.textContent).toContain(EMPTY_BODY);
  expect(
    host.querySelector('.empty-state__icon .material-symbols-rounded')
      ?.textContent
  ).toBe('visibility');
}

const tag: TagDTO = {
  id: 'tag-1',
  name: 'pesquisa',
  normalizedName: 'pesquisa',
  createdAt: '2026-01-01T10:00:00.000Z',
  origin: 'manual',
  chainCount: 1,
};

const chain: ChainSummaryDTO = {
  id: 'chain-1',
  displayTitle: 'Projeto',
  noteCount: 2,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
  tagIds: [],
  tags: [],
  headerExcerpt: '',
};

function note(id: string, content: string): NoteDTO {
  return {
    id,
    chainId: 'chain-1',
    position: 1,
    role: 'tail',
    content,
    contentType: 'text',
    tags: [tag],
    createdAt: '2026-01-02T10:00:00.000Z',
    updatedAt: '2026-01-02T10:00:00.000Z',
  };
}

function makeTimelineState(overrides: Partial<AppState> = {}): AppState {
  return {
    ...appState.get(),
    view: 'timeline',
    chainSummaries: [chain],
    allTags: [tag],
    timelineSelectedChainIds: ['chain-1'],
    timelineEntries: [
      {
        note: note('note-1', 'Primeira nota sobre conteúdo'),
        chainId: 'chain-1',
        chainTitle: 'Projeto',
      },
      {
        note: note('note-2', 'Segunda nota'),
        chainId: 'chain-1',
        chainTitle: 'Projeto',
      },
    ],
    timelineTotal: 2,
    timelineLoadedOffset: 0,
    timelinePageSize: 50,
    timelinePageIndex: 0,
    timelineFilters: {
      query: '',
      from: '',
      to: '',
      tagIds: [],
      contentTypes: [],
      tagMode: 'any',
      sort: 'newest',
    },
    timelineIsLoadingMore: false,
    timelineIsLoadingPrevious: false,
    timelinePreviewNoteId: null,
    timelineNoteSelectionMode: false,
    isLoading: false,
    ...overrides,
  };
}

describe('Estado vazio da prévia', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('renderiza o orientador uma única vez', () => {
    const host = document.createElement('aside');
    renderNotePreviewEmptyState(host);
    const first = host.firstElementChild;

    renderNotePreviewEmptyState(host);

    expect(host.firstElementChild).toBe(first);
    expect(host.classList.contains('timeline-preview--empty')).toBe(true);
    expectEmptyState(host);
  });

  it('mostra o orientador no Editor sem nota selecionada', () => {
    const view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);

    const preview = view.element.querySelector<HTMLElement>(
      '#chain-note-preview'
    )!;
    expect(preview.hidden).toBe(true);
    expectEmptyState(preview);

    view.destroy();
  });

  it('substitui o orientador pelo conteúdo e o restaura ao fechar', () => {
    const view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);

    view.previewNote('note-1');
    const preview = view.element.querySelector<HTMLElement>(
      '#chain-note-preview'
    )!;
    expect(preview.hidden).toBe(false);
    expect(preview.querySelector('.timeline-preview__empty')).toBeNull();
    expect(preview.textContent).toContain('Conteudo encontrado na busca');

    preview
      .querySelector<HTMLButtonElement>('.timeline-preview__close')
      ?.click();

    expect(preview.hidden).toBe(true);
    expectEmptyState(preview);

    view.destroy();
  });

  it('mostra o orientador na Timeline sem nota selecionada', () => {
    appState.set(makeTimelineState());
    const layout = renderTimelineLayout(appState.get());
    document.body.appendChild(layout);

    const preview = layout.querySelector<HTMLElement>('#timeline-preview')!;
    expect(preview.hidden).toBe(true);
    expectEmptyState(preview);
  });

  it('substitui o orientador da Timeline ao selecionar uma nota', () => {
    appState.set(makeTimelineState());
    const layout = renderTimelineLayout(appState.get());
    document.body.appendChild(layout);

    layout.querySelector<HTMLElement>('[data-note-id="note-1"]')?.click();
    updateTimelineLayout(layout, appState.get());

    const preview = layout.querySelector<HTMLElement>('#timeline-preview')!;
    expect(preview.hidden).toBe(false);
    expect(preview.querySelector('.timeline-preview__empty')).toBeNull();
    expect(preview.textContent).toContain('Primeira nota sobre conteúdo');
  });
});
