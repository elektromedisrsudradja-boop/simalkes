import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createBadge } from '../../components/badge.js';
import { createSkeleton } from '../../components/skeleton.js';
import { createEmptyState } from '../../components/empty-state.js';
import { createField } from '../../components/field.js';
import { createFilterCard } from '../../components/filter-card.js';
import { toFriendlyError } from '../../utils/errors.js';
import { listCategories, listRooms } from '../../services/master.service.js';
import { listAssets } from '../../services/asset.service.js';
import {
  CONDITION_OPTIONS,
  USAGE_OPTIONS,
  optionLabel,
  optionTone,
  calibrationStatusMeta,
} from '../../utils/labels.js';

const PAGE_SIZE = 10;

export function renderInventory({ navigate, query }) {
  const state = {
    search: query?.q || '',
    categoryId: query?.category || '',
    roomId: query?.room || '',
    condition: query?.condition || '',
    usage: query?.usage || '',
    calibrationRequired: query?.calibration || '',
    archived: query?.archived || 'active',
    sort: 'name',
    direction: 'asc',
    page: 1,
  };

  let requestId = 0;
  let searchTimer = null;

  const addButton = el(
    'button',
    { type: 'button', class: 'btn btn-primary', onClick: () => navigate('/inventaris/baru') },
    'Tambah alat'
  );

  const importButton = el(
    'button',
    { type: 'button', class: 'btn btn-secondary', onClick: () => navigate('/inventaris/import') },
    'Import Excel'
  );

  const searchInput = el('input', {
    type: 'search',
    placeholder: 'Cari kode, nama, merek, model, SN, ruangan...',
  });
  searchInput.value = state.search;
  const searchField = createField({ label: 'Pencarian', name: 'filter-search', control: searchInput });

  const categorySelect = el('select', {}, el('option', { value: '' }, 'Semua kategori'));
  const categoryField = createField({ label: 'Kategori', name: 'filter-category', control: categorySelect });

  const roomSelect = el('select', {}, el('option', { value: '' }, 'Semua ruangan'));
  const roomField = createField({ label: 'Ruangan', name: 'filter-room', control: roomSelect });

  const conditionSelect = el(
    'select',
    {},
    el('option', { value: '' }, 'Semua kondisi'),
    CONDITION_OPTIONS.map((option) => el('option', { value: option.value }, option.label))
  );
  const conditionField = createField({ label: 'Kondisi', name: 'filter-condition', control: conditionSelect });

  const usageSelect = el(
    'select',
    {},
    el('option', { value: '' }, 'Semua status'),
    USAGE_OPTIONS.map((option) => el('option', { value: option.value }, option.label))
  );
  const usageField = createField({ label: 'Status penggunaan', name: 'filter-usage', control: usageSelect });

  const calibrationSelect = el(
    'select',
    {},
    el('option', { value: '' }, 'Semua'),
    el('option', { value: 'yes' }, 'Wajib kalibrasi'),
    el('option', { value: 'no' }, 'Tidak wajib')
  );
  const calibrationField = createField({
    label: 'Wajib kalibrasi',
    name: 'filter-calibration',
    control: calibrationSelect,
  });

  const archivedSelect = el(
    'select',
    {},
    el('option', { value: 'active' }, 'Aktif'),
    el('option', { value: 'archived' }, 'Arsip'),
    el('option', { value: 'all' }, 'Semua')
  );
  archivedSelect.dataset.filterDefault = 'active';
  archivedSelect.value = state.archived;
  conditionSelect.value = state.condition;
  usageSelect.value = state.usage;
  calibrationSelect.value = state.calibrationRequired;
  const archivedField = createField({ label: 'Tampilan data', name: 'filter-archived', control: archivedSelect });

  const resetButton = el(
    'button',
    { type: 'button', class: 'btn btn-secondary', onClick: resetFilters },
    'Reset filter'
  );

  const tableHost = el('div', { class: 'inventory-table' });
  const paginationHost = el('div', { class: 'pagination' });

  searchField.wrapper.classList.add('filter-search');

  const filtersCard = createFilterCard({
    fields: [
      searchField.wrapper,
      categoryField.wrapper,
      roomField.wrapper,
      conditionField.wrapper,
      usageField.wrapper,
      calibrationField.wrapper,
      archivedField.wrapper,
    ],
    resetButton,
  });

  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = searchInput.value.trim();
      state.page = 1;
      load();
    }, 300);
  });

  searchInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    clearTimeout(searchTimer);
    state.search = searchInput.value.trim();
    state.page = 1;
    load();
  });

  function bindSelect(select, key) {
    select.addEventListener('change', () => {
      state[key] = select.value;
      state.page = 1;
      load();
    });
  }

  bindSelect(categorySelect, 'categoryId');
  bindSelect(roomSelect, 'roomId');
  bindSelect(conditionSelect, 'condition');
  bindSelect(usageSelect, 'usage');
  bindSelect(calibrationSelect, 'calibrationRequired');
  bindSelect(archivedSelect, 'archived');

  function resetFilters() {
    clearTimeout(searchTimer);
    state.search = '';
    state.categoryId = '';
    state.roomId = '';
    state.condition = '';
    state.usage = '';
    state.calibrationRequired = '';
    state.archived = 'active';
    state.page = 1;
    searchInput.value = '';
    categorySelect.value = '';
    roomSelect.value = '';
    conditionSelect.value = '';
    usageSelect.value = '';
    calibrationSelect.value = '';
    archivedSelect.value = 'active';
    load();
  }

  function changeSort(key) {
    if (state.sort === key) {
      state.direction = state.direction === 'asc' ? 'desc' : 'asc';
    } else {
      state.sort = key;
      state.direction = 'asc';
    }
    state.page = 1;
    load();
  }

  function goToPage(page) {
    state.page = page;
    load();
  }

  function thSort(key, label) {
    const active = state.sort === key;
    const indicator = active ? (state.direction === 'asc' ? '▲' : '▼') : '↕';
    const ariaSort = active ? (state.direction === 'asc' ? 'ascending' : 'descending') : 'none';
    return el(
      'th',
      { scope: 'col', 'aria-sort': ariaSort },
      el(
        'button',
        { type: 'button', class: 'sort-button', onClick: () => changeSort(key) },
        label,
        el('span', { class: 'sort-indicator', 'aria-hidden': 'true' }, indicator)
      )
    );
  }

  function renderTable(result) {
    if (!result.rows.length) {
      const hasFilter = Boolean(
        state.search ||
          state.categoryId ||
          state.roomId ||
          state.condition ||
          state.usage ||
          state.calibrationRequired ||
          state.archived !== 'active'
      );

      tableHost.replaceChildren(
        createEmptyState({
          title: hasFilter ? 'Tidak ada alat yang cocok' : 'Belum ada alat',
          description: hasFilter
            ? 'Ubah kata kunci atau reset filter untuk melihat semua alat.'
            : 'Tambahkan alat pertama Anda ke inventaris.',
          actionLabel: hasFilter ? 'Reset filter' : 'Tambah alat',
          onAction: hasFilter ? resetFilters : () => navigate('/inventaris/baru'),
        })
      );
      return;
    }

    const thead = el(
      'thead',
      {},
      el(
        'tr',
        {},
        thSort('inventory_code', 'Kode'),
        thSort('name', 'Nama alat'),
        el('th', { scope: 'col' }, 'Kategori'),
        thSort('brand', 'Merek / model'),
        el('th', { scope: 'col' }, 'Ruangan'),
        thSort('condition_status', 'Kondisi'),
        el('th', { scope: 'col' }, 'Status kalibrasi'),
        el('th', { scope: 'col', class: 'col-actions' }, 'Aksi')
      )
    );

    const tbody = el(
      'tbody',
      {},
      result.rows.map((row) => {
        const conditionLabel = optionLabel(CONDITION_OPTIONS, row.condition_status);
        const conditionTone = optionTone(CONDITION_OPTIONS, row.condition_status);
        const calMeta = calibrationStatusMeta(row.calibration?.calibration_status);
        const brandModel = [row.brand, row.model_type].filter(Boolean).join(' / ') || '—';
        const detailHref = `#/inventaris/${row.id}`;

        return el(
          'tr',
          {},
          el('td', {}, el('a', { class: 'link-plain', href: detailHref }, row.inventory_code)),
          el('td', {}, el('a', { class: 'link-plain', href: detailHref }, row.name)),
          el('td', {}, row.category?.name || '—'),
          el('td', {}, brandModel),
          el('td', {}, row.room?.name || '—'),
          el('td', {}, createBadge(conditionLabel, conditionTone)),
          el('td', {}, createBadge(calMeta.label, calMeta.tone)),
          el(
            'td',
            { class: 'col-actions' },
            el('a', { class: 'btn btn-secondary btn-sm', href: detailHref }, 'Detail')
          )
        );
      })
    );

    tableHost.replaceChildren(
      el(
        'div',
        { class: 'table-wrap' },
        el('table', { class: 'data-table' }, el('caption', { class: 'sr-only' }, 'Daftar alat'), thead, tbody)
      )
    );
  }

  function renderPagination(total) {
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const start = total === 0 ? 0 : (state.page - 1) * PAGE_SIZE + 1;
    const end = Math.min(total, state.page * PAGE_SIZE);

    paginationHost.replaceChildren(
      el('span', {}, `Menampilkan ${start}–${end} dari ${total} alat`),
      el(
        'div',
        { class: 'pagination-actions' },
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn-secondary btn-sm',
            disabled: state.page <= 1,
            onClick: () => goToPage(state.page - 1),
          },
          'Sebelumnya'
        ),
        el('span', {}, `Halaman ${state.page} / ${totalPages}`),
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn-secondary btn-sm',
            disabled: state.page >= totalPages,
            onClick: () => goToPage(state.page + 1),
          },
          'Berikutnya'
        )
      )
    );
  }

  async function load() {
    const id = ++requestId;
    tableHost.replaceChildren(createSkeleton({ lines: 5 }));
    paginationHost.replaceChildren();

    try {
      const result = await listAssets({ ...state, pageSize: PAGE_SIZE });
      if (id !== requestId) return;
      renderTable(result);
      renderPagination(result.total);
    } catch (error) {
      if (id !== requestId) return;
      tableHost.replaceChildren(el('div', { class: 'alert alert-danger' }, toFriendlyError(error)));
    }
  }

  async function loadOptions() {
    try {
      const [categoryRows, roomRows] = await Promise.all([listCategories(), listRooms()]);
      categorySelect.replaceChildren(
        el('option', { value: '' }, 'Semua kategori'),
        ...categoryRows.map((category) => el('option', { value: category.id }, category.name))
      );
      roomSelect.replaceChildren(
        el('option', { value: '' }, 'Semua ruangan'),
        ...roomRows.map((room) =>
          el('option', { value: room.id }, room.is_active ? room.name : `${room.name} (nonaktif)`)
        )
      );
      categorySelect.value = state.categoryId;
      roomSelect.value = state.roomId;
    } catch {
      // Pesan error utama muncul dari pemuatan tabel.
    }
  }

  loadOptions();
  load();

  return el(
    'section',
    { class: 'page' },
    createPageHeader({
      title: 'Inventaris',
      description: 'Daftar alat kesehatan, kondisi, dan status kalibrasinya.',
      actions: [importButton, addButton],
    }),
    filtersCard,
    tableHost,
    paginationHost
  );
}
