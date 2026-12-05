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

describe('Carregamento de meses pelo scroll', () => {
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

  it('carrega o mês anterior ao chegar perto do topo', async () => {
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

    expect(view.element.querySelector('[data-note-id="feb"]')).not.toBeNull();
    expect(
      view.element.querySelectorAll('.chain-month-group')
    ).toHaveLength(2);
  });

  it('preserva a posição do conteúdo ao inserir um mês acima', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);
    const scroll = view.element.querySelector<HTMLElement>(
      '#chain-document-scroll'
    )!;

    Object.defineProperty(scroll, 'clientHeight', {
      configurable: true,
      value: 200,
    });
    Object.defineProperty(scroll, 'scrollHeight', {
      configurable: true,
      get: () =>
        1000 +
        (view?.element.querySelectorAll('.chain-month-group').length ?? 0) *
          100,
    });
    scroll.scrollTop = 100;

    view.element
      .querySelector<HTMLButtonElement>('[data-history-edge="older"] button')
      ?.click();

    expect(scroll.scrollTop).toBe(200);
  });

  it('não salta para o mês inserido ao carregar meses anteriores', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);
    const scroll = view.element.querySelector<HTMLElement>(
      '#chain-document-scroll'
    )!;

    Object.defineProperty(scroll, 'clientHeight', {
      configurable: true,
      value: 200,
    });
    Object.defineProperty(scroll, 'scrollHeight', {
      configurable: true,
      get: () =>
        1000 +
        (view?.element.querySelectorAll('.chain-month-group').length ?? 0) *
          100,
    });
    scroll.scrollTop = 100;

    const originalRect = HTMLElement.prototype.getBoundingClientRect;
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (this.classList.contains('chain-month-group')) {
          return {
            top: 5000,
            bottom: 6000,
            left: 0,
            right: 600,
            width: 600,
            height: 1000,
            x: 0,
            y: 5000,
            toJSON: () => ({}),
          } as DOMRect;
        }
        return originalRect.call(this);
      });

    view.element
      .querySelector<HTMLButtonElement>('[data-history-edge="older"] button')
      ?.click();

    expect(scroll.scrollTop).toBe(200);
    rectSpy.mockRestore();
  });
});
