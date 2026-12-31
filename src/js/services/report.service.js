import { supabase } from '../config/supabase.js';
import {
  CONDITION_OPTIONS,
  USAGE_OPTIONS,
  MAINTENANCE_TYPE_OPTIONS,
  RESULT_STATUS_OPTIONS,
  CALIBRATION_STATUS_META,
  CALIBRATION_RESULT_OPTIONS,
  MUTATION_STATUS_OPTIONS,
  calibrationCountdownMeta,
  optionLabel,
} from '../utils/labels.js';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const COLLATOR = new Intl.Collator('id-ID', { numeric: true, sensitivity: 'base' });
const UNPLACED_LABEL = 'Belum ditempatkan';
const UNCATEGORIZED_LABEL = 'Tanpa kategori';

function compareText(a, b) {
  return COLLATOR.compare(String(a ?? ''), String(b ?? ''));
}

function comparePlacement(a, b) {
  const aLast = !a || a === UNPLACED_LABEL || a === UNCATEGORIZED_LABEL;
  const bLast = !b || b === UNPLACED_LABEL || b === UNCATEGORIZED_LABEL;
  if (aLast !== bLast) return aLast ? 1 : -1;
  return compareText(a, b);
}

function compareDateDesc(a, b) {
  return String(b ?? '').localeCompare(String(a ?? ''));
}

function orderIndex(options, value) {
  const index = options.findIndex((option) => option.value === value);
  return index === -1 ? options.length : index;
}

function db() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  return supabase;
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

