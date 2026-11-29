import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NoteDTO } from '@application/dto/index.js';
import type { ChainTab } from '@presentation/state/EditorStore.js';
import { appState } from '@presentation/state/AppState.js';
import { mountChainDocument } from '@presentation/components/ChainDocument.js';
import type { ChainDocumentView } from '@presentation/components/ChainDocument.js';

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');

const note: NoteDTO = {
  id: 'note-1',
  content: 'Nota de teste',
  chainId: 'chain-1',
  position: 1,
  role: 'tail',
  createdAt: '2026-01-02T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
};

function makeTab(overrides: Partial<ChainTab> = {}): ChainTab {
  return {
    kind: 'chain',
    id: 'tab-chain',
    chainId: 'chain-1',
    title: 'Projeto',
    notes: [note],
    noteTabs: [{ id: 'note-tab-1', content: '', contentType: 'text' }],
    activeNoteTabId: 'note-tab-1',
    composerCollapsed: false,
    status: 'loaded',
    ...overrides,
  };
}

function makeHandlers(overrides: Record<string, unknown> = {}) {
  return {
    onNoteInput: vi.fn(),
    onSaveNote: vi.fn(),
    onEditNote: vi.fn(),
    onCreateNote: vi.fn(),
    onSelectNote: vi.fn(),
    onCloseNote: vi.fn(),
    onNewDocument: vi.fn(),
    ...overrides,
  };
}

function toolbarOf(view: ChainDocumentView): HTMLElement {
  return view.element.querySelector<HTMLElement>('#chain-composer-toolbar')!;
}

function enrichmentButton(
  view: ChainDocumentView,
  action: 'image' | 'audio' | 'paste'
): HTMLButtonElement {
  return toolbarOf(view).querySelector<HTMLButtonElement>(
    `[data-enrichment-action="${action}"]`
  )!;
}

const mediaHandlers = {
  onAddChainImages: vi.fn(),
  onSaveChainAudio: vi.fn().mockResolvedValue(true),
  onPasteText: vi.fn(),
};

describe('Toolbar de enriquecimento do compositor', () => {
  let view: ChainDocumentView | null = null;

  beforeEach(() => {
    document.body.innerHTML = '';
    appState.set({
      chainSummaries: [
        {
          id: 'chain-1',
          displayTitle: 'Projeto',
          noteCount: 1,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
          tagIds: [],
          tags: [],
          headerExcerpt: '',
        },
      ],
      allTags: [],
    });
  });

  afterEach(() => {
    view?.destroy();
    view = null;
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
    if (originalClipboard) {
      Object.defineProperty(navigator, 'clipboard', originalClipboard);
    } else {
      Reflect.deleteProperty(navigator, 'clipboard');
    }
  });

  it('oculta a toolbar com o compositor colapsado', () => {
    view = mountChainDocument(
      makeTab({ composerCollapsed: true }),
      makeHandlers(mediaHandlers)
    );

    expect(toolbarOf(view).hidden).toBe(true);
  });

  it('mostra a toolbar com o compositor expandido e handlers disponíveis', () => {
    view = mountChainDocument(
      makeTab({ composerCollapsed: false }),
      makeHandlers(mediaHandlers)
    );

    expect(toolbarOf(view).hidden).toBe(false);
  });

  it('oculta a toolbar quando nenhum handler de mídia é fornecido', () => {
    view = mountChainDocument(
      makeTab({ composerCollapsed: false }),
      makeHandlers()
    );

    expect(toolbarOf(view).hidden).toBe(true);
  });

  it('habilita imagem e áudio na toolbar quando há handlers', () => {
    view = mountChainDocument(
      makeTab({ composerCollapsed: false }),
      makeHandlers(mediaHandlers)
    );

    const toolbarImage = enrichmentButton(view, 'image');
    const toolbarAudio = enrichmentButton(view, 'audio');

    expect(toolbarImage.disabled).toBe(false);
    expect(toolbarAudio.disabled).toBe(false);
    expect(
      view.element.querySelector<HTMLButtonElement>('#chain-action-image')
        ?.disabled
    ).toBe(false);
    expect(
      view.element.querySelector<HTMLButtonElement>('#chain-action-audio')
        ?.disabled
    ).toBe(false);
  });

  it('usa o rótulo Colar e dispara onPasteText pela toolbar', () => {
    const onPasteText = vi.fn();
    view = mountChainDocument(
      makeTab({ composerCollapsed: false }),
      makeHandlers({ onPasteText })
    );

    const paste = enrichmentButton(view, 'paste');

    expect(paste.disabled).toBe(false);
    expect(
      paste.querySelector('.chain-enrichment-action__label')?.textContent
    ).toBe('Colar');
    expect(
      paste.querySelector('.chain-enrichment-action__icon')?.textContent
    ).toBe('content_paste_go');

    paste.click();
    expect(onPasteText).toHaveBeenCalledTimes(1);
  });

  it('inicia a gravação de áudio pela toolbar', async () => {
    vi.useFakeTimers();
    const controller = {
      elapsed: () => 0,
      stop: vi.fn().mockResolvedValue({
        blob: new Blob(['audio'], { type: 'audio/webm' }),
        mimeType: 'audio/webm',
        duration: 2,
      }),
      cancel: vi.fn(),
    };
    const startAudioRecordingFn = vi.fn().mockResolvedValue(controller);

    view = mountChainDocument(
      makeTab({ composerCollapsed: false }),
      makeHandlers({
        onSaveChainAudio: vi.fn().mockResolvedValue(true),
        startAudioRecordingFn,
      })
    );

    const audio = enrichmentButton(view, 'audio');
    audio.click();
    await vi.advanceTimersByTimeAsync(0);

    expect(startAudioRecordingFn).toHaveBeenCalledTimes(1);
    expect(audio.classList.contains('chain-quick-action--recording')).toBe(true);
    expect(
      audio.querySelector('.chain-enrichment-action__icon')?.textContent
    ).toBe('stop');
    expect(
      audio.querySelector('.chain-enrichment-action__label')?.textContent
    ).toBe('00:00');

    vi.advanceTimersByTime(1_200);
    expect(
      audio.querySelector('.chain-enrichment-action__label')?.textContent
    ).toBe('00:01');
  });

  it('envia imagens pela toolbar', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        read: vi.fn(async () => [
          {
            types: ['image/png'],
            getType: async () => new Blob(['image'], { type: 'image/png' }),
          },
        ]),
      },
      configurable: true,
    });

    const onAddChainImages = vi.fn();
    view = mountChainDocument(
      makeTab({ composerCollapsed: false }),
      makeHandlers({ onAddChainImages })
    );

    enrichmentButton(view, 'image').click();

    await vi.waitFor(() => {
      expect(onAddChainImages).toHaveBeenCalledWith(expect.any(Array));
    });
  });

  it('reaparece ao expandir e some ao colapsar via update', () => {
    view = mountChainDocument(
      makeTab({ composerCollapsed: true }),
      makeHandlers(mediaHandlers)
    );

    expect(toolbarOf(view).hidden).toBe(true);

    view.update(makeTab({ composerCollapsed: false }));
    expect(toolbarOf(view).hidden).toBe(false);

    view.update(makeTab({ composerCollapsed: true }));
    expect(toolbarOf(view).hidden).toBe(true);
  });
});
