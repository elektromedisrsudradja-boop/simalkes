import { el } from '../../utils/dom.js';
import { createPageHeader } from '../../components/page-placeholder.js';
import { createBadge } from '../../components/badge.js';
import { createMasterPanel } from './master-panel.js';
import { createInstitutionPanel } from './institution-panel.js';
import { createBackupPanel } from './backup-panel.js';
import * as master from '../../services/master.service.js';

function activeBadge(row) {
  return row.is_active ? createBadge('Aktif', 'success') : createBadge('Nonaktif', 'neutral');
}

const TABS = [
  {
    id: 'institusi',
    label: 'Profil Institusi',
    create: () => createInstitutionPanel(),
  },
  {
    id: 'kategori',
    label: 'Nama Alat',
    create: () =>
      createMasterPanel({
        title: 'Nama alat',
        description: 'Daftar master nama alat untuk pilihan otomatis di form inventaris, filter, dan laporan.',
        addLabel: 'Tambah nama alat',
        emptyTitle: 'Belum ada nama alat',
        emptyDescription: 'Tambahkan nama alat agar dapat dipilih di form Tambah Alat.',
        fields: [
          { name: 'name', label: 'Nama alat', required: true, placeholder: 'Contoh: Tensimeter Digital' },
          { name: 'description', label: 'Deskripsi', type: 'textarea' },
        ],
        columns: [
          { key: 'name', label: 'Nama alat' },
          { key: 'description', label: 'Deskripsi' },
        ],
        list: master.listCategories,
        create: master.createCategory,
        update: master.updateCategory,
        remove: master.deleteCategory,
        toForm: (row) => ({ name: row.name, description: row.description }),
        confirmMessage: (row) =>
          `Nama alat "${row.name}" akan dihapus. Nama alat yang masih dipakai inventaris tidak dapat dihapus.`,
      }),
  },
  {
    id: 'ruangan',
    label: 'Ruangan',
    create: () =>
      createMasterPanel({
        title: 'Ruangan',
        description: 'Lokasi atau ruangan tempat alat ditempatkan.',
        addLabel: 'Tambah ruangan',
        emptyTitle: 'Belum ada ruangan',
        emptyDescription: 'Tambahkan ruangan agar alat dapat ditempatkan.',
        defaults: { is_active: true },
        fields: [
          { name: 'name', label: 'Nama ruangan', required: true, placeholder: 'Contoh: Poli Umum' },
          { name: 'building', label: 'Gedung', placeholder: 'Contoh: Gedung A' },
          { name: 'floor', label: 'Lantai', placeholder: 'Contoh: Lantai 1' },
          { name: 'description', label: 'Deskripsi', type: 'textarea' },
          { name: 'is_active', label: 'Ruangan aktif', type: 'checkbox' },
        ],
        columns: [
          { key: 'name', label: 'Nama ruangan' },
          { key: 'building', label: 'Gedung' },
          { key: 'floor', label: 'Lantai' },
          { label: 'Status', render: activeBadge },
        ],
        list: master.listRooms,
        create: master.createRoom,
        update: master.updateRoom,
        remove: master.deleteRoom,
        toForm: (row) => ({
          name: row.name,
          building: row.building,
          floor: row.floor,
          description: row.description,
          is_active: row.is_active,
        }),
        confirmMessage: (row) =>
          `Ruangan "${row.name}" akan dihapus. Ruangan yang masih dipakai alat atau riwayat mutasi tidak dapat dihapus; nonaktifkan saja bila tidak dipakai.`,
      }),
  },
  {
    id: 'teknisi',
    label: 'Teknisi',
    create: () =>
      createMasterPanel({
        title: 'Teknisi / petugas',
        description: 'Daftar nama teknisi atau petugas untuk catatan pemeliharaan.',
        addLabel: 'Tambah teknisi',
        emptyTitle: 'Belum ada teknisi',
        emptyDescription: 'Tambahkan nama teknisi atau petugas bila diperlukan.',
        defaults: { is_active: true },
        fields: [
          { name: 'name', label: 'Nama teknisi atau petugas', required: true, placeholder: 'Nama lengkap' },
          { name: 'description', label: 'Keterangan', type: 'textarea', placeholder: 'Contoh: Elektromedis' },
          { name: 'is_active', label: 'Masih aktif', type: 'checkbox' },
        ],
        columns: [
          { key: 'name', label: 'Nama' },
          { key: 'description', label: 'Keterangan' },
          { label: 'Status', render: activeBadge },
        ],
        list: master.listTechnicians,
        create: master.createTechnician,
        update: master.updateTechnician,
        remove: master.deleteTechnician,
        toForm: (row) => ({ name: row.name, description: row.description, is_active: row.is_active }),
      }),
  },
  {
    id: 'penyelenggara',
    label: 'Penyelenggara Kalibrasi',
    create: () =>
      createMasterPanel({
        title: 'Penyelenggara kalibrasi',
        description: 'Daftar penyelenggara kalibrasi (opsional).',
        addLabel: 'Tambah penyelenggara',
        emptyTitle: 'Belum ada penyelenggara kalibrasi',
        emptyDescription: 'Tambahkan penyelenggara kalibrasi bila diperlukan.',
        defaults: { is_active: true },
        fields: [
          { name: 'name', label: 'Nama penyelenggara', required: true, placeholder: 'Nama instansi atau vendor' },
          { name: 'description', label: 'Keterangan', type: 'textarea' },
          { name: 'is_active', label: 'Masih aktif', type: 'checkbox' },
        ],
        columns: [
          { key: 'name', label: 'Nama' },
          { key: 'description', label: 'Keterangan' },
          { label: 'Status', render: activeBadge },
        ],
        list: master.listCalibrationProviders,
        create: master.createCalibrationProvider,
        update: master.updateCalibrationProvider,
        remove: master.deleteCalibrationProvider,
        toForm: (row) => ({ name: row.name, description: row.description, is_active: row.is_active }),
      }),
  },
  {
    id: 'backup',
    label: 'Backup',
    create: () => ({ node: createBackupPanel() }),
  },
];

export function renderSettings() {
  const panelHost = el('div', { class: 'tab-panel' });
  const tabButtons = [];
  let activeId = null;

  async function activate(id) {
    const tab = TABS.find((item) => item.id === id) || TABS[0];
    activeId = tab.id;

    for (const button of tabButtons) {
      const active = button.dataset.tab === tab.id;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
    }

    const panel = tab.create();
    panelHost.replaceChildren(panel.node);
    if (typeof panel.load === 'function') await panel.load();
  }

  const tabList = el(
    'div',
    { class: 'tabs', role: 'tablist', 'aria-label': 'Bagian pengaturan' },
    TABS.map((tab) => {
      const button = el(
        'button',
        {
          type: 'button',
          class: 'tab',
          role: 'tab',
          dataset: { tab: tab.id },
          'aria-selected': 'false',
          onClick: () => activate(tab.id),
        },
        tab.label
      );
      tabButtons.push(button);
      return button;
    })
  );

  tabList.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const index = TABS.findIndex((item) => item.id === activeId);
    const step = event.key === 'ArrowRight' ? 1 : TABS.length - 1;
    const next = TABS[(index + step) % TABS.length];
    activate(next.id).then(() => {
      tabButtons.find((button) => button.dataset.tab === next.id)?.focus();
    });
  });

  activate(TABS[0].id);

  return el(
    'section',
    { class: 'page' },
    createPageHeader({
      title: 'Pengaturan',
      description: 'Profil institusi, master data, dan preferensi aplikasi.',
    }),
    tabList,
    panelHost
  );
}
