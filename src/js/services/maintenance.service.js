import { supabase } from '../config/supabase.js';

function db() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  return supabase;
}

export async function listMaintenance({
  assetId = '',
  dateFrom = '',
  dateTo = '',
  type = '',
  technician = '',
  result = '',
  page = 1,
  pageSize = 10,
} = {}) {
  const client = db();
  const currentPage = Math.max(1, Number(page) || 1);
  const from = (currentPage - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = client
    .from('maintenance_records')
    .select('*, asset:assets(id, inventory_code, name)', { count: 'exact' });

  if (assetId) query = query.eq('asset_id', assetId);
  if (dateFrom) query = query.gte('start_date', dateFrom);
  if (dateTo) query = query.lte('start_date', dateTo);
  if (type) query = query.eq('maintenance_type', type);
  if (technician) query = query.eq('technician_name', technician);
  if (result) query = query.eq('result_status', result);

  query = query
    .order('start_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, to);

  const { data, error, count } = await query;
  if (error) throw error;

  return { rows: data ?? [], total: count ?? 0, page: currentPage, pageSize };
}

export async function getMaintenance(id) {
  const { data, error } = await db()
    .from('maintenance_records')
    .select('*, asset:assets(id, inventory_code, name, condition_status, usage_status, is_archived)')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function createMaintenance(values) {
  // record_number diisi otomatis oleh trigger database (PM-YYYYMM-0001).
  const { data, error } = await db()
    .from('maintenance_records')
    .insert(values)
    .select('*, asset:assets(id, inventory_code, name, condition_status, usage_status)')
    .single();
  if (error) throw error;
  return data;
}

export async function updateMaintenance(id, values) {
  const { data, error } = await db()
    .from('maintenance_records')
    .update(values)
    .eq('id', id)
    .select('*, asset:assets(id, inventory_code, name, condition_status, usage_status)')
    .single();
  if (error) throw error;
  return data;
}
