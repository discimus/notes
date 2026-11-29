import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteDTO } from '@application/dto/index.js';
import type { ChainTab } from '@presentation/state/EditorStore.js';
import { appState } from '@presentation/state/AppState.js';
import { mountChainDocument } from '@presentation/components/ChainDocument.js';

function localIso(year: number, monthIndex: number, day: number): string {
  return new Date(year, monthIndex, day, 12).toISOString();
}

function note(id: string, content: string, createdAt: string): NoteDTO {
  return {
    id,
    content,
    chainId: 'chain-1',
    position: 1,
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
      note('jan', 'Nota de janeiro', localIso(2026, 0, 2)),
      note('feb', 'Nota de fevereiro', localIso(2026, 1, 3)),
      note('mar', 'Nota de marco', localIso(2026, 2, 8)),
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
    onEditNote: vi.fn(),
    onCreateNote: vi.fn(),
    onSelectNote: vi.fn(),
    onCloseNote: vi.fn(),
  };
}

function openPreview(
  view: ReturnType<typeof mountChainDocument>,
  noteId: string
): void {
  view.element
    .querySelector<HTMLButtonElement>(
      `[data-note-id="${noteId}"] .chain-note__preview`
    )
    ?.click();
}

function previewText(view: ReturnType<typeof mountChainDocument>): string {
  return (
    view.element.querySelector<HTMLElement>('#chain-note-preview')
      ?.textContent ?? ''
  );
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

describe('ChainDocument - navegacao do preview por Ctrl + setas', () => {
  let view: ReturnType<typeof mountChainDocument> | null = null;

  beforeEach(() => {
    document.body.innerHTML = '';
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 0;
    });
    appState.set({
      chainSummaries: [
        {
          id: 'chain-1',
          displayTitle: 'Projeto',
          noteCount: 3,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-03-08T00:00:00.000Z',
          tagIds: [],
          tags: [],
          headerExcerpt: '',
        },
      ],
    });
  });

  afterEach(() => {
    view?.destroy();
    view = null;
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('navega para a nota anterior e para a proxima com Ctrl', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);
    openPreview(view, 'mar');

    expect(previewText(view)).toContain('Nota de marco');

    const previous = pressKey(view.element, 'ArrowUp', { ctrlKey: true });

    expect(previous.defaultPrevented).toBe(true);
    expect(previewText(view)).toContain('Nota de fevereiro');

    pressKey(view.element, 'ArrowDown', { ctrlKey: true });

    expect(previewText(view)).toContain('Nota de marco');
  });

  it('respeita o limite da primeira e da ultima nota', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);
    openPreview(view, 'mar');

    pressKey(view.element, 'ArrowDown', { ctrlKey: true });
    expect(previewText(view)).toContain('Nota de marco');

    pressKey(view.element, 'ArrowUp', { ctrlKey: true });
    pressKey(view.element, 'ArrowUp', { ctrlKey: true });
    expect(previewText(view)).toContain('Nota de janeiro');

    pressKey(view.element, 'ArrowUp', { ctrlKey: true });
    expect(previewText(view)).toContain('Nota de janeiro');
  });

  it('nao navega quando a previa esta fechada', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);

    pressKey(view.element, 'ArrowDown', { ctrlKey: true });

    expect(
      view.element.querySelector<HTMLElement>('#chain-note-preview')?.hidden
    ).toBe(true);
  });

  it('nao navega com foco no editor de texto', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);
    openPreview(view, 'mar');

    const composer =
      view.element.querySelector<HTMLTextAreaElement>('#chain-composer-input');
    expect(composer).not.toBeNull();
    composer?.focus();

    const event = pressKey(composer!, 'ArrowUp', { ctrlKey: true });

    expect(event.defaultPrevented).toBe(false);
    expect(previewText(view)).toContain('Nota de marco');
  });

  it('nao navega com dialogo aberto', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);
    openPreview(view, 'mar');

    const backdrop = document.createElement('div');
    backdrop.className = 'dialog-backdrop';
    document.body.appendChild(backdrop);

    pressKey(view.element, 'ArrowUp', { ctrlKey: true });

    expect(previewText(view)).toContain('Nota de marco');
  });

  it('expoe o atalho nos botoes de navegacao da previa', () => {
    view = mountChainDocument(makeTab(), makeHandlers());
    document.body.appendChild(view.element);
    openPreview(view, 'mar');

    expect(
      view.element
        .querySelector('[data-preview-nav="previous"]')
        ?.getAttribute('aria-keyshortcuts')
    ).toBe('Control+ArrowUp Meta+ArrowUp');
    expect(
      view.element
        .querySelector('[data-preview-nav="next"]')
        ?.getAttribute('aria-keyshortcuts')
    ).toBe('Control+ArrowDown Meta+ArrowDown');
  });
});
