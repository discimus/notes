import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_NOTE_CONTENT_TYPE_STORAGE_KEY,
  getDefaultNoteContentType,
} from '@presentation/app/defaultNoteContentType.js';
import { showSettingsDialog } from '@presentation/components/SettingsDialog.js';

describe('configuração de tipo de conteúdo padrão', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    document.querySelector<HTMLButtonElement>('#settings-done')?.click();
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('exibe Texto como padrão e permite escolher Markdown', () => {
    showSettingsDialog();
    document.querySelector<HTMLButtonElement>('#settings-tab-notes')?.click();

    const text = document.querySelector<HTMLInputElement>(
      '#settings-default-content-type-text'
    );
    const code = document.querySelector<HTMLInputElement>(
      '#settings-default-content-type-code'
    );
    const markdown = document.querySelector<HTMLInputElement>(
      '#settings-default-content-type-markdown'
    );

    expect(text?.checked).toBe(true);
    expect(code?.checked).toBe(false);
    expect(markdown?.checked).toBe(false);

    markdown!.checked = true;
    markdown!.dispatchEvent(new Event('change', { bubbles: true }));

    expect(getDefaultNoteContentType()).toBe('markdown');
    expect(
      localStorage.getItem(DEFAULT_NOTE_CONTENT_TYPE_STORAGE_KEY)
    ).toBe('markdown');
    expect(document.querySelector('#settings-status')?.textContent).toBe(
      'Tipo de conteúdo padrão: Markdown.'
    );

    code!.checked = true;
    code!.dispatchEvent(new Event('change', { bubbles: true }));

    expect(getDefaultNoteContentType()).toBe('code');
    expect(document.querySelector('#settings-status')?.textContent).toBe(
      'Tipo de conteúdo padrão: Código.'
    );
  });
});
