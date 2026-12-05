import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_NOTE_CONTENT_TYPE_STORAGE_KEY,
  getDefaultNoteContentType,
  setDefaultNoteContentType,
} from '@presentation/app/defaultNoteContentType.js';
import { SETTINGS_DEFINITIONS } from '@presentation/settings/registry.js';

describe('Tipo de conteúdo padrão', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('usa texto por padrão e persiste a escolha', () => {
    expect(getDefaultNoteContentType()).toBe('text');

    setDefaultNoteContentType('markdown');

    expect(getDefaultNoteContentType()).toBe('markdown');
    expect(
      localStorage.getItem(DEFAULT_NOTE_CONTENT_TYPE_STORAGE_KEY)
    ).toBe('markdown');
  });

  it('ignora valores inválidos', () => {
    localStorage.setItem(DEFAULT_NOTE_CONTENT_TYPE_STORAGE_KEY, 'invalido');

    expect(getDefaultNoteContentType()).toBe('text');
  });

  it('expõe a configuração na seção de notas', () => {
    const setting = SETTINGS_DEFINITIONS.find(
      (item) => item.id === 'notes.default-content-type'
    );

    expect(setting?.section).toBe('notes');
    expect(setting?.defaultValue).toBe('text');
    if (!setting || setting.control !== 'radio') {
      throw new Error('Configuração de tipo padrão não encontrada');
    }

    expect(setting.options.map((option) => option.value)).toEqual([
      'text',
      'code',
      'markdown',
    ]);

    setting.set('code');
    expect(setting.get()).toBe('code');
  });
});
