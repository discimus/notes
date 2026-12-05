import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteDTO } from '@application/dto/index.js';
import type { ChainTab } from '@presentation/state/EditorStore.js';
import { mountChainDocument } from '@presentation/components/ChainDocument.js';

function localIso(year: number, monthIndex: number, day: number): string {
  return new Date(year, monthIndex, day, 12).toISOString();
}

function note(id: string, createdAt: string): NoteDTO {
  return {
    id,
    content: id,
    chainId: 'chain-1',
    position: 0,
    role: 'tail',
    createdAt,
    updatedAt: createdAt,
  };
}

function makeTab(): ChainTab {
  return {
    kind: 'chain',
    id: 'tab-chain',
    chainId: 'chain-1',
    title: 'Projeto',
    notes: [
      note('jan', localIso(2026, 0, 2)),
      note('feb', localIso(2026, 1, 3)),
      note('mar', localIso(2026, 2, 8)),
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

function renderedNoteIds(
  view: ReturnType<typeof mountChainDocument>
): string[] {
  return [
    ...view.element.querySelectorAll<HTMLElement>('.chain-note'),
  ].map((element) => element.dataset['noteId'] ?? '');
}

describe('ChainDocument - controles de borda do histórico', () => {
  let view: ReturnType<typeof mountChainDocument> | null = null;

  beforeEach(() => {
    document.body.innerHTML = '';
  });

  afterEach(() => {
    view?.destroy();
    view = null;
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('usa text buttons enxutos e carrega meses nos dois sentidos', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);

    const olderEdge = view.element.querySelector<HTMLElement>(
      '[data-history-edge="older"]'
    );
    const newerEdge = view.element.querySelector<HTMLElement>(
      '[data-history-edge="newer"]'
    );
    expect(olderEdge?.hidden).toBe(false);
    expect(olderEdge?.querySelector('button')?.textContent).toBe(
      'Carregar meses anteriores'
    );
    expect(newerEdge?.hidden).toBe(true);
    expect(view.element.querySelector('.chain-history-pagination')).toBeNull();

    view.element
      .querySelector<HTMLButtonElement>('.chain-month-group__label')
      ?.click();
    document
      .querySelector<HTMLButtonElement>('[data-period-key="2026-01"]')
      ?.click();

    expect(renderedNoteIds(view)).toEqual(['jan']);
    expect(
      view.element.querySelector<HTMLElement>('[data-history-edge="newer"]')
        ?.hidden
    ).toBe(false);

    view.element
      .querySelector<HTMLButtonElement>('[data-history-edge="newer"] button')
      ?.click();

    expect(renderedNoteIds(view)).toEqual(['jan', 'feb']);
  });
});
