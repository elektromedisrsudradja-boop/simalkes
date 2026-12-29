import { el } from '../../utils/dom.js';
import { createBadge } from '../../components/badge.js';
import { createEmptyState } from '../../components/empty-state.js';
import { createField } from '../../components/field.js';
import { openModal } from '../../components/modal.js';
import { showToast } from '../../components/toast.js';
import { toFriendlyError } from '../../utils/errors.js';
import { getSettings } from '../../services/master.service.js';
import { getMutation, cancelMutation } from '../../services/mutation.service.js';
import { BUCKETS, getSignedUrl } from '../../services/storage.service.js';
import { MUTATION_STATUS_OPTIONS, optionLabel, optionTone } from '../../utils/labels.js';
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

export async function renderMutationDetail({ params, navigate }) {
  let record = null;
  let settings = null;

  try {
    [record, settings] = await Promise.all([getMutation(params.id), getSettings().catch(() => null)]);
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
          title: 'Mutasi tidak ditemukan',
          description: 'Catatan mutasi mungkin tidak ada atau tautan tidak valid.',
          actionLabel: 'Kembali ke Mutasi',
          onAction: () => navigate('/mutasi'),
        })
      )
    );
  }

  const timeZone = settings?.timezone || 'Asia/Makassar';
  const dateFormat = settings?.date_format || 'dd MMM yyyy';

  let docUrl = null;
  if (record.document_path) {
    try {
      docUrl = await getSignedUrl(BUCKETS.mutationDocuments, record.document_path);
    } catch {
      docUrl = null;
    }
  }

  const statusLabel = optionLabel(MUTATION_STATUS_OPTIONS, record.status);
  const statusTone = optionTone(MUTATION_STATUS_OPTIONS, record.status);

  const assetNode = record.asset
    ? el(
        'a',
        { class: 'link-plain', href: `#/inventaris/${record.asset.id}` },
        `${record.asset.inventory_code} — ${record.asset.name}`
      )
    : '—';

  const docNode = docUrl
    ? el('a', { href: docUrl, target: '_blank', rel: 'noopener', class: 'link-plain' }, 'Buka berita acara')
    : '—';

  function openCancelModal() {
    const reasonInput = el('textarea', { rows: 3, placeholder: 'Tulis alasan pembatalan' });
    const reasonField = createField({
      label: 'Alasan pembatalan',
      name: 'mutation-cancel-reason',
      control: reasonInput,
      required: true,
    });
    const errorBox = el('div', { class: 'alert alert-danger', role: 'alert', hidden: true });
    const submitButton = el('button', { type: 'button', class: 'btn btn-danger' }, 'Batalkan mutasi');

    const modal = openModal({
      title: `Batalkan mutasi ${record.mutation_number}?`,
      content: el(
        'div',
        { class: 'form-stack' },
        el(
          'p',
          { class: 'confirm-message' },
          'Mutasi yang dibatalkan tetap tersimpan dengan status batal. Bila lokasi alat masih sama dengan ruangan tujuan, lokasi dikembalikan ke ruangan asal.'
        ),
        reasonField.wrapper,
        errorBox
      ),
      footer: [
        el('button', { type: 'button', class: 'btn btn-secondary', onClick: () => modal.close() }, 'Tutup'),
        submitButton,
      ],
    });

    submitButton.addEventListener('click', async () => {
      const reason = reasonInput.value.trim();
      if (!reason) {
        reasonField.setError('Alasan pembatalan wajib diisi.');
        reasonInput.focus();
        return;
      }
      reasonField.setError('');
      errorBox.hidden = true;
      submitButton.disabled = true;
      submitButton.textContent = 'Memproses...';
      try {
        await cancelMutation(record.id, reason);
        modal.close();
        showToast('Mutasi berhasil dibatalkan.', { type: 'success' });
        navigate(`/mutasi/${record.id}`);
      } catch (error) {
        errorBox.textContent = toFriendlyError(error);
        errorBox.hidden = false;
        submitButton.disabled = false;
        submitButton.textContent = 'Batalkan mutasi';
      }
    });

    reasonInput.focus();
  }

  const actions = el(
    'div',
    { class: 'page-actions' },
    el('button', { type: 'button', class: 'btn btn-secondary', onClick: () => navigate('/mutasi') }, 'Kembali'),
    record.status === 'completed'
      ? el(
          'button',
          { type: 'button', class: 'btn btn-secondary btn-danger-text', onClick: openCancelModal },
          'Batalkan mutasi'
        )
      : null
  );

  const header = el(
    'div',
    { class: 'page-header' },
    el(
      'div',
      {},
      el(
        'div',
        { class: 'header-title-row' },
        el('h1', { class: 'page-title' }, record.mutation_number),
        createBadge(statusLabel, statusTone)
      ),
      el(
        'p',
        { class: 'page-desc' },
        record.asset
          ? `Alat: ${record.asset.inventory_code} — ${record.asset.name}`
          : 'Catatan mutasi'
      )
    ),
    actions
  );

  const body = el(
    'section',
    { class: 'card' },
    el(
      'dl',
      { class: 'detail-grid' },
      detailItem('Nomor mutasi', record.mutation_number),
      detailItem('Alat', assetNode),
      detailItem('Tanggal mutasi', formatDate(record.mutation_date, dateFormat, timeZone)),
      detailItem('Status', createBadge(statusLabel, statusTone)),
      detailItem('Ruangan asal', record.fromRoom?.name || '—'),
      detailItem('Ruangan tujuan', record.toRoom?.name || '—'),
      detailItem('Penyerah', record.handed_over_by || '—'),
      detailItem('Penerima', record.received_by || '—'),
      detailItem('Teknisi', record.technician_name || '—'),
      detailItem('Bagian aset', record.asset_officer || '—'),
      detailItem('Alasan / keterangan mutasi', record.reason || '—', { full: true }),
      detailItem('Catatan', record.notes || '—', { full: true }),
      detailItem('Alasan pembatalan', record.cancelled_reason || '—', { full: true }),
      detailItem('Lampiran berita acara', docNode),
      detailItem('Dicatat', formatDateTime(record.created_at, timeZone))
    )
  );

  return el('section', { class: 'page' }, header, body);
}
