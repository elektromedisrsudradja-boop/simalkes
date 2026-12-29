import { supabase, isSupabaseConfigured } from '../config/supabase.js';

function getClient() {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Supabase belum dikonfigurasi. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY di file .env.'
    );
  }
  return supabase;
}

function mapAuthError(error) {
  const message = error?.message || 'Terjadi kesalahan. Coba lagi.';
  const code = error?.code || '';

  if (code === 'invalid_credentials' || /invalid login credentials/i.test(message)) {
    return 'Email atau password salah.';
  }
  if (code === 'email_not_confirmed' || /email not confirmed/i.test(message)) {
    return 'Email belum diverifikasi. Cek kotak masuk email Anda.';
  }
  if (code === 'over_email_send_rate_limit' || /rate limit/i.test(message)) {
    return 'Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.';
  }
  if (code === 'weak_password' || /password should be/i.test(message)) {
    return 'Password terlalu lemah. Gunakan minimal 8 karakter.';
  }
  if (/failed to fetch|network/i.test(message)) {
    return 'Tidak dapat terhubung ke server. Periksa koneksi internet.';
  }
  return message;
}

export async function getSession() {
  if (!isSupabaseConfigured || !supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export async function signIn(email, password) {
  const { data, error } = await getClient().auth.signInWithPassword({ email, password });
  if (error) throw new Error(mapAuthError(error));
  return data.session;
}

export async function signOut() {
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.auth.signOut();
}

export async function sendPasswordReset(email) {
  const redirectTo = `${window.location.origin}${window.location.pathname}`;
  const { error } = await getClient().auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw new Error(mapAuthError(error));
}

export async function updatePassword(password) {
  const { error } = await getClient().auth.updateUser({ password });
  if (error) throw new Error(mapAuthError(error));
}

export function onAuthStateChange(callback) {
  if (!isSupabaseConfigured || !supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((event, session) => callback(event, session));
  return () => data.subscription.unsubscribe();
}
