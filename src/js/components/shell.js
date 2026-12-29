import { el } from '../utils/dom.js';
import { signOut } from '../core/auth.js';
import { showToast } from './toast.js';
import { getInstitutionLogoUrl, SETTINGS_UPDATED_EVENT } from '../services/branding.service.js';

const COLLAPSE_KEY = 'simalkes.sidebar.collapsed';

export const NAV_ITEMS = [
  {
    path: '/dashboard',
    label: 'Dashboard',
    icon: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  },
  {
    path: '/inventaris',
    label: 'Inventaris',
    icon: '<path d="M21 8l-9-5-9 5 9 5 9-5z"/><path d="M3 8v8l9 5 9-5V8"/><path d="M12 13v8"/>',
  },
  {
    path: '/arsip',
    label: 'Arsip',
    icon: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9"/><path d="M10 13h4"/>',
  },
  {
    path: '/pemeliharaan',
    label: 'Pemeliharaan',
    icon: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18v3h3l6.3-6.3a4 4 0 0 0 5.4-5.4l-2.3 2.3-2-2 2.3-2.3z"/>',
  },
  {
    path: '/kalibrasi',
    label: 'Kalibrasi',
    icon: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9z"/><path d="M9 13l2 2 4-4"/>',
  },
  {
    path: '/wajib-kalibrasi',
    label: 'Wajib Kalibrasi',
    icon: '<path d="M12 3l10 18H2L12 3z"/><path d="M12 10v5"/><path d="M12 18h.01"/>',
  },
  {
    path: '/mutasi',
    label: 'Mutasi',
    icon: '<path d="M4 8h14"/><path d="M14 4l4 4-4 4"/><path d="M20 16H6"/><path d="M10 12l-4 4 4 4"/>',
  },
  {
    path: '/laporan',
    label: 'Laporan',
    icon: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 12h6"/><path d="M9 16h6"/>',
  },
  {
    path: '/pengaturan',
    label: 'Pengaturan',
    icon: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  },
];

