import { el } from '../utils/dom.js';
import { createEmptyState } from './empty-state.js';

export function createDataTable({
  columns = [],
  rows = [],
  emptyTitle = 'Belum ada data',
  emptyDescription = '',
  caption = '',
} = {}) {
  if (!rows.length) {
    return createEmptyState({ title: emptyTitle, description: emptyDescription });
  }

  const thead = el(
    'thead',
    {},
    el(
      'tr',
      {},
      columns.map((col) => el('th', { scope: 'col', class: col.className || '' }, col.label))
    )
  );

  const tbody = el(
    'tbody',
    {},
    rows.map((row) =>
      el(
        'tr',
        {},
        columns.map((col) => {
          const cell = el('td', { class: col.className || '' });
          const value = typeof col.render === 'function' ? col.render(row) : row[col.key];
          if (value instanceof Node) cell.append(value);
          else cell.textContent = value ?? '—';
          return cell;
        })
      )
    )
  );

  return el(
    'div',
    { class: 'table-wrap' },
    el(
      'table',
      { class: 'data-table' },
      caption ? el('caption', { class: 'sr-only' }, caption) : null,
      thead,
      tbody
    )
  );
}
