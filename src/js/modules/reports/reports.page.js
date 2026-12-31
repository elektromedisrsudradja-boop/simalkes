import { el, appendChildren } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createField } from '../../components/field.js';
import { createDataTable } from '../../components/data-table.js';
import { createSkeleton } from '../../components/skeleton.js';
import { createEmptyState } from '../../components/empty-state.js';
import { showToast } from '../../components/toast.js';
import { toFriendlyError } from '../../utils/errors.js';
import { getSettings, listCategories, listRooms } from '../../services/master.service.js';
import { listAssetOptions } from '../../services/asset.service.js';
import { runReport } from '../../services/report.service.js';
import { BUCKETS, getSignedUrl } from '../../services/storage.service.js';
import { REPORT_TYPES, getReportType } from './report-catalog.js';
import {
  CONDITION_OPTIONS,
  USAGE_OPTIONS,
  MAINTENANCE_TYPE_OPTIONS,
  MUTATION_STATUS_OPTIONS,
  optionLabel,
} from '../../utils/labels.js';
import { formatDate, formatDateTime, formatCurrency } from '../../utils/format.js';

const CALIBRATION_STATUS_FILTER_OPTIONS = [
  { value: 'valid', label: 'Berlaku' },
  { value: 'due_soon', label: 'Segera jatuh tempo' },
  { value: 'expired', label: 'Kedaluwarsa' },
  { value: 'no_data', label: 'Belum ada data' },
  { value: 'not_required', label: 'Tidak wajib' },
];

const PREVIEW_LIMIT = 200;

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

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca logo.'));
    reader.readAsDataURL(blob);
  });
}

