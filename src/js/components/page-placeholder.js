import { el } from '../utils/dom.js';
import { createEmptyState } from './empty-state.js';

export function createPageHeader({ title, description = '', actions = null }) {
  return el(
    'div',
    { class: 'page-header' },
    el(
      'div',
      {},
      el('h1', { class: 'page-title' }, title),
      description ? el('p', { class: 'page-desc' }, description) : null
    ),
    actions ? el('div', { class: 'page-actions' }, actions) : null
  );
}

export function createPlaceholderPage({ title, description, note }) {
  return el(
    'section',
    { class: 'page' },
    createPageHeader({ title, description }),
    el('div', { class: 'card' }, createEmptyState({ title: 'Halaman siap', description: note }))
  );
}
