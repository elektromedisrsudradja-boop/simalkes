function pad2(value) {
  return String(value).padStart(2, '0');
}

export function cellToString(value) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return '';
    return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}`;
  }
  return String(value).trim();
}

export async function readSpreadsheetFile(file) {
  const fileName = String(file?.name || '').toLowerCase();
  if (!fileName.endsWith('.xlsx') && !fileName.endsWith('.xls')) {
    throw new Error('Format file harus Excel (.xlsx atau .xls).');
  }

  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error('File tidak memiliki sheet.');

  const sheet = workbook.Sheets[sheetName];
  const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: false, raw: true });
  if (!aoa.length) throw new Error('File kosong.');

  const maxCols = Math.max(...aoa.map((row) => row.length));
  const headerRow = aoa[0] || [];
  const columns = [];
  for (let i = 0; i < maxCols; i += 1) {
    const label = cellToString(headerRow[i]);
    columns.push({ index: i, label: label || `Kolom ${i + 1}` });
  }

  const rows = [];
  for (let r = 1; r < aoa.length; r += 1) {
    const row = aoa[r];
    if (!row) continue;
    const cells = [];
    let nonEmpty = false;
    for (let i = 0; i < maxCols; i += 1) {
      const text = cellToString(row[i]);
      if (text !== '') nonEmpty = true;
      cells.push(text);
    }
    if (!nonEmpty) continue;
    rows.push({ rowNumber: r + 1, cells });
  }

  return { columns, rows };
}

export async function downloadExcelTemplate({ columns, sheetName, fileName }) {
  const XLSX = await import('xlsx');
  const header = columns.map((column) => column.header);
  const rowCount = Math.max(...columns.map((column) => column.sample.length));
  const sampleRows = [];
  for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
    sampleRows.push(columns.map((column) => column.sample[rowIndex] ?? ''));
  }

  const sheet = XLSX.utils.aoa_to_sheet([header, ...sampleRows]);
  sheet['!cols'] = columns.map((column, index) => ({
    wch: Math.max(column.header.length, ...sampleRows.map((row) => String(row[index]).length)) + 4,
  }));

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, sheetName);
  const buffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });

  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseDateValue(value) {
  const text = cellToString(value);
  if (!text) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;

  const iso = /^(\d{4})-(\d{2})-(\d{2})[T\s]/.exec(text);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const dmy = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(text);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const date = new Date(Date.UTC(year, month - 1, day));
      if (
        date.getUTCFullYear() === year &&
        date.getUTCMonth() === month - 1 &&
        date.getUTCDate() === day
      ) {
        return `${year}-${pad2(month)}-${pad2(day)}`;
      }
    }
    return null;
  }

  if (/^\d{5}(\.\d+)?$/.test(text)) {
    const serial = Number(text);
    const date = new Date(Date.UTC(1899, 11, 30) + serial * 86400000);
    if (!Number.isNaN(date.getTime())) {
      return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
    }
  }

  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${pad2(parsed.getMonth() + 1)}-${pad2(parsed.getDate())}`;
  }
  return null;
}

export function parseNumberValue(value) {
  let text = cellToString(value)
    .replace(/rp\.?/i, '')
    .replace(/\s/g, '');
  if (!text) return null;

  const hasComma = text.includes(',');
  const hasDot = text.includes('.');

  if (hasComma && hasDot) {
    if (text.lastIndexOf(',') > text.lastIndexOf('.')) {
      text = text.replace(/\./g, '').replace(',', '.');
    } else {
      text = text.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = text.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      text = `${parts[0].replace(/\./g, '')}.${parts[1]}`;
    } else {
      text = text.replace(/,/g, '');
    }
  } else if (hasDot) {
    const parts = text.split('.');
    const thousandLike = parts.slice(1).every((part) => part.length === 3);
    if (parts.length > 2 || (parts.length === 2 && thousandLike)) {
      text = text.replace(/\./g, '');
    }
  }

  const number = Number(text);
  return Number.isNaN(number) ? NaN : number;
}

export function parseBoolean(value, fallback = false) {
  const text = cellToString(value).toLowerCase();
  if (!text) return fallback;
  if (['ya', 'y', 'yes', 'true', '1', 'benar'].includes(text)) return true;
  if (['tidak', 't', 'no', 'n', 'false', '0', 'salah'].includes(text)) return false;
  return null;
}

export function mapOptionValue(options, text) {
  const key = cellToString(text).toLowerCase();
  if (!key) return '';
  const found = options.find(
    (option) => String(option.value).toLowerCase() === key || option.label.toLowerCase() === key
  );
  return found ? found.value : null;
}

export function autoMapColumns(columns, fields) {
  const mapping = {};
  for (const field of fields) {
    const aliases = field.aliases || [];
    const match = columns.find((column) => {
      const label = column.label.toLowerCase().replace(/[^a-z0-9]/g, '');
      return aliases.some((alias) => label === alias || label.includes(alias));
    });
    if (match) mapping[field.name] = String(match.index);
  }
  return mapping;
}
