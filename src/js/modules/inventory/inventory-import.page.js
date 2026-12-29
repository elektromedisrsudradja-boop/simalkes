import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createBadge } from '../../components/badge.js';
import { createField } from '../../components/field.js';
import { createDataTable } from '../../components/data-table.js';
import { showToast } from '../../components/toast.js';
import { toFriendlyError } from '../../utils/errors.js';
import { listCategories, listRooms } from '../../services/master.service.js';
import { listAssetImportKeys, createAsset, updateAsset, assetErrorMessage } from '../../services/asset.service.js';
import { CONDITION_OPTIONS, USAGE_OPTIONS } from '../../utils/labels.js';
import {
  readSpreadsheetFile,
  parseDateValue,
  parseNumberValue,
  parseBoolean,
  mapOptionValue,
  autoMapColumns,
  downloadExcelTemplate,
} from '../../utils/import-helpers.js';

const TEMPLATE_COLUMNS = [
  { header: 'Kode inventaris', sample: ['ALK-0001', 'ALK-0002'] },
  { header: 'Nama alat', sample: ['USG Portabel', 'Tensimeter Digital'] },
  { header: 'Kategori', sample: ['Alat Diagnostik', 'Alat Diagnostik'] },
  { header: 'Merek', sample: ['Mindray', 'Omron'] },
  { header: 'Model / Tipe', sample: ['DP-30', 'HEM-7130'] },
  { header: 'Nomor seri', sample: ['SN-100234', 'SN-778120'] },
  { header: 'Produsen', sample: ['Mindray', 'Omron'] },
  { header: 'Spesifikasi', sample: ['Layar 12 inci, probe linear', 'Manset dewasa 22-42 cm'] },
  { header: 'Tahun pengadaan', sample: ['2024', '2023'] },
  { header: 'Tanggal pengadaan', sample: ['2024-01-15', '2023-08-02'] },
  { header: 'Sumber pengadaan', sample: ['APBD 2024', 'APBD 2023'] },
  { header: 'Nilai pengadaan', sample: ['125000000', '4500000'] },
  { header: 'Ruangan', sample: ['Ruang Poli', 'Ruang Poli'] },
  { header: 'Kondisi', sample: ['Baik', 'Rusak ringan'] },
  { header: 'Status penggunaan', sample: ['Digunakan', 'Digunakan'] },
  { header: 'Wajib kalibrasi', sample: ['Ya', 'Ya'] },
  { header: 'Interval kalibrasi (bulan)', sample: ['12', '12'] },
  { header: 'Keterangan', sample: ['Contoh baris, boleh dihapus', 'Contoh baris, boleh dihapus'] },
];

const TEMPLATE_GUIDE = [
  ['Kode inventaris', 'Wajib. Harus unik, contoh ALK-0001.'],
  ['Nama alat', 'Wajib. Nama alat kesehatan.'],
  ['Kategori', 'Nama kategori yang sudah ada di Pengaturan. Kosongkan bila belum ada.'],
  ['Ruangan', 'Nama ruangan yang sudah ada di Pengaturan. Kosongkan bila belum ada.'],
  ['Tahun pengadaan', 'Angka 4 digit, contoh 2024.'],
  ['Tanggal pengadaan', 'Format YYYY-MM-DD, contoh 2024-01-15. Format DD/MM/YYYY juga diterima.'],
  ['Nilai pengadaan', 'Angka tanpa titik atau Rp, contoh 125000000.'],
  ['Kondisi', 'Baik, Rusak ringan, Rusak berat, atau Tidak diketahui.'],
  ['Status penggunaan', 'Digunakan, Tidak digunakan, Dalam perbaikan, Dipinjamkan, atau Dihapuskan.'],
  ['Wajib kalibrasi', 'Ya atau Tidak.'],
  ['Interval kalibrasi (bulan)', 'Angka bulan, contoh 12. Dipakai bila Wajib kalibrasi = Ya.'],
];

async function downloadTemplate() {
  await downloadExcelTemplate({
    columns: TEMPLATE_COLUMNS,
    sheetName: 'Inventaris',
    fileName: 'template-import-inventaris.xlsx',
  });
  showToast('Template Excel diunduh. Isi data mulai baris ke-3.', { type: 'success' });
}

