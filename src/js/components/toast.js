import { CheckCircleFilled, CloseCircleFilled, ExclamationCircleFilled, InfoCircleFilled } from '@ant-design/icons-svg';
import { el } from '../utils/dom.js';

let container = null;

const TYPE_ICON = {
  success: CheckCircleFilled,
  danger: CloseCircleFilled,
  warning: ExclamationCircleFilled,
  info: InfoCircleFilled,
};

function iconSvg(def, size = 16) {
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

function getContainer() {
  if (!container || !container.isConnected) {
    container = el('div', { class: 'toast-container', 'aria-live': 'polite' });
    document.body.append(container);
  }
  return container;
}

// Notifikasi bergaya Ant Design message: muncul di atas tengah, hilang otomatis.
export function showToast(message, { type = 'info', duration = 3500 } = {}) {
  const icon = el('span', {
    class: `toast-icon toast-icon-${type}`,
    'aria-hidden': 'true',
    html: iconSvg(TYPE_ICON[type] || TYPE_ICON.info, 16),
  });

  const node = el(
    'div',
    { class: `toast toast-${type}`, role: type === 'danger' ? 'alert' : 'status' },
    icon,
    el('span', { class: 'toast-message' }, message)
  );

  getContainer().append(node);

  if (duration > 0) {
    setTimeout(() => {
      node.classList.add('is-leaving');
      setTimeout(() => node.remove(), 200);
    }, duration);
  }
  return node;
}
