import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { NoteDTO } from '@application/dto/index.js';
import { setDefaultNoteContentType } from '@presentation/app/defaultNoteContentType.js';
import { contentTypeOf, EditorStore } from '@presentation/state/EditorStore.js';

const existingNote: NoteDTO = {
  id: 'note-1',
  content: 'const answer = 42;',
  chainId: 'chain-1',
  position: 0,
  role: 'tail',
  createdAt: '2026-01-02T10:00:00.000Z',
  updatedAt: '2026-01-02T10:00:00.000Z',
  contentType: 'code',
};

describe('Tipo de conteúdo padrão em novas notas e documentos', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('aplica o padrão a novos documentos', () => {
    setDefaultNoteContentType('markdown');
    const store = new EditorStore(null);

    const draft = store.createDraftTab();

    expect(contentTypeOf(draft)).toBe('markdown');
    expect(draft.savedContentType).toBe('markdown');
  });

  it('aplica o padrão às novas notas da coleção', () => {
    setDefaultNoteContentType('markdown');
    const store = new EditorStore(null);

    const chain = store.openChainTab('chain-1', 'Projeto');
    expect(chain.noteTabs).toHaveLength(1);
    expect(contentTypeOf(chain.noteTabs[0]!)).toBe('markdown');

    const extra = store.createChainNoteTab(chain.id);
    expect(extra).not.toBeNull();
    expect(contentTypeOf(extra!)).toBe('markdown');
  });

  it('mantém o tipo da nota existente ao editá-la', () => {
    setDefaultNoteContentType('markdown');
    const store = new EditorStore(null);
    const chain = store.openChainTab('chain-1', 'Projeto');

    const edit = store.openChainNoteEditTab(chain.id, existingNote);

    expect(edit).not.toBeNull();
    expect(contentTypeOf(edit!)).toBe('code');
  });
});
