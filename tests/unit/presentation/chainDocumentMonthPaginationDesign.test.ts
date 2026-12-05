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

describe('ChainDocument - cabeçalho de mês', () => {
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

  it('exibe nome, contagem e abre o menu de período pelo cabeçalho', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);

    const section = view.element.querySelector<HTMLElement>(
      '[data-month-key="2026-03"]'
    );
    const heading = section?.querySelector<HTMLElement>(
      '.chain-month-group__heading'
    );
    const label = heading?.querySelector<HTMLButtonElement>(
      '.chain-month-group__label'
    );

    expect(section).not.toBeNull();
    expect(heading).not.toBeNull();
    expect(label?.type).toBe('button');
    expect(label?.getAttribute('aria-label')).toBe(
      'Março de 2026 — ir para período'
    );
    expect(
      label?.querySelector('.chain-month-group__name')?.textContent
    ).toBe('Março de 2026');
    expect(
      label?.querySelector('.chain-month-group__count')?.textContent
    ).toBe('1 nota');

    label?.click();

    expect(label?.getAttribute('aria-expanded')).toBe('true');
    expect(document.querySelector('.period-menu')).not.toBeNull();
  });
});
