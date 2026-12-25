import { getInputFieldCss } from './inputFieldCss';
import { getSharedBackdropMotionCss } from './sharedBackdropMotionCss';
import { getModalMotionCss } from './modalMotionCss';
import { getSurfaceMaterialCss } from './surfaceMaterialCss';
import { getFlatWorkflowCss } from './flatWorkflowCss';

function getModalHostShellCss(): string {
    return `
${getInputFieldCss()}
.mock-modal-host {
  position: fixed;
  inset: 0;
  z-index: var(--aimd-z-tooltip);
  pointer-events: none;
}

.mock-modal-overlay {
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  padding: var(--aimd-space-5);
  background: var(--aimd-workspace-scrim);
  pointer-events: auto;
}

.mock-modal {
  --_modal-accent: var(--aimd-text-accent);
  --_modal-accent-soft: var(--aimd-interactive-selected);
  --_modal-accent-border: color-mix(in srgb, var(--aimd-interactive-primary) 24%, var(--aimd-border-default));
  --_modal-width: min(var(--_modal-content-max-width, 520px), 100%);
  --_modal-max-height: min(var(--_modal-content-max-height, 680px), calc(100dvh - var(--aimd-space-5) * 2));
  --_modal-icon-size: var(--aimd-size-control-action-panel);
  --_modal-content-gap: calc(var(--aimd-space-3) + var(--aimd-space-1) / 2);
  --_modal-content-padding: var(--aimd-space-5);
  width: var(--_modal-width);
  max-width: var(--_modal-width);
  max-height: var(--_modal-max-height);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.mock-modal[data-kind="info"] {
  --_modal-accent-border: color-mix(in srgb, var(--aimd-state-info-border) 72%, transparent);
}

.mock-modal[data-kind="warning"] {
  --_modal-accent: var(--aimd-color-warning);
  --_modal-accent-soft: color-mix(in srgb, var(--aimd-color-warning) 14%, transparent);
  --_modal-accent-border: color-mix(in srgb, var(--aimd-color-warning) 26%, var(--aimd-border-default));
}

.mock-modal[data-kind="error"] {
  --_modal-accent: var(--aimd-state-error-border);
  --_modal-accent-soft: color-mix(in srgb, var(--aimd-state-error-border) 14%, transparent);
  --_modal-accent-border: color-mix(in srgb, var(--aimd-state-error-border) 32%, var(--aimd-border-default));
}

.mock-modal__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--aimd-panel-header-gap);
  padding: var(--aimd-panel-header-padding-block) var(--aimd-panel-header-padding-inline);
  border-bottom: 1px solid color-mix(in srgb, var(--aimd-border-default) 74%, transparent);
}

.mock-modal__title-wrap,
.mock-modal__title-copy,
.mock-modal__kind-icon,
.mock-modal__footer {
  display: flex;
}

.mock-modal__title-wrap {
  align-items: center;
  gap: var(--aimd-space-3);
  min-width: 0;
}

.mock-modal__title-copy {
  flex-direction: column;
  align-items: flex-start;
  gap: var(--aimd-space-1);
  min-width: 0;
}

.mock-modal__title-copy strong {
  font-size: var(--aimd-modal-title-size);
  font-weight: var(--aimd-modal-title-weight);
  line-height: var(--aimd-panel-title-line-height);
  color: var(--aimd-text-primary);
}

.mock-modal__kind-icon {
  width: var(--_modal-icon-size);
  height: var(--_modal-icon-size);
  align-items: center;
  justify-content: center;
  border-radius: var(--aimd-radius-lg);
  color: var(--_modal-accent);
  background: var(--_modal-accent-soft);
  border: 1px solid var(--_modal-accent-border);
  flex: 0 0 auto;
}

.mock-modal__kind-icon .aimd-icon,
.mock-modal__kind-icon .aimd-icon svg,
.mock-modal__close .aimd-icon,
.mock-modal__close .aimd-icon svg {
  width: var(--aimd-size-control-glyph-panel);
  height: var(--aimd-size-control-glyph-panel);
}

.mock-modal__close,
.mock-modal__button {
  all: unset;
  box-sizing: border-box;
  cursor: pointer;
}

.mock-modal__close {
  width: var(--aimd-size-control-icon-panel);
  height: var(--aimd-size-control-icon-panel);
  border-radius: var(--aimd-radius-full);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--aimd-button-icon-text);
  border: 1px solid transparent;
  flex: 0 0 auto;
}

.mock-modal__close:hover {
  background: var(--aimd-button-icon-hover);
  color: var(--aimd-button-icon-text-hover);
}

.mock-modal__close:active {
  background: var(--aimd-button-icon-active);
  color: var(--aimd-button-icon-text-hover);
}

.mock-modal__button--secondary:active {
  background: color-mix(in srgb, var(--aimd-button-secondary-hover) 78%, var(--aimd-button-icon-active));
}

.mock-modal__content {
  display: grid;
  gap: var(--_modal-content-gap);
  padding: var(--_modal-content-padding);
  overflow: auto;
  min-height: 0;
}

.mock-modal__message {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-size: var(--aimd-text-item);
  line-height: var(--aimd-leading-reading);
  color: var(--aimd-text-secondary);
}

.merge-section {
  display: grid;
  gap: var(--_modal-content-gap);
  padding: var(--_modal-content-gap);
}

.merge-section__heading {
  font-size: var(--aimd-text-item);
  line-height: var(--aimd-leading-normal);
  font-weight: var(--aimd-font-semibold);
  color: var(--aimd-text-secondary);
}

.merge-entry__top {
  display: flex;
  align-items: center;
}

.merge-summary {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--aimd-space-3);
}

.merge-summary-item {
  min-width: 0;
  padding: var(--aimd-space-2) var(--_modal-content-gap);
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  overflow-wrap: anywhere;
  gap: var(--aimd-space-2);
}

.merge-summary-item__label,
.merge-entry p {
  margin: 0;
  font-size: var(--aimd-text-sm);
  line-height: 1.5;
  color: var(--aimd-text-secondary);
}

.merge-summary-item strong,
.merge-entry__top strong {
  font-size: var(--aimd-text-base);
  line-height: 1.35;
  color: var(--aimd-text-primary);
}

.merge-entry-list {
  display: grid;
  gap: calc(var(--aimd-space-2) + var(--aimd-space-1) / 2);
}

.merge-entry {
  padding: var(--_modal-content-gap) var(--aimd-space-4);
  display: grid;
  gap: var(--aimd-space-2);
}

.merge-entry__top {
  justify-content: space-between;
  gap: var(--aimd-space-3);
}

.merge-entry-status {
  padding: calc(var(--aimd-space-1) / 2) var(--aimd-space-2);
  border-radius: var(--aimd-radius-full);
  font-size: var(--aimd-text-xs);
  line-height: 1.5;
  border: 1px solid color-mix(in srgb, var(--aimd-border-default) 74%, transparent);
  background: color-mix(in srgb, var(--aimd-bg-primary) 92%, transparent);
  color: var(--aimd-text-secondary);
}

.merge-entry-status[data-status="duplicate"] {
  color: var(--aimd-color-warning);
  border-color: color-mix(in srgb, var(--aimd-color-warning) 26%, transparent);
  background: color-mix(in srgb, var(--aimd-color-warning) 10%, transparent);
}

.merge-entry-status[data-status="rename"] {
  color: var(--aimd-text-accent);
  border-color: color-mix(in srgb, var(--aimd-interactive-primary) 22%, transparent);
  background: color-mix(in srgb, var(--aimd-interactive-primary) 10%, transparent);
}

.merge-entry-status[data-status="import"] {
  color: var(--aimd-state-success-text);
  border-color: color-mix(in srgb, var(--aimd-state-success-border) 22%, transparent);
  background: color-mix(in srgb, var(--aimd-state-success-border) 10%, transparent);
}

@media (max-width: 560px) {
  .merge-summary {
    grid-template-columns: 1fr;
  }
}

.mock-modal__input {
  width: 100%;
  font-size: var(--aimd-text-item);
  line-height: var(--aimd-leading-normal);
  min-height: var(--aimd-size-control-action-panel);
  padding: calc(var(--aimd-space-2) + var(--aimd-space-1) / 2) var(--aimd-space-3);
}

.mock-modal__error {
  font-size: var(--aimd-text-sm);
  line-height: var(--aimd-leading-normal);
  color: var(--aimd-color-danger);
}

.mock-modal__footer {
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: var(--aimd-panel-footer-gap);
  padding: var(--aimd-panel-footer-padding-block) var(--aimd-panel-footer-padding-inline);
  border-top: 1px solid color-mix(in srgb, var(--aimd-border-default) 74%, transparent);
}

.mock-modal__button {
  flex: 0 0 auto;
  max-width: 100%;
  white-space: normal;
  overflow-wrap: anywhere;
  min-height: var(--aimd-size-control-action-panel);
  padding: 0 var(--aimd-space-4);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: var(--aimd-text-sm);
  line-height: var(--aimd-leading-label);
  font-weight: var(--aimd-font-medium);
}

.mock-modal__close:focus-visible,
.mock-modal__button:focus-visible,
.mock-modal__input:focus-visible {
  outline: 2px solid var(--aimd-focus-ring);
  outline-offset: 2px;
}
${getSurfaceMaterialCss()}
${getFlatWorkflowCss()}
`;
}

export function getModalHostCss(): string {
    return `
${getSharedBackdropMotionCss()}
${getModalMotionCss()}
${getModalHostShellCss()}
`;
}