const IMPORT_FIELDS = [
  { name: 'inventory_code', label: 'Kode inventaris', required: true, aliases: ['kodeinventaris', 'kode', 'inventorycode', 'kodealat'] },
  { name: 'name', label: 'Nama alat', required: true, aliases: ['namaalat', 'nama', 'name'] },
  { name: 'category', label: 'Kategori (nama)', aliases: ['kategori', 'category', 'namakategori'] },
  { name: 'brand', label: 'Merek', aliases: ['merek', 'brand'] },
  { name: 'model_type', label: 'Model / tipe', aliases: ['model', 'tipe', 'modeltype', 'tipemodel'] },
  { name: 'serial_number', label: 'Nomor seri (SN)', aliases: ['nomorseri', 'sn', 'serialnumber', 'noseri', 'serial'] },
  { name: 'manufacturer', label: 'Produsen / vendor', aliases: ['produsen', 'vendor', 'manufacturer', 'pabrikan'] },
  { name: 'specification', label: 'Spesifikasi ringkas', aliases: ['spesifikasi', 'spesifikasiringkas', 'spesifikasialat'] },
  { name: 'procurement_year', label: 'Tahun pengadaan', aliases: ['tahunpengadaan', 'tahun', 'tahunperolehan'] },
  { name: 'procurement_date', label: 'Tanggal pengadaan', aliases: ['tanggalpengadaan', 'tanggalperolehan', 'tglpengadaan'] },
  { name: 'procurement_source', label: 'Sumber pengadaan', aliases: ['sumberpengadaan', 'sumber', 'sumberdana'] },
  { name: 'procurement_value', label: 'Nilai pengadaan', aliases: ['nilaipengadaan', 'nilai', 'harga', 'hargaperolehan'] },
  { name: 'room', label: 'Ruangan (nama)', aliases: ['ruangan', 'lokasi', 'room', 'ruanganlokasi', 'lokasisaatini'] },
  { name: 'condition_status', label: 'Kondisi', aliases: ['kondisi', 'condition', 'kondisialat'] },
  { name: 'usage_status', label: 'Status penggunaan', aliases: ['statuspenggunaan', 'status', 'penggunaan'] },
  { name: 'calibration_required', label: 'Wajib kalibrasi (Ya/Tidak)', aliases: ['wajibkalibrasi', 'kalibrasiwajib', 'wajib'] },
  { name: 'calibration_interval_months', label: 'Interval kalibrasi (bulan)', aliases: ['intervalkalibrasi', 'intervalbulan', 'interval'] },
  { name: 'notes', label: 'Keterangan / catatan', aliases: ['keterangan', 'catatan', 'notes'] },
];

