import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createField } from '../../components/field.js';
import { showToast } from '../../components/toast.js';
import { toFriendlyError } from '../../utils/errors.js';
import { listCategories, listRooms, ensureCategoryByName } from '../../services/master.service.js';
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

function formatReadableDate(dateStr) {
  const [year, month, day] = String(dateStr).split('-').map(Number);
  if (!year || !month || !day) return dateStr;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return `${String(day).padStart(2, '0')} ${months[month - 1]} ${year}`;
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
  let autoInventoryCode = '';

  try {
    const tasks = [listCategories(), listRooms()];
    if (isEdit) tasks.push(getAsset(assetId));
    else tasks.push(getNextInventoryCode());
    const results = await Promise.all(tasks);
    categories = results[0];
    rooms = results[1];
    if (isEdit) {
      asset = results[2];
    } else {
      autoInventoryCode = results[2] || '';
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
  const kodeBmdInput = el('input', {
    type: 'text',
    placeholder: 'Contoh: 1.3.2.07.001.005.081.000009',
    autocomplete: 'off',
  });
  kodeBmdInput.value = asset?.kode_bmd ?? '';
  const kodeBmdField = createField({
    label: 'Kode BMD',
    name: 'asset-kode-bmd',
    control: kodeBmdInput,
    hint: 'Hanya angka dan titik (format bebas). Opsional.',
  });
  kodeBmdInput.addEventListener('input', () => {
    kodeBmdField.setError('');
  });

  const codeInput = el('input', {
    type: 'text',
    placeholder: 'Otomatis',
    autocomplete: 'off',
    readonly: true,
  });
  codeInput.value = isEdit ? (asset?.inventory_code ?? '') : autoInventoryCode;
  const codeField = createField({
    label: 'Kode inventaris',
    name: 'inventory-code',
    control: codeInput,
    required: true,
    hint: isEdit
      ? 'Kunci unik alat (dibuat otomatis, tidak dapat diubah).'
      : 'Terisi otomatis berurutan sesuai data alat (tidak perlu diisi manual).',
  });

  const initialCategory =
    categories.find((category) => category.id === asset?.category_id) ||
    categories.find(
      (category) =>
        asset?.name && String(category.name ?? '').trim().toLowerCase() === String(asset.name).trim().toLowerCase()
    ) ||
    null;

  let selectedCategoryId = initialCategory?.id || '';
  let activeOptionIndex = -1;
  let renderedOptions = [];

  const nameInput = el('input', {
    type: 'text',
    class: 'combobox-input',
    role: 'combobox',
    'aria-autocomplete': 'list',
    'aria-expanded': 'false',
    autocomplete: 'off',
    placeholder: 'Pilih atau ketik nama alat',
  });
  nameInput.value = initialCategory?.name ?? asset?.name ?? '';

  const nameMenu = el('ul', {
    class: 'combobox-menu',
    role: 'listbox',
    hidden: true,
  });

  const nameToggle = el('button', {
    type: 'button',
    class: 'combobox-toggle',
    tabindex: '-1',
    'aria-label': 'Tampilkan daftar nama alat',
    html: '<svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M4.22 6.22a.75.75 0 0 1 1.06 0L8 8.94l2.72-2.72a.75.75 0 1 1 1.06 1.06l-3.25 3.25a.75.75 0 0 1-1.06 0L4.22 7.28a.75.75 0 0 1 0-1.06Z"/></svg>',
  });

  const nameCombo = el('div', { class: 'combobox' }, nameInput, nameToggle, nameMenu);

  const nameField = createField({
    label: 'Nama alat',
    name: 'asset-category',
    control: nameInput,
    required: true,
    hint: 'Pilih dari daftar atau ketik untuk mencari. Nama baru akan otomatis ditambahkan ke Pengaturan.',
  });
  nameInput.replaceWith(nameCombo);
  nameCombo.prepend(nameInput);

  function findLocalCategoryByName(text) {
    const key = String(text ?? '').trim().toLowerCase();
    if (!key) return null;
    return categories.find((item) => String(item.name ?? '').trim().toLowerCase() === key) ?? null;
  }

  function closeNameMenu() {
    nameMenu.hidden = true;
    nameInput.setAttribute('aria-expanded', 'false');
    activeOptionIndex = -1;
  }

  function updateActiveOption(index) {
    activeOptionIndex = index;
    const buttons = nameMenu.querySelectorAll('.combobox-option');
    buttons.forEach((btn, idx) => {
      const isActive = idx === activeOptionIndex;
      btn.classList.toggle('is-active', isActive);
      if (isActive) btn.scrollIntoView?.({ block: 'nearest' });
    });
  }

  function selectOption(option) {
    if (!option) return;
    nameInput.value = option.name;
    selectedCategoryId = option.isCreate ? '' : option.id;
    nameField.setError('');
    closeNameMenu();
  }

  function renderNameMenu({ showAll = false } = {}) {
    const queryRaw = nameInput.value.trim();
    const query = showAll ? '' : queryRaw.toLowerCase();
    const filtered = query
      ? categories.filter((item) => String(item.name ?? '').toLowerCase().includes(query))
      : categories;

    renderedOptions = filtered.map((item) => ({ id: item.id, name: item.name, isCreate: false }));
    const exactMatch = findLocalCategoryByName(queryRaw);

    if (queryRaw && !exactMatch) {
      renderedOptions.push({ id: '', name: queryRaw, isCreate: true });
    }

    nameMenu.replaceChildren();
    if (!renderedOptions.length) {
      nameMenu.append(
        el('li', { class: 'combobox-empty' }, 'Belum ada nama alat di Pengaturan. Ketik untuk menambahkan baru.')
      );
    } else {
      renderedOptions.forEach((option, idx) => {
        const isSelected = !option.isCreate && option.id === selectedCategoryId;
        const btn = el(
          'button',
          {
            type: 'button',
            role: 'option',
            class: [
              'combobox-option',
              isSelected ? 'is-selected' : '',
              option.isCreate ? 'is-create' : '',
            ]
              .filter(Boolean)
              .join(' '),
            'aria-selected': String(isSelected),
            onMouseDown: (event) => {
              event.preventDefault();
              selectOption(option);
            },
            onMouseEnter: () => updateActiveOption(idx),
          },
          option.isCreate ? `+ Tambah "${option.name}" ke daftar Nama alat` : option.name
        );
        nameMenu.append(el('li', {}, btn));
      });
    }

    activeOptionIndex = renderedOptions.length ? 0 : -1;
    if (activeOptionIndex >= 0) updateActiveOption(activeOptionIndex);
    nameMenu.hidden = false;
    nameInput.setAttribute('aria-expanded', 'true');
  }

  nameInput.addEventListener('focus', () => {
    renderNameMenu({ showAll: !nameInput.value.trim() || Boolean(findLocalCategoryByName(nameInput.value)) });
  });
  nameInput.addEventListener('input', () => {
    const matched = findLocalCategoryByName(nameInput.value);
    selectedCategoryId = matched ? matched.id : '';
    nameField.setError('');
    renderNameMenu({ showAll: false });
  });
  nameInput.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (nameMenu.hidden) {
        renderNameMenu({ showAll: !nameInput.value.trim() });
        return;
      }
      if (!renderedOptions.length) return;
      updateActiveOption((activeOptionIndex + 1) % renderedOptions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (nameMenu.hidden) {
        renderNameMenu({ showAll: !nameInput.value.trim() });
        return;
      }
      if (!renderedOptions.length) return;
      updateActiveOption((activeOptionIndex - 1 + renderedOptions.length) % renderedOptions.length);
    } else if (event.key === 'Enter' && !nameMenu.hidden) {
      event.preventDefault();
      if (activeOptionIndex >= 0 && renderedOptions[activeOptionIndex]) {
        selectOption(renderedOptions[activeOptionIndex]);
      } else {
        closeNameMenu();
      }
    } else if (event.key === 'Escape' && !nameMenu.hidden) {
      event.preventDefault();
      closeNameMenu();
    }
  });
  nameInput.addEventListener('blur', () => {
    setTimeout(closeNameMenu, 120);
  });
  nameToggle.addEventListener('mousedown', (event) => {
    event.preventDefault();
    if (!nameMenu.hidden) {
      closeNameMenu();
    } else {
      nameInput.focus();
      renderNameMenu({ showAll: true });
    }
  });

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

  const initialCalDateInput = el('input', { type: 'date' });
  initialCalDateInput.value = asset?.initial_calibration_date ?? '';
  const initialCalHint = el('p', { class: 'field-hint' });
  const initialCalDateField = createField({
    label: 'Tanggal kalibrasi pertama',
    name: 'initial-calibration-date',
    control: initialCalDateInput,
  });
  initialCalDateField.wrapper.append(initialCalHint);

  function updateInitialCalHint() {
    const val = initialCalDateInput.value;
    const months = Number(asset?.calibration_interval_months) > 0 ? Number(asset.calibration_interval_months) : 12;
    if (val) {
      const nextDue = addMonthsToDate(val, months);
      initialCalHint.textContent = `Jatuh tempo kalibrasi berikutnya otomatis: ${formatReadableDate(nextDue)} (+1 tahun). Warna status di Inventaris: hijau (> 3 bulan), kuning (1–3 bulan), merah (≤ 30 hari / lewat).`;
    } else {
      initialCalHint.textContent =
        'Opsional. Jika diisi, hitung mundur 1 tahun (hijau > 3 bulan, kuning ≤ 3 bulan, merah ≤ 30 hari / lewat) langsung tampil di Inventaris. Kosongkan bila alat belum pernah dikalibrasi.';
    }
  }

  function syncCalibrationFields() {
    initialCalDateField.wrapper.hidden = !calibrationCheckbox.checked;
    updateInitialCalHint();
  }
  calibrationCheckbox.addEventListener('change', syncCalibrationFields);
  initialCalDateInput.addEventListener('input', updateInitialCalHint);
  initialCalDateInput.addEventListener('change', updateInitialCalHint);
  syncCalibrationFields();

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
      initialCalDateField.wrapper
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
      const validFormat = /^[0-9.]+$/.test(kodeBmdRaw) && /[0-9]/.test(kodeBmdRaw);
      set(kodeBmdField, validFormat ? '' : 'Kode BMD hanya boleh berisi angka dan titik.');
    } else {
      kodeBmdField.setError('');
    }

    if (isEdit) {
      set(codeField, codeInput.value.trim() ? '' : 'Kode inventaris wajib diisi.');
    } else {
      codeField.setError('');
    }
    set(nameField, nameInput.value.trim() ? '' : 'Nama alat wajib diisi.');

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

    initialCalDateField.setError('');

    return !hasError;
  }

  function buildPayload(resolvedCategory, inventoryCode) {
    const payload = {
      inventory_code: inventoryCode,
      kode_bmd: blankToNull(kodeBmdInput.value),
      name: resolvedCategory.name,
      category_id: resolvedCategory.id,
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
      calibration_interval_months: calibrationCheckbox.checked
        ? Number(asset?.calibration_interval_months) > 0
          ? Number(asset.calibration_interval_months)
          : 12
        : null,
      initial_calibration_date: calibrationCheckbox.checked ? initialCalDateInput.value || null : null,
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

    // Cek duplikat Kode BMD (dan kode inventaris saat ubah alat).
    let duplicate = null;
    try {
      duplicate = await findDuplicateAsset({
        inventoryCode: isEdit ? codeInput.value.trim() : '',
        kodeBmd: kodeBmdInput.value.trim(),
        excludeId: asset?.id || null,
      });
    } catch (checkError) {
      errorBox.textContent = `Gagal memverifikasi keunikan data: ${toFriendlyError(checkError)}`;
      errorBox.hidden = false;
      errorBox.scrollIntoView?.({ block: 'nearest' });
      saveButton.disabled = false;
      saveButton.textContent = 'Simpan alat';
      return;
    }
    if (duplicate) {
      const ownerLabel = duplicate.name ? ` oleh "${duplicate.name}"` : '';
      const archivedLabel = duplicate.is_archived ? ' (diarsipkan)' : '';
      let msg = 'Data ganda. Periksa kode inventaris dan kode BMD.';
      if (duplicate.matchField === 'inventory_code') {
        msg = `Kode inventaris "${duplicate.inventory_code}" sudah dipakai${ownerLabel}${archivedLabel}.`;
        codeField.setError(msg);
      } else if (duplicate.matchField === 'kode_bmd') {
        msg = `Kode BMD "${duplicate.kode_bmd}" sudah dipakai${ownerLabel}${archivedLabel}. Gunakan kode lain.`;
        kodeBmdField.setError(msg);
        kodeBmdInput.focus();
      }
      errorBox.textContent = `Penyimpanan dibatalkan: ${msg}`;
      errorBox.hidden = false;
      errorBox.scrollIntoView?.({ block: 'nearest' });
      saveButton.disabled = false;
      saveButton.textContent = 'Simpan alat';
      return;
    }

    try {
      const typedName = nameInput.value.trim();
      let resolvedCategory =
        (selectedCategoryId && categories.find((item) => item.id === selectedCategoryId)) ||
        findLocalCategoryByName(typedName);

      if (
        !resolvedCategory ||
        String(resolvedCategory.name ?? '').trim().toLowerCase() !== typedName.toLowerCase()
      ) {
        resolvedCategory = await ensureCategoryByName(typedName);
        if (!categories.some((item) => item.id === resolvedCategory.id)) {
          categories.push(resolvedCategory);
          categories.sort((a, b) => String(a.name).localeCompare(String(b.name), 'id'));
        }
      }
      selectedCategoryId = resolvedCategory.id;
      nameInput.value = resolvedCategory.name;

      let finalInventoryCode = isEdit ? codeInput.value.trim() : await getNextInventoryCode();
      codeInput.value = finalInventoryCode;

      const payload = buildPayload(resolvedCategory, finalInventoryCode);
      if (!asset) {
        let created;
        try {
          created = await createAsset(payload);
        } catch (insertError) {
          if (
            (insertError?.code === '23505' || /duplicate key/i.test(insertError?.message || '')) &&
            /inventory_code/i.test(insertError?.message || '')
          ) {
            finalInventoryCode = await getNextInventoryCode();
            codeInput.value = finalInventoryCode;
            created = await createAsset({ ...payload, inventory_code: finalInventoryCode });
          } else {
            throw insertError;
          }
        }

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
      errorBox.textContent = assetErrorMessage(error);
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
