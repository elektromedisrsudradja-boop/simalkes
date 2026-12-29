import { isSupabaseConfigured } from './config/supabase.js';
import { getSession, onAuthStateChange } from './core/auth.js';
import { requireSession } from './core/permissions.js';
import { createRouter } from './core/router.js';
import { createShell } from './components/shell.js';
import { el } from './utils/dom.js';
import { renderLogin } from './modules/auth/login.page.js';
import { renderResetPassword } from './modules/auth/reset-password.page.js';
import { renderDashboard } from './modules/dashboard/dashboard.page.js';
import { renderInventory } from './modules/inventory/inventory.page.js';
import { renderArchivedAssets } from './modules/inventory/archived.page.js';
import { renderAssetForm } from './modules/inventory/asset-form.page.js';
import { renderAssetDetail } from './modules/inventory/asset-detail.page.js';
import { renderInventoryImport } from './modules/inventory/inventory-import.page.js';
import { renderMaintenance } from './modules/maintenance/maintenance.page.js';
import { renderMaintenanceForm } from './modules/maintenance/maintenance-form.page.js';
import { renderMaintenanceDetail } from './modules/maintenance/maintenance-detail.page.js';
import { renderCalibration } from './modules/calibration/calibration.page.js';
import { renderCalibrationForm } from './modules/calibration/calibration-form.page.js';
import { renderCalibrationDetail } from './modules/calibration/calibration-detail.page.js';
import { renderCalibrationImport } from './modules/calibration/calibration-import.page.js';
import { renderMandatoryCalibration } from './modules/calibration/mandatory.page.js';
import { renderMutations } from './modules/mutations/mutations.page.js';
import { renderMutationForm } from './modules/mutations/mutation-form.page.js';
import { renderMutationDetail } from './modules/mutations/mutation-detail.page.js';
import { renderReports } from './modules/reports/reports.page.js';
import { renderSettings } from './modules/settings/settings.page.js';

const app = document.getElementById('app');

const routes = [
  { path: '/login', public: true, title: 'Masuk', render: renderLogin },
  { path: '/reset-password', public: true, title: 'Atur Ulang Password', render: renderResetPassword },
  { path: '/dashboard', title: 'Dashboard', breadcrumb: ['Dashboard'], render: renderDashboard },
  { path: '/inventaris', title: 'Inventaris', breadcrumb: ['Inventaris'], render: renderInventory },
  { path: '/arsip', title: 'Arsip Inventaris', breadcrumb: ['Arsip'], render: renderArchivedAssets },
  {
    path: '/inventaris/baru',
    title: 'Tambah Alat',
    breadcrumb: ['Inventaris', 'Tambah Alat'],
    navPath: '/inventaris',
    render: renderAssetForm,
  },
  {
    path: '/inventaris/import',
    title: 'Import Inventaris',
    breadcrumb: ['Inventaris', 'Import'],
    navPath: '/inventaris',
    render: renderInventoryImport,
  },
  {
    path: '/inventaris/:id/ubah',
    title: 'Ubah Alat',
    breadcrumb: ['Inventaris', 'Ubah Alat'],
    navPath: '/inventaris',
    render: renderAssetForm,
  },
  {
    path: '/inventaris/:id',
    title: 'Detail Alat',
    breadcrumb: ['Inventaris', 'Detail Alat'],
    navPath: '/inventaris',
    render: renderAssetDetail,
  },
  { path: '/pemeliharaan', title: 'Pemeliharaan', breadcrumb: ['Pemeliharaan'], render: renderMaintenance },
  {
    path: '/pemeliharaan/baru',
    title: 'Catat Pemeliharaan',
    breadcrumb: ['Pemeliharaan', 'Catat Pemeliharaan'],
    navPath: '/pemeliharaan',
    render: renderMaintenanceForm,
  },
  {
    path: '/pemeliharaan/:id/ubah',
    title: 'Ubah Pemeliharaan',
    breadcrumb: ['Pemeliharaan', 'Ubah Catatan'],
    navPath: '/pemeliharaan',
    render: renderMaintenanceForm,
  },
  {
    path: '/pemeliharaan/:id',
    title: 'Detail Pemeliharaan',
    breadcrumb: ['Pemeliharaan', 'Detail Catatan'],
    navPath: '/pemeliharaan',
    render: renderMaintenanceDetail,
  },
  { path: '/kalibrasi', title: 'Kalibrasi', breadcrumb: ['Kalibrasi'], render: renderCalibration },
  {
    path: '/kalibrasi/baru',
    title: 'Catat Kalibrasi',
    breadcrumb: ['Kalibrasi', 'Catat Kalibrasi'],
    navPath: '/kalibrasi',
    render: renderCalibrationForm,
  },
  {
    path: '/kalibrasi/import',
    title: 'Import Kalibrasi',
    breadcrumb: ['Kalibrasi', 'Import'],
    navPath: '/kalibrasi',
    render: renderCalibrationImport,
  },
  {
    path: '/kalibrasi/:id/ubah',
    title: 'Ubah Kalibrasi',
    breadcrumb: ['Kalibrasi', 'Ubah Catatan'],
    navPath: '/kalibrasi',
    render: renderCalibrationForm,
  },
  {
    path: '/kalibrasi/:id',
    title: 'Detail Kalibrasi',
    breadcrumb: ['Kalibrasi', 'Detail Catatan'],
    navPath: '/kalibrasi',
    render: renderCalibrationDetail,
  },
  {
    path: '/wajib-kalibrasi',
    title: 'Wajib Kalibrasi',
    breadcrumb: ['Wajib Kalibrasi'],
    render: renderMandatoryCalibration,
  },
  { path: '/mutasi', title: 'Mutasi', breadcrumb: ['Mutasi'], render: renderMutations },
  {
    path: '/mutasi/baru',
    title: 'Catat Mutasi',
    breadcrumb: ['Mutasi', 'Catat Mutasi'],
    navPath: '/mutasi',
    render: renderMutationForm,
  },
  {
    path: '/mutasi/:id',
    title: 'Detail Mutasi',
    breadcrumb: ['Mutasi', 'Detail Mutasi'],
    navPath: '/mutasi',
    render: renderMutationDetail,
  },
  { path: '/laporan', title: 'Laporan', breadcrumb: ['Laporan'], render: renderReports },
  { path: '/pengaturan', title: 'Pengaturan', breadcrumb: ['Pengaturan'], render: renderSettings },
];

