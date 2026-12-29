import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createField } from '../../components/field.js';
import { showToast } from '../../components/toast.js';
import { confirmDialog } from '../../components/confirm.js';
import { toFriendlyError } from '../../utils/errors.js';
import { listAssetOptions, getAsset, updateAsset } from '../../services/asset.service.js';
import { listTechnicians } from '../../services/master.service.js';
import { getMaintenance, createMaintenance, updateMaintenance } from '../../services/maintenance.service.js';
import { BUCKETS, MAX_FILE_BYTES, uploadFile, removeFile } from '../../services/storage.service.js';
import {
  CONDITION_OPTIONS,
  MAINTENANCE_TYPE_OPTIONS,
  RESULT_STATUS_OPTIONS,
  optionLabel,
} from '../../utils/labels.js';

const ALLOWED_ATTACHMENT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

function blankToNull(value) {
  const text = String(value ?? '').trim();
  return text === '' ? null : text;
}

function attachmentPathFor(recordId, file) {
  const ext = (file.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '') || 'pdf';
  return `maintenance/${recordId}/${Date.now()}.${ext}`;
}

export async function renderMaintenanceForm({ navigate, params, query }) {
  const recordId = params?.id || null;
  const isEdit = Boolean(recordId);

  let record = null;
  let assets = [];
  let technicians = [];

  try {
    const tasks = [listAssetOptions(), listTechnicians()];
    if (isEdit) tasks.push(getMaintenance(recordId));
    const results = await Promise.all(tasks);
    assets = results[0];
    technicians = results[1];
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
          { type: 'button', class: 'btn btn-primary', onClick: () => navigate('/pemeliharaan') },
          'Kembali ke Pemeliharaan'
        )
      )
    );
  }

  if (isEdit && !record) {
    return el(
      'section',
      { class: 'page' },
      el('div', { class: 'alert alert-warning' }, 'Catatan pemeliharaan tidak ditemukan.'),
      el(
        'div',
        {},
        el(
          'button',
          { type: 'button', class: 'btn btn-primary', onClick: () => navigate('/pemeliharaan') },
          'Kembali ke Pemeliharaan'
        )
      )
    );
  }

  /* ---------- Lampiran ---------- */
  let pendingAttachment = null;
  let removeAttachment = false;
  const oldAttachmentPath = record?.attachment_path || null;

  const attachmentError = el('p', { class: 'field-error', hidden: true });
  const attachmentName = el('p', { class: 'file-name', hidden: true });
  const attachmentInput = el('input', {
    type: 'file',
    accept: '.pdf,.jpg,.jpeg,.png',
    hidden: true,
  });
  const removeAttachmentButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-secondary btn-danger-text',
      hidden: true,
      onClick: () => {
        pendingAttachment = null;
        removeAttachment = true;
        attachmentInput.value = '';
        attachmentName.hidden = true;
        attachmentName.textContent = '';
        removeAttachmentButton.hidden = true;
      },
    },
    'Hapus lampiran'
  );
  const chooseAttachmentButton = el(
    'button',
    { type: 'button', class: 'btn btn-secondary', onClick: () => attachmentInput.click() },
    'Pilih lampiran'
  );

  if (oldAttachmentPath) {
    attachmentName.textContent = `Lampiran tersimpan: ${oldAttachmentPath.split('/').pop()}`;
    attachmentName.hidden = false;
    removeAttachmentButton.hidden = false;
  }

  attachmentInput.addEventListener('change', () => {
    attachmentError.hidden = true;
    const file = attachmentInput.files?.[0];
    if (!file) return;

    if (!ALLOWED_ATTACHMENT_TYPES.includes(file.type)) {
      attachmentError.textContent = 'Format file tidak didukung. Gunakan PDF, JPG, atau PNG.';
      attachmentError.hidden = false;
      attachmentInput.value = '';
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      attachmentError.textContent = 'Ukuran file lebih dari 10 MB.';
      attachmentError.hidden = false;
      attachmentInput.value = '';
      return;
    }

    pendingAttachment = file;
    removeAttachment = false;
    attachmentName.textContent = file.name;
    attachmentName.hidden = false;
    removeAttachmentButton.hidden = false;
  });

  const attachmentBox = el(
    'div',
    { class: 'attachment-box' },
    el('div', { class: 'logo-buttons' }, chooseAttachmentButton, removeAttachmentButton),
    attachmentName,
    el('p', { class: 'field-hint' }, 'PDF, JPG, atau PNG. Maksimal 10 MB. Opsional.'),
    attachmentError,
    attachmentInput
  );

  /* ---------- Alat ---------- */
  const assetSelect = el('select', {}, el('option', { value: '' }, 'Pilih alat'));
  const optionAssets = [...assets];
  if (record?.asset && !optionAssets.some((item) => item.id === record.asset.id)) {
    optionAssets.unshift({ ...record.asset, is_archived: true });
  }
  for (const item of optionAssets) {
    const suffix = item.is_archived ? ' (arsip)' : '';
    assetSelect.append(el('option', { value: item.id }, `${item.inventory_code} — ${item.name}${suffix}`));
  }
  assetSelect.value = record?.asset_id || query?.asset || '';
  const assetField = createField({ label: 'Alat', name: 'maintenance-asset', control: assetSelect, required: true });

  /* ---------- Data catatan ---------- */
  const startInput = el('input', { type: 'date' });
  startInput.value = record?.start_date ?? '';
  const startField = createField({ label: 'Tanggal mulai', name: 'maintenance-start', control: startInput, required: true });

  const completionInput = el('input', { type: 'date' });
  completionInput.value = record?.completion_date ?? '';
  const completionField = createField({
    label: 'Tanggal selesai',
    name: 'maintenance-completion',
    control: completionInput,
    hint: 'Opsional bila pekerjaan belum selesai.',
  });

  const typeSelect = el(
    'select',
    {},
    MAINTENANCE_TYPE_OPTIONS.map((option) => el('option', { value: option.value }, option.label))
  );
  typeSelect.value = record?.maintenance_type ?? 'preventive';
  const typeField = createField({
    label: 'Jenis pemeliharaan',
    name: 'maintenance-type',
    control: typeSelect,
    required: true,
  });

  const resultSelect = el(
    'select',
    {},
    RESULT_STATUS_OPTIONS.map((option) => el('option', { value: option.value }, option.label))
  );
  resultSelect.value = record?.result_status ?? 'completed';
  const resultField = createField({
    label: 'Hasil akhir',
    name: 'maintenance-result',
    control: resultSelect,
    required: true,
  });

  const conditionAfterSelect = el(
    'select',
    {},
    el('option', { value: '' }, 'Tidak diisi'),
    CONDITION_OPTIONS.map((option) => el('option', { value: option.value }, option.label))
  );
  conditionAfterSelect.value = record?.condition_after ?? '';
  const conditionAfterField = createField({
    label: 'Kondisi alat setelah tindakan',
    name: 'maintenance-condition-after',
    control: conditionAfterSelect,
  });

  const technicianDatalist = el(
    'datalist',
    { id: 'technician-list' },
    technicians.filter((item) => item.is_active !== false).map((item) => el('option', { value: item.name }))
  );
  const technicianInput = el('input', { type: 'text', placeholder: 'Nama teknisi atau petugas' });
  technicianInput.setAttribute('list', 'technician-list');
  technicianInput.value = record?.technician_name ?? '';
  const technicianField = createField({
    label: 'Teknisi / petugas',
    name: 'maintenance-technician',
    control: technicianInput,
    hint: 'Ketik bebas atau pilih dari daftar teknisi di Pengaturan.',
  });

  const partsInput = el('input', { type: 'text', placeholder: 'Nama komponen atau suku cadang' });
  partsInput.value = record?.parts_used ?? '';
  const partsField = createField({ label: 'Komponen / suku cadang', name: 'maintenance-parts', control: partsInput });

  const costInput = el('input', { type: 'number', min: 0, step: '0.01', placeholder: '0' });
  costInput.value = record?.cost ?? '';
  const costField = createField({ label: 'Biaya (Rp)', name: 'maintenance-cost', control: costInput });

  const problemInput = el('textarea', { rows: 3, placeholder: 'Keluhan atau masalah yang dilaporkan' });
  problemInput.value = record?.problem_description ?? '';
  const problemField = createField({ label: 'Deskripsi keluhan / masalah', name: 'maintenance-problem', control: problemInput });

  const inspectionInput = el('textarea', { rows: 3, placeholder: 'Hasil pemeriksaan awal' });
  inspectionInput.value = record?.inspection_result ?? '';
  const inspectionField = createField({ label: 'Hasil pemeriksaan', name: 'maintenance-inspection', control: inspectionInput });

  const actionInput = el('textarea', { rows: 3, placeholder: 'Tindakan yang dilakukan' });
  actionInput.value = record?.action_taken ?? '';
  const actionField = createField({
    label: 'Tindakan yang dilakukan',
    name: 'maintenance-action',
    control: actionInput,
    required: true,
  });

  const notesInput = el('textarea', { rows: 3, placeholder: 'Catatan tambahan' });
  notesInput.value = record?.notes ?? '';
  const notesField = createField({ label: 'Catatan', name: 'maintenance-notes', control: notesInput });

  const errorBox = el('div', { class: 'alert alert-danger', role: 'alert', hidden: true });
  const saveButton = el('button', { type: 'submit', class: 'btn btn-primary' }, 'Simpan catatan');
  const cancelButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-secondary',
      onClick: () => navigate(isEdit ? `/pemeliharaan/${record.id}` : '/pemeliharaan'),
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
      'Alat dan waktu',
      el(
        'div',
        { class: 'form-grid' },
        assetField.wrapper,
        typeField.wrapper,
        startField.wrapper,
        completionField.wrapper
      )
    ),
    section(
      'Pemeriksaan dan tindakan',
      problemField.wrapper,
      inspectionField.wrapper,
      actionField.wrapper,
      resultField.wrapper,
      conditionAfterField.wrapper
    ),
    section(
      'Teknisi, komponen, dan biaya',
      el('div', { class: 'form-grid' }, technicianField.wrapper, partsField.wrapper, costField.wrapper),
      technicianDatalist
    ),
    section(
      'Lampiran dan catatan',
      el('div', { class: 'field' }, el('span', { class: 'field-label' }, 'Lampiran foto / dokumen'), attachmentBox),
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

    set(assetField, assetSelect.value ? '' : 'Alat wajib dipilih.');
    set(startField, startInput.value ? '' : 'Tanggal mulai wajib diisi.');
    set(actionField, actionInput.value.trim() ? '' : 'Tindakan yang dilakukan wajib diisi.');

    if (startInput.value && completionInput.value && completionInput.value < startInput.value) {
      set(completionField, 'Tanggal selesai tidak boleh sebelum tanggal mulai.');
    } else {
      completionField.setError('');
    }

    const costRaw = costInput.value.trim();
    if (costRaw) {
      const costNumber = Number(costRaw);
      set(costField, Number.isNaN(costNumber) || costNumber < 0 ? 'Biaya tidak boleh negatif.' : '');
    } else {
      costField.setError('');
    }

    return !hasError;
  }

  function buildPayload() {
    const costRaw = costInput.value.trim();
    return {
      asset_id: assetSelect.value,
      maintenance_type: typeSelect.value,
      start_date: startInput.value,
      completion_date: completionInput.value || null,
      problem_description: blankToNull(problemInput.value),
      inspection_result: blankToNull(inspectionInput.value),
      action_taken: actionInput.value.trim(),
      technician_name: blankToNull(technicianInput.value),
      parts_used: blankToNull(partsInput.value),
      cost: costRaw ? Number(costRaw) : null,
      result_status: resultSelect.value,
      condition_after: conditionAfterSelect.value || null,
      notes: blankToNull(notesInput.value),
    };
  }

  async function maybeUpdateCondition(saved) {
    if (saved.result_status !== 'completed' || !saved.condition_after) return;

    let asset;
    try {
      asset = await getAsset(saved.asset_id);
    } catch {
      return;
    }
    if (!asset || asset.condition_status === saved.condition_after) return;

    const fromLabel = optionLabel(CONDITION_OPTIONS, asset.condition_status);
    const toLabel = optionLabel(CONDITION_OPTIONS, saved.condition_after);

    const ok = await confirmDialog({
      title: 'Perbarui kondisi alat?',
      message: `Kondisi alat "${asset.name}" saat ini "${fromLabel}" akan diubah menjadi "${toLabel}" sesuai hasil pemeliharaan.`,
      confirmLabel: 'Perbarui kondisi',
      cancelLabel: 'Tidak perlu',
    });
    if (!ok) return;

    try {
      await updateAsset(asset.id, { condition_status: saved.condition_after });
      showToast('Kondisi alat berhasil diperbarui.', { type: 'success' });
    } catch (error) {
      showToast(toFriendlyError(error), { type: 'danger' });
    }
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
        const created = await createMaintenance(payload);

        if (pendingAttachment) {
          try {
            const path = attachmentPathFor(created.id, pendingAttachment);
            await uploadFile(BUCKETS.maintenanceAttachments, path, pendingAttachment);
            created.attachment_path = path;
            await updateMaintenance(created.id, { attachment_path: path });
          } catch (uploadError) {
            showToast(
              `Catatan tersimpan, tetapi lampiran gagal diunggah: ${toFriendlyError(uploadError)}`,
              { type: 'warning', duration: 6000 }
            );
          }
        }

        showToast('Catatan pemeliharaan berhasil disimpan.', { type: 'success' });
        await maybeUpdateCondition(created);
        navigate(`/pemeliharaan/${created.id}`);
        return;
      }

      const updatePayload = { ...payload };
      let newAttachmentPath = oldAttachmentPath;

      if (pendingAttachment) {
        uploadedPath = attachmentPathFor(record.id, pendingAttachment);
        await uploadFile(BUCKETS.maintenanceAttachments, uploadedPath, pendingAttachment);
        newAttachmentPath = uploadedPath;
      } else if (removeAttachment) {
        newAttachmentPath = null;
      }

      if (newAttachmentPath !== oldAttachmentPath) {
        updatePayload.attachment_path = newAttachmentPath;
      }

      const updated = await updateMaintenance(record.id, updatePayload);

      if (oldAttachmentPath && oldAttachmentPath !== newAttachmentPath) {
        try {
          await removeFile(BUCKETS.maintenanceAttachments, oldAttachmentPath);
        } catch {
          // File lama boleh tertinggal di Storage.
        }
      }

      showToast('Catatan pemeliharaan berhasil diperbarui.', { type: 'success' });
      await maybeUpdateCondition(updated);
      navigate(`/pemeliharaan/${record.id}`);
    } catch (error) {
      if (uploadedPath) {
        try {
          await removeFile(BUCKETS.maintenanceAttachments, uploadedPath);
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

  const backAssetId = record?.asset_id || query?.asset;
  const description = isEdit
    ? `Nomor catatan: ${record.record_number}`
    : backAssetId
      ? 'Catat pemeliharaan untuk alat yang dipilih.'
      : 'Isi data pemeliharaan. Kolom bertanda * wajib diisi.';

  return el(
    'section',
    { class: 'page' },
    createPageHeader({
      title: isEdit ? 'Ubah Catatan Pemeliharaan' : 'Catat Pemeliharaan',
      description,
    }),
    form
  );
}
