import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChainDetailDTO } from '@application/dto/index.js';
import { appState } from '@presentation/state/AppState.js';
import { EditorStore } from '@presentation/state/EditorStore.js';
import { AppController } from '@presentation/pages/AppController.js';
import { mountEditorView } from '@presentation/views/editor.js';

let cleanup: (() => void) | null = null;

function makeDetail(id: string, title: string): ChainDetailDTO {
  return {
    id,
    displayTitle: title,
    noteCount: 0,
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    tagIds: [],
    tags: [],
    headerExcerpt: '',
    notes: [],
  };
}

describe('Rascunho do compositor ao trocar de coleção', () => {
  beforeEach(() => {
    sessionStorage.clear();
    document.body.innerHTML = '<div id="editor-host"></div>';
    appState.set({
      view: 'editor',
      chainSummaries: [
        makeDetail('chain-a', 'Coleção A'),
        makeDetail('chain-b', 'Coleção B'),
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

  it('mantém rascunhos separados por coleção', async () => {
    const store = new EditorStore();
    const host = document.getElementById('editor-host') as HTMLElement;
    cleanup = mountEditorView(host, store);

    const chainA = store.openChainTab('chain-a', 'Coleção A', {
      composerCollapsed: false,
    });
    store.setChainTabNotes(chainA.id, makeDetail('chain-a', 'Coleção A'));
    const noteA = store.getActiveChainNoteTab(chainA.id)!;
    store.updateChainNoteTab(chainA.id, noteA.id, 'Rascunho A');

    const chainB = store.openChainTab('chain-b', 'Coleção B', {
      composerCollapsed: false,
    });
    store.setChainTabNotes(chainB.id, makeDetail('chain-b', 'Coleção B'));
    const noteB = store.getActiveChainNoteTab(chainB.id)!;
    store.updateChainNoteTab(chainB.id, noteB.id, 'Rascunho B');

    store.setChainComposerCollapsed(chainA.id, true);
    store.selectTab(chainA.id);

    await vi.waitFor(() => {
      expect(
        host.querySelector<HTMLButtonElement>('#chain-composer-placeholder')
          ?.textContent
      ).toBe('Rascunho A');
    });

    store.setChainComposerCollapsed(chainB.id, true);
    store.selectTab(chainB.id);

    await vi.waitFor(() => {
      expect(
        host.querySelector<HTMLButtonElement>('#chain-composer-placeholder')
          ?.textContent
      ).toBe('Rascunho B');
    });

    store.selectTab(chainA.id);

    await vi.waitFor(() => {
      expect(
        host.querySelector<HTMLButtonElement>('#chain-composer-placeholder')
          ?.textContent
      ).toBe('Rascunho A');
    });

    const currentA = store.getTab(chainA.id);
    if (!currentA || currentA.kind !== 'chain') throw new Error('Coleção A ausente');
    expect(
      currentA.noteTabs.find((tab) => tab.id === currentA.activeNoteTabId)?.content
    ).toBe('Rascunho A');
  });
});
