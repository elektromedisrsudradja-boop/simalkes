import { el } from '../../utils/dom.js';
import { getSettings } from '../../services/master.service.js';
import { BUCKETS, getSignedUrl } from '../../services/storage.service.js';
import { formatDateTime } from '../../utils/format.js';

export function assetDetailUrl(assetId) {
  return `${window.location.origin}${window.location.pathname}#/inventaris/${assetId}`;
}

export async function createQrDataUrl(text, size = 160) {
  const QRCode = (await import('qrcode')).default;
  return QRCode.toDataURL(text, { width: size, margin: 1 });
}

export async function printAssetCard(asset, options = {}) {
  const settings = options.settings ?? (await getSettings().catch(() => null));
  const institution = settings?.institution_name || 'SIM-ALKES';
  const timeZone = settings?.timezone || 'Asia/Makassar';

  let logoUrl = null;
  if (settings?.institution_logo_path) {
    try {
      logoUrl = await getSignedUrl(BUCKETS.institution, settings.institution_logo_path);
    } catch {
      logoUrl = null;
    }
  }

  let qrUrl = null;
  try {
    qrUrl = await createQrDataUrl(assetDetailUrl(asset.id), 240);
  } catch {
    qrUrl = null;
  }

  document.querySelector('.print-area')?.remove();

  const card = el(
    'div',
    { class: 'id-card' },
    el(
      'div',
      { class: 'id-card-head' },
      logoUrl ? el('img', { class: 'id-card-logo', src: logoUrl, alt: 'Logo institusi' }) : null,
      el(
        'div',
        {},
        el('p', { class: 'id-card-institution' }, institution),
        el('p', { class: 'id-card-app' }, 'Kartu Identitas Alat — SIM-ALKES')
      )
    ),
    el(
      'div',
      { class: 'id-card-body' },
      el(
        'div',
        { class: 'id-card-info' },
        el('p', { class: 'id-card-name' }, asset.name),
        el('p', { class: 'id-card-code' }, `Kode: ${asset.inventory_code}`),
        el('p', { class: 'id-card-line' }, `Kategori: ${asset.category?.name || '—'}`),
        el('p', { class: 'id-card-line' }, `Ruangan: ${asset.room?.name || 'Belum ditempatkan'}`),
        el(
          'p',
          { class: 'id-card-line' },
          `Merek / model: ${[asset.brand, asset.model_type].filter(Boolean).join(' / ') || '—'}`
        ),
        el('p', { class: 'id-card-line' }, `Wajib kalibrasi: ${asset.calibration_required ? 'Ya' : 'Tidak'}`),
        el('p', { class: 'id-card-line id-card-muted' }, `Dicetak: ${formatDateTime(new Date().toISOString(), timeZone)}`)
      ),
      el(
        'div',
        { class: 'id-card-qr' },
        qrUrl ? el('img', { src: qrUrl, alt: 'QR Code alat' }) : el('div', { class: 'id-card-qr-empty' }, 'QR tidak tersedia')
      )
    )
  );

  const area = el('div', { class: 'print-area' }, card);
  document.body.append(area);
  window.addEventListener('afterprint', () => area.remove(), { once: true });
  window.print();
}
