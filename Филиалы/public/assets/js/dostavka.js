/** Доставка + корзина (dostavka.html) */
let menuData = {};
const allItems = {};
const cart = {};
let delivCafeData = {};
let branches = [];
let sortedBranches = [];
let selectedBranch = null;
let cartStep = 'order';
let activeCard = null;
let deliveryMode = 'delivery';

function isPngUrl(url) {
  return typeof url === 'string' && /\.png(\?.*)?$/i.test(url);
}

function dishImgHTML(dish) {
  if (dish.image) {
    const blendStyle = isPngUrl(dish.image) ? 'mix-blend-mode:multiply;' : '';
    return `<img src="${escapeHtml(dish.image)}" alt="${escapeHtml(dish.name)}" loading="lazy"
      style="width:100%;height:100%;object-fit:cover;border-radius:var(--radius-sm);display:block;${blendStyle}">`;
  }
  return `<img src="${emojiToDataURL(dish.emoji || '🍴', 96)}" alt="" style="width:68%;height:68%;object-fit:contain;display:block;">`;
}

function catImgHTML(cat) {
  if (cat.image) {
    const blendStyle = isPngUrl(cat.image) ? 'mix-blend-mode:multiply;' : '';
    return `<img src="${escapeHtml(cat.image)}" alt="" loading="lazy"
      style="width:100%;height:100%;object-fit:cover;border-radius:10px;display:block;${blendStyle}">`;
  }
  return `<img src="${emojiToDataURL(cat.emoji || '🍴', 64)}" alt="" style="width:80%;height:80%;object-fit:contain;display:block;">`;
}

function itemIconHTML(it, size = 48) {
  if (it.image) {
    return `<img src="${escapeHtml(it.image)}" alt="" loading="lazy"
      style="width:${size}px;height:${size}px;object-fit:cover;border-radius:8px;display:block;">`;
  }
  return `<img src="${emojiToDataURL(it.emoji || '🍴', size)}" alt="" style="width:${size * 0.7}px;height:${size * 0.7}px;object-fit:contain;display:block;">`;
}

function getCatalogPrice(dish) {
  if (!dish) return 0;
  if (dish.catalogPrice != null) return Number(dish.catalogPrice) || 0;
  if (dish.basePrice != null) return Number(dish.basePrice) || 0;
  return Number(dish.price) || 0;
}

function branchSalePrice(dish, branchId) {
  if (!branchId || !dish?.branchDiscounts) return null;
  const discounts = dish.branchDiscounts;
  const raw =
    discounts[branchId] ??
    discounts[String(branchId)] ??
    discounts[Number(branchId)];
  const sale = parseInt(raw, 10);
  if (!Number.isFinite(sale) || sale <= 0) return null;
  const base = getCatalogPrice(dish);
  if (base > 0 && sale >= base) return null;
  return sale;
}

function getDisplayPrice(dish, branchId) {
  const bid = branchId ?? selectedBranch?.id ?? null;
  const sale = branchSalePrice(dish, bid);
  if (sale != null) return sale;
  return getCatalogPrice(dish);
}

function dishDiscountPercent(dish, branchId) {
  const base = getCatalogPrice(dish);
  const sale = branchSalePrice(dish, branchId ?? selectedBranch?.id);
  if (!base || !sale) return 0;
  return Math.min(99, Math.max(1, Math.round((1 - sale / base) * 100)));
}

function dishPriceHTML(dish, branchId) {
  const bid = branchId ?? selectedBranch?.id ?? null;
  const base = getCatalogPrice(dish);
  const current = getDisplayPrice(dish, bid);
  if (bid && current < base) {
    return `<span class="dish-price-old">${formatPrice(base)}</span><span class="dish-price-sale">${formatPrice(current)}</span> <span>₸</span>`;
  }
  return `${formatPrice(current)} <span>₸</span>`;
}

function itemUnitPrice(id) {
  const it = allItems[id];
  if (!it) return 0;
  return getDisplayPrice(it, selectedBranch?.id);
}

function updateBranchBarActive() {
  const scroll = document.querySelector('#branchBarInner .branch-chip-scroll');
  if (!scroll) return;
  scroll.querySelectorAll('.branch-chip').forEach((btn) => {
    const id = parseInt(btn.dataset.branchId, 10);
    btn.classList.toggle('active', selectedBranch?.id === id);
  });
}

function refreshBranchPricingUI() {
  updateBranchBarActive();
  if (document.getElementById('dishPanel')?.classList.contains('open') && activeCard) {
    const cat = activeCard.dataset.category;
    const data = menuData[cat];
    if (data) renderPanelBody((data.items || []).filter((d) => d.available !== false));
  }
  if (cartStep === 'order' && !cartIsEmpty()) renderCart();
}

function countBranchDiscounts(branchId) {
  if (!branchId) return 0;
  return Object.values(allItems).filter((dish) => dishDiscountPercent(dish, branchId) > 0).length;
}

