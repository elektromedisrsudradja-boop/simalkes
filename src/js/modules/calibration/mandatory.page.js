import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createBadge } from '../../components/badge.js';
import { createSkeleton } from '../../components/skeleton.js';
import { createEmptyState } from '../../components/empty-state.js';
import { createField } from '../../components/field.js';
import { createFilterCard } from '../../components/filter-card.js';
import { toFriendlyError } from '../../utils/errors.js';
import { getSettings, listCategories, listRooms } from '../../services/master.service.js';
import { listMandatoryCalibration } from '../../services/calibration.service.js';
import { CALIBRATION_STATUS_META, calibrationResultMeta, calibrationStatusMeta } from '../../utils/labels.js';
import { formatDate } from '../../utils/format.js';

const PAGE_SIZE = 10;

const STATUS_FILTER_OPTIONS = [
  { value: 'expired', label: CALIBRATION_STATUS_META.expired.label },
  { value: 'due_soon', label: CALIBRATION_STATUS_META.due_soon.label },
  { value: 'valid', label: CALIBRATION_STATUS_META.valid.label },
  { value: 'no_data', label: CALIBRATION_STATUS_META.no_data.label },
];

function daysLabel(daysRemaining) {
  if (daysRemaining === null || daysRemaining === undefined) return '—';
  if (daysRemaining === 0) return 'Hari ini';
  if (daysRemaining > 0) return `${daysRemaining} hari lagi`;
  return `Lewat ${Math.abs(daysRemaining)} hari`;
}

