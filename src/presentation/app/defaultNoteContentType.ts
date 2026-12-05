import type { NoteContentType } from '@application/dto/index.js';
import { isNoteContentType } from './noteContentTypes.js';

export const DEFAULT_NOTE_CONTENT_TYPE_STORAGE_KEY =
  'threadnotes.notes.default-content-type';

export const FALLBACK_NOTE_CONTENT_TYPE: NoteContentType = 'text';

export function getDefaultNoteContentType(): NoteContentType {
  try {
    const stored = localStorage.getItem(DEFAULT_NOTE_CONTENT_TYPE_STORAGE_KEY);
    return isNoteContentType(stored) ? stored : FALLBACK_NOTE_CONTENT_TYPE;
  } catch {
    return FALLBACK_NOTE_CONTENT_TYPE;
  }
}

export function setDefaultNoteContentType(value: NoteContentType): void {
  try {
    localStorage.setItem(DEFAULT_NOTE_CONTENT_TYPE_STORAGE_KEY, value);
  } catch {
    return;
  }
}
