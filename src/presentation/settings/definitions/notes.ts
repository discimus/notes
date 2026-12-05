import type { NoteContentType } from '@application/dto/index.js';
import { appState } from '../../state/AppState.js';
import {
  getDefaultNoteContentType,
  setDefaultNoteContentType,
} from '../../app/defaultNoteContentType.js';
import {
  getAutoOpenBlankEditor,
  setAutoOpenBlankEditor,
} from '../../app/autoOpenBlankEditor.js';
import {
  getAutoTagSuggestions,
  setAutoTagSuggestions,
} from '../../app/autoTagSuggestions.js';
import {
  getAutoAssignTags,
  setAutoAssignTags,
} from '../../app/autoAssignTags.js';
import {
  getAutoDomainTags,
  setAutoDomainTags,
} from '../../app/autoDomainTags.js';
import {
  setFullNoteContent,
} from '../../app/noteContentDisplay.js';
import {
  setNoteImageLayout,
  type NoteImageLayout,
} from '../../app/noteImageLayout.js';
import type { SettingDefinition, SettingsSection } from '../types.js';

export const notesSection: SettingsSection = {
  id: 'notes',
  label: 'Notas',
  description: 'Conteúdo, imagens e apresentação das notas.',
  icon: 'description',
  order: 20,
  keywords: ['notas', 'conteúdo', 'imagens', 'anexos'],
};

export const notesSettings: readonly SettingDefinition[] = [
  {
    id: 'notes.default-content-type',
    section: 'notes',
    control: 'radio',
    controlId: 'settings-default-content-type',
    label: 'Tipo de conteúdo padrão',
    description:
      'Define o tipo pré-selecionado ao criar novas notas e documentos em branco.',
    keywords: ['texto', 'código', 'markdown', 'padrão', 'novo', 'documento'],
    defaultValue: 'text',
    options: [
      {
        value: 'text',
        label: 'Texto',
        description: 'Notas de texto puro, com corretor ativo.',
      },
      {
        value: 'code',
        label: 'Código',
        description: 'Trechos em fonte monoespaçada, com Tab para indentar.',
      },
      {
        value: 'markdown',
        label: 'Markdown',
        description: 'Notas com formatação Markdown e Tab para indentar.',
      },
    ],
    get: getDefaultNoteContentType,
    set: (value) => setDefaultNoteContentType(value as NoteContentType),
  },
  {
    id: 'notes.full-content',
    section: 'notes',
    control: 'toggle',
    controlId: 'settings-full-note-content',
    label: 'Conteúdo completo das notas',
    description:
      'Exibe todo o conteúdo no histórico da coleção, sem limite de linhas.',
    keywords: ['texto', 'código', 'linhas', 'histórico'],
    defaultValue: false,
    get: () => appState.get().fullNoteContent,
    set: setFullNoteContent,
  },
  {
    id: 'notes.image-layout',
    section: 'notes',
    control: 'radio',
    controlId: 'settings-image-layout',
    label: 'Layout das imagens',
    description: 'Controla como as imagens anexadas aparecem nas notas.',
    keywords: ['miniaturas', 'coluna', 'imagem', 'anexo'],
    defaultValue: 'thumbnails',
    options: [
      {
        value: 'thumbnails',
        label: 'Miniaturas',
        description: 'Mantém a grade atual com dimensões fixas.',
      },
      {
        value: 'column',
        label: 'Largura da nota',
        description: 'Uma imagem por linha, até a largura da coluna.',
      },
    ],
    get: () => appState.get().noteImageLayout,
    set: (value) => setNoteImageLayout(value as NoteImageLayout),
  },
  {
    id: 'notes.auto-open-blank-editor',
    section: 'notes',
    control: 'toggle',
    controlId: 'settings-auto-open-blank-editor',
    label: 'Abrir editor em branco',
    description:
      'Ao acessar uma coleção, abre automaticamente um documento em branco no editor.',
    keywords: ['editor', 'documento', 'branco', 'coleção', 'abrir'],
    defaultValue: false,
    get: getAutoOpenBlankEditor,
    set: setAutoOpenBlankEditor,
  },
  {
    id: 'notes.auto-tag-suggestions',
    section: 'notes',
    control: 'toggle',
    controlId: 'settings-auto-tag-suggestions',
    label: 'Sugestões automáticas de tags',
    description:
      'Mostra sugestões de tags nas notas com base no conteúdo, sem atribuí-las automaticamente.',
    keywords: ['tag', 'sugestão', 'automático', 'conteúdo'],
    defaultValue: true,
    get: getAutoTagSuggestions,
    set: setAutoTagSuggestions,
  },
  {
    id: 'notes.auto-assign-tags',
    section: 'notes',
    control: 'toggle',
    controlId: 'settings-auto-assign-tags',
    label: 'Atribuir tags automaticamente',
    description:
      'Adiciona até 3 tags por nota usando as sugestões mais relevantes. Requer sugestões automáticas ativadas.',
    keywords: ['tag', 'atribuição', 'automático', 'sugestão'],
    defaultValue: false,
    get: getAutoAssignTags,
    set: setAutoAssignTags,
  },
];

/**
 * Preferência de domínio mantida fora do registry para preservar o contrato
 * existente de SETTINGS_DEFINITIONS e settingsForSection.
 */
export const domainTagSetting: SettingDefinition = {
  id: 'notes.auto-domain-tags',
  section: 'notes',
  control: 'toggle',
  controlId: 'settings-auto-domain-tags',
  label: 'Tags automáticas de domínio',
  description:
    'Adiciona uma tag com o domínio de cada link encontrado na nota.',
  keywords: ['tag', 'link', 'url', 'domínio', 'automático'],
  defaultValue: true,
  get: getAutoDomainTags,
  set: setAutoDomainTags,
};
