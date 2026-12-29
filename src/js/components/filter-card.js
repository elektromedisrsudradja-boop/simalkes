import { FilterOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons-svg';
import { el } from '../utils/dom.js';

const MOBILE_QUERY = '(max-width: 720px)';

function iconSvg(def, size = 14) {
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

function antIcon(def, size = 14, className = 'ant-icon') {
  return el('span', { class: className, 'aria-hidden': 'true', html: iconSvg(def, size) });
}

export function createFilterCard({ fields, resetButton = null }) {
  const grid = el('div', { class: 'filter-grid' }, ...fields);
  const countBadge = el('span', { class: 'filter-count', hidden: true });
  const toggleButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-secondary btn-sm filter-toggle',
      'aria-expanded': 'true',
    },
    antIcon(FilterOutlined, 14),
    el('span', {}, 'Filter'),
    countBadge
  );

  if (resetButton) {
    resetButton.classList.add('btn-sm');
    resetButton.classList.add('filter-reset');
    resetButton.prepend(antIcon(ReloadOutlined, 13));
  }

  // Ikon kaca pembesar ala Ant Design pada kolom pencarian.
  const searchInput = grid.querySelector('.filter-search input');
  if (searchInput) {
    searchInput.parentNode.insertBefore(antIcon(SearchOutlined, 14, 'ant-icon filter-search-icon'), searchInput);
  }

  const card = el(
    'section',
    { class: 'card filter-card' },
    el(
      'div',
      { class: 'filter-head' },
      el('h2', { class: 'filter-title' }, antIcon(FilterOutlined, 15), el('span', {}, 'Filter')),
      el('div', { class: 'filter-actions' }, resetButton, toggleButton)
    ),
    grid
  );

  function setCollapsed(collapsed) {
    card.classList.toggle('is-collapsed', collapsed);
    toggleButton.setAttribute('aria-expanded', String(!collapsed));
  }

  function countActive() {
    let count = 0;
    for (const control of grid.querySelectorAll('input, select, textarea')) {
      if (control.type === 'checkbox') {
        if (control.checked) count += 1;
        continue;
      }
      const value = control.value.trim();
      if (!value) continue;
      if (control.dataset.filterDefault === value) continue;
      count += 1;
    }
    return count;
  }

  function update() {
    const count = countActive();
    countBadge.textContent = count ? String(count) : '';
    countBadge.hidden = count === 0;
    if (resetButton) resetButton.hidden = count === 0;
  }

  toggleButton.addEventListener('click', () => {
    setCollapsed(!card.classList.contains('is-collapsed'));
  });
  grid.addEventListener('change', update);
  grid.addEventListener('input', update);
  if (resetButton) {
    resetButton.addEventListener('click', () => setTimeout(update, 0));
  }

  if (window.matchMedia && window.matchMedia(MOBILE_QUERY).matches) {
    setCollapsed(true);
  }
  update();

  return card;
}
