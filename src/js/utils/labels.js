export const CONDITION_OPTIONS = [
  { value: 'good', label: 'Baik', tone: 'success' },
  { value: 'minor_damage', label: 'Rusak ringan', tone: 'warning' },
  { value: 'major_damage', label: 'Rusak berat', tone: 'danger' },
  { value: 'unknown', label: 'Tidak diketahui', tone: 'neutral' },
];

export const USAGE_OPTIONS = [
  { value: 'in_use', label: 'Digunakan', tone: 'success' },
  { value: 'unused', label: 'Tidak digunakan', tone: 'neutral' },
  { value: 'under_repair', label: 'Dalam perbaikan', tone: 'warning' },
  { value: 'loaned', label: 'Dipinjamkan', tone: 'info' },
  { value: 'disposed', label: 'Dihapuskan', tone: 'danger' },
];

export const CALIBRATION_STATUS_META = {
  not_required: { label: 'Tidak wajib', tone: 'neutral' },
  no_data: { label: 'Belum ada data', tone: 'info' },
  expired: { label: 'Mendesak / kedaluwarsa', tone: 'danger' },
  due_soon: { label: 'Segera jatuh tempo', tone: 'warning' },
  valid: { label: 'Berlaku', tone: 'success' },
};

export function calibrationCountdownMeta(calibration) {
  if (!calibration || calibration.calibration_status === 'not_required') {
    return { label: 'Tidak wajib', tone: 'neutral', status: 'not_required' };
  }
  const days = calibration.days_remaining;
  if (days === null || days === undefined || Number.isNaN(Number(days))) {
    return calibrationStatusMeta(calibration.calibration_status);
  }
  const d = Number(days);
  if (d < 0) {
    return { label: `Lewat ${Math.abs(d)} hari`, tone: 'danger', status: 'expired' };
  }
  if (d === 0) {
    return { label: 'Jatuh tempo hari ini', tone: 'danger', status: 'expired' };
  }
  if (d <= 30) {
    return { label: `Mendesak · ${d} hari`, tone: 'danger', status: 'expired' };
  }
  if (d <= 90) {
    return { label: `Segera · ${d} hari`, tone: 'warning', status: 'due_soon' };
  }
  return { label: `Berlaku · ${d} hari`, tone: 'success', status: 'valid' };
}

export const CALIBRATION_RESULT_LABELS = {
  pass: 'Memenuhi',
  fail: 'Tidak memenuhi',
  conditional: 'Perlu tindak lanjut',
  unknown: 'Tidak diketahui',
};

export const CALIBRATION_RESULT_OPTIONS = [
  { value: 'pass', label: 'Memenuhi', tone: 'success' },
  { value: 'fail', label: 'Tidak memenuhi', tone: 'danger' },
  { value: 'conditional', label: 'Perlu tindak lanjut', tone: 'warning' },
  { value: 'unknown', label: 'Tidak diketahui', tone: 'neutral' },
];

export function calibrationResultMeta(value) {
  const meta = CALIBRATION_RESULT_OPTIONS.find((option) => option.value === value);
  return { label: meta?.label || CALIBRATION_RESULT_LABELS[value] || '—', tone: meta?.tone || 'neutral' };
}

export const MAINTENANCE_TYPE_OPTIONS = [
  { value: 'preventive', label: 'Preventive (pencegahan)', tone: 'info' },
  { value: 'corrective', label: 'Corrective (perbaikan)', tone: 'warning' },
  { value: 'inspection', label: 'Pemeriksaan / inspeksi', tone: 'neutral' },
  { value: 'other', label: 'Tindakan lain', tone: 'neutral' },
];

export const RESULT_STATUS_OPTIONS = [
  { value: 'completed', label: 'Selesai', tone: 'success' },
  { value: 'follow_up', label: 'Perlu tindak lanjut', tone: 'warning' },
  { value: 'waiting_parts', label: 'Menunggu suku cadang', tone: 'warning' },
  { value: 'third_party', label: 'Dirujuk pihak ketiga', tone: 'info' },
];

export const MUTATION_STATUS_OPTIONS = [
  { value: 'completed', label: 'Selesai', tone: 'success' },
  { value: 'cancelled', label: 'Dibatalkan', tone: 'danger' },
];

export function optionMeta(options, value) {
  return options.find((option) => option.value === value) || { value, label: value || '—', tone: 'neutral' };
}

export function optionLabel(options, value) {
  if (value === null || value === undefined || value === '') return '—';
  return optionMeta(options, value).label;
}

export function optionTone(options, value) {
  return optionMeta(options, value).tone || 'neutral';
}

export function calibrationStatusMeta(value) {
  return CALIBRATION_STATUS_META[value] || { label: '—', tone: 'neutral' };
}
