import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createBadge } from '../../components/badge.js';
import { createField } from '../../components/field.js';
import { createDataTable } from '../../components/data-table.js';
import { showToast } from '../../components/toast.js';
import { toFriendlyError } from '../../utils/errors.js';
import { listAssetImportKeys } from '../../services/asset.service.js';
import { createCalibration } from '../../services/calibration.service.js';
import { CALIBRATION_RESULT_OPTIONS } from '../../utils/labels.js';
import {
  readSpreadsheetFile,
  parseDateValue,
  mapOptionValue,
  autoMapColumns,
  downloadExcelTemplate,
} from '../../utils/import-helpers.js';

const TEMPLATE_COLUMNS = [
  { header: 'Kode inventaris', sample: ['ALK-0001', 'ALK-0002'] },
  { header: 'Tanggal kalibrasi', sample: ['2024-01-10', '2023-06-15'] },
  { header: 'Berlaku sampai', sample: ['2025-01-10', '2024-06-15'] },
  { header: 'Penyelenggara', sample: ['Balai Pengujian Fasilitas Kesehatan', 'Balai Pengujian Fasilitas Kesehatan'] },
  { header: 'Nomor sertifikat', sample: ['KAL/2024/0132', 'KAL/2023/0871'] },
  { header: 'Hasil kalibrasi', sample: ['Memenuhi', 'Memenuhi'] },
  { header: 'Catatan', sample: ['Contoh baris, boleh dihapus', 'Contoh baris, boleh dihapus'] },
];

const TEMPLATE_GUIDE = [
  ['Kode inventaris', 'Wajib. Harus sama dengan kode alat di menu Inventaris.'],
  ['Tanggal kalibrasi', 'Wajib. Format YYYY-MM-DD, contoh 2024-01-10. Format DD/MM/YYYY juga diterima.'],
  ['Berlaku sampai', 'Wajib. Format YYYY-MM-DD. Tidak boleh sebelum tanggal kalibrasi.'],
  ['Penyelenggara', 'Nama laboratorium atau penyelenggara kalibrasi. Boleh dikosongkan.'],
  ['Nomor sertifikat', 'Nomor sertifikat kalibrasi. Boleh dikosongkan.'],
  ['Hasil kalibrasi', 'Memenuhi, Tidak memenuhi, Perlu tindak lanjut, atau Tidak diketahui. Kosong berarti Tidak diketahui.'],
  ['Catatan', 'Catatan tambahan. Boleh dikosongkan.'],
];

async function downloadTemplate() {
  await downloadExcelTemplate({
    columns: TEMPLATE_COLUMNS,
    sheetName: 'Kalibrasi',
    fileName: 'template-import-kalibrasi.xlsx',
  });
  showToast('Template Excel diunduh. Isi data mulai baris ke-3.', { type: 'success' });
}

const IMPORT_FIELDS = [
  { name: 'inventory_code', label: 'Kode inventaris', required: true, aliases: ['kodeinventaris', 'kode', 'kodealat', 'inventorycode'] },
  { name: 'calibration_date', label: 'Tanggal kalibrasi', required: true, aliases: ['tanggalkalibrasi', 'tanggal', 'tglkalibrasi'] },
  { name: 'valid_until', label: 'Berlaku sampai', required: true, aliases: ['berlakusampai', 'masaberlaku', 'berlaku', 'validsampai'] },
  { name: 'provider_name', label: 'Penyelenggara / laboratorium', aliases: ['penyelenggara', 'laboratorium', 'provider', 'penyelenggarakalibrasi'] },
  { name: 'certificate_number', label: 'Nomor sertifikat', aliases: ['nomorsertifikat', 'sertifikat', 'nosertifikat'] },
  { name: 'result_status', label: 'Hasil kalibrasi', aliases: ['hasilkalibrasi', 'hasil', 'status'] },
  { name: 'notes', label: 'Catatan', aliases: ['catatan', 'keterangan', 'notes'] },
];