function renderBranchBar() {
  const section = document.getElementById('branchBarSection');
  const inner = document.getElementById('branchBarInner');
  if (!section || !inner) return;

  if (!needsBranchPicker()) {
    section.hidden = true;
    return;
  }

  section.hidden = false;
  const listToShow = sortedBranches.length ? sortedBranches : branches;

  const chips = listToShow
    .map((branch) => {
      const active = selectedBranch?.id === branch.id;
      const discCount = countBranchDiscounts(branch.id);
      const discBadge =
        discCount > 0 ? `<span class="branch-chip-disc">${discCount} жеңілдік</span>` : '';
      const distText =
        branch.distance != null
          ? `<span class="branch-chip-dist">${formatDistanceKm(branch.distance)}</span>`
          : '';
      return `<button type="button" class="branch-chip${active ? ' active' : ''}" data-branch-id="${branch.id}">
        <span class="branch-chip-name">${escapeHtml(branch.name)}</span>
        <span class="branch-chip-meta">${discBadge}${distText}</span>
      </button>`;
    })
    .join('');

  inner.innerHTML = `<div class="branch-chip-scroll">${chips}</div>`;

  inner.querySelectorAll('.branch-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = parseInt(btn.dataset.branchId, 10);
      const branch = branches.find((b) => b.id === id);
      if (branch) selectBranch(branch);
    });
  });
}

function cartTotal() {
  return Object.entries(cart).reduce((s, [id, q]) => s + itemUnitPrice(id) * q, 0);
}
function cartCount() {
  return Object.values(cart).reduce((s, q) => s + q, 0);
}
function cartIsEmpty() {
  return Object.keys(cart).length === 0;
}

function updateBadge() {
  const n = cartCount();
  const b = document.getElementById('cartBadge');
  if (!b) return;
  b.textContent = n;
  b.classList.toggle('show', n > 0);
}

function applyDelivCafeInfo(cafe) {
  delivCafeData = cafe || {};
  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (!el || val == null || val === '') return;
    el.textContent = val;
  };
  setText('delivCafeName', cafe.cafeName);
  setText('delivCafeSubtitle', cafe.cafeSubtitle);
  setCafeLogo('delivLogoImg', cafe.logoSrc, 'delivLogoFallback');
  renderWhyList(cafe.whyItems);
}

function branchInfoValue(val, html = false) {
  if (!val) return '—';
  return html ? nl2br(val) : escapeHtml(val);
}

function branchPhoneHTML(phone) {
  const digits = phoneDigitsOnly(phone || '');
  if (digits.length < 11) return '—';
  const display = formatKzPhone(phone);
  return `<a href="tel:+${digits}" class="info-phone-link">${escapeHtml(display)}</a>`;
}

function branchInfoGridHTML(info) {
  if (!info) return '';
  return `
    <div class="branch-info-block">
      <div class="info-grid">
        <div class="info-item">
          <div class="info-icon"><i class="ti ti-map-pin"></i></div>
          <div><div class="info-label">Мекенжай</div><div class="info-value">${branchInfoValue(info.address, true)}</div></div>
        </div>
        <div class="info-item">
          <div class="info-icon"><i class="ti ti-clock"></i></div>
          <div><div class="info-label">Жұмыс уақыты</div><div class="info-value">${branchInfoValue(info.hours, true)}</div></div>
        </div>
        <div class="info-item">
          <div class="info-icon"><i class="ti ti-phone"></i></div>
          <div><div class="info-label">Телефон</div><div class="info-value">${branchPhoneHTML(info.phone)}</div></div>
        </div>
        <div class="info-item">
          <div class="info-icon"><i class="ti ti-motorbike"></i></div>
          <div><div class="info-label">Жеткізу</div><div class="info-value">${branchInfoValue(info.delivery, true)}</div></div>
        </div>
      </div>
    </div>`;
}

function renderBranchInfoSection() {
  const container = document.getElementById('branchInfoList');
  if (!container) return;

  const branch = selectedBranch || branches.find((b) => b.isActive !== false) || null;
  const info = branch || delivCafeData;
  if (!info?.address && !info?.phone && !info?.hours && !info?.delivery) {
    container.innerHTML = '';
    return;
  }
  container.innerHTML = branchInfoGridHTML(info);
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatDistanceKm(km) {
  if (km < 1) return Math.round(km * 1000) + ' м';
  return km.toFixed(1).replace('.0', '') + ' км';
}

function sortBranchesByGeo(branchList, userLat, userLng) {
  const withDist = branchList.map((b) => {
    let distance = null;
    if (
      userLat != null &&
      userLng != null &&
      b.latitude != null &&
      b.longitude != null
    ) {
      distance = haversineKm(userLat, userLng, b.latitude, b.longitude);
    }
    return { ...b, distance };
  });

  return withDist.sort((a, b) => {
    if (a.distance != null && b.distance != null) return a.distance - b.distance;
    if (a.distance != null) return -1;
    if (b.distance != null) return 1;
    return (a.sortOrder || 0) - (b.sortOrder || 0);
  });
}

function requestUserGeo() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  });
}

