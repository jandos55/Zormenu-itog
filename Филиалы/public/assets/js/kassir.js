/** Кассир экраны — /kassir/{branchId}/{token} */
const POLL_MS = 7000;
const POLL_ERROR_MS = 2000;
const REMINDER_MS = 10000;

let branchId = 0;
let cashierToken = '';
let currentSection = 'pending';
let knownOrderIds = new Set();
let firstLoad = true;
let pollTimer = null;
let reminderTimer = null;
let fetchInFlight = false;
let lastOrders = [];
let failCount = 0;
let audioCtx = null;
let soundEnabled = false;
let wakeLock = null;
let beepAudio = null;
let beepUrl = null;
let exitingOrderIds = new Set();
let pollingStarted = false;

function parseCashierRoute() {
  const parts = window.location.pathname.replace(/\/+$/, '').split('/');
  const idx = parts.indexOf('kassir');
  if (idx >= 0) {
    branchId = parseInt(parts[idx + 1], 10) || 0;
    cashierToken = parts[idx + 2] || '';
  }
}

function formatOrderTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('kk-KZ', { hour: '2-digit', minute: '2-digit' });
}

function formatPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 11) return phone || '—';
  return `+${digits.slice(0, 1)} ${digits.slice(1, 4)} ${digits.slice(4, 7)} ${digits.slice(7, 9)} ${digits.slice(9, 11)}`;
}

function orderCommentHtml(order) {
  const text = (order.comment || '').trim();
  if (!text) return '';
  return `<div class="order-comment">💬 ${escapeHtml(text)}</div>`;
}

function updateClock() {
  const el = document.getElementById('cashierClock');
  if (!el) return;
  el.textContent = new Date().toLocaleTimeString('kk-KZ', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function setConnectionStatus(state) {
  const el = document.getElementById('cashierConn');
  if (!el) return;
  el.className = 'kitchen-conn ' + state;
  el.title =
    state === 'ok'
      ? 'Байланыс бар'
      : state === 'warn'
        ? 'Қайта қосылуда...'
        : 'Байланыс жоқ';
}

function hideSoundBanner() {
  const banner = document.getElementById('soundBanner');
  if (banner) {
    banner.hidden = true;
    banner.classList.remove('pulse');
  }
}

function showSoundBanner(pulse = false) {
  const banner = document.getElementById('soundBanner');
  if (!banner) return;
  banner.hidden = false;
  banner.classList.toggle('pulse', pulse);
}

function hideStartOverlay() {
  const overlay = document.getElementById('kitchenStartOverlay');
  if (overlay) overlay.hidden = true;
}

function createBeepWavUrl() {
  const sampleRate = 44100;
  const beeps = [
    { start: 0, len: 0.22, freq: 880 },
    { start: 0.28, len: 0.22, freq: 1100 },
    { start: 0.56, len: 0.28, freq: 880 },
  ];
  const totalSamples = Math.floor(sampleRate * 0.9);
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, totalSamples * 2, true);

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    let sample = 0;
    beeps.forEach((beep) => {
      if (t >= beep.start && t < beep.start + beep.len) {
        const local = t - beep.start;
        const env = Math.min(1, local * 20) * Math.min(1, (beep.len - local) * 12);
        sample += Math.sin(2 * Math.PI * beep.freq * local) * env;
      }
    });
    view.setInt16(44 + i * 2, Math.max(-32767, Math.min(32767, sample * 28000)), true);
  }

  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }));
}

function initBeepAudio() {
  if (beepAudio) return beepAudio;
  beepAudio = document.getElementById('orderBeep') || new Audio();
  if (!beepUrl) beepUrl = createBeepWavUrl();
  beepAudio.src = beepUrl;
  beepAudio.preload = 'auto';
  beepAudio.setAttribute('playsinline', '');
  return beepAudio;
}

async function requestWakeLock() {
  if (!('wakeLock' in navigator)) return;
  try {
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', () => {
      wakeLock = null;
    });
  } catch {
    wakeLock = null;
  }
}

async function unlockSound() {
  hideStartOverlay();
  initBeepAudio();

  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }
  } catch {
    /* WebAudio optional */
  }

  try {
    beepAudio.currentTime = 0;
    await beepAudio.play();
    soundEnabled = true;
    hideSoundBanner();
  } catch {
    soundEnabled = false;
    showSoundBanner(true);
    return false;
  }

  requestWakeLock();
  ensureNotifications();
  return true;
}

