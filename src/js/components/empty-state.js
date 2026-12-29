import { el } from '../utils/dom.js';

export function createEmptyState({
  title = 'Belum ada data',
  description = '',
  actionLabel = '',
  onAction = null,
} = {}) {
  return el(
    'div',
    { class: 'empty-state' },
    el(
      'div',
      { class: 'empty-state-mark', 'aria-hidden': 'true' },
      el('span', { html: '<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13h5l1.5 3h5L16 13h5"/><path d="M5 5h14l2 8v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5l2-8z"/></svg>' })
    ),
    el('h3', { class: 'empty-state-title' }, title),
    description ? el('p', { class: 'empty-state-desc' }, description) : null,
    onAction
      ? el('button', { type: 'button', class: 'btn btn-primary', onClick: onAction }, actionLabel || 'Tambah')
      : null
  );
}