function needsBranchPicker() {
  return branches.length > 1;
}

function showDelivNotice(msg) {
  let el = document.getElementById('delivNotice');
  if (!el) {
    el = document.createElement('div');
    el.id = 'delivNotice';
    el.className = 'deliv-notice';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(showDelivNotice._t);
  showDelivNotice._t = setTimeout(() => el.classList.remove('show'), 2800);
}

function clearCartOnBranchSwitch() {
  clearAllCartItems();
  if (document.getElementById('cartPanel')?.classList.contains('open')) {
    cartStep = 'order';
    updateCartHeader();
    renderCart();
  }
}

function selectBranch(branch) {
  if (!branch) return;
  const prevId = selectedBranch?.id ?? null;
  const nextId = branch.id;

  if (prevId !== null && prevId !== nextId && !cartIsEmpty()) {
    clearCartOnBranchSwitch();
    showDelivNotice('Филиал ауыстырылды — қоржын тазартылды');
  }

  selectedBranch = branch;
  updateWhatsAppPhone();
  renderBranchInfoSection();
  refreshBranchPricingUI();
}

function updateCartClearButton() {
  const btn = document.getElementById('cartClearBtn');
  if (!btn) return;
  const show = !cartIsEmpty() && cartStep === 'order';
  btn.hidden = !show;
}

function updateCartHeader() {
  const title = document.getElementById('cartHeaderTitle');
  if (!title) return;
  if (cartStep === 'branch') {
    title.innerHTML = '<i class="ti ti-building-store"></i> Филиал таңдаңыз';
  } else {
    title.innerHTML = '<i class="ti ti-shopping-cart"></i> Қоржын';
  }
  updateCartClearButton();
}

function clearAllCartItems() {
  const ids = Object.keys(cart);
  ids.forEach((id) => delete cart[id]);
  updateBadge();
  ids.forEach((id) => refreshDishCard(id));
  updateCartClearButton();
}

window.requestClearCart = function () {
  if (cartIsEmpty() || cartStep !== 'order') return;
  const overlay = document.getElementById('cartConfirmOverlay');
  if (overlay) overlay.hidden = false;
};

window.hideClearCartConfirm = function () {
  const overlay = document.getElementById('cartConfirmOverlay');
  if (overlay) overlay.hidden = true;
};

window.confirmClearCart = function () {
  hideClearCartConfirm();
  if (cartIsEmpty()) return;
  clearAllCartItems();
  cartStep = 'order';
  updateCartHeader();
  renderCart();
  showDelivNotice('Қоржын тазартылды');
};

function renderBranchPickerInCart() {
  const body = document.getElementById('cartBody');
  const footer = document.getElementById('cartFooter');
  if (!body || !footer) return;

  body.innerHTML = '<p class="branch-pick-hint">Тапсырыс қай филиалға жіберілсін?</p>';
  footer.innerHTML = '';

  const list = document.createElement('div');
  list.className = 'branch-list';

  const listToShow = sortedBranches.length ? sortedBranches : branches;
  const hasGeo = listToShow.some((b) => b.distance != null);

  listToShow.forEach((branch, index) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'branch-card' + (selectedBranch?.id === branch.id ? ' active' : '');
    card.dataset.branchId = String(branch.id);
    const distText = branch.distance != null ? formatDistanceKm(branch.distance) : '';
    const nearestBadge =
      index === 0 && hasGeo && branch.distance != null
        ? '<div class="branch-nearest-badge"><i class="ti ti-map-pin"></i> Сізге жақын</div>'
        : '';

    card.innerHTML = `
      ${nearestBadge}
      <div class="branch-card-top">
        <div>
          <div class="branch-card-name">${escapeHtml(branch.name)}</div>
          <div class="branch-card-addr">${escapeHtml((branch.address || '').split('\n')[0])}</div>
        </div>
        ${distText ? `<div class="branch-card-meta">${distText}</div>` : ''}
      </div>`;

    card.addEventListener('click', () => {
      selectBranch(branch);
      cartStep = 'order';
      updateCartHeader();
      renderCart();
    });
    list.appendChild(card);
  });

  body.appendChild(list);
}

function showBranchPickerStep() {
  cartStep = 'branch';
  updateCartHeader();
  renderBranchPickerInCart();
}

window.openBranchPicker = function () {
  if (!needsBranchPicker()) return;
  showBranchPickerStep();
};

