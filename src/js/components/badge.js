import { el } from '../utils/dom.js';

export function createBadge(label, tone = 'neutral') {
  return el('span', { class: `badge badge-${tone}` }, label);
}