export function renderCalibrationImport({ navigate }) {
  const state = {
    step: 'file',
    fileName: '',
    columns: [],
    rows: [],
    mapping: {},
    analyzed: [],
    saving: false,
    summary: null,
    error: '',
    assetByCode: new Map(),
  };

  const root = el('section', { class: 'page' });

  function resetImport() {
    state.step = 'file';
    state.fileName = '';
    state.columns = [];
    state.rows = [];
    state.mapping = {};
    state.analyzed = [];
    state.saving = false;
    state.summary = null;
    state.error = '';
    render();
  }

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

        const assetKeys = await listAssetImportKeys();
        state.assetByCode = new Map(
          assetKeys.map((asset) => [asset.inventory_code.trim().toUpperCase(), asset.id])
        );

        state.fileName = file.name;
        state.columns = parsed.columns;
        state.rows = parsed.rows;
        state.mapping = autoMapColumns(parsed.columns, IMPORT_FIELDS);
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
      el('p', { class: 'card-desc' }, 'Baris pertama file harus berisi nama kolom. Format yang didukung: Excel (.xlsx atau .xls).'),
      createField({
        label: 'File kalibrasi',
        name: 'calibration-import-file',
        control: fileInput,
        hint: 'Kolom wajib: kode inventaris, tanggal kalibrasi, dan berlaku sampai. Alat dicocokkan berdasarkan kode inventaris yang sudah ada.',
      }).wrapper,
      buildTemplateBlock()
    );
  }

  function buildTemplateBlock() {
    const guideList = el(
      'ul',
      { class: 'template-guide' },
      ...TEMPLATE_GUIDE.map(([name, note]) => el('li', {}, el('strong', {}, name), `: ${note}`))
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

    const sampleTable = createDataTable({
      caption: 'Pratinjau 5 baris pertama file',
      columns: state.columns.map((column) => ({
        label: column.label,
        render: (row) => row.cells[column.index] || '—',
      })),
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
    const analyzed = [];

    for (const row of state.rows) {
      const get = (fieldName) => {
        const col = state.mapping[fieldName];
        if (col === undefined || col === null || col === '') return '';
        return row.cells[Number(col)] ?? '';
      };

      const errors = [];
      const code = get('inventory_code').trim();
      if (!code) errors.push('Kode inventaris wajib diisi.');
      const assetId = code ? state.assetByCode.get(code.toUpperCase()) || null : null;
      if (code && !assetId) errors.push(`Kode inventaris tidak ditemukan: ${code}`);

      const dateText = get('calibration_date').trim();
      const calibrationDate = dateText ? parseDateValue(dateText) : null;
      if (!dateText) errors.push('Tanggal kalibrasi wajib diisi.');
      else if (!calibrationDate) errors.push(`Tanggal kalibrasi tidak valid: ${dateText}`);

      const validText = get('valid_until').trim();
      const validUntil = validText ? parseDateValue(validText) : null;
      if (!validText) errors.push('Tanggal berlaku sampai wajib diisi.');
      else if (!validUntil) errors.push(`Tanggal berlaku sampai tidak valid: ${validText}`);

      if (calibrationDate && validUntil && validUntil < calibrationDate) {
        errors.push('Tanggal berlaku sampai tidak boleh sebelum tanggal kalibrasi.');
      }

      let result = 'unknown';
      const resultText = get('result_status').trim();
      if (resultText) {
        const mapped = mapOptionValue(CALIBRATION_RESULT_OPTIONS, resultText);
        if (mapped === null) {
          errors.push(`Hasil kalibrasi tidak dikenal: ${resultText} (gunakan: Memenuhi, Tidak memenuhi, Perlu tindak lanjut, Tidak diketahui)`);
        } else if (mapped) {
          result = mapped;
        }
      }

      const payload = {
        asset_id: assetId,
        calibration_date: calibrationDate,
        provider_name: get('provider_name').trim() || null,
        certificate_number: get('certificate_number').trim() || null,
        result_status: result,
        valid_until: validUntil,
        notes: get('notes').trim() || null,
      };

      const status = errors.length ? 'error' : 'valid';
      analyzed.push({
        rowNumber: row.rowNumber,
        code,
        calibrationDate,
        validUntil,
        result,
        errors,
        status,
        payload,
        selected: status === 'valid',
      });
    }

    state.analyzed = analyzed;
    state.step = 'preview';
    render();
  }

  /* ---------- Langkah 3: pratinjau ---------- */
  function buildPreviewStep() {
    const validCount = state.analyzed.filter((row) => row.status === 'valid').length;
    const errorCount = state.analyzed.length - validCount;

    const selectable = state.analyzed.filter((row) => row.status === 'valid');
    const selectedCount = selectable.filter((row) => row.selected).length;

    function resultLabel(value) {
      return CALIBRATION_RESULT_OPTIONS.find((option) => option.value === value)?.label || value || '—';
    }

    const thead = el(
      'thead',
      {},
      el(
        'tr',
        {},
        el('th', { scope: 'col' }, 'Pilih'),
        el('th', { scope: 'col' }, 'Baris'),
        el('th', { scope: 'col' }, 'Kode inventaris'),
        el('th', { scope: 'col' }, 'Tanggal kalibrasi'),
        el('th', { scope: 'col' }, 'Berlaku sampai'),
        el('th', { scope: 'col' }, 'Hasil'),
        el('th', { scope: 'col' }, 'Status'),
        el('th', { scope: 'col' }, 'Keterangan')
      )
    );

    const tbody = el(
      'tbody',
      {},
      state.analyzed.map((row) => {
        const canSave = row.status === 'valid';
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

        return el(
          'tr',
          {},
          el('td', {}, checkbox),
          el('td', {}, String(row.rowNumber)),
          el('td', {}, row.code || '—'),
          el('td', {}, row.calibrationDate || '—'),
          el('td', {}, row.validUntil || '—'),
          el('td', {}, resultLabel(row.result)),
          el('td', {}, canSave ? createBadge('Valid', 'success') : createBadge('Bermasalah', 'danger')),
          el('td', {}, canSave ? 'Siap disimpan.' : row.errors.join(' '))
        );
      })
    );

    const table = el(
      'div',
      { class: 'table-wrap' },
      el(
        'table',
        { class: 'data-table' },
        el('caption', { class: 'sr-only' }, 'Pratinjau baris import kalibrasi'),
        thead,
        tbody
      )
    );

    return el(
      'section',
      { class: 'card form-stack' },
      el('h2', { class: 'card-title' }, '3. Pratinjau dan pilih baris'),
      el(
        'p',
        { class: 'card-desc' },
        `${state.analyzed.length} baris diproses: ${validCount} valid, ${errorCount} bermasalah (kode tidak cocok atau data tidak valid).`
      ),
      el(
        'label',
        { class: 'checkbox-field' },
        (() => {
          const checkAll = el('input', { type: 'checkbox', class: 'import-check' });
          checkAll.checked = selectable.length > 0 && selectedCount === selectable.length;
          checkAll.indeterminate = selectedCount > 0 && selectedCount < selectable.length;
          checkAll.disabled = state.saving || selectable.length === 0;
          checkAll.addEventListener('change', () => {
            for (const row of selectable) row.selected = checkAll.checked;
            render();
          });
          return checkAll;
        })(),
        el('span', {}, 'Pilih semua baris valid')
      ),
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
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn-primary',
            disabled: state.saving || selectedCount === 0,
            onClick: saveSelected,
          },
          state.saving ? 'Menyimpan...' : `Simpan ${selectedCount} baris terpilih`
        )
      )
    );
  }

  async function saveSelected() {
    const selected = state.analyzed.filter((row) => row.selected && row.status === 'valid');
    if (!selected.length) return;

    state.saving = true;
    render();

    let saved = 0;
    const failed = [];
    for (const row of selected) {
      try {
        await createCalibration(row.payload);
        saved += 1;
      } catch (error) {
        failed.push({ rowNumber: row.rowNumber, code: row.code, message: toFriendlyError(error) });
      }
    }

    state.saving = false;
    state.summary = { saved, failed };
    state.step = 'done';
    if (failed.length) {
      showToast(`Import selesai dengan ${failed.length} baris gagal.`, { type: 'warning', duration: 5000 });
    } else {
      showToast('Import kalibrasi berhasil.', { type: 'success' });
    }
    render();
  }

  /* ---------- Langkah 4: ringkasan ---------- */
  function buildDoneStep() {
    const { saved, failed } = state.summary;
    const children = [
      el('h2', { class: 'card-title' }, 'Import selesai'),
      el(
        'p',
        { class: 'card-desc' },
        `${saved} catatan kalibrasi berhasil disimpan, ${failed.length} baris gagal.`
      ),
    ];

    if (failed.length) {
      children.push(
        createDataTable({
          caption: 'Baris yang gagal disimpan',
          columns: [
            { label: 'Baris', render: (row) => String(row.rowNumber) },
            { label: 'Kode inventaris', render: (row) => row.code || '—' },
            { label: 'Pesan', render: (row) => row.message },
          ],
          rows: failed,
        })
      );
    }

    children.push(
      el(
        'div',
        { class: 'form-actions-bar' },
        el('button', { type: 'button', class: 'btn btn-secondary', onClick: resetImport }, 'Import file lain'),
        el(
          'button',
          { type: 'button', class: 'btn btn-primary', onClick: () => navigate('/kalibrasi') },
          'Ke Kalibrasi'
        )
      )
    );

    return el('section', { class: 'card form-stack' }, ...children);
  }

  function render() {
    const header = createPageHeader({
      title: 'Import Kalibrasi',
      description: 'Impor catatan kalibrasi dari file Excel. Alat dicocokkan lewat kode inventaris.',
      actions: el(
        'button',
        { type: 'button', class: 'btn btn-secondary', onClick: () => navigate('/kalibrasi') },
        'Kembali ke Kalibrasi'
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