async function initBranches(branchList) {
  branches = (branchList || []).filter((b) => b.isActive !== false);
  sortedBranches = [...branches];

  if (!branches.length) {
    selectedBranch = null;
    return;
  }

  if (branches.length === 1) {
    selectBranch(branches[0]);
    return;
  }

  const geo = await requestUserGeo();
  sortedBranches = sortBranchesByGeo(branches, geo?.lat ?? null, geo?.lng ?? null);

  const nearest = sortedBranches.find((b) => b.distance != null);
  if (nearest) {
    selectBranch(nearest);
  } else if (sortedBranches[0]) {
    selectBranch(sortedBranches[0]);
  } else {
    selectedBranch = null;
  }
}

function renderCategoryCards() {
  const grid = document.getElementById('menuGrid');
  if (!grid) return;
  grid.innerHTML = '';
  Object.entries(menuData).forEach(([catKey, cat]) => {
    const card = document.createElement('div');
    card.className = 'menu-card';
    card.dataset.category = catKey;
    card.addEventListener('click', () => openPanel(card));
    card.innerHTML = `<span class="card-emoji">${catImgHTML(cat)}</span><span class="card-name">${escapeHtml(cat.name)}</span>`;
    grid.appendChild(card);
  });
}

function openPanel(card) {
  const cat = card.dataset.category;
  const data = menuData[cat];
  if (!data) return;

  if (activeCard) activeCard.classList.remove('active');
  card.classList.add('active');
  activeCard = card;

  const items = (data.items || []).filter((d) => d.available !== false);
  document.getElementById('panelTitle').textContent = data.name;
  document.getElementById('panelCount').textContent = items.length + ' тағам';
  document.getElementById('panelEmoji').innerHTML = catImgHTML(data);
  renderPanelBody(items);

  document.getElementById('panelOverlay').classList.add('open');
  document.getElementById('dishPanel').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function renderPanelBody(items) {
  const body = document.getElementById('panelBody');
  body.innerHTML = '';
  items.forEach((dish) => {
    // ТҮЗЕТУ: allItems-тен алмай, тікелей dish-ты пайдаланамыз (duplicate ID мәселесі)
    const item = dish;
    item.emoji = item.emoji || menuData[item._cat]?.emoji || '🍴';
    const qty = cart[item._uniqueKey] || 0;
    const pct = dishDiscountPercent(item, selectedBranch?.id);
    const discountBadge = pct > 0 ? `<span class="dish-discount-badge">-${pct}%</span>` : '';
    const el = document.createElement('div');
    el.className = 'dish-card' + (pct > 0 ? ' has-discount' : '');
    el.dataset.dishId = item._uniqueKey;
    el.innerHTML = `
      <div class="dish-img">${dishImgHTML(item)}${discountBadge}</div>
      <div class="dish-body">
        <div class="dish-name">${escapeHtml(item.name)}</div>
        <div class="dish-ingr">${escapeHtml(item.desc || '')}</div>
        <div class="dish-price">${dishPriceHTML(item, selectedBranch?.id)}</div>
      </div>
      <div class="dish-actions" id="act-${item._uniqueKey}">${qtyCtrlHTML(item._uniqueKey, qty)}</div>`;
    body.appendChild(el);
  });
}

function qtyCtrlHTML(id, qty) {
  const sid = escapeHtml(id);
  if (!qty) {
    return `<button class="btn-add" type="button" data-dish-id="${sid}">+</button>`;
  }
  return `<div class="qty-ctrl">
    <button type="button" class="qty-btn" data-dish-id="${sid}" data-action="dec">−</button>
    <span class="qty-num" id="qty-${sid}">${qty}</span>
    <button type="button" class="qty-btn" data-dish-id="${sid}" data-action="inc">+</button>
  </div>`;
}

function bindPanelQtyActions() {
  const body = document.getElementById('panelBody');
  if (!body || body.dataset.qtyBound) return;
  body.dataset.qtyBound = '1';
  body.addEventListener('click', (e) => {
    const addBtn = e.target.closest('.btn-add');
    if (addBtn) {
      e.preventDefault();
      e.stopPropagation();
      const id = addBtn.dataset.dishId;
      if (id) addItem(id);
      return;
    }
    const qtyBtn = e.target.closest('.qty-btn');
    if (!qtyBtn) return;
    e.preventDefault();
    e.stopPropagation();
    const id = qtyBtn.dataset.dishId;
    const action = qtyBtn.dataset.action;
    if (!id) return;
    if (action === 'inc') incItem(id);
    else if (action === 'dec') decItem(id);
  });
}

function bindCartQtyActions() {
  const body = document.getElementById('cartBody');
  if (!body || body.dataset.qtyBound) return;
  body.dataset.qtyBound = '1';
  body.addEventListener('click', (e) => {
    const btn = e.target.closest('.ci-btn');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const id = btn.dataset.dishId;
    const action = btn.dataset.action;
    if (!id) return;
    if (action === 'inc') cartInc(id);
    else if (action === 'dec') cartDec(id);
  });
}

window.addItem = function (id) {
  cart[id] = 1;
  refreshDishCard(id);
  updateBadge();
};
window.incItem = function (id) {
  cart[id] = (cart[id] || 0) + 1;
  const el = document.getElementById('qty-' + id);
  if (el) el.textContent = cart[id];
  updateBadge();
};
window.decItem = function (id) {
  cart[id] = (cart[id] || 1) - 1;
  if (cart[id] <= 0) delete cart[id];
  refreshDishCard(id);
  updateBadge();
};

function refreshDishCard(id) {
  const panelBody = document.getElementById('panelBody');
  const scrollTop = panelBody?.scrollTop ?? 0;
  const act = document.getElementById('act-' + id);
  if (act) act.innerHTML = qtyCtrlHTML(id, cart[id] || 0);
  if (panelBody) panelBody.scrollTop = scrollTop;
}

window.closePanel = function () {
  document.getElementById('panelOverlay').classList.remove('open');
  document.getElementById('dishPanel').classList.remove('open');
  document.body.style.overflow = '';
  if (activeCard) {
    activeCard.classList.remove('active');
    activeCard = null;
  }
};

window.openCart = function () {
  if (cartIsEmpty()) {
    cartStep = 'order';
    renderCart();
    updateCartHeader();
  } else if (needsBranchPicker() && !selectedBranch) {
    showBranchPickerStep();
  } else {
    cartStep = 'order';
    renderCart();
    updateCartHeader();
  }

  document.getElementById('cartOverlay').classList.add('open');
  document.getElementById('cartPanel').classList.add('open');
  document.body.style.overflow = 'hidden';
};

window.cartBack = function () {
  hideClearCartConfirm();
  if (cartStep === 'branch' && !cartIsEmpty()) {
    cartStep = 'order';
    updateCartHeader();
    renderCart();
    return;
  }
  closeCart();
};

window.closeCart = function () {
  hideClearCartConfirm();
  document.getElementById('cartOverlay').classList.remove('open');
  document.getElementById('cartPanel').classList.remove('open');
  document.body.style.overflow = '';
  if (!cartIsEmpty() && selectedBranch) {
    cartStep = 'order';
  }
};

function renderCart() {
  const body = document.getElementById('cartBody');
  const footer = document.getElementById('cartFooter');
  body.innerHTML = '';

  if (cartIsEmpty()) {
    body.innerHTML = `<div class="cart-empty">
      <div class="cart-empty-icon" style="font-size:52px;opacity:0.35">🛒</div>
      <div class="cart-empty-text">Қоржын бос — тамақ таңдаңыз!</div>
    </div>`;
    footer.innerHTML = '';
    updateCartClearButton();
    return;
  }

  Object.entries(cart).forEach(([id, qty]) => {
    const it = allItems[id];
    if (!it) return;
    const el = document.createElement('div');
    el.className = 'cart-item';
    el.innerHTML = `
      <div class="ci-emoji">${itemIconHTML(it, 36)}</div>
      <div class="ci-info">
        <div class="ci-name">${escapeHtml(it.name)}</div>
        <div class="ci-price" id="cprice-${id}">${formatPrice(itemUnitPrice(id) * qty)} теңге</div>
      </div>
      <div class="ci-qty">
        <button class="ci-btn" type="button" data-dish-id="${escapeHtml(id)}" data-action="dec">−</button>
        <span class="ci-num" id="cqty-${escapeHtml(id)}">${qty}</span>
        <button class="ci-btn" type="button" data-dish-id="${escapeHtml(id)}" data-action="inc">+</button>
      </div>`;
    body.appendChild(el);
  });

  const branchChip = needsBranchPicker() && selectedBranch
    ? `<button type="button" class="cart-branch-chip" onclick="openBranchPicker()">
        <span class="cart-branch-chip-label"><i class="ti ti-building-store"></i> ${escapeHtml(selectedBranch.name)}</span>
        <span class="cart-branch-change">Өзгерту</span>
      </button>`
    : '';

  footer.innerHTML = `
    <div class="cart-total-row">
      <div class="cart-total-label">Жалпы сомасы:</div>
      <div class="cart-total-val" id="cartTotalVal">${formatPrice(cartTotal())} ₸</div>
    </div>
    ${branchChip}
    <div class="delivery-type-wrap">
      <span class="address-label">Жеткізу түрі</span>
      <div class="delivery-type-btns">
        <button type="button" class="delivery-type-btn${deliveryMode === 'delivery' ? ' active' : ''}" data-mode="delivery">🚗 Доставка</button>
        <button type="button" class="delivery-type-btn${deliveryMode === 'pickup' ? ' active' : ''}" data-mode="pickup">🏪 Самовывоз</button>
      </div>
    </div>
    <div class="address-wrap">
      <label class="address-label" for="nameInput">Аты-жөні</label>
      <input class="field-input" id="nameInput" type="text" placeholder="Мысалы: Айгерім" autocomplete="name">
    </div>
    <div class="address-wrap">
      <label class="address-label" for="phoneInput">Телефон</label>
      <input class="field-input" id="phoneInput" type="tel" placeholder="7 777 777 77 77" autocomplete="tel">
    </div>
    <div id="deliveryFields"${deliveryMode === 'pickup' ? ' hidden' : ''}>
      <div class="address-wrap">
        <label class="address-label" for="streetInput">Қала, көше және үй</label>
        <input class="field-input" id="streetInput" type="text" placeholder="Мысалы: Туран 26В" autocomplete="street-address">
      </div>
      <div class="address-row address-row-4">
        <div class="address-wrap">
          <label class="address-label" for="aptInput">Пәтер</label>
          <input class="field-input field-input-compact" id="aptInput" type="text" placeholder="45" inputmode="numeric">
        </div>
        <div class="address-wrap">
          <label class="address-label" for="floorInput">Қабат</label>
          <input class="field-input field-input-compact" id="floorInput" type="text" placeholder="3" inputmode="numeric">
        </div>
        <div class="address-wrap">
          <label class="address-label" for="entranceInput">Подъезд</label>
          <input class="field-input field-input-compact" id="entranceInput" type="text" placeholder="2" inputmode="numeric">
        </div>
        <div class="address-wrap">
          <label class="address-label" for="intercomInput">Домофон</label>
          <input class="field-input field-input-compact" id="intercomInput" type="text" placeholder="45">
        </div>
      </div>
    </div>
    <div class="address-wrap">
      <label class="address-label" for="commentInput">Комментарий</label>
      <textarea class="field-textarea" id="commentInput" rows="2" placeholder="Мысалы: без огурцов, без помидоров"></textarea>
    </div>
    <button class="btn-whatsapp" type="button" id="whatsappSubmitBtn" onclick="sendWhatsApp()" disabled>WhatsApp арқылы тапсырыс беру</button>`;
  bindPhoneInput(document.getElementById('phoneInput'));
  bindDeliveryForm();
  updateWhatsAppButton();
  updateCartClearButton();
}

function formatDeliveryAddress(street, apt, floor, entrance, intercom) {
  const parts = [street];
  if (apt) parts.push(`кв ${apt}`);
  if (floor) parts.push(`${floor} қабат`);
  if (entrance) parts.push(`${entrance} подъезд`);
  if (intercom) parts.push(`домофон ${intercom}`);
  return parts.filter(Boolean).join(', ');
}

function canSubmitOrder() {
  const name = document.getElementById('nameInput')?.value.trim();
  const phone = phoneDigitsOnly(document.getElementById('phoneInput')?.value.trim() || '');
  if (!name || phone.length < 11) return false;
  if (!resolveOrderBranch()?.id) return false;
  if (deliveryMode === 'pickup') return true;
  return !!document.getElementById('streetInput')?.value.trim();
}

function updateWhatsAppPhone() {
  const branch = selectedBranch || branches[0] || null;
  const wa = (branch?.whatsapp || delivCafeData.whatsapp || '').replace(/\D/g, '');
  window._waPhone = wa;
}

function updateWhatsAppButton() {
  const btn = document.getElementById('whatsappSubmitBtn');
  if (!btn) return;
  btn.disabled = !canSubmitOrder();
  updateWhatsAppPhone();
}

function resolveOrderBranch() {
  if (selectedBranch?.id) return selectedBranch;
  if (branches.length === 1) return branches[0];
  return null;
}

function bindDeliveryForm() {
  document.querySelectorAll('.delivery-type-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      deliveryMode = btn.dataset.mode || 'delivery';
      document.querySelectorAll('.delivery-type-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.mode === deliveryMode);
      });
      const fields = document.getElementById('deliveryFields');
      if (fields) fields.hidden = deliveryMode === 'pickup';
      updateWhatsAppButton();
    });
  });

  const nameInput = document.getElementById('nameInput');
  const phoneInput = document.getElementById('phoneInput');
  const streetInput = document.getElementById('streetInput');
  nameInput?.addEventListener('input', updateWhatsAppButton);
  phoneInput?.addEventListener('input', updateWhatsAppButton);
  streetInput?.addEventListener('input', updateWhatsAppButton);
}

