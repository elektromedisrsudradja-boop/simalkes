import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createBadge } from '../../components/badge.js';
import { createSkeleton } from '../../components/skeleton.js';
import { createEmptyState } from '../../components/empty-state.js';
import { createField } from '../../components/field.js';
import { confirmDialog } from '../../components/confirm.js';
import { showToast } from '../../components/toast.js';
import { toFriendlyError } from '../../utils/errors.js';
import { listAssets, setAssetArchived } from '../../services/asset.service.js';
import { CONDITION_OPTIONS, optionLabel, optionTone } from '../../utils/labels.js';

const PAGE_SIZE = 10;

export function renderArchivedAssets({ navigate, query }) {
  const state = {
    search: query?.q || '',
    archived: 'archived',
    sort: 'inventory_code',
    direction: 'asc',
    page: 1,
  };

  let requestId = 0;
  let searchTimer = null;

  const searchInput = el('input', {
    type: 'search',
    placeholder: 'Cari kode, kode BMD, nama, merek, atau nomor seri...',
  });
  searchInput.value = state.search;
  const searchField = createField({ label: 'Pencarian', name: 'archive-search', control: searchInput });
  searchField.wrapper.classList.add('filter-search');

  const tableHost = el('div', { class: 'inventory-table' });
  const paginationHost = el('div', { class: 'pagination' });

  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = searchInput.value.trim();
      state.page = 1;
      load();
    }, 300);
  });

  async function handleRestore(row, button) {
    const ok = await confirmDialog({
      title: 'Pulihkan alat?',
      message: `Alat "${row.name}" (${row.inventory_code}) akan dikembalikan ke daftar Inventaris aktif. Riwayatnya tetap tersimpan.`,
      confirmLabel: 'Pulihkan',
    });
    if (!ok) return;

    button.disabled = true;
    try {
      await setAssetArchived(row.id, false);
      showToast('Alat berhasil dipulihkan.', { type: 'success' });
      load();
    } catch (error) {
      button.disabled = false;
      showToast(toFriendlyError(error, 'Alat gagal dipulihkan.'), { type: 'danger' });
    }
  }

  function renderTable(result) {
    if (!result.rows.length) {
      tableHost.replaceChildren(
        createEmptyState({
          title: state.search ? 'Tidak ada alat arsip yang cocok' : 'Arsip kosong',
          description: state.search
            ? 'Ubah kata kunci pencarian untuk melihat alat arsip lainnya.'
            : 'Alat yang Anda arsipkan akan tampil di sini dan bisa dipulihkan kapan saja.',
          actionLabel: 'Ke Inventaris',
          onAction: () => navigate('/inventaris'),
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
        el('th', { scope: 'col' }, 'Kode BMD'),
        el('th', { scope: 'col' }, 'Ruangan'),
        el('th', { scope: 'col' }, 'Kondisi'),
        el('th', { scope: 'col', class: 'col-actions' }, 'Aksi')
      )
    );

    const tbody = el(
      'tbody',
      {},
      result.rows.map((row) => {
        const detailHref = `#/inventaris/${row.id}`;
        const restoreButton = el(
          'button',
          { type: 'button', class: 'btn btn-primary btn-sm', onClick: () => handleRestore(row, restoreButton) },
          'Pulihkan'
        );

        return el(
          'tr',
          {},
          el('td', {}, el('a', { class: 'link-plain', href: detailHref }, row.inventory_code)),
          el('td', {}, el('a', { class: 'link-plain', href: detailHref }, row.name)),
          el('td', {}, row.kode_bmd || '—'),
          el('td', {}, row.room?.name || '—'),
          el(
            'td',
            {},
            createBadge(
              optionLabel(CONDITION_OPTIONS, row.condition_status),
              optionTone(CONDITION_OPTIONS, row.condition_status)
            )
          ),
          el(
            'td',
            { class: 'col-actions' },
            el(
              'div',
              { class: 'row-actions' },
              el('a', { class: 'btn btn-secondary btn-sm', href: detailHref }, 'Detail'),
              restoreButton
            )
          )
        );
      })
    );

    tableHost.replaceChildren(
      el(
        'div',
        { class: 'table-wrap' },
        el('table', { class: 'data-table' }, el('caption', { class: 'sr-only' }, 'Daftar alat arsip'), thead, tbody)
      )
    );
  }

  function renderPagination(total) {
    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const start = total === 0 ? 0 : (state.page - 1) * PAGE_SIZE + 1;
    const end = Math.min(total, state.page * PAGE_SIZE);

    paginationHost.replaceChildren(
      el('span', {}, `Menampilkan ${start}–${end} dari ${total} alat arsip`),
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

  function goToPage(page) {
    state.page = page;
    load();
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

  load();

  return el(
    'section',
    { class: 'page' },
    createPageHeader({
      title: 'Arsip Inventaris',
      description: 'Daftar alat yang diarsipkan. Pulihkan alat agar tampil lagi di daftar Inventaris aktif.',
    }),
    el('section', { class: 'card filter-card' }, el('div', { class: 'filter-grid' }, searchField.wrapper)),
    tableHost,
    paginationHost
  );
}
