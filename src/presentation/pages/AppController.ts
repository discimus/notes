import { appState } from '../state/AppState.js';
import type { AppView, TimelineFilters } from '../state/AppState.js';
import { editorStore } from '../state/EditorStore.js';
import type { EditorTarget } from '../state/EditorStore.js';
import { snackbar } from '../components/Snackbar.js';
import { showConfirmDialog } from '../components/Dialog.js';
import { showExampleScenarioDialog } from '../components/OnboardingDialog.js';
import { offerExampleScenarioIfNeeded } from '../app/onboarding.js';
import {
  hasCachedAttachmentPlaybackUrl,
  registerAttachmentPlaybackUrl,
  releaseAttachmentPlaybackUrl,
} from '../components/attachmentPlaybackCache.js';
import { DraftStore } from '../state/DraftStore.js';
import { pushNavigation } from '../app/navigation.js';
import { getSettings } from '../app/settings.js';
import { getAutoOpenBlankEditor } from '../app/autoOpenBlankEditor.js';
import {
  planTextImportBatch as planTextFileBatch,
  prepareTextImport as prepareTextFile,
  type PreparedTextImport,
  type PreparedTextImportBatch,
  type TextImportItem,
} from '../app/textFileImport.js';
import {
  processTextImportQueue,
  type TextImportQueueResult,
  type TextImportQueueSnapshot,
} from '../app/textImportQueue.js';
import {
  STORAGE_PERSIST_THRESHOLD_BYTES,
  isQuotaExceededError,
  requestPersistentStorage,
  storageErrorMessage,
} from '../app/storageQuota.js';
import type {
  AddNoteAttachmentCommand,
  AppendAttachmentNoteCommand,
  AssignedDomainTag,
  AttachmentDTO,
  ChainDetailDTO,
  DomainTagTarget,
  NoteContentType,
  NoteDTO,
  NoteTagSuggestionDTO,
  TagDTO,
} from '@application/dto/index.js';
import { TagSuggestionService } from '@application/tagSuggestions/TagSuggestionService.js';
import { selectAutoAssignSuggestions } from '@application/tagSuggestions/autoAssign.js';
import { LocalTagSuggestionCache } from '@infrastructure/persistence/LocalTagSuggestionCache.js';
import { LocalTagSuggestionDecisions } from '@infrastructure/persistence/LocalTagSuggestionDecisions.js';
import { LocalTagFeedbackStore } from '@infrastructure/persistence/LocalTagFeedbackStore.js';
import type { ISODateString } from '@shared/types/index.js';
import { beginPendingOperation } from '@shared/utilities/index.js';

import {
  CreateChain,
  CreateChainWithHeader,
  CreateChainWithNote,
  AppendNoteToChain,
  UpdateNoteContent,
  RenameNoteFile,
  DeleteNote,
  MoveNotesToChain,
  UpdateChainTitle,
  AssignTagToChain,
  RemoveTagFromChain,
  AssignTagToNote,
  AssignTagToNotes,
  AssignDomainTagsToNotes,
  BackfillDomainTags,
  RemoveTagFromNote,
  GetChainDetails,
  SearchNotesPage,
  GetTimelinePage,
  ImportTextNotes,
  ImportTextFile,
  ImportTextFolder,
  ArchiveChain,
  RestoreChain,
  DeleteChain,
  RestoreFromTrash,
  MoveArchivedToTrash,
  RestoreArchivedFromTrash,
  GetAllTags,
  GetStandardTags,
  RenameTag,
  DeleteTag,
  AddNoteAttachment,
  AppendAttachmentNote,
  DeleteNoteAttachment,
  GetAttachmentBlob,
  LoadExampleScenario,
} from '@application/use-cases/index.js';

import { IdbChainRepository } from '@infrastructure/repositories/IdbChainRepository.js';
import { IdbTagRepository } from '@infrastructure/repositories/IdbTagRepository.js';
import { IdbAttachmentRepository } from '@infrastructure/repositories/IdbAttachmentRepository.js';

const chainRepo = new IdbChainRepository();
const tagRepo = new IdbTagRepository();
const attachmentRepo = new IdbAttachmentRepository();
const tagSuggestionService = new TagSuggestionService(
  new LocalTagSuggestionCache(),
  undefined,
  new LocalTagSuggestionDecisions(),
  new LocalTagFeedbackStore()
);

// Use cases
const createEmptyChain = new CreateChain(chainRepo);
const createChainWithHeader = new CreateChainWithHeader(chainRepo, tagRepo);
const createChainWithNoteUseCase = new CreateChainWithNote(chainRepo);
const appendNote = new AppendNoteToChain(chainRepo);
const updateNote = new UpdateNoteContent(chainRepo, tagRepo);
const renameNoteFileUseCase = new RenameNoteFile(chainRepo);
const deleteNoteUseCase = new DeleteNote(chainRepo, tagRepo, attachmentRepo);
const moveNotesUseCase = new MoveNotesToChain(chainRepo, tagRepo, attachmentRepo);
const updateTitle = new UpdateChainTitle(chainRepo);
const assignTag = new AssignTagToChain(chainRepo, tagRepo);
const removeTag = new RemoveTagFromChain(chainRepo, tagRepo);
const assignNoteTag = new AssignTagToNote(chainRepo, tagRepo);
const assignNotesTag = new AssignTagToNotes(chainRepo, tagRepo);
const assignDomainTags = new AssignDomainTagsToNotes(chainRepo, tagRepo);
const backfillDomainTags = new BackfillDomainTags(chainRepo, tagRepo);
const removeNoteTag = new RemoveTagFromNote(chainRepo, tagRepo);
const getChainDetails = new GetChainDetails(chainRepo, tagRepo, attachmentRepo);
const searchNotesPage = new SearchNotesPage(chainRepo, tagRepo);
const getTimelinePage = new GetTimelinePage(chainRepo, tagRepo);
let searchRequestId = 0;
const importTextFileUseCase = new ImportTextFile(chainRepo);
const importTextNotesUseCase = new ImportTextNotes(chainRepo);
const importTextFolderUseCase = new ImportTextFolder(chainRepo);
const archiveChain = new ArchiveChain(chainRepo);
const restoreChain = new RestoreChain(chainRepo);
const deleteChain = new DeleteChain(chainRepo);
const restoreFromTrash = new RestoreFromTrash(chainRepo);
const moveArchivedToTrash = new MoveArchivedToTrash(chainRepo);
const restoreArchivedFromTrash = new RestoreArchivedFromTrash(chainRepo);
const getAllTags = new GetAllTags(tagRepo);
const getStandardTags = new GetStandardTags();
const renameTag = new RenameTag(tagRepo);
const deleteTag = new DeleteTag(tagRepo);
const addNoteAttachmentUseCase = new AddNoteAttachment(chainRepo, attachmentRepo);
const appendAttachmentNoteUseCase = new AppendAttachmentNote(chainRepo, attachmentRepo);
const deleteNoteAttachmentUseCase = new DeleteNoteAttachment(attachmentRepo);
const getAttachmentBlobUseCase = new GetAttachmentBlob(attachmentRepo);
const loadExampleScenario = new LoadExampleScenario(chainRepo, tagRepo);

async function preloadAudioAttachments(detail: ChainDetailDTO): Promise<void> {
  const audios = detail.notes.flatMap((note) =>
    (note.attachments ?? []).filter((attachment) => attachment.kind === 'audio')
  );

  await Promise.all(
    audios.map(async (attachment) => {
      if (hasCachedAttachmentPlaybackUrl(attachment.id)) return;
      try {
        const blob = await getAttachmentBlobUseCase.execute(attachment.id);
        if (blob) {
          registerAttachmentPlaybackUrl(attachment.id, blob, attachment.mimeType);
        }
      } catch {
        return;
      }
    })
  );
}

export interface EditorSaveSuccess {
  ok: true;
  target: EditorTarget;
  chainTitle: string;
  note: NoteDTO;
}

export interface EditorSaveFailure {
  ok: false;
  error: string;
}

export type EditorSaveResult = EditorSaveSuccess | EditorSaveFailure;

export interface EditorAppendSuccess {
  ok: true;
  note: NoteDTO;
  chainTitle: string;
}

export interface EditorAppendDuplicate {
  ok: true;
  duplicate: true;
  fileName: string;
}

export type EditorAppendResult = EditorAppendSuccess | EditorSaveFailure;

export type TextImportNoteResult =
  | EditorAppendSuccess
  | EditorAppendDuplicate
  | EditorSaveFailure;

export type TextImportPreparationResult =
  | { ok: true; data: PreparedTextImport }
  | { ok: false; error: string };

export type TextImportBatchPreparationResult =
  | { ok: true; data: PreparedTextImportBatch }
  | { ok: false; error: string };

export interface EditorBatchAppendSuccess {
  ok: true;
  notes: NoteDTO[];
  chainTitle: string;
}

export type EditorBatchAppendResult = EditorBatchAppendSuccess | EditorSaveFailure;

export type TextImportFolderResult =
  | {
      ok: true;
      status: 'created';
      chain: ChainDetailDTO;
      notes: NoteDTO[];
      duplicates: number;
    }
  | { ok: true; status: 'skipped'; duplicates: number }
  | EditorSaveFailure;

export interface AttachmentMutationSuccess {
  ok: true;
  attachment: AttachmentDTO;
  note?: NoteDTO | undefined;
}

export type AttachmentMutationResult = AttachmentMutationSuccess | EditorSaveFailure;

function editorErrorMessage(error: unknown): string {
  if (isQuotaExceededError(error)) return storageErrorMessage(error);
  return error instanceof Error && error.message
    ? error.message
    : 'Não foi possível salvar o documento.';
}

function chainTitleById(chainId: string): string {
  return (
    appState.get().chainSummaries.find((chain) => chain.id === chainId)?.displayTitle ??
    'Coleção'
  );
}