async function playNewOrderSound() {
  if (navigator.vibrate) {
    navigator.vibrate([220, 100, 220, 100, 220]);
  }

  initBeepAudio();

  try {
    beepAudio.currentTime = 0;
    await beepAudio.play();
    soundEnabled = true;
    hideSoundBanner();
    return;
  } catch {
    /* try WebAudio */
  }

  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }
    [0, 0.18, 0.36].forEach((delay) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'square';
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.frequency.value = delay === 0.18 ? 1100 : 880;
      gain.gain.value = 0.45;
      const t = audioCtx.currentTime + delay;
      osc.start(t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      osc.stop(t + 0.4);
    });
    soundEnabled = true;
    hideSoundBanner();
    return;
  } catch {
    /* both failed */
  }

  soundEnabled = false;
  showSoundBanner(true);
}

function flashNewOrder(order) {
  const flash = document.getElementById('orderFlash');
  if (!flash) return;
  flash.innerHTML = `<strong>🔔 Жаңа тапсырыс #${order.id}</strong><span>${escapeHtml(order.name)}</span>`;
  flash.hidden = false;
  flash.classList.add('show');
  clearTimeout(flashNewOrder._t);
  flashNewOrder._t = setTimeout(() => {
    flash.classList.remove('show');
    flash.hidden = true;
  }, 6000);
}

async function ensureNotifications() {
  if (!('Notification' in window)) return;
  if (Notification.permission === 'granted') return;
  if (Notification.permission === 'default') {
    await Notification.requestPermission();
  }
}

function notifyNewOrder(order) {
  flashNewOrder(order);
  playNewOrderSound();
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const items = (order.items || []).map((i) => `${i.name} ×${i.qty}`).join(', ');
  try {
    new Notification(`Жаңа тапсырыс #${order.id}`, {
      body: `${order.name}${items ? ': ' + items : ''}`,
      tag: 'order-' + order.id,
      requireInteraction: true,
    });
  } catch {
    /* хабарлама мүмкін емес */
  }
}

function sortOrdersNewestFirst(orders) {
  return [...orders].sort((a, b) => {
    const ta = new Date(String(a.createdAt).replace(' ', 'T')).getTime() || 0;
    const tb = new Date(String(b.createdAt).replace(' ', 'T')).getTime() || 0;
    if (tb !== ta) return tb - ta;
    return (b.id || 0) - (a.id || 0);
  });
}

function sectionLabel(section) {
  return (
    {
      pending: 'Тапсырыстар',
      paid: 'Төленген',
      unpaid: 'Төленбеген',
    }[section] || section
  );
}

function updateCashierStatus(count) {
  const statusEl = document.getElementById('cashierStatus');
  if (!statusEl) return;
  const live = failCount === 0 ? '' : ' · ⚠️';
  const labels = {
    pending: count ? `${count} жаңа тапсырыс${live}` : `Жаңа тапсырыс жоқ${live}`,
    paid: count ? `${count} төленген${live}` : `Төленген тапсырыс жоқ${live}`,
    unpaid: count ? `${count} төленбеген${live}` : `Төленбеген тапсырыс жоқ${live}`,
  };
  statusEl.textContent = labels[currentSection] || '—';
}

function showCashierEmpty() {
  const container = document.getElementById('cashierOrders');
  if (!container || container.querySelector('.order-card-exiting')) return;
  const messages = {
    pending: 'Жаңа тапсырыс жоқ',
    paid: 'Төленген тапсырыс жоқ',
    unpaid: 'Төленбеген тапсырыс жоқ',
  };
  container.innerHTML = `<div class="kitchen-empty">
      <div style="font-size:48px;opacity:0.35;margin-bottom:12px">✅</div>
      ${messages[currentSection] || 'Тапсырыс жоқ'}
    </div>`;
  updateCashierStatus(0);
}

