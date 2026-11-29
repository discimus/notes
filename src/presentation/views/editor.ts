import { appState } from '../state/AppState.js';
import { AppController } from '../pages/AppController.js';
import { editorStore } from '../state/EditorStore.js';
import type {
  ChainNoteTab,
  ChainTab,
  DraftTab,
  EditorStore,
  EditorTab,
} from '../state/EditorStore.js';
import {
  contentTypeOf,
  deriveEditorTitle,
  isChainNoteTabDirty,
  isEditorTabDirty,
} from '../state/EditorStore.js';
import {
  beginTabRename,
  focusEditorTab,
  renderEditorTabs,
  updateTabDirtyState,
} from '../components/EditorTabs.js';
import { mountEditorSidebar } from '../components/EditorSidebar.js';
import { mountDraftDocument } from '../components/DraftDocument.js';
import type { DraftDocumentView } from '../components/DraftDocument.js';
import { mountChainDocument } from '../components/ChainDocument.js';
import type {
  ChainDocumentView,
  ChainDocumentViewState,
} from '../components/ChainDocument.js';
import { renderQuickActions } from '../components/QuickActions.js';
import { showAppendToChainDialog } from '../components/AppendToChainDialog.js';
import { showCloseTabDialog } from '../components/CloseTabDialog.js';
import { showImportTextDialog } from '../components/ImportTextDialog.js';
import { showImportTextFilesDialog } from '../components/ImportTextFilesDialog.js';
import { showImportTextQueueDialog } from '../components/ImportTextQueueDialog.js';
import { extensionForAudioMime } from '../components/audioRecorder.js';
import type { RecordedAudio } from '../components/audioRecorder.js';
import { readImageDimensions } from '../components/imageAttachmentInput.js';
import { releaseAttachmentUrl } from '../components/attachmentUrls.js';
import { snackbar } from '../components/Snackbar.js';
import { showConfirmDialog } from '../components/Dialog.js';
import { renderNavToggle } from '../components/NavToggle.js';
import { togglePinnedChain } from '../app/pinnedChains.js';
import { getAutoOpenBlankEditor } from '../app/autoOpenBlankEditor.js';
import { getAutoImportFiles } from '../app/autoImportFiles.js';
import {
  startFolderImportFromDataTransfer,
  startFolderImportFromFiles,
} from '../app/folderImportLauncher.js';
import { installUnloadGuard } from '../app/unloadGuard.js';
import { el } from '../dom.js';
import { showComposerModal } from './menus.js';
import type { AttachmentDTO, NoteDTO } from '@application/dto/index.js';
import {
  IMAGE_ATTACHMENT_MAX_BYTES,
  IMAGE_ATTACHMENT_MIME_TYPES,
} from '@shared/types/index.js';

type ActiveDocument =
  | { id: string; kind: 'draft'; view: DraftDocumentView }
  | { id: string; kind: 'chain'; view: ChainDocumentView };

let sessionInitialized = false;

export function initEditorSession(store: EditorStore = editorStore): void {
  if (sessionInitialized) return;
  sessionInitialized = true;

  installUnloadGuard({
    flush: () => store.flush(),
  });
}

function activeChainId(tab: EditorTab | null): string | null {
  if (!tab) return null;
  return tab.kind === 'chain' ? tab.chainId : tab.target?.chainId ?? null;
}

function openChainAction(chainId: string): void {
  void AppController.openChainInEditor(chainId);
}

function isEscapeHandledByChild(event: KeyboardEvent): boolean {
  return event.composedPath().some(
    (node) =>
      node instanceof Element &&
      node.matches('.tag-add__input, .content-type-menu, .editor-tab__rename-input')
  );
}

function isTextEditingTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable)
  );
}

export interface MountEditorViewOptions {
  createInitialDraft?: boolean;
}

