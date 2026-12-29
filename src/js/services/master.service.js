import { supabase } from '../config/supabase.js';

function db() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  return supabase;
}

async function run(query) {
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

function insertRow(table, values) {
  return run(db().from(table).insert(values).select().single());
}

function updateRow(table, id, values) {
  return run(db().from(table).update(values).eq('id', id).select().single());
}

function deleteRow(table, id) {
  return run(db().from(table).delete().eq('id', id));
}

/* ---------- Kategori alat ---------- */

export function listCategories() {
  return run(db().from('asset_categories').select('*').order('name'));
}

export function createCategory(values) {
  return insertRow('asset_categories', { name: values.name, description: values.description });
}

export function updateCategory(id, values) {
  return updateRow('asset_categories', id, { name: values.name, description: values.description });
}

export function deleteCategory(id) {
  return deleteRow('asset_categories', id);
}

/* ---------- Ruangan ---------- */

export function listRooms() {
  return run(db().from('rooms').select('*').order('name'));
}

export function createRoom(values) {
  return insertRow('rooms', {
    name: values.name,
    building: values.building,
    floor: values.floor,
    description: values.description,
    is_active: Boolean(values.is_active),
  });
}

export function updateRoom(id, values) {
  return updateRow('rooms', id, {
    name: values.name,
    building: values.building,
    floor: values.floor,
    description: values.description,
    is_active: Boolean(values.is_active),
  });
}

export function deleteRoom(id) {
  return deleteRow('rooms', id);
}

/* ---------- Teknisi / petugas ---------- */

export function listTechnicians() {
  return run(db().from('technicians').select('*').order('name'));
}

export function createTechnician(values) {
  return insertRow('technicians', {
    name: values.name,
    description: values.description,
    is_active: Boolean(values.is_active),
  });
}

export function updateTechnician(id, values) {
  return updateRow('technicians', id, {
    name: values.name,
    description: values.description,
    is_active: Boolean(values.is_active),
  });
}

export function deleteTechnician(id) {
  return deleteRow('technicians', id);
}

/* ---------- Penyelenggara kalibrasi ---------- */

export function listCalibrationProviders() {
  return run(db().from('calibration_providers').select('*').order('name'));
}

export function createCalibrationProvider(values) {
  return insertRow('calibration_providers', {
    name: values.name,
    description: values.description,
    is_active: Boolean(values.is_active),
  });
}

export function updateCalibrationProvider(id, values) {
  return updateRow('calibration_providers', id, {
    name: values.name,
    description: values.description,
    is_active: Boolean(values.is_active),
  });
}

export function deleteCalibrationProvider(id) {
  return deleteRow('calibration_providers', id);
}

/* ---------- Pengaturan ---------- */

export async function getSettings() {
  const { data, error } = await db().from('settings').select('*').limit(1).maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveSettings(values) {
  const current = await getSettings();
  const payload = {
    institution_name: values.institution_name,
    institution_logo_path: values.institution_logo_path ?? null,
    calibration_warning_days: values.calibration_warning_days,
    timezone: values.timezone,
    date_format: values.date_format,
  };

  if (current?.id) {
    return run(db().from('settings').update(payload).eq('id', current.id).select().single());
  }

  return run(db().from('settings').insert({ ...payload, is_singleton: true }).select().single());
}
