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

describe('ChainDocument - sem navegação mensal duplicada', () => {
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

  it('mantém um único par de controles e remove a paginação antiga', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);

    expect(
      view.element.querySelectorAll('[data-month-nav="older"]')
    ).toHaveLength(1);
    expect(
      view.element.querySelectorAll('[data-month-nav="newer"]')
    ).toHaveLength(1);
    expect(view.element.querySelector('.chain-history-pagination')).toBeNull();
    expect(view.element.querySelector('.chain-history-sentinel')).toBeNull();
    expect(view.element.querySelector('.chain-history-edge')).toBeNull();
    expect(view.element.textContent).not.toContain('Mês anterior');

    view.element
      .querySelector<HTMLButtonElement>('[data-month-nav="older"]')
      ?.click();

    expect(
      view.element.querySelectorAll('[data-month-nav="older"]')
    ).toHaveLength(1);
    expect(
      view.element.querySelectorAll('[data-month-nav="newer"]')
    ).toHaveLength(1);
    expect(
      view.element.querySelectorAll('.chain-month-group')
    ).toHaveLength(1);
  });
});
