import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createBadge } from '../../components/badge.js';
import { createSkeleton } from '../../components/skeleton.js';
import { createEmptyState } from '../../components/empty-state.js';
import { createField } from '../../components/field.js';
import { createFilterCard } from '../../components/filter-card.js';
import { toFriendlyError } from '../../utils/errors.js';
import { getSettings } from '../../services/master.service.js';
import { listMutations } from '../../services/mutation.service.js';
import { MUTATION_STATUS_OPTIONS, optionLabel, optionTone } from '../../utils/labels.js';
import { formatDate } from '../../utils/format.js';

const PAGE_SIZE = 10;

export async function renderMutations({ navigate }) {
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
    dateFrom: '',
    dateTo: '',
    page: 1,
  };

  let requestId = 0;

  const addButton = el(
    'button',
    { type: 'button', class: 'btn btn-primary', onClick: () => navigate('/mutasi/baru') },
    'Catat mutasi'
  );

  const statusSelect = el(
    'select',
    {},
    el('option', { value: '' }, 'Semua status'),
    MUTATION_STATUS_OPTIONS.map((option) => el('option', { value: option.value }, option.label))
  );
  const statusField = createField({ label: 'Status', name: 'filter-mutation-status', control: statusSelect });

  const dateFromInput = el('input', { type: 'date' });
  const dateFromField = createField({ label: 'Dari tanggal', name: 'filter-mutation-date-from', control: dateFromInput });

  const dateToInput = el('input', { type: 'date' });
  const dateToField = createField({ label: 'Sampai tanggal', name: 'filter-mutation-date-to', control: dateToInput });

  const resetButton = el(
    'button',
    { type: 'button', class: 'btn btn-secondary', onClick: resetFilters },
    'Reset filter'
  );

  const tableHost = el('div', { class: 'inventory-table' });
  const paginationHost = el('div', { class: 'pagination' });

  const filtersCard = createFilterCard({
    fields: [statusField.wrapper, dateFromField.wrapper, dateToField.wrapper],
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
  bindInput(dateFromInput, 'dateFrom');
  bindInput(dateToInput, 'dateTo');

  function resetFilters() {
    state.status = '';
    state.dateFrom = '';
    state.dateTo = '';
    state.page = 1;
    statusSelect.value = '';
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
      const hasFilter = Boolean(state.status || state.dateFrom || state.dateTo);
      tableHost.replaceChildren(
        createEmptyState({
          title: hasFilter ? 'Tidak ada mutasi yang cocok' : 'Belum ada catatan mutasi',
          description: hasFilter
            ? 'Ubah filter atau reset untuk melihat semua mutasi.'
            : 'Catat perpindahan lokasi alat pertama Anda.',
          actionLabel: hasFilter ? 'Reset filter' : 'Catat mutasi',
          onAction: hasFilter ? resetFilters : () => navigate('/mutasi/baru'),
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
        el('th', { scope: 'col' }, 'Nomor mutasi'),
        el('th', { scope: 'col' }, 'Tanggal'),
        el('th', { scope: 'col' }, 'Alat'),
        el('th', { scope: 'col' }, 'Ruangan asal'),
        el('th', { scope: 'col' }, 'Ruangan tujuan'),
        el('th', { scope: 'col' }, 'Status'),
        el('th', { scope: 'col', class: 'col-actions' }, 'Aksi')
      )
    );

    const tbody = el(
      'tbody',
      {},
      result.rows.map((row) => {
        const href = `#/mutasi/${row.id}`;
        const statusLabel = optionLabel(MUTATION_STATUS_OPTIONS, row.status);
        const statusTone = optionTone(MUTATION_STATUS_OPTIONS, row.status);
        const assetLabel = row.asset ? `${row.asset.inventory_code} — ${row.asset.name}` : '—';

        return el(
          'tr',
          {},
          el('td', {}, el('a', { class: 'link-plain', href }, row.mutation_number)),
          el('td', {}, formatDate(row.mutation_date, dateFormat, timeZone)),
          el('td', {}, assetLabel),
          el('td', {}, row.fromRoom?.name || '—'),
          el('td', {}, row.toRoom?.name || '—'),
          el('td', {}, createBadge(statusLabel, statusTone)),
          el('td', { class: 'col-actions' }, el('a', { class: 'btn btn-secondary btn-sm', href }, 'Detail'))
        );
      })
    );

    tableHost.replaceChildren(
      el(
        'div',
        { class: 'table-wrap' },
        el('table', { class: 'data-table' }, el('caption', { class: 'sr-only' }, 'Daftar mutasi'), thead, tbody)
      )
    );
  }

  function renderPagination(total) {
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const start = total === 0 ? 0 : (state.page - 1) * PAGE_SIZE + 1;
    const end = Math.min(total, state.page * PAGE_SIZE);

    paginationHost.replaceChildren(
      el('span', {}, `Menampilkan ${start}–${end} dari ${total} mutasi`),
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
      const result = await listMutations({ ...state, pageSize: PAGE_SIZE });
      if (id !== requestId) return;
      renderTable(result);
      renderPagination(result.total);
    } catch (error) {
      if (id !== requestId) return;
      tableHost.replaceChildren(el('div', { class: 'alert alert-danger' }, toFriendlyError(error)));
    }
  }

  load();

  return el(
    'section',
    { class: 'page' },
    createPageHeader({
      title: 'Mutasi',
      description: 'Riwayat perpindahan lokasi alat kesehatan.',
      actions: addButton,
    }),
    filtersCard,
    tableHost,
    paginationHost
  );
}
