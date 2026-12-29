import { getSettings } from './master.service.js';
import { BUCKETS, getSignedUrl } from './storage.service.js';

export const SETTINGS_UPDATED_EVENT = 'simalkes:settings-updated';

let cached = null;

export function clearLogoCache() {
  cached = null;
}

export async function getInstitutionLogoUrl() {
  try {
    const settings = await getSettings();
    const path = settings?.institution_logo_path || null;
    if (!path) return null;
    if (cached && cached.path === path) return cached.url;
    const url = await getSignedUrl(BUCKETS.institution, path);
    cached = { path, url };
    return url;
  } catch {
    return null;
  }
}
