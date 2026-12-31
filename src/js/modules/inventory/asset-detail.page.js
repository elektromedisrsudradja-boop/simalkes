import { el } from '../../utils/dom.js';
import { createBadge } from '../../components/badge.js';
import { createEmptyState } from '../../components/empty-state.js';
import { createDataTable } from '../../components/data-table.js';
import { createSkeleton } from '../../components/skeleton.js';
import { confirmDialog } from '../../components/confirm.js';
import { showToast } from '../../components/toast.js';
import { toFriendlyError } from '../../utils/errors.js';
import { getAsset, getAssetCalibrationStatus, setAssetArchived, deleteAsset } from '../../services/asset.service.js';
import { listMaintenance } from '../../services/maintenance.service.js';
import { listCalibrations } from '../../services/calibration.service.js';
import { listMutations } from '../../services/mutation.service.js';
import { getSettings } from '../../services/master.service.js';
import { BUCKETS, getSignedUrl } from '../../services/storage.service.js';
import {
  CONDITION_OPTIONS,
  USAGE_OPTIONS,
  CALIBRATION_RESULT_LABELS,
  MAINTENANCE_TYPE_OPTIONS,
  RESULT_STATUS_OPTIONS,
  MUTATION_STATUS_OPTIONS,
  optionLabel,
  optionTone,
  calibrationCountdownMeta,
  calibrationResultMeta,
} from '../../utils/labels.js';
import { formatDate, formatDateTime, formatCurrency } from '../../utils/format.js';
import { assetDetailUrl, createQrDataUrl, printAssetCard } from './asset-card.js';

function detailItem(label, value, options = {}) {
  const content = value instanceof Node ? value : value ?? '—';
  return el(
    'div',
    { class: `detail-item${options.full ? ' detail-item-full' : ''}` },
    el('dt', { class: 'detail-label' }, label),
    el('dd', { class: 'detail-value' }, content)
  );
}

