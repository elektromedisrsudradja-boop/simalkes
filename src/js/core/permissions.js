import { getSession } from './auth.js';

/**
 * Mengembalikan sesi aktif, atau mengarahkan ke halaman login bila belum masuk.
 */
export async function requireSession() {
  let session = null;
  try {
    session = await getSession();
  } catch {
    session = null;
  }

  if (!session) {
    if (window.location.hash !== '#/login') {
      window.location.hash = '#/login';
    }
    return null;
  }

  return session;
}
