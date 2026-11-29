import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ChainSummaryDTO,
  NoteDTO,
  TimelineEntryDTO,
} from '@application/dto/index.js';
import { appState } from '@presentation/state/AppState.js';
import type { AppState } from '@presentation/state/AppState.js';
import { AppController } from '@presentation/pages/AppController.js';
import {
  renderTimelineLayout,
  updateTimelineLayout,
} from '@presentation/views/timeline.js';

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
    timelineTotal: 3,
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
    timelinePreviewNoteId: 'note-2',
    isLoading: false,
    ...overrides,
  };
}

function pressKey(
  target: EventTarget,
  key: string,
  options: KeyboardEventInit = {}
): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...options,
  });
  target.dispatchEvent(event);
  return event;
}

function previewText(layout: HTMLElement): string {
  return layout.querySelector('#timeline-preview')?.textContent ?? '';
}

describe('Timeline - navegacao do preview por Ctrl + setas', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('navega para a proxima e para a anterior com Ctrl', () => {
    appState.set(makeState());
    const layout = renderTimelineLayout(appState.get());
    document.body.appendChild(layout);

    const next = pressKey(layout, 'ArrowDown', { ctrlKey: true });

    expect(next.defaultPrevented).toBe(true);
    expect(appState.get().timelinePreviewNoteId).toBe('note-3');

    updateTimelineLayout(layout, appState.get());
    expect(previewText(layout)).toContain('Conteudo note-3');

    const previous = pressKey(layout, 'ArrowUp', { ctrlKey: true });

    expect(previous.defaultPrevented).toBe(true);
    expect(appState.get().timelinePreviewNoteId).toBe('note-2');

    updateTimelineLayout(layout, appState.get());
    expect(previewText(layout)).toContain('Conteudo note-2');
  });

  it('aceita Meta como modificador', () => {
    appState.set(makeState());
    const layout = renderTimelineLayout(appState.get());
    document.body.appendChild(layout);

    pressKey(layout, 'ArrowDown', { metaKey: true });

    expect(appState.get().timelinePreviewNoteId).toBe('note-3');
  });

  it('nao navega quando a previa esta fechada', () => {
    appState.set(makeState({ timelinePreviewNoteId: null }));
    const layout = renderTimelineLayout(appState.get());
    document.body.appendChild(layout);

    const event = pressKey(layout, 'ArrowDown', { ctrlKey: true });

    expect(event.defaultPrevented).toBe(false);
    expect(appState.get().timelinePreviewNoteId).toBeNull();
  });

  it('nao navega com foco em campo editavel', () => {
    appState.set(makeState());
    const layout = renderTimelineLayout(appState.get());
    document.body.appendChild(layout);

    const query = layout.querySelector<HTMLInputElement>('#timeline-query');
    expect(query).not.toBeNull();
    query?.focus();

    const event = pressKey(query!, 'ArrowDown', { ctrlKey: true });

    expect(event.defaultPrevented).toBe(false);
    expect(appState.get().timelinePreviewNoteId).toBe('note-2');
  });

  it('respeita os limites da lista carregada', () => {
    appState.set(makeState({ timelinePreviewNoteId: 'note-1' }));
    const layout = renderTimelineLayout(appState.get());
    document.body.appendChild(layout);

    pressKey(layout, 'ArrowUp', { ctrlKey: true });
    expect(appState.get().timelinePreviewNoteId).toBe('note-1');

    appState.set(makeState({ timelinePreviewNoteId: 'note-3' }));
    pressKey(layout, 'ArrowDown', { ctrlKey: true });
    expect(appState.get().timelinePreviewNoteId).toBe('note-3');
  });

  it('carrega a proxima pagina ao avancar no fim das entradas', async () => {
    appState.set(
      makeState({
        timelineEntries: [entry('note-1'), entry('note-2')],
        timelineTotal: 3,
        timelineLoadedOffset: 0,
        timelinePreviewNoteId: 'note-2',
      })
    );
    const loadMore = vi
      .spyOn(AppController, 'loadMoreTimeline')
      .mockImplementation(async () => {
        const current = appState.get();
        appState.set({
          timelineEntries: [...current.timelineEntries, entry('note-3')],
          timelineTotal: 3,
          timelineLoadedOffset: 0,
        });
      });

    const layout = renderTimelineLayout(appState.get());
    document.body.appendChild(layout);

    pressKey(layout, 'ArrowDown', { ctrlKey: true });

    await vi.waitFor(() => {
      expect(appState.get().timelinePreviewNoteId).toBe('note-3');
    });
    expect(loadMore).toHaveBeenCalledTimes(1);
  });

  it('mantem o foco na linha da nota navegada sem pular duas', () => {
    appState.set(makeState());
    const layout = renderTimelineLayout(appState.get());
    document.body.appendChild(layout);

    const currentRow = layout.querySelector<HTMLElement>(
      '[data-note-id="note-2"]'
    )!;
    currentRow.focus();

    pressKey(currentRow, 'ArrowDown', { ctrlKey: true });
    updateTimelineLayout(layout, appState.get());

    expect(appState.get().timelinePreviewNoteId).toBe('note-3');
    expect(document.activeElement).toBe(
      layout.querySelector<HTMLElement>('[data-note-id="note-3"]')
    );
  });

  it('expoe o atalho nos botoes de navegacao da previa', () => {
    appState.set(makeState());
    const layout = renderTimelineLayout(appState.get());
    document.body.appendChild(layout);

    expect(
      layout
        .querySelector('[data-preview-nav="previous"]')
        ?.getAttribute('aria-keyshortcuts')
    ).toBe('Control+ArrowUp Meta+ArrowUp');
    expect(
      layout
        .querySelector('[data-preview-nav="next"]')
        ?.getAttribute('aria-keyshortcuts')
    ).toBe('Control+ArrowDown Meta+ArrowDown');
  });
});