export function renderInventoryImport({ navigate }) {
  const state = {
    step: 'file',
    fileName: '',
    columns: [],
    rows: [],
    mapping: {},
    analyzed: [],
    policy: 'skip',
    saving: false,
    summary: null,
    error: '',
    categoryMap: new Map(),
    roomMap: new Map(),
    existingByCode: new Map(),
    existingSerial: new Map(),
  };

  const root = el('section', { class: 'page' });

  function resetImport() {
    state.step = 'file';
    state.fileName = '';
    state.columns = [];
    state.rows = [];
    state.mapping = {};
    state.analyzed = [];
    state.policy = 'skip';
    state.saving = false;
    state.summary = null;
    state.error = '';
    render();
  }

  const savableRow = (row) =>
    row.status === 'valid' || (row.status === 'duplicate' && state.policy === 'update');

  /* ---------- Langkah 1: pilih file ---------- */
  function buildFileStep() {
    const fileInput = el('input', { type: 'file', accept: '.xlsx,.xls' });
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      state.error = '';
      try {
        const parsed = await readSpreadsheetFile(file);
        if (!parsed.rows.length) throw new Error('File tidak memiliki baris data.');

        const [categories, rooms, assetKeys] = await Promise.all([
          listCategories(),
          listRooms(),
          listAssetImportKeys(),
        ]);

        state.fileName = file.name;
        state.columns = parsed.columns;
        state.rows = parsed.rows;
        state.mapping = autoMapColumns(parsed.columns, IMPORT_FIELDS);
        state.categoryMap = new Map(categories.map((item) => [item.name.trim().toLowerCase(), item.id]));
        state.roomMap = new Map(rooms.map((item) => [item.name.trim().toLowerCase(), item.id]));
        state.existingByCode = new Map();
        state.existingSerial = new Map();
        for (const asset of assetKeys) {
          const codeKey = asset.inventory_code.trim().toUpperCase();
          if (!state.existingByCode.has(codeKey)) state.existingByCode.set(codeKey, asset);
          const serialKey = (asset.serial_number || '').trim().toUpperCase();
          if (serialKey && !asset.is_archived) state.existingSerial.set(serialKey, asset.inventory_code);
        }
        state.step = 'mapping';
      } catch (error) {
        state.error = `Gagal membaca file: ${error.message || toFriendlyError(error)}`;
      }
      render();
    });

    return el(
      'section',
      { class: 'card form-stack' },
      el('h2', { class: 'card-title' }, '1. Pilih file Excel'),
      el(
        'p',
        { class: 'card-desc' },
        'Baris pertama file harus berisi nama kolom. Format yang didukung: Excel (.xlsx atau .xls).'
      ),
      createField({
        label: 'File inventaris',
        name: 'import-file',
        control: fileInput,
        hint: 'Kolom wajib: kode inventaris dan nama alat. Kategori dan ruangan dicocokkan dengan nama yang sudah ada di Pengaturan.',
      }).wrapper,
      buildTemplateBlock()
    );
  }

  function buildTemplateBlock() {
    const guideList = el(
      'ul',
      { class: 'template-guide' },
      ...TEMPLATE_GUIDE.map(([name, note]) =>
        el('li', {}, el('strong', {}, name), `: ${note}`)
      )
    );

    return el(
      'div',
      { class: 'template-block' },
      el('h3', { class: 'form-section-title' }, 'Format file Excel yang dianjurkan'),
      el(
        'p',
        { class: 'card-desc' },
        'Pakai template ini agar kolom langsung terbaca. File harus berformat Excel (.xlsx). Baris pertama berisi nama kolom, baris berikutnya berisi data.'
      ),
      el(
        'div',
        { class: 'form-actions-bar' },
        el(
          'button',
          { type: 'button', class: 'btn btn-secondary', onClick: downloadTemplate },
          'Unduh template Excel'
        )
      ),
      el(
        'p',
        { class: 'field-hint' },
        'Template berisi nama kolom dan 2 baris contoh. Ganti contoh dengan data asli, atau hapus baris contoh. Simpan sebagai Excel Workbook (.xlsx).'
      ),
      el('details', { class: 'template-details' }, el('summary', {}, 'Arti kolom dan nilai yang diterima'), guideList)
    );
  }

  /* ---------- Langkah 2: pemetaan kolom ---------- */
  function buildMappingStep() {
    const mappingGrid = el('div', { class: 'form-grid' });

    for (const field of IMPORT_FIELDS) {
      const select = el(
        'select',
        {},
        el('option', { value: '' }, '— Tidak diimpor —'),
        state.columns.map((column) =>
          el('option', { value: String(column.index) }, `${column.label} (kolom ${column.index + 1})`)
        )
      );
      select.value = state.mapping[field.name] ?? '';
      select.addEventListener('change', () => {
        state.mapping[field.name] = select.value;
      });

      const fieldNode = createField({
        label: field.label,
        name: `map-${field.name}`,
        control: select,
        required: Boolean(field.required),
      });
      mappingGrid.append(fieldNode.wrapper);
    }

    const sampleColumns = state.columns.map((column) => ({
      label: column.label,
      render: (row) => row.cells[column.index] || '—',
    }));
    const sampleTable = createDataTable({
      caption: 'Pratinjau 5 baris pertama file',
      columns: sampleColumns,
      rows: state.rows.slice(0, 5),
    });

    return el(
      'section',
      { class: 'card form-stack' },
      el('h2', { class: 'card-title' }, '2. Pemetaan kolom'),
      el('p', { class: 'card-desc' }, `File: ${state.fileName} · ${state.rows.length} baris data ditemukan.`),
      mappingGrid,
      el('h3', { class: 'form-section-title' }, 'Pratinjau file (5 baris pertama)'),
      sampleTable,
      el(
        'div',
        { class: 'form-actions-bar' },
        el('button', { type: 'button', class: 'btn btn-secondary', onClick: resetImport }, 'Ganti file'),
        el('button', { type: 'button', class: 'btn btn-primary', onClick: analyzeRows }, 'Validasi & Pratinjau')
      )
    );
  }

  function analyzeRows() {
    const seenCodes = new Map();
    const seenSerials = new Map();
    const analyzed = [];

    for (const row of state.rows) {
      const get = (fieldName) => {
        const col = state.mapping[fieldName];
        if (col === undefined || col === null || col === '') return '';
        return row.cells[Number(col)] ?? '';
      };

      const errors = [];
      const code = get('inventory_code').trim();
      const name = get('name').trim();

      if (!code) errors.push('Kode inventaris wajib diisi.');
      if (!name) errors.push('Nama alat wajib diisi.');

      let categoryId = null;
      const categoryText = get('category').trim();
      if (categoryText) {
        const found = state.categoryMap.get(categoryText.toLowerCase());
        if (found) categoryId = found;
        else errors.push(`Kategori tidak ditemukan: ${categoryText}`);
      }

      let roomId = null;
      const roomText = get('room').trim();
      if (roomText) {
        const found = state.roomMap.get(roomText.toLowerCase());
        if (found) roomId = found;
        else errors.push(`Ruangan tidak ditemukan: ${roomText}`);
      }

      let year = null;
      const yearText = get('procurement_year').trim();
      if (yearText) {
        const number = parseNumberValue(yearText);
        if (
          number === null ||
          Number.isNaN(number) ||
          !Number.isInteger(number) ||
          number < 1900 ||
          number > 2200
        ) {
          errors.push(`Tahun pengadaan tidak valid: ${yearText}`);
        } else {
          year = number;
        }
      }

      let procurementDate = null;
      const dateText = get('procurement_date').trim();
      if (dateText) {
        procurementDate = parseDateValue(dateText);
        if (!procurementDate) errors.push(`Tanggal pengadaan tidak valid: ${dateText}`);
      }

      let procurementValue = null;
      const valueText = get('procurement_value').trim();
      if (valueText) {
        const number = parseNumberValue(valueText);
        if (number === null || Number.isNaN(number) || number < 0) {
          errors.push(`Nilai pengadaan tidak valid: ${valueText}`);
        } else {
          procurementValue = number;
        }
      }

      let condition = 'unknown';
      const conditionText = get('condition_status').trim();
      if (conditionText) {
        const mapped = mapOptionValue(CONDITION_OPTIONS, conditionText);
        if (mapped === null) {
          errors.push(`Kondisi tidak dikenal: ${conditionText} (gunakan: Baik, Rusak ringan, Rusak berat, Tidak diketahui)`);
        } else if (mapped) {
          condition = mapped;
        }
      }

      let usage = 'in_use';
      const usageText = get('usage_status').trim();
      if (usageText) {
        const mapped = mapOptionValue(USAGE_OPTIONS, usageText);
        if (mapped === null) {
          errors.push(`Status penggunaan tidak dikenal: ${usageText}`);
        } else if (mapped) {
          usage = mapped;
        }
      }

      let calibrationRequired = false;
      const calText = get('calibration_required').trim();
      if (calText) {
        const parsed = parseBoolean(calText);
        if (parsed === null) errors.push(`Nilai wajib kalibrasi tidak dikenal: ${calText} (gunakan Ya atau Tidak)`);
        else calibrationRequired = parsed;
      }

      let interval = null;
      const intervalText = get('calibration_interval_months').trim();
      if (intervalText) {
        const number = parseNumberValue(intervalText);
        if (number === null || Number.isNaN(number) || !Number.isInteger(number) || number < 1) {
          errors.push(`Interval kalibrasi tidak valid: ${intervalText}`);
        } else {
          interval = number;
        }
      }

      const serial = get('serial_number').trim() || null;
      const codeKey = code.toUpperCase();
      const serialKey = serial ? serial.toUpperCase() : '';

      if (codeKey) {
        if (seenCodes.has(codeKey)) {
          errors.push(`Kode inventaris ganda di dalam file (sama dengan baris ${seenCodes.get(codeKey)}).`);
        } else {
          seenCodes.set(codeKey, row.rowNumber);
        }
      }

      if (serialKey) {
        if (seenSerials.has(serialKey)) {
          errors.push(`Nomor seri ganda di dalam file (sama dengan baris ${seenSerials.get(serialKey)}).`);
        } else {
          seenSerials.set(serialKey, row.rowNumber);
        }
        const existingCode = state.existingSerial.get(serialKey);
        if (existingCode && existingCode.trim().toUpperCase() !== codeKey) {
          errors.push(`Nomor seri sudah dipakai alat lain: ${existingCode}`);
        }
      }

      const existing = codeKey ? state.existingByCode.get(codeKey) : null;

      const payload = {
        inventory_code: code,
        name: name || code,
        category_id: categoryId,
        brand: get('brand').trim() || null,
        model_type: get('model_type').trim() || null,
        serial_number: serial,
        manufacturer: get('manufacturer').trim() || null,
        specification: get('specification').trim() || null,
        procurement_year: year,
        procurement_date: procurementDate,
        procurement_source: get('procurement_source').trim() || null,
        procurement_value: procurementValue,
        condition_status: condition,
        usage_status: usage,
        calibration_required: calibrationRequired,
        calibration_interval_months: calibrationRequired ? interval : null,
        notes: get('notes').trim() || null,
      };

      const status = errors.length ? 'error' : existing ? 'duplicate' : 'valid';
      analyzed.push({
        rowNumber: row.rowNumber,
        code,
        name,
        errors,
        status,
        assetId: existing?.id || null,
        payload,
        roomId,
        selected: status === 'valid',
      });
    }

    state.analyzed = analyzed;
    state.step = 'preview';
    render();
  }

  /* ---------- Langkah 3: pratinjau dan pilih baris ---------- */
  function buildPreviewStep() {
    const counts = { valid: 0, duplicate: 0, error: 0 };
    for (const row of state.analyzed) counts[row.status] += 1;

    const summary = el(
      'p',
      { class: 'card-desc' },
      `${state.analyzed.length} baris diproses: ${counts.valid} valid, ${counts.duplicate} kode sudah ada, ${counts.error} bermasalah.`
    );

    function makeRadio(value, label) {
      const input = el('input', { type: 'radio', name: 'dup-policy' });
      input.checked = state.policy === value;
      input.disabled = state.saving;
      input.addEventListener('change', () => {
        if (!input.checked) return;
        state.policy = value;
        for (const row of state.analyzed) {
          if (row.status === 'duplicate') row.selected = value === 'update';
        }
        render();
      });
      return el('label', { class: 'radio-field' }, input, el('span', {}, label));
    }

    const policyBox = el(
      'div',
      { class: 'import-policy' },
      el('span', { class: 'field-label' }, 'Kebijakan untuk kode inventaris yang sudah ada di database'),
      makeRadio('skip', 'Lewati baris dengan kode yang sudah ada'),
      makeRadio('update', 'Perbarui alat yang sudah ada (kode sama) — lokasi alat tidak ikut diubah')
    );

    const selectable = state.analyzed.filter(savableRow);
    const selectedCount = selectable.filter((row) => row.selected).length;

    const checkAll = el('input', {
      type: 'checkbox',
      class: 'import-check',
      'aria-label': 'Pilih semua baris yang bisa disimpan',
    });
    checkAll.checked = selectable.length > 0 && selectedCount === selectable.length;
    checkAll.indeterminate = selectedCount > 0 && selectedCount < selectable.length;
    checkAll.disabled = state.saving || selectable.length === 0;
    checkAll.addEventListener('change', () => {
      for (const row of selectable) row.selected = checkAll.checked;
      render();
    });

    const thead = el(
      'thead',
      {},
      el(
        'tr',
        {},
        el('th', { scope: 'col' }, checkAll),
        el('th', { scope: 'col' }, 'Baris'),
        el('th', { scope: 'col' }, 'Kode'),
        el('th', { scope: 'col' }, 'Nama'),
        el('th', { scope: 'col' }, 'Status'),
        el('th', { scope: 'col' }, 'Keterangan')
      )
    );

    const tbody = el(
      'tbody',
      {},
      state.analyzed.map((row) => {
        const canSave = savableRow(row);
        const checkbox = el('input', {
          type: 'checkbox',
          class: 'import-check',
          'aria-label': `Pilih baris ${row.rowNumber}`,
        });
        checkbox.checked = Boolean(row.selected && canSave);
        checkbox.disabled = state.saving || !canSave;
        checkbox.addEventListener('change', () => {
          row.selected = checkbox.checked;
        });

        let badge;
        let note;
        if (row.status === 'valid') {
          badge = createBadge('Valid', 'success');
          note = 'Siap disimpan.';
        } else if (row.status === 'duplicate') {
          badge = createBadge('Kode sudah ada', 'warning');
          note = state.policy === 'update' ? 'Akan diperbarui.' : 'Dilewati (kode sudah ada).';
        } else {
          badge = createBadge('Bermasalah', 'danger');
          note = row.errors.join(' ');
        }

        return el(
          'tr',
          {},
          el('td', {}, checkbox),
          el('td', {}, String(row.rowNumber)),
          el('td', {}, row.code || '—'),
          el('td', {}, row.name || '—'),
          el('td', {}, badge),
          el('td', {}, note)
        );
      })
    );

    const table = el(
      'div',
      { class: 'table-wrap' },
      el(
        'table',
        { class: 'data-table' },
        el('caption', { class: 'sr-only' }, 'Pratinjau baris import inventaris'),
        thead,
        tbody
      )
    );

    const saveButton = el(
      'button',
      { type: 'button', class: 'btn btn-primary', disabled: state.saving || selectedCount === 0, onClick: saveSelected },
      state.saving ? 'Menyimpan...' : `Simpan ${selectedCount} baris terpilih`
    );

    return el(
      'section',
      { class: 'card form-stack' },
      el('h2', { class: 'card-title' }, '3. Pratinjau dan pilih baris'),
      summary,
      policyBox,
      table,
      el(
        'div',
        { class: 'form-actions-bar' },
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn-secondary',
            disabled: state.saving,
            onClick: () => {
              state.step = 'mapping';
              render();
            },
          },
          'Kembali ke pemetaan'
        ),
        saveButton
      )
    );
  }

  async function saveSelected() {
    const selected = state.analyzed.filter((row) => row.selected && savableRow(row));
    if (!selected.length) return;

    state.saving = true;
    render();

    let saved = 0;
    const failed = [];
    for (const row of selected) {
      try {
        if (row.status === 'duplicate') {
          await updateAsset(row.assetId, row.payload);
        } else {
          await createAsset({ ...row.payload, current_room_id: row.roomId });
        }
        saved += 1;
      } catch (error) {
        failed.push({ rowNumber: row.rowNumber, code: row.code, message: assetErrorMessage(error) });
      }
    }

    const skipped = state.analyzed.filter(
      (row) => row.status === 'duplicate' && state.policy === 'skip'
    ).length;

    state.saving = false;
    state.summary = { saved, failed, skipped };
    state.step = 'done';
    if (failed.length) {
      showToast(`Import selesai dengan ${failed.length} baris gagal.`, { type: 'warning', duration: 5000 });
    } else {
      showToast('Import berhasil.', { type: 'success' });
    }
    render();
  }

  /* ---------- Langkah 4: ringkasan ---------- */
  function buildDoneStep() {
    const { saved, failed, skipped } = state.summary;
    const children = [
      el('h2', { class: 'card-title' }, 'Import selesai'),
      el(
        'p',
        { class: 'card-desc' },
        `${saved} alat berhasil disimpan, ${skipped} baris duplikat dilewati, ${failed.length} baris gagal.`
      ),
    ];

    if (failed.length) {
      const table = createDataTable({
        caption: 'Baris yang gagal disimpan',
        columns: [
          { label: 'Baris', render: (row) => String(row.rowNumber) },
          { label: 'Kode inventaris', render: (row) => row.code || '—' },
          { label: 'Pesan', render: (row) => row.message },
        ],
        rows: failed,
      });
      children.push(table);
    }

    children.push(
      el(
        'div',
        { class: 'form-actions-bar' },
        el('button', { type: 'button', class: 'btn btn-secondary', onClick: resetImport }, 'Import file lain'),
        el(
          'button',
          { type: 'button', class: 'btn btn-primary', onClick: () => navigate('/inventaris') },
          'Ke Inventaris'
        )
      )
    );

    return el('section', { class: 'card form-stack' }, ...children);
  }

  function render() {
    const header = createPageHeader({
      title: 'Import Inventaris',
      description: 'Impor alat dari file Excel: pilih file, petakan kolom, periksa pratinjau, lalu simpan.',
      actions: el(
        'button',
        { type: 'button', class: 'btn btn-secondary', onClick: () => navigate('/inventaris') },
        'Kembali ke Inventaris'
      ),
    });

    let content;
    if (state.step === 'mapping') content = buildMappingStep();
    else if (state.step === 'preview') content = buildPreviewStep();
    else if (state.step === 'done') content = buildDoneStep();
    else content = buildFileStep();

    const nodes = [header];
    if (state.error) nodes.push(el('div', { class: 'alert alert-danger', role: 'alert' }, state.error));
    nodes.push(content);

    root.replaceChildren(...nodes);
  }

  render();
  return root;
}