function initCartSwipe() {
  const panel = document.getElementById('cartPanel');
  const header = document.getElementById('cartHeader');
  if (!panel || !header) return;

  let startY = 0;
  let dragging = false;

  const resetPanel = () => {
    panel.classList.remove('dragging');
    panel.style.transform = '';
  };

  const onStart = (clientY) => {
    const scroll = document.getElementById('cartScroll');
    if (scroll && scroll.scrollTop > 4) return;
    startY = clientY;
    dragging = true;
    panel.classList.add('dragging');
  };

  const onMove = (clientY) => {
    if (!dragging) return;
    const dy = Math.max(0, clientY - startY);
    panel.style.transform = `translateX(-50%) translateY(${dy}px)`;
  };

  const onEnd = (clientY) => {
    if (!dragging) return;
    dragging = false;
    const dy = clientY - startY;
    resetPanel();
    if (dy > 70) cartBack();
  };

  header.addEventListener(
    'touchstart',
    (e) => {
      if (e.target.closest('button')) return;
      onStart(e.touches[0].clientY);
    },
    { passive: true }
  );
  header.addEventListener('touchmove', (e) => onMove(e.touches[0].clientY), { passive: true });
  header.addEventListener('touchend', (e) => onEnd(e.changedTouches[0].clientY));

  const scroll = document.getElementById('cartScroll');
  if (scroll) {
    scroll.addEventListener(
      'touchstart',
      (e) => {
        if (scroll.scrollTop > 4) return;
        if (e.target.closest('input, textarea, button')) return;
        onStart(e.touches[0].clientY);
      },
      { passive: true }
    );
    scroll.addEventListener('touchmove', (e) => {
      if (!dragging) return;
      onMove(e.touches[0].clientY);
    }, { passive: true });
    scroll.addEventListener('touchend', (e) => onEnd(e.changedTouches[0].clientY));
  }
}