export async function renderAssetDetail({ params, navigate }) {
  let asset = null;
  let status = null;
  let settings = null;

  try {
    asset = await getAsset(params.id);
    if (asset) {
      [status, settings] = await Promise.all([
        getAssetCalibrationStatus(asset.id).catch(() => null),
        getSettings().catch(() => null),
      ]);
    }
  } catch (error) {
    return el('section', { class: 'page' }, el('div', { class: 'alert alert-danger' }, toFriendlyError(error)));
  }

  if (!asset) {
    return el(
      'section',
      { class: 'page' },
      el(
        'div',
        { class: 'card' },
        createEmptyState({
          title: 'Alat tidak ditemukan',
          description: 'Alat mungkin sudah dihapus atau tautan tidak valid.',
          actionLabel: 'Kembali ke Inventaris',
          onAction: () => navigate('/inventaris'),
        })
      )
    );
  }

  const timeZone = settings?.timezone || 'Asia/Makassar';
  const dateFormat = settings?.date_format || 'dd MMM yyyy';

  const conditionLabel = optionLabel(CONDITION_OPTIONS, asset.condition_status);
  const conditionTone = optionTone(CONDITION_OPTIONS, asset.condition_status);
  const usageLabel = optionLabel(USAGE_OPTIONS, asset.usage_status);
  const calMeta = calibrationCountdownMeta(status);

  let photoUrl = null;
  if (asset.photo_path) {
    try {
      photoUrl = await getSignedUrl(BUCKETS.assetPhotos, asset.photo_path);
    } catch {
      photoUrl = null;
    }
  }

  let qrUrl = null;
  try {
    qrUrl = await createQrDataUrl(assetDetailUrl(asset.id), 140);
  } catch {
    qrUrl = null;
  }

  async function handleToggleArchive() {
    const willArchive = !asset.is_archived;
    const ok = await confirmDialog({
      title: willArchive ? 'Arsipkan alat?' : 'Aktifkan kembali alat?',
      message: willArchive
        ? `Alat "${asset.name}" akan diarsipkan. Alat arsip tidak tampil di daftar aktif, tetapi riwayatnya tetap tersimpan.`
        : `Alat "${asset.name}" akan dikembalikan ke daftar aktif.`,
      confirmLabel: willArchive ? 'Arsipkan' : 'Aktifkan',
      danger: willArchive,
    });
    if (!ok) return;

    try {
      await setAssetArchived(asset.id, willArchive);
      showToast(willArchive ? 'Alat berhasil diarsipkan.' : 'Alat berhasil diaktifkan kembali.', {
        type: 'success',
      });
      navigate(`/inventaris/${asset.id}`);
    } catch (error) {
      showToast(toFriendlyError(error), { type: 'danger' });
    }
  }

  async function handleDelete() {
    const ok = await confirmDialog({
      title: 'Hapus alat?',
      message: `Alat "${asset.name}" (${asset.inventory_code}) akan dihapus permanen. Semua riwayat pemeliharaan, kalibrasi, dan mutasinya juga ikut terhapus. Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: 'Hapus permanen',
      danger: true,
    });
    if (!ok) return;

    try {
      await deleteAsset(asset.id);
      showToast('Alat berhasil dihapus.', { type: 'success' });
      navigate('/inventaris');
    } catch (error) {
      showToast(toFriendlyError(error, 'Alat gagal dihapus.'), { type: 'danger' });
    }
  }

  const header = el(
    'div',
    { class: 'page-header' },
    el(
      'div',
      {},
      el(
        'div',
        { class: 'header-title-row' },
        el('h1', { class: 'page-title' }, asset.name),
        createBadge(conditionLabel, conditionTone),
        asset.is_archived ? createBadge('Diarsipkan', 'neutral') : null
      ),
      el('p', { class: 'page-desc' }, `Kode inventaris: ${asset.inventory_code}`)
    ),
    el(
      'div',
      { class: 'page-actions' },
      el(
        'button',
        { type: 'button', class: 'btn btn-secondary', onClick: () => navigate('/inventaris') },
        'Kembali'
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-secondary',
          onClick: async () => {
            try {
              await printAssetCard(asset, { settings });
            } catch (error) {
              showToast(toFriendlyError(error, 'Kartu gagal dicetak.'), { type: 'danger' });
            }
          },
        },
        'Cetak kartu'
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-secondary',
          onClick: () => navigate(`/inventaris/${asset.id}/ubah`),
        },
        'Ubah'
      ),
      el(
        'button',
        {
          type: 'button',
          class: `btn btn-secondary${asset.is_archived ? '' : ' btn-danger-text'}`,
          onClick: handleToggleArchive,
        },
        asset.is_archived ? 'Aktifkan kembali' : 'Arsipkan'
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-secondary btn-danger-text',
          onClick: handleDelete,
        },
        'Hapus'
      )
    )
  );

  const roomLabel = asset.room
    ? [asset.room.name, asset.room.building, asset.room.floor].filter(Boolean).join(', ')
    : 'Belum ditempatkan';

  const calibrationLabel = asset.calibration_required
    ? `Ya (siklus ${asset.calibration_interval_months || 12} bulan)`
    : 'Tidak';

  const generalPanel = el(
    'div',
    { class: 'detail-layout' },
    el(
      'div',
      { class: 'detail-photo-row' },
      el(
        'div',
        { class: 'photo-frame' },
        photoUrl
          ? el('img', { class: 'photo-preview', src: photoUrl, alt: `Foto ${asset.name}` })
          : el('span', { class: 'detail-photo-empty' }, 'Belum ada foto')
      ),
      qrUrl
        ? el(
            'div',
            { class: 'qr-card' },
            el('div', { class: 'qr-frame' }, el('img', { src: qrUrl, alt: `QR Code ${asset.name}` })),
            el('span', { class: 'qr-caption' }, 'Pindai untuk membuka detail alat')
          )
        : null
    ),
    el(
      'dl',
      { class: 'detail-grid' },
      detailItem('Kode inventaris', asset.inventory_code),
      detailItem('Kode BMD', asset.kode_bmd || '—'),
      detailItem('Nama alat', asset.name),
      detailItem('Merek', asset.brand || '—'),
      detailItem('Model / tipe', asset.model_type || '—'),
      detailItem('Nomor seri (SN)', asset.serial_number || '—'),
      detailItem('Produsen / vendor', asset.manufacturer || '—'),
      detailItem('Spesifikasi ringkas', asset.specification || '—', { full: true }),
      detailItem('Tahun pengadaan', asset.procurement_year ? String(asset.procurement_year) : '—'),
      detailItem('Tanggal pengadaan', formatDate(asset.procurement_date, dateFormat, timeZone)),
      detailItem('Sumber pengadaan', asset.procurement_source || '—'),
      detailItem('Nilai pengadaan', formatCurrency(asset.procurement_value)),
      detailItem('Ruangan saat ini', roomLabel),
      detailItem('Kondisi', createBadge(conditionLabel, conditionTone)),
      detailItem('Status penggunaan', usageLabel),
      detailItem('Wajib kalibrasi', calibrationLabel),
      detailItem(
        'Tanggal kalibrasi pertama',
        asset.initial_calibration_date ? formatDate(asset.initial_calibration_date, dateFormat, timeZone) : '—'
      ),
      detailItem('Status kalibrasi', createBadge(calMeta.label, calMeta.tone)),
      detailItem('Berlaku sampai', status?.valid_until ? formatDate(status.valid_until, dateFormat, timeZone) : '—'),
      detailItem(
        'Hasil kalibrasi terakhir',
        status?.calibration_result ? CALIBRATION_RESULT_LABELS[status.calibration_result] || status.calibration_result : '—'
      ),
      detailItem('Keterangan / catatan', asset.notes || '—', { full: true }),
      detailItem('Dibuat', formatDateTime(asset.created_at, timeZone)),
      detailItem('Diubah', formatDateTime(asset.updated_at, timeZone))
    )
  );

  function createMaintenanceTab() {
    const host = el('div', { class: 'detail-layout' });
    const actions = el(
      'div',
      { class: 'card-head' },
      el('div', {}, el('h2', { class: 'card-title' }, 'Riwayat pemeliharaan')),
      el(
        'a',
        { class: 'btn btn-primary btn-sm', href: `#/pemeliharaan/baru?asset=${encodeURIComponent(asset.id)}` },
        'Catat pemeliharaan'
      )
    );
    const body = el('div', {}, createSkeleton({ lines: 3 }));
    host.append(actions, body);

    listMaintenance({ assetId: asset.id, pageSize: 20 })
      .then((result) => {
        if (!result.rows.length) {
          body.replaceChildren(
            createEmptyState({
              title: 'Belum ada riwayat pemeliharaan',
              description: 'Catat pemeliharaan untuk alat ini agar riwayatnya tersimpan.',
              actionLabel: 'Catat pemeliharaan',
              onAction: () => navigate(`/pemeliharaan/baru?asset=${encodeURIComponent(asset.id)}`),
            })
          );
          return;
        }

        body.replaceChildren(
          createDataTable({
            caption: 'Riwayat pemeliharaan alat',
            columns: [
              {
                label: 'Nomor catatan',
                render: (row) => el('a', { class: 'link-plain', href: `#/pemeliharaan/${row.id}` }, row.record_number),
              },
              {
                label: 'Tanggal',
                render: (row) => formatDate(row.start_date, dateFormat, timeZone),
              },
              { label: 'Jenis', render: (row) => optionLabel(MAINTENANCE_TYPE_OPTIONS, row.maintenance_type) },
              { label: 'Teknisi', render: (row) => row.technician_name || '—' },
              {
                label: 'Hasil akhir',
                render: (row) =>
                  createBadge(
                    optionLabel(RESULT_STATUS_OPTIONS, row.result_status),
                    optionTone(RESULT_STATUS_OPTIONS, row.result_status)
                  ),
              },
            ],
            rows: result.rows,
          })
        );
      })
      .catch((error) => {
        body.replaceChildren(el('div', { class: 'alert alert-danger' }, toFriendlyError(error)));
      });

    return host;
  }

  function createCalibrationTab() {
    const host = el('div', { class: 'detail-layout' });
    const actions = el(
      'div',
      { class: 'card-head' },
      el('div', {}, el('h2', { class: 'card-title' }, 'Riwayat kalibrasi')),
      el(
        'a',
        { class: 'btn btn-primary btn-sm', href: `#/kalibrasi/baru?asset=${encodeURIComponent(asset.id)}` },
        'Catat kalibrasi'
      )
    );
    const body = el('div', {}, createSkeleton({ lines: 3 }));
    host.append(actions, body);

    listCalibrations({ assetId: asset.id, pageSize: 20 })
      .then((result) => {
        if (!result.rows.length) {
          body.replaceChildren(
            createEmptyState({
              title: 'Belum ada riwayat kalibrasi',
              description: 'Catat hasil kalibrasi untuk alat ini agar status masa berlakunya terhitung.',
              actionLabel: 'Catat kalibrasi',
              onAction: () => navigate(`/kalibrasi/baru?asset=${encodeURIComponent(asset.id)}`),
            })
          );
          return;
        }

        body.replaceChildren(
          createDataTable({
            caption: 'Riwayat kalibrasi alat',
            columns: [
              {
                label: 'Nomor catatan',
                render: (row) => el('a', { class: 'link-plain', href: `#/kalibrasi/${row.id}` }, row.record_number),
              },
              {
                label: 'Tanggal kalibrasi',
                render: (row) => formatDate(row.calibration_date, dateFormat, timeZone),
              },
              { label: 'Penyelenggara', render: (row) => row.provider_name || '—' },
              {
                label: 'Hasil',
                render: (row) => {
                  const meta = calibrationResultMeta(row.result_status);
                  return createBadge(meta.label, meta.tone);
                },
              },
              {
                label: 'Berlaku sampai',
                render: (row) => formatDate(row.valid_until, dateFormat, timeZone),
              },
            ],
            rows: result.rows,
          })
        );
      })
      .catch((error) => {
        body.replaceChildren(el('div', { class: 'alert alert-danger' }, toFriendlyError(error)));
      });

    return host;
  }

  const tabs = [
    { id: 'umum', label: 'Umum', create: () => generalPanel },
    { id: 'pemeliharaan', label: 'Pemeliharaan', create: () => createMaintenanceTab() },
    { id: 'kalibrasi', label: 'Kalibrasi', create: () => createCalibrationTab() },
    { id: 'mutasi', label: 'Mutasi', create: () => createMutationTab() },
  ];

  function createMutationTab() {
    const host = el('div', { class: 'detail-layout' });
    const actions = el(
      'div',
      { class: 'card-head' },
      el('div', {}, el('h2', { class: 'card-title' }, 'Riwayat mutasi')),
      el(
        'a',
        { class: 'btn btn-primary btn-sm', href: `#/mutasi/baru?asset=${encodeURIComponent(asset.id)}` },
        'Catat mutasi'
      )
    );
    const body = el('div', {}, createSkeleton({ lines: 3 }));
    host.append(actions, body);

    listMutations({ assetId: asset.id, pageSize: 20 })
      .then((result) => {
        if (!result.rows.length) {
          body.replaceChildren(
            createEmptyState({
              title: 'Belum ada riwayat mutasi',
              description: 'Catat perpindahan lokasi alat ini agar riwayatnya tersimpan.',
              actionLabel: 'Catat mutasi',
              onAction: () => navigate(`/mutasi/baru?asset=${encodeURIComponent(asset.id)}`),
            })
          );
          return;
        }

        body.replaceChildren(
          createDataTable({
            caption: 'Riwayat mutasi alat',
            columns: [
              {
                label: 'Nomor mutasi',
                render: (row) => el('a', { class: 'link-plain', href: `#/mutasi/${row.id}` }, row.mutation_number),
              },
              {
                label: 'Tanggal',
                render: (row) => formatDate(row.mutation_date, dateFormat, timeZone),
              },
              { label: 'Ruangan asal', render: (row) => row.fromRoom?.name || '—' },
              { label: 'Ruangan tujuan', render: (row) => row.toRoom?.name || '—' },
              {
                label: 'Status',
                render: (row) =>
                  createBadge(
                    optionLabel(MUTATION_STATUS_OPTIONS, row.status),
                    optionTone(MUTATION_STATUS_OPTIONS, row.status)
                  ),
              },
            ],
            rows: result.rows,
          })
        );
      })
      .catch((error) => {
        body.replaceChildren(el('div', { class: 'alert alert-danger' }, toFriendlyError(error)));
      });

    return host;
  }

  const panelHost = el('div', { class: 'card' });
  const tabButtons = [];
  let activeId = null;

  function activate(id) {
    const tab = tabs.find((item) => item.id === id) || tabs[0];
    activeId = tab.id;
    for (const button of tabButtons) {
      const active = button.dataset.tab === tab.id;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    }
    panelHost.replaceChildren(tab.create());
  }

  const tabList = el(
    'div',
    { class: 'tabs', role: 'tablist', 'aria-label': 'Detail alat' },
    tabs.map((tab) => {
      const button = el(
        'button',
        {
          type: 'button',
          class: 'tab',
          role: 'tab',
          dataset: { tab: tab.id },
          'aria-selected': 'false',
          onClick: () => activate(tab.id),
        },
        tab.label
      );
      tabButtons.push(button);
      return button;
    })
  );

  tabList.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const index = tabs.findIndex((item) => item.id === activeId);
    const step = event.key === 'ArrowRight' ? 1 : tabs.length - 1;
    const next = tabs[(index + step) % tabs.length];
    activate(next.id);
    tabButtons.find((button) => button.dataset.tab === next.id)?.focus();
  });

  activate('umum');

  return el('section', { class: 'page' }, header, tabList, panelHost);
}
