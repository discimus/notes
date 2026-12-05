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

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function renderedNoteIds(
  view: ReturnType<typeof mountChainDocument>
): string[] {
  return [
    ...view.element.querySelectorAll<HTMLElement>('.chain-note'),
  ].map((element) => element.dataset['noteId'] ?? '');
}

describe('Histórico mensal sem carregamento dinâmico pelo scroll', () => {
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

  it('não carrega outro mês ao chegar perto do topo ou do rodapé', async () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);
    const scroll = view.element.querySelector<HTMLElement>(
      '#chain-document-scroll'
    )!;
    await nextFrame();

    Object.defineProperty(scroll, 'clientHeight', {
      configurable: true,
      value: 200,
    });
    Object.defineProperty(scroll, 'scrollHeight', {
      configurable: true,
      value: 400,
    });

    scroll.scrollTop = 0;
    scroll.dispatchEvent(new Event('scroll'));
    await nextFrame();

    expect(renderedNoteIds(view)).toEqual(['mar']);
    expect(
      view.element.querySelectorAll('.chain-month-group')
    ).toHaveLength(1);

    scroll.scrollTop = 200;
    scroll.dispatchEvent(new Event('scroll'));
    await nextFrame();

    expect(renderedNoteIds(view)).toEqual(['mar']);
    expect(
      view.element.querySelectorAll('.chain-month-group')
    ).toHaveLength(1);
  });

  it('troca o mês somente por ação explícita nos botões', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);

    view.element
      .querySelector<HTMLButtonElement>('[data-month-nav="older"]')
      ?.click();

    expect(renderedNoteIds(view)).toEqual(['feb']);
    expect(
      view.element.querySelectorAll('.chain-month-group')
    ).toHaveLength(1);
  });
});
