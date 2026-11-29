import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChainDetailDTO, NoteDTO } from '@application/dto/index.js';
import { appState } from '@presentation/state/AppState.js';
import { EditorStore } from '@presentation/state/EditorStore.js';
import { AppController } from '@presentation/pages/AppController.js';
import { mountEditorView } from '@presentation/views/editor.js';

let cleanup: (() => void) | null = null;

const savedNote: NoteDTO = {
  id: 'note-new',
  content: 'Nova nota',
  chainId: 'chain-1',
  position: 1,
  role: 'tail',
  contentType: 'text',
  createdAt: '2026-01-02T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
};

function makeDetail(): ChainDetailDTO {
  return {
    id: 'chain-1',
    displayTitle: 'Projeto',
    noteCount: 0,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    tagIds: [],
    tags: [],
    headerExcerpt: '',
    notes: [],
  };
}

describe('Revelação automática de nota adicionada', () => {
  beforeEach(() => {
    sessionStorage.clear();
    document.body.innerHTML = '<div id="editor-host"></div>';
    appState.set({
      view: 'editor',
      chainSummaries: [
        {
          id: 'chain-1',
          displayTitle: 'Projeto',
          noteCount: 0,
          createdAt: '2026-01-01T10:00:00.000Z',
          updatedAt: '2026-01-02T00:00:00.000Z',
          tagIds: [],
          tags: [],
          headerExcerpt: '',
        },
      ],
      chainFilterQuery: '',
      isLoading: false,
    });
    vi.spyOn(AppController, 'loadEditorChainTab').mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup?.();
    cleanup = null;
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('adiciona pelo compositor recolhido e destaca a nota nova', async () => {
    const append = vi
      .spyOn(AppController, 'appendToEditorChainTab')
      .mockResolvedValue({ ok: true, note: savedNote, chainTitle: 'Projeto' });
    const store = new EditorStore();
    const host = document.getElementById('editor-host') as HTMLElement;
    cleanup = mountEditorView(host, store);

    const chain = store.openChainTab('chain-1', 'Projeto', {
      composerCollapsed: true,
    });
    store.setChainTabNotes(chain.id, makeDetail());
    const noteTab = store.getActiveChainNoteTab(chain.id)!;
    store.updateChainNoteTab(chain.id, noteTab.id, 'Nova nota');

    host.querySelector<HTMLButtonElement>('#chain-composer-save')?.click();

    await vi.waitFor(() => {
      expect(append).toHaveBeenCalledWith('chain-1', 'Nova nota');
      expect(
        host
          .querySelector<HTMLElement>('.chain-note[data-note-id="note-new"]')
          ?.classList.contains('chain-note--new-flash')
      ).toBe(true);
    });

    const current = store.getTab(chain.id);
    if (!current || current.kind !== 'chain') throw new Error('Coleção ausente');
    expect(current.composerCollapsed).toBe(true);
  });
});
