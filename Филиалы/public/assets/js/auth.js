const TOKEN_KEY = 'zormenu_token';

const ROUTES = {
  admin: () => appPath(APP_ROUTES.admin),
  dashboard: () => appPath(APP_ROUTES.adminDashboard),
};

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function setToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

function logout() {
  clearToken();
  window.location.href = ROUTES.admin();
}

async function requireAuth(redirect) {
  const loginUrl = redirect ?? ROUTES.admin();
  if (!getToken()) {
    window.location.href = loginUrl;
    return false;
  }
  try {
    await apiGet('/api/auth/me', true);
    return true;
  } catch {
    clearToken();
    window.location.href = loginUrl;
    return false;
  }
}

/** /admin — страница входа */
async function initLoginPage() {
  if (getToken()) {
    try {
      await apiGet('/api/auth/me', true);
      window.location.replace(ROUTES.dashboard());
      return;
    } catch {
      clearToken();
    }
  }

  const loginBtn = document.getElementById('loginBtn');
  const loginInput = document.getElementById('loginInput');
  const passInput = document.getElementById('passInput');

  document.getElementById('eyeBtn')?.addEventListener('click', () => {
    const isPass = passInput.type === 'password';
    passInput.type = isPass ? 'text' : 'password';
    document.getElementById('eyeIcon').className = isPass ? 'ti ti-eye-off' : 'ti ti-eye';
  });

  passInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') doLogin();
  });
  loginInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') passInput.focus();
  });

  loginBtn?.addEventListener('click', doLogin);

  async function doLogin() {
    clearError();
    const login = loginInput.value.trim().toLowerCase();
    const password = passInput.value;
    if (!login || !password) {
      showError('Логин және парольді енгізіңіз');
      return;
    }

    loginBtn.classList.add('loading');
    loginBtn.disabled = true;

    try {
      const data = await apiPost('/api/auth/login', { login, password });
      setToken(data.token);
      window.location.href = ROUTES.dashboard();
    } catch (err) {
      showError(err.message || 'Кіру сәтсіз');
    } finally {
      loginBtn.classList.remove('loading');
      loginBtn.disabled = false;
    }
  }

  function showError(msg) {
    const box = document.getElementById('errorMsg');
    document.getElementById('errorText').textContent = msg;
    box?.classList.add('show');
    loginInput?.classList.add('error');
    passInput?.classList.add('error');
    const card = document.querySelector('.login-card');
    card?.classList.remove('shake');
    void card?.offsetWidth;
    card?.classList.add('shake');
  }

  function clearError() {
    document.getElementById('errorMsg')?.classList.remove('show');
    loginInput?.classList.remove('error');
    passInput?.classList.remove('error');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.body.dataset.page === 'login') {
    initLoginPage();
  }
});
