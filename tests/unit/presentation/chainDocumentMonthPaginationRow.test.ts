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

describe('ChainDocument - barra enxuta de navegação entre meses', () => {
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

  it('usa dois icon buttons com rótulos acessíveis e sem paginação antiga', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);

    const older = view.element.querySelector<HTMLButtonElement>(
      '[data-month-nav="older"]'
    );
    const newer = view.element.querySelector<HTMLButtonElement>(
      '[data-month-nav="newer"]'
    );
    const heading = view.element.querySelector<HTMLElement>(
      '.chain-month-group__heading'
    );

    expect(older?.querySelector('.chain-month-nav__icon')?.textContent).toBe(
      'chevron_left'
    );
    expect(newer?.querySelector('.chain-month-nav__icon')?.textContent).toBe(
      'chevron_right'
    );
    expect(older?.getAttribute('aria-label')).toBe(
      'Mês anterior: Fevereiro de 2026'
    );
    expect(older?.title).toBe('Mês anterior: Fevereiro de 2026');
    expect(heading?.querySelector('.chain-month-group__label')).not.toBeNull();
    expect(view.element.querySelector('.chain-history-pagination')).toBeNull();
    expect(view.element.querySelector('.chain-history-edge')).toBeNull();

    older?.click();

    expect(renderedNoteIds(view)).toEqual(['feb']);
    expect(
      view.element.querySelector<HTMLButtonElement>(
        '[data-month-nav="newer"]'
      )?.disabled
    ).toBe(false);
  });
});
