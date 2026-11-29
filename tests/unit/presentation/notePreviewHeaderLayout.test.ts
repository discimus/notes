import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NoteDTO } from '@application/dto/index.js';
import { formatDateFull, formatTime } from '@shared/utilities/index.js';
import { renderNotePreview } from '@presentation/components/NotePreview.js';

const createdAt = '2026-01-02T10:00:00.000Z';

function note(): NoteDTO {
  return {
    id: 'note-1',
    content: 'Conteudo',
    chainId: 'chain-1',
    position: 1,
    role: 'tail',
    createdAt,
    updatedAt: createdAt,
  };
}

function mountHost(): HTMLElement {
  const host = document.createElement('aside');
  document.body.appendChild(host);
  return host;
}

describe('NotePreview - header com data da nota', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('usa a data completa como heading e mantém o título apenas para leitores de tela', () => {
    const host = mountHost();

    renderNotePreview(host, {
      chainId: 'chain-1',
      chainTitle: 'Projeto principal',
      note: note(),
    });

    const headerDate = host.querySelector<HTMLElement>(
      '.timeline-preview__header-date'
    );
    const title = host.querySelector<HTMLElement>('.timeline-preview__title');

    expect(host.querySelector('.timeline-preview__eyebrow')).toBeNull();
    expect(headerDate?.tagName).toBe('TIME');
    expect(headerDate?.getAttribute('role')).toBe('heading');
    expect(headerDate?.getAttribute('aria-level')).toBe('2');
    expect(headerDate?.getAttribute('datetime')).toBe(createdAt);
    expect(headerDate?.textContent).toBe(
      `${formatDateFull(createdAt)} \u00b7 ${formatTime(createdAt)}`
    );

    expect(title?.textContent).toBe('Projeto principal');
    expect(title?.classList.contains('sr-only')).toBe(true);
  });

  it('agrupa navegação e fechar no header e exibe o contador de posição', () => {
    const host = mountHost();
    const onClose = vi.fn();

    renderNotePreview(
      host,
      {
        chainId: 'chain-1',
        chainTitle: 'Projeto',
        note: note(),
      },
      {
        onClose,
        navigationPlacement: 'header',
        navigation: {
          hasPrevious: true,
          hasNext: true,
          currentIndex: 1,
          total: 5,
          onPrevious: vi.fn(),
          onNext: vi.fn(),
        },
      }
    );

    const controls = host.querySelector<HTMLElement>(
      '.timeline-preview__header-controls'
    );
    const nav = host.querySelector<HTMLElement>('.timeline-preview__note-nav');
    const counter = host.querySelector<HTMLElement>(
      '.timeline-preview__nav-counter'
    );
    const close = host.querySelector<HTMLElement>('.timeline-preview__close');

    expect(controls?.contains(nav)).toBe(true);
    expect(controls?.contains(close)).toBe(true);
    expect(counter?.textContent).toBe('2 / 5');
    expect(counter?.getAttribute('aria-live')).toBe('polite');
    expect(counter?.getAttribute('aria-atomic')).toBe('true');
    expect([...(nav?.children ?? [])]).toEqual([
      nav?.querySelector('[data-preview-nav="previous"]'),
      counter,
      nav?.querySelector('[data-preview-nav="next"]'),
    ]);
    expect(host.querySelector('.timeline-preview__footer')).toBeNull();

    close?.click();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renderiza a ação inline-primary dentro do conteúdo com botão preenchido', () => {
    const host = mountHost();
    const onEdit = vi.fn();

    renderNotePreview(
      host,
      {
        chainId: 'chain-1',
        chainTitle: 'Projeto',
        note: note(),
      },
      {
        action: {
          label: 'Editar nota',
          icon: 'edit',
          variant: 'inline-primary',
          onClick: onEdit,
        },
      }
    );

    const scroll = host.querySelector<HTMLElement>('.timeline-preview__scroll');
    const inline = host.querySelector<HTMLElement>(
      '.timeline-preview__actions--inline'
    );
    const button = inline?.querySelector<HTMLButtonElement>('.btn');

    expect(scroll?.contains(inline)).toBe(true);
    expect(button?.classList.contains('btn-filled')).toBe(true);
    expect(button?.classList.contains('btn-tonal')).toBe(false);
    expect(host.querySelector('.timeline-preview__footer')).toBeNull();
    expect(host.querySelector('.timeline-preview__actions--fab')).toBeNull();
    expect(host.classList.contains('timeline-preview--with-fab')).toBe(false);

    button?.click();
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});