function noteContentById(chainId: string, noteId: string): string | undefined {
  const tab = editorStore.findChainTab(chainId);
  const fromTab = tab?.notes.find((note) => note.id === noteId)?.content;
  if (fromTab !== undefined) return fromTab;

  const chain = appState.get().currentChain;
  if (chain?.id === chainId) {
    return chain.notes.find((note) => note.id === noteId)?.content;
  }
  return undefined;
}

async function syncDomainTags(
  chainId: string,
  targets: readonly DomainTagTarget[]
): Promise<AssignedDomainTag[]> {
  if (!appState.get().autoDomainTagsEnabled || targets.length === 0) {
    return [];
  }

  try {
    const result = await assignDomainTags.execute({
      chainId,
      targets: [...targets],
    });
    if (result.assigned.length > 0) await loadTags();
    return result.assigned;
  } catch {
    return [];
  }
}

const DOMAIN_TAG_BACKFILL_KEY = 'threadnotes.auto-domain-tags.backfill.v1';
let domainTagBackfillRunning = false;

async function runDomainTagBackfill(): Promise<void> {
  if (domainTagBackfillRunning) return;
  if (!appState.get().autoDomainTagsEnabled) return;

  try {
    if (localStorage.getItem(DOMAIN_TAG_BACKFILL_KEY) === 'done') return;
  } catch {
    return;
  }

  domainTagBackfillRunning = true;
  try {
    const result = await backfillDomainTags.execute();
    try {
      localStorage.setItem(DOMAIN_TAG_BACKFILL_KEY, 'done');
    } catch {}

    if (result.assigned === 0) return;

    await Promise.allSettled([loadTags(), loadChains()]);
    const active = editorStore.getActiveTab();
    const selectedChainId = appState.get().selectedChainId;
    if (active?.kind === 'chain') {
      await refreshEditorChainTab(active.chainId);
    } else if (
      appState.get().view === 'chain-detail' &&
      selectedChainId
    ) {
      await openChain(selectedChainId, false);
    }
  } catch {
    domainTagBackfillRunning = false;
  }
}

function noteWithAssignedTags(
  note: NoteDTO,
  assigned: readonly AssignedDomainTag[]
): NoteDTO {
  const tags = assigned
    .filter((item) => item.noteId === note.id)
    .map((item) => item.tag);
  if (tags.length === 0) return note;

  const byName = new Map((note.tags ?? []).map((tag) => [tag.normalizedName, tag]));
  tags.forEach((tag) => byName.set(tag.normalizedName, tag));
  return { ...note, tags: [...byName.values()] };
}

/** Carrega a lista de coleções conforme a view atual */
async function loadChains(): Promise<void> {
  const state = appState.get();
  appState.set({ isLoading: true, error: null });
  try {
    let summaries;
    if (state.view === 'archived') {
      summaries = await getChainDetails.getSummaries({ archived: true });
    } else if (state.view === 'trash') {
      summaries = await getChainDetails.getSummaries({ deleted: true });
    } else {
      summaries = await getChainDetails.getSummaries({ archived: false });
    }
    appState.set({ chainSummaries: summaries, isLoading: false });
  } catch (e) {
    appState.set({ isLoading: false, error: String(e) });
  }
}

async function loadTags(): Promise<void> {
  const tags = await getAllTags.execute();
  appState.set({ allTags: tags });
}

function loadStandardTags(): void {
  appState.set({ standardTags: getStandardTags.execute() });
}

/** Abre uma coleção e carrega seus detalhes */
async function openChain(chainId: string, push = true): Promise<void> {
  if (push) pushNavigation('chain-detail', chainId);
  appState.set({ isLoading: true, selectedChainId: chainId, view: 'chain-detail' });
  try {
    const detail = await getChainDetails.execute(chainId);
    appState.set({ currentChain: detail, isLoading: false });
  } catch (e) {
    appState.set({ isLoading: false, error: String(e) });
    snackbar.error('Não foi possível abrir a coleção.');
  }
}

async function loadEditorChainTab(
  tabId: string,
  chainId: string,
  force = false
): Promise<void> {
  const tab = editorStore.getTab(tabId);
  if (!tab || tab.kind !== 'chain') return;
  if (!force && tab.status !== 'idle' && tab.status !== 'error') return;
  if (tab.status === 'loading') return;

  editorStore.setChainTabStatus(tabId, 'loading');

  try {
    const detail = await getChainDetails.execute(chainId);
    await preloadAudioAttachments(detail);
    editorStore.setChainTabNotes(tabId, detail);
  } catch (error: unknown) {
    editorStore.setChainTabError(tabId);
    snackbar.error(
      error instanceof Error ? error.message : 'Não foi possível carregar a coleção.'
    );
  }
}

function syncEditorChainTab(chainId: string, detail: ChainDetailDTO): void {
  const tab = editorStore.findChainTab(chainId);
  if (tab) editorStore.setChainTabNotes(tab.id, detail);
}

async function refreshEditorChainTab(chainId: string): Promise<void> {
  const tab = editorStore.findChainTab(chainId);
  if (!tab) return;

  try {
    const detail = await getChainDetails.execute(chainId);
    await preloadAudioAttachments(detail);
    syncEditorChainTab(chainId, detail);
  } catch {
    editorStore.setChainTabError(tab.id);
  }
}

async function refreshAfterAttachmentChange(chainId: string): Promise<void> {
  if (appState.get().view === 'editor') {
    await refreshEditorChainTab(chainId);
  } else {
    await openChain(chainId, false);
  }
}

interface TagSuggestionQueueItem {
  chainId: string;
  chainTitle?: string | undefined;
  noteId: string;
  notes: readonly NoteDTO[];
  chainTags: readonly TagDTO[];
}

const TAG_SUGGESTION_QUEUE_LIMIT = 24;
const tagSuggestionQueue: TagSuggestionQueueItem[] = [];
const queuedTagSuggestionKeys = new Set<string>();
let tagSuggestionTimer: ReturnType<typeof setTimeout> | null = null;
let tagSuggestionDraining = false;

function tagSuggestionKey(chainId: string, noteId: string): string {
  return `${chainId}\u0000${noteId}`;
}

function removeSuggestionFromState(noteId: string, normalizedName: string): void {
  const current = appState.get().tagSuggestionsByNoteId;
  const suggestions = current[noteId];
  if (!suggestions) return;

  appState.set({
    tagSuggestionsByNoteId: {
      ...current,
      [noteId]: suggestions.filter(
        (suggestion) => suggestion.normalizedName !== normalizedName
      ),
    },
  });
}

function scheduleTagSuggestions(
  chainId: string,
  notes: readonly NoteDTO[],
  chainTags: readonly TagDTO[],
  noteIds: readonly string[],
  chainTitle?: string | undefined
): void {
  if (!appState.get().tagSuggestionsEnabled || noteIds.length === 0) return;

  noteIds.forEach((noteId) => {
    const key = tagSuggestionKey(chainId, noteId);
    if (queuedTagSuggestionKeys.has(key)) return;

    while (tagSuggestionQueue.length >= TAG_SUGGESTION_QUEUE_LIMIT) {
      const dropped = tagSuggestionQueue.shift();
      if (dropped) queuedTagSuggestionKeys.delete(tagSuggestionKey(dropped.chainId, dropped.noteId));
    }

    tagSuggestionQueue.push({
      chainId,
      ...(chainTitle ? { chainTitle } : {}),
      noteId,
      notes,
      chainTags,
    });
    queuedTagSuggestionKeys.add(key);
  });

  scheduleTagSuggestionDrain(150);
}

function scheduleTagSuggestionDrain(delay: number): void {
  if (tagSuggestionDraining || tagSuggestionTimer) return;
  tagSuggestionTimer = setTimeout(() => {
    tagSuggestionTimer = null;
    void drainTagSuggestions();
  }, delay);
}

function nextBackgroundTurn(): Promise<void> {
  return new Promise((resolve) => {
    if (document.visibilityState === 'hidden') {
      setTimeout(resolve, 1000);
      return;
    }
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(() => resolve(), { timeout: 1000 });
      return;
    }
    setTimeout(resolve, 0);
  });
}

async function drainTagSuggestions(): Promise<void> {
  if (tagSuggestionDraining) return;
  tagSuggestionDraining = true;

  try {
    while (tagSuggestionQueue.length > 0) {
      if (!appState.get().tagSuggestionsEnabled) {
        tagSuggestionQueue.length = 0;
        queuedTagSuggestionKeys.clear();
        return;
      }

      await nextBackgroundTurn();
      if (!appState.get().tagSuggestionsEnabled) {
        tagSuggestionQueue.length = 0;
        queuedTagSuggestionKeys.clear();
        return;
      }

      const item = tagSuggestionQueue.shift();
      if (!item) continue;
      queuedTagSuggestionKeys.delete(tagSuggestionKey(item.chainId, item.noteId));
      await processTagSuggestion(item);
    }
  } finally {
    tagSuggestionDraining = false;
    if (tagSuggestionQueue.length > 0) scheduleTagSuggestionDrain(150);
  }
}

async function processTagSuggestion(item: TagSuggestionQueueItem): Promise<void> {
  const state = appState.get();
  if (!state.tagSuggestionsEnabled) return;

  try {
    const result = tagSuggestionService.suggest({
      chainId: item.chainId,
      ...(item.chainTitle ? { chainTitle: item.chainTitle } : {}),
      notes: item.notes,
      availableTags: state.allTags,
      chainTags: item.chainTags,
      noteIds: [item.noteId],
    });
    if (!appState.get().tagSuggestionsEnabled) return;

    const current = appState.get();
    appState.set({
      tagSuggestionsByNoteId: {
        ...current.tagSuggestionsByNoteId,
        ...result.suggestionsByNoteId,
      },
    });

    const suggestions = result.suggestionsByNoteId[item.noteId] ?? [];
    if (current.autoAssignTagsEnabled && suggestions.length > 0) {
      await autoAssignTagSuggestions(item.chainId, item.notes, {
        [item.noteId]: suggestions,
      });
    }
  } catch {
    return;
  }
}