window.cartInc = function (id) {
  cart[id] = (cart[id] || 0) + 1;
  document.getElementById('cqty-' + id).textContent = cart[id];
  document.getElementById('cprice-' + id).textContent = formatPrice(itemUnitPrice(id) * cart[id]) + ' теңге';
  updateCartTotal();
  updateBadge();
};

window.cartDec = function (id) {
  cart[id] = (cart[id] || 1) - 1;
  if (cart[id] <= 0) {
    delete cart[id];
    renderCart();
  } else {
    document.getElementById('cqty-' + id).textContent = cart[id];
    document.getElementById('cprice-' + id).textContent = formatPrice(itemUnitPrice(id) * cart[id]) + ' теңге';
    updateCartTotal();
  }
  updateBadge();
  refreshDishCard(id);
};

function updateCartTotal() {
  const tv = document.getElementById('cartTotalVal');
  if (tv) tv.textContent = formatPrice(cartTotal()) + ' ₸';
}

window.sendWhatsApp = async function () {
  if (!canSubmitOrder()) return;
  if (cartIsEmpty()) return;
  const name = document.getElementById('nameInput')?.value.trim();
  const phoneRaw = document.getElementById('phoneInput')?.value.trim();
  const phoneDigits = phoneDigitsOnly(phoneRaw);
  const phone = phoneDigits.length >= 11 ? '+' + phoneDigits : '';

  const isPickup = deliveryMode === 'pickup';
  const street = document.getElementById('streetInput')?.value.trim() || '';
  const apt = document.getElementById('aptInput')?.value.trim() || '';
  const floor = document.getElementById('floorInput')?.value.trim() || '';
  const entrance = document.getElementById('entranceInput')?.value.trim() || '';
  const intercom = document.getElementById('intercomInput')?.value.trim() || '';
  const comment = document.getElementById('commentInput')?.value.trim() || '';

  if (!name || !phone) return;
  if (!isPickup && !street) return;

  const orderBranch = resolveOrderBranch();
  if (!orderBranch?.id) return;

  const fullAddress = isPickup
    ? 'Самовывоз'
    : formatDeliveryAddress(street, apt, floor, entrance, intercom);

  const items = Object.entries(cart).map(([id, qty]) => {
    const it = allItems[id];
    return it ? { id: it.id, name: it.name, qty, price: itemUnitPrice(id) } : null;
  }).filter(Boolean);

  const lines = [`🍽️ *${delivCafeData.cafeName || 'Тапсырыс'}*`, ''];
  if (selectedBranch?.name) {
    lines.push(`🏪 *Филиал:* ${selectedBranch.name}`);
  }
  items.forEach((it) => {
    lines.push(`• ${it.name} × ${it.qty} = ${formatPrice(it.price * it.qty)} ₸`);
  });
  lines.push('', `💰 *Жалпы: ${formatPrice(cartTotal())} ₸*`, '', `👤 ${name}`, `📞 ${formatKzPhone(phoneDigits)}`);

  if (isPickup) {
    lines.push('🏪 *Самовывоз*');
  } else {
    lines.push(`📍 ${fullAddress}`);
  }
  if (comment) {
    lines.push('');
    lines.push(`💬 ${comment}`);
  }

  const wa = window._waPhone || '';
  if (!wa) return;

  try {
    await apiPost('/api/orders', {
      customerName: name,
      customerPhone: phoneDigits,
      address: fullAddress,
      apartment: isPickup ? '' : apt,
      floor: isPickup ? '' : floor,
      entrance: isPickup ? '' : entrance,
      intercom: isPickup ? '' : intercom,
      addressLat: null,
      addressLon: null,
      branchId: orderBranch.id,
      branchName: orderBranch.name || '',
      items,
      orderSource: 'whatsapp',
      deliveryType: isPickup ? 'pickup' : 'delivery',
      customerComment: comment,
    });
  } catch {
    /* WhatsApp ашу жалғасады */
  }

  const waUrl = `https://wa.me/${wa}?text=${encodeURIComponent(lines.join('\n'))}`;

  const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  if (isMobile) {
    window.location.href = waUrl;
  } else {
    window.open(waUrl, '_blank');
  }
};

