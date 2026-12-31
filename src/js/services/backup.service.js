import { supabase } from '../config/supabase.js';

export const BACKUP_TABLES = [
  {
    name: 'settings',
    label: 'Pengaturan',
    columns: [
      'id',
      'is_singleton',
      'institution_name',
      'institution_logo_path',
      'calibration_warning_days',
      'timezone',
      'date_format',
      'updated_at',
    ],
  },
  { name: 'asset_categories', label: 'Nama alat', columns: ['id', 'name', 'description', 'created_at'] },
  {
    name: 'rooms',
    label: 'Ruangan',
    columns: ['id', 'name', 'building', 'floor', 'description', 'is_active', 'created_at'],
  },
  {
    name: 'technicians',
    label: 'Teknisi',
    columns: ['id', 'name', 'description', 'is_active', 'created_at'],
  },
  {
    name: 'calibration_providers',
    label: 'Penyelenggara kalibrasi',
    columns: ['id', 'name', 'description', 'is_active', 'created_at'],
  },
  {
    name: 'assets',
    label: 'Inventaris',
    columns: [
      'id',
      'inventory_code',
      'kode_bmd',
      'name',
      'category_id',
      'brand',
      'model_type',
      'serial_number',
      'procurement_year',
      'procurement_date',
      'procurement_source',
      'procurement_value',
      'current_room_id',
      'condition_status',
      'usage_status',
      'calibration_required',
      'calibration_interval_months',
      'initial_calibration_date',
      'manufacturer',
      'specification',
      'notes',
      'photo_path',
      'is_archived',
      'created_at',
      'updated_at',
    ],
  },
  {
    name: 'maintenance_records',
    label: 'Pemeliharaan',
    columns: [
      'id',
      'record_number',
      'asset_id',
      'maintenance_type',
      'start_date',
      'completion_date',
      'problem_description',
      'inspection_result',
      'action_taken',
      'technician_name',
      'parts_used',
      'cost',
      'result_status',
      'condition_after',
      'attachment_path',
      'notes',
      'created_at',
      'updated_at',
    ],
  },
  {
    name: 'calibration_records',
    label: 'Kalibrasi',
    columns: [
      'id',
      'record_number',
      'asset_id',
      'calibration_date',
      'provider_name',
      'certificate_number',
      'result_status',
      'valid_until',
      'certificate_path',
      'notes',
      'created_at',
      'updated_at',
    ],
  },
  {
    name: 'mutations',
    label: 'Mutasi',
    columns: [
      'id',
      'mutation_number',
      'asset_id',
      'mutation_date',
      'from_room_id',
      'to_room_id',
      'handed_over_by',
      'received_by',
      'technician_name',
      'asset_officer',
      'reason',
      'notes',
      'document_path',
      'status',
      'cancelled_reason',
      'created_at',
    ],
  },
  {
    name: 'audit_logs',
    label: 'Audit log',
    columns: ['id', 'user_id', 'action', 'table_name', 'record_id', 'description', 'created_at'],
  },
];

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

export async function fetchBackupTable(name) {
  const def = BACKUP_TABLES.find((table) => table.name === name);
  if (!def) throw new Error('Tabel backup tidak dikenal.');
  return fetchAllPages(() => db().from(name).select('*'));
}

export async function buildBackup() {
  const tables = {};
  const counts = {};

  for (const table of BACKUP_TABLES) {
    const rows = await fetchBackupTable(table.name);
    tables[table.name] = rows;
    counts[table.name] = rows.length;
  }

  return {
    meta: {
      app: 'SIM-ALKES',
      format_version: 1,
      exported_at: new Date().toISOString(),
      counts,
      notes:
        'Backup memuat ID dan relasi antartabel. File lampiran di Storage (foto alat, sertifikat, lampiran pemeliharaan, berita acara mutasi, logo institusi) tidak termasuk dan perlu diunduh terpisah.',
    },
    tables,
  };
}

/* ---------- Hapus seluruh data ---------- */

// Bucket data. Logo institusi di institution-assets tetap disimpan.
const DATA_BUCKETS = [
  'asset-photos',
  'calibration-certificates',
  'maintenance-attachments',
  'mutation-documents',
];

async function listBucketFiles(bucket, prefix = '') {
  const files = [];
  const { data, error } = await db().storage.from(bucket).list(prefix, { limit: 1000 });
  if (error) throw error;
  for (const item of data || []) {
    const path = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.id === null || item.id === undefined) {
      files.push(...(await listBucketFiles(bucket, path)));
    } else {
      files.push(path);
    }
  }
  return files;
}

export async function deleteAllData({ onProgress } = {}) {
  const client = db();

  onProgress?.('Menghapus seluruh data di database...');
  const { error: rpcError } = await client.rpc('reset_all_data');
  if (rpcError) {
    if (rpcError.code === 'PGRST202' || /reset_all_data/i.test(rpcError.message || '')) {
      throw new Error('Fungsi reset_all_data belum ada di database. Jalankan file supabase/migrations/006_reset_all_data.sql di SQL Editor Supabase.');
    }
    throw rpcError;
  }

  for (const bucket of DATA_BUCKETS) {
    onProgress?.(`Menghapus file ${bucket}...`);
    let paths = [];
    try {
      paths = await listBucketFiles(bucket);
    } catch {
      // Lewati bucket yang belum bisa dibaca; data tabel tetap sudah terhapus.
      continue;
    }
    for (let i = 0; i < paths.length; i += 100) {
      const chunk = paths.slice(i, i + 100);
      const { error } = await client.storage.from(bucket).remove(chunk);
      if (error) throw error;
    }
  }

  onProgress?.('Selesai.');
}
