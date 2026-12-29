import { el } from '../../utils/dom.js';
import { createField } from '../../components/field.js';
import { createSkeleton } from '../../components/skeleton.js';
import { showToast } from '../../components/toast.js';
import { toFriendlyError } from '../../utils/errors.js';
import { getSettings, saveSettings } from '../../services/master.service.js';
import { clearLogoCache, SETTINGS_UPDATED_EVENT } from '../../services/branding.service.js';
import { BUCKETS, MAX_FILE_BYTES, uploadFile, getSignedUrl, removeFile } from '../../services/storage.service.js';

const TIMEZONES = [
  { value: 'Asia/Jakarta', label: 'WIB — Asia/Jakarta' },
  { value: 'Asia/Makassar', label: 'WITA — Asia/Makassar' },
  { value: 'Asia/Jayapura', label: 'WIT — Asia/Jayapura' },
];

const DATE_FORMATS = [
  { value: 'dd MMM yyyy', label: '31 Jan 2026 (dd MMM yyyy)' },
  { value: 'dd MMMM yyyy', label: '31 Januari 2026 (dd MMMM yyyy)' },
  { value: 'dd/MM/yyyy', label: '31/01/2026 (dd/MM/yyyy)' },
  { value: 'yyyy-MM-dd', label: '2026-01-31 (yyyy-MM-dd)' },
];

