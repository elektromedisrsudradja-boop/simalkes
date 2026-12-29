import { el } from '../../utils/dom.js';
import { createBadge } from '../../components/badge.js';
import { createEmptyState } from '../../components/empty-state.js';
import { toFriendlyError } from '../../utils/errors.js';
import { getSettings } from '../../services/master.service.js';
import { getAssetCalibrationStatus } from '../../services/asset.service.js';
import { getCalibration } from '../../services/calibration.service.js';
import { BUCKETS, getSignedUrl } from '../../services/storage.service.js';
import { calibrationResultMeta, calibrationStatusMeta } from '../../utils/labels.js';
import { formatDate, formatDateTime } from '../../utils/format.js';

function detailItem(label, value, options = {}) {
  const content = value instanceof Node ? value : value ?? '—';
  return el(
    'div',
    { class: `detail-item${options.full ? ' detail-item-full' : ''}` },
    el('dt', { class: 'detail-label' }, label),
    el('dd', { class: 'detail-value' }, content)
  );
}

function daysLabel(daysRemaining) {
  if (daysRemaining === null || daysRemaining === undefined) return '—';
  if (daysRemaining === 0) return 'Hari ini';
  if (daysRemaining > 0) return `${daysRemaining} hari lagi`;
  return `Lewat ${Math.abs(daysRemaining)} hari`;
}

export async function renderCalibrationDetail({ params, navigate }) {
  let record = null;
  let settings = null;
  let status = null;

  try {
    [record, settings] = await Promise.all([
      getCalibration(params.id),
      getSettings().catch(() => null),
    ]);
    if (record) {
      status = await getAssetCalibrationStatus(record.asset_id).catch(() => null);
    }
  } catch (error) {
    return el('section', { class: 'page' }, el('div', { class: 'alert alert-danger' }, toFriendlyError(error)));
  }

  if (!record) {
    return el(
      'section',
      { class: 'page' },
      el(
        'div',
        { class: 'card' },
        createEmptyState({
          title: 'Catatan kalibrasi tidak ditemukan',
          description: 'Catatan mungkin sudah dihapus atau tautan tidak valid.',
          actionLabel: 'Kembali ke Kalibrasi',
          onAction: () => navigate('/kalibrasi'),
        })
      )
    );
  }

  const timeZone = settings?.timezone || 'Asia/Makassar';
  const dateFormat = settings?.date_format || 'dd MMM yyyy';

  let certUrl = null;
  if (record.certificate_path) {
    try {
      certUrl = await getSignedUrl(BUCKETS.calibrationCertificates, record.certificate_path);
    } catch {
      certUrl = null;
    }
  }

  const resultMeta = calibrationResultMeta(record.result_status);
  const statusMeta = calibrationStatusMeta(status?.calibration_status);

  const assetNode = record.asset
    ? el(
        'a',
        { class: 'link-plain', href: `#/inventaris/${record.asset.id}` },
        `${record.asset.inventory_code} — ${record.asset.name}`
      )
    : '—';

  const certNode = certUrl
    ? el('a', { href: certUrl, target: '_blank', rel: 'noopener', class: 'link-plain' }, 'Buka sertifikat')
    : '—';

  const header = el(
    'div',
    { class: 'page-header' },
    el(
      'div',
      {},
      el(
        'div',
        { class: 'header-title-row' },
        el('h1', { class: 'page-title' }, record.record_number),
        createBadge(resultMeta.label, resultMeta.tone),
        createBadge(statusMeta.label, statusMeta.tone)
      ),
      el(
        'p',
        { class: 'page-desc' },
        record.asset
          ? `Alat: ${record.asset.inventory_code} — ${record.asset.name}`
          : 'Catatan kalibrasi'
      )
    ),
    el(
      'div',
      { class: 'page-actions' },
      el(
        'button',
        { type: 'button', class: 'btn btn-secondary', onClick: () => navigate('/kalibrasi') },
        'Kembali'
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-secondary',
          onClick: () => navigate(`/kalibrasi/${record.id}/ubah`),
        },
        'Ubah'
      )
    )
  );

  const body = el(
    'section',
    { class: 'card' },
    el(
      'dl',
      { class: 'detail-grid' },
      detailItem('Nomor catatan', record.record_number),
      detailItem('Alat', assetNode),
      detailItem('Tanggal kalibrasi', formatDate(record.calibration_date, dateFormat, timeZone)),
      detailItem('Berlaku sampai', formatDate(record.valid_until, dateFormat, timeZone)),
      detailItem('Penyelenggara / laboratorium', record.provider_name || '—'),
      detailItem('Nomor sertifikat', record.certificate_number || '—'),
      detailItem('Hasil kalibrasi', createBadge(resultMeta.label, resultMeta.tone)),
      detailItem('Status masa berlaku saat ini', createBadge(statusMeta.label, statusMeta.tone)),
      detailItem('Sisa masa berlaku', daysLabel(status?.days_remaining)),
      detailItem('Ambang peringatan', status?.warning_days ? `${status.warning_days} hari` : '—'),
      detailItem('Catatan', record.notes || '—', { full: true }),
      detailItem('Lampiran sertifikat', certNode),
      detailItem('Dibuat', formatDateTime(record.created_at, timeZone)),
      detailItem('Diubah', formatDateTime(record.updated_at, timeZone))
    )
  );

  return el('section', { class: 'page' }, header, body);
}
