import { el } from '../../utils/dom.js';
import { createBadge } from '../../components/badge.js';
import { createEmptyState } from '../../components/empty-state.js';
import { toFriendlyError } from '../../utils/errors.js';
import { getSettings } from '../../services/master.service.js';
import { getMaintenance } from '../../services/maintenance.service.js';
import { BUCKETS, getSignedUrl } from '../../services/storage.service.js';
import {
  CONDITION_OPTIONS,
  MAINTENANCE_TYPE_OPTIONS,
  RESULT_STATUS_OPTIONS,
  optionLabel,
  optionTone,
} from '../../utils/labels.js';
import { formatDate, formatDateTime, formatCurrency } from '../../utils/format.js';

function detailItem(label, value, options = {}) {
  const content = value instanceof Node ? value : value ?? '—';
  return el(
    'div',
    { class: `detail-item${options.full ? ' detail-item-full' : ''}` },
    el('dt', { class: 'detail-label' }, label),
    el('dd', { class: 'detail-value' }, content)
  );
}

export async function renderMaintenanceDetail({ params, navigate }) {
  let record = null;
  let settings = null;

  try {
    [record, settings] = await Promise.all([
      getMaintenance(params.id),
      getSettings().catch(() => null),
    ]);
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
          title: 'Catatan pemeliharaan tidak ditemukan',
          description: 'Catatan mungkin sudah dihapus atau tautan tidak valid.',
          actionLabel: 'Kembali ke Pemeliharaan',
          onAction: () => navigate('/pemeliharaan'),
        })
      )
    );
  }

  const timeZone = settings?.timezone || 'Asia/Makassar';
  const dateFormat = settings?.date_format || 'dd MMM yyyy';

  let attachmentUrl = null;
  if (record.attachment_path) {
    try {
      attachmentUrl = await getSignedUrl(BUCKETS.maintenanceAttachments, record.attachment_path);
    } catch {
      attachmentUrl = null;
    }
  }

  const resultLabel = optionLabel(RESULT_STATUS_OPTIONS, record.result_status);
  const resultTone = optionTone(RESULT_STATUS_OPTIONS, record.result_status);
  const typeLabel = optionLabel(MAINTENANCE_TYPE_OPTIONS, record.maintenance_type);
  const typeTone = optionTone(MAINTENANCE_TYPE_OPTIONS, record.maintenance_type);

  const assetNode = record.asset
    ? el(
        'a',
        { class: 'link-plain', href: `#/inventaris/${record.asset.id}` },
        `${record.asset.inventory_code} — ${record.asset.name}`
      )
    : '—';

  const attachmentNode = attachmentUrl
    ? el(
        'a',
        { href: attachmentUrl, target: '_blank', rel: 'noopener', class: 'link-plain' },
        'Buka lampiran'
      )
    : '—';

  const conditionAfterNode = record.condition_after
    ? createBadge(
        optionLabel(CONDITION_OPTIONS, record.condition_after),
        optionTone(CONDITION_OPTIONS, record.condition_after)
      )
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
        createBadge(resultLabel, resultTone),
        createBadge(typeLabel, typeTone)
      ),
      el('p', { class: 'page-desc' }, record.asset ? `Alat: ${record.asset.inventory_code} — ${record.asset.name}` : 'Catatan pemeliharaan')
    ),
    el(
      'div',
      { class: 'page-actions' },
      el(
        'button',
        { type: 'button', class: 'btn btn-secondary', onClick: () => navigate('/pemeliharaan') },
        'Kembali'
      ),
      el(
        'button',
        {
          type: 'button',
          class: 'btn btn-secondary',
          onClick: () => navigate(`/pemeliharaan/${record.id}/ubah`),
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
      detailItem('Jenis pemeliharaan', typeLabel),
      detailItem('Hasil akhir', createBadge(resultLabel, resultTone)),
      detailItem('Tanggal mulai', formatDate(record.start_date, dateFormat, timeZone)),
      detailItem('Tanggal selesai', record.completion_date ? formatDate(record.completion_date, dateFormat, timeZone) : '—'),
      detailItem('Teknisi / petugas', record.technician_name || '—'),
      detailItem('Komponen / suku cadang', record.parts_used || '—'),
      detailItem('Biaya', formatCurrency(record.cost)),
      detailItem('Kondisi setelah tindakan', conditionAfterNode),
      detailItem('Deskripsi keluhan / masalah', record.problem_description || '—', { full: true }),
      detailItem('Hasil pemeriksaan', record.inspection_result || '—', { full: true }),
      detailItem('Tindakan yang dilakukan', record.action_taken || '—', { full: true }),
      detailItem('Catatan', record.notes || '—', { full: true }),
      detailItem('Lampiran', attachmentNode),
      detailItem('Dibuat', formatDateTime(record.created_at, timeZone)),
      detailItem('Diubah', formatDateTime(record.updated_at, timeZone))
    )
  );

  return el('section', { class: 'page' }, header, body);
}
