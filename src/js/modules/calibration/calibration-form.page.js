import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createField } from '../../components/field.js';
import { showToast } from '../../components/toast.js';
import { toFriendlyError } from '../../utils/errors.js';
import { listAssetOptions } from '../../services/asset.service.js';
import { listCalibrationProviders } from '../../services/master.service.js';
import { getCalibration, createCalibration, updateCalibration } from '../../services/calibration.service.js';
import { BUCKETS, MAX_FILE_BYTES, uploadFile, removeFile } from '../../services/storage.service.js';
import { CALIBRATION_RESULT_OPTIONS } from '../../utils/labels.js';

const ALLOWED_CERT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

function blankToNull(value) {
  const text = String(value ?? '').trim();
  return text === '' ? null : text;
}

function certificatePathFor(recordId, file) {
  const ext = (file.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf';
  return `calibration/${recordId}/${Date.now()}.${ext}`;
}

function addMonthsToDate(dateStr, months) {
  const [year, month, day] = String(dateStr).split('-').map(Number);
  if (!year || !month || !day) return '';
  const date = new Date(Date.UTC(year, month - 1, day));
  const originalDay = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(originalDay, lastDay));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function localToday() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function renderCalibrationForm({ navigate, params, query }) {
  const recordId = params?.id || null;
  const isEdit = Boolean(recordId);

  let record = null;
  let assets = [];
  let providers = [];

  try {
    const tasks = [listAssetOptions(), listCalibrationProviders()];
    if (isEdit) tasks.push(getCalibration(recordId));
    const results = await Promise.all(tasks);
    assets = results[0];
    providers = results[1];
    record = isEdit ? results[2] : null;
  } catch (error) {
    return el(
      'section',
      { class: 'page' },
      el('div', { class: 'alert alert-danger' }, toFriendlyError(error)),
      el(
        'div',
        {},
        el(
          'button',
          { type: 'button', class: 'btn btn-primary', onClick: () => navigate('/kalibrasi') },
          'Kembali ke Kalibrasi'
        )
      )
    );
  }

  if (isEdit && !record) {
    return el(
      'section',
      { class: 'page' },
      el('div', { class: 'alert alert-warning' }, 'Catatan kalibrasi tidak ditemukan.'),
      el(
        'div',
        {},
        el(
          'button',
          { type: 'button', class: 'btn btn-primary', onClick: () => navigate('/kalibrasi') },
          'Kembali ke Kalibrasi'
        )
      )
    );
  }

  /* ---------- Sertifikat ---------- */
  let pendingCert = null;
  let removeCert = false;
  const oldCertPath = record?.certificate_path || null;

  const certError = el('p', { class: 'field-error', hidden: true });
  const certName = el('p', { class: 'file-name', hidden: true });
  const certInput = el('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png', hidden: true });
  const removeCertButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-secondary btn-danger-text',
      hidden: true,
      onClick: () => {
        pendingCert = null;
        removeCert = true;
        certInput.value = '';
        certName.hidden = true;
        certName.textContent = '';
        removeCertButton.hidden = true;
      },
    },
    'Hapus sertifikat'
  );
  const chooseCertButton = el(
    'button',
    { type: 'button', class: 'btn btn-secondary', onClick: () => certInput.click() },
    'Pilih sertifikat'
  );

  if (oldCertPath) {
    certName.textContent = `Sertifikat tersimpan: ${oldCertPath.split('/').pop()}`;
    certName.hidden = false;
    removeCertButton.hidden = false;
  }

  certInput.addEventListener('change', () => {
    certError.hidden = true;
    const file = certInput.files?.[0];
    if (!file) return;

    if (!ALLOWED_CERT_TYPES.includes(file.type)) {
      certError.textContent = 'Format file tidak didukung. Gunakan PDF, JPG, atau PNG.';
      certError.hidden = false;
      certInput.value = '';
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      certError.textContent = 'Ukuran file lebih dari 10 MB.';
      certError.hidden = false;
      certInput.value = '';
      return;
    }

    pendingCert = file;
    removeCert = false;
    certName.textContent = file.name;
    certName.hidden = false;
    removeCertButton.hidden = false;
  });

  const certBox = el(
    'div',
    { class: 'attachment-box' },
    el('div', { class: 'logo-buttons' }, chooseCertButton, removeCertButton),
    certName,
    el('p', { class: 'field-hint' }, 'PDF, JPG, atau PNG. Maksimal 10 MB. Opsional.'),
    certError,
    certInput
  );

  /* ---------- Alat ---------- */
  const assetSelect = el('select', {}, el('option', { value: '' }, 'Pilih alat'));
  const optionAssets = [...assets];
  if (record?.asset && !optionAssets.some((item) => item.id === record.asset.id)) {
    optionAssets.unshift({ ...record.asset });
  }
  for (const item of optionAssets) {
    const suffix = item.is_archived ? ' (arsip)' : '';
    assetSelect.append(el('option', { value: item.id }, `${item.inventory_code} — ${item.name}${suffix}`));
  }
  assetSelect.value = record?.asset_id || query?.asset || '';
  const assetField = createField({
    label: 'Alat',
    name: 'calibration-asset',
    control: assetSelect,
    required: true,
  });

  /* ---------- Data kalibrasi ---------- */
  const dateInput = el('input', { type: 'date' });
  dateInput.value = record?.calibration_date ?? (isEdit ? '' : localToday());
  const dateField = createField({
    label: 'Tanggal kalibrasi',
    name: 'calibration-date',
    control: dateInput,
    required: true,
  });

  const validInput = el('input', { type: 'date' });
  validInput.value = record?.valid_until ?? '';
  const validField = createField({
    label: 'Berlaku sampai',
    name: 'calibration-valid-until',
    control: validInput,
    required: true,
    hint: 'Harus sama atau setelah tanggal kalibrasi. Terisi otomatis dari interval kalibrasi alat bila tersedia.',
  });

  let validTouched = Boolean(record?.valid_until);
  validInput.addEventListener('input', () => {
    validTouched = true;
  });

  function suggestValidUntil() {
    if (validTouched) return;
    const selectedAsset = optionAssets.find((item) => item.id === assetSelect.value);
    const months = selectedAsset?.calibration_interval_months;
    const dateValue = dateInput.value;
    if (!months || !dateValue) return;
    validInput.value = addMonthsToDate(dateValue, months);
  }

  assetSelect.addEventListener('change', suggestValidUntil);
  dateInput.addEventListener('change', suggestValidUntil);

  const providerDatalist = el(
    'datalist',
    { id: 'calibration-provider-list' },
    providers.filter((item) => item.is_active !== false).map((item) => el('option', { value: item.name }))
  );
  const providerInput = el('input', { type: 'text', placeholder: 'Nama penyelenggara atau laboratorium' });
  providerInput.setAttribute('list', 'calibration-provider-list');
  providerInput.value = record?.provider_name ?? '';
  const providerField = createField({
    label: 'Penyelenggara / laboratorium',
    name: 'calibration-provider',
    control: providerInput,
    hint: 'Ketik bebas atau pilih dari daftar penyelenggara di Pengaturan.',
  });

  const certificateInput = el('input', { type: 'text', placeholder: 'Nomor sertifikat kalibrasi' });
  certificateInput.value = record?.certificate_number ?? '';
  const certificateField = createField({
    label: 'Nomor sertifikat',
    name: 'calibration-certificate-number',
    control: certificateInput,
    hint: 'Opsional bila tidak tersedia, tetapi sebaiknya diisi.',
  });

  const resultSelect = el(
    'select',
    {},
    CALIBRATION_RESULT_OPTIONS.map((option) => el('option', { value: option.value }, option.label))
  );
  resultSelect.value = record?.result_status ?? 'pass';
  const resultField = createField({
    label: 'Hasil kalibrasi',
    name: 'calibration-result',
    control: resultSelect,
    required: true,
  });

  const notesInput = el('textarea', { rows: 3, placeholder: 'Catatan tambahan' });
  notesInput.value = record?.notes ?? '';
  const notesField = createField({ label: 'Catatan', name: 'calibration-notes', control: notesInput });

  /* ---------- Form ---------- */
  const errorBox = el('div', { class: 'alert alert-danger', role: 'alert', hidden: true });
  const saveButton = el('button', { type: 'submit', class: 'btn btn-primary' }, 'Simpan catatan');
  const cancelButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-secondary',
      onClick: () => navigate(isEdit ? `/kalibrasi/${record.id}` : '/kalibrasi'),
    },
    'Batal'
  );

  function section(title, ...children) {
    return el('section', { class: 'card form-stack' }, el('h2', { class: 'form-section-title' }, title), ...children);
  }

  const form = el(
    'form',
    { class: 'form-stack', novalidate: true },
    section(
      'Alat dan tanggal',
      el(
        'div',
        { class: 'form-grid' },
        assetField.wrapper,
        dateField.wrapper,
        validField.wrapper,
        resultField.wrapper
      )
    ),
    section(
      'Penyelenggara dan sertifikat',
      el('div', { class: 'form-grid' }, providerField.wrapper, certificateField.wrapper),
      providerDatalist,
      el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Lampiran sertifikat'), certBox)
    ),
    section('Catatan', notesField.wrapper),
    errorBox,
    el('div', { class: 'form-actions-bar' }, cancelButton, saveButton)
  );

  function validateForm() {
    let hasError = false;
    const set = (field, message) => {
      field.setError(message);
      if (message) hasError = true;
    };

    set(assetField, assetSelect.value ? '' : 'Alat wajib dipilih.');
    set(dateField, dateInput.value ? '' : 'Tanggal kalibrasi wajib diisi.');
    set(validField, validInput.value ? '' : 'Tanggal berlaku sampai wajib diisi.');

    if (dateInput.value && validInput.value && validInput.value < dateInput.value) {
      set(validField, 'Tanggal berlaku sampai tidak boleh sebelum tanggal kalibrasi.');
    }

    return !hasError;
  }

  function buildPayload() {
    return {
      asset_id: assetSelect.value,
      calibration_date: dateInput.value,
      provider_name: blankToNull(providerInput.value),
      certificate_number: blankToNull(certificateInput.value),
      result_status: resultSelect.value,
      valid_until: validInput.value,
      notes: blankToNull(notesInput.value),
    };
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.hidden = true;
    if (!validateForm()) return;

    const payload = buildPayload();
    saveButton.disabled = true;
    saveButton.textContent = 'Menyimpan...';
    let uploadedPath = null;

    try {
      if (!record) {
        const created = await createCalibration(payload);

        if (pendingCert) {
          try {
            const path = certificatePathFor(created.id, pendingCert);
            await uploadFile(BUCKETS.calibrationCertificates, path, pendingCert);
            await updateCalibration(created.id, { certificate_path: path });
          } catch (uploadError) {
            showToast(
              `Catatan tersimpan, tetapi sertifikat gagal diunggah: ${toFriendlyError(uploadError)}`,
              { type: 'warning', duration: 6000 }
            );
          }
        }

        showToast('Catatan kalibrasi berhasil disimpan.', { type: 'success' });
        navigate(`/kalibrasi/${created.id}`);
        return;
      }

      const updatePayload = { ...payload };
      let newCertPath = oldCertPath;

      if (pendingCert) {
        uploadedPath = certificatePathFor(record.id, pendingCert);
        await uploadFile(BUCKETS.calibrationCertificates, uploadedPath, pendingCert);
        newCertPath = uploadedPath;
      } else if (removeCert) {
        newCertPath = null;
      }

      if (newCertPath !== oldCertPath) {
        updatePayload.certificate_path = newCertPath;
      }

      await updateCalibration(record.id, updatePayload);

      if (oldCertPath && oldCertPath !== newCertPath) {
        try {
          await removeFile(BUCKETS.calibrationCertificates, oldCertPath);
        } catch {
          // File lama boleh tertinggal di Storage.
        }
      }

      showToast('Catatan kalibrasi berhasil diperbarui.', { type: 'success' });
      navigate(`/kalibrasi/${record.id}`);
    } catch (error) {
      if (uploadedPath) {
        try {
          await removeFile(BUCKETS.calibrationCertificates, uploadedPath);
        } catch {
          // Abaikan pembersihan file yang gagal.
        }
      }
      errorBox.textContent = toFriendlyError(error);
      errorBox.hidden = false;
      errorBox.scrollIntoView?.({ block: 'nearest' });
      saveButton.disabled = false;
      saveButton.textContent = 'Simpan catatan';
    }
  });

  suggestValidUntil();

  return el(
    'section',
    { class: 'page' },
    createPageHeader({
      title: isEdit ? 'Ubah Catatan Kalibrasi' : 'Catat Kalibrasi',
      description: isEdit
        ? `Nomor catatan: ${record.record_number}`
        : 'Isi hasil kalibrasi. Kolom bertanda * wajib diisi.',
    }),
    form
  );
}
