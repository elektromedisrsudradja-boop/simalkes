export function parseHash(hash) {
  const raw = (hash || '').replace(/^#/, '');

  // Tautan reset password dari Supabase membawa token di hash.
  if (raw.includes('type=recovery') || raw.includes('access_token=')) {
    return { path: '/reset-password', query: {} };
  }

  const normalized = raw || '/dashboard';
  const [pathPart, queryString = ''] = normalized.split('?');
  let path = pathPart || '/dashboard';
  if (!path.startsWith('/')) path = `/${path}`;
  if (path.length > 1 && path.endsWith('/')) path = path.slice(0, -1);

  return { path, query: Object.fromEntries(new URLSearchParams(queryString)) };
}

function matchRoute(routes, path) {
  for (const route of routes) {
    if (route.path === path) return { route, params: {} };
    if (!route.path.includes(':')) continue;

    const routeParts = route.path.split('/');
    const pathParts = path.split('/');
    if (routeParts.length !== pathParts.length) continue;

    const params = {};
    let matched = true;
    for (let i = 0; i < routeParts.length; i += 1) {
      if (routeParts[i].startsWith(':')) {
        params[routeParts[i].slice(1)] = decodeURIComponent(pathParts[i]);
      } else if (routeParts[i] !== pathParts[i]) {
        matched = false;
        break;
      }
    }
    if (matched) return { route, params };
  }
  return null;
}

export function createRouter({ routes, fallbackPath = '/dashboard', onRoute }) {
  let renderId = 0;
  let started = false;

  async function resolve() {
    const { path, query } = parseHash(window.location.hash);
    const matched = matchRoute(routes, path);
    const id = ++renderId;

    if (!matched) {
      navigate(fallbackPath, { replace: true });
      return;
    }

    await onRoute({
      route: matched.route,
      params: matched.params,
      path,
      query,
      isStale: () => id !== renderId,
      navigate,
    });
  }

  function navigate(path, { replace = false } = {}) {
    const hash = `#${path}`;
    if (window.location.hash === hash) {
      resolve();
      return;
    }

    if (replace) {
      history.replaceState(null, '', hash);
      resolve();
    } else {
      window.location.hash = hash;
    }
  }

  function start() {
    if (started) return;
    started = true;
    window.addEventListener('hashchange', resolve);

    if (!window.location.hash) {
      history.replaceState(null, '', '#/dashboard');
    }
    resolve();
  }

  return { start, navigate, resolve };
}
