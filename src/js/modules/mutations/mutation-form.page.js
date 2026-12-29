import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createField } from '../../components/field.js';
import { showToast } from '../../components/toast.js';
import { toFriendlyError } from '../../utils/errors.js';
import { listAssetOptions } from '../../services/asset.service.js';
import { listRooms, listTechnicians } from '../../services/master.service.js';
import { recordMutation } from '../../services/mutation.service.js';
import { BUCKETS, MAX_FILE_BYTES, uploadFile, removeFile } from '../../services/storage.service.js';

const ALLOWED_DOC_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

function blankToNull(value) {
  const text = String(value ?? '').trim();
  return text === '' ? null : text;
}

function docPathFor(assetId, file) {
  const ext = (file.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf';
  return `mutations/${assetId}/${Date.now()}.${ext}`;
}

function localToday() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function renderMutationForm({ navigate, query }) {
  let assets = [];
  let rooms = [];
  let technicians = [];

  try {
    [assets, rooms, technicians] = await Promise.all([listAssetOptions(), listRooms(), listTechnicians()]);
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
          { type: 'button', class: 'btn btn-primary', onClick: () => navigate('/mutasi') },
          'Kembali ke Mutasi'
        )
      )
    );
  }

  const activeRooms = rooms.filter((room) => room.is_active);

  /* ---------- Berita acara ---------- */
  let pendingDoc = null;
  let docErrorText = '';
  const docError = el('p', { class: 'field-error', hidden: true });
  const docName = el('p', { class: 'file-name', hidden: true });
  const docInput = el('input', { type: 'file', accept: '.pdf,.jpg,.jpeg,.png', hidden: true });
  const removeDocButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-secondary btn-danger-text',
      hidden: true,
      onClick: () => {
        pendingDoc = null;
        docInput.value = '';
        docName.hidden = true;
        docName.textContent = '';
        removeDocButton.hidden = true;
      },
    },
    'Hapus lampiran'
  );
  const chooseDocButton = el(
    'button',
    { type: 'button', class: 'btn btn-secondary', onClick: () => docInput.click() },
    'Pilih lampiran'
  );

  docInput.addEventListener('change', () => {
    docError.hidden = true;
    docErrorText = '';
    const file = docInput.files?.[0];
    if (!file) return;

    if (!ALLOWED_DOC_TYPES.includes(file.type)) {
      docErrorText = 'Format file tidak didukung. Gunakan PDF, JPG, atau PNG.';
      docError.textContent = docErrorText;
      docError.hidden = false;
      docInput.value = '';
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      docErrorText = 'Ukuran file lebih dari 10 MB.';
      docError.textContent = docErrorText;
      docError.hidden = false;
      docInput.value = '';
      return;
    }

    pendingDoc = file;
    docName.textContent = file.name;
    docName.hidden = false;
    removeDocButton.hidden = false;
  });

  const docBox = el(
    'div',
    { class: 'attachment-box' },
    el('div', { class: 'logo-buttons' }, chooseDocButton, removeDocButton),
    docName,
    el('p', { class: 'field-hint' }, 'Berita acara mutasi. PDF, JPG, atau PNG. Maksimal 10 MB. Opsional.'),
    docError,
    docInput
  );

  /* ---------- Alat dan lokasi ---------- */
  const assetSelect = el('select', {}, el('option', { value: '' }, 'Pilih alat'));
  for (const item of assets) {
    assetSelect.append(el('option', { value: item.id }, `${item.inventory_code} — ${item.name}`));
  }
  assetSelect.value = query?.asset || '';
  const assetField = createField({
    label: 'Alat',
    name: 'mutation-asset',
    control: assetSelect,
    required: true,
    hint: 'Lokasi asal terisi otomatis dari lokasi alat saat ini.',
  });

  const sourceValue = el('span', {}, 'Pilih alat terlebih dahulu');
  const sourceBox = el('div', { class: 'readonly-value' }, sourceValue);
  const sourceField = el(
    'div',
    { class: 'field' },
    el('span', { class: 'field-label' }, 'Lokasi asal'),
    sourceBox,
    el('p', { class: 'field-hint' }, 'Perubahan lokasi alat hanya terjadi lewat transaksi mutasi.')
  );

  const dateInput = el('input', { type: 'date' });
  dateInput.value = localToday();
  const dateField = createField({ label: 'Tanggal mutasi', name: 'mutation-date', control: dateInput, required: true });

  const toRoomSelect = el('select', {});
  const toRoomField = createField({
    label: 'Ruangan tujuan',
    name: 'mutation-to-room',
    control: toRoomSelect,
    required: true,
  });

  function selectedAsset() {
    return assets.find((item) => item.id === assetSelect.value) || null;
  }

  function roomOptionLabel(room) {
    return [room.name, room.building].filter(Boolean).join(' — ');
  }

  function syncSourceRoom() {
    const asset = selectedAsset();
    sourceValue.textContent = asset
      ? asset.room?.name || 'Belum ditempatkan'
      : 'Pilih alat terlebih dahulu';
    sourceBox.classList.toggle('is-warning', Boolean(asset && !asset.current_room_id));

    const previous = toRoomSelect.value;
    const sourceRoomId = asset?.current_room_id || null;
    const options = activeRooms.filter((room) => room.id !== sourceRoomId);
    toRoomSelect.replaceChildren(
      el('option', { value: '' }, 'Pilih ruangan tujuan'),
      ...options.map((room) => el('option', { value: room.id }, roomOptionLabel(room)))
    );
    toRoomSelect.value = options.some((room) => room.id === previous) ? previous : '';
  }

  assetSelect.addEventListener('change', syncSourceRoom);

  /* ---------- Penyerahan ---------- */
  const handedOverInput = el('input', { type: 'text', placeholder: 'Nama penanggung jawab yang menyerahkan' });
  const handedOverField = createField({
    label: 'Penyerah (handed over by)',
    name: 'mutation-handed-over',
    control: handedOverInput,
  });

  const receivedInput = el('input', { type: 'text', placeholder: 'Nama penerima' });
  const receivedField = createField({ label: 'Penerima', name: 'mutation-received', control: receivedInput });

  const technicianDatalist = el(
    'datalist',
    { id: 'mutation-technician-list' },
    technicians
      .filter((item) => item.is_active !== false)
      .map((item) => el('option', { value: item.name }))
  );
  const technicianInput = el('input', { type: 'text', placeholder: 'Nama teknisi (opsional)' });
  technicianInput.setAttribute('list', 'mutation-technician-list');
  const technicianField = createField({
    label: 'Teknisi',
    name: 'mutation-technician',
    control: technicianInput,
    hint: 'Opsional. Pilih dari daftar atau ketik bebas.',
  });

  const officerInput = el('input', { type: 'text', placeholder: 'Bagian aset (opsional)' });
  const officerField = createField({ label: 'Bagian aset', name: 'mutation-officer', control: officerInput });

  /* ---------- Keterangan ---------- */
  const reasonInput = el('textarea', { rows: 2, placeholder: 'Alasan atau keterangan mutasi' });
  const reasonField = createField({ label: 'Alasan / keterangan mutasi', name: 'mutation-reason', control: reasonInput });

  const notesInput = el('textarea', { rows: 2, placeholder: 'Catatan tambahan' });
  const notesField = createField({ label: 'Catatan', name: 'mutation-notes', control: notesInput });

  /* ---------- Form ---------- */
  const errorBox = el('div', { class: 'alert alert-danger', role: 'alert', hidden: true });
  const saveButton = el('button', { type: 'submit', class: 'btn btn-primary' }, 'Simpan mutasi');
  const cancelButton = el(
    'button',
    { type: 'button', class: 'btn btn-secondary', onClick: () => navigate('/mutasi') },
    'Batal'
  );

  function section(title, ...children) {
    return el('section', { class: 'card form-stack' }, el('h2', { class: 'form-section-title' }, title), ...children);
  }

  const form = el(
    'form',
    { class: 'form-stack', novalidate: true },
    section(
      'Alat dan lokasi',
      el(
        'div',
        { class: 'form-grid' },
        assetField.wrapper,
        sourceField,
        dateField.wrapper,
        toRoomField.wrapper
      )
    ),
    section(
      'Penyerahan',
      el(
        'div',
        { class: 'form-grid' },
        handedOverField.wrapper,
        receivedField.wrapper,
        technicianField.wrapper,
        officerField.wrapper
      ),
      technicianDatalist
    ),
    section('Keterangan dan berita acara', reasonField.wrapper, notesField.wrapper, el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Lampiran berita acara'), docBox)),
    errorBox,
    el('div', { class: 'form-actions-bar' }, cancelButton, saveButton)
  );

  function validateForm() {
    let hasError = false;
    const set = (field, message) => {
      field.setError(message);
      if (message) hasError = true;
    };

    const asset = selectedAsset();
    if (!asset) {
      set(assetField, 'Alat wajib dipilih.');
    } else if (!asset.current_room_id) {
      set(assetField, 'Alat belum ditempatkan. Tetapkan lokasi awal di menu Inventaris terlebih dahulu.');
    } else {
      assetField.setError('');
    }

    set(dateField, dateInput.value ? '' : 'Tanggal mutasi wajib diisi.');

    if (!toRoomSelect.value) {
      set(toRoomField, 'Ruangan tujuan wajib dipilih.');
    } else if (asset?.current_room_id && toRoomSelect.value === asset.current_room_id) {
      set(toRoomField, 'Ruangan tujuan harus berbeda dari lokasi asal.');
    } else {
      toRoomField.setError('');
    }

    docError.hidden = true;
    if (docErrorText) {
      docError.textContent = docErrorText;
      docError.hidden = false;
      hasError = true;
    }

    return !hasError;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.hidden = true;
    if (!validateForm()) return;

    saveButton.disabled = true;
    saveButton.textContent = 'Menyimpan...';
    let uploadedPath = null;

    try {
      if (pendingDoc) {
        uploadedPath = docPathFor(assetSelect.value, pendingDoc);
        await uploadFile(BUCKETS.mutationDocuments, uploadedPath, pendingDoc);
      }

      const created = await recordMutation({
        asset_id: assetSelect.value,
        mutation_date: dateInput.value,
        to_room_id: toRoomSelect.value,
        handed_over_by: blankToNull(handedOverInput.value),
        received_by: blankToNull(receivedInput.value),
        technician_name: blankToNull(technicianInput.value),
        asset_officer: blankToNull(officerInput.value),
        reason: blankToNull(reasonInput.value),
        notes: blankToNull(notesInput.value),
        document_path: uploadedPath,
      });

      showToast('Mutasi berhasil disimpan. Lokasi alat sudah diperbarui.', { type: 'success' });
      navigate(`/mutasi/${created.id}`);
    } catch (error) {
      if (uploadedPath) {
        try {
          await removeFile(BUCKETS.mutationDocuments, uploadedPath);
        } catch {
          // Abaikan pembersihan file yang gagal.
        }
      }
      errorBox.textContent = toFriendlyError(error);
      errorBox.hidden = false;
      errorBox.scrollIntoView?.({ block: 'nearest' });
      saveButton.disabled = false;
      saveButton.textContent = 'Simpan mutasi';
    }
  });

  syncSourceRoom();

  return el(
    'section',
    { class: 'page' },
    createPageHeader({
      title: 'Catat Mutasi',
      description: 'Pilih alat, periksa lokasi asal, lalu tentukan ruangan tujuan.',
    }),
    form
  );
}
