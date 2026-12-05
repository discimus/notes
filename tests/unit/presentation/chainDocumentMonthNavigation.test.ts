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
      note('jan-1', localIso(2026, 0, 2)),
      note('jan-2', localIso(2026, 0, 10)),
      note('feb-1', localIso(2026, 1, 3)),
      note('feb-2', localIso(2026, 1, 18)),
      note('mar-1', localIso(2026, 2, 1)),
      note('mar-2', localIso(2026, 2, 8)),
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

function arrow(
  view: ReturnType<typeof mountChainDocument>,
  direction: 'older' | 'newer'
): HTMLButtonElement {
  return view.element.querySelector<HTMLButtonElement>(
    `[data-month-nav="${direction}"]`
  )!;
}

describe('ChainDocument - navegação explícita entre meses', () => {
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

  it('mostra apenas o mês mais recente e desabilita o avanço no fim', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);

    expect(renderedNoteIds(view)).toEqual(['mar-1', 'mar-2']);
    expect(
      view.element.querySelectorAll('.chain-month-group')
    ).toHaveLength(1);
    expect(
      view.element.querySelector('.chain-month-group__name')?.textContent
    ).toBe('Março de 2026');

    const older = arrow(view, 'older');
    const newer = arrow(view, 'newer');
    expect(older.disabled).toBe(false);
    expect(newer.disabled).toBe(true);
    expect(older.getAttribute('aria-label')).toBe(
      'Mês anterior: Fevereiro de 2026'
    );
    expect(newer.getAttribute('aria-label')).toBe('Próximo mês');
  });

  it('troca um mês por clique, volta ao topo e move o foco para o mês', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);
    const scroll = view.element.querySelector<HTMLElement>(
      '#chain-document-scroll'
    )!;
    scroll.scrollTop = 120;

    arrow(view, 'older').click();

    expect(renderedNoteIds(view)).toEqual(['feb-1', 'feb-2']);
    expect(
      view.element.querySelector('.chain-month-group__name')?.textContent
    ).toBe('Fevereiro de 2026');
    expect(scroll.scrollTop).toBe(0);
    expect(document.activeElement).toBe(
      view.element.querySelector('.chain-month-group__label')
    );
    expect(arrow(view, 'newer').disabled).toBe(false);
  });

  it('respeita as extremidades do histórico', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);

    arrow(view, 'older').click();
    arrow(view, 'older').click();

    expect(renderedNoteIds(view)).toEqual(['jan-1', 'jan-2']);
    expect(arrow(view, 'older').disabled).toBe(true);
    expect(arrow(view, 'newer').disabled).toBe(false);

    arrow(view, 'newer').click();
    expect(renderedNoteIds(view)).toEqual(['feb-1', 'feb-2']);
  });

  it('permite salto direto pelo menu de período sem duplicar navegação', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);

    view.element
      .querySelector<HTMLButtonElement>('.chain-month-group__label')
      ?.click();
    document
      .querySelector<HTMLButtonElement>('[data-period-key="2026-01"]')
      ?.click();

    expect(renderedNoteIds(view)).toEqual(['jan-1', 'jan-2']);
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
