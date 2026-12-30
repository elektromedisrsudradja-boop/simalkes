import { supabase } from '../config/supabase.js';
import { toFriendlyError } from '../utils/errors.js';
import { BUCKETS, removeFile } from './storage.service.js';

const SORTABLE = {
  inventory_code: 'inventory_code',
  name: 'name',
  brand: 'brand',
  model_type: 'model_type',
  condition_status: 'condition_status',
  updated_at: 'updated_at',
};

function db() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  return supabase;
}

function escapeLikePattern(value) {
  return String(value ?? '').replace(/[\\%_]/g, '\\$&');
}

function escapeRegex(value) {
  return String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function assetErrorMessage(error) {
  const message = error?.message || '';
  const code = error?.code || '';

  if (code === '23505' || /duplicate key/i.test(message)) {
    if (/serial_number/i.test(message)) return 'Nomor seri sudah dipakai alat lain.';
    if (/inventory_code/i.test(message)) return 'Kode inventaris sudah dipakai. Gunakan kode lain.';
    if (/kode_bmd/i.test(message)) return 'Kode BMD sudah dipakai. Gunakan kode lain.';
    return 'Data ganda. Periksa kode inventaris dan nomor seri.';
  }
  if (/Lokasi alat hanya dapat diubah melalui transaksi mutasi/i.test(message)) {
    return 'Lokasi alat hanya dapat diubah melalui menu Mutasi.';
  }
  return toFriendlyError(error);
}

export async function listAssets({
  search = '',
  categoryId = '',
  roomId = '',
  condition = '',
  usage = '',
  calibrationRequired = '',
  archived = 'active',
  sort = 'inventory_code',
  direction = 'asc',
  page = 1,
  pageSize = 10,
} = {}) {
  const client = db();
  const currentPage = Math.max(1, Number(page) || 1);
  const from = (currentPage - 1) * pageSize;
  const to = from + pageSize - 1;
  const column = SORTABLE[sort] || 'name';
  const ascending = direction !== 'desc';

  let query = client
    .from('assets')
    .select('*, category:asset_categories(id, name), room:rooms!current_room_id(id, name)', {
      count: 'exact',
    });

  if (archived === 'active') query = query.eq('is_archived', false);
  else if (archived === 'archived') query = query.eq('is_archived', true);

  if (categoryId) query = query.eq('category_id', categoryId);
  if (roomId) query = query.eq('current_room_id', roomId);
  if (condition) query = query.eq('condition_status', condition);
  if (usage) query = query.eq('usage_status', usage);

  if (calibrationRequired === 'yes') query = query.eq('calibration_required', true);
  else if (calibrationRequired === 'no') query = query.eq('calibration_required', false);

  const keyword = String(search ?? '').trim().replace(/[,()]/g, ' ').trim();
  if (keyword) {
    const clauses = [
      `inventory_code.ilike.%${keyword}%`,
      `kode_bmd.ilike.%${keyword}%`,
      `name.ilike.%${keyword}%`,
      `brand.ilike.%${keyword}%`,
      `model_type.ilike.%${keyword}%`,
      `serial_number.ilike.%${keyword}%`,
      `manufacturer.ilike.%${keyword}%`,
    ];

    const { data: matchedRooms } = await client
      .from('rooms')
      .select('id')
      .ilike('name', `%${keyword}%`)
      .limit(20);
    if (matchedRooms?.length) {
      clauses.push(`current_room_id.in.(${matchedRooms.map((room) => room.id).join(',')})`);
    }

    query = query.or(clauses.join(','));
  }

  query = query.order(column, { ascending, nullsFirst: false }).range(from, to);
  const { data, error, count } = await query;
  if (error) throw error;

  const rows = data ?? [];

  if (rows.length) {
    const ids = rows.map((row) => row.id);
    const { data: statuses, error: statusError } = await client
      .from('asset_calibration_status')
      .select('asset_id, calibration_status, calibration_result, valid_until, days_remaining')
      .in('asset_id', ids);
    if (statusError) throw statusError;

    const statusMap = new Map((statuses ?? []).map((item) => [item.asset_id, item]));
    for (const row of rows) {
      row.calibration = statusMap.get(row.id) ?? null;
    }
  }

  return { rows, total: count ?? rows.length, page: currentPage, pageSize };
}

export async function listAssetImportKeys() {
  const rows = [];
  const batch = 1000;

  for (let from = 0; ; from += batch) {
    const { data, error } = await db()
      .from('assets')
      .select('id, inventory_code, serial_number, is_archived')
      .order('inventory_code')
      .range(from, from + batch - 1);
    if (error) throw error;
    if (!data?.length) break;
    rows.push(...data);
    if (data.length < batch) break;
  }
  return rows;
}

export async function listAssetOptions() {
  const { data, error } = await db()
    .from('assets')
    .select(
      'id, inventory_code, name, condition_status, usage_status, calibration_required, calibration_interval_months, current_room_id, room:rooms!current_room_id(id, name)'
    )
    .eq('is_archived', false)
    .order('name')
    .limit(1000);
  if (error) throw error;
  return data ?? [];
}

export async function getAsset(id) {
  const { data, error } = await db()
    .from('assets')
    .select('*, category:asset_categories(id, name), room:rooms!current_room_id(id, name, building, floor)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getAssetCalibrationStatus(assetId) {
  const { data, error } = await db()
    .from('asset_calibration_status')
    .select('*')
    .eq('asset_id', assetId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function getNextInventoryCode({ prefix = 'ALKES-', minDigits = 3 } = {}) {
  const client = db();
  const existing = new Set();
  const pattern = new RegExp(`^${escapeRegex(prefix)}(\\d+)$`, 'i');
  const batch = 1000;
  let maxNumber = 0;
  let padWidth = Math.max(1, Number(minDigits) || 3);

  for (let from = 0; ; from += batch) {
    const { data, error } = await client
      .from('assets')
      .select('inventory_code')
      .order('inventory_code')
      .range(from, from + batch - 1);
    if (error) throw error;
    if (!data?.length) break;

    for (const row of data) {
      const raw = String(row.inventory_code ?? '').trim();
      if (!raw) continue;
      existing.add(raw.toUpperCase());

      const match = raw.match(pattern);
      if (!match) continue;
      const digits = match[1];
      const num = Number(digits);
      if (Number.isSafeInteger(num) && num > maxNumber) {
        maxNumber = num;
        if (digits.length > padWidth) padWidth = digits.length;
      }
    }

    if (data.length < batch) break;
  }

  let nextNumber = maxNumber + 1;
  let candidate = `${prefix}${String(nextNumber).padStart(padWidth, '0')}`;
  while (existing.has(candidate.toUpperCase())) {
    nextNumber += 1;
    candidate = `${prefix}${String(nextNumber).padStart(padWidth, '0')}`;
  }
  return candidate;
}

export async function findDuplicateAsset({ inventoryCode = '', kodeBmd = '', excludeId = null } = {}) {
  const client = db();
  const code = String(inventoryCode ?? '').trim();
  const bmd = String(kodeBmd ?? '').trim();
  const checks = [];

  if (code) {
    let query = client
      .from('assets')
      .select('id, inventory_code, kode_bmd, name, is_archived')
      .ilike('inventory_code', escapeLikePattern(code));
    if (excludeId) query = query.neq('id', excludeId);
    checks.push({ field: 'inventory_code', query, target: code.toLowerCase() });
  }
  if (bmd) {
    let query = client
      .from('assets')
      .select('id, inventory_code, kode_bmd, name, is_archived')
      .eq('kode_bmd', bmd);
    if (excludeId) query = query.neq('id', excludeId);
    checks.push({ field: 'kode_bmd', query, target: bmd });
  }

  if (!checks.length) return null;
  const results = await Promise.all(checks.map((item) => item.query));
  for (let i = 0; i < results.length; i += 1) {
    const result = results[i];
    const check = checks[i];
    if (result.error) throw result.error;
    const rows = result.data ?? [];
    const matched =
      check.field === 'inventory_code'
        ? rows.find((row) => String(row.inventory_code ?? '').trim().toLowerCase() === check.target)
        : rows[0];
    if (matched) return { ...matched, matchField: check.field };
  }
  return null;
}

export async function createAsset(values) {
  const { data, error } = await db().from('assets').insert(values).select().single();
  if (error) throw error;
  return data;
}

export async function updateAsset(id, values) {
  const { data, error } = await db().from('assets').update(values).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function setAssetArchived(id, isArchived) {
  const { data, error } = await db()
    .from('assets')
    .update({ is_archived: Boolean(isArchived) })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteAsset(id) {
  const client = db();

  // Kumpulkan file terkait agar bisa dibersihkan dari storage.
  const [assetRes, maintenanceRes, calibrationRes, mutationRes] = await Promise.all([
    client.from('assets').select('photo_path').eq('id', id).maybeSingle(),
    client.from('maintenance_records').select('attachment_path').eq('asset_id', id),
    client.from('calibration_records').select('certificate_path').eq('asset_id', id),
    client.from('mutations').select('document_path').eq('asset_id', id),
  ]);

  // Hapus riwayat dulu, lalu alat. Relasi database memakai ON DELETE RESTRICT.
  for (const table of ['mutations', 'maintenance_records', 'calibration_records']) {
    const { error } = await client.from(table).delete().eq('asset_id', id);
    if (error) throw error;
  }

  const { error, count } = await client.from('assets').delete({ count: 'exact' }).eq('id', id);
  if (error) throw error;
  if (count === 0) throw new Error('Alat tidak ditemukan atau tidak boleh dihapus.');

  // Pembersihan file bersifat opsional. Kegagalan hapus file tidak membatalkan hapus data.
  const files = [];
  if (assetRes.data?.photo_path) files.push([BUCKETS.assetPhotos, assetRes.data.photo_path]);
  for (const row of maintenanceRes.data ?? []) {
    if (row.attachment_path) files.push([BUCKETS.maintenanceAttachments, row.attachment_path]);
  }
  for (const row of calibrationRes.data ?? []) {
    if (row.certificate_path) files.push([BUCKETS.calibrationCertificates, row.certificate_path]);
  }
  for (const row of mutationRes.data ?? []) {
    if (row.document_path) files.push([BUCKETS.mutationDocuments, row.document_path]);
  }
  for (const [bucket, path] of files) {
    try {
      await removeFile(bucket, path);
    } catch {
      // abaikan
    }
  }
}
