const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTHS_LONG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function pad2(value) {
  return String(value).padStart(2, '0');
}

function dateParts(value, timeZone = 'Asia/Makassar') {
  if (value === null || value === undefined || value === '') return null;

  const text = String(value);
  const plainDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (plainDate) {
    return { year: Number(plainDate[1]), month: Number(plainDate[2]), day: Number(plainDate[3]) };
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = Object.fromEntries(formatter.formatToParts(date).map((part) => [part.type, part.value]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
}

export function formatDate(value, pattern = 'dd MMM yyyy', timeZone = 'Asia/Makassar') {
  const parts = dateParts(value, timeZone);
  if (!parts) return '—';

  const { year, month, day } = parts;
  const monthShort = MONTHS_SHORT[month - 1] || '';
  const monthLong = MONTHS_LONG[month - 1] || '';

  switch (pattern) {
    case 'dd MMMM yyyy':
      return `${day} ${monthLong} ${year}`;
    case 'dd/MM/yyyy':
      return `${pad2(day)}/${pad2(month)}/${year}`;
    case 'yyyy-MM-dd':
      return `${year}-${pad2(month)}-${pad2(day)}`;
    case 'dd MMM yyyy':
    default:
      return `${day} ${monthShort} ${year}`;
  }
}

export function formatDateTime(value, timeZone = 'Asia/Makassar') {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  const text = new Intl.DateTimeFormat('id-ID', {
    timeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);

  return text.replace(/\./g, ':');
}

export function formatCurrency(value) {
  if (value === null || value === undefined || value === '') return '—';
  const number = Number(value);
  if (Number.isNaN(number)) return '—';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(number);
}
