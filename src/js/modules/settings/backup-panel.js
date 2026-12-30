import { el } from '../../utils/dom.js';
import { createField } from '../../components/field.js';
import { showToast } from '../../components/toast.js';
import { openModal } from '../../components/modal.js';
import { toFriendlyError } from '../../utils/errors.js';
import { supabase } from '../../config/supabase.js';
import { BACKUP_TABLES, buildBackup, deleteAllData, fetchBackupTable } from '../../services/backup.service.js';

const DELETE_CONFIRM_TEXT = 'HAPUS SEMUA DATA';
const FINAL_COUNTDOWN_SECONDS = 5;

function confirmWithCountdown() {
  return new Promise((resolve) => {
    let settled = false;
    let remaining = FINAL_COUNTDOWN_SECONDS;

    const confirmBtn = el(
      'button',
      { type: 'button', class: 'btn btn-danger', disabled: true },
      `Tunggu ${remaining} detik...`
    );
    const cancelBtn = el('button', { type: 'button', class: 'btn btn-secondary' }, 'Batal');

    const body = el(
      'div',
      { class: 'form-stack' },
      el(
        'div',
        { class: 'alert alert-danger' },
        'Konfirmasi terakhir: seluruh data inventaris, pemeliharaan, kalibrasi, mutasi, master data, audit log, dan file lampiran akan dihapus permanen.'
      ),
      el(
        'p',
        { class: 'field-hint' },
        'Tindakan ini tidak dapat dibatalkan. Profil institusi, logo, dan akun admin tetap tersimpan.'
      )
    );

    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearInterval(timer);
      modal.close();
      resolve(value);
    };

    const modal = openModal({
      title: 'Konfirmasi akhir hapus seluruh data',
      content: body,
      footer: el('div', { class: 'form-actions-bar' }, cancelBtn, confirmBtn),
      onClose: () => {
        if (settled) return;
        settled = true;
        clearInterval(timer);
        resolve(false);
      },
    });

    const timer = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(timer);
        confirmBtn.disabled = false;
        confirmBtn.textContent = 'Ya, hapus permanen';
      } else {
        confirmBtn.textContent = `Tunggu ${remaining} detik...`;
      }
    }, 1000);

    cancelBtn.addEventListener('click', () => finish(false));
    confirmBtn.addEventListener('click', () => {
      if (confirmBtn.disabled) return;
      finish(true);
    });
  });
}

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

  let hasDownloadedBackup = false;
  const backupStatusHint = el(
    'p',
    { class: 'field-hint' },
    'Status backup sesi ini: belum diunduh. Sangat disarankan unduh backup JSON di atas terlebih dahulu.'
  );

  jsonButton.addEventListener('click', async () => {
    jsonButton.disabled = true;
    jsonButton.textContent = 'Menyiapkan...';
    try {
      const backup = await buildBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      downloadBlob(blob, `backup-sim-alkes-${fileStamp()}.json`);
      hasDownloadedBackup = true;
      backupStatusHint.textContent = 'Status backup sesi ini: backup JSON sudah diunduh.';
      showToast('Backup JSON berhasil diunduh.', { type: 'success' });
    } catch (error) {
      showToast(toFriendlyError(error, 'Backup gagal dibuat.'), { type: 'danger', duration: 5000 });
    } finally {
      jsonButton.disabled = false;
      jsonButton.textContent = 'Download backup JSON';
    }
  });

  // Lapis 1: panel terkunci secara default.
  const unlockButton = el(
    'button',
    { type: 'button', class: 'btn btn-secondary btn-danger-text' },
    'Buka panel penghapusan'
  );
  const lockButton = el('button', { type: 'button', class: 'btn btn-secondary' }, 'Tutup & kunci');

  // Lapis 2: checkbox pernyataan memahami risiko & sudah backup.
  const ackCheckbox = el('input', { type: 'checkbox', id: 'delete-all-ack' });
  const ackLabel = el(
    'label',
    { class: 'checkbox-field', for: 'delete-all-ack' },
    ackCheckbox,
    el('span', {}, 'Saya memahami seluruh data akan dihapus permanen dan saya sudah mengamankan salinan backup.')
  );

  // Lapis 3: verifikasi ulang kata sandi akun admin.
  const passwordInput = el('input', {
    type: 'password',
    id: 'delete-all-password',
    name: 'delete-all-password',
    autocomplete: 'current-password',
    placeholder: 'Masukkan kata sandi akun admin Anda',
  });
  const passwordField = createField({
    label: 'Verifikasi kata sandi akun admin',
    name: 'delete-all-password',
    control: passwordInput,
    hint: 'Wajib untuk memastikan tindakan dilakukan oleh pemilik akun.',
  });

  // Lapis 4: ketik frasa konfirmasi persis.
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

  const deleteError = el('div', { class: 'alert alert-danger', role: 'alert', hidden: true });
  const deleteButton = el('button', { type: 'button', class: 'btn btn-danger', disabled: true }, 'Lanjutkan ke konfirmasi akhir');
  const deleteStatus = el('p', { class: 'field-hint', role: 'status' });

  const dangerForm = el(
    'div',
    { class: 'form-stack', hidden: true },
    backupStatusHint,
    ackLabel,
    passwordField.wrapper,
    confirmField.wrapper,
    deleteError,
    el('div', { class: 'form-actions-bar' }, lockButton, deleteButton)
  );

  function syncDeleteButton() {
    const ready =
      ackCheckbox.checked &&
      passwordInput.value.length > 0 &&
      confirmInput.value.trim() === DELETE_CONFIRM_TEXT;
    deleteButton.disabled = !ready;
  }

  function resetDangerPanel({ lock = true } = {}) {
    ackCheckbox.checked = false;
    passwordInput.value = '';
    confirmInput.value = '';
    passwordField.setError('');
    deleteError.hidden = true;
    deleteError.textContent = '';
    deleteButton.disabled = true;
    deleteButton.textContent = 'Lanjutkan ke konfirmasi akhir';
    ackCheckbox.disabled = false;
    passwordInput.disabled = false;
    confirmInput.disabled = false;
    lockButton.disabled = false;
    if (lock) {
      dangerForm.hidden = true;
      unlockButton.hidden = false;
    }
  }

  unlockButton.addEventListener('click', () => {
    dangerForm.hidden = false;
    unlockButton.hidden = true;
    deleteStatus.textContent = '';
    if (!hasDownloadedBackup) {
      backupStatusHint.textContent =
        'Status backup sesi ini: belum diunduh. Sangat disarankan unduh backup JSON di atas terlebih dahulu.';
    }
    syncDeleteButton();
  });

  lockButton.addEventListener('click', () => {
    resetDangerPanel({ lock: true });
  });

  ackCheckbox.addEventListener('change', syncDeleteButton);
  passwordInput.addEventListener('input', () => {
    passwordField.setError('');
    deleteError.hidden = true;
    syncDeleteButton();
  });
  confirmInput.addEventListener('input', syncDeleteButton);

  deleteButton.addEventListener('click', async () => {
    deleteError.hidden = true;
    passwordField.setError('');
    if (!ackCheckbox.checked || confirmInput.value.trim() !== DELETE_CONFIRM_TEXT || !passwordInput.value) {
      return;
    }

    deleteButton.disabled = true;
    lockButton.disabled = true;
    ackCheckbox.disabled = true;
    passwordInput.disabled = true;
    confirmInput.disabled = true;
    deleteButton.textContent = 'Memverifikasi akun...';

    // Verifikasi ulang kata sandi admin ke Supabase Auth sebelum membuka konfirmasi akhir.
    try {
      if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData?.user?.email) {
        throw new Error('Sesi akun tidak ditemukan. Silakan login ulang.');
      }
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: userData.user.email,
        password: passwordInput.value,
      });
      if (authError) {
        passwordField.setError('Kata sandi admin salah. Penghapusan dibatalkan.');
        deleteError.textContent = 'Verifikasi kata sandi gagal. Penghapusan dibatalkan.';
        deleteError.hidden = false;
        deleteButton.textContent = 'Lanjutkan ke konfirmasi akhir';
        lockButton.disabled = false;
        ackCheckbox.disabled = false;
        passwordInput.disabled = false;
        confirmInput.disabled = false;
        passwordInput.value = '';
        passwordInput.focus();
        syncDeleteButton();
        return;
      }
    } catch (error) {
      deleteError.textContent = toFriendlyError(error, 'Gagal memverifikasi kata sandi admin.');
      deleteError.hidden = false;
      deleteButton.textContent = 'Lanjutkan ke konfirmasi akhir';
      lockButton.disabled = false;
      ackCheckbox.disabled = false;
      passwordInput.disabled = false;
      confirmInput.disabled = false;
      syncDeleteButton();
      return;
    }

    // Lapis 5: dialog konfirmasi akhir dengan hitung mundur 5 detik.
    deleteButton.textContent = 'Menunggu konfirmasi...';
    const ok = await confirmWithCountdown();
    if (!ok) {
      deleteStatus.textContent = 'Penghapusan dibatalkan. Tidak ada data yang dihapus.';
      deleteButton.textContent = 'Lanjutkan ke konfirmasi akhir';
      lockButton.disabled = false;
      ackCheckbox.disabled = false;
      passwordInput.disabled = false;
      confirmInput.disabled = false;
      syncDeleteButton();
      return;
    }

    deleteButton.textContent = 'Menghapus...';
    try {
      await deleteAllData({ onProgress: (text) => (deleteStatus.textContent = text) });
      showToast('Semua data berhasil dihapus.', { type: 'success' });
      deleteStatus.textContent = 'Semua data sudah dihapus. Profil institusi dan akun admin tetap tersimpan.';
      resetDangerPanel({ lock: true });
    } catch (error) {
      showToast(toFriendlyError(error, 'Gagal menghapus data.'), { type: 'danger', duration: 5000 });
      deleteStatus.textContent = 'Penghapusan gagal atau berhenti di tengah jalan. Muat ulang halaman lalu coba lagi.';
      resetDangerPanel({ lock: false });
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
        'Tindakan ini tidak dapat dibatalkan. Data yang dihapus: inventaris, pemeliharaan, kalibrasi, mutasi, nama alat, ruangan, teknisi, penyelenggara kalibrasi, dan file lampiran (foto alat, sertifikat, dokumen). Profil institusi, logo, dan akun admin tetap tersimpan.'
      ),
      el('div', { class: 'form-actions-bar' }, unlockButton),
      dangerForm,
      deleteStatus
    )
  );
}