export async function renderReports() {
  let settings = null;
  try {
    settings = await getSettings();
  } catch {
    settings = null;
  }

  const dateFormat = settings?.date_format || 'dd MMM yyyy';
  const timeZone = settings?.timezone || 'Asia/Makassar';
  const institutionName = settings?.institution_name || 'SIM-ALKES';
  const logoPath = settings?.institution_logo_path || null;

  let categories = [];
  let rooms = [];
  let assets = [];
  try {
    [categories, rooms] = await Promise.all([listCategories(), listRooms()]);
  } catch {
    categories = [];
    rooms = [];
  }
  try {
    assets = await listAssetOptions();
  } catch {
    assets = [];
  }

  let currentResult = null;
  let controls = new Map();

  /* ---------- Format nilai ---------- */
  function isBlank(value) {
    if (value === null || value === undefined) return true;
    if (typeof value === 'string') {
      const text = value.trim().toLowerCase();
      return text === '' || text === 'null' || text === 'undefined' || text === 'nan';
    }
    return false;
  }

  function formatCell(value, column) {
    if (isBlank(value)) return '—';
    if (column.type === 'date') return formatDate(value, dateFormat, timeZone);
    if (column.type === 'currency') return formatCurrency(value);
    if (column.type === 'number') {
      const number = Number(value);
      if (Number.isNaN(number)) return '—';
      return new Intl.NumberFormat('id-ID').format(number);
    }
    return String(value);
  }

  function excelValue(value, column) {
    if (isBlank(value)) return '';
    if (column.type === 'date') {
      const date = new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
      return Number.isNaN(date.getTime()) ? String(value) : date;
    }
    if (column.type === 'number' || column.type === 'currency') {
      const number = Number(value);
      return Number.isNaN(number) ? '' : number;
    }
    return String(value);
  }

  /* ---------- Kontrol filter ---------- */
  function filterDef(key, reportKey) {
    switch (key) {
      case 'dateFrom':
        return { label: 'Dari tanggal', type: 'date' };
      case 'dateTo':
        return { label: 'Sampai tanggal', type: 'date' };
      case 'category':
        return {
          label: 'Kategori',
          type: 'select',
          allLabel: 'Semua kategori',
          options: categories.map((item) => ({ value: item.id, label: item.name })),
        };
      case 'room':
        return {
          label: 'Ruangan',
          type: 'select',
          allLabel: 'Semua ruangan',
          options: rooms.map((item) => ({
            value: item.id,
            label: item.is_active ? item.name : `${item.name} (nonaktif)`,
          })),
        };
      case 'condition':
        return { label: 'Kondisi', type: 'select', allLabel: 'Semua kondisi', options: CONDITION_OPTIONS };
      case 'usage':
        return {
          label: 'Status penggunaan',
          type: 'select',
          allLabel:
            reportKey === 'inactive_or_repair'
              ? 'Tidak digunakan & dalam perbaikan'
              : 'Semua status penggunaan',
          options:
            reportKey === 'inactive_or_repair'
              ? USAGE_OPTIONS.filter((item) => item.value === 'unused' || item.value === 'under_repair')
              : USAGE_OPTIONS,
        };
      case 'type':
        return {
          label: 'Jenis pemeliharaan',
          type: 'select',
          allLabel: 'Semua jenis',
          options: MAINTENANCE_TYPE_OPTIONS,
        };
      case 'calibrationStatus':
        return {
          label: 'Status kalibrasi',
          type: 'select',
          allLabel: 'Semua status',
          options: CALIBRATION_STATUS_FILTER_OPTIONS,
        };
      case 'mutationStatus':
        return {
          label: 'Status mutasi',
          type: 'select',
          allLabel: 'Semua status',
          options: MUTATION_STATUS_OPTIONS,
        };
      case 'assetId':
        return {
          label: 'Alat',
          type: 'select',
          allLabel: 'Semua alat',
          options: assets.map((item) => ({
            value: item.id,
            label: `${item.inventory_code} — ${item.name}`,
          })),
        };
      case 'includeArchived':
        return { label: 'Sertakan alat arsip', type: 'checkbox' };
      default:
        return { label: key, type: 'text' };
    }
  }

  const reportSelect = el(
    'select',
    {},
    REPORT_TYPES.map((item) => el('option', { value: item.key }, item.label))
  );
  const reportField = createField({ label: 'Jenis laporan', name: 'report-type', control: reportSelect });
  const reportDesc = el('p', { class: 'field-hint' });

  const filterHost = el('div', { class: 'report-filters' });

  const applyButton = el('button', { type: 'button', class: 'btn btn-primary' }, 'Tampilkan');
  const pdfButton = el('button', { type: 'button', class: 'btn btn-secondary', disabled: true }, 'Export PDF');
  const xlsxButton = el('button', { type: 'button', class: 'btn btn-secondary', disabled: true }, 'Export XLSX');
  const printButton = el('button', { type: 'button', class: 'btn btn-secondary', disabled: true }, 'Cetak');
  const exportButtons = [pdfButton, xlsxButton, printButton];

  const previewHost = el('div', { class: 'report-preview' });

  function setExportEnabled(enabled) {
    for (const button of exportButtons) button.disabled = !enabled;
  }

  function buildFilters(report) {
    controls = new Map();
    filterHost.replaceChildren();

    if (!report.filters.length) {
      filterHost.append(el('p', { class: 'field-hint' }, 'Laporan ini tidak memiliki filter tambahan.'));
      return;
    }

    const grid = el('div', { class: 'filter-grid' });

    for (const key of report.filters) {
      const def = filterDef(key, report.key);

      if (def.type === 'checkbox') {
        const input = el('input', { type: 'checkbox' });
        grid.append(el('label', { class: 'checkbox-field' }, input, el('span', {}, def.label)));
        controls.set(key, { key, def, type: 'checkbox', control: input });
        continue;
      }

      if (def.type === 'select') {
        const select = el(
          'select',
          {},
          el('option', { value: '' }, def.allLabel),
          def.options.map((option) => el('option', { value: option.value }, option.label))
        );
        const field = createField({
          label: def.label,
          name: `report-${key}`,
          control: select,
        });
        grid.append(field.wrapper);
        controls.set(key, { key, def, type: 'select', control: select });
        continue;
      }

      const input = el('input', { type: def.type === 'date' ? 'date' : 'text' });
      const field = createField({
        label: def.label,
        name: `report-${key}`,
        control: input,
      });
      grid.append(field.wrapper);
      controls.set(key, { key, def, type: def.type, control: input });
    }

    filterHost.append(grid);
  }

  function collectFilters() {
    const out = {};
    for (const item of controls.values()) {
      if (item.type === 'checkbox') {
        if (item.control.checked) out[item.key] = true;
        continue;
      }
      const value = item.control.value;
      if (!value) continue;
      if (item.key === 'category') out.categoryId = value;
      else if (item.key === 'room') out.roomId = value;
      else out[item.key] = value;
    }
    return out;
  }

  function buildFilterSummary() {
    const parts = [];
    for (const item of controls.values()) {
      if (item.type === 'checkbox') {
        if (item.control.checked) parts.push(item.def.label);
        continue;
      }
      if (!item.control.value) continue;
      if (item.type === 'select') {
        const option = item.def.options.find((entry) => entry.value === item.control.value);
        parts.push(`${item.def.label}: ${option ? option.label : item.control.value}`);
      } else if (item.type === 'date') {
        parts.push(`${item.def.label}: ${formatDate(item.control.value, dateFormat, timeZone)}`);
      } else {
        parts.push(`${item.def.label}: ${item.control.value}`);
      }
    }
    return parts.length ? parts.join(' · ') : 'Semua data (tanpa filter tambahan)';
  }

  function clearPreview(message) {
    currentResult = null;
    setExportEnabled(false);
    previewHost.replaceChildren(
      createEmptyState({
        title: 'Belum ada pratinjau',
        description: message || 'Pilih jenis laporan, atur filter, lalu klik Tampilkan.',
      })
    );
  }

  /* ---------- Pratinjau ---------- */
  function renderPreview() {
    if (!currentResult) return;
    const { report, columns, rows, filterSummary, printedAt } = currentResult;
    const title = report.label.replace(/^\d+\.\s*/, '');

    const meta = el(
      'div',
      { class: 'report-meta' },
      el('p', {}, el('strong', {}, title), ` — ${institutionName}`),
      el('p', {}, `Filter: ${filterSummary}`),
      el('p', {}, `Tanggal cetak: ${printedAt} · Jumlah baris: ${rows.length}`)
    );

    const previewRows = rows.slice(0, PREVIEW_LIMIT);
    const table = createDataTable({
      caption: title,
      columns: columns.map((column) => ({
        label: column.label,
        render: (row) => formatCell(row[column.key], column),
      })),
      rows: previewRows,
      emptyTitle: 'Belum ada data',
      emptyDescription: 'Belum ada data untuk filter laporan ini. Ubah filter atau pilih jenis laporan lain.',
    });

    previewHost.replaceChildren();
    appendChildren(previewHost, [
      el('div', { class: 'card report-meta-card' }, meta),
      rows.length > PREVIEW_LIMIT
        ? el(
            'p',
            { class: 'field-hint' },
            `Pratinjau menampilkan ${PREVIEW_LIMIT} baris pertama. Export memuat semua ${rows.length} baris.`
          )
        : null,
      table,
    ]);
  }

  /* ---------- Export ---------- */
  async function exportXlsx() {
    if (!currentResult || !currentResult.rows.length) return;
    const { report, columns, rows } = currentResult;
    const XLSX = await import('xlsx');

    const aoa = [
      columns.map((column) => column.label),
      ...rows.map((row) => columns.map((column) => excelValue(row[column.key], column))),
    ];
    const sheet = XLSX.utils.aoa_to_sheet(aoa);

    columns.forEach((column, colIndex) => {
      if (column.type === 'date') {
        for (let rowIndex = 1; rowIndex < aoa.length; rowIndex += 1) {
          const address = XLSX.utils.encode_cell({ r: rowIndex, c: colIndex });
          if (sheet[address]) sheet[address].z = 'yyyy-mm-dd';
        }
      }
    });

    sheet['!cols'] = columns.map((column) => ({
      wch: Math.min(45, Math.max(12, column.label.length + 2)),
    }));

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, 'Laporan');
    XLSX.writeFile(workbook, `laporan-${report.key}-${fileStamp()}.xlsx`);
  }

  async function exportPdf() {
    if (!currentResult || !currentResult.rows.length) return;
    const { report, columns, rows, filterSummary, printedAt } = currentResult;
    const { jsPDF } = await import('jspdf');
    const { default: autoTable } = await import('jspdf-autotable');

    const orientation = columns.length > 6 ? 'landscape' : 'portrait';
    const doc = new jsPDF({ orientation, unit: 'mm', format: 'a4' });

    let logoData = null;
    if (logoPath) {
      try {
        const url = await getSignedUrl(BUCKETS.institution, logoPath);
        const response = await fetch(url);
        if (response.ok) {
          const blob = await response.blob();
          if (blob.type === 'image/png' || blob.type === 'image/jpeg') {
            logoData = { data: await blobToDataUrl(blob), format: blob.type === 'image/png' ? 'PNG' : 'JPEG' };
          }
        }
      } catch {
        logoData = null;
      }
    }

    const pageWidth = doc.internal.pageSize.getWidth();
    const headerTop = 36;
    const textStartX = logoData ? 24 : 10;
    const title = report.label.replace(/^\d+\.\s*/, '');

    autoTable(doc, {
      head: [columns.map((column) => column.label)],
      body: rows.map((row) => columns.map((column) => formatCell(row[column.key], column))),
      startY: headerTop,
      margin: { top: headerTop, left: 10, right: 10, bottom: 16 },
      styles: {
        fontSize: columns.length > 8 ? 6.5 : columns.length > 6 ? 7.5 : 8.5,
        cellPadding: 1.5,
        overflow: 'linebreak',
        valign: 'top',
      },
      headStyles: { fillColor: [15, 94, 110], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [245, 247, 249] },
      didDrawPage: () => {
        if (logoData) {
          try {
            doc.addImage(logoData.data, logoData.format, 10, 7, 12, 12);
          } catch {
            // Logo dilewati bila gagal ditempel.
          }
        }
        doc.setTextColor(20, 41, 51);
        doc.setFontSize(11);
        doc.text(institutionName, textStartX, 12);
        doc.setFontSize(10);
        doc.text(title, textStartX, 18);
        doc.setFontSize(8);
        doc.setTextColor(91, 103, 112);
        doc.text(`Filter: ${filterSummary}`, textStartX, 23, { maxWidth: pageWidth - textStartX - 10 });
        doc.text(`Jumlah baris: ${rows.length}`, textStartX, 27);
      },
    });

    const pageCount = doc.internal.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
      doc.setPage(page);
      doc.setFontSize(8);
      doc.setTextColor(91, 103, 112);
      const height = doc.internal.pageSize.getHeight();
      const width = doc.internal.pageSize.getWidth();
      doc.text(`Tanggal cetak: ${printedAt}`, 10, height - 8);
      doc.text(`Halaman ${page} dari ${pageCount}`, width - 10, height - 8, { align: 'right' });
    }

    doc.save(`laporan-${report.key}-${fileStamp()}.pdf`);
  }

  function printReport() {
    if (!currentResult || !currentResult.rows.length) return;
    const { report, columns, rows, filterSummary, printedAt } = currentResult;

    document.querySelector('.print-area')?.remove();

    const thead = el('thead', {}, el('tr', {}, columns.map((column) => el('th', {}, column.label))));
    const tbody = el(
      'tbody',
      {},
      rows.map((row) =>
        el('tr', {}, columns.map((column) => el('td', {}, formatCell(row[column.key], column))))
      )
    );

    const area = el(
      'div',
      { class: 'print-area' },
      el(
        'div',
        { class: 'print-header' },
        el('h1', { class: 'print-institution' }, institutionName),
        el('h2', { class: 'print-title' }, report.label.replace(/^\d+\.\s*/, '')),
        el('p', { class: 'print-meta' }, `Filter: ${filterSummary}`),
        el('p', { class: 'print-meta' }, `Tanggal cetak: ${printedAt} · Jumlah baris: ${rows.length}`)
      ),
      el('table', { class: 'print-table' }, thead, tbody)
    );

    document.body.append(area);
    window.addEventListener('afterprint', () => area.remove(), { once: true });
    window.print();
  }

  /* ---------- Event ---------- */
  reportSelect.addEventListener('change', () => {
    const report = getReportType(reportSelect.value);
    reportDesc.textContent = report.description;
    buildFilters(report);
    clearPreview();
  });

  applyButton.addEventListener('click', async () => {
    const report = getReportType(reportSelect.value);
    const filters = collectFilters();
    const filterSummary = buildFilterSummary();

    applyButton.disabled = true;
    applyButton.textContent = 'Memuat...';
    setExportEnabled(false);
    previewHost.replaceChildren(el('div', { class: 'card' }, createSkeleton({ lines: 5 })));

    try {
      const rows = await runReport(report.key, filters);
      currentResult = {
        report,
        columns: report.columns,
        rows,
        filters,
        filterSummary,
        printedAt: formatDateTime(new Date().toISOString(), timeZone),
      };
      setExportEnabled(rows.length > 0);
      renderPreview();
    } catch (error) {
      currentResult = null;
      previewHost.replaceChildren(el('div', { class: 'alert alert-danger' }, toFriendlyError(error)));
    } finally {
      applyButton.disabled = false;
      applyButton.textContent = 'Tampilkan';
    }
  });

  function bindExport(button, handler) {
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        await handler();
      } catch (error) {
        showToast(toFriendlyError(error, 'Export gagal. Coba lagi.'), { type: 'danger', duration: 5000 });
      } finally {
        button.disabled = !currentResult;
      }
    });
  }

  bindExport(pdfButton, exportPdf);
  bindExport(xlsxButton, exportXlsx);
  printButton.addEventListener('click', printReport);

  /* ---------- Inisialisasi ---------- */
  const initialReport = getReportType(reportSelect.value);
  reportDesc.textContent = initialReport.description;
  buildFilters(initialReport);
  clearPreview();

  const configCard = el(
    'section',
    { class: 'card form-stack' },
    reportField.wrapper,
    reportDesc,
    filterHost,
    el(
      'div',
      { class: 'form-actions-bar report-actions' },
      pdfButton,
      xlsxButton,
      printButton,
      applyButton
    )
  );

  return el(
    'section',
    { class: 'page' },
    createPageHeader({
      title: 'Laporan',
      description: 'Pilih jenis laporan, atur filter, pratinjau di layar, lalu export atau cetak.',
    }),
    configCard,
    previewHost
  );
}