function renderWhyList(items) {
  const list = document.getElementById('whyList');
  if (!list || !items?.length) return;
  list.innerHTML = '';
  items.forEach((item) => {
    const badge = ['green', 'orange', 'blue', 'pink'].includes(item.badge) ? item.badge : 'orange';
    const row = document.createElement('div');
    row.className = 'why-item';
    row.innerHTML = `
      ${whyBadgeHTML(badge)}
      <div><div class="why-head">${escapeHtml(item.title)}</div><div class="why-body">${escapeHtml(item.body)}</div></div>`;
    list.appendChild(row);
  });
}

async function loadDostavkaPage() {
  const grid = document.getElementById('menuGrid');
  if (grid) grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:32px;color:var(--text-muted)">Жүктелуде...</div>';

  try {
    const data = await apiGet('/api/menu');
    menuData = data.menuData || {};

    // ТҮЗЕТу: әр тағамға категория + индекс негізінде уникальды кілт беру
    Object.entries(menuData).forEach(([catKey, cat]) => {
      (cat.items || []).forEach((it, idx) => {
        it.emoji = cat.emoji;
        it._cat = catKey;
        // Уникальды кілт: catKey + оригинальды id — duplicate болмас үшін
        it._uniqueKey = catKey + '__' + (it.id || idx);
        if (it.available !== false) {
          it.catalogPrice = Number(it.price) || 0;
          it.branchDiscounts =
            it.branchDiscounts && typeof it.branchDiscounts === 'object' ? it.branchDiscounts : {};
          allItems[it._uniqueKey] = it;
        }
      });
    });

    applyDelivCafeInfo(data.cafe);
    await initBranches(data.branches);
    renderBranchBar();
    renderBranchInfoSection();
    updateWhatsAppPhone();
    renderCategoryCards();
    updateBadge();
  } catch {
    if (grid) grid.innerHTML = '<div style="grid-column:1/-1;text-align:center;padding:32px;color:#EF4444">Жүктелмеді</div>';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.body.dataset.page !== 'dostavka') return;
  document.getElementById('cartFab')?.addEventListener('click', openCart);
  bindDishImageLightbox(document.getElementById('panelBody'));
  bindPanelQtyActions();
  bindCartQtyActions();
  initCartSwipe();
  initPanelSwipe();
  loadDostavkaPage();
});

