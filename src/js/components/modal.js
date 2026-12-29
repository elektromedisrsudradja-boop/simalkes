import { el } from '../utils/dom.js';

function openPanel({ title, content, footer = null, variant = 'modal', size = 'md', onClose = null }) {
  const previousFocus = document.activeElement;
  const titleId = `panel-title-${Date.now()}`;

  function close() {
    document.removeEventListener('keydown', onKeydown);
    overlay.remove();
    if (previousFocus && typeof previousFocus.focus === 'function') {
      previousFocus.focus();
    }
    if (typeof onClose === 'function') onClose();
  }

  function onKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    }
  }

  const closeButton = el(
    'button',
    { type: 'button', class: 'icon-button panel-close', 'aria-label': 'Tutup', onClick: close },
    '×'
  );

  const panel = el(
    'div',
    {
      class: `panel panel-${variant} panel-${size}`,
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': titleId,
    },
    el('div', { class: 'panel-header' }, el('h2', { class: 'panel-title', id: titleId }, title), closeButton),
    el('div', { class: 'panel-body' }, content),
    footer ? el('div', { class: 'panel-footer' }, footer) : null
  );

  const overlay = el(
    'div',
    {
      class: `panel-overlay panel-overlay-${variant}`,
      onClick: (event) => {
        if (event.target === overlay) close();
      },
    },
    panel
  );

  document.addEventListener('keydown', onKeydown);
  document.body.append(overlay);

  const focusTarget = panel.querySelector('input, select, textarea, button:not(.panel-close)') || closeButton;
  focusTarget.focus();

  return { close, overlay, panel };
}

export function openModal(options = {}) {
  return openPanel({ ...options, variant: 'modal' });
}

export function openDrawer(options = {}) {
  return openPanel({ ...options, variant: 'drawer' });
}