export function mountEditorView(
  container: HTMLElement,
  store: EditorStore = editorStore,
  options: MountEditorViewOptions = {}
): () => void {
  if (options.createInitialDraft !== false) {
    store.ensureTab();
  }

  const root = el('section', 'editor-view');
  root.setAttribute('aria-label', 'Editor de texto');

  const overlay = el('div', 'editor-sidebar-overlay');
  overlay.id = 'editor-sidebar-overlay';
  overlay.hidden = true;

  let importingFile = false;

  const importFilesToChain = async (chainId: string, files: File[]): Promise<void> => {
    if (importingFile || files.length === 0) return;

    importingFile = true;
    try {
      const chainTitle =
        appState.get().chainSummaries.find((chain) => chain.id === chainId)?.displayTitle ??
        'Coleção';

      if (files.length === 1) {
        const prepared = await AppController.prepareTextImport(files[0]!);
        if (!prepared.ok) {
          snackbar.error(prepared.error);
          return;
        }

        if (getAutoImportFiles()) {
          const result = await AppController.importTextNote(
            chainId,
            prepared.data.content,
            prepared.data.sourceModifiedAt,
            {
              ...(prepared.data.contentHash
                ? { contentHash: prepared.data.contentHash }
                : {}),
              sourceFileName: prepared.data.fileName,
            }
          );
          if (!result.ok) snackbar.error(result.error);
          return;
        }

        await showImportTextDialog({
          chainTitle,
          fileName: prepared.data.fileName,
          byteSize: prepared.data.byteSize,
          ...(prepared.data.sourceModifiedAt
            ? { sourceModifiedAt: prepared.data.sourceModifiedAt }
            : {}),
          preview: prepared.data.preview,
          characterCount: prepared.data.characterCount,
          truncated: prepared.data.truncated,
          onConfirm: async (useSourceDate) => {
            const sourceCreatedAt = useSourceDate
              ? prepared.data.sourceModifiedAt
              : undefined;
            const result = prepared.data.contentHash
              ? await AppController.importTextNote(
                  chainId,
                  prepared.data.content,
                  sourceCreatedAt,
                  {
                    contentHash: prepared.data.contentHash,
                    sourceFileName: prepared.data.fileName,
                  }
                )
              : await AppController.importTextNote(
                  chainId,
                  prepared.data.content,
                  sourceCreatedAt
                );
            return result.ok ? { ok: true } : { ok: false, error: result.error };
          },
        });
        return;
      }

      const prepared = await AppController.prepareTextImportBatch(files);
      if (!prepared.ok) {
        snackbar.error(prepared.error);
        return;
      }

      const items = prepared.data.items;
      if (items) {
        if (getAutoImportFiles()) {
          await AppController.importTextFileQueue(chainId, items, true);
          return;
        }

        await showImportTextQueueDialog({
          chainTitle,
          items,
          run: (useSourceDates, onProgress) =>
            AppController.importTextFileQueue(
              chainId,
              items,
              useSourceDates,
              onProgress
            ),
        });
        return;
      }

      if (getAutoImportFiles()) {
        const result = await AppController.importTextNotes(
          chainId,
          prepared.data.valid,
          true
        );
        if (!result.ok) snackbar.error(result.error);
        return;
      }

      await showImportTextFilesDialog({
        chainTitle,
        valid: prepared.data.valid,
        rejected: prepared.data.rejected,
        totalBytes: prepared.data.totalBytes,
        onConfirm: async (useSourceDates) => {
          const result = await AppController.importTextNotes(
            chainId,
            prepared.data.valid,
            useSourceDates
          );
          return result.ok ? { ok: true } : { ok: false, error: result.error };
        },
      });
    } finally {
      importingFile = false;
    }
  };

  const sidebarView = mountEditorSidebar({
    onOpenChain: (chainId) => {
      focusNoteEditorOnNextChain = true;
      setSidebarOpen(false);
      void AppController.openChainInEditor(chainId, undefined, { preview: true });
    },
    onOpenChainPinned: (chainId) => {
      focusNoteEditorOnNextChain = true;
      setSidebarOpen(false);
      void AppController.openChainInEditor(chainId, undefined, { preview: false });
    },
    onNewChain: () => {
      setSidebarOpen(false);
      showComposerModal();
    },
    onFilter: (query) => {
      appState.set({ chainFilterQuery: query });
    },
    onTogglePin: (chainId) => {
      togglePinnedChain(chainId);
      requestAnimationFrame(() => {
        const item = [...document.querySelectorAll<HTMLElement>('.editor-sidebar .chain-item')]
          .find((element) => element.dataset['chainId'] === chainId);
        item?.querySelector<HTMLButtonElement>('.chain-item__pin')?.focus();
      });
    },
    onEnterBulkSelection: () => AppController.enterChainsBulkMode(),
    onExitBulkSelection: () => AppController.exitChainsBulkMode(),
    onToggleBulkSelection: (chainId) =>
      AppController.toggleChainSelection(chainId),
    onToggleAllChains: (visibleChainIds) =>
      AppController.toggleAllChainsBulkSelection(visibleChainIds),
    onArchiveSelectedChains: () => {
      void AppController.archiveSelectedChains();
    },
    onDeleteSelectedChains: () => {
      void AppController.deleteSelectedChains();
    },
    onImportFiles: (chainId, files) => {
      void importFilesToChain(chainId, files);
    },
    onImportFolderFiles: (files) => {
      void startFolderImportFromFiles(files);
    },
    onImportFolderDrop: (dataTransfer) => {
      void startFolderImportFromDataTransfer(dataTransfer);
    },
  });

  const main = el('div', 'editor-main');
  main.innerHTML = `
    <div class="editor-tabbar">
      <button class="btn-icon editor-tabbar__explorer" id="editor-explorer-toggle" type="button"
        aria-label="Abrir explorador de coleções" aria-controls="editor-sidebar" aria-expanded="false"
        title="Explorador de coleções">
        <span class="material-symbols-rounded" aria-hidden="true">menu_open</span>
      </button>
      <div class="editor-tabs" id="editor-tabs"></div>
      <button class="btn-icon editor-tabbar__new" id="editor-new-tab" type="button"
        aria-label="Novo documento" title="Novo documento">
        <span class="material-symbols-rounded" aria-hidden="true">add</span>
      </button>
    </div>
    <div class="editor-document-host" id="editor-document-host"></div>
  `;

  root.append(overlay, sidebarView.element, main);
  container.innerHTML = '';
  container.appendChild(root);

  const preventFileNavigation = (event: DragEvent): void => {
    if (Array.from(event.dataTransfer?.types ?? []).includes('Files')) {
      event.preventDefault();
    }
  };
  root.addEventListener('dragover', preventFileNavigation);
  root.addEventListener('drop', preventFileNavigation);

  const tabsElement = main.querySelector<HTMLElement>('#editor-tabs')!;
  const documentHost = main.querySelector<HTMLElement>('#editor-document-host')!;
  const newButton = main.querySelector<HTMLButtonElement>('#editor-new-tab')!;
  const explorerButton = main.querySelector<HTMLButtonElement>('#editor-explorer-toggle')!;
  const tabbar = main.querySelector<HTMLElement>('.editor-tabbar')!;
  tabbar.prepend(renderNavToggle());

  let activeDocument: ActiveDocument | null = null;
  const chainViewStates = new Map<string, ChainDocumentViewState>();
  let saving = false;
  let focusNoteEditorOnNextChain = false;

  const setSidebarOpen = (open: boolean): void => {
    root.classList.toggle('editor-view--sidebar-open', open);
    overlay.hidden = !open;
    explorerButton.setAttribute('aria-expanded', open ? 'true' : 'false');
    explorerButton.setAttribute(
      'aria-label',
      open ? 'Fechar explorador de coleções' : 'Abrir explorador de coleções'
    );
  };

  const setSaving = (id: string, value: boolean): void => {
    if (activeDocument?.id !== id) return;
    if (activeDocument.kind === 'draft') activeDocument.view.setSaving(value);
    else activeDocument.view.setSaving(value);
  };

  const destroyDocument = (): void => {
    if (activeDocument?.kind === 'chain') {
      chainViewStates.set(activeDocument.id, activeDocument.view.getViewState());
    }
    activeDocument?.view.destroy();
    activeDocument = null;
  };

  const renderEmptyDocument = (): void => {
    const empty = el('section', 'editor-empty-document');
    empty.id = 'editor-panel';
    empty.setAttribute('role', 'tabpanel');
    empty.innerHTML = `
      <span class="material-symbols-rounded editor-empty-document__icon" aria-hidden="true">edit_note</span>
      <p class="editor-empty-document__title">Nenhum documento aberto</p>
      <p class="editor-empty-document__body">Crie um rascunho ou abra uma coleção pela lateral.</p>
      <div class="editor-empty-document__actions">
        ${renderQuickActions({ documentId: 'editor-empty-action-document' })}
      </div>
    `;
    empty
      .querySelector<HTMLButtonElement>('#editor-empty-action-document')
      ?.addEventListener('click', createDraftTab);
    documentHost.replaceChildren(empty);
  };

  const createDraftTab = (): void => {
    store.createDraftTab();
    requestAnimationFrame(() => {
      if (activeDocument?.kind === 'draft') activeDocument.view.focus();
    });
  };

  const moveSelectedNotes = async (
    sourceChainId: string,
    noteIds: string[]
  ): Promise<boolean> => {
    const targets = appState
      .get()
      .chainSummaries.filter((chain) => chain.id !== sourceChainId);
    const choice = await showAppendToChainDialog({
      chains: targets,
      allowCreate: false,
      title: 'Mover notas',
      description: 'Escolha a coleção de destino das notas selecionadas.',
      confirmLabel: 'Mover',
    });
    if (!choice || choice.chainId === null) return false;
    return AppController.moveNotesToChain(
      sourceChainId,
      choice.chainId,
      noteIds
    );
  };

  const createDocument = (tab: EditorTab): void => {
    destroyDocument();

    if (tab.kind === 'draft') {
      const view = mountDraftDocument(tab as DraftTab, {
        onInput: (value) => {
          store.updateDraftContent(tab.id, value);
          const updated = store.getTab(tab.id);
          if (updated) updateTabDirtyState(tabsElement, updated);
        },
        onContentTypeChange: (contentType) => {
          store.updateDraftContentType(tab.id, contentType);
          const updated = store.getTab(tab.id);
          if (updated) updateTabDirtyState(tabsElement, updated);
        },
      });
      activeDocument = { id: tab.id, kind: 'draft', view };
      documentHost.replaceChildren(view.element);
      return;
    }

    const view = mountChainDocument(tab as ChainTab, {
      initialEditorMode: getAutoOpenBlankEditor() ? 'blank' : 'none',
      onNoteInput: (noteTabId, value) => {
        store.updateChainNoteTab(tab.id, noteTabId, value);
        const updated = store.getTab(tab.id);
        if (updated) updateTabDirtyState(tabsElement, updated);
      },
      onContentTypeChange: (noteTabId, contentType) => {
        store.updateChainNoteContentType(tab.id, noteTabId, contentType);
      },
      onSaveNote: (noteTabId, options = {}) => {
        void (async () => {
          const noteTab = store.getChainNoteTab(tab.id, noteTabId);
          const closeEditor = options.closeEditor ?? !noteTab?.editingNoteId;
          const saved = await saveChainNoteTab(tab.id, noteTabId);
          if (saved && closeEditor) {
            store.setChainComposerCollapsed(tab.id, true);
          }
        })();
      },
        onEditNote: (noteId, options = {}) => {
          const current = store.getTab(tab.id);
          if (!current || current.kind !== 'chain') return;
          const note = current.notes.find((item) => item.id === noteId);
          if (!note) return;
          store.openChainNoteEditTab(tab.id, note, options);
          if (options.focus !== false) focusChainNoteEditor(tab.id);
        },
        onAddNoteImages: (noteId, files) => {
          if (files.length > 0) {
            void addImagesToNote(tab.chainId, noteId, files);
          }
        },
        onSaveNoteAudio: (noteId, recorded) =>
          saveNoteAudio(tab.chainId, noteId, recorded),
        onDeleteNote: (noteId) => {
          void AppController.deleteNote(tab.chainId, noteId);
        },
        onDeleteSelected: (noteIds) =>
          AppController.deleteNotes(tab.chainId, noteIds),
        onMoveSelected: (noteIds) =>
          moveSelectedNotes(tab.chainId, noteIds),
        onMoveNote: (noteId) => moveSelectedNotes(tab.chainId, [noteId]),
        onAddChainImages: (files) => {
          if (files.length > 0) {
            void addChainEndImages(tab.id, tab.chainId, files);
          }
        },
        onSaveChainAudio: (recorded) =>
          saveChainAudio(tab.id, tab.chainId, recorded),
        onPasteText: () => {
          void pasteTextFromClipboard(tab.id, tab.chainId);
        },
        onDeleteNoteAttachment: (_noteId, attachment) => {
          void deleteAttachmentFromNote(tab.chainId, attachment);
        },
        onAddNoteTag: (noteId, tagName) =>
          AppController.assignNoteTag(tab.chainId, noteId, tagName),
        onRemoveNoteTag: (noteId, tag) => {
          void AppController.removeNoteTag(tab.chainId, noteId, tag.id);
        },
        onAcceptNoteTagSuggestion: (chainId, noteId, suggestion) =>
          AppController.acceptNoteTagSuggestion(chainId, noteId, suggestion),
        onDismissNoteTagSuggestion: (noteId, suggestion) =>
          AppController.dismissNoteTagSuggestion(noteId, suggestion),
        onRequestNoteTagSuggestions: (chainId, noteId) =>
          AppController.requestTagSuggestionsForNote(chainId, noteId),
        onCreateNote: () => {
        createChainNoteTab(tab.id);
      },
      onSelectNote: (noteTabId) => {
        if (store.selectChainNoteTab(tab.id, noteTabId)) {
          focusEditorTab(noteTabId);
        }
      },
      onCloseNote: (noteTabId) => {
        void requestCloseChainNoteTab(tab.id, noteTabId);
      },
      onRenameNote: (noteTabId, fileName) => {
        const current = store.getTab(tab.id);
        const noteTab =
          current?.kind === 'chain'
            ? current.noteTabs.find((item) => item.id === noteTabId)
            : undefined;
        if (!noteTab?.editingNoteId) return;
        void AppController.renameNoteFile(tab.chainId, noteTab.editingNoteId, fileName);
      },
      onNewDocument: (options = {}) => {
        const current = store.getTab(tab.id);
        if (!current || current.kind !== 'chain') return;
        if (options.fromPreview) {
          store.setChainComposerCollapsed(tab.id, false);
          store.createChainNoteTab(tab.id);
          focusChainNoteEditor(tab.id);
          return;
        }
        if (!current.composerCollapsed) {
          store.setChainComposerCollapsed(tab.id, true);
          return;
        }
        store.setChainComposerCollapsed(tab.id, false);
        store.ensureChainNoteTab(tab.id);
        focusChainNoteEditor(tab.id);
      },
      onCollapseComposer: () => {
        store.setChainComposerCollapsed(tab.id, true);
      },
      onExpandComposer: () => {
        const current = store.getTab(tab.id);
        if (!current || current.kind !== 'chain') return;
        if (!current.composerCollapsed) {
          // já expandido: apenas foca
          focusChainNoteEditor(tab.id);
          return;
        }
        store.setChainComposerCollapsed(tab.id, false);
        store.ensureChainNoteTab(tab.id);
        focusChainNoteEditor(tab.id);
      },
      onSetComposerCollapsed: (collapsed) => {
        store.setChainComposerCollapsed(tab.id, collapsed);
      },
      onImportFiles: (files) => {
        void importFilesToChain(tab.chainId, files);
      },
      onImportFolderDrop: (dataTransfer) => {
        void startFolderImportFromDataTransfer(dataTransfer);
      },
      onRename: () => {
        beginTabRename(tabsElement, tab.id);
      },
    });
    activeDocument = { id: tab.id, kind: 'chain', view };
    documentHost.replaceChildren(view.element);

    const viewState = chainViewStates.get(tab.id);
    if (viewState) view.restoreViewState(viewState);

    if (tab.status === 'idle') {
      void AppController.loadEditorChainTab(tab.id, tab.chainId);
    }
  };

  const closeTab = (id: string): void => {
    chainViewStates.delete(id);
    store.closeTab(id);
    const active = store.getActiveTab();
    if (active) {
      focusEditorTab(active.id);
    } else {
      newButton.focus();
    }
  };

  const focusChainNoteEditor = (chainTabId: string): void => {
    requestAnimationFrame(() => {
      if (activeDocument?.id === chainTabId && activeDocument.kind === 'chain') {
        activeDocument.view.focusNoteEditor();
      }
    });
  };

  const revealChainNote = (chainTabId: string, noteId: string): void => {
    requestAnimationFrame(() => {
      if (activeDocument?.id === chainTabId && activeDocument.kind === 'chain') {
        activeDocument.view.revealNote(noteId);
      }
    });
  };

  const notifyNewChainNote = (
    chainTabId: string,
    noteId: string,
    message: string
  ): void => {
    snackbar.show({
      message,
      duration: 6000,
      action: {
        label: 'Clique aqui',
        onClick: () => revealChainNote(chainTabId, noteId),
      },
    });
  };

  const createChainNoteTab = (chainTabId: string): void => {
    if (!store.createChainNoteTab(chainTabId)) return;
    focusChainNoteEditor(chainTabId);
  };

  const addImagesToNote = async (
    chainId: string,
    noteId: string,
    files: File[]
  ): Promise<void> => {
    let added = 0;
    for (const file of files) {
      if (!(IMAGE_ATTACHMENT_MIME_TYPES as readonly string[]).includes(file.type)) {
        snackbar.error('Formato de imagem não suportado.');
        continue;
      }
      if (file.size > IMAGE_ATTACHMENT_MAX_BYTES) {
        snackbar.error('A imagem excede o limite de 3 MB.');
        continue;
      }
      const dimensions = await readImageDimensions(file);
      const result = await AppController.addNoteAttachment({
        chainId,
        noteId,
        kind: 'image',
        fileName: file.name,
        mimeType: file.type,
        blob: file,
        altText: file.name,
        ...dimensions,
      });
      if (result.ok) {
        added += 1;
      }
    }

    if (added > 0) {
      snackbar.success(added === 1 ? 'Imagem anexada.' : `${added} imagens anexadas.`);
    }
  };

  const addChainEndImages = async (
    chainTabId: string,
    chainId: string,
    files: File[]
  ): Promise<void> => {
    let added = 0;
    let lastNoteId: string | null = null;
    for (const file of files) {
      if (!(IMAGE_ATTACHMENT_MIME_TYPES as readonly string[]).includes(file.type)) {
        snackbar.error('Formato de imagem não suportado.');
        continue;
      }
      if (file.size > IMAGE_ATTACHMENT_MAX_BYTES) {
        snackbar.error('A imagem excede o limite de 3 MB.');
        continue;
      }
      const dimensions = await readImageDimensions(file);
      const result = await AppController.appendAttachmentNote({
        chainId,
        kind: 'image',
        fileName: file.name,
        mimeType: file.type,
        blob: file,
        altText: file.name,
        ...dimensions,
      });
      if (result.ok) {
        added += 1;
        if (result.note?.id) lastNoteId = result.note.id;
      }
    }

    if (added > 0) {
      const message =
        added === 1
          ? 'Imagem adicionada em uma nova nota.'
          : `${added} imagens adicionadas em novas notas.`;
      if (lastNoteId) {
        revealChainNote(chainTabId, lastNoteId);
        notifyNewChainNote(chainTabId, lastNoteId, message);
      } else {
        snackbar.success(message);
      }
    }
  };

  const saveChainAudio = async (
    chainTabId: string,
    chainId: string,
    recorded: RecordedAudio
  ): Promise<boolean> => {
    const result = await AppController.appendAttachmentNote({
      chainId,
      kind: 'audio',
      fileName: `audio-${Date.now()}.${extensionForAudioMime(recorded.mimeType)}`,
      mimeType: recorded.mimeType,
      blob: recorded.blob,
      duration: recorded.duration,
    });
    if (result.ok) {
      if (result.note?.id) {
        revealChainNote(chainTabId, result.note.id);
        notifyNewChainNote(
          chainTabId,
          result.note.id,
          'Áudio adicionado em uma nova nota.'
        );
      } else {
        snackbar.success('Áudio adicionado em uma nova nota.');
      }
    }
    return result.ok;
  };

  const saveNoteAudio = async (
    chainId: string,
    noteId: string,
    recorded: RecordedAudio
  ): Promise<boolean> => {
    const result = await AppController.addNoteAttachment({
      chainId,
      noteId,
      kind: 'audio',
      fileName: `audio-${Date.now()}.${extensionForAudioMime(recorded.mimeType)}`,
      mimeType: recorded.mimeType,
      blob: recorded.blob,
      duration: recorded.duration,
    });
    if (result.ok) snackbar.success('Áudio anexado.');
    return result.ok;
  };

  const deleteAttachmentFromNote = async (
    chainId: string,
    attachment: AttachmentDTO
  ): Promise<void> => {
    const confirmed = await showConfirmDialog({
      title: 'Excluir anexo?',
      body: attachment.fileName,
      icon: 'delete',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!confirmed) return;
    const deleted = await AppController.deleteNoteAttachment(chainId, attachment.id);
    if (deleted) releaseAttachmentUrl(attachment.id);
  };

  const removeChainNoteTabAndEnsure = (chainTabId: string, noteTabId: string): void => {
    store.removeChainNoteTab(chainTabId, noteTabId);

    const chainTab = store.getTab(chainTabId);
    if (chainTab?.kind === 'chain' && chainTab.noteTabs.length === 0) {
      store.setChainComposerCollapsed(chainTabId, true);
    } else {
      store.ensureChainNoteTab(chainTabId);
    }

    focusChainNoteEditor(chainTabId);
  };

  const appendChainNoteTab = async (
    chainTabId: string,
    noteTabId: string,
    close = true
  ): Promise<NoteDTO | null> => {
    const chainTab = store.getTab(chainTabId);
    if (!chainTab || chainTab.kind !== 'chain') return null;

    const noteTab = store.getChainNoteTab(chainTabId, noteTabId);
    if (!noteTab || !noteTab.content.trim()) return null;

    const contentType = contentTypeOf(noteTab);
    const result =
      contentType === 'text'
        ? await AppController.appendToEditorChainTab(
            chainTab.chainId,
            noteTab.content
          )
        : await AppController.appendToEditorChainTab(
            chainTab.chainId,
            noteTab.content,
            contentType
          );
    if (!result.ok) return null;

    store.appendNoteToChainTab(chainTabId, result.note);
    if (close) {
      store.removeChainNoteTab(chainTabId, noteTabId);
      store.ensureChainNoteTab(chainTabId);
    } else {
      store.markChainNoteTabSaved(chainTabId, noteTabId, result.note);
    }
    revealChainNote(chainTabId, result.note.id);
    return result.note;
  };

  const pasteTextFromClipboard = async (
    chainTabId: string,
    chainId: string
  ): Promise<void> => {
    let clipboardText: string;
    try {
      if (!navigator.clipboard?.readText) {
        snackbar.show({
          message: 'Área de transferência indisponível neste navegador.',
        });
        return;
      }
      clipboardText = await navigator.clipboard.readText();
    } catch {
      snackbar.error('Não foi possível ler a área de transferência.');
      return;
    }

    const content = clipboardText.trim();
    if (!content) {
      snackbar.show({ message: 'A área de transferência não contém texto.' });
      return;
    }

    const result = await AppController.appendToEditorChainTab(chainId, content);
    if (!result.ok) return;

    store.appendNoteToChainTab(chainTabId, result.note);
    revealChainNote(chainTabId, result.note.id);
    notifyNewChainNote(
      chainTabId,
      result.note.id,
      'Texto colado como nova nota.'
    );
  };

  const updateChainNoteEditTab = async (
    chainTab: ChainTab,
    noteTab: ChainNoteTab,
    close = true
  ): Promise<boolean> => {
    if (!noteTab.editingNoteId) return false;

    const updated = await AppController.updateNoteContent(
      chainTab.chainId,
      noteTab.editingNoteId,
      noteTab.content,
      contentTypeOf(noteTab)
    );
    if (!updated) return false;

    const editedNoteId = noteTab.editingNoteId;

    if (close) {
      store.removeChainNoteTab(chainTab.id, noteTab.id);
      store.ensureChainNoteTab(chainTab.id);
    } else {
      const current = store.getTab(chainTab.id);
      const savedNote =
        current?.kind === 'chain'
          ? current.notes.find((note) => note.id === noteTab.editingNoteId)
          : undefined;
      if (savedNote) {
        store.markChainNoteTabSaved(chainTab.id, noteTab.id, savedNote);
      }
    }

    revealChainNote(chainTab.id, editedNoteId);
    return true;
  };

  const saveChainNoteTab = async (
    chainTabId: string,
    noteTabId: string,
    options: { close?: boolean } = {}
  ): Promise<boolean> => {
    if (saving) return false;
    const close = options.close !== false;

    const chainTab = store.getTab(chainTabId);
    if (!chainTab || chainTab.kind !== 'chain') return false;

    const noteTab = store.getChainNoteTab(chainTabId, noteTabId);
    if (!noteTab) return false;

    if (!noteTab.content.trim()) {
      focusChainNoteEditor(chainTabId);
      return false;
    }

    saving = true;
    setSaving(chainTabId, true);

    try {
      if (noteTab.editingNoteId) {
        return await updateChainNoteEditTab(chainTab, noteTab, close);
      }

      const appendedNote = await appendChainNoteTab(chainTabId, noteTabId, close);
      if (appendedNote) {
        notifyNewChainNote(
          chainTabId,
          appendedNote.id,
          'Nota adicionada à coleção.'
        );
      }
      return appendedNote !== null;
    } finally {
      saving = false;
      setSaving(chainTabId, false);
      focusChainNoteEditor(chainTabId);
    }
  };

  const saveAllChainNoteTabs = async (chainTabId: string): Promise<boolean> => {
    if (saving) return false;

    const chainTab = store.getTab(chainTabId);
    if (!chainTab || chainTab.kind !== 'chain') return false;

    const noteTabIds = chainTab.noteTabs
      .filter(isChainNoteTabDirty)
      .map((noteTab) => noteTab.id);

    if (noteTabIds.length === 0) return true;

    saving = true;
    setSaving(chainTabId, true);

    try {
      let appended = 0;
      let lastAppendedNoteId: string | null = null;

      for (const noteTabId of noteTabIds) {
        const current = store.getChainNoteTab(chainTabId, noteTabId);
        if (!current || !current.content.trim()) return false;

        if (current.editingNoteId) {
          const saved = await updateChainNoteEditTab(chainTab, current);
          if (!saved) return false;
          continue;
        }

        const note = await appendChainNoteTab(chainTabId, noteTabId);
        if (!note) return false;
        appended += 1;
        lastAppendedNoteId = note.id;
      }

      if (appended > 0 && lastAppendedNoteId) {
        notifyNewChainNote(
          chainTabId,
          lastAppendedNoteId,
          appended === 1
            ? 'Nota adicionada à coleção.'
            : 'Notas adicionadas à coleção.'
        );
      }
      return true;
    } finally {
      saving = false;
      setSaving(chainTabId, false);
      focusChainNoteEditor(chainTabId);
    }
  };

  const requestCloseChainNoteTab = async (
    chainTabId: string,
    noteTabId: string
  ): Promise<void> => {
    const noteTab = store.getChainNoteTab(chainTabId, noteTabId);
    if (!noteTab) return;

    if (!isChainNoteTabDirty(noteTab)) {
      removeChainNoteTabAndEnsure(chainTabId, noteTabId);
      return;
    }

    const title = deriveEditorTitle(noteTab.content);
    const choice = await showCloseTabDialog(
      noteTab.editingNoteId
        ? title === 'Sem título'
          ? 'Nota em edição'
          : title
        : title === 'Sem título'
          ? 'Novo documento'
          : title
    );
    if (choice === 'cancel') return;
    if (choice === 'discard') {
      removeChainNoteTabAndEnsure(chainTabId, noteTabId);
      return;
    }

    await saveChainNoteTab(chainTabId, noteTabId);
  };

  const saveTab = async (id: string): Promise<boolean> => {
    if (saving) return false;

    const tab = store.getTab(id);
    if (!tab) return false;

    if (tab.kind !== 'draft' || !tab.content.trim()) {
      if (activeDocument?.id === id && activeDocument.kind === 'draft') {
        activeDocument.view.focus();
      }
      return false;
    }

    saving = true;
    setSaving(id, true);

    try {
      const content = tab.content;
      const contentType = contentTypeOf(tab);

      if (tab.target) {
        const result = await AppController.updateEditorNote(
          tab.target,
          content,
          contentType
        );
        if (!result.ok) return false;

        store.markDraftSaved(id, result.target, content);
        snackbar.success('Documento salvo.', {
          label: 'Abrir coleção',
          onClick: () => openChainAction(result.target.chainId),
        });
        return true;
      }

      const choice = await showAppendToChainDialog({
        chains: appState.get().chainSummaries,
      });
      if (!choice) return false;

      const result = choice.chainId === null
        ? await AppController.createChainWithNote(
            choice.createTitle,
            content,
            contentType
          )
        : contentType === 'text'
          ? await AppController.saveEditorToChain(choice.chainId, content)
          : await AppController.saveEditorToChain(
              choice.chainId,
              content,
              contentType
            );
      if (!result.ok) return false;

      store.markDraftSaved(id, result.target, content);
      snackbar.success(
        choice.chainId === null
          ? 'Coleção criada e nota adicionada.'
          : 'Nota adicionada à coleção.',
        {
          label: 'Abrir coleção',
          onClick: () => openChainAction(result.target.chainId),
        }
      );
      return true;
    } finally {
      saving = false;
      setSaving(id, false);
    }
  };

  const requestCloseTab = async (id: string): Promise<void> => {
    const tab = store.getTab(id);
    if (!tab) return;

    if (!isEditorTabDirty(tab)) {
      closeTab(id);
      return;
    }

    const choice = await showCloseTabDialog(tab.title);
    if (choice === 'cancel') return;
    if (choice === 'discard') {
      closeTab(id);
      return;
    }

    const saved = tab.kind === 'chain'
      ? await saveAllChainNoteTabs(id)
      : await saveTab(id);
    if (!saved) return;

    const latest = store.getTab(id);
    if (latest && isEditorTabDirty(latest)) {
      snackbar.show({
        message: 'O documento tem novas alterações não salvas.',
      });
      return;
    }

    closeTab(id);
  };

  const applyEditorFocusRequest = (): void => {
    const request = appState.get().editorFocusRequest;
    if (!request) return;

    const active = store.getActiveTab();
    if (!active || active.kind !== 'chain' || active.composerCollapsed) return;

    const noteTab = store.getActiveChainNoteTab(active.id);
    if (!noteTab || noteTab.editingNoteId !== request.noteId) return;
    if (!activeDocument || activeDocument.kind !== 'chain') return;
    if (activeDocument.id !== active.id) return;

    const documentView = activeDocument.view;
    appState.set({ editorFocusRequest: null });
    requestAnimationFrame(() => {
      const current = store.getActiveTab();
      if (!current || current.id !== active.id) return;
      documentView.focusSearchMatch(request.query);
    });
  };

  const applyEditorPreviewRequest = (): void => {
    const request = appState.get().editorPreviewRequest;
    if (!request) return;

    const active = store.getActiveTab();
    if (!active || active.kind !== 'chain') return;
    if (!activeDocument || activeDocument.kind !== 'chain') return;
    if (activeDocument.id !== active.id) return;

    const documentView = activeDocument.view;
    appState.set({ editorPreviewRequest: null });
    requestAnimationFrame(() => {
      const current = store.getActiveTab();
      if (!current || current.id !== active.id) return;
      documentView.previewNote(request.noteId, request.query);
    });
  };

  const renderSnapshot = (): void => {
    const snapshot = store.getTabsSnapshot();
    const openTabIds = new Set(snapshot.tabs.map((tab) => tab.id));
    for (const tabId of chainViewStates.keys()) {
      if (!openTabIds.has(tabId)) chainViewStates.delete(tabId);
    }

    renderEditorTabs(tabsElement, snapshot, {
      onSelect: (id) => {
        const previousId = store.getActiveTab()?.id ?? null;
        if (store.selectTab(id)) {
          const tab = store.getTab(id);
          if (tab?.kind === 'chain' && previousId !== id) {
            store.setChainComposerCollapsed(tab.id, true);
          }
          focusEditorTab(id);
          if (tab?.kind === 'chain' && tab.status === 'idle') {
            void AppController.loadEditorChainTab(tab.id, tab.chainId);
          }
        }
      },
      onClose: (id) => {
        void requestCloseTab(id);
      },
      onCreate: createDraftTab,
      onRename: (id, title) => {
        const tab = store.getTab(id);
        if (tab?.kind === 'chain') {
          void AppController.updateChainTitle(tab.chainId, title);
        }
      },
    });

    const active = store.getActiveTabForRender();

    if (!active) {
      destroyDocument();
      renderEmptyDocument();
      sidebarView.update(appState.get(), null);
      return;
    }

    if (!activeDocument || activeDocument.id !== active.id || activeDocument.kind !== active.kind) {
      createDocument(active);
    } else if (active.kind === 'draft' && activeDocument.kind === 'draft') {
      activeDocument.view.update(active);
    } else if (active.kind === 'chain' && activeDocument.kind === 'chain') {
      activeDocument.view.update(active);
    }

    const currentDocument = activeDocument;
    if (
      focusNoteEditorOnNextChain &&
      active.kind === 'chain' &&
      currentDocument?.kind === 'chain'
    ) {
      focusNoteEditorOnNextChain = false;
      requestAnimationFrame(() => {
        currentDocument.view.focusNoteEditor();
      });
    }

    sidebarView.update(appState.get(), activeChainId(active));
    applyEditorFocusRequest();
    applyEditorPreviewRequest();
  };

  newButton.addEventListener('click', createDraftTab);
  tabbar.addEventListener('dblclick', (event) => {
    if (event.target !== tabbar) return;
    createDraftTab();
  });
  explorerButton.addEventListener('click', () => {
    setSidebarOpen(!root.classList.contains('editor-view--sidebar-open'));
  });
  overlay.addEventListener('click', () => setSidebarOpen(false));

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) return;
    if (appState.get().view !== 'editor') return;

    const shortcutKey = event.key.toLowerCase();
    if (
      shortcutKey === 'n' &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !event.shiftKey &&
      !event.isComposing &&
      !event.repeat &&
      !isTextEditingTarget(event.target) &&
      !document.querySelector('.dialog-backdrop')
    ) {
      const active = store.getActiveTab();
      if (active?.kind === 'chain') {
        event.preventDefault();
        const documentAction = document.querySelector<HTMLButtonElement>(
          '#chain-action-document'
        );
        if (documentAction) {
          documentAction.click();
          return;
        }

        store.setChainComposerCollapsed(active.id, false);
        if (!store.ensureChainNoteTab(active.id)) return;
        focusChainNoteEditor(active.id);
        return;
      }
    }

    if (event.key === 'Escape') {
      if (document.querySelector('.dialog-backdrop, .content-type-menu')) return;
      if (appState.get().drawerOpen) return;
      if (isEscapeHandledByChild(event)) return;

      if (root.classList.contains('editor-view--sidebar-open')) {
        event.preventDefault();
        setSidebarOpen(false);
        return;
      }

      const active = store.getActiveTab();
      if (!active || active.kind !== 'chain' || active.composerCollapsed) return;

      event.preventDefault();
      store.setChainComposerCollapsed(active.id, true);
      return;
    }

    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;

    if (event.key === 'Enter') {
      if (document.querySelector('.dialog-backdrop')) return;
      const active = store.getActiveTab();
      if (active?.kind !== 'chain') return;

      const noteTab = store.getActiveChainNoteTab(active.id);
      if (!noteTab) {
        store.ensureChainNoteTab(active.id);
        focusChainNoteEditor(active.id);
        return;
      }

      event.preventDefault();
      void (async () => {
        const saved = await saveChainNoteTab(active.id, noteTab.id, { close: true });
        if (saved) store.setChainComposerCollapsed(active.id, true);
      })();
      return;
    }

    if (event.key.toLowerCase() !== 's') return;

    event.preventDefault();
    if (document.querySelector('.dialog-backdrop')) return;

    const active = store.getActiveTab();
    if (!active) {
      createDraftTab();
      return;
    }

    if (active.kind === 'chain') {
      const noteTab = store.getActiveChainNoteTab(active.id);
      if (!noteTab) {
        store.ensureChainNoteTab(active.id);
        focusChainNoteEditor(active.id);
        return;
      }
      void saveChainNoteTab(active.id, noteTab.id, { close: false });
      return;
    }

    void saveTab(active.id);
  };

  document.addEventListener('keydown', onKeyDown);

  let previousTagSuggestionsEnabled = appState.get().tagSuggestionsEnabled;
  let previousAutoAssignTagsEnabled = appState.get().autoAssignTagsEnabled;
  const unsubscribeStore = store.subscribe(renderSnapshot);
  const unsubscribeApp = appState.subscribe((state) => {
    const suggestionsEnabledNow =
      !previousTagSuggestionsEnabled && state.tagSuggestionsEnabled;
    const autoAssignEnabledNow =
      !previousAutoAssignTagsEnabled &&
      state.autoAssignTagsEnabled &&
      state.tagSuggestionsEnabled;
    previousTagSuggestionsEnabled = state.tagSuggestionsEnabled;
    previousAutoAssignTagsEnabled = state.autoAssignTagsEnabled;

    const active = store.getActiveTab();
    sidebarView.update(state, activeChainId(active));
    if (activeDocument?.kind === 'chain' && active?.kind === 'chain') {
      activeDocument.view.update(active);
    }
    if (
      (suggestionsEnabledNow || autoAssignEnabledNow) &&
      activeDocument?.kind === 'chain'
    ) {
      activeDocument.view.requestVisibleTagSuggestions();
    }
    applyEditorFocusRequest();
    applyEditorPreviewRequest();
  });

  renderSnapshot();

  for (const tab of store.getSnapshot().tabs) {
    if (tab.kind === 'chain' && tab.status === 'idle') {
      void AppController.loadEditorChainTab(tab.id, tab.chainId);
    }
  }

  return () => {
    unsubscribeStore();
    unsubscribeApp();
    document.removeEventListener('keydown', onKeyDown);
    destroyDocument();
    root.remove();
  };
}