// ЖАҢА: Panel swipe-to-close
function initPanelSwipe() {
  const panel = document.getElementById('dishPanel');
  const header = panel?.querySelector('.panel-header');
  if (!panel || !header) return;

  let startY = 0;
  let dragging = false;

  const resetPanel = () => {
    panel.classList.remove('dragging');
    panel.style.transform = '';
  };

  const onStart = (clientY) => {
    const body = document.getElementById('panelBody');
    if (body && body.scrollTop > 4) return;
    startY = clientY;
    dragging = true;
    panel.classList.add('dragging');
  };

  const onMove = (clientY) => {
    if (!dragging) return;
    const dy = Math.max(0, clientY - startY);
    panel.style.transform = `translateX(-50%) translateY(${dy}px)`;
  };

  const onEnd = (clientY) => {
    if (!dragging) return;
    dragging = false;
    const dy = clientY - startY;
    resetPanel();
    if (dy > 70) closePanel();
  };

  header.addEventListener('touchstart', (e) => {
    if (e.target.closest('button')) return;
    onStart(e.touches[0].clientY);
  }, { passive: true });
  header.addEventListener('touchmove', (e) => onMove(e.touches[0].clientY), { passive: true });
  header.addEventListener('touchend', (e) => onEnd(e.changedTouches[0].clientY));

  const body = document.getElementById('panelBody');
  if (body) {
    body.addEventListener('touchstart', (e) => {
      if (body.scrollTop > 4) return;
      if (e.target.closest('button, input')) return;
      onStart(e.touches[0].clientY);
    }, { passive: true });
    body.addEventListener('touchmove', (e) => {
      if (!dragging) return;
      onMove(e.touches[0].clientY);
    }, { passive: true });
    body.addEventListener('touchend', (e) => onEnd(e.changedTouches[0].clientY));
  }
}
