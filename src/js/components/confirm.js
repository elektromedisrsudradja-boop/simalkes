import { CloseCircleFilled, ExclamationCircleFilled } from '@ant-design/icons-svg';
import { el } from '../utils/dom.js';

function iconSvg(def, size = 22) {
  const svg = def?.icon;
  if (!svg) return '';
  const viewBox = svg.attrs?.viewBox || '0 0 1024 1024';
  const children = (svg.children || [])
    .map((child) => {
      const attrs = Object.entries(child.attrs || {})
        .map(([key, value]) => `${key}="${String(value).replace(/"/g, '&quot;')}"`)
        .join(' ');
      return `<${child.tag} ${attrs}></${child.tag}>`;
    })
    .join('');
  return `<svg viewBox="${viewBox}" width="${size}" height="${size}" fill="currentColor" aria-hidden="true" focusable="false">${children}</svg>`;
}

// Dialog konfirmasi bergaya Ant Design Modal.confirm.
export function confirmDialog({
  title = 'Konfirmasi',
  message = '',
  confirmLabel = 'Lanjutkan',
  cancelLabel = 'Batal',
  danger = false,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    const previousFocus = document.activeElement;
    const titleId = `confirm-title-${Date.now()}`;
    const descId = `confirm-desc-${Date.now()}`;

    function finish(value) {
      if (settled) return;
      settled = true;
      document.removeEventListener('keydown', onKeydown);
      overlay.remove();
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
      resolve(value);
    }

    function onKeydown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        finish(false);
      }
    }

    const cancelButton = el(
      'button',
      { type: 'button', class: 'btn ant-confirm-btn', onClick: () => finish(false) },
      cancelLabel
    );
    const okButton = el(
      'button',
      {
        type: 'button',
        class: `btn ant-confirm-btn ${danger ? 'ant-confirm-btn-danger' : 'ant-confirm-btn-primary'}`,
        onClick: () => finish(true),
      },
      confirmLabel
    );

    const iconType = danger ? CloseCircleFilled : ExclamationCircleFilled;
    const iconTone = danger ? 'danger' : 'warning';

    const dialog = el(
      'div',
      {
        class: 'ant-modal ant-modal-confirm',
        role: 'alertdialog',
        'aria-modal': 'true',
        'aria-labelledby': titleId,
        'aria-describedby': descId,
      },
      el(
        'div',
        { class: 'ant-modal-confirm-body' },
        el('span', {
          class: `ant-confirm-icon ant-confirm-icon-${iconTone}`,
          'aria-hidden': 'true',
          html: iconSvg(iconType, 22),
        }),
        el(
          'div',
          { class: 'ant-modal-confirm-paragraph' },
          el('div', { class: 'ant-modal-confirm-title', id: titleId }, title),
          message ? el('div', { class: 'ant-modal-confirm-content', id: descId }, message) : null
        )
      ),
      el('div', { class: 'ant-modal-confirm-btns' }, cancelButton, okButton)
    );

    const overlay = el(
      'div',
      {
        class: 'panel-overlay panel-overlay-modal ant-modal-root',
        onClick: (event) => {
          if (event.target === overlay) finish(false);
        },
      },
      dialog
    );

    document.addEventListener('keydown', onKeydown);
    document.body.append(overlay);
    okButton.focus();
  });
}
