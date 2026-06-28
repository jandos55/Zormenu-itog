/** API және сурет көмекшілері */
const API_BASE =
  window.location.origin + (window.APP_BASE_PATH || '').replace(/\/$/, '');

async function apiRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.auth) {
    const token = getToken();
    if (!token) throw new Error('AUTH');
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(options.body);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

function apiGet(path, auth = false) {
  return apiRequest(path, { method: 'GET', auth });
}

function apiPost(path, body, auth = false) {
  return apiRequest(path, { method: 'POST', body, auth });
}

function apiPatch(path, auth = false) {
  return apiRequest(path, { method: 'PATCH', auth });
}

/**
 * Суретті сығу.
 * - 'jpeg': ақ фонмен, сапа автоматты реттеледі (сервер шегіне сыю үшін).
 * - 'png':  мөлдір фон сақталады; үлкен болса өлшемі азайтылады.
 */
function compressImage(file, options = {}) {
  const {
    maxSize = 800,
    quality = 0.85,
    maxBytes = 500 * 1024,
    transparent = false,
  } = options;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Файл оқылмады'));
    reader.onload = (e) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Сурет форматы қате'));
      img.onload = () => {
        const render = (targetW, targetH) => {
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          if (!transparent) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, targetW, targetH);
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          return canvas;
        };

        const fit = (limit) => {
          let w = img.width;
          let h = img.height;
          if (w > h) {
            if (w > limit) {
              h = Math.round((h * limit) / w);
              w = limit;
            }
          } else if (h > limit) {
            w = Math.round((w * limit) / h);
            h = limit;
          }
          return { w, h };
        };

        if (transparent) {
          // PNG — мөлдірлікті сақтаймыз. Файл үлкен болса өлшемін кішірейтеміз.
          const attempt = (limit) => {
            const { w, h } = fit(limit);
            render(w, h).toBlob(
              (blob) => {
                if (!blob) {
                  reject(new Error('Сжатие сәтсіз'));
                  return;
                }
                if (blob.size > maxBytes && limit > 200) {
                  attempt(Math.round(limit * 0.8));
                  return;
                }
                resolve(blob);
              },
              'image/png'
            );
          };
          attempt(maxSize);
          return;
        }

        const { w, h } = fit(maxSize);
        const canvas = render(w, h);
        const tryQuality = (q) => {
          canvas.toBlob(
            (blob) => {
              if (!blob) {
                reject(new Error('Сжатие сәтсіз'));
                return;
              }
              if (blob.size > maxBytes && q > 0.4) {
                tryQuality(Math.round((q - 0.1) * 100) / 100);
                return;
              }
              resolve(blob);
            },
            'image/jpeg',
            q
          );
        };
        tryQuality(quality);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

async function uploadImage(file, { allowTransparency = false } = {}) {
  const isPng = allowTransparency && /png/i.test(file.type || '');
  const blob = isPng
    ? await compressImage(file, { maxSize: 512, transparent: true, maxBytes: 480 * 1024 })
    : await compressImage(file, { maxSize: 800, quality: 0.85, maxBytes: 500 * 1024 });
  const fd = new FormData();
  fd.append('image', blob, isPng ? 'photo.png' : 'photo.jpg');
  return apiRequest('/api/upload', { method: 'POST', body: fd, auth: true });
}

function emojiToDataURL(emoji, size = 64) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.font = `${size * 0.72}px serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji || '🍴', size / 2, size / 2 + 2);
  return canvas.toDataURL('image/png');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatPrice(n) {
  return Number(n).toLocaleString('ru-RU');
}

/** KZ телефон: 7 777 777 77 77 */
function phoneDigitsOnly(val) {
  let d = String(val || '').replace(/\D/g, '');
  if (d.startsWith('8')) d = '7' + d.slice(1);
  if (d.length && !d.startsWith('7')) d = '7' + d;
  return d.slice(0, 11);
}

function formatKzPhone(val) {
  const d = phoneDigitsOnly(val);
  if (!d) return '';
  if (d.length <= 1) return d;
  const parts = [d[0]];
  if (d.length > 1) parts.push(d.slice(1, 4));
  if (d.length > 4) parts.push(d.slice(4, 7));
  if (d.length > 7) parts.push(d.slice(7, 9));
  if (d.length > 9) parts.push(d.slice(9, 11));
  return parts.join(' ');
}

function bindPhoneInput(input) {
  if (!input || input.dataset.phoneBound) return;
  input.dataset.phoneBound = '1';
  input.setAttribute('inputmode', 'tel');
  input.setAttribute('autocomplete', 'tel');

  const apply = () => {
    input.value = formatKzPhone(input.value);
  };

  input.addEventListener('focus', () => {
    if (!phoneDigitsOnly(input.value)) input.value = '7';
  });
  input.addEventListener('input', apply);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Backspace' && phoneDigitsOnly(input.value).length <= 1) e.preventDefault();
  });
}

function nl2br(text) {
  return escapeHtml(text || '').replace(/\n/g, '<br>');
}

const WHY_ICON_MAP = {
  green: 'ti-leaf',
  orange: 'ti-star-filled',
  blue: 'ti-truck-delivery',
  pink: 'ti-heart',
};

function whyBadgeHTML(badge) {
  const b = ['green', 'orange', 'blue', 'pink'].includes(badge) ? badge : 'orange';
  const icon = WHY_ICON_MAP[b] || 'ti-star-filled';
  return `<div class="why-badge ${b}"><i class="ti ${icon}"></i></div>`;
}

/** Логотип в шапке */
function setCafeLogo(imgId, src, fallbackId) {
  const img = document.getElementById(imgId);
  const fallback = fallbackId ? document.getElementById(fallbackId) : null;
  if (!img) return;

  if (src) {
    img.src = src;
    img.hidden = false;
    img.style.display = 'block';
    if (fallback) fallback.style.display = 'none';
  } else {
    img.removeAttribute('src');
    img.hidden = true;
    img.style.display = 'none';
    if (fallback) fallback.style.display = 'flex';
  }
}

/** Отключить pinch-zoom на мобильных */
function initMobileUX() {
  document.addEventListener(
    'gesturestart',
    (e) => e.preventDefault(),
    { passive: false }
  );
  let lastTouchEnd = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      if (e.target.closest('button, a, input, textarea, select, label, .btn-add, .qty-btn, .ci-btn')) return;
      const now = Date.now();
      if (now - lastTouchEnd <= 300) e.preventDefault();
      lastTouchEnd = now;
    },
    { passive: false }
  );
}

function ensureImageLightbox() {
  if (document.getElementById('imgLightbox')) return;
  const overlay = document.createElement('div');
  overlay.id = 'imgLightbox';
  overlay.className = 'img-lightbox';
  overlay.hidden = true;
  overlay.innerHTML = `
    <button type="button" class="img-lightbox-close" aria-label="Жабу">×</button>
    <div class="img-lightbox-backdrop"></div>
    <div class="img-lightbox-stage">
      <img class="img-lightbox-img" alt="">
    </div>`;
  document.body.appendChild(overlay);

  const close = () => closeImageLightbox();
  overlay.querySelector('.img-lightbox-close').addEventListener('click', close);
  overlay.querySelector('.img-lightbox-backdrop').addEventListener('click', close);
}

function openImageLightbox(src, alt) {
  if (!src) return;
  ensureImageLightbox();
  const overlay = document.getElementById('imgLightbox');
  const img = overlay.querySelector('.img-lightbox-img');
  img.src = src;
  img.alt = alt || '';
  overlay.hidden = false;
}

function closeImageLightbox() {
  const overlay = document.getElementById('imgLightbox');
  if (!overlay || overlay.hidden) return;
  overlay.hidden = true;
  const img = overlay.querySelector('.img-lightbox-img');
  if (img) {
    img.removeAttribute('src');
    img.alt = '';
  }
}

function bindDishImageLightbox(container) {
  if (!container || container.dataset.imgLightboxBound) return;
  container.dataset.imgLightboxBound = '1';
  container.addEventListener('click', (e) => {
    const wrap = e.target.closest('.dish-img');
    if (!wrap) return;
    const img = wrap.querySelector('img');
    if (!img?.src) return;
    e.preventDefault();
    e.stopPropagation();
    openImageLightbox(img.src, img.alt);
  });
}

document.addEventListener(
  'keydown',
  (e) => {
    if (e.key !== 'Escape') return;
    const overlay = document.getElementById('imgLightbox');
    if (!overlay || overlay.hidden) return;
    e.stopImmediatePropagation();
    closeImageLightbox();
  },
  true
);

document.addEventListener('DOMContentLoaded', initMobileUX);
