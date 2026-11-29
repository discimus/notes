import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ChainSummaryDTO,
  NoteDTO,
  TimelineEntryDTO,
} from '@application/dto/index.js';
import { appState } from '@presentation/state/AppState.js';
import type { AppState } from '@presentation/state/AppState.js';
import { AppController } from '@presentation/pages/AppController.js';
import { renderTimelineLayout } from '@presentation/views/timeline.js';

const chain: ChainSummaryDTO = {
  id: 'chain-1',
  displayTitle: 'Projeto',
  noteCount: 3,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-03T00:00:00.000Z',
  tagIds: [],
  tags: [],
  headerExcerpt: '',
};

function note(id: string): NoteDTO {
  return {
    id,
    chainId: 'chain-1',
    position: 1,
    role: 'tail',
    content: `Conteudo ${id}`,
    contentType: 'text',
    createdAt: '2026-01-02T10:00:00.000Z',
    updatedAt: '2026-01-02T10:00:00.000Z',
  };
}

function entry(id: string): TimelineEntryDTO {
  return {
    note: note(id),
    chainId: 'chain-1',
    chainTitle: 'Projeto',
  };
}

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    ...appState.get(),
    view: 'timeline',
    chainSummaries: [chain],
    allTags: [],
    timelineSelectedChainIds: ['chain-1'],
    timelineEntries: [entry('note-1'), entry('note-2'), entry('note-3')],
    timelineTotal: 50,
    timelineLoadedOffset: 10,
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
    timelinePreviewNoteId: 'note-2',
    timelineNoteSelectionMode: false,
    isLoading: false,
    ...overrides,
  };
}

function mountPreview(state: AppState): HTMLElement {
  appState.set(state);
  const layout = renderTimelineLayout(appState.get());
  document.body.appendChild(layout);
  return layout.querySelector<HTMLElement>('#timeline-preview')!;
}

describe('Paridade da prévia da timeline com a do Editor', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('coloca navegação, contador e fechar no header, sem footer', () => {
    const preview = mountPreview(makeState());

    const controls = preview.querySelector<HTMLElement>(
      '.timeline-preview__header-controls'
    );
    const nav = preview.querySelector<HTMLElement>(
      '.timeline-preview__note-nav'
    );
    const close = preview.querySelector<HTMLElement>(
      '.timeline-preview__close'
    );
    const counter = preview.querySelector<HTMLElement>(
      '.timeline-preview__nav-counter'
    );

    expect(controls?.contains(nav)).toBe(true);
    expect(controls?.contains(close)).toBe(true);
    expect(counter?.textContent).toBe('12 / 50');
    expect(preview.querySelector('.timeline-preview__footer')).toBeNull();
  });

  it('renderiza Abrir coleção como ação inline preenchida', () => {
    const preview = mountPreview(makeState());

    const action = preview.querySelector<HTMLButtonElement>(
      '.timeline-preview__actions--inline .btn'
    );

    expect(action?.classList.contains('btn-filled')).toBe(true);
    expect(action?.classList.contains('btn-tonal')).toBe(false);
    expect(action?.textContent).toContain('Abrir coleção');
    expect(
      action?.querySelector('.material-symbols-rounded')?.textContent
    ).toBe('open_in_new');
  });

  it('fecha a prévia com Escape', () => {
    const layout = mountPreview(makeState()).closest<HTMLElement>(
      '#timeline-layout'
    )!;

    layout.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      })
    );

    expect(appState.get().timelinePreviewNoteId).toBeNull();
  });

  it('mantém Escape da seleção com prioridade sobre o fechamento da prévia', () => {
    const exitSelection = vi
      .spyOn(AppController, 'exitTimelineNoteSelection')
      .mockImplementation(() => undefined);
    const layout = mountPreview(
      makeState({ timelineNoteSelectionMode: true })
    ).closest<HTMLElement>('#timeline-layout')!;

    layout.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        cancelable: true,
      })
    );

    expect(exitSelection).toHaveBeenCalledTimes(1);
    expect(appState.get().timelinePreviewNoteId).toBe('note-2');
  });
});
