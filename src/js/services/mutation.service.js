import { supabase } from '../config/supabase.js';

const MUTATION_SELECT =
  '*, asset:assets(id, inventory_code, name), fromRoom:rooms!from_room_id(id, name), toRoom:rooms!to_room_id(id, name)';

function db() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  return supabase;
}

export async function listMutations({
  assetId = '',
  status = '',
  dateFrom = '',
  dateTo = '',
  page = 1,
  pageSize = 10,
} = {}) {
  const client = db();
  const currentPage = Math.max(1, Number(page) || 1);
  const from = (currentPage - 1) * pageSize;
  const to = from + pageSize - 1;

  let query = client.from('mutations').select(MUTATION_SELECT, { count: 'exact' });

  if (assetId) query = query.eq('asset_id', assetId);
  if (status) query = query.eq('status', status);
  if (dateFrom) query = query.gte('mutation_date', dateFrom);
  if (dateTo) query = query.lte('mutation_date', dateTo);

  query = query
    .order('mutation_date', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, to);

  const { data, error, count } = await query;
  if (error) throw error;

  return { rows: data ?? [], total: count ?? 0, page: currentPage, pageSize };
}

export async function getMutation(id) {
  const { data, error } = await db().from('mutations').select(MUTATION_SELECT).eq('id', id).maybeSingle();
  if (error) throw error;
  return data;
}

export async function recordMutation({
  asset_id,
  mutation_date,
  to_room_id,
  handed_over_by = null,
  received_by = null,
  technician_name = null,
  asset_officer = null,
  reason = null,
  notes = null,
  document_path = null,
}) {
  const { data, error } = await db().rpc('record_mutation', {
    p_asset_id: asset_id,
    p_mutation_date: mutation_date,
    p_to_room_id: to_room_id,
    p_handed_over_by: handed_over_by,
    p_received_by: received_by,
    p_technician_name: technician_name,
    p_asset_officer: asset_officer,
    p_reason: reason,
    p_notes: notes,
    p_document_path: document_path,
  });
  if (error) throw error;
  return data;
}

export async function cancelMutation(mutationId, reason) {
  const { data, error } = await db().rpc('cancel_mutation', {
    p_mutation_id: mutationId,
    p_reason: reason,
  });
  if (error) throw error;
  return data;
}