async function autoAssignTagSuggestions(
  chainId: string,
  notes: readonly NoteDTO[],
  suggestionsByNoteId: Record<string, NoteTagSuggestionDTO[]>
): Promise<void> {
  if (!appState.get().autoAssignTagsEnabled) return;
  let changed = false;
  let first = true;

  for (const noteId of Object.keys(suggestionsByNoteId)) {
    if (!first) await nextBackgroundTurn();
    first = false;
    if (!appState.get().autoAssignTagsEnabled) return;

    const note = notes.find((item) => item.id === noteId);
    if (!note) continue;
    const suggestions = suggestionsByNoteId[noteId] ?? [];
    const selected = selectAutoAssignSuggestions(suggestions, note.tags?.length ?? 0);
    for (const suggestion of selected) {
      try {
        await assignNoteTag.execute({
          chainId,
          noteId: note.id,
          tagName: suggestion.name,
        });
        tagSuggestionService.markAutoAssigned(note.id, suggestion.normalizedName);
        removeSuggestionFromState(note.id, suggestion.normalizedName);
        changed = true;
      } catch {
        continue;
      }
    }
  }

  if (!changed) return;
  await Promise.allSettled([loadTags(), loadChains()]);
  if (appState.get().view === 'editor') {
    const tab = editorStore.findChainTab(chainId);
    if (tab) {
      const nextDetail = await getChainDetails.execute(chainId);
      syncEditorChainTab(chainId, nextDetail);
    }
  }
}

const TIMELINE_WINDOW_MAX = 200;
let timelineRequestId = 0;

function timelineFromDate(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function timelineToDate(value: string): string | undefined {
  if (!value) return undefined;
  const date = new Date(`${value}T23:59:59.999`);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

async function loadTimelinePage(
  offset: number,
  mode: 'replace' | 'append' | 'prepend'
): Promise<void> {
  const state = appState.get();
  const requestId = ++timelineRequestId;
  const chainIds =
    state.timelineSelectedChainIds.length > 0
      ? state.timelineSelectedChainIds
      : state.chainSummaries.map((chain) => chain.id);
  const filters = state.timelineFilters;

  if (chainIds.length === 0) {
    appState.set({
      timelineEntries: [],
      timelineTotal: 0,
      timelineLoadedOffset: 0,
      timelinePageIndex: 0,
      timelineIsLoadingMore: false,
      timelineIsLoadingPrevious: false,
      isLoading: false,
    });
    return;
  }

  if (mode === 'append') {
    appState.set({ timelineIsLoadingMore: true });
  } else if (mode === 'prepend') {
    appState.set({ timelineIsLoadingPrevious: true });
  } else {
    appState.set({
      isLoading: true,
      error: null,
      timelineIsLoadingMore: false,
      timelineIsLoadingPrevious: false,
    });
  }

  try {
    const page = await getTimelinePage.execute({
      chainIds,
      ...(timelineFromDate(filters.from) ? { from: timelineFromDate(filters.from)! } : {}),
      ...(timelineToDate(filters.to) ? { to: timelineToDate(filters.to)! } : {}),
      ...(filters.query.trim() ? { text: filters.query.trim() } : {}),
      ...(filters.tagIds.length > 0 ? { tagIds: filters.tagIds } : {}),
      tagMode: filters.tagMode ?? 'any',
      ...(filters.contentTypes && filters.contentTypes.length > 0
        ? { contentTypes: filters.contentTypes }
        : {}),
      sort: filters.sort ?? 'newest',
      offset,
      limit: state.timelinePageSize,
    });

    if (requestId !== timelineRequestId) return;

    if (mode === 'append') {
      let entries = [...appState.get().timelineEntries, ...page.entries];
      let loadedOffset = appState.get().timelineLoadedOffset;

      if (entries.length > TIMELINE_WINDOW_MAX) {
        const removeCount = entries.length - TIMELINE_WINDOW_MAX;
        entries = entries.slice(removeCount);
        loadedOffset += removeCount;
      }

      appState.set({
        timelineEntries: entries,
        timelineTotal: page.total,
        timelineLoadedOffset: loadedOffset,
        timelinePageIndex: Math.floor(loadedOffset / state.timelinePageSize),
        timelineIsLoadingMore: false,
        timelineIsLoadingPrevious: false,
        isLoading: false,
      });
      return;
    }

    if (mode === 'prepend') {
      let entries = [
        ...page.entries,
        ...appState.get().timelineEntries,
      ];
      if (entries.length > TIMELINE_WINDOW_MAX) {
        entries = entries.slice(0, TIMELINE_WINDOW_MAX);
      }

      appState.set({
        timelineEntries: entries,
        timelineTotal: page.total,
        timelineLoadedOffset: offset,
        timelinePageIndex: Math.floor(offset / state.timelinePageSize),
        timelineIsLoadingMore: false,
        timelineIsLoadingPrevious: false,
        isLoading: false,
      });
      return;
    }

    appState.set({
      timelineEntries: page.entries,
      timelineTotal: page.total,
      timelineLoadedOffset: offset,
      timelinePageIndex: Math.floor(offset / state.timelinePageSize),
      timelineIsLoadingMore: false,
      timelineIsLoadingPrevious: false,
      isLoading: false,
    });
  } catch (error: unknown) {
    if (requestId !== timelineRequestId) return;
    appState.set({
      isLoading: false,
      timelineIsLoadingMore: false,
      timelineIsLoadingPrevious: false,
    });
    snackbar.error(error instanceof Error ? error.message : 'Não foi possível carregar a timeline.');
  }
}

async function openNotePreviewInEditor(
  chainId: string,
  noteId: string,
  query: string
): Promise<void> {
  try {
    const detail = await getChainDetails.execute(chainId);
    const note = detail.notes.find((item) => item.id === noteId);
    if (!note) throw new Error('Nota nao encontrada.');

    await AppController.openChainInEditor(chainId, detail);
    appState.set({
      editorFocusRequest: null,
      editorPreviewRequest: { noteId, query },
    });
  } catch (e: unknown) {
    appState.set({ editorFocusRequest: null, editorPreviewRequest: null });
    snackbar.error((e as Error).message);
  }
}

async function openNoteInEditor(
  chainId: string,
  noteId: string,
  query: string
): Promise<void> {
  try {
    const detail = await getChainDetails.execute(chainId);
    const note = detail.notes.find((item) => item.id === noteId);
    if (!note) throw new Error('Nota não encontrada.');

    const tab = editorStore.openChainTab(chainId, detail.displayTitle, {
      composerCollapsed: true,
      preview: false,
    });
    editorStore.setChainTabNotes(tab.id, detail);
    editorStore.openChainNoteEditTab(tab.id, note);

    appState.set({
      editorFocusRequest: {
        noteId,
        query,
      },
    });
    await AppController.openChainInEditor(chainId, detail);
  } catch (e: unknown) {
    appState.set({ editorFocusRequest: null });
    snackbar.error((e as Error).message);
  }
}

function focusDraftTab(tabId: string): void {
  const focus = (): void => {
    if (appState.get().view !== 'editor') return;
    if (editorStore.getActiveTab()?.id !== tabId) return;
    document.querySelector<HTMLTextAreaElement>('#draft-textarea')?.focus();
  };

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => requestAnimationFrame(focus));
  } else {
    setTimeout(focus, 0);
  }
}

function focusChainComposer(tabId: string): void {
  const focus = (): void => {
    if (appState.get().view !== 'editor') return;
    if (editorStore.getActiveTab()?.id !== tabId) return;
    document.querySelector<HTMLTextAreaElement>('#chain-composer-input')?.focus();
  };

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => requestAnimationFrame(focus));
  } else {
    setTimeout(focus, 0);
  }
}

function clickChainDocumentAction(): boolean {
  const action = document.querySelector<HTMLButtonElement>(
    '#chain-action-document'
  );
  if (!action) return false;
  action.click();
  return true;
}

function openChainComposer(tabId: string): void {
  const open = (): void => {
    if (clickChainDocumentAction()) return;
    editorStore.setChainComposerCollapsed(tabId, false);
    if (!editorStore.ensureChainNoteTab(tabId)) return;
    focusChainComposer(tabId);
  };

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => requestAnimationFrame(open));
  } else {
    setTimeout(open, 0);
  }
}

