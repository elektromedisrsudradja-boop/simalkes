export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? '').trim());
}

export function required(value, label = 'Kolom') {
  const text = String(value ?? '').trim();
  return text ? '' : `${label} wajib diisi.`;
}

export function minLength(value, min, label = 'Kolom') {
  const text = String(value ?? '');
  return text.length >= min ? '' : `${label} minimal ${min} karakter.`;
}

export function email(value, label = 'Email') {
  const text = String(value ?? '').trim();
  if (!text) return `${label} wajib diisi.`;
  return isEmail(text) ? '' : `${label} tidak valid.`;
}

/**
 * rules: { fieldName: [pesanErrorAtauStringKosong, ...] }
 * Mengembalikan objek { fieldName: pesanError } hanya untuk field yang gagal.
 */
export function validate(rules) {
  const errors = {};
  for (const [name, checks] of Object.entries(rules)) {
    const message = checks.find((check) => Boolean(check));
    if (message) errors[name] = message;
  }
  return errors;
}
