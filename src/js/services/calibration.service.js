import { supabase } from '../config/supabase.js';

const CALIBRATION_SELECT =
  '*, asset:assets!inner(id, inventory_code, name, category_id, current_room_id, calibration_required, calibration_interval_months, category:asset_categories(id, name), room:rooms!current_room_id(id, name))';

function db() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  return supabase;
}

async function fetchStatusMap(assetIds) {
  const client = db();
  const map = new Map();
  const chunkSize = 150;

  for (let i = 0; i < assetIds.length; i += chunkSize) {
    const chunk = assetIds.slice(i, i + chunkSize);
    const { data, error } = await client
      .from('asset_calibration_status')
      .select('asset_id, calibration_status, calibration_result, valid_until, days_remaining, calibration_date')
      .in('asset_id', chunk);
    if (error) throw error;
    for (const row of data ?? []) map.set(row.asset_id, row);
  }
  return map;
}

async function fetchAllPages(buildQuery) {
  const rows = [];
  const batch = 1000;

  for (let from = 0; ; from += batch) {
    const { data, error } = await buildQuery().range(from, from + batch - 1);
    if (error) throw error;
    if (!data?.length) break;
    rows.push(...data);
    if (data.length < batch) break;
  }
  return rows;
}

export async function listCalibrations({
  assetId = '',
  status = '',
  roomId = '',
  categoryId = '',
  dateFrom = '',
  dateTo = '',
  page = 1,
  pageSize = 10,
} = {}) {
  const client = db();
  const currentPage = Math.max(1, Number(page) || 1);

  const build = (withCount = false) => {
    const base = client.from('calibration_records');
    let query = withCount
      ? base.select(CALIBRATION_SELECT, { count: 'exact' })
      : base.select(CALIBRATION_SELECT);
    if (assetId) query = query.eq('asset_id', assetId);
    if (roomId) query = query.eq('asset.current_room_id', roomId);
    if (categoryId) query = query.eq('asset.category_id', categoryId);
    if (dateFrom) query = query.gte('calibration_date', dateFrom);
    if (dateTo) query = query.lte('calibration_date', dateTo);
    return query;
  };

  if (status) {
    const all = await fetchAllPages(() =>
      build().order('calibration_date', { ascending: false }).order('created_at', { ascending: false })
    );
    const ids = [...new Set(all.map((row) => row.asset_id))];
    const statusMap = await fetchStatusMap(ids);
    const filtered = all.filter((row) => statusMap.get(row.asset_id)?.calibration_status === status);
    for (const row of filtered) row.calibration = statusMap.get(row.asset_id) ?? null;

    const total = filtered.length;
    const rows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    return { rows, total, page: currentPage, pageSize };
  }

  const from = (currentPage - 1) * pageSize;
  const to = from + pageSize - 1;
  const { data, error, count } = await build(true)
    .order('calibration_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, to);
  if (error) throw error;

  const rows = data ?? [];
  if (rows.length) {
    const statusMap = await fetchStatusMap([...new Set(rows.map((row) => row.asset_id))]);
    for (const row of rows) row.calibration = statusMap.get(row.asset_id) ?? null;
  }

  return { rows, total: count ?? rows.length, page: currentPage, pageSize };
}

export async function listMandatoryCalibration({
  status = '',
  categoryId = '',
  roomId = '',
  search = '',
  within = null,
  page = 1,
  pageSize = 10,
} = {}) {
  const client = db();
  const currentPage = Math.max(1, Number(page) || 1);
  const from = (currentPage - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = client
    .from('asset_calibration_status')
    .select('*', { count: 'exact' })
    .eq('calibration_required', true)
    .eq('is_archived', false);

  if (status) query = query.eq('calibration_status', status);
  if (categoryId) query = query.eq('category_id', categoryId);
  if (roomId) query = query.eq('current_room_id', roomId);
  if (within) query = query.gte('days_remaining', 0).lte('days_remaining', Number(within));

  const keyword = String(search ?? '').trim().replace(/[,()]/g, ' ').trim();
  if (keyword) {
    query = query.or(`inventory_code.ilike.%${keyword}%,name.ilike.%${keyword}%`);
  }

  query = query
    .order('days_remaining', { ascending: true, nullsFirst: false })
    .order('name', { ascending: true })
    .range(from, to);

  const { data, error, count } = await query;
  if (error) throw error;

  return { rows: data ?? [], total: count ?? 0, page: currentPage, pageSize };
}

export async function getCalibration(id) {
  const { data, error } = await db()
    .from('calibration_records')
    .select(
      '*, asset:assets(id, inventory_code, name, category_id, current_room_id, calibration_required, calibration_interval_months, is_archived)'
    )
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function createCalibration(values) {
  // record_number diisi otomatis oleh trigger database (KAL-YYYYMM-0001).
  const { data, error } = await db()
    .from('calibration_records')
    .insert(values)
    .select('*, asset:assets(id, inventory_code, name)')
    .single();
  if (error) throw error;
  return data;
}

export async function updateCalibration(id, values) {
  const { data, error } = await db()
    .from('calibration_records')
    .update(values)
    .eq('id', id)
    .select('*, asset:assets(id, inventory_code, name)')
    .single();
  if (error) throw error;
  return data;
}