export const AppController = {
  async init(): Promise<void> {
    loadStandardTags();
    await loadChains();
    await loadTags();
    setTimeout(() => {
      void runDomainTagBackfill();
    }, 500);
    setTimeout(() => {
      void AppController.offerExampleScenario();
    }, 200);
  },

  async offerExampleScenario(): Promise<void> {
    let primaryChainId: string | null = null;

    try {
      const loaded = await offerExampleScenarioIfNeeded({
        isLibraryEmpty: async () => {
          const [chains, tags] = await Promise.all([
            chainRepo.findAll(),
            tagRepo.findAll(),
          ]);
          return chains.length === 0 && tags.length === 0;
        },
        confirmLoadExamples: showExampleScenarioDialog,
        loadExamples: async () => {
          const result = await loadExampleScenario.execute();
          primaryChainId = result.primaryChainId;
          await Promise.all([loadChains(), loadTags()]);
        },
      });

      if (!loaded || !primaryChainId) return;

      try {
        const detail = await getChainDetails.execute(primaryChainId);
        await AppController.openChainInEditor(primaryChainId, detail);
      } catch {
        snackbar.error('Cenário carregado, mas não foi possível abrir a coleção inicial.');
        return;
      }

      snackbar.success('Cenário de exemplo carregado.');
    } catch (error: unknown) {
      snackbar.error(
        error instanceof Error
          ? error.message
          : 'Não foi possível carregar o cenário de exemplo.'
      );
    }
  },

  async createChain(title: string): Promise<void> {
    try {
      const result = await createEmptyChain.execute({ title });
      DraftStore.clear();
      appState.set({ chainFilterQuery: '' });
      snackbar.success('Coleção criada.');
      await loadChains();
      await AppController.openChainInEditor(result.id, result);
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
    }
  },

  async appendNote(
    chainId: string,
    content: string,
    contentType?: NoteContentType
  ): Promise<void> {
    try {
      const note = await appendNote.execute({
        chainId,
        content,
        ...(contentType ? { contentType } : {}),
      });
      await syncDomainTags(chainId, [{ noteId: note.id }]);
      DraftStore.clear();
      snackbar.success('Nota adicionada.');
      await openChain(chainId);
      await loadChains();
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
    }
  },

  async updateNoteContent(
    chainId: string,
    noteId: string,
    content: string,
    contentType?: NoteContentType
  ): Promise<boolean> {
    try {
      const previousContent = noteContentById(chainId, noteId);
      const note = await updateNote.execute({
        chainId,
        noteId,
        content,
        ...(contentType ? { contentType } : {}),
      });
      const assigned = await syncDomainTags(chainId, [
        {
          noteId,
          ...(previousContent !== undefined ? { previousContent } : {}),
        },
      ]);
      const nextNote = noteWithAssignedTags(note, assigned);
      snackbar.success('Nota atualizada.');
      editorStore.updateNoteInChainTabs(chainId, nextNote);
      if (appState.get().view === 'editor') {
        await loadChains();
      } else {
        await openChain(chainId, false);
      }
      return true;
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
      return false;
    }
  },

  async renameNoteFile(
    chainId: string,
    noteId: string,
    fileName: string
  ): Promise<boolean> {
    try {
      const note = await renameNoteFileUseCase.execute({ chainId, noteId, fileName });
      snackbar.success('Arquivo renomeado.');
      editorStore.updateNoteInChainTabs(chainId, note);
      if (appState.get().view === 'editor') {
        await loadChains();
      } else {
        await openChain(chainId, false);
      }
      if (appState.get().tagSuggestionsEnabled) {
        AppController.requestTagSuggestionsForNote(chainId, noteId);
      }
      return true;
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
      return false;
    }
  },

  async deleteNotes(chainId: string, noteIds: string[]): Promise<boolean> {
    const uniqueIds = [...new Set(noteIds.filter(Boolean))];
    if (uniqueIds.length === 0) return false;

    const confirmed = await showConfirmDialog({
      title:
        uniqueIds.length === 1 ? 'Excluir nota?' : 'Excluir notas selecionadas?',
      body:
        uniqueIds.length === 1
          ? 'A nota será removida permanentemente da coleção, incluindo suas tags e anexos.'
          : `${uniqueIds.length} notas serão removidas permanentemente da coleção, incluindo suas tags e anexos.`,
      icon: 'delete',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!confirmed) return false;

    let deleted = 0;
    for (const noteId of uniqueIds) {
      try {
        await deleteNoteUseCase.execute({ chainId, noteId });
        tagSuggestionService.removeNote(noteId);
        editorStore.removeNoteFromChainTabs(chainId, noteId);
        deleted += 1;
      } catch {
        // Continue removendo as demais notas selecionadas.
      }
    }

    if (deleted === 0) {
      snackbar.error('Não foi possível excluir as notas selecionadas.');
      return false;
    }

    const deletedIds = new Set(uniqueIds);
    if (
      appState.get().timelinePreviewNoteId !== null &&
      deletedIds.has(appState.get().timelinePreviewNoteId!)
    ) {
      appState.set({ timelinePreviewNoteId: null });
    }

    if (deleted === 1) snackbar.success('Nota excluída.');
    else snackbar.success(`${deleted} notas excluídas.`);

    await Promise.allSettled([loadChains(), loadTags()]);
    if (appState.get().view === 'editor') {
      await refreshEditorChainTab(chainId);
    } else if (appState.get().view === 'timeline') {
      await AppController.reloadTimeline();
    } else if (appState.get().view === 'chain-detail') {
      await openChain(chainId, false);
    }
    return true;
  },

  async moveNotesToChain(
    sourceChainId: string,
    targetChainId: string,
    noteIds: string[]
  ): Promise<boolean> {
    try {
      const moved = await moveNotesUseCase.execute({
        sourceChainId,
        targetChainId,
        noteIds,
      });
      if (moved.length === 0) return false;

      for (const note of moved) {
        tagSuggestionService.removeNote(note.id);
        editorStore.removeNoteFromChainTabs(sourceChainId, note.id);
      }
      const movedIds = new Set(moved.map((note) => note.id));
      const previewId = appState.get().timelinePreviewNoteId;
      if (previewId !== null && movedIds.has(previewId)) {
        appState.set({ timelinePreviewNoteId: null });
      }

      snackbar.success(
        moved.length === 1 ? 'Nota movida.' : `${moved.length} notas movidas.`
      );

      await Promise.allSettled([loadChains(), loadTags()]);
      if (appState.get().view === 'editor') {
        await Promise.all([
          refreshEditorChainTab(sourceChainId),
          refreshEditorChainTab(targetChainId),
        ]);
      } else if (appState.get().view === 'timeline') {
        await AppController.reloadTimeline();
      } else if (appState.get().view === 'chain-detail') {
        await openChain(sourceChainId, false);
      }
      return true;
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
      return false;
    }
  },

  async deleteNote(chainId: string, noteId: string): Promise<boolean> {
    const confirmed = await showConfirmDialog({
      title: 'Excluir nota?',
      body: 'A nota será removida permanentemente da coleção, incluindo suas tags e anexos.',
      icon: 'delete',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!confirmed) return false;

    try {
      await deleteNoteUseCase.execute({ chainId, noteId });
      tagSuggestionService.removeNote(noteId);
      editorStore.removeNoteFromChainTabs(chainId, noteId);
      if (appState.get().timelinePreviewNoteId === noteId) {
        appState.set({ timelinePreviewNoteId: null });
      }
      snackbar.success('Nota excluída.');
      await Promise.allSettled([loadChains(), loadTags()]);

      if (appState.get().view === 'editor') {
        await refreshEditorChainTab(chainId);
      } else if (appState.get().view === 'timeline') {
        await AppController.reloadTimeline();
      } else if (appState.get().view === 'chain-detail') {
        await openChain(chainId, false);
      }
      return true;
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
      return false;
    }
  },

  async addNoteAttachment(
    command: AddNoteAttachmentCommand
  ): Promise<AttachmentMutationResult> {
    try {
      const attachment = await addNoteAttachmentUseCase.execute(command);
      registerAttachmentPlaybackUrl(
        attachment.id,
        command.blob,
        command.mimeType || attachment.mimeType
      );
      await refreshAfterAttachmentChange(command.chainId);
      return { ok: true, attachment };
    } catch (error: unknown) {
      const message = editorErrorMessage(error);
      snackbar.error(message);
      return { ok: false, error: message };
    }
  },

  async appendAttachmentNote(
    command: AppendAttachmentNoteCommand
  ): Promise<AttachmentMutationResult> {
    try {
      const result = await appendAttachmentNoteUseCase.execute(command);
      registerAttachmentPlaybackUrl(
        result.attachment.id,
        command.blob,
        command.mimeType || result.attachment.mimeType
      );
      await refreshAfterAttachmentChange(command.chainId);
      return { ok: true, attachment: result.attachment, note: result.note };
    } catch (error: unknown) {
      const message = editorErrorMessage(error);
      snackbar.error(message);
      return { ok: false, error: message };
    }
  },

  async deleteNoteAttachment(
    chainId: string,
    attachmentId: string
  ): Promise<boolean> {
    try {
      await deleteNoteAttachmentUseCase.execute(attachmentId);
      releaseAttachmentPlaybackUrl(attachmentId);
      await refreshAfterAttachmentChange(chainId);
      snackbar.success('Anexo removido.');
      return true;
    } catch (error: unknown) {
      snackbar.error(editorErrorMessage(error));
      return false;
    }
  },

  async getAttachmentBlob(attachmentId: string): Promise<Blob | null> {
    try {
      return await getAttachmentBlobUseCase.execute(attachmentId);
    } catch {
      return null;
    }
  },

  async saveEditorAsNewChain(input: {
    content: string;
    contentType?: NoteContentType;
    title?: string;
    tagNames?: string[];
  }): Promise<EditorSaveResult> {
    try {
      const result = await createChainWithHeader.execute({
        content: input.content,
        ...(input.contentType ? { contentType: input.contentType } : {}),
        ...(input.title?.trim() ? { title: input.title.trim() } : {}),
        ...(input.tagNames && input.tagNames.length > 0 ? { tagNames: input.tagNames } : {}),
      });

      await Promise.allSettled([loadChains(), loadTags()]);

      const header = result.notes.find((note) => note.role === 'header') ?? result.notes[0];
      if (!header) {
        throw new Error('A nova coleção foi criada sem uma nota inicial.');
      }

      const assigned = await syncDomainTags(result.id, [
        { noteId: header.id },
      ]);
      const nextHeader = noteWithAssignedTags(header, assigned);
      if (assigned.length > 0) await loadChains();

      const target: EditorTarget = {
        chainId: result.id,
        noteId: header.id,
        role: header.role,
        chainTitle: result.displayTitle,
      };

      return {
        ok: true,
        target,
        chainTitle: result.displayTitle,
        note: nextHeader,
      };
    } catch (error: unknown) {
      const message = editorErrorMessage(error);
      snackbar.error(message);
      return { ok: false, error: message };
    }
  },

  async createChainWithNote(
    title: string,
    content: string,
    contentType?: NoteContentType
  ): Promise<EditorSaveResult> {
    try {
      const result = await createChainWithNoteUseCase.execute({
        title,
        content,
        ...(contentType ? { contentType } : {}),
      });
      const assigned = await syncDomainTags(result.chain.id, [
        { noteId: result.note.id },
      ]);
      const note = noteWithAssignedTags(result.note, assigned);
      await Promise.allSettled([loadChains()]);

      const chainTitle = result.chain.displayTitle;
      const target: EditorTarget = {
        chainId: result.chain.id,
        noteId: note.id,
        role: note.role,
        chainTitle,
      };

      return { ok: true, target, chainTitle, note };
    } catch (error: unknown) {
      const message = editorErrorMessage(error);
      snackbar.error(message);
      return { ok: false, error: message };
    }
  },

  async saveEditorToChain(
    chainId: string,
    content: string,
    contentType?: NoteContentType
  ): Promise<EditorSaveResult> {
    try {
      const created = await appendNote.execute({
        chainId,
        content,
        ...(contentType ? { contentType } : {}),
      });
      const assigned = await syncDomainTags(chainId, [
        { noteId: created.id },
      ]);
      const note = noteWithAssignedTags(created, assigned);
      await Promise.allSettled([loadChains()]);

      const chainTitle = chainTitleById(chainId);
      const target: EditorTarget = {
        chainId,
        noteId: note.id,
        role: note.role,
        chainTitle,
      };

      const chainTab = editorStore.findChainTab(chainId);
      if (chainTab) editorStore.appendNoteToChainTab(chainTab.id, note);

      return { ok: true, target, chainTitle, note };
    } catch (error: unknown) {
      const message = editorErrorMessage(error);
      snackbar.error(message);
      return { ok: false, error: message };
    }
  },

  async updateEditorNote(
    target: EditorTarget,
    content: string,
    contentType?: NoteContentType
  ): Promise<EditorSaveResult> {
    try {
      const previousContent = noteContentById(target.chainId, target.noteId);
      const updated = await updateNote.execute({
        chainId: target.chainId,
        noteId: target.noteId,
        content,
        ...(contentType ? { contentType } : {}),
      });
      const assigned = await syncDomainTags(target.chainId, [
        {
          noteId: target.noteId,
          ...(previousContent !== undefined ? { previousContent } : {}),
        },
      ]);
      const note = noteWithAssignedTags(updated, assigned);
      await Promise.allSettled([loadChains()]);

      const chainTitle = chainTitleById(target.chainId);
      editorStore.updateNoteInChainTabs(target.chainId, note);

      return {
        ok: true,
        target: { ...target, chainTitle },
        chainTitle,
        note,
      };
    } catch (error: unknown) {
      const message = editorErrorMessage(error);
      snackbar.error(message);
      return { ok: false, error: message };
    }
  },

  async appendToEditorChainTab(
    chainId: string,
    content: string,
    contentType?: NoteContentType
  ): Promise<EditorAppendResult> {
    try {
      const created = await appendNote.execute({
        chainId,
        content,
        ...(contentType ? { contentType } : {}),
      });
      const assigned = await syncDomainTags(chainId, [
        { noteId: created.id },
      ]);
      const note = noteWithAssignedTags(created, assigned);
      await Promise.allSettled([loadChains()]);
      return { ok: true, note, chainTitle: chainTitleById(chainId) };
    } catch (error: unknown) {
      const message = editorErrorMessage(error);
      snackbar.error(message);
      return { ok: false, error: message };
    }
  },

  async prepareTextImport(file: File): Promise<TextImportPreparationResult> {
    try {
      return { ok: true, data: await prepareTextFile(file) };
    } catch (error: unknown) {
      return {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : 'Não foi possível preparar o documento para importação.',
      };
    }
  },

  async importTextNote(
    chainId: string,
    content: string,
    sourceCreatedAt?: ISODateString,
    metadata?: { contentHash?: string; sourceFileName?: string }
  ): Promise<TextImportNoteResult> {
    const finishPendingOperation = beginPendingOperation();
    try {
      if (content.length >= STORAGE_PERSIST_THRESHOLD_BYTES) {
        await requestPersistentStorage();
      }
      const result = await importTextFileUseCase.execute({
        chainId,
        content,
        ...(sourceCreatedAt ? { sourceCreatedAt } : {}),
        ...(metadata?.contentHash ? { contentHash: metadata.contentHash } : {}),
        ...(metadata?.sourceFileName
          ? { sourceFileName: metadata.sourceFileName }
          : {}),
      });

      if (result.duplicate || !result.note) {
        const fileName = metadata?.sourceFileName ?? 'Documento';
        snackbar.success(`${fileName} ignorado: conteúdo idêntico já importado.`);
        return { ok: true, duplicate: true, fileName };
      }

      const assigned = await syncDomainTags(chainId, [
        { noteId: result.note.id },
      ]);
      const note = noteWithAssignedTags(result.note, assigned);
      await Promise.allSettled([loadChains()]);

      const chainTab = editorStore.findChainTab(chainId);
      if (chainTab) editorStore.appendNoteToChainTab(chainTab.id, note);

      const chainTitle = chainTitleById(chainId);
      snackbar.success('Documento importado.', {
        label: 'Abrir coleção',
        onClick: () => {
          void AppController.openChainInEditor(chainId);
        },
      });
      return { ok: true, note, chainTitle };
    } catch (error: unknown) {
      return { ok: false, error: editorErrorMessage(error) };
    } finally {
      finishPendingOperation();
    }
  },

  async prepareTextImportBatch(
    files: File[]
  ): Promise<TextImportBatchPreparationResult> {
    try {
      return { ok: true, data: await planTextFileBatch(files) };
    } catch (error: unknown) {
      return {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : 'Não foi possível preparar os documentos para importação.',
      };
    }
  },

  async importTextFileQueue(
    chainId: string,
    items: TextImportItem[],
    useSourceDates: boolean,
    onProgress?: (snapshot: TextImportQueueSnapshot) => void
  ): Promise<TextImportQueueResult> {
    const finishPendingOperation = beginPendingOperation();
    try {
    const importedNotes: NoteDTO[] = [];

    const result = await processTextImportQueue(items, {
      importFile: async (file) => {
        const imported = await importTextFileUseCase.execute({
          chainId,
          content: file.content,
          ...(useSourceDates && file.sourceModifiedAt
            ? { sourceCreatedAt: file.sourceModifiedAt }
            : {}),
          ...(file.contentHash ? { contentHash: file.contentHash } : {}),
          ...(file.fileName ? { sourceFileName: file.fileName } : {}),
        });
        if (imported.duplicate || !imported.note) return 'duplicate';
        importedNotes.push(imported.note);
        return 'imported';
      },
      ...(onProgress ? { onProgress } : {}),
    });

    if (importedNotes.length > 0) {
      const assigned = await syncDomainTags(
        chainId,
        importedNotes.map((note) => ({ noteId: note.id }))
      );
      const notesWithTags =
        assigned.length > 0
          ? importedNotes.map((note) => noteWithAssignedTags(note, assigned))
          : importedNotes;
      await Promise.allSettled([loadChains()]);
      const chainTab = editorStore.findChainTab(chainId);
      if (chainTab) editorStore.appendNotesToChainTab(chainTab.id, notesWithTags);
    }

    if (result.succeeded > 0) {
      const ignored =
        result.duplicates > 0
          ? ` ${result.duplicates} ${
              result.duplicates === 1
                ? 'documento ignorado por duplicidade'
                : 'documentos ignorados por duplicidade'
            }.`
          : '';
      snackbar.success(
        `${result.succeeded} ${
          result.succeeded === 1 ? 'documento importado' : 'documentos importados'
        }.${ignored}`,
        {
          label: 'Abrir coleção',
          onClick: () => {
            void AppController.openChainInEditor(chainId);
          },
        }
      );
    } else if (result.duplicates > 0) {
      snackbar.success(
        `${result.duplicates} ${
          result.duplicates === 1
            ? 'documento ignorado por conteúdo duplicado'
            : 'documentos ignorados por conteúdo duplicado'
        }.`
      );
    }

    if (result.failed > 0) {
      snackbar.error(
        `${result.failed} ${
          result.failed === 1 ? 'documento não foi importado' : 'documentos não foram importados'
        }.`
      );
    }

    return result;
    } finally {
      finishPendingOperation();
    }
  },

  async importTextNotes(
    chainId: string,
    files: PreparedTextImport[],
    useSourceDates: boolean,
    options: { silent?: boolean } = {}
  ): Promise<EditorBatchAppendResult> {
    const finishPendingOperation = beginPendingOperation();
    try {
      const notes = await importTextNotesUseCase.execute({
        chainId,
        documents: files.map((file) => ({
          content: file.content,
          ...(useSourceDates && file.sourceModifiedAt
            ? { sourceCreatedAt: file.sourceModifiedAt }
            : {}),
          ...(file.contentHash ? { contentHash: file.contentHash } : {}),
          ...(file.fileName ? { sourceFileName: file.fileName } : {}),
        })),
      });
      const assigned = await syncDomainTags(
        chainId,
        notes.map((note) => ({ noteId: note.id }))
      );
      const notesWithTags =
        assigned.length > 0
          ? notes.map((note) => noteWithAssignedTags(note, assigned))
          : notes;
      await Promise.allSettled([loadChains()]);

      const chainTab = editorStore.findChainTab(chainId);
      if (chainTab) editorStore.appendNotesToChainTab(chainTab.id, notesWithTags);

      const chainTitle = chainTitleById(chainId);
      if (!options.silent) {
        snackbar.success(
          `${notes.length} ${notes.length === 1 ? 'documento importado' : 'documentos importados'}.`,
          {
            label: 'Abrir coleção',
            onClick: () => {
              void AppController.openChainInEditor(chainId);
            },
          }
        );
      }
      return { ok: true, notes: notesWithTags, chainTitle };
    } catch (error: unknown) {
      return { ok: false, error: editorErrorMessage(error) };
    } finally {
      finishPendingOperation();
    }
  },

  async importTextFolder(
    title: string,
    files: PreparedTextImport[],
    useSourceDates: boolean
  ): Promise<TextImportFolderResult> {
    const finishPendingOperation = beginPendingOperation();
    try {
      if (
        files.some(
          (file) => file.content.length >= STORAGE_PERSIST_THRESHOLD_BYTES
        )
      ) {
        await requestPersistentStorage();
      }

      const result = await importTextFolderUseCase.execute({
        title,
        documents: files.map((file) => ({
          content: file.content,
          ...(useSourceDates && file.sourceModifiedAt
            ? { sourceCreatedAt: file.sourceModifiedAt }
            : {}),
          ...(file.contentHash ? { contentHash: file.contentHash } : {}),
          ...(file.fileName ? { sourceFileName: file.fileName } : {}),
        })),
      });

      if (result.status === 'skipped') {
        return {
          ok: true,
          status: 'skipped',
          duplicates: result.duplicates,
        };
      }

      const assigned = await syncDomainTags(
        result.chain.id,
        result.notes.map((note) => ({ noteId: note.id }))
      );
      const notes =
        assigned.length > 0
          ? result.notes.map((note) => noteWithAssignedTags(note, assigned))
          : result.notes;
      const chain =
        assigned.length > 0
          ? {
              ...result.chain,
              notes: result.chain.notes.map((note) =>
                noteWithAssignedTags(note, assigned)
              ),
            }
          : result.chain;
      await Promise.allSettled([loadChains()]);
      return {
        ok: true,
        status: 'created',
        chain,
        notes,
        duplicates: result.duplicates,
      };
    } catch (error: unknown) {
      return { ok: false, error: editorErrorMessage(error) };
    } finally {
      finishPendingOperation();
    }
  },

  async openChainInEditor(
    chainId: string,
    detail?: ChainDetailDTO,
    options: { preview?: boolean } = {}
  ): Promise<string | null> {
    const wasEditor = appState.get().view === 'editor';
    const existing = editorStore.findChainTab(chainId);
    const title =
      detail?.displayTitle ??
      appState.get().chainSummaries.find((chain) => chain.id === chainId)?.displayTitle ??
      'Coleção';

    const tab = editorStore.openChainTab(chainId, title, {
      composerCollapsed: true,
      preview: options.preview === true,
    });
    editorStore.setChainComposerCollapsed(tab.id, true);
    appState.set({ view: 'editor', selectedChainId: null, currentChain: null });
    pushNavigation('editor', chainId);

    if (detail) {
      await preloadAudioAttachments(detail);
      editorStore.setChainTabNotes(tab.id, detail);
    } else if (existing) {
      await loadEditorChainTab(tab.id, chainId, true);
    }

    if (!wasEditor) {
      await loadChains();
    }

    if (getAutoOpenBlankEditor()) {
      editorStore.setChainComposerCollapsed(tab.id, false);
      editorStore.ensureChainNoteTab(tab.id);
    }

    return tab.id;
  },

  async openSearchResult(chainId: string, noteId: string): Promise<void> {
    await openNotePreviewInEditor(chainId, noteId, appState.get().searchQuery);
  },

  async openTimelineResult(
    chainId: string,
    noteId: string,
    query: string
  ): Promise<void> {
    await openNoteInEditor(chainId, noteId, query);
  },

  async updateChainTitle(chainId: string, title: string | undefined): Promise<void> {
    try {
      await updateTitle.execute({ chainId, ...(title ? { title } : {}) });
      await loadChains();
      if (appState.get().view === 'editor') {
        await refreshEditorChainTab(chainId);
      } else {
        await openChain(chainId, false);
      }
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
    }
  },

  async assignTag(chainId: string, tagName: string): Promise<boolean> {
    try {
      await assignTag.execute({ chainId, tagName });
      await loadTags();
      await loadChains();
      if (appState.get().view === 'editor') {
        await refreshEditorChainTab(chainId);
      } else {
        await openChain(chainId, false);
      }
      return true;
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
      return false;
    }
  },

  async removeTag(chainId: string, tagId: string): Promise<void> {
    try {
      await removeTag.execute({ chainId, tagId });
      await loadChains();
      if (appState.get().view === 'editor') {
        await refreshEditorChainTab(chainId);
      } else {
        await openChain(chainId, false);
      }
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
    }
  },

  async assignNoteTag(
    chainId: string,
    noteId: string,
    tagName: string,
    recordManual = true
  ): Promise<boolean> {
    try {
      await assignNoteTag.execute({ chainId, noteId, tagName });
      if (recordManual) tagSuggestionService.markManual(tagName);
      await Promise.allSettled([loadTags(), loadChains()]);
      if (appState.get().view === 'editor') {
        await refreshEditorChainTab(chainId);
      } else {
        await openChain(chainId, false);
      }
      return true;
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
      return false;
    }
  },

  async acceptNoteTagSuggestion(
    chainId: string,
    noteId: string,
    suggestion: NoteTagSuggestionDTO
  ): Promise<boolean> {
    const added = await AppController.assignNoteTag(
      chainId,
      noteId,
      suggestion.name,
      false
    );
    if (!added) return false;
    tagSuggestionService.markAccepted(noteId, suggestion.normalizedName);
    removeSuggestionFromState(noteId, suggestion.normalizedName);
    return true;
  },

  dismissNoteTagSuggestion(
    noteId: string,
    suggestion: NoteTagSuggestionDTO
  ): void {
    tagSuggestionService.dismiss(noteId, suggestion.normalizedName);
    removeSuggestionFromState(noteId, suggestion.normalizedName);
  },

  requestTagSuggestionsForNote(chainId: string, noteId: string): void {
    const tab = editorStore.findChainTab(chainId);
    if (!tab) return;
    const chain = appState.get().chainSummaries.find((item) => item.id === chainId);
    scheduleTagSuggestions(
      chainId,
      tab.notes,
      chain?.tags ?? [],
      [noteId],
      chain?.displayTitle
    );
  },

  async removeNoteTag(
    chainId: string,
    noteId: string,
    tagId: string
  ): Promise<void> {
    try {
      await removeNoteTag.execute({ chainId, noteId, tagId });
      await Promise.allSettled([loadTags(), loadChains()]);
      if (appState.get().view === 'editor') {
        await refreshEditorChainTab(chainId);
      } else {
        await openChain(chainId, false);
      }
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
    }
  },

  enterChainsBulkMode(): void {
    appState.set({ chainsBulkMode: true, chainsBulkSelection: [] });
  },

  exitChainsBulkMode(): void {
    appState.set({ chainsBulkMode: false, chainsBulkSelection: [] });
  },

  toggleChainSelection(chainId: string): void {
    const state = appState.get();
    if (!state.chainsBulkMode) return;
    const selected = state.chainsBulkSelection.includes(chainId);
    appState.set({
      chainsBulkSelection: selected
        ? state.chainsBulkSelection.filter((id) => id !== chainId)
        : [...state.chainsBulkSelection, chainId],
    });
  },

  toggleAllChainsBulkSelection(visibleChainIds: string[]): void {
    const state = appState.get();
    if (!state.chainsBulkMode) return;
    const visible = [...new Set(visibleChainIds)];
    if (visible.length === 0) return;

    const selected = new Set(state.chainsBulkSelection);
    const allSelected = visible.every((id) => selected.has(id));
    if (allSelected) {
      visible.forEach((id) => selected.delete(id));
    } else {
      visible.forEach((id) => selected.add(id));
    }
    appState.set({ chainsBulkSelection: [...selected] });
  },

  async archiveSelectedChains(): Promise<void> {
    const state = appState.get();
    const ids = [...new Set(state.chainsBulkSelection)];
    if (ids.length === 0) return;

    const confirmed = await showConfirmDialog({
      title:
        ids.length === 1
          ? 'Arquivar coleção?'
          : `Arquivar ${ids.length} coleções?`,
      body:
        ids.length === 1
          ? 'A coleção será movida para o arquivo. Você pode restaurá-la a qualquer momento.'
          : 'As coleções serão movidas para o arquivo. Você pode restaurá-las a qualquer momento.',
      icon: 'archive',
      confirmLabel: 'Arquivar',
    });
    if (!confirmed) return;

    const archived: string[] = [];
    let failures = 0;
    for (const chainId of ids) {
      try {
        await archiveChain.execute(chainId);
        editorStore.closeChainTabs(chainId);
        archived.push(chainId);
      } catch {
        failures += 1;
      }
    }

    const removedCurrent =
      state.selectedChainId !== null && archived.includes(state.selectedChainId);
    const nextView =
      removedCurrent && state.view === 'chain-detail' ? 'chains' : state.view;
    appState.set({
      chainsBulkMode: false,
      chainsBulkSelection: [],
      ...(removedCurrent
        ? { selectedChainId: null, currentChain: null, view: nextView }
        : {}),
    });
    if (removedCurrent && nextView === 'chains') pushNavigation('chains');

    if (archived.length > 0) {
      snackbar.success(
        `${archived.length} ${
          archived.length === 1 ? 'coleção arquivada' : 'coleções arquivadas'
        }.`,
        {
          label: 'Desfazer',
          onClick: () => {
            void (async () => {
              for (const chainId of archived) {
                try {
                  await restoreChain.execute(chainId);
                } catch {
                  continue;
                }
              }
              await loadChains();
            })();
          },
        }
      );
    }
    if (failures > 0) {
      snackbar.error(
        `${failures} ${failures === 1 ? 'coleção não pôde' : 'coleções não puderam'} ser arquivada${failures === 1 ? '' : 's'}.`
      );
    }
    await loadChains();
  },

  async deleteSelectedChains(): Promise<void> {
    const state = appState.get();
    const ids = [...new Set(state.chainsBulkSelection)];
    if (ids.length === 0) return;

    if (getSettings().confirmBeforeTrash) {
      const confirmed = await showConfirmDialog({
        title:
          ids.length === 1
            ? 'Mover para a lixeira?'
            : `Mover ${ids.length} coleções para a lixeira?`,
        body:
          ids.length === 1
            ? 'A coleção será movida para a lixeira. Você pode restaurá-la ou excluí-la permanentemente.'
            : 'As coleções serão movidas para a lixeira. Você pode restaurá-las ou excluí-las permanentemente.',
        icon: 'delete',
        confirmLabel: 'Mover para lixeira',
        destructive: true,
      });
      if (!confirmed) return;
    }

    const deleted: string[] = [];
    let failures = 0;
    for (const chainId of ids) {
      try {
        await deleteChain.execute(chainId, false);
        editorStore.closeChainTabs(chainId);
        deleted.push(chainId);
      } catch {
        failures += 1;
      }
    }

    const removedCurrent =
      state.selectedChainId !== null && deleted.includes(state.selectedChainId);
    const nextView =
      removedCurrent && state.view === 'chain-detail' ? 'chains' : state.view;
    appState.set({
      chainsBulkMode: false,
      chainsBulkSelection: [],
      ...(removedCurrent
        ? { selectedChainId: null, currentChain: null, view: nextView }
        : {}),
    });
    if (removedCurrent && nextView === 'chains') pushNavigation('chains');

    if (deleted.length > 0) {
      snackbar.success(
        `${deleted.length} ${
          deleted.length === 1
            ? 'coleção movida para a lixeira'
            : 'coleções movidas para a lixeira'
        }.`,
        {
          label: 'Desfazer',
          onClick: () => {
            void (async () => {
              for (const chainId of deleted) {
                try {
                  await restoreFromTrash.execute(chainId);
                } catch {
                  continue;
                }
              }
              await loadChains();
            })();
          },
        }
      );
    }
    if (failures > 0) {
      snackbar.error(
        `${failures} ${failures === 1 ? 'coleção não pôde' : 'coleções não puderam'} ser movida${failures === 1 ? '' : 's'} para a lixeira.`
      );
    }
    await loadChains();
  },

  async restoreSelectedArchivedChains(): Promise<void> {
    const ids = [...new Set(appState.get().chainsBulkSelection)];
    if (ids.length === 0) return;

    const restored: string[] = [];
    let failures = 0;
    for (const chainId of ids) {
      try {
        await restoreChain.execute(chainId);
        restored.push(chainId);
      } catch {
        failures += 1;
      }
    }
    appState.set({ chainsBulkMode: false, chainsBulkSelection: [] });
    if (restored.length > 0) {
      snackbar.success(
        `${restored.length} ${
          restored.length === 1 ? 'coleção restaurada' : 'coleções restauradas'
        }.`
      );
    }
    if (failures > 0) {
      snackbar.error(
        `${failures} ${
          failures === 1
            ? 'coleção não pôde ser restaurada'
            : 'coleções não puderam ser restauradas'
        }.`
      );
    }
    await loadChains();
  },

  async moveSelectedArchivedToTrash(): Promise<void> {
    const ids = [...new Set(appState.get().chainsBulkSelection)];
    if (ids.length === 0) return;

    if (getSettings().confirmBeforeTrash) {
      const confirmed = await showConfirmDialog({
        title:
          ids.length === 1
            ? 'Mover para a lixeira?'
            : `Mover ${ids.length} coleções para a lixeira?`,
        body:
          ids.length === 1
            ? 'A coleção será movida do arquivo para a lixeira.'
            : 'As coleções serão movidas do arquivo para a lixeira.',
        icon: 'delete',
        confirmLabel: 'Mover para lixeira',
        destructive: true,
      });
      if (!confirmed) return;
    }

    const moved: string[] = [];
    let failures = 0;
    for (const chainId of ids) {
      try {
        await moveArchivedToTrash.execute(chainId);
        editorStore.closeChainTabs(chainId);
        moved.push(chainId);
      } catch {
        failures += 1;
      }
    }
    appState.set({ chainsBulkMode: false, chainsBulkSelection: [] });
    if (moved.length > 0) {
      snackbar.success(
        `${moved.length} ${
          moved.length === 1
            ? 'coleção movida para a lixeira'
            : 'coleções movidas para a lixeira'
        }.`
      );
    }
    if (failures > 0) {
      snackbar.error(
        `${failures} ${
          failures === 1
            ? 'coleção não pôde ser movida'
            : 'coleções não puderam ser movidas'
        }.`
      );
    }
    await loadChains();
  },

  async restoreSelectedTrashChains(): Promise<void> {
    const ids = [...new Set(appState.get().chainsBulkSelection)];
    if (ids.length === 0) return;

    const restored: string[] = [];
    let failures = 0;
    for (const chainId of ids) {
      try {
        await restoreFromTrash.execute(chainId);
        restored.push(chainId);
      } catch {
        failures += 1;
      }
    }
    appState.set({ chainsBulkMode: false, chainsBulkSelection: [] });
    if (restored.length > 0) {
      snackbar.success(
        `${restored.length} ${
          restored.length === 1 ? 'coleção restaurada' : 'coleções restauradas'
        }.`
      );
    }
    if (failures > 0) {
      snackbar.error(
        `${failures} ${
          failures === 1
            ? 'coleção não pôde ser restaurada'
            : 'coleções não puderam ser restauradas'
        }.`
      );
    }
    await loadChains();
  },

  async permanentDeleteSelectedChains(): Promise<void> {
    const ids = [...new Set(appState.get().chainsBulkSelection)];
    if (ids.length === 0) return;

    const confirmed = await showConfirmDialog({
      title:
        ids.length === 1
          ? 'Excluir permanentemente?'
          : `Excluir ${ids.length} coleções permanentemente?`,
      body:
        ids.length === 1
          ? 'Esta ação não pode ser desfeita. A coleção e todas as suas notas serão removidas definitivamente.'
          : 'Esta ação não pode ser desfeita. As coleções e todas as suas notas serão removidas definitivamente.',
      icon: 'delete_forever',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!confirmed) return;

    const deleted: string[] = [];
    let failures = 0;
    for (const chainId of ids) {
      try {
        await deleteChain.execute(chainId, true);
        editorStore.closeChainTabs(chainId);
        deleted.push(chainId);
      } catch {
        failures += 1;
      }
    }
    appState.set({ chainsBulkMode: false, chainsBulkSelection: [] });
    if (deleted.length > 0) {
      snackbar.success(
        `${deleted.length} ${
          deleted.length === 1
            ? 'coleção excluída permanentemente'
            : 'coleções excluídas permanentemente'
        }.`
      );
    }
    if (failures > 0) {
      snackbar.error(
        `${failures} ${
          failures === 1
            ? 'coleção não pôde ser excluída'
            : 'coleções não puderam ser excluídas'
        }.`
      );
    }
    await loadChains();
  },

  async archiveChain(chainId: string): Promise<void> {
    const confirmed = await showConfirmDialog({
      title: 'Arquivar coleção?',
      body: 'A coleção será movida para o arquivo. Você pode restaurá-la a qualquer momento.',
      icon: 'archive',
      confirmLabel: 'Arquivar',
    });
    if (!confirmed) return;
    const wasEditor = appState.get().view === 'editor';
    try {
      await archiveChain.execute(chainId);
      editorStore.closeChainTabs(chainId);
      snackbar.success('Coleção arquivada.', {
        label: 'Desfazer',
        onClick: () => AppController.restoreChain(chainId),
      });
      if (wasEditor) {
        appState.set({ selectedChainId: null, currentChain: null });
        pushNavigation('editor');
      } else {
        appState.set({ selectedChainId: null, currentChain: null, view: 'chains' });
        pushNavigation('chains');
      }
      await loadChains();
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
    }
  },

  async restoreChain(chainId: string): Promise<void> {
    try {
      await restoreChain.execute(chainId);
      snackbar.success('Coleção restaurada.');
      await loadChains();
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
    }
  },

  async moveArchivedToTrash(chainId: string): Promise<void> {
    if (getSettings().confirmBeforeTrash) {
      const confirmed = await showConfirmDialog({
        title: 'Mover para a lixeira?',
        body: 'A coleção será movida do arquivo para a lixeira. Você pode restaurá-la ou excluí-la permanentemente.',
        icon: 'delete',
        confirmLabel: 'Mover para lixeira',
        destructive: true,
      });
      if (!confirmed) return;
    }
    try {
      await moveArchivedToTrash.execute(chainId);
      editorStore.closeChainTabs(chainId);
      snackbar.success('Coleção movida para a lixeira.', {
        label: 'Desfazer',
        onClick: () => {
          void AppController.restoreArchivedFromTrash(chainId);
        },
      });
      appState.set({ selectedChainId: null, currentChain: null });
      await loadChains();
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
    }
  },

  async restoreArchivedFromTrash(chainId: string): Promise<void> {
    try {
      await restoreArchivedFromTrash.execute(chainId);
      await loadChains();
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
    }
  },

  async deleteChain(chainId: string): Promise<void> {
    if (getSettings().confirmBeforeTrash) {
      const confirmed = await showConfirmDialog({
        title: 'Mover para a lixeira?',
        body: 'A coleção será movida para a lixeira. Você pode restaurá-la ou excluí-la permanentemente.',
        icon: 'delete',
        confirmLabel: 'Mover para lixeira',
        destructive: true,
      });
      if (!confirmed) return;
    }
    const wasEditor = appState.get().view === 'editor';
    try {
      await deleteChain.execute(chainId, false);
      editorStore.closeChainTabs(chainId);
      snackbar.success('Coleção movida para a lixeira.', {
        label: 'Desfazer',
        onClick: () => AppController.restoreFromTrash(chainId),
      });
      if (wasEditor) {
        appState.set({ selectedChainId: null, currentChain: null });
        pushNavigation('editor');
      } else {
        appState.set({ selectedChainId: null, currentChain: null, view: 'chains' });
        pushNavigation('chains');
      }
      await loadChains();
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
    }
  },

  async permanentDelete(chainId: string): Promise<void> {
    const confirmed = await showConfirmDialog({
      title: 'Excluir permanentemente?',
      body: 'Esta ação não pode ser desfeita. A coleção e todas as suas notas serão removidas definitivamente.',
      icon: 'delete_forever',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!confirmed) return;
    try {
      await deleteChain.execute(chainId, true);
      editorStore.closeChainTabs(chainId);
      snackbar.success('Coleção excluída permanentemente.');
      appState.set({ selectedChainId: null, currentChain: null });
      await loadChains();
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
    }
  },

  async restoreFromTrash(chainId: string): Promise<void> {
    try {
      await restoreFromTrash.execute(chainId);
      snackbar.success('Coleção restaurada da lixeira.');
      await loadChains();
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
    }
  },

  clearSearch(): void {
    searchRequestId += 1;
    appState.set({
      searchQuery: '',
      searchResults: [],
      searchSelectedNoteId: null,
      searchLoadedOffset: 0,
      searchHasMore: false,
      searchIsLoadingMore: false,
      isLoading: false,
    });
  },

  async search(query: string): Promise<void> {
    const requestId = ++searchRequestId;
    const limit = appState.get().searchPageSize;
    appState.set({
      searchQuery: query,
      view: 'search',
      isLoading: true,
      searchResults: [],
      searchSelectedNoteId: null,
      searchLoadedOffset: 0,
      searchHasMore: false,
      searchIsLoadingMore: false,
    });
    try {
      const page = await searchNotesPage.execute({ query, offset: 0, limit });
      if (requestId !== searchRequestId) return;
      appState.set({
        searchResults: page.results,
        searchLoadedOffset: page.offset + page.results.length,
        searchHasMore: page.hasMore,
        isLoading: false,
      });
    } catch (e: unknown) {
      if (requestId !== searchRequestId) return;
      appState.set({ isLoading: false, searchHasMore: false });
      snackbar.error((e as Error).message);
    }
  },

  async loadMoreSearch(): Promise<void> {
    const state = appState.get();
    if (
      state.view !== 'search' ||
      state.isLoading ||
      state.searchIsLoadingMore ||
      !state.searchHasMore ||
      !state.searchQuery.trim()
    ) {
      return;
    }

    const requestId = ++searchRequestId;
    const offset = state.searchLoadedOffset;
    appState.set({ searchIsLoadingMore: true });
    try {
      const page = await searchNotesPage.execute({
        query: state.searchQuery,
        offset,
        limit: state.searchPageSize,
      });
      if (requestId !== searchRequestId) return;
      const seen = new Set(state.searchResults.map((result) => result.noteId));
      const appended = page.results.filter(
        (result) => !seen.has(result.noteId)
      );
      appState.set({
        searchResults: [...state.searchResults, ...appended],
        searchLoadedOffset: page.offset + page.results.length,
        searchHasMore: page.hasMore,
        searchIsLoadingMore: false,
      });
    } catch (e: unknown) {
      if (requestId !== searchRequestId) return;
      appState.set({ searchIsLoadingMore: false });
      snackbar.error((e as Error).message);
    }
  },

  async reloadTimeline(): Promise<void> {
    appState.set({ timelinePageIndex: 0, timelinePreviewNoteId: null });
    await loadTimelinePage(0, 'replace');
  },

  async updateTimelineSelection(chainIds: string[]): Promise<void> {
    appState.set({
      timelineSelectedChainIds: [...new Set(chainIds)],
      timelinePageIndex: 0,
      timelinePreviewNoteId: null,
      timelineNoteSelectionMode: false,
      timelineSelectedNoteIds: [],
    });
    await loadTimelinePage(0, 'replace');
  },

  async applyTimelineSearch(
    filters: TimelineFilters,
    chainIds: string[]
  ): Promise<void> {
    appState.set({
      timelineFilters: filters,
      timelineSelectedChainIds: [...new Set(chainIds)],
      timelinePageIndex: 0,
      timelinePreviewNoteId: null,
      timelineNoteSelectionMode: false,
      timelineSelectedNoteIds: [],
    });
    await loadTimelinePage(0, 'replace');
  },

  async updateTimelineFilters(patch: Partial<TimelineFilters>): Promise<void> {
    appState.set({
      timelineFilters: { ...appState.get().timelineFilters, ...patch },
      timelinePageIndex: 0,
      timelinePreviewNoteId: null,
      timelineNoteSelectionMode: false,
      timelineSelectedNoteIds: [],
    });
    await loadTimelinePage(0, 'replace');
  },

  async clearTimelineFilters(): Promise<void> {
    appState.set({
      timelineFilters: {
        query: '',
        from: '',
        to: '',
        tagIds: [],
        contentTypes: [],
        tagMode: 'any',
        sort: 'newest',
      },
      timelinePageIndex: 0,
      timelinePreviewNoteId: null,
      timelineNoteSelectionMode: false,
      timelineSelectedNoteIds: [],
    });
    await loadTimelinePage(0, 'replace');
  },

  async loadMoreTimeline(): Promise<void> {
    const state = appState.get();
    if (
      state.timelineIsLoadingMore ||
      state.timelineIsLoadingPrevious ||
      state.isLoading
    ) {
      return;
    }
    const loaded = state.timelineLoadedOffset + state.timelineEntries.length;
    if (loaded >= state.timelineTotal) return;
    await loadTimelinePage(loaded, 'append');
  },

  async loadPreviousTimeline(): Promise<void> {
    const state = appState.get();
    if (
      state.timelineIsLoadingPrevious ||
      state.timelineIsLoadingMore ||
      state.isLoading
    ) {
      return;
    }
    if (state.timelineLoadedOffset <= 0) return;
    const offset = Math.max(0, state.timelineLoadedOffset - state.timelinePageSize);
    await loadTimelinePage(offset, 'prepend');
  },

  async seekTimelinePage(pageIndex: number): Promise<void> {
    const state = appState.get();
    const totalPages = Math.max(1, Math.ceil(state.timelineTotal / state.timelinePageSize));
    const page = Math.min(Math.max(0, pageIndex), totalPages - 1);
    appState.set({
      timelinePreviewNoteId: null,
      timelineNoteSelectionMode: false,
      timelineSelectedNoteIds: [],
    });
    await loadTimelinePage(page * state.timelinePageSize, 'replace');
  },

  enterTimelineNoteSelection(): void {
    appState.set({
      timelineNoteSelectionMode: true,
      timelineSelectedNoteIds: [],
      timelinePreviewNoteId: null,
    });
  },

  exitTimelineNoteSelection(): void {
    appState.set({
      timelineNoteSelectionMode: false,
      timelineSelectedNoteIds: [],
    });
  },

  toggleTimelineNoteSelection(noteId: string): void {
    const state = appState.get();
    if (!state.timelineNoteSelectionMode) return;
    const selected = new Set(state.timelineSelectedNoteIds);
    if (selected.has(noteId)) selected.delete(noteId);
    else selected.add(noteId);
    appState.set({ timelineSelectedNoteIds: [...selected] });
  },

  setTimelineNoteSelection(noteIds: string[]): void {
    appState.set({ timelineSelectedNoteIds: [...new Set(noteIds)] });
  },

  async assignTagToTimelineSelection(tagName: string): Promise<boolean> {
    const state = appState.get();
    if (!state.timelineNoteSelectionMode) return false;
    const selected = new Set(state.timelineSelectedNoteIds);
    const targets = state.timelineEntries
      .filter((entry) => selected.has(entry.note.id))
      .map((entry) => ({
        chainId: entry.note.chainId,
        noteId: entry.note.id,
      }));
    if (targets.length === 0) {
      snackbar.error('Selecione pelo menos uma nota.');
      return false;
    }

    try {
      const result = await assignNotesTag.execute({
        notes: targets,
        tagName,
      });
      const chainIds = [...new Set(targets.map((target) => target.chainId))];
      await Promise.allSettled([
        loadTags(),
        loadChains(),
        ...chainIds.map((chainId) => refreshEditorChainTab(chainId)),
      ]);
      await AppController.reloadTimeline();
      const loaded = new Set(
        appState.get().timelineEntries.map((entry) => entry.note.id)
      );
      appState.set({
        timelineSelectedNoteIds: targets
          .filter((target) => loaded.has(target.noteId))
          .map((target) => target.noteId),
      });
      snackbar.success(
        `Tag "${result.tag.name}" atribuída a ${result.assigned} ${
          result.assigned === 1 ? 'nota' : 'notas'
        }.`
      );
      return true;
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
      return false;
    }
  },

  async renameTag(tagId: string, newName: string): Promise<void> {
    try {
      await renameTag.execute(tagId, newName);
      await loadTags();
      snackbar.success('Tag renomeada.');
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
    }
  },

  async deleteTagById(tagId: string): Promise<void> {
    const confirmed = await showConfirmDialog({
      title: 'Remover tag?',
      body: 'A tag será removida de todas as coleções e notas, mas as coleções não serão excluídas.',
      icon: 'label_off',
      confirmLabel: 'Remover',
      destructive: true,
    });
    if (!confirmed) return;
    try {
      await deleteTag.execute(tagId);
      await loadTags();
      await loadChains();
      snackbar.success('Tag removida.');
    } catch (e: unknown) {
      snackbar.error((e as Error).message);
    }
  },

  openBlankDocument(): void {
    const state = appState.get();
    const active = editorStore.getActiveTab();
    if (state.view === 'editor' && active?.kind === 'chain') {
      if (clickChainDocumentAction()) return;
      editorStore.setChainComposerCollapsed(active.id, false);
      if (!editorStore.ensureChainNoteTab(active.id)) return;
      focusChainComposer(active.id);
      return;
    }

    const detailChainId =
      state.view === 'chain-detail' ? state.selectedChainId : null;
    if (detailChainId) {
      void AppController.openChainInEditor(detailChainId).then((tabId) => {
        if (tabId) openChainComposer(tabId);
      });
      return;
    }

    if (state.view !== 'editor') {
      void AppController.navigateTo('editor');
    }

    const tab = editorStore.createDraftTab();
    focusDraftTab(tab.id);
  },

  async navigateTo(view: AppView, chainId?: string): Promise<void> {
    if (view === 'editor' && chainId) {
      await AppController.openChainInEditor(chainId);
      return;
    }

    appState.set({
      view,
      selectedChainId: chainId ?? null,
      chainsBulkMode: false,
      chainsBulkSelection: [],
      currentChain: null,
      chainFilterQuery: '',
      timelineNoteSelectionMode: false,
      timelineSelectedNoteIds: [],
    });
    pushNavigation(view, chainId);

    if (view === 'editor' || view === 'chains' || view === 'archived' || view === 'trash') {
      await loadChains();
    } else if (view === 'tags') {
      await loadTags();
    } else if (view === 'timeline') {
      await loadTags();
      if (appState.get().chainSummaries.length > 0) {
        await AppController.reloadTimeline();
      }
    } else if (view === 'chain-detail' && chainId) {
      await openChain(chainId, false);
    }
  },

  openChain,
  loadEditorChainTab,
  loadChains,
  loadTags,
};