export async function renderMandatoryCalibration({ navigate, query }) {
  let settings = null;
  try {
    settings = await getSettings();
  } catch {
    settings = null;
  }
  const dateFormat = settings?.date_format || 'dd MMM yyyy';
  const timeZone = settings?.timezone || 'Asia/Makassar';

  let categoryMap = new Map();
  let roomMap = new Map();

  const state = {
    search: query?.q || '',
    status: query?.status || '',
    categoryId: query?.category || '',
    roomId: query?.room || '',
    within: query?.within ? Number(query.within) : null,
    page: 1,
  };

  let requestId = 0;
  let searchTimer = null;

  const searchInput = el('input', { type: 'search', placeholder: 'Cari kode atau nama alat...' });
  searchInput.value = state.search;
  const searchField = createField({ label: 'Pencarian', name: 'mandatory-search', control: searchInput });
  searchField.wrapper.classList.add('filter-search');

  const statusSelect = el(
    'select',
    {},
    el('option', { value: '' }, 'Semua status'),
    STATUS_FILTER_OPTIONS.map((option) => el('option', { value: option.value }, option.label))
  );
  statusSelect.value = state.status;
  const statusField = createField({ label: 'Status masa berlaku', name: 'mandatory-status', control: statusSelect });

  const categorySelect = el('select', {}, el('option', { value: '' }, 'Semua kategori'));
  const categoryField = createField({ label: 'Kategori', name: 'mandatory-category', control: categorySelect });

  const roomSelect = el('select', {}, el('option', { value: '' }, 'Semua ruangan'));
  const roomField = createField({ label: 'Ruangan', name: 'mandatory-room', control: roomSelect });

  const resetButton = el(
    'button',
    { type: 'button', class: 'btn btn-secondary', onClick: resetFilters },
    'Reset filter'
  );

  const tableHost = el('div', { class: 'inventory-table' });
  const paginationHost = el('div', { class: 'pagination' });

  const filtersCard = createFilterCard({
    fields: [searchField.wrapper, statusField.wrapper, categoryField.wrapper, roomField.wrapper],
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

  bindSelect(statusSelect, 'status');
  bindSelect(categorySelect, 'categoryId');
  bindSelect(roomSelect, 'roomId');

  const withinNotice = el(
    'div',
    { class: 'alert alert-info', hidden: !state.within },
    state.within
      ? `Menampilkan alat yang jatuh tempo dalam ${state.within} hari ke depan. Klik Reset filter untuk melihat semua status.`
      : ''
  );

  function resetFilters() {
    clearTimeout(searchTimer);
    state.search = '';
    state.status = '';
    state.categoryId = '';
    state.roomId = '';
    state.within = null;
    state.page = 1;
    searchInput.value = '';
    statusSelect.value = '';
    categorySelect.value = '';
    roomSelect.value = '';
    withinNotice.hidden = true;
    load();
  }

  function goToPage(page) {
    state.page = page;
    load();
  }

  function renderTable(result) {
    if (!result.rows.length) {
      const hasFilter = Boolean(
        state.search || state.status || state.categoryId || state.roomId || state.within
      );
      tableHost.replaceChildren(
        createEmptyState({
          title: hasFilter ? 'Tidak ada alat yang cocok' : 'Belum ada alat wajib kalibrasi',
          description: hasFilter
            ? 'Ubah filter atau reset untuk melihat semua alat wajib kalibrasi.'
            : 'Tandai alat sebagai wajib kalibrasi di form alat agar tampil di halaman ini.',
          actionLabel: hasFilter ? 'Reset filter' : 'Ke Inventaris',
          onAction: hasFilter ? resetFilters : () => navigate('/inventaris'),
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
        el('th', { scope: 'col' }, 'Kode'),
        el('th', { scope: 'col' }, 'Nama alat'),
        el('th', { scope: 'col' }, 'Kategori'),
        el('th', { scope: 'col' }, 'Ruangan'),
        el('th', { scope: 'col' }, 'Hasil kalibrasi terakhir'),
        el('th', { scope: 'col' }, 'Berlaku sampai'),
        el('th', { scope: 'col' }, 'Sisa masa berlaku'),
        el('th', { scope: 'col' }, 'Status masa berlaku'),
        el('th', { scope: 'col', class: 'col-actions' }, 'Aksi')
      )
    );

    const tbody = el(
      'tbody',
      {},
      result.rows.map((row) => {
        const statusMeta = calibrationStatusMeta(row.calibration_status);
        const resultMeta = row.calibration_result ? calibrationResultMeta(row.calibration_result) : null;
        const assetHref = `#/inventaris/${row.asset_id}`;
        const calibrateHref = `#/kalibrasi/baru?asset=${encodeURIComponent(row.asset_id)}`;

        return el(
          'tr',
          {},
          el('td', {}, el('a', { class: 'link-plain', href: assetHref }, row.inventory_code)),
          el('td', {}, el('a', { class: 'link-plain', href: assetHref }, row.name)),
          el('td', {}, categoryMap.get(row.category_id) || '—'),
          el('td', {}, roomMap.get(row.current_room_id) || '—'),
          el('td', {}, resultMeta ? createBadge(resultMeta.label, resultMeta.tone) : '—'),
          el('td', {}, row.valid_until ? formatDate(row.valid_until, dateFormat, timeZone) : '—'),
          el('td', {}, daysLabel(row.days_remaining)),
          el('td', {}, createBadge(statusMeta.label, statusMeta.tone)),
          el(
            'td',
            { class: 'col-actions' },
            el(
              'div',
              { class: 'row-actions' },
              el('a', { class: 'btn btn-secondary btn-sm', href: assetHref }, 'Detail'),
              el('a', { class: 'btn btn-secondary btn-sm', href: calibrateHref }, 'Catat kalibrasi')
            )
          )
        );
      })
    );

    tableHost.replaceChildren(
      el(
        'div',
        { class: 'table-wrap' },
        el(
          'table',
          { class: 'data-table' },
          el('caption', { class: 'sr-only' }, 'Daftar alat wajib kalibrasi'),
          thead,
          tbody
        )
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
      const result = await listMandatoryCalibration({ ...state, pageSize: PAGE_SIZE });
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
      const [categories, rooms] = await Promise.all([listCategories(), listRooms()]);
      categoryMap = new Map(categories.map((item) => [item.id, item.name]));
      roomMap = new Map(rooms.map((item) => [item.id, item.name]));
      categorySelect.replaceChildren(
        el('option', { value: '' }, 'Semua kategori'),
        ...categories.map((category) => el('option', { value: category.id }, category.name))
      );
      roomSelect.replaceChildren(
        el('option', { value: '' }, 'Semua ruangan'),
        ...rooms.map((room) =>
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
      title: 'Wajib Kalibrasi',
      description:
        'Alat yang wajib dikalibrasi beserta status masa berlakunya. Status mengikuti ambang peringatan di Pengaturan.',
    }),
    filtersCard,
    withinNotice,
    tableHost,
    paginationHost
  );
}