function createIcon(markup) {
  return el('span', {
    class: 'nav-icon',
    'aria-hidden': 'true',
    html: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${markup}</svg>`,
  });
}

export function createShell({ session, navigate }) {
  const email = session?.user?.email ?? '';
  const initial = (email[0] || 'A').toUpperCase();

  const root = el('div', { class: 'app-shell' });
  if (localStorage.getItem(COLLAPSE_KEY) === '1') {
    root.classList.add('is-collapsed');
  }

  const overlay = el('div', { class: 'sidebar-overlay', hidden: true, onClick: () => closeDrawer() });

  const breadcrumbList = el('ol', { class: 'breadcrumb-list' });

  const accountDropdown = el('div', { class: 'account-dropdown', role: 'menu', hidden: true });
  const accountButton = el(
    'button',
    {
      type: 'button',
      class: 'account-button',
      'aria-haspopup': 'menu',
      'aria-expanded': 'false',
      onClick: (event) => {
        event.stopPropagation();
        toggleAccount();
      },
    },
    el('span', { class: 'account-avatar', 'aria-hidden': 'true' }, initial),
    el('span', { class: 'account-email' }, email)
  );

  function closeAccount() {
    accountDropdown.hidden = true;
    accountButton.setAttribute('aria-expanded', 'false');
  }

  function toggleAccount() {
    const willOpen = accountDropdown.hidden;
    accountDropdown.hidden = !willOpen;
    accountButton.setAttribute('aria-expanded', String(willOpen));
  }

  async function handleLogout() {
    closeAccount();
    try {
      await signOut();
    } catch {
      // Abaikan error jaringan saat keluar; sesi lokal tetap dibersihkan bila memungkinkan.
    }
    showToast('Anda sudah keluar.', { type: 'success' });
    navigate('/login', { replace: true });
  }

  accountDropdown.append(
    el(
      'div',
      { class: 'account-dropdown-head' },
      el('span', { class: 'account-dropdown-label' }, 'Masuk sebagai'),
      el('span', { class: 'account-dropdown-email' }, email)
    ),
    el(
      'a',
      { class: 'account-item', href: '#/pengaturan', role: 'menuitem', onClick: closeAccount },
      'Pengaturan'
    ),
    el(
      'button',
      { type: 'button', class: 'account-item account-item-danger', role: 'menuitem', onClick: handleLogout },
      'Keluar'
    )
  );

  const searchInput = el('input', {
    type: 'search',
    class: 'header-search',
    placeholder: 'Cari alat...',
    'aria-label': 'Cari alat',
  });
  searchInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const keyword = searchInput.value.trim();
    navigate(keyword ? `/inventaris?q=${encodeURIComponent(keyword)}` : '/inventaris');
  });

  function openDrawer() {
    root.classList.add('drawer-open');
    overlay.hidden = false;
  }

  function closeDrawer() {
    root.classList.remove('drawer-open');
    overlay.hidden = true;
  }

  function toggleCollapse() {
    const collapsed = root.classList.toggle('is-collapsed');
    localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
  }

  const collapseButton = el(
    'button',
    {
      type: 'button',
      class: 'sidebar-collapse',
      'aria-label': 'Ciutkan atau lebarkan sidebar',
      title: 'Ciutkan atau lebarkan sidebar',
      onClick: toggleCollapse,
    },
    el('span', { class: 'sidebar-collapse-icon', 'aria-hidden': 'true' }, '«'),
    el('span', { class: 'sidebar-collapse-label' }, 'Ciutkan menu')
  );

  const navLinks = NAV_ITEMS.map((item) =>
    el(
      'a',
      { class: 'nav-item', href: `#${item.path}`, dataset: { path: item.path }, title: item.label },
      createIcon(item.icon),
      el('span', { class: 'nav-label' }, item.label)
    )
  );

  const content = el('main', { class: 'app-content', id: 'main-content', tabindex: '-1' });

  const brandLogo = el('img', { class: 'brand-logo', alt: 'Logo institusi', hidden: true });
  const brandMark = el('span', { class: 'brand-mark', 'aria-hidden': 'true' }, '+');

  async function refreshBrandLogo() {
    const url = await getInstitutionLogoUrl();
    if (url) {
      brandLogo.src = url;
      brandLogo.hidden = false;
      brandMark.hidden = true;
    } else {
      brandLogo.hidden = true;
      brandLogo.removeAttribute('src');
      brandMark.hidden = false;
    }
  }

  refreshBrandLogo();
  window.addEventListener(SETTINGS_UPDATED_EVENT, refreshBrandLogo);

  root.append(
    el(
      'aside',
      { class: 'sidebar', id: 'sidebar', 'aria-label': 'Navigasi utama' },
      el(
        'div',
        { class: 'sidebar-header' },
        el(
          'a',
          { class: 'brand', href: '#/dashboard' },
          brandMark,
          brandLogo,
          el('span', { class: 'brand-name' }, 'SIM-ALKES')
        ),
        el(
          'button',
          { type: 'button', class: 'icon-button sidebar-close', 'aria-label': 'Tutup menu navigasi', onClick: closeDrawer },
          '×'
        )
      ),
      el('nav', { class: 'sidebar-nav', 'aria-label': 'Menu utama' }, navLinks),
      el('div', { class: 'sidebar-footer' }, collapseButton)
    ),
    overlay,
    el(
      'div',
      { class: 'app-body' },
      el(
        'header',
        { class: 'app-header' },
        el(
          'button',
          { type: 'button', class: 'icon-button menu-button', 'aria-label': 'Buka menu navigasi', onClick: openDrawer },
          '☰'
        ),
        el('nav', { class: 'breadcrumb', 'aria-label': 'Lokasi halaman' }, breadcrumbList),
        el('div', { class: 'header-actions' }, searchInput, el('div', { class: 'account-menu' }, accountButton, accountDropdown))
      ),
      content
    )
  );

  function onDocumentClick(event) {
    if (!accountDropdown.hidden && !accountDropdown.contains(event.target) && !accountButton.contains(event.target)) {
      closeAccount();
    }
  }
  document.addEventListener('click', onDocumentClick);

  function setActive(path) {
    for (const link of navLinks) {
      const active = link.dataset.path === path;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
  }

  function setBreadcrumb(items) {
    const list = items?.length ? items : ['SIM-ALKES'];
    breadcrumbList.replaceChildren(
      ...list.map((label, index) => {
        const isLast = index === list.length - 1;
        return el(
          'li',
          { class: isLast ? 'breadcrumb-current' : '', 'aria-current': isLast ? 'page' : null },
          label
        );
      })
    );
  }

  function setContent(node) {
    content.replaceChildren(node);
    window.scrollTo(0, 0);
    content.focus({ preventScroll: true });
  }

  function destroy() {
    document.removeEventListener('click', onDocumentClick);
    window.removeEventListener(SETTINGS_UPDATED_EVENT, refreshBrandLogo);
  }

  return { root, setActive, setBreadcrumb, setContent, closeDrawer, destroy };
}
