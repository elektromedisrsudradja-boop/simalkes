import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createBadge } from '../../components/badge.js';
import { createSkeleton } from '../../components/skeleton.js';
import { createEmptyState } from '../../components/empty-state.js';
import { createField } from '../../components/field.js';
import { createFilterCard } from '../../components/filter-card.js';
import { toFriendlyError } from '../../utils/errors.js';
import { getSettings, listTechnicians } from '../../services/master.service.js';
import { listMaintenance } from '../../services/maintenance.service.js';
import {
  MAINTENANCE_TYPE_OPTIONS,
  RESULT_STATUS_OPTIONS,
  optionLabel,
  optionTone,
} from '../../utils/labels.js';
import { formatDate } from '../../utils/format.js';

const PAGE_SIZE = 10;

export async function renderMaintenance({ navigate, query }) {
  let settings = null;
  try {
    settings = await getSettings();
  } catch {
    settings = null;
  }
  const dateFormat = settings?.date_format || 'dd MMM yyyy';
  const timeZone = settings?.timezone || 'Asia/Makassar';

  const state = {
    dateFrom: query?.dateFrom || '',
    dateTo: query?.dateTo || '',
    type: query?.type || '',
    technician: query?.technician || '',
    result: query?.result || '',
    page: 1,
  };

  let requestId = 0;

  const addButton = el(
    'button',
    { type: 'button', class: 'btn btn-primary', onClick: () => navigate('/pemeliharaan/baru') },
    'Catat pemeliharaan'
  );

  const dateFromInput = el('input', { type: 'date', value: state.dateFrom });
  const dateFromField = createField({ label: 'Dari tanggal', name: 'filter-date-from', control: dateFromInput });

  const dateToInput = el('input', { type: 'date', value: state.dateTo });
  const dateToField = createField({ label: 'Sampai tanggal', name: 'filter-date-to', control: dateToInput });

  const typeSelect = el(
    'select',
    {},
    el('option', { value: '' }, 'Semua jenis'),
    MAINTENANCE_TYPE_OPTIONS.map((option) => el('option', { value: option.value }, option.label))
  );
  typeSelect.value = state.type;
  const typeField = createField({ label: 'Jenis pemeliharaan', name: 'filter-type', control: typeSelect });

  const technicianSelect = el('select', {}, el('option', { value: '' }, 'Semua teknisi'));
  technicianSelect.value = state.technician;
  const technicianField = createField({ label: 'Teknisi / petugas', name: 'filter-technician', control: technicianSelect });

  const resultSelect = el(
    'select',
    {},
    el('option', { value: '' }, 'Semua hasil'),
    RESULT_STATUS_OPTIONS.map((option) => el('option', { value: option.value }, option.label))
  );
  resultSelect.value = state.result;
  const resultField = createField({ label: 'Hasil akhir', name: 'filter-result', control: resultSelect });

  const resetButton = el(
    'button',
    { type: 'button', class: 'btn btn-secondary', onClick: resetFilters },
    'Reset filter'
  );

  const tableHost = el('div', { class: 'inventory-table' });
  const paginationHost = el('div', { class: 'pagination' });

  const filtersCard = createFilterCard({
    fields: [
      dateFromField.wrapper,
      dateToField.wrapper,
      typeField.wrapper,
      technicianField.wrapper,
      resultField.wrapper,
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

  bindInput(dateFromInput, 'dateFrom');
  bindInput(dateToInput, 'dateTo');
  bindInput(typeSelect, 'type');
  bindInput(technicianSelect, 'technician');
  bindInput(resultSelect, 'result');

  function resetFilters() {
    state.dateFrom = '';
    state.dateTo = '';
    state.type = '';
    state.technician = '';
    state.result = '';
    state.page = 1;
    dateFromInput.value = '';
    dateToInput.value = '';
    typeSelect.value = '';
    technicianSelect.value = '';
    resultSelect.value = '';
    load();
  }

  function goToPage(page) {
    state.page = page;
    load();
  }

  function renderTable(result) {
    if (!result.rows.length) {
      const hasFilter = Boolean(state.dateFrom || state.dateTo || state.type || state.technician || state.result);
      tableHost.replaceChildren(
        createEmptyState({
          title: hasFilter ? 'Tidak ada catatan yang cocok' : 'Belum ada catatan pemeliharaan',
          description: hasFilter
            ? 'Ubah filter atau reset untuk melihat semua catatan.'
            : 'Catat pemeliharaan pertama untuk alat kesehatan Anda.',
          actionLabel: hasFilter ? 'Reset filter' : 'Catat pemeliharaan',
          onAction: hasFilter ? resetFilters : () => navigate('/pemeliharaan/baru'),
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
        el('th', { scope: 'col' }, 'Tanggal'),
        el('th', { scope: 'col' }, 'Alat'),
        el('th', { scope: 'col' }, 'Jenis'),
        el('th', { scope: 'col' }, 'Teknisi'),
        el('th', { scope: 'col' }, 'Hasil akhir'),
        el('th', { scope: 'col', class: 'col-actions' }, 'Aksi')
      )
    );

    const tbody = el(
      'tbody',
      {},
      result.rows.map((row) => {
        const href = `#/pemeliharaan/${row.id}`;
        const dateLabel = row.completion_date
          ? `${formatDate(row.start_date, dateFormat, timeZone)} – ${formatDate(row.completion_date, dateFormat, timeZone)}`
          : formatDate(row.start_date, dateFormat, timeZone);
        const assetLabel = row.asset ? `${row.asset.inventory_code} — ${row.asset.name}` : '—';

        return el(
          'tr',
          {},
          el('td', {}, el('a', { class: 'link-plain', href }, row.record_number)),
          el('td', {}, dateLabel),
          el('td', {}, assetLabel),
          el('td', {}, optionLabel(MAINTENANCE_TYPE_OPTIONS, row.maintenance_type)),
          el('td', {}, row.technician_name || '—'),
          el(
            'td',
            {},
            createBadge(
              optionLabel(RESULT_STATUS_OPTIONS, row.result_status),
              optionTone(RESULT_STATUS_OPTIONS, row.result_status)
            )
          ),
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
          el('caption', { class: 'sr-only' }, 'Daftar catatan pemeliharaan'),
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
      const result = await listMaintenance({ ...state, pageSize: PAGE_SIZE });
      if (id !== requestId) return;
      renderTable(result);
      renderPagination(result.total);
    } catch (error) {
      if (id !== requestId) return;
      tableHost.replaceChildren(el('div', { class: 'alert alert-danger' }, toFriendlyError(error)));
    }
  }

  async function loadTechnicians() {
    try {
      const rows = await listTechnicians();
      technicianSelect.replaceChildren(
        el('option', { value: '' }, 'Semua teknisi'),
        ...rows.map((row) => el('option', { value: row.name }, row.is_active ? row.name : `${row.name} (nonaktif)`))
      );
      technicianSelect.value = state.technician;
    } catch {
      // Pesan error utama muncul dari pemuatan tabel.
    }
  }

  loadTechnicians();
  load();

  return el(
    'section',
    { class: 'page' },
    createPageHeader({
      title: 'Pemeliharaan',
      description: 'Catatan pemeliharaan dan perbaikan alat kesehatan.',
      actions: addButton,
    }),
    filtersCard,
    tableHost,
    paginationHost
  );
}
