import { el } from '../../utils/dom.js';
import { createField } from '../../components/field.js';
import { showToast } from '../../components/toast.js';
import { confirmDialog } from '../../components/confirm.js';
import { toFriendlyError } from '../../utils/errors.js';
import { BACKUP_TABLES, buildBackup, deleteAllData, fetchBackupTable } from '../../services/backup.service.js';

const DELETE_CONFIRM_TEXT = 'HAPUS SEMUA DATA';

function pad2(value) {
  return String(value).padStart(2, '0');
}

function fileStamp() {
  const now = new Date();
  return `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}`;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = el('a', { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  if (/["\n\r,]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function createBackupPanel() {
  const jsonButton = el('button', { type: 'button', class: 'btn btn-primary' }, 'Download backup JSON');

  const tableSelect = el(
    'select',
    {},
    BACKUP_TABLES.map((table) => el('option', { value: table.name }, `${table.label} (${table.name})`))
  );
  const tableField = createField({
    label: 'Tabel untuk export CSV',
    name: 'backup-table',
    control: tableSelect,
  });
  const csvButton = el('button', { type: 'button', class: 'btn btn-secondary' }, 'Download CSV tabel');

  jsonButton.addEventListener('click', async () => {
    jsonButton.disabled = true;
    jsonButton.textContent = 'Menyiapkan...';
    try {
      const backup = await buildBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      downloadBlob(blob, `backup-sim-alkes-${fileStamp()}.json`);
      showToast('Backup JSON berhasil diunduh.', { type: 'success' });
    } catch (error) {
      showToast(toFriendlyError(error, 'Backup gagal dibuat.'), { type: 'danger', duration: 5000 });
    } finally {
      jsonButton.disabled = false;
      jsonButton.textContent = 'Download backup JSON';
    }
  });

  const confirmInput = el('input', {
    type: 'text',
    id: 'delete-all-confirm',
    name: 'delete-all-confirm',
    autocomplete: 'off',
    placeholder: DELETE_CONFIRM_TEXT,
  });
  const confirmField = createField({
    label: `Ketik "${DELETE_CONFIRM_TEXT}" untuk mengaktifkan tombol hapus`,
    name: 'delete-all-confirm',
    control: confirmInput,
  });
  const deleteButton = el('button', { type: 'button', class: 'btn btn-danger', disabled: true }, 'Hapus seluruh data');
  const deleteStatus = el('p', { class: 'field-hint', role: 'status' });

  confirmInput.addEventListener('input', () => {
    deleteButton.disabled = confirmInput.value.trim() !== DELETE_CONFIRM_TEXT;
  });

  deleteButton.addEventListener('click', async () => {
    if (confirmInput.value.trim() !== DELETE_CONFIRM_TEXT) return;
    const ok = await confirmDialog({
      title: 'Hapus seluruh data?',
      message:
        'Semua data inventaris, pemeliharaan, kalibrasi, mutasi, master data, audit log, dan file lampiran akan dihapus. Tindakan ini tidak dapat dibatalkan.',
      confirmLabel: 'Ya, hapus',
      cancelLabel: 'Batal',
      danger: true,
    });
    if (!ok) return;

    deleteButton.disabled = true;
    confirmInput.disabled = true;
    deleteButton.textContent = 'Menghapus...';
    try {
      await deleteAllData({ onProgress: (text) => (deleteStatus.textContent = text) });
      showToast('Semua data berhasil dihapus.', { type: 'success' });
      deleteStatus.textContent = 'Semua data sudah dihapus. Profil institusi dan akun admin tetap tersimpan.';
    } catch (error) {
      showToast(toFriendlyError(error, 'Gagal menghapus data.'), { type: 'danger', duration: 5000 });
      deleteStatus.textContent = 'Penghapusan gagal atau berhenti di tengah jalan. Muat ulang halaman lalu coba lagi.';
    } finally {
      deleteButton.textContent = 'Hapus seluruh data';
      confirmInput.disabled = false;
      confirmInput.value = '';
      deleteButton.disabled = true;
    }
  });

  csvButton.addEventListener('click', async () => {
    const tableName = tableSelect.value;
    const def = BACKUP_TABLES.find((table) => table.name === tableName);
    if (!def) return;

    csvButton.disabled = true;
    csvButton.textContent = 'Menyiapkan...';
    try {
      const rows = await fetchBackupTable(tableName);

      const known = def.columns || [];
      const extra = [];
      for (const row of rows) {
        for (const key of Object.keys(row)) {
          if (!known.includes(key) && !extra.includes(key)) extra.push(key);
        }
      }
      const columns = [...known.filter((key) => rows.some((row) => key in row)), ...extra];

      const header = columns.map((key) => csvCell(key)).join(',');
      const lines = rows.map((row) => columns.map((key) => csvCell(row[key])).join(','));
      const content = `\uFEFF${[header, ...lines].join('\r\n')}`;

      downloadBlob(new Blob([content], { type: 'text/csv;charset=utf-8;' }), `backup-${tableName}-${fileStamp()}.csv`);
      showToast(`CSV ${def.label} berhasil diunduh (${rows.length} baris).`, { type: 'success' });
    } catch (error) {
      showToast(toFriendlyError(error, 'Export CSV gagal.'), { type: 'danger', duration: 5000 });
    } finally {
      csvButton.disabled = false;
      csvButton.textContent = 'Download CSV tabel';
    }
  });

  return el(
    'div',
    { class: 'form-stack' },
    el(
      'section',
      { class: 'card form-stack' },
      el('h2', { class: 'card-title' }, 'Backup data (JSON)'),
      el(
        'p',
        { class: 'card-desc' },
        'Unduh salinan semua tabel dengan ID dan relasi. Simpan file di media terpisah dari komputer ini.'
      ),
      el(
        'p',
        { class: 'field-hint' },
        'File lampiran di Storage (foto alat, sertifikat, lampiran pemeliharaan, berita acara mutasi, logo) tidak termasuk dalam backup. Unduh berkas tersebut terpisah.'
      ),
      el('div', { class: 'form-actions-bar' }, jsonButton)
    ),
    el(
      'section',
      { class: 'card form-stack' },
      el('h2', { class: 'card-title' }, 'Export CSV per tabel'),
      el('p', { class: 'card-desc' }, 'Unduh satu tabel dalam format CSV, misalnya untuk pengolahan di Excel.'),
      el('div', { class: 'form-grid backup-csv-grid' }, tableField.wrapper, el('div', { class: 'form-actions-bar' }, csvButton))
    ),
    el(
      'section',
      { class: 'card form-stack danger-zone' },
      el('h2', { class: 'card-title' }, 'Hapus seluruh data'),
      el('p', { class: 'card-desc' }, 'Kosongkan semua data isian agar SIM-ALKES siap dipakai dari awal.'),
      el(
        'div',
        { class: 'alert alert-danger' },
        'Tindakan ini tidak dapat dibatalkan. Data yang dihapus: inventaris, pemeliharaan, kalibrasi, mutasi, kategori alat, ruangan, teknisi, penyelenggara kalibrasi, dan file lampiran (foto alat, sertifikat, dokumen). Profil institusi, logo, dan akun admin tetap tersimpan.'
      ),
      el(
        'p',
        { class: 'field-hint' },
        'Unduh backup JSON terlebih dahulu sebelum menghapus. Untuk mengaktifkan tombol, ketik teks konfirmasi persis seperti yang diminta.'
      ),
      confirmField.wrapper,
      el('div', { class: 'form-actions-bar' }, deleteButton),
      deleteStatus
    )
  );
}
