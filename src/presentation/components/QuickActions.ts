export interface QuickActionsOptions {
  documentId: string;
  groupId?: string;
  groupLabel?: string;
  badgeId?: string;
  controls?: string;
  expanded?: boolean;
  imageId?: string;
  audioId?: string;
  linkId?: string;
  pasteEnabled?: boolean;
  variant?: 'fab' | 'composer';
}

export interface EnrichmentActionsOptions {
  pasteEnabled: boolean;
}

/**
 * Toolbar de enriquecimento do compositor da coleção.
 * Usa uma família de classes própria (`chain-enrichment-action__*`) para não
 * interferir nos seletores globais das quick actions do pill/footer.
 */
export function renderEnrichmentActions(
  options: EnrichmentActionsOptions
): string {
  const { pasteEnabled } = options;

  const pasteAction = pasteEnabled
    ? `<button class="chain-enrichment-action" data-enrichment-action="paste"
         type="button"
         aria-label="Colar texto como nova nota"
         title="Colar texto da área de transferência">
         <span class="chain-enrichment-action__icon-wrap">
           <span class="material-symbols-rounded chain-enrichment-action__icon"
             aria-hidden="true">content_paste_go</span>
         </span>
         <span class="chain-enrichment-action__label">Colar</span>
       </button>`
    : `<button class="chain-enrichment-action" data-enrichment-action="paste"
         type="button" disabled
         aria-label="Link, em breve" title="Em breve">
         <span class="chain-enrichment-action__icon-wrap">
           <span class="material-symbols-rounded chain-enrichment-action__icon"
             aria-hidden="true">link</span>
         </span>
         <span class="chain-enrichment-action__label">Link</span>
       </button>`;

  return `
    <div class="chain-enrichment-actions" role="group"
      aria-label="Adicionar conteúdo à nota">
      <button class="chain-enrichment-action" data-enrichment-action="image"
        type="button" disabled
        aria-label="Imagem, em breve" title="Em breve">
        <span class="chain-enrichment-action__icon-wrap">
          <span class="material-symbols-rounded chain-enrichment-action__icon"
            aria-hidden="true">add_photo_alternate</span>
        </span>
        <span class="chain-enrichment-action__label">Imagem</span>
      </button>
      <button class="chain-enrichment-action" data-enrichment-action="audio"
        type="button" disabled
        aria-label="Áudio, em breve" title="Em breve">
        <span class="chain-enrichment-action__icon-wrap">
          <span class="material-symbols-rounded chain-enrichment-action__icon"
            aria-hidden="true">mic</span>
        </span>
        <span class="chain-enrichment-action__label">Áudio</span>
      </button>
      ${pasteAction}
    </div>
  `;
}

export function renderQuickActions(options: QuickActionsOptions): string {
  const {
    documentId,
    groupId,
    groupLabel = 'Adicionar conteúdo',
    badgeId,
    controls,
    expanded,
    imageId,
    audioId,
    linkId,
    pasteEnabled = false,
    variant = 'fab',
  } = options;

  const groupIdAttribute = groupId ? ` id="${groupId}"` : '';
  const variantClass = variant === 'composer' ? ' chain-quick-actions--composer' : '';
  const imageIdAttribute = imageId ? ` id="${imageId}"` : '';
  const audioIdAttribute = audioId ? ` id="${audioId}"` : '';
  const linkIdAttribute = linkId ? ` id="${linkId}"` : '';
  const badge = badgeId
    ? `<span class="chain-quick-action__badge" id="${badgeId}" hidden aria-hidden="true"></span>`
    : '';
  const controlsAttribute = controls ? ` aria-controls="${controls}"` : '';
  const expandedAttribute =
    typeof expanded === 'boolean' ? ` aria-expanded="${expanded}"` : '';
  const pasteAction = pasteEnabled
    ? `
      <button class="chain-quick-action"${linkIdAttribute} type="button"
        title="Colar texto da área de transferência"
        aria-label="Colar texto como nova nota">
        <span class="chain-quick-action__icon-wrap">
          <span class="material-symbols-rounded chain-quick-action__icon" aria-hidden="true">content_paste_go</span>
        </span>
        <span class="chain-quick-action__label">Colar</span>
      </button>
    `
    : '';
  const fallbackLinkAction = pasteEnabled
    ? ''
    : `
      <button class="chain-quick-action"${linkIdAttribute} type="button" disabled title="Em breve" aria-label="Link, em breve">
        <span class="chain-quick-action__icon-wrap">
          <span class="material-symbols-rounded chain-quick-action__icon" aria-hidden="true">link</span>
        </span>
        <span class="chain-quick-action__label">Link</span>
      </button>
    `;

  return `
    <div class="chain-quick-actions${variantClass}"${groupIdAttribute} role="group" aria-label="${groupLabel}">
      <button class="chain-quick-action chain-quick-action--primary" id="${documentId}" type="button"
        aria-label="Documento"${controlsAttribute}${expandedAttribute}>
        <span class="chain-quick-action__icon-wrap">
          <span class="material-symbols-rounded chain-quick-action__icon" aria-hidden="true">note_add</span>
          ${badge}
        </span>
        <span class="chain-quick-action__label">Documento</span>
      </button>
      ${pasteAction}
      <button class="chain-quick-action"${imageIdAttribute} type="button" disabled title="Em breve" aria-label="Imagem, em breve">
        <span class="chain-quick-action__icon-wrap">
          <span class="material-symbols-rounded chain-quick-action__icon" aria-hidden="true">add_photo_alternate</span>
        </span>
        <span class="chain-quick-action__label">Imagem</span>
      </button>
      <button class="chain-quick-action"${audioIdAttribute} type="button" disabled title="Em breve" aria-label="Áudio, em breve">
        <span class="chain-quick-action__icon-wrap">
          <span class="material-symbols-rounded chain-quick-action__icon" aria-hidden="true">mic</span>
        </span>
        <span class="chain-quick-action__label">Áudio</span>
      </button>
      ${fallbackLinkAction}
    </div>
  `;
}
