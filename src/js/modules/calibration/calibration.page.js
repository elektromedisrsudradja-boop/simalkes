import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createBadge } from '../../components/badge.js';
import { createSkeleton } from '../../components/skeleton.js';
import { createEmptyState } from '../../components/empty-state.js';
import { createField } from '../../components/field.js';
import { createFilterCard } from '../../components/filter-card.js';
import { toFriendlyError } from '../../utils/errors.js';
import { getSettings, listCategories, listRooms } from '../../services/master.service.js';
import { listCalibrations } from '../../services/calibration.service.js';
import {
  CALIBRATION_STATUS_META,
  calibrationResultMeta,
  calibrationStatusMeta,
} from '../../utils/labels.js';
import { formatDate } from '../../utils/format.js';

const PAGE_SIZE = 10;

const STATUS_FILTER_OPTIONS = [
  { value: 'valid', label: CALIBRATION_STATUS_META.valid.label },
  { value: 'due_soon', label: CALIBRATION_STATUS_META.due_soon.label },
  { value: 'expired', label: CALIBRATION_STATUS_META.expired.label },
  { value: 'no_data', label: CALIBRATION_STATUS_META.no_data.label },
  { value: 'not_required', label: CALIBRATION_STATUS_META.not_required.label },
];

export async function renderCalibration({ navigate }) {
  let settings = null;
  try {
    settings = await getSettings();
  } catch {
    settings = null;
  }
  const dateFormat = settings?.date_format || 'dd MMM yyyy';
  const timeZone = settings?.timezone || 'Asia/Makassar';

  const state = {
    status: '',
    roomId: '',
    categoryId: '',
    dateFrom: '',
    dateTo: '',
    page: 1,
  };

  let requestId = 0;

  const addButton = el(
    'button',
    { type: 'button', class: 'btn btn-primary', onClick: () => navigate('/kalibrasi/baru') },
    'Catat kalibrasi'
  );

  const importButton = el(
    'button',
    { type: 'button', class: 'btn btn-secondary', onClick: () => navigate('/kalibrasi/import') },
    'Import Excel'
  );

  const statusSelect = el(
    'select',
    {},
    el('option', { value: '' }, 'Semua status'),
    STATUS_FILTER_OPTIONS.map((option) => el('option', { value: option.value }, option.label))
  );
  const statusField = createField({ label: 'Status masa berlaku', name: 'filter-status', control: statusSelect });

  const roomSelect = el('select', {}, el('option', { value: '' }, 'Semua ruangan'));
  const roomField = createField({ label: 'Ruangan', name: 'filter-room', control: roomSelect });

  const categorySelect = el('select', {}, el('option', { value: '' }, 'Semua kategori'));
  const categoryField = createField({ label: 'Kategori', name: 'filter-category', control: categorySelect });

  const dateFromInput = el('input', { type: 'date' });
  const dateFromField = createField({ label: 'Dari tanggal', name: 'filter-date-from', control: dateFromInput });

  const dateToInput = el('input', { type: 'date' });
  const dateToField = createField({ label: 'Sampai tanggal', name: 'filter-date-to', control: dateToInput });

  const resetButton = el(
    'button',
    { type: 'button', class: 'btn btn-secondary', onClick: resetFilters },
    'Reset filter'
  );

  const tableHost = el('div', { class: 'inventory-table' });
  const paginationHost = el('div', { class: 'pagination' });

  const filtersCard = createFilterCard({
    fields: [
      statusField.wrapper,
      roomField.wrapper,
      categoryField.wrapper,
      dateFromField.wrapper,
      dateToField.wrapper,
    ],
    resetButton,
  });

  function bindInput(input, key) {
    input.addEventListener('change', () => {
      state[key] = input.value;
      state.page = 1;
      load();
    });
  }

  bindInput(statusSelect, 'status');
  bindInput(roomSelect, 'roomId');
  bindInput(categorySelect, 'categoryId');
  bindInput(dateFromInput, 'dateFrom');
  bindInput(dateToInput, 'dateTo');

  function resetFilters() {
    state.status = '';
    state.roomId = '';
    state.categoryId = '';
    state.dateFrom = '';
    state.dateTo = '';
    state.page = 1;
    statusSelect.value = '';
    roomSelect.value = '';
    categorySelect.value = '';
    dateFromInput.value = '';
    dateToInput.value = '';
    load();
  }

  function goToPage(page) {
    state.page = page;
    load();
  }

  function renderTable(result) {
    if (!result.rows.length) {
      const hasFilter = Boolean(state.status || state.roomId || state.categoryId || state.dateFrom || state.dateTo);
      tableHost.replaceChildren(
        createEmptyState({
          title: hasFilter ? 'Tidak ada catatan yang cocok' : 'Belum ada catatan kalibrasi',
          description: hasFilter
            ? 'Ubah filter atau reset untuk melihat semua catatan.'
            : 'Catat hasil kalibrasi pertama untuk alat kesehatan Anda.',
          actionLabel: hasFilter ? 'Reset filter' : 'Catat kalibrasi',
          onAction: hasFilter ? resetFilters : () => navigate('/kalibrasi/baru'),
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
        el('th', { scope: 'col' }, 'Nomor catatan'),
        el('th', { scope: 'col' }, 'Tanggal kalibrasi'),
        el('th', { scope: 'col' }, 'Alat'),
        el('th', { scope: 'col' }, 'Penyelenggara'),
        el('th', { scope: 'col' }, 'Hasil'),
        el('th', { scope: 'col' }, 'Berlaku sampai'),
        el('th', { scope: 'col' }, 'Status masa berlaku'),
        el('th', { scope: 'col', class: 'col-actions' }, 'Aksi')
      )
    );

    const tbody = el(
      'tbody',
      {},
      result.rows.map((row) => {
        const href = `#/kalibrasi/${row.id}`;
        const resultMeta = calibrationResultMeta(row.result_status);
        const statusMeta = calibrationStatusMeta(row.calibration?.calibration_status);
        const assetLabel = row.asset ? `${row.asset.inventory_code} — ${row.asset.name}` : '—';

        return el(
          'tr',
          {},
          el('td', {}, el('a', { class: 'link-plain', href }, row.record_number)),
          el('td', {}, formatDate(row.calibration_date, dateFormat, timeZone)),
          el('td', {}, assetLabel),
          el('td', {}, row.provider_name || '—'),
          el('td', {}, createBadge(resultMeta.label, resultMeta.tone)),
          el('td', {}, formatDate(row.valid_until, dateFormat, timeZone)),
          el('td', {}, createBadge(statusMeta.label, statusMeta.tone)),
          el('td', { class: 'col-actions' }, el('a', { class: 'btn btn-secondary btn-sm', href }, 'Detail'))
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
          el('caption', { class: 'sr-only' }, 'Daftar catatan kalibrasi'),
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
      el('span', {}, `Menampilkan ${start}–${end} dari ${total} catatan`),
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
      const result = await listCalibrations({ ...state, pageSize: PAGE_SIZE });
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
      title: 'Kalibrasi',
      description: 'Riwayat kalibrasi, sertifikat, dan status masa berlaku alat.',
      actions: [importButton, addButton],
    }),
    filtersCard,
    tableHost,
    paginationHost
  );
}