function renderOrderCard(order, isNew) {
  const itemsHtml = (order.items || [])
    .map(
      (item) => `
      <li>
        <span>${escapeHtml(item.name || '')}</span>
        <span class="order-item-qty">×${item.qty || 1}</span>
      </li>`
    )
    .join('');

  const addressHtml =
    order.deliveryType === 'delivery'
      ? `<div class="order-address">📍 ${escapeHtml(order.address || '')}</div>`
      : '<div class="order-address">🏪 Самовывоз</div>';

  const commentHtml = orderCommentHtml(order);

  let actionsHtml = '';
  if (currentSection === 'pending') {
    actionsHtml = `
      <div class="order-actions">
        <button type="button" class="btn-unpaid" onclick="markUnpaid(${order.id}, this)">
          <i class="ti ti-x"></i> Төленбеді
        </button>
        <button type="button" class="btn-paid" onclick="markPaid(${order.id}, this)">
          <i class="ti ti-check"></i> Төленді
        </button>
      </div>`;
  } else if (currentSection === 'unpaid') {
    actionsHtml = `
      <button type="button" class="btn-restore" onclick="restoreOrder(${order.id}, this)">
        <i class="ti ti-arrow-back-up"></i> Тапсырыстарға қайтару
      </button>`;
  } else {
    actionsHtml = `<span class="order-badge paid"><i class="ti ti-check"></i> Төленді — поварға жіберілді</span>`;
  }

  return `
    <article class="order-card${isNew ? ' order-card-new' : ''}${currentSection !== 'pending' ? ' order-card-done' : ''}" data-order-id="${order.id}">
      <div class="order-card-head">
        <span class="order-num">#${order.id}</span>
        <span class="order-time">${formatOrderTime(order.createdAt)}</span>
      </div>
      <div class="order-body">
        <div class="order-customer">${escapeHtml(order.name)}</div>
        <div class="order-phone"><i class="ti ti-phone"></i> ${escapeHtml(formatPhone(order.phone))}</div>
        ${addressHtml}
        ${commentHtml}
        <ul class="order-items">${itemsHtml}</ul>
        <div class="order-total">${formatPrice(order.total)} ₸</div>
        ${actionsHtml}
      </div>
    </article>`;
}

function renderOrders(orders) {
  const container = document.getElementById('cashierOrders');
  if (!container) return;

  const sorted = sortOrdersNewestFirst(orders).filter((o) => !exitingOrderIds.has(o.id));
  const exitingCards = [...container.querySelectorAll('.order-card-exiting')];
  const currentIds = new Set(sorted.map((o) => o.id));
  const newIds = new Set();

  if (!firstLoad && currentSection === 'pending') {
    sorted.forEach((order) => {
      if (!knownOrderIds.has(order.id)) {
        newIds.add(order.id);
        notifyNewOrder(order);
      }
    });
  }

  if (currentSection === 'pending') {
    knownOrderIds = currentIds;
  }

  firstLoad = false;
  lastOrders = sorted;
  updateCashierStatus(sorted.length);
  updateReminderTimer(sorted.length);

  if (!sorted.length && !exitingCards.length) {
    showCashierEmpty();
    return;
  }

  if (!sorted.length && exitingCards.length) {
    container.querySelectorAll('.order-card:not(.order-card-exiting)').forEach((el) => el.remove());
    return;
  }

  container.innerHTML = sorted
    .map((order) => renderOrderCard(order, newIds.has(order.id)))
    .join('');

  exitingCards.forEach((card) => container.appendChild(card));

  if (newIds.size) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function updateReminderTimer(pendingCount) {
  if (reminderTimer) {
    clearInterval(reminderTimer);
    reminderTimer = null;
  }

  if (!pollingStarted || currentSection !== 'pending' || pendingCount <= 0) {
    return;
  }

  reminderTimer = setInterval(() => {
    if (currentSection === 'pending' && lastOrders.length > 0) {
      playNewOrderSound();
    }
  }, REMINDER_MS);
}

async function fetchOrders() {
  if (!branchId || !cashierToken) {
    document.getElementById('cashierOrders').innerHTML =
      '<div class="kitchen-error">Сілтеме дұрыс емес</div>';
    setConnectionStatus('err');
    return;
  }
  if (fetchInFlight) return;

  fetchInFlight = true;
  try {
    const data = await apiGet(
      `/api/cashier/orders?branchId=${branchId}&token=${encodeURIComponent(cashierToken)}&section=${currentSection}&_=${Date.now()}`
    );
    failCount = 0;
    setConnectionStatus('ok');
    schedulePoll(POLL_MS);

    const branchNameEl = document.getElementById('cashierBranchName');
    if (branchNameEl && data.branch?.name) {
      branchNameEl.textContent = data.branch.name;
    }
    renderOrders(data.orders || []);
  } catch (e) {
    failCount += 1;
    setConnectionStatus(failCount >= 3 ? 'err' : 'warn');
    schedulePoll(failCount >= 3 ? POLL_ERROR_MS : POLL_MS);
    if (firstLoad) {
      const container = document.getElementById('cashierOrders');
      if (container) {
        container.innerHTML = `<div class="kitchen-error">${escapeHtml(e.message || 'Қате')}</div>`;
      }
    } else if (lastOrders.length) {
      renderOrders(lastOrders);
    }
  } finally {
    fetchInFlight = false;
  }
}

function schedulePoll(ms) {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(fetchOrders, ms);
}

function switchSection(section) {
  if (currentSection === section) return;
  currentSection = section;
  firstLoad = true;
  if (section !== 'pending') {
    knownOrderIds = new Set();
  }

  document.querySelectorAll('.cashier-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.section === section);
  });

  const container = document.getElementById('cashierOrders');
  if (container) {
    container.innerHTML = '<div class="kitchen-loading">Жүктелуде...</div>';
  }

  fetchOrders();
}

