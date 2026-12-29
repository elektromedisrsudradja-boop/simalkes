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
  sort = 'name',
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
