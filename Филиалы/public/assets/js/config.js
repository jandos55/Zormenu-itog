/** Подпапка на сервере — например '/my-folder'; в корне домена оставьте '' */
window.APP_BASE_PATH = '';

/** Чистые URL (без .html) — как в app/routes.php */
window.APP_ROUTES = {
  home: '/',
  dostavka: '/dostavka',
  admin: '/admin',
  adminDashboard: '/admin-dashboard',
};

function appPath(route) {
  const base = (window.APP_BASE_PATH || '').replace(/\/$/, '');
  const path = route.startsWith('/') ? route : '/' + route;
  return base + path;
}