async function animateOrderExit(orderId, btn, direction, unpaid = false) {
  const card = document.querySelector(`.order-card[data-order-id="${orderId}"]`);
  if (navigator.vibrate) navigator.vibrate(35);

  knownOrderIds.delete(orderId);
  lastOrders = lastOrders.filter((o) => o.id !== orderId);
  exitingOrderIds.add(orderId);
  updateCashierStatus(lastOrders.length);
  updateReminderTimer(lastOrders.length);

  if (!card) {
    exitingOrderIds.delete(orderId);
    renderOrders(lastOrders);
    return;
  }

  const exitDir = direction || (Math.random() < 0.5 ? 'left' : 'right');
  card.classList.add('order-card-exiting', `order-card-exit-${exitDir}`);
  if (unpaid) card.classList.add('order-card-exit-unpaid');

  if (btn) btn.disabled = true;

  let finished = false;
  const finishExit = () => {
    if (finished) return;
    finished = true;
    exitingOrderIds.delete(orderId);
    card.remove();
    if (!lastOrders.length) showCashierEmpty();
  };

  card.addEventListener('animationend', finishExit, { once: true });
  setTimeout(finishExit, 480);
}

window.markPaid = async function (orderId, btn) {
  if (btn?.disabled) return;
  if (btn) btn.disabled = true;

  try {
    await apiRequest(`/api/cashier/orders/${orderId}/paid`, {
      method: 'PATCH',
      body: { branchId, token: cashierToken },
    });
    await animateOrderExit(orderId, btn, 'right', false);
  } catch {
    if (btn) btn.disabled = false;
    fetchOrders();
  }
};

window.markUnpaid = async function (orderId, btn) {
  if (btn?.disabled) return;
  if (btn) btn.disabled = true;

  try {
    await apiRequest(`/api/cashier/orders/${orderId}/unpaid`, {
      method: 'PATCH',
      body: { branchId, token: cashierToken },
    });
    await animateOrderExit(orderId, btn, 'left', true);
  } catch {
    if (btn) btn.disabled = false;
    fetchOrders();
  }
};

window.restoreOrder = async function (orderId, btn) {
  if (btn?.disabled) return;
  if (btn) btn.disabled = true;

  try {
    await apiRequest(`/api/cashier/orders/${orderId}/restore`, {
      method: 'PATCH',
      body: { branchId, token: cashierToken },
    });
    await animateOrderExit(orderId, btn, 'right', false);
  } catch {
    if (btn) btn.disabled = false;
    fetchOrders();
  }
};

function startPolling() {
  pollingStarted = true;
  fetchOrders();
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.body.dataset.page !== 'kassir') return;

  parseCashierRoute();
  updateClock();
  setInterval(updateClock, 1000);
  setConnectionStatus('warn');

  document.getElementById('soundEnableBtn')?.addEventListener('click', unlockSound);
  document.getElementById('kitchenStartBtn')?.addEventListener('click', () => {
    unlockSound().then(() => startPolling());
  });

  document.querySelector('.kitchen-header')?.addEventListener('click', () => {
    if (!soundEnabled) unlockSound();
  });

  document.querySelectorAll('.cashier-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchSection(btn.dataset.section || 'pending'));
  });

  ensureNotifications();
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  if (audioCtx?.state === 'suspended') audioCtx.resume();
  requestWakeLock();
  fetchOrders();
});

window.addEventListener('online', () => {
  failCount = 0;
  fetchOrders();
});

window.addEventListener('beforeunload', () => {
  if (pollTimer) clearInterval(pollTimer);
  if (reminderTimer) clearInterval(reminderTimer);
  if (beepUrl) URL.revokeObjectURL(beepUrl);
});
