import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createField } from '../../components/field.js';
import { showToast } from '../../components/toast.js';
import { toFriendlyError } from '../../utils/errors.js';
import { listCategories, listRooms } from '../../services/master.service.js';
import {
  getAsset,
  createAsset,
  updateAsset,
  assetErrorMessage,
  findDuplicateAsset,
  getNextInventoryCode,
} from '../../services/asset.service.js';
import { BUCKETS, MAX_FILE_BYTES, uploadFile, getSignedUrl, removeFile } from '../../services/storage.service.js';
import { CONDITION_OPTIONS, USAGE_OPTIONS } from '../../utils/labels.js';

const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function blankToNull(value) {
  const text = String(value ?? '').trim();
  return text === '' ? null : text;
}

function photoPathFor(assetId, file) {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  return `assets/${assetId}/${Date.now()}.${ext}`;
}

export async function renderAssetForm({ navigate, params }) {
  const assetId = params?.id || null;
  const isEdit = Boolean(assetId);

  let asset = null;
  let categories = [];
  let rooms = [];
  let initialInventoryCode = '';

  try {
    const tasks = [listCategories(), listRooms()];
    if (isEdit) tasks.push(getAsset(assetId));
    else tasks.push(getNextInventoryCode().catch(() => ''));
    const results = await Promise.all(tasks);
    categories = results[0];
    rooms = results[1];
    if (isEdit) {
      asset = results[2];
    } else {
      initialInventoryCode = results[2] || '';
    }
  } catch (error) {
    return el(
      'section',
      { class: 'page' },
      el('div', { class: 'alert alert-danger' }, toFriendlyError(error)),
      el(
        'div',
        {},
        el('button', { type: 'button', class: 'btn btn-primary', onClick: () => navigate('/inventaris') }, 'Kembali ke Inventaris')
      )
    );
  }

  if (isEdit && !asset) {
    return el(
      'section',
      { class: 'page' },
      el('div', { class: 'alert alert-warning' }, 'Alat tidak ditemukan.'),
      el(
        'div',
        {},
        el('button', { type: 'button', class: 'btn btn-primary', onClick: () => navigate('/inventaris') }, 'Kembali ke Inventaris')
      )
    );
  }

  /* ---------- Foto ---------- */
  let pendingPhoto = null;
  let removePhoto = false;
  const oldPhotoPath = asset?.photo_path || null;

  const photoPreview = el('img', { class: 'photo-preview', alt: 'Foto alat', hidden: true });
  const photoPlaceholder = el('div', { class: 'logo-placeholder', 'aria-hidden': 'true' }, '+');
  const photoError = el('p', { class: 'field-error', hidden: true });
  const photoInput = el('input', { type: 'file', accept: ALLOWED_PHOTO_TYPES.join(','), hidden: true });
  const removePhotoButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-secondary btn-danger-text',
      hidden: true,
      onClick: () => {
        pendingPhoto = null;
        removePhoto = true;
        photoInput.value = '';
        photoPreview.hidden = true;
        photoPreview.removeAttribute('src');
        photoPlaceholder.hidden = false;
        removePhotoButton.hidden = true;
      },
    },
    'Hapus foto'
  );
  const choosePhotoButton = el(
    'button',
    { type: 'button', class: 'btn btn-secondary', onClick: () => photoInput.click() },
    'Pilih foto'
  );

  photoInput.addEventListener('change', () => {
    photoError.hidden = true;
    const file = photoInput.files?.[0];
    if (!file) return;

    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      photoError.textContent = 'Format file tidak didukung. Gunakan JPG, PNG, atau WebP.';
      photoError.hidden = false;
      photoInput.value = '';
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      photoError.textContent = 'Ukuran file lebih dari 10 MB.';
      photoError.hidden = false;
      photoInput.value = '';
      return;
    }

    pendingPhoto = file;
    removePhoto = false;
    photoPreview.src = URL.createObjectURL(file);
    photoPreview.hidden = false;
    photoPlaceholder.hidden = true;
    removePhotoButton.hidden = false;
  });

  const photoBox = el(
    'div',
    { class: 'logo-upload' },
    el('div', { class: 'photo-frame' }, photoPlaceholder, photoPreview),
    el(
      'div',
      { class: 'logo-actions' },
      el('div', { class: 'logo-buttons' }, choosePhotoButton, removePhotoButton),
      el('p', { class: 'field-hint' }, 'JPG, PNG, atau WebP. Maksimal 10 MB. Opsional.'),
      photoError
    ),
    photoInput
  );

  /* ---------- Identitas ---------- */
  function duplicateMessage(duplicate) {
    const ownerLabel = duplicate.name ? ` oleh "${duplicate.name}"` : '';
    const archivedLabel = duplicate.is_archived ? ' (diarsipkan)' : '';
    if (duplicate.matchField === 'inventory_code') {
      return `Kode inventaris "${duplicate.inventory_code}" sudah dipakai${ownerLabel}${archivedLabel}. Gunakan kode lain.`;
    }
    if (duplicate.matchField === 'kode_bmd') {
      return `Kode BMD "${duplicate.kode_bmd}" sudah dipakai${ownerLabel}${archivedLabel}. Gunakan kode lain.`;
    }
    return 'Data ganda. Periksa kode inventaris dan kode BMD.';
  }

  const kodeBmdInput = el('input', { type: 'text', placeholder: 'Contoh: 123.456.789.012.345.678.901.234.567', inputmode: 'numeric' });
  kodeBmdInput.value = asset?.kode_bmd ?? '';
  const kodeBmdField = createField({
    label: 'Kode BMD',
    name: 'asset-kode-bmd',
    control: kodeBmdInput,
    hint: 'Angka dan titik, minimal 27 karakter. Opsional.',
  });

  const codeInput = el('input', { type: 'text', placeholder: 'Contoh: ALKES-001', autocomplete: 'off' });
  codeInput.value = isEdit ? (asset?.inventory_code ?? '') : initialInventoryCode;

  const autoCodeButton = !isEdit
    ? el(
        'button',
        {
          type: 'button',
          class: 'password-toggle',
          onClick: async () => {
            autoCodeButton.disabled = true;
            autoCodeButton.textContent = 'Mengambil...';
            try {
              const nextCode = await getNextInventoryCode();
              codeInput.value = nextCode;
              codeField.setError('');
              errorBox.hidden = true;
            } catch (error) {
              showToast(`Gagal membuat kode otomatis: ${toFriendlyError(error)}`, { type: 'danger' });
            } finally {
              autoCodeButton.disabled = false;
              autoCodeButton.textContent = 'Isi otomatis';
            }
          },
        },
        'Isi otomatis'
      )
    : null;

  const codeField = createField({
    label: 'Kode inventaris',
    name: 'inventory-code',
    control: codeInput,
    required: true,
    aside: autoCodeButton,
    hint: isEdit
      ? 'Harus unik dan tidak boleh sama dengan alat lain.'
      : 'Terisi otomatis dan bertambah berurutan. Penyimpanan dibatalkan bila kode sudah dipakai.',
  });

  codeInput.addEventListener('input', () => {
    codeField.setError('');
  });
  codeInput.addEventListener('blur', async () => {
    const currentCode = codeInput.value.trim();
    if (!currentCode) return;
    try {
      const duplicate = await findDuplicateAsset({
        inventoryCode: currentCode,
        excludeId: asset?.id || null,
      });
      if (codeInput.value.trim() !== currentCode) return;
      if (duplicate) codeField.setError(duplicateMessage(duplicate));
    } catch {
      // Pengecekan wajib tetap dijalankan saat tombol simpan ditekan.
    }
  });

  kodeBmdInput.addEventListener('input', () => {
    kodeBmdField.setError('');
  });
  kodeBmdInput.addEventListener('blur', async () => {
    const currentBmd = kodeBmdInput.value.trim();
    if (!currentBmd) return;
    try {
      const duplicate = await findDuplicateAsset({
        kodeBmd: currentBmd,
        excludeId: asset?.id || null,
      });
      if (kodeBmdInput.value.trim() !== currentBmd) return;
      if (duplicate) kodeBmdField.setError(duplicateMessage(duplicate));
    } catch {
      // Pengecekan wajib tetap dijalankan saat tombol simpan ditekan.
    }
  });

  const nameInput = el('input', { type: 'text', placeholder: 'Nama alat' });
  nameInput.value = asset?.name ?? '';
  const nameField = createField({ label: 'Nama alat', name: 'asset-name', control: nameInput, required: true });

  const categorySelect = el(
    'select',
    {},
    el('option', { value: '' }, 'Pilih kategori'),
    categories.map((category) => el('option', { value: category.id }, category.name))
  );
  categorySelect.value = asset?.category_id ?? '';
  const categoryField = createField({ label: 'Kategori', name: 'asset-category', control: categorySelect });

  const brandInput = el('input', { type: 'text', placeholder: 'Merek alat' });
  brandInput.value = asset?.brand ?? '';
  const brandField = createField({ label: 'Merek', name: 'asset-brand', control: brandInput });

  const modelInput = el('input', { type: 'text', placeholder: 'Model atau tipe' });
  modelInput.value = asset?.model_type ?? '';
  const modelField = createField({ label: 'Model / tipe', name: 'asset-model', control: modelInput });

  const serialInput = el('input', { type: 'text', placeholder: 'Nomor seri' });
  serialInput.value = asset?.serial_number ?? '';
  const serialField = createField({
    label: 'Nomor seri (SN)',
    name: 'asset-serial',
    control: serialInput,
    hint: 'Opsional. Harus unik bila diisi.',
  });

  /* ---------- Spesifikasi ---------- */
  const manufacturerInput = el('input', { type: 'text', placeholder: 'Nama pabrik atau vendor' });
  manufacturerInput.value = asset?.manufacturer ?? '';
  const manufacturerField = createField({
    label: 'Produsen / vendor',
    name: 'asset-manufacturer',
    control: manufacturerInput,
  });

  const specInput = el('textarea', { rows: 3, placeholder: 'Spesifikasi ringkas alat' });
  specInput.value = asset?.specification ?? '';
  const specField = createField({ label: 'Spesifikasi ringkas', name: 'asset-spec', control: specInput });

  /* ---------- Pengadaan ---------- */
  const yearInput = el('input', { type: 'number', min: 1900, max: 2200, step: 1, placeholder: 'Contoh: 2024' });
  yearInput.value = asset?.procurement_year ?? '';
  const yearField = createField({ label: 'Tahun pengadaan', name: 'procurement-year', control: yearInput });

  const dateInput = el('input', { type: 'date' });
  dateInput.value = asset?.procurement_date ?? '';
  const dateField = createField({ label: 'Tanggal pengadaan', name: 'procurement-date', control: dateInput });

  const sourceInput = el('input', { type: 'text', placeholder: 'Contoh: DAK, APBD, hibah' });
  sourceInput.value = asset?.procurement_source ?? '';
  const sourceField = createField({ label: 'Sumber pengadaan', name: 'procurement-source', control: sourceInput });

  const valueInput = el('input', { type: 'number', min: 0, step: '0.01', placeholder: '0' });
  valueInput.value = asset?.procurement_value ?? '';
  const valueField = createField({ label: 'Nilai pengadaan (Rp)', name: 'procurement-value', control: valueInput });

  /* ---------- Lokasi, kondisi, status ---------- */
  const locationLocked = isEdit && Boolean(asset?.current_room_id);
  const roomSelect = el(
    'select',
    {},
    el('option', { value: '' }, 'Belum ditempatkan'),
    rooms.map((room) =>
      el('option', { value: room.id }, room.is_active ? room.name : `${room.name} (nonaktif)`)
    )
  );
  roomSelect.value = asset?.current_room_id ?? '';
  roomSelect.disabled = locationLocked;
  const roomField = createField({
    label: 'Ruangan / lokasi saat ini',
    name: 'asset-room',
    control: roomSelect,
    hint: locationLocked
      ? 'Lokasi terkunci. Perubahan lokasi dilakukan melalui menu Mutasi.'
      : 'Penempatan awal. Setelah terisi, lokasi hanya dapat diubah melalui mutasi.',
  });

  const conditionSelect = el(
    'select',
    {},
    CONDITION_OPTIONS.map((option) => el('option', { value: option.value }, option.label))
  );
  conditionSelect.value = asset?.condition_status ?? 'unknown';
  const conditionField = createField({ label: 'Kondisi', name: 'asset-condition', control: conditionSelect });

  const usageSelect = el(
    'select',
    {},
    USAGE_OPTIONS.map((option) => el('option', { value: option.value }, option.label))
  );
  usageSelect.value = asset?.usage_status ?? 'in_use';
  const usageField = createField({ label: 'Status penggunaan', name: 'asset-usage', control: usageSelect });

  /* ---------- Kalibrasi ---------- */
  const calibrationCheckbox = el('input', { type: 'checkbox' });
  calibrationCheckbox.checked = Boolean(asset?.calibration_required);

  const intervalInput = el('input', { type: 'number', min: 1, step: 1, placeholder: 'Contoh: 12' });
  intervalInput.value = asset?.calibration_interval_months ?? '';
  const intervalField = createField({
    label: 'Interval kalibrasi (bulan)',
    name: 'calibration-interval',
    control: intervalInput,
    hint: 'Opsional.',
  });

  function syncInterval() {
    intervalField.wrapper.hidden = !calibrationCheckbox.checked;
  }
  calibrationCheckbox.addEventListener('change', syncInterval);
  syncInterval();

  /* ---------- Catatan ---------- */
  const notesInput = el('textarea', { rows: 3, placeholder: 'Catatan tambahan' });
  notesInput.value = asset?.notes ?? '';
  const notesField = createField({ label: 'Keterangan / catatan', name: 'asset-notes', control: notesInput });

  /* ---------- Form ---------- */
  const errorBox = el('div', { class: 'alert alert-danger', role: 'alert', hidden: true });
  const saveButton = el('button', { type: 'submit', class: 'btn btn-primary' }, 'Simpan alat');
  const cancelButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-secondary',
      onClick: () => navigate(isEdit ? `/inventaris/${asset.id}` : '/inventaris'),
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
      'Identitas alat',
      el(
        'div',
        { class: 'form-grid' },
        codeField.wrapper,
        kodeBmdField.wrapper,
        nameField.wrapper,
        categoryField.wrapper,
        serialField.wrapper,
        brandField.wrapper,
        modelField.wrapper
      )
    ),
    section(
      'Spesifikasi',
      el('div', { class: 'form-grid' }, manufacturerField.wrapper),
      specField.wrapper
    ),
    section(
      'Pengadaan',
      el(
        'div',
        { class: 'form-grid' },
        yearField.wrapper,
        dateField.wrapper,
        sourceField.wrapper,
        valueField.wrapper
      )
    ),
    section(
      'Lokasi, kondisi, dan status',
      el('div', { class: 'form-grid' }, roomField.wrapper, conditionField.wrapper, usageField.wrapper)
    ),
    section(
      'Pengaturan kalibrasi',
      el(
        'label',
        { class: 'checkbox-field' },
        calibrationCheckbox,
        el('span', {}, 'Alat wajib kalibrasi')
      ),
      intervalField.wrapper
    ),
    section(
      'Foto dan catatan',
      el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Foto alat'), photoBox),
      notesField.wrapper
    ),
    errorBox,
    el('div', { class: 'form-actions-bar' }, cancelButton, saveButton)
  );

  function validateForm() {
    let hasError = false;
    const set = (field, message) => {
      field.setError(message);
      if (message) hasError = true;
    };

    const kodeBmdRaw = kodeBmdInput.value.trim();
    if (kodeBmdRaw) {
      const digitCount = (kodeBmdRaw.match(/\d/g) || []).length;
      const validFormat = /^[0-9.]+$/.test(kodeBmdRaw) && digitCount >= 27;
      set(kodeBmdField, validFormat ? '' : 'Kode BMD harus angka dan titik, minimal 27 karakter.');
    } else {
      kodeBmdField.setError('');
    }

    set(codeField, codeInput.value.trim() ? '' : 'Kode inventaris wajib diisi.');
    set(nameField, nameInput.value.trim() ? '' : 'Nama alat wajib diisi.');
    categoryField.setError('');

    const yearRaw = yearInput.value.trim();
    if (yearRaw) {
      const yearNumber = Number(yearRaw);
      set(
        yearField,
        !Number.isInteger(yearNumber) || yearNumber < 1900 || yearNumber > 2200
          ? 'Isi tahun 1900 sampai 2200.'
          : ''
      );
    } else {
      yearField.setError('');
    }

    const valueRaw = valueInput.value.trim();
    if (valueRaw) {
      const valueNumber = Number(valueRaw);
      set(valueField, Number.isNaN(valueNumber) || valueNumber < 0 ? 'Nilai pengadaan tidak boleh negatif.' : '');
    } else {
      valueField.setError('');
    }

    const intervalRaw = intervalInput.value.trim();
    if (calibrationCheckbox.checked && intervalRaw) {
      const months = Number(intervalRaw);
      set(
        intervalField,
        !Number.isInteger(months) || months < 1 ? 'Isi interval bulan dengan angka bulat minimal 1.' : ''
      );
    } else {
      intervalField.setError('');
    }

    return !hasError;
  }

  function buildPayload() {
    const payload = {
      inventory_code: codeInput.value.trim(),
      kode_bmd: blankToNull(kodeBmdInput.value),
      name: nameInput.value.trim(),
      category_id: categorySelect.value || null,
      brand: blankToNull(brandInput.value),
      model_type: blankToNull(modelInput.value),
      serial_number: blankToNull(serialInput.value),
      manufacturer: blankToNull(manufacturerInput.value),
      specification: blankToNull(specInput.value),
      procurement_year: yearInput.value.trim() ? Number(yearInput.value.trim()) : null,
      procurement_date: dateInput.value || null,
      procurement_source: blankToNull(sourceInput.value),
      procurement_value: valueInput.value.trim() ? Number(valueInput.value.trim()) : null,
      condition_status: conditionSelect.value,
      usage_status: usageSelect.value,
      calibration_required: calibrationCheckbox.checked,
      calibration_interval_months:
        calibrationCheckbox.checked && intervalInput.value.trim() ? Number(intervalInput.value.trim()) : null,
      notes: blankToNull(notesInput.value),
    };

    if (!locationLocked) {
      payload.current_room_id = roomSelect.value || null;
    }
    return payload;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.hidden = true;
    if (!validateForm()) return;

    saveButton.disabled = true;
    saveButton.textContent = 'Menyimpan...';
    let uploadedPath = null;

    // Batalkan simpan bila kode inventaris atau kode BMD sudah dipakai.
    let duplicate = null;
    try {
      duplicate = await findDuplicateAsset({
        inventoryCode: codeInput.value.trim(),
        kodeBmd: kodeBmdInput.value.trim(),
        excludeId: asset?.id || null,
      });
    } catch (checkError) {
      errorBox.textContent = `Gagal memverifikasi keunikan kode: ${toFriendlyError(checkError)}`;
      errorBox.hidden = false;
      errorBox.scrollIntoView?.({ block: 'nearest' });
      saveButton.disabled = false;
      saveButton.textContent = 'Simpan alat';
      return;
    }
    if (duplicate) {
      const msg = `Penyimpanan dibatalkan: ${duplicateMessage(duplicate)}`;
      if (duplicate.matchField === 'inventory_code') {
        codeField.setError(duplicateMessage(duplicate));
        codeInput.focus();
      } else if (duplicate.matchField === 'kode_bmd') {
        kodeBmdField.setError(duplicateMessage(duplicate));
        kodeBmdInput.focus();
      }
      errorBox.textContent = msg;
      errorBox.hidden = false;
      errorBox.scrollIntoView?.({ block: 'nearest' });
      showToast(msg, { type: 'danger', duration: 5000 });
      saveButton.disabled = false;
      saveButton.textContent = 'Simpan alat';
      return;
    }

    try {
      const payload = buildPayload();
      if (!asset) {
        const created = await createAsset(payload);

        if (pendingPhoto) {
          try {
            const path = photoPathFor(created.id, pendingPhoto);
            await uploadFile(BUCKETS.assetPhotos, path, pendingPhoto);
            await updateAsset(created.id, { photo_path: path });
          } catch (photoUploadError) {
            showToast(
              `Alat tersimpan, tetapi foto gagal diunggah: ${toFriendlyError(photoUploadError)}`,
              { type: 'warning', duration: 6000 }
            );
          }
        }

        showToast('Alat berhasil ditambahkan.', { type: 'success' });
        navigate(`/inventaris/${created.id}`);
        return;
      }

      const updatePayload = { ...payload };
      let newPhotoPath = oldPhotoPath;

      if (pendingPhoto) {
        uploadedPath = photoPathFor(asset.id, pendingPhoto);
        await uploadFile(BUCKETS.assetPhotos, uploadedPath, pendingPhoto);
        newPhotoPath = uploadedPath;
      } else if (removePhoto) {
        newPhotoPath = null;
      }

      if (newPhotoPath !== oldPhotoPath) {
        updatePayload.photo_path = newPhotoPath;
      }

      await updateAsset(asset.id, updatePayload);

      if (oldPhotoPath && oldPhotoPath !== newPhotoPath) {
        try {
          await removeFile(BUCKETS.assetPhotos, oldPhotoPath);
        } catch {
          // File lama boleh tertinggal di Storage.
        }
      }

      showToast('Alat berhasil diperbarui.', { type: 'success' });
      navigate(`/inventaris/${asset.id}`);
    } catch (error) {
      if (uploadedPath) {
        try {
          await removeFile(BUCKETS.assetPhotos, uploadedPath);
        } catch {
          // Abaikan pembersihan file yang gagal.
        }
      }
      const friendlyMsg = assetErrorMessage(error);
      if (error?.code === '23505' || /duplicate key/i.test(error?.message || '')) {
        if (/inventory_code/i.test(error?.message || '')) codeField.setError(friendlyMsg);
        else if (/kode_bmd/i.test(error?.message || '')) kodeBmdField.setError(friendlyMsg);
        else if (/serial_number/i.test(error?.message || '')) serialField.setError(friendlyMsg);
      }
      errorBox.textContent = friendlyMsg;
      errorBox.hidden = false;
      errorBox.scrollIntoView?.({ block: 'nearest' });
      saveButton.disabled = false;
      saveButton.textContent = 'Simpan alat';
    }
  });

  if (oldPhotoPath) {
    getSignedUrl(BUCKETS.assetPhotos, oldPhotoPath)
      .then((url) => {
        if (pendingPhoto || removePhoto) return;
        photoPreview.src = url;
        photoPreview.hidden = false;
        photoPlaceholder.hidden = true;
        removePhotoButton.hidden = false;
      })
      .catch(() => {
        photoPreview.hidden = true;
        photoPlaceholder.hidden = false;
      });
  }

  return el(
    'section',
    { class: 'page' },
    createPageHeader({
      title: isEdit ? 'Ubah Alat' : 'Tambah Alat',
      description: isEdit
        ? 'Perbarui data alat. Lokasi yang sudah terisi hanya dapat diubah melalui menu Mutasi.'
        : 'Isi data alat kesehatan baru. Kolom bertanda * wajib diisi.',
    }),
    form
  );
}