function aggregate(items, idKey, nameMap, emptyLabel) {
  const counts = new Map();
  for (const item of items) {
    const id = item[idKey];
    const key = id && nameMap.has(id) ? id : '__none__';
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  const list = [...counts.entries()].map(([key, count]) => ({
    id: key === '__none__' ? null : key,
    name: key === '__none__' ? emptyLabel : nameMap.get(key),
    count,
  }));
  list.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  return list;
}

function topWithOther(list, limit = 7) {
  if (list.length <= limit + 1) return list;
  const head = list.slice(0, limit);
  const restCount = list.slice(limit).reduce((sum, item) => sum + item.count, 0);
  return [...head, { id: null, name: 'Lainnya', count: restCount, other: true }];
}

export async function getDashboardData({ months = 6 } = {}) {
  const client = db();

  let today = null;
  const { data: todayData, error: todayError } = await client.rpc('app_today');
  if (!todayError && typeof todayData === 'string' && todayData) {
    today = todayData;
  }
  if (!today) {
    const now = new Date();
    today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  const [year, month] = today.split('-').map(Number);
  const monthKey = `${year}-${String(month).padStart(2, '0')}`;
  const monthStart = `${monthKey}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const monthEnd = `${monthKey}-${String(lastDay).padStart(2, '0')}`;

  const monthCount = Math.max(1, Number(months) || 6);
  const trendMonths = [];
  for (let i = monthCount - 1; i >= 0; i -= 1) {
    const date = new Date(Date.UTC(year, month - 1 - i, 1));
    const y = date.getUTCFullYear();
    const m = date.getUTCMonth() + 1;
    trendMonths.push({
      key: `${y}-${String(m).padStart(2, '0')}`,
      label: `${MONTHS_SHORT[m - 1]} ${String(y).slice(2)}`,
      count: 0,
    });
  }
  const trendStart = `${trendMonths[0].key}-01`;

  const [categories, rooms, assets, calibrationRows, maintenanceRows] = await Promise.all([
    fetchAllPages(() => client.from('asset_categories').select('id, name').order('name')),
    fetchAllPages(() => client.from('rooms').select('id, name, is_active').order('name')),
    fetchAllPages(() =>
      client
        .from('assets')
        .select('id, inventory_code, name, category_id, current_room_id, condition_status')
        .eq('is_archived', false)
        .order('name')
    ),
    fetchAllPages(() =>
      client
        .from('asset_calibration_status')
        .select(
          'asset_id, inventory_code, name, current_room_id, calibration_status, calibration_result, valid_until, days_remaining, warning_days'
        )
        .eq('calibration_required', true)
        .eq('is_archived', false)
    ),
    fetchAllPages(() =>
      client.from('maintenance_records').select('id, start_date').gte('start_date', trendStart)
    ),
  ]);

  const categoryName = new Map(categories.map((item) => [item.id, item.name]));
  const roomName = new Map(rooms.map((item) => [item.id, item.name]));

  const conditionCounts = { good: 0, minor_damage: 0, major_damage: 0, unknown: 0 };
  for (const asset of assets) {
    if (asset.condition_status in conditionCounts) conditionCounts[asset.condition_status] += 1;
  }

  const statusCounts = { valid: 0, due_soon: 0, expired: 0, no_data: 0 };
  const dueCounts = { 30: 0, 60: 0, 90: 0 };

  for (const row of calibrationRows) {
    if (row.calibration_status in statusCounts) statusCounts[row.calibration_status] += 1;
    if (typeof row.days_remaining === 'number' && row.days_remaining >= 0) {
      if (row.days_remaining <= 30) dueCounts[30] += 1;
      if (row.days_remaining <= 60) dueCounts[60] += 1;
      if (row.days_remaining <= 90) dueCounts[90] += 1;
    }
  }

  const warningDays = calibrationRows[0]?.warning_days ?? 30;

  let maintenanceThisMonth = 0;
  for (const row of maintenanceRows) {
    if (typeof row.start_date !== 'string') continue;
    if (row.start_date.startsWith(monthKey)) maintenanceThisMonth += 1;
    const bucket = trendMonths.find((item) => row.start_date.startsWith(item.key));
    if (bucket) bucket.count += 1;
  }

  const categoryData = topWithOther(aggregate(assets, 'category_id', categoryName, 'Tanpa kategori'));
  const roomData = topWithOther(aggregate(assets, 'current_room_id', roomName, 'Belum ditempatkan'));

  const calibrationItems = calibrationRows.map((row) => ({
    id: row.asset_id,
    inventory_code: row.inventory_code,
    name: row.name,
    room: roomName.get(row.current_room_id) || '—',
    days_remaining: row.days_remaining,
    valid_until: row.valid_until,
    calibration_status: row.calibration_status,
    calibration_result: row.calibration_result,
  }));

  const attention = {
    dueSoon: calibrationItems
      .filter((item) => item.calibration_status === 'due_soon')
      .sort((a, b) => (a.days_remaining ?? 0) - (b.days_remaining ?? 0))
      .slice(0, 5),
    expired: calibrationItems
      .filter((item) => item.calibration_status === 'expired')
      .sort((a, b) => (a.days_remaining ?? 0) - (b.days_remaining ?? 0))
      .slice(0, 5),
    noData: calibrationItems
      .filter((item) => item.calibration_status === 'no_data')
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 5),
    majorDamage: assets
      .filter((asset) => asset.condition_status === 'major_damage')
      .slice(0, 5)
      .map((asset) => ({
        id: asset.id,
        inventory_code: asset.inventory_code,
        name: asset.name,
        room: roomName.get(asset.current_room_id) || '—',
      })),
  };

  return {
    today,
    monthKey,
    monthStart,
    monthEnd,
    warningDays,
    assetsTotal: assets.length,
    conditionCounts,
    calibrationRequired: calibrationRows.length,
    statusCounts,
    dueCounts,
    expiredCount: statusCounts.expired,
    maintenanceThisMonth,
    categoryData,
    roomData,
    trend: trendMonths,
    attention,
  };
}

/* ============================================================
 * Laporan (Step 9) — 14 jenis laporan, PRD 3.6
 * ============================================================ */

async function loadRefs(client) {
  const [categories, rooms] = await Promise.all([
    fetchAllPages(() => client.from('asset_categories').select('id, name').order('name')),
    fetchAllPages(() => client.from('rooms').select('id, name, building, floor').order('name')),
  ]);
  return {
    categories,
    rooms,
    categoryName: new Map(categories.map((item) => [item.id, item.name])),
    roomName: new Map(rooms.map((item) => [item.id, item.name])),
    roomBuilding: new Map(rooms.map((item) => [item.id, item.building || ''])),
  };
}

async function loadStatusMap(client) {
  const rows = await fetchAllPages(() => client.from('asset_calibration_status').select('*'));
  return new Map(rows.map((row) => [row.asset_id, row]));
}

const ASSET_REPORT_FIELDS =
  'id, inventory_code, kode_bmd, name, category_id, current_room_id, brand, model_type, serial_number, procurement_year, condition_status, usage_status, calibration_required, is_archived, notes';

async function loadReportAssets(client, filters, { applyUsage = true } = {}) {
  const includeArchived = Boolean(filters.includeArchived);
  return fetchAllPages(() => {
    let query = client.from('assets').select(ASSET_REPORT_FIELDS).order('inventory_code');
    if (!includeArchived) query = query.eq('is_archived', false);
    if (filters.categoryId) query = query.eq('category_id', filters.categoryId);
    if (filters.roomId) query = query.eq('current_room_id', filters.roomId);
    if (filters.condition) query = query.eq('condition_status', filters.condition);
    if (applyUsage && filters.usage) query = query.eq('usage_status', filters.usage);
    return query;
  });
}

function countCondition(row, asset) {
  if (asset.condition_status === 'good') row.good += 1;
  else if (asset.condition_status === 'minor_damage') row.minor_damage += 1;
  else if (asset.condition_status === 'major_damage') row.major_damage += 1;
  else row.unknown += 1;
}

async function reportInventoryAll(client, filters, refs) {
  const [assets, statusMap] = await Promise.all([loadReportAssets(client, filters), loadStatusMap(client)]);
  const entries = assets.map((asset) => {
    const status = statusMap.get(asset.id);
    const meta = status ? calibrationCountdownMeta(status) : null;
    return {
      statusValue: status ? meta.status : 'not_required',
      row: {
        inventory_code: asset.inventory_code,
        kode_bmd: asset.kode_bmd || '—',
        name: asset.name,
        category: refs.categoryName.get(asset.category_id) || '—',
        brand: asset.brand || '—',
        model_type: asset.model_type || '—',
        serial_number: asset.serial_number || '—',
        room: refs.roomName.get(asset.current_room_id) || UNPLACED_LABEL,
        condition: optionLabel(CONDITION_OPTIONS, asset.condition_status),
        usage: optionLabel(USAGE_OPTIONS, asset.usage_status),
        calibration_required: asset.calibration_required ? 'Ya' : 'Tidak',
        calibration_status: status ? meta.label : 'Tidak wajib',
        procurement_year: asset.procurement_year ?? null,
      },
    };
  });
  const filtered = filters.calibrationStatus
    ? entries.filter((entry) => entry.statusValue === filters.calibrationStatus)
    : entries;
  return filtered
    .map((entry) => entry.row)
    .sort(
      (a, b) =>
        comparePlacement(a.room, b.room) ||
        compareText(a.name, b.name) ||
        compareText(a.inventory_code, b.inventory_code)
    );
}

async function reportInventoryByCategory(client, filters, refs) {
  const assets = await loadReportAssets(client, filters);
  const groups = new Map();

  for (const asset of assets) {
    const key = asset.category_id && refs.categoryName.has(asset.category_id) ? asset.category_id : '__none__';
    if (!groups.has(key)) {
      groups.set(key, {
        category: key === '__none__' ? 'Tanpa kategori' : refs.categoryName.get(key),
        total: 0,
        good: 0,
        minor_damage: 0,
        major_damage: 0,
        unknown: 0,
      });
    }
    const group = groups.get(key);
    group.total += 1;
    countCondition(group, asset);
  }

  return [...groups.values()].sort(
    (a, b) => b.total - a.total || comparePlacement(a.category, b.category)
  );
}

async function reportInventoryByRoom(client, filters, refs) {
  const assets = await loadReportAssets(client, filters);
  const groups = new Map();

  for (const asset of assets) {
    const key = asset.current_room_id && refs.roomName.has(asset.current_room_id) ? asset.current_room_id : '__none__';
    if (!groups.has(key)) {
      groups.set(key, {
        room: key === '__none__' ? 'Belum ditempatkan' : refs.roomName.get(key),
        building: key === '__none__' ? '—' : refs.roomBuilding.get(key) || '—',
        total: 0,
        good: 0,
        minor_damage: 0,
        major_damage: 0,
        unknown: 0,
      });
    }
    const group = groups.get(key);
    group.total += 1;
    countCondition(group, asset);
  }

  return [...groups.values()].sort((a, b) => b.total - a.total || comparePlacement(a.room, b.room));
}

async function reportInventoryByCondition(client, filters, refs) {
  const assets = await loadReportAssets(client, filters);
  const sorted = [...assets].sort(
    (a, b) =>
      orderIndex(CONDITION_OPTIONS, a.condition_status) - orderIndex(CONDITION_OPTIONS, b.condition_status) ||
      comparePlacement(refs.roomName.get(a.current_room_id) || UNPLACED_LABEL, refs.roomName.get(b.current_room_id) || UNPLACED_LABEL) ||
      compareText(a.name, b.name) ||
      compareText(a.inventory_code, b.inventory_code)
  );
  return sorted.map((asset) => ({
    inventory_code: asset.inventory_code,
    kode_bmd: asset.kode_bmd || '—',
    name: asset.name,
    category: refs.categoryName.get(asset.category_id) || '—',
    room: refs.roomName.get(asset.current_room_id) || UNPLACED_LABEL,
    condition: optionLabel(CONDITION_OPTIONS, asset.condition_status),
    usage: optionLabel(USAGE_OPTIONS, asset.usage_status),
    calibration_required: asset.calibration_required ? 'Ya' : 'Tidak',
  }));
}

async function reportInactiveOrRepair(client, filters, refs) {
  let assets;
  if (filters.usage) {
    assets = await loadReportAssets(client, filters);
  } else {
    const all = await loadReportAssets(client, filters, { applyUsage: false });
    assets = all.filter((asset) => asset.usage_status === 'unused' || asset.usage_status === 'under_repair');
  }
  const sorted = [...assets].sort(
    (a, b) =>
      orderIndex(USAGE_OPTIONS, a.usage_status) - orderIndex(USAGE_OPTIONS, b.usage_status) ||
      comparePlacement(refs.roomName.get(a.current_room_id) || UNPLACED_LABEL, refs.roomName.get(b.current_room_id) || UNPLACED_LABEL) ||
      compareText(a.name, b.name) ||
      compareText(a.inventory_code, b.inventory_code)
  );
  return sorted.map((asset) => ({
    inventory_code: asset.inventory_code,
    name: asset.name,
    category: refs.categoryName.get(asset.category_id) || '—',
    room: refs.roomName.get(asset.current_room_id) || UNPLACED_LABEL,
    usage: optionLabel(USAGE_OPTIONS, asset.usage_status),
    condition: optionLabel(CONDITION_OPTIONS, asset.condition_status),
    notes: asset.notes || '—',
  }));
}

async function loadReportMaintenance(client, filters) {
  return fetchAllPages(() => {
    let query = client
      .from('maintenance_records')
      .select('*, asset:assets!inner(id, inventory_code, name, category_id, current_room_id)')
      .order('start_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (filters.dateFrom) query = query.gte('start_date', filters.dateFrom);
    if (filters.dateTo) query = query.lte('start_date', filters.dateTo);
    if (filters.type) query = query.eq('maintenance_type', filters.type);
    if (filters.categoryId) query = query.eq('asset.category_id', filters.categoryId);
    if (filters.roomId) query = query.eq('asset.current_room_id', filters.roomId);
    if (filters.assetId) query = query.eq('asset_id', filters.assetId);
    return query;
  });
}

function assetLabel(asset) {
  return asset ? `${asset.inventory_code} — ${asset.name}` : '—';
}

function sortMaintenanceRows(rows) {
  return [...rows].sort(
    (a, b) =>
      compareDateDesc(a.start_date, b.start_date) ||
      compareText(b.record_number, a.record_number)
  );
}

async function reportMaintenancePeriod(client, filters) {
  const rows = sortMaintenanceRows(await loadReportMaintenance(client, filters));
  return rows.map((row) => ({
    record_number: row.record_number,
    start_date: row.start_date,
    completion_date: row.completion_date,
    asset: assetLabel(row.asset),
    maintenance_type: optionLabel(MAINTENANCE_TYPE_OPTIONS, row.maintenance_type),
    technician_name: row.technician_name || '—',
    result_status: optionLabel(RESULT_STATUS_OPTIONS, row.result_status),
    condition_after: row.condition_after ? optionLabel(CONDITION_OPTIONS, row.condition_after) : '—',
    cost: row.cost === null || row.cost === undefined ? null : Number(row.cost),
  }));
}

async function reportMaintenancePerAsset(client, filters) {
  const rows = sortMaintenanceRows(await loadReportMaintenance(client, filters));
  return rows.map((row) => ({
    record_number: row.record_number,
    asset: assetLabel(row.asset),
    start_date: row.start_date,
    completion_date: row.completion_date,
    maintenance_type: optionLabel(MAINTENANCE_TYPE_OPTIONS, row.maintenance_type),
    action_taken: row.action_taken || '—',
    technician_name: row.technician_name || '—',
    result_status: optionLabel(RESULT_STATUS_OPTIONS, row.result_status),
  }));
}

async function reportMaintenanceRecap(client, filters) {
  const rows = await fetchAllPages(() => {
    let query = client.from('maintenance_records').select('maintenance_type, result_status, cost');
    if (filters.dateFrom) query = query.gte('start_date', filters.dateFrom);
    if (filters.dateTo) query = query.lte('start_date', filters.dateTo);
    if (filters.type) query = query.eq('maintenance_type', filters.type);
    return query;
  });

  const groups = new Map();
  for (const row of rows) {
    const key = row.maintenance_type;
    if (!groups.has(key)) {
      groups.set(key, {
        _key: key,
        maintenance_type: optionLabel(MAINTENANCE_TYPE_OPTIONS, key),
        completed: 0,
        follow_up: 0,
        waiting_parts: 0,
        third_party: 0,
        total: 0,
        total_cost: 0,
      });
    }
    const group = groups.get(key);
    group.total += 1;
    if (row.result_status === 'completed') group.completed += 1;
    else if (row.result_status === 'follow_up') group.follow_up += 1;
    else if (row.result_status === 'waiting_parts') group.waiting_parts += 1;
    else if (row.result_status === 'third_party') group.third_party += 1;
    group.total_cost += row.cost === null || row.cost === undefined ? 0 : Number(row.cost) || 0;
  }

  return [...groups.values()]
    .sort(
      (a, b) =>
        orderIndex(MAINTENANCE_TYPE_OPTIONS, a._key) - orderIndex(MAINTENANCE_TYPE_OPTIONS, b._key) ||
        compareText(a.maintenance_type, b.maintenance_type)
    )
    .map(({ _key, ...group }) => group);
}

async function reportCalibrationHistory(client, filters) {
  const [rows, statusMap] = await Promise.all([
    fetchAllPages(() => {
      let query = client
        .from('calibration_records')
        .select('*, asset:assets!inner(id, inventory_code, name, category_id, current_room_id)')
        .order('calibration_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (filters.dateFrom) query = query.gte('calibration_date', filters.dateFrom);
      if (filters.dateTo) query = query.lte('calibration_date', filters.dateTo);
      if (filters.categoryId) query = query.eq('asset.category_id', filters.categoryId);
      if (filters.roomId) query = query.eq('asset.current_room_id', filters.roomId);
      return query;
    }),
    loadStatusMap(client),
  ]);

  const filtered = filters.calibrationStatus
    ? rows.filter((row) => statusMap.get(row.asset_id)?.calibration_status === filters.calibrationStatus)
    : rows;

  const sorted = [...filtered].sort(
    (a, b) =>
      compareDateDesc(a.calibration_date, b.calibration_date) ||
      compareText(b.record_number, a.record_number)
  );

  return sorted.map((row) => ({
    record_number: row.record_number,
    calibration_date: row.calibration_date,
    asset: assetLabel(row.asset),
    provider_name: row.provider_name || '—',
    certificate_number: row.certificate_number || '—',
    result_status: optionLabel(CALIBRATION_RESULT_OPTIONS, row.result_status),
    valid_until: row.valid_until,
    calibration_status: CALIBRATION_STATUS_META[statusMap.get(row.asset_id)?.calibration_status]?.label || '—',
  }));
}

async function loadMandatoryReportRows(client, filters, statusList = null) {
  const rows = await fetchAllPages(() => {
    let query = client
      .from('asset_calibration_status')
      .select('*')
      .eq('calibration_required', true)
      .eq('is_archived', false);
    if (filters.calibrationStatus) query = query.eq('calibration_status', filters.calibrationStatus);
    if (filters.categoryId) query = query.eq('category_id', filters.categoryId);
    if (filters.roomId) query = query.eq('current_room_id', filters.roomId);
    if (statusList) query = query.in('calibration_status', statusList);
    return query;
  });

  const statusRank = (row) => {
    if (row.calibration_status === 'no_data' || row.days_remaining === null || row.days_remaining === undefined) {
      return 1;
    }
    return row.calibration_status === 'expired' ? 0 : 2;
  };
  rows.sort(
    (a, b) =>
      statusRank(a) - statusRank(b) ||
      (a.days_remaining ?? Number.MAX_SAFE_INTEGER) - (b.days_remaining ?? Number.MAX_SAFE_INTEGER) ||
      compareText(a.name, b.name) ||
      compareText(a.inventory_code, b.inventory_code)
  );
  return rows;
}

function mapMandatoryRow(row, refs) {
  return {
    inventory_code: row.inventory_code,
    name: row.name,
    category: refs.categoryName.get(row.category_id) || '—',
    room: refs.roomName.get(row.current_room_id) || 'Belum ditempatkan',
    calibration_result: row.calibration_result
      ? optionLabel(CALIBRATION_RESULT_OPTIONS, row.calibration_result)
      : '—',
    valid_until: row.valid_until,
    days_remaining: row.days_remaining ?? null,
    calibration_status: calibrationCountdownMeta(row).label,
  };
}

async function reportMutations(client, filters, { byRoom = false } = {}) {
  const rows = await fetchAllPages(() => {
    let query = client
      .from('mutations')
      .select(
        '*, asset:assets!inner(id, inventory_code, name, category_id, current_room_id), fromRoom:rooms!from_room_id(id, name), toRoom:rooms!to_room_id(id, name)'
      )
      .order('mutation_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (filters.dateFrom) query = query.gte('mutation_date', filters.dateFrom);
    if (filters.dateTo) query = query.lte('mutation_date', filters.dateTo);
    if (filters.mutationStatus) query = query.eq('status', filters.mutationStatus);
    if (byRoom) {
      if (filters.roomId) query = query.or(`from_room_id.eq.${filters.roomId},to_room_id.eq.${filters.roomId}`);
    } else {
      if (filters.categoryId) query = query.eq('asset.category_id', filters.categoryId);
      if (filters.roomId) query = query.eq('asset.current_room_id', filters.roomId);
    }
    return query;
  });

  const sorted = [...rows].sort(
    (a, b) =>
      compareDateDesc(a.mutation_date, b.mutation_date) ||
      compareText(b.mutation_number, a.mutation_number)
  );

  return sorted.map((row) => ({
    mutation_number: row.mutation_number,
    mutation_date: row.mutation_date,
    asset: assetLabel(row.asset),
    from_room: row.fromRoom?.name || '—',
    to_room: row.toRoom?.name || '—',
    handed_over_by: row.handed_over_by || '—',
    received_by: row.received_by || '—',
    reason: row.reason || '—',
    status: optionLabel(MUTATION_STATUS_OPTIONS, row.status),
  }));
}

export async function runReport(key, filters = {}) {
  const client = db();
  const refs = await loadRefs(client);

  switch (key) {
    case 'inventory_all':
      return reportInventoryAll(client, filters, refs);
    case 'inventory_by_category':
      return reportInventoryByCategory(client, filters, refs);
    case 'inventory_by_room':
      return reportInventoryByRoom(client, filters, refs);
    case 'inventory_by_condition':
      return reportInventoryByCondition(client, filters, refs);
    case 'inactive_or_repair':
      return reportInactiveOrRepair(client, filters, refs);
    case 'maintenance_period':
      return reportMaintenancePeriod(client, filters);
    case 'maintenance_per_asset':
      return reportMaintenancePerAsset(client, filters);
    case 'maintenance_recap':
      return reportMaintenanceRecap(client, filters);
    case 'calibration_history':
      return reportCalibrationHistory(client, filters);
    case 'mandatory_calibration': {
      const rows = await loadMandatoryReportRows(client, filters);
      return rows.map((row) => mapMandatoryRow(row, refs));
    }
    case 'calibration_due_soon': {
      const rows = await loadMandatoryReportRows(client, { ...filters, calibrationStatus: '' }, ['due_soon']);
      return rows.map((row) => mapMandatoryRow(row, refs));
    }
    case 'calibration_expired': {
      const rows = await loadMandatoryReportRows(client, { ...filters, calibrationStatus: '' }, ['expired', 'no_data']);
      return rows.map((row) => mapMandatoryRow(row, refs));
    }
    case 'mutation_period':
      return reportMutations(client, filters);
    case 'mutation_per_room':
      return reportMutations(client, filters, { byRoom: true });
    default:
      throw new Error('Jenis laporan tidak dikenal.');
  }
}