let shell = null;

function renderConfigWarning() {
  document.title = 'SIM-ALKES';
  app.replaceChildren(
    el(
      'div',
      { class: 'auth-page' },
      el(
        'div',
        { class: 'auth-card' },
        el(
          'div',
          { class: 'auth-brand' },
          el('span', { class: 'brand-mark', 'aria-hidden': 'true' }, '+'),
          el(
            'div',
            {},
            el('h1', { class: 'auth-title' }, 'SIM-ALKES'),
            el('p', { class: 'auth-subtitle' }, 'Konfigurasi Supabase belum diisi.')
          )
        ),
        el(
          'div',
          { class: 'auth-panel' },
          el(
            'div',
            { class: 'alert alert-warning' },
            el('p', {}, 'Salin file .env.example menjadi .env, lalu isi VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY.'),
            el('p', {}, 'Setelah itu jalankan ulang npm run dev.')
          )
        )
      )
    )
  );
}

async function handleRoute({ route, path, query, params, isStale, navigate }) {
  if (!isSupabaseConfigured) {
    renderConfigWarning();
    return;
  }

  let session = null;
  if (route.public) {
    try {
      session = await getSession();
    } catch {
      session = null;
    }
  } else {
    session = await requireSession();
  }
  if (isStale()) return;

  if (!session && !route.public) return;
  if (session && path === '/login') {
    navigate('/dashboard', { replace: true });
    return;
  }

  document.title = `${route.title} — SIM-ALKES`;
  const ctx = { navigate, query, session, params };

  if (route.public) {
    if (shell) {
      shell.destroy();
      shell = null;
    }
    app.replaceChildren(route.render(ctx));
    return;
  }

  if (!shell) shell = createShell({ session, navigate });
  if (!shell.root.isConnected) app.replaceChildren(shell.root);

  shell.closeDrawer();
  shell.setActive(route.navPath ?? path);
  shell.setBreadcrumb(route.breadcrumb ?? [route.title]);

  const node = await route.render(ctx);
  if (isStale()) return;
  shell.setContent(node);
}

const router = createRouter({ routes, fallbackPath: '/dashboard', onRoute: handleRoute });

onAuthStateChange((event) => {
  if (event === 'PASSWORD_RECOVERY') {
    router.navigate('/reset-password', { replace: true });
  } else if (event === 'SIGNED_OUT' && shell) {
    shell.destroy();
    shell = null;
    router.navigate('/login', { replace: true });
  }
});

router.start();