const ALLOWED_LOGO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function createInstitutionPanel() {
  const body = el('div', {}, createSkeleton({ lines: 5 }));
  const node = el('section', { class: 'card' }, body);

  async function load() {
    body.replaceChildren(createSkeleton({ lines: 5 }));
    let settings;
    try {
      settings = await getSettings();
    } catch (error) {
      body.replaceChildren(el('div', { class: 'alert alert-danger' }, toFriendlyError(error)));
      return;
    }
    renderForm(settings);
  }

  function renderForm(settings) {
    const initial = settings || {};
    let pendingLogoFile = null;
    let logoRemoved = false;
    const oldLogoPath = initial.institution_logo_path || null;

    const logoPreview = el('img', { class: 'logo-preview', alt: 'Logo institusi', hidden: true });
    const logoPlaceholder = el('div', { class: 'logo-placeholder', 'aria-hidden': 'true' }, '+');
    const logoError = el('p', { class: 'field-error', hidden: true });
    const fileInput = el('input', {
      type: 'file',
      accept: ALLOWED_LOGO_TYPES.join(','),
      hidden: true,
    });
    const removeLogoButton = el(
      'button',
      {
        type: 'button',
        class: 'btn btn-secondary btn-danger-text',
        hidden: true,
        onClick: () => {
          pendingLogoFile = null;
          logoRemoved = true;
          fileInput.value = '';
          logoPreview.hidden = true;
          logoPreview.removeAttribute('src');
          logoPlaceholder.hidden = false;
          removeLogoButton.hidden = true;
        },
      },
      'Hapus logo'
    );
    const chooseButton = el(
      'button',
      { type: 'button', class: 'btn btn-secondary', onClick: () => fileInput.click() },
      'Pilih logo'
    );

    const logoBox = el(
      'div',
      { class: 'logo-upload' },
      el('div', { class: 'logo-frame' }, logoPlaceholder, logoPreview),
      el(
        'div',
        { class: 'logo-actions' },
        el('div', { class: 'logo-buttons' }, chooseButton, removeLogoButton),
        el('p', { class: 'field-hint' }, 'JPG, PNG, atau WebP. Maksimal 10 MB.'),
        logoError
      ),
      fileInput
    );

    fileInput.addEventListener('change', () => {
      logoError.hidden = true;
      const file = fileInput.files?.[0];
      if (!file) return;

      if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
        logoError.textContent = 'Format file tidak didukung. Gunakan JPG, PNG, atau WebP.';
        logoError.hidden = false;
        fileInput.value = '';
        return;
      }
      if (file.size > MAX_FILE_BYTES) {
        logoError.textContent = 'Ukuran file lebih dari 10 MB.';
        logoError.hidden = false;
        fileInput.value = '';
        return;
      }

      pendingLogoFile = file;
      logoRemoved = false;
      logoPreview.src = URL.createObjectURL(file);
      logoPreview.hidden = false;
      logoPlaceholder.hidden = true;
      removeLogoButton.hidden = false;
    });

    async function showExistingLogo() {
      if (!oldLogoPath) return;
      try {
        logoPreview.src = await getSignedUrl(BUCKETS.institution, oldLogoPath);
        logoPreview.hidden = false;
        logoPlaceholder.hidden = true;
        removeLogoButton.hidden = false;
      } catch {
        logoPreview.hidden = true;
        logoPlaceholder.hidden = false;
      }
    }

    const nameInput = el('input', {
      type: 'text',
      placeholder: 'Nama institusi',
      autocomplete: 'organization',
    });
    nameInput.value = initial.institution_name ?? '';
    const nameField = createField({
      label: 'Nama institusi',
      name: 'institution-name',
      control: nameInput,
      required: true,
    });

    const warningInput = el('input', { type: 'number', min: 1, max: 365, step: 1 });
    warningInput.value = initial.calibration_warning_days ?? 30;
    const warningField = createField({
      label: 'Ambang peringatan kalibrasi (hari)',
      name: 'warning-days',
      control: warningInput,
      required: true,
      hint: 'Alat berstatus "segera jatuh tempo" bila sisa hari tidak lebih dari angka ini.',
    });

    const tzSelect = el(
      'select',
      {},
      TIMEZONES.map((tz) => el('option', { value: tz.value }, tz.label))
    );
    if (initial.timezone && !TIMEZONES.some((tz) => tz.value === initial.timezone)) {
      tzSelect.append(el('option', { value: initial.timezone }, initial.timezone));
    }
    tzSelect.value = initial.timezone || 'Asia/Makassar';
    const tzField = createField({
      label: 'Zona waktu',
      name: 'timezone',
      control: tzSelect,
      required: true,
    });

    const formatSelect = el(
      'select',
      {},
      DATE_FORMATS.map((format) => el('option', { value: format.value }, format.label))
    );
    if (initial.date_format && !DATE_FORMATS.some((format) => format.value === initial.date_format)) {
      formatSelect.append(el('option', { value: initial.date_format }, initial.date_format));
    }
    formatSelect.value = initial.date_format || 'dd MMM yyyy';
    const formatField = createField({
      label: 'Format tanggal',
      name: 'date-format',
      control: formatSelect,
      required: true,
    });

    const errorBox = el('div', { class: 'alert alert-danger', role: 'alert', hidden: true });
    const saveButton = el('button', { type: 'submit', class: 'btn btn-primary' }, 'Simpan pengaturan');

    const form = el(
      'form',
      { class: 'form-stack', novalidate: true },
      el(
        'div',
        { class: 'form-grid' },
        nameField.wrapper,
        warningField.wrapper,
        tzField.wrapper,
        formatField.wrapper
      ),
      el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Logo institusi'), logoBox),
      errorBox,
      el('div', { class: 'form-actions' }, saveButton)
    );

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorBox.hidden = true;

      const name = nameInput.value.trim();
      const warningRaw = warningInput.value.trim();
      const warningNumber = Number(warningRaw);
      let hasError = false;

      const nameMessage = name ? '' : 'Nama institusi wajib diisi.';
      nameField.setError(nameMessage);
      if (nameMessage) hasError = true;

      let warningMessage = '';
      if (!warningRaw) warningMessage = 'Ambang peringatan wajib diisi.';
      else if (!Number.isInteger(warningNumber) || warningNumber < 1 || warningNumber > 365) {
        warningMessage = 'Isi angka bulat 1 sampai 365.';
      }
      warningField.setError(warningMessage);
      if (warningMessage) hasError = true;

      if (hasError) return;

      let newLogoPath = logoRemoved ? null : oldLogoPath;
      let uploadedPath = null;

      saveButton.disabled = true;
      saveButton.textContent = 'Menyimpan...';
      try {
        if (pendingLogoFile) {
          const ext = pendingLogoFile.name.split('.').pop()?.toLowerCase() || 'png';
          uploadedPath = `logo-${Date.now()}.${ext}`;
          await uploadFile(BUCKETS.institution, uploadedPath, pendingLogoFile);
          newLogoPath = uploadedPath;
        }

        await saveSettings({
          institution_name: name,
          institution_logo_path: newLogoPath,
          calibration_warning_days: warningNumber,
          timezone: tzSelect.value,
          date_format: formatSelect.value,
        });

        if (oldLogoPath && oldLogoPath !== newLogoPath) {
          try {
            await removeFile(BUCKETS.institution, oldLogoPath);
          } catch {
            // File lama boleh tertinggal di Storage.
          }
        }

        clearLogoCache();
        window.dispatchEvent(new Event(SETTINGS_UPDATED_EVENT));
        showToast('Pengaturan berhasil disimpan.', { type: 'success' });
        await load();
      } catch (error) {
        if (uploadedPath && uploadedPath !== oldLogoPath) {
          try {
            await removeFile(BUCKETS.institution, uploadedPath);
          } catch {
            // Abaikan pembersihan file yang gagal.
          }
        }
        errorBox.textContent = toFriendlyError(error);
        errorBox.hidden = false;
        saveButton.disabled = false;
        saveButton.textContent = 'Simpan pengaturan';
      }
    });

    body.replaceChildren(form);
    showExistingLogo();
  }

  return { node, load };
}
