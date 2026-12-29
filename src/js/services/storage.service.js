import { supabase } from '../config/supabase.js';

export const BUCKETS = {
  institution: 'institution-assets',
  assetPhotos: 'asset-photos',
  calibrationCertificates: 'calibration-certificates',
  maintenanceAttachments: 'maintenance-attachments',
  mutationDocuments: 'mutation-documents',
};

export const MAX_FILE_BYTES = 10 * 1024 * 1024;

function storage() {
  if (!supabase) throw new Error('Supabase belum dikonfigurasi.');
  return supabase.storage;
}

export async function uploadFile(bucket, path, file, { upsert = false } = {}) {
  const { data, error } = await storage()
    .from(bucket)
    .upload(path, file, { upsert, contentType: file.type });
  if (error) throw error;
  return data.path;
}

export async function getSignedUrl(bucket, path, expiresIn = 3600) {
  const { data, error } = await storage().from(bucket).createSignedUrl(path, expiresIn);
  if (error) throw error;
  return data.signedUrl;
}

export async function removeFile(bucket, path) {
  const { error } = await storage().from(bucket).remove([path]);
  if (error) throw error;
}
