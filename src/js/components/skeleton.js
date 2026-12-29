import { el } from '../utils/dom.js';

export function createSkeleton({ lines = 3, label = 'Memuat...' } = {}) {
  const node = el('div', { class: 'skeleton', role: 'status', 'aria-label': label });
  for (let i = 0; i < lines; i += 1) {
    node.append(el('div', { class: 'skeleton-line' }));
  }
  return node;
}
