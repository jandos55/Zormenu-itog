/** Админ панель (admin-dashboard.html) */
let menuData = {};
let branches = [];
let whyItems = [];
let logoSrc = '';
let idCounter = 1000;
let branchIdCounter = 0;

function genId() {
  return 'item_' + ++idCounter;
}

function getAdminScrollOffset() {
  const tabs = document.querySelector('.tabs-wrap');
  return (tabs?.offsetHeight || 0) + 20;
}

function scrollAdminTo(el) {
  if (!el) return;
  const top = el.getBoundingClientRect().top + window.scrollY - getAdminScrollOffset();
  window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

function showToast(msg, type = 'success') {
  const t = document.getElementById('toast');
  const m = document.getElementById('toastMsg');
  if (!t || !m) return;
  t.className = 'toast ' + type;
  m.textContent = msg;
  t.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.remove('show'), 2800);
}

function scrollTabIntoView(btn) {
  const bar = document.getElementById('tabsBar');
  if (!bar || !btn) return;
  const left = btn.offsetLeft - (bar.clientWidth - btn.offsetWidth) / 2;
  bar.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
}

window.switchTab = function (name, btn) {
  document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
  document.querySelectorAll('.tab-btn:not(.tab-logout)').forEach((b) => b.classList.remove('active'));
  document.getElementById('tab-' + name)?.classList.add('active');
  if (btn && !btn.classList.contains('tab-logout')) {
    btn.classList.add('active');
    scrollTabIntoView(btn);
  }
  if (name === 'report') loadOrderReports();
};

function initAdminPhoneFields() {
  document.querySelectorAll('.phone-field').forEach((el) => bindPhoneInput(el));
}

function renderBranches() {
  const container = document.getElementById('branchesContainer');
  if (!container) return;
  container.innerHTML = '';

  if (!branches.length) {
    container.innerHTML = '<div class="branch-empty">Филиал жоқ — «Жаңа филиал» батырмасын басыңыз</div>';
    return;
  }

  branches.forEach((branch, index) => {
    const card = document.createElement('div');
    card.className = 'branch-admin-card';
    card.dataset.branchIndex = String(index);
    card.innerHTML = `
      <div class="branch-admin-head">
        <div class="branch-admin-title">${escapeHtml(branch.name || 'Жаңа филиал')}</div>
        <div class="branch-admin-actions">
          <button type="button" class="cat-btn cook-link-btn" onclick="copyCookLink(${index})" title="Повар сілтемесі" aria-label="Повар сілтемесі">
            <i class="ti ti-tools-kitchen-2"></i>
          </button>
          <button type="button" class="cat-btn cashier-link-btn" onclick="copyCashierLink(${index})" title="Кассир сілтемесі" aria-label="Кассир сілтемесі">
            <i class="ti ti-cash-register"></i>
          </button>
          <label class="branch-active-toggle" title="Белсенді">
            <input type="checkbox" ${branch.isActive !== false ? 'checked' : ''} onchange="updateBranch(${index}, 'isActive', this.checked)">
            <span>Белсенді</span>
          </label>
          <button type="button" class="cat-btn danger" onclick="deleteBranch(${index})" aria-label="Жою"><i class="ti ti-trash"></i></button>
        </div>
      </div>
      <div class="field-group">
        <label class="field-label">Филиал атауы</label>
        <input class="field-input" type="text" value="${escapeHtml(branch.name || '')}" placeholder="Мысалы: Kausar — Самал"
          oninput="updateBranch(${index}, 'name', this.value)">
      </div>
      <div class="field-group">
        <label class="field-label">2GIS сілтемесі</label>
        <input class="field-input" type="url" value="${escapeHtml(branch.gis2Url || '')}"
          placeholder="https://2gis.kz/shymkent/geo/70000001056417097"
          oninput="updateBranch(${index}, 'gis2Url', this.value)"
          onblur="resolveBranchGis2(${index})">
        <div class="branch-coords-preview" id="branchCoords_${index}">${formatBranchCoordsPreview(branch)}</div>
      </div>
      <div class="field-group">
        <label class="field-label">Мекенжай</label>
        <textarea class="field-input" rows="2" placeholder="Көше, үй"
          oninput="updateBranch(${index}, 'address', this.value)">${escapeHtml(branch.address || '')}</textarea>
      </div>
      <div class="field-group">
        <label class="field-label">Жұмыс уақыты</label>
        <input class="field-input" type="text" value="${escapeHtml(branch.hours || '')}" placeholder="09:00 — 22:00"
          oninput="updateBranch(${index}, 'hours', this.value)">
      </div>
      <div class="field-group">
        <label class="field-label">Телефон</label>
        <input class="field-input phone-field" type="tel" value="${escapeHtml(branch.phone ? formatKzPhone(branch.phone) : '')}" placeholder="7 777 777 77 77"
          oninput="updateBranch(${index}, 'phone', this.value)">
      </div>
      <div class="field-group">
        <label class="field-label">WhatsApp (тапсырыс)</label>
        <input class="field-input phone-field branch-wa-field" type="tel" value="${escapeHtml(branch.whatsapp ? formatKzPhone(branch.whatsapp) : '')}" placeholder="7 777 777 77 77"
          oninput="updateBranch(${index}, 'whatsapp', this.value)">
      </div>
      <div class="field-group">
        <label class="field-label">Жеткізу</label>
        <input class="field-input" type="text" value="${escapeHtml(branch.delivery || '')}" placeholder="Тегін — 3 км"
          oninput="updateBranch(${index}, 'delivery', this.value)">
      </div>
      <div class="field-group">
        <label class="field-label">Мин. тапсырыс</label>
        <input class="field-input" type="text" value="${escapeHtml(branch.minOrder || '')}" placeholder="1500 ₸"
          oninput="updateBranch(${index}, 'minOrder', this.value)">
      </div>
      <div class="field-group">
        <label class="field-label">Жеткізу ескертпесі</label>
        <textarea class="field-input" rows="2"
          oninput="updateBranch(${index}, 'deliveryNote', this.value)">${escapeHtml(branch.deliveryNote || '')}</textarea>
      </div>
      `;
    container.appendChild(card);
  });

  container.querySelectorAll('.phone-field').forEach((el) => bindPhoneInput(el));
}

function formatBranchCoordsPreview(branch) {
  if (branch?.latitude != null && branch?.longitude != null) {
    return `<i class="ti ti-map-pin"></i> lat ${branch.latitude}, lng ${branch.longitude}`;
  }
  if (branch?.gis2Url) {
    return 'Сілтемеден координат алынады...';
  }
  return '2GIS сілтемесін қойыңыз — «Сізге жақын» жұмыс істейді';
}

function updateBranchCoordsPreview(index) {
  const el = document.getElementById('branchCoords_' + index);
  if (el) el.innerHTML = formatBranchCoordsPreview(branches[index]);
}

window.resolveBranchGis2 = async function (index) {
  const branch = branches[index];
  if (!branch) return;
  const url = (branch.gis2Url || '').trim();
  if (!url) {
    branch.latitude = null;
    branch.longitude = null;
    updateBranchCoordsPreview(index);
    return;
  }

  const preview = document.getElementById('branchCoords_' + index);
  if (preview) preview.textContent = 'Координат алынып жатыр...';

  try {
    const data = await apiPost('/api/admin/resolve-gis2', { url }, true);
    branch.latitude = data.latitude;
    branch.longitude = data.longitude;
    if (!branch.address?.trim() && data.address) {
      branch.address = data.address;
    }
    renderBranches();
    showToast('Координат алынды ✅', 'success');
  } catch (e) {
    if (e.message === 'AUTH') logout();
    else showToast(e.message || '2GIS қатесі', 'error');
    updateBranchCoordsPreview(index);
  }
};

window.updateBranch = function (index, field, val) {
  if (!branches[index]) return;
  branches[index][field] = val;
  if (field === 'name') {
    const card = document.querySelector(`.branch-admin-card[data-branch-index="${index}"] .branch-admin-title`);
    if (card) card.textContent = val || 'Жаңа филиал';
  }
};

window.addBranch = function () {
  branches.push({
    id: --branchIdCounter,
    name: '',
    address: '',
    hours: '',
    phone: '',
    whatsapp: '',
    delivery: '',
    minOrder: '',
    deliveryNote: '',
    gis2Url: '',
    latitude: null,
    longitude: null,
    isActive: true,
  });
  renderBranches();
  const container = document.getElementById('branchesContainer');
  container?.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  showToast('Жаңа филиал қосылды', 'success');
};

window.deleteBranch = function (index) {
  const name = branches[index]?.name || 'Филиал';
  if (!confirm(`"${name}" филиалын жойғыңыз келе ме?`)) return;
  branches.splice(index, 1);
  renderBranches();
  showToast('Филиал жойылды', 'info');
};

window.copyCookLink = async function (index) {
  const branch = branches[index];
  if (!branch?.id || branch.id <= 0) {
    showToast('Алдымен филиалды сақтаңыз', 'error');
    return;
  }

  let token = branch.cookToken;
  if (!token) {
    try {
      await loadAdminData();
      token = branches[index]?.cookToken;
    } catch {
      /* reload сәтсіз */
    }
  }

  if (!token) {
    showToast('Повар токені жоқ — «Барлығын сақтау» батырмасын басып, бетті жаңартыңыз', 'error');
    return;
  }

  const url = `${window.location.origin}/povar/${branch.id}/${token}`;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(url).then(
      () => showToast('Повар сілтемесі көшірілді ✅', 'success'),
      () => prompt('Повар сілтемесі:', url)
    );
  } else {
    prompt('Повар сілтемесі:', url);
  }
};

window.copyCashierLink = async function (index) {
  const branch = branches[index];
  if (!branch?.id || branch.id <= 0) {
    showToast('Алдымен филиалды сақтаңыз', 'error');
    return;
  }

  let token = branch.cashierToken;
  if (!token) {
    try {
      await loadAdminData();
      token = branches[index]?.cashierToken;
    } catch {
      /* reload сәтсіз */
    }
  }

  if (!token) {
    showToast('Кассир токені жоқ — «Барлығын сақтау» батырмасын басып, бетті жаңартыңыз', 'error');
    return;
  }

  const url = `${window.location.origin}/kassir/${branch.id}/${token}`;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(url).then(
      () => showToast('Кассир сілтемесі көшірілді ✅', 'success'),
      () => prompt('Кассир сілтемесі:', url)
    );
  } else {
    prompt('Кассир сілтемесі:', url);
  }
};

function branchesForSave() {
  return branches.map((b) => ({
    id: b.id > 0 ? b.id : 0,
    name: (b.name || '').trim(),
    address: (b.address || '').trim(),
    hours: (b.hours || '').trim(),
    phone: formatKzPhone((b.phone || '').trim()),
    whatsapp: formatKzPhone((b.whatsapp || '').trim()),
    delivery: (b.delivery || '').trim(),
    minOrder: (b.minOrder || '').trim(),
    deliveryNote: (b.deliveryNote || '').trim(),
    gis2Url: (b.gis2Url || '').trim(),
    latitude: b.latitude,
    longitude: b.longitude,
    isActive: b.isActive !== false,
  })).filter((b) => b.name !== '');
}

function renderCategories() {
  const container = document.getElementById('categoriesContainer');
  if (!container) return;
  container.innerHTML = '';
  Object.keys(menuData).forEach((catKey) => renderCatAccordion(catKey, container));
}

function renderCatAccordion(catKey, container) {
  const cat = menuData[catKey];
  const acc = document.createElement('div');
  acc.className = 'cat-accordion';
  acc.dataset.catKey = catKey;

  const thumb = cat.image
    ? `<img src="${escapeHtml(cat.image)}" alt="">`
    : escapeHtml(cat.emoji || '🍴');

  acc.innerHTML = `
    <div class="cat-acc-header" onclick="toggleAccordion(this)">
      <div class="cat-acc-img" id="catThumb_${catKey}" onclick="event.stopPropagation(); triggerCatImg('${catKey}')">${thumb}</div>
      <div class="cat-acc-info">
        <div class="cat-acc-name" id="catAccName_${catKey}">${escapeHtml(cat.name)}</div>
        <div class="cat-acc-count">${cat.items.length} тағам</div>
      </div>
      <div class="cat-acc-chevron">▾</div>
    </div>
    <div class="cat-acc-body" id="catBody_${catKey}">
      <div class="cat-name-row">
        <div class="cat-name-row-img" onclick="triggerCatImg('${catKey}')">${thumb}</div>
        <input class="cat-name-field" type="text" value="${escapeHtml(cat.name)}" placeholder="Бөлім атауы"
          oninput="updateCatName('${catKey}', this.value)">
        <button type="button" class="cat-btn danger" onclick="deleteCategory('${catKey}')" aria-label="Жою"><i class="ti ti-trash"></i></button>
      </div>
      <div class="dishes-header">
        <div class="dishes-title">Тағамдар</div>
      </div>
      <div class="dish-list" id="dishList_${catKey}"></div>
      <button type="button" class="btn-add-dish btn-add-dish-bottom" onclick="addDish('${catKey}')"><i class="ti ti-plus"></i> Тағам қосу</button>
    </div>`;

  container.appendChild(acc);
  renderDishes(catKey);
}

window.toggleAccordion = function (header) {
  const body = header.nextElementSibling;
  const isOpen = header.classList.contains('open');
  document.querySelectorAll('.cat-acc-header.open').forEach((h) => {
    h.classList.remove('open');
    h.nextElementSibling?.classList.remove('open');
  });
  if (!isOpen) {
    header.classList.add('open');
    body?.classList.add('open');
  }
};

window.updateCatName = function (catKey, val) {
  menuData[catKey].name = val;
  const el = document.getElementById('catAccName_' + catKey);
  if (el) el.textContent = val || '(Атауы жоқ)';
};

window.deleteCategory = function (catKey) {
  if (!confirm(`"${menuData[catKey].name}" бөлімін жойғыңыз келе ме?`)) return;
  delete menuData[catKey];
  renderCategories();
  showToast('Бөлім жойылды', 'info');
};

window.addCategory = function () {
  const key = 'cat_' + genId();
  menuData[key] = { name: 'Жаңа бөлім', emoji: '🍴', image: '', items: [] };
  const container = document.getElementById('categoriesContainer');
  renderCatAccordion(key, container);
  const acc = container.lastElementChild;
  acc?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  toggleAccordion(acc.querySelector('.cat-acc-header'));
  showToast('Жаңа бөлім қосылды', 'success');
};

function renderDishes(catKey) {
  const list = document.getElementById('dishList_' + catKey);
  if (!list) return;
  list.innerHTML = '';
  menuData[catKey].items.forEach((dish) => list.appendChild(createDishEl(catKey, dish)));
}

function normalizeDishBranchDiscounts(dish) {
  const base = Math.max(0, parseInt(dish.price, 10) || 0);
  const clean = {};
  Object.entries(dish.branchDiscounts || {}).forEach(([bid, sale]) => {
    const s = parseInt(sale, 10);
    if (!Number.isFinite(s) || s <= 0) return;
    if (base > 0 && s >= base) return;
    clean[String(bid)] = s;
  });
  dish.branchDiscounts = clean;
  return clean;
}

function dishHasBranchDiscounts(dish) {
  const base = Math.max(0, parseInt(dish.price, 10) || 0);
  return Object.values(dish.branchDiscounts || {}).some((v) => {
    const sale = Number(v);
    return sale > 0 && (base <= 0 || sale < base);
  });
}

function syncDishDiscountInputs(catKey, dishId) {
  const dish = menuData[catKey]?.items.find((d) => d.id === dishId);
  if (!dish) return;
  if (!dish.branchDiscounts) dish.branchDiscounts = {};
  const base = Math.max(0, parseInt(dish.price, 10) || 0);
  const card = document.querySelector(
    `#dishList_${catKey} .dish-admin-card[data-dish-id="${dishId}"]`
  );
  card?.querySelectorAll('.dish-discount-input').forEach((input) => {
    const branchId = input.dataset.branchId;
    if (!branchId) return;
    const raw = String(input.value ?? '').trim();
    if (!raw) {
      delete dish.branchDiscounts[branchId];
      delete dish.branchDiscounts[String(branchId)];
      return;
    }
    const sale = parseInt(raw, 10);
    if (!Number.isFinite(sale) || sale <= 0 || (base > 0 && sale >= base)) {
      delete dish.branchDiscounts[branchId];
      delete dish.branchDiscounts[String(branchId)];
    } else {
      dish.branchDiscounts[String(branchId)] = sale;
    }
  });
  normalizeDishBranchDiscounts(dish);
}

function updateDiscountBlockState(catKey, dishId) {
  const dish = menuData[catKey]?.items.find((d) => d.id === dishId);
  const block = document.querySelector(
    `#dishList_${catKey} .dish-admin-card[data-dish-id="${dishId}"] .dish-discount-block`
  );
  if (block && dish) {
    block.classList.toggle('has-discount', dishHasBranchDiscounts(dish));
    block.classList.toggle('dirty', !!dish._discountDirty);
  }
}

function dishDiscountBlockHTML(catKey, dish) {
  if (!branches.length) return '';

  const basePrice = Math.max(0, parseInt(dish.price, 10) || 0);
  const discounts = dish.branchDiscounts || {};
  const rows = branches
    .map((b) => {
      let showVal = discounts[b.id] ?? discounts[String(b.id)] ?? '';
      if (showVal === '' || showVal == null) {
        showVal = '';
      } else if (basePrice > 0 && Number(showVal) >= basePrice) {
        showVal = '';
      }
      return `
        <div class="dish-discount-row">
          <span class="dish-discount-branch">${escapeHtml(b.name || 'Филиал')}</span>
          <div class="dish-discount-field">
            ${basePrice > 0 ? `<span class="dish-discount-base">${formatPrice(basePrice)}</span><span class="dish-discount-arrow">→</span>` : ''}
            <input type="number" class="dish-discount-input" data-branch-id="${b.id}" min="0"
              ${basePrice > 0 ? `max="${basePrice - 1}"` : ''} step="1"
              placeholder="${basePrice > 0 ? String(basePrice) : '—'}" value="${showVal !== '' && showVal != null ? showVal : ''}"
              oninput="updateDishDiscount('${catKey}','${dish.id}',${b.id},this.value)"
              onblur="finalizeDishDiscount('${catKey}','${dish.id}',${b.id},this.value)">
            <span>₸</span>
          </div>
        </div>`;
    })
    .join('');

  const hasAny = dishHasBranchDiscounts(dish);

  return `
    <div class="dish-discount-block${hasAny ? ' has-discount' : ''}">
      <button type="button" class="dish-discount-toggle" onclick="toggleDishDiscountBlock(this)">
        <span class="dish-discount-toggle-left">
          <i class="ti ti-discount-2"></i> Филиал жеңілдігі
        </span>
        <i class="ti ti-chevron-down dish-discount-chevron"></i>
      </button>
      <div class="dish-discount-panel">
        <div class="dish-discount-list">${rows}</div>
        <button type="button" class="dish-discount-save" onclick="saveDishDiscounts('${catKey}','${dish.id}')">
          <i class="ti ti-device-floppy"></i> Сақтау
        </button>
      </div>
    </div>`;
}

window.toggleDishDiscountBlock = function (btn) {
  const block = btn.closest('.dish-discount-block');
  if (!block) return;
  const willOpen = !block.classList.contains('open');
  document.querySelectorAll('.dish-discount-block.open').forEach((el) => el.classList.remove('open'));
  if (willOpen) block.classList.add('open');
};

window.updateDishDiscount = function (catKey, dishId, branchId, val) {
  const dish = menuData[catKey]?.items.find((d) => d.id === dishId);
  if (!dish) return;
  if (!dish.branchDiscounts) dish.branchDiscounts = {};
  dish._discountDirty = true;
  const raw = String(val ?? '').trim();
  if (!raw) return;
  const base = Math.max(0, parseInt(dish.price, 10) || 0);
  const sale = parseInt(raw, 10);
  if (!Number.isFinite(sale) || sale <= 0 || (base > 0 && sale >= base)) return;
  dish.branchDiscounts[String(branchId)] = sale;
  updateDiscountBlockState(catKey, dishId);
};

window.finalizeDishDiscount = function (catKey, dishId, branchId, val) {
  const dish = menuData[catKey]?.items.find((d) => d.id === dishId);
  if (!dish) return;
  if (!dish.branchDiscounts) dish.branchDiscounts = {};
  const base = Math.max(0, parseInt(dish.price, 10) || 0);
  const raw = String(val ?? '').trim();
  if (!raw) {
    delete dish.branchDiscounts[branchId];
    delete dish.branchDiscounts[String(branchId)];
  } else {
    const sale = parseInt(raw, 10);
    if (!Number.isFinite(sale) || sale <= 0 || (base > 0 && sale >= base)) {
      delete dish.branchDiscounts[branchId];
      delete dish.branchDiscounts[String(branchId)];
    } else {
      dish.branchDiscounts[String(branchId)] = sale;
    }
  }
  updateDiscountBlockState(catKey, dishId);
};

window.saveDishDiscounts = async function (catKey, dishId) {
  const dish = menuData[catKey]?.items.find((d) => d.id === dishId);
  if (!dish) return;

  const base = Math.max(0, parseInt(dish.price, 10) || 0);
  if (base <= 0) {
    showToast('Алдымен негізгі бағаны енгізіңіз', 'error');
    return;
  }

  syncDishDiscountInputs(catKey, dishId);

  const btn = document.querySelector(
    `#dishList_${catKey} .dish-admin-card[data-dish-id="${dishId}"] .dish-discount-save`
  );
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<i class="ti ti-loader"></i> Сақталуда...';
  }

  try {
    const result = await apiPost(
      '/api/admin/dish-discounts',
      {
        dishKey: dish.id,
        branchDiscounts: normalizeDishBranchDiscounts(dish),
      },
      true
    );
    dish.branchDiscounts = result.branchDiscounts || dish.branchDiscounts;
    dish._discountDirty = false;
    updateDiscountBlockState(catKey, dishId);
    showToast('Филиал жеңілдігі сақталды ✅', 'success');
  } catch (e) {
    if (e.message === 'AUTH') logout();
    else showToast(e.message || 'Сақтау қатесі', 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<i class="ti ti-device-floppy"></i> Сақтау';
    }
  }
};

function createDishEl(catKey, dish) {
  const el = document.createElement('div');
  el.className = 'dish-admin-card';
  el.dataset.dishId = dish.id;
  const img = dish.image
    ? `<img src="${escapeHtml(dish.image)}" alt="">`
    : `<span>${escapeHtml(dish.emoji || '🍽️')}</span>`;
  el.innerHTML = `
    <div class="dish-admin-top">
      <div class="dish-img-upload" onclick="triggerDishImg('${catKey}','${dish.id}')">${img}
        <div class="dish-img-overlay"><i class="ti ti-camera"></i></div>
      </div>
      <div class="dish-fields">
        <input class="dish-name-input" type="text" value="${escapeHtml(dish.name)}" placeholder="Тағам атауы"
          oninput="updateDish('${catKey}','${dish.id}','name',this.value)">
        <input class="dish-ingr-input" type="text" value="${escapeHtml(dish.ingredients || '')}" placeholder="Құрамы..."
          oninput="updateDish('${catKey}','${dish.id}','ingredients',this.value)">
      </div>
    </div>
    <div class="dish-admin-bottom">
      <div class="price-wrap">
        <input class="dish-price-input" type="number" value="${dish.price || 0}" min="0"
          oninput="updateDish('${catKey}','${dish.id}','price',+this.value)"
          onfocus="if(+this.value===0)this.value=''"
          onblur="if(this.value===''||isNaN(+this.value))this.value=0">
        <span class="currency">₸</span>
      </div>
      <label style="font-size:11px;display:flex;align-items:center;gap:4px">
        <input type="checkbox" ${dish.available !== false ? 'checked' : ''}
          onchange="updateDish('${catKey}','${dish.id}','available',this.checked)"> Бар
      </label>
      <button type="button" class="dish-delete-btn" onclick="deleteDish('${catKey}','${dish.id}')"><i class="ti ti-trash"></i></button>
    </div>
    ${dishDiscountBlockHTML(catKey, dish)}`;
  return el;
}

window.updateDish = function (catKey, dishId, field, val) {
  const dish = menuData[catKey]?.items.find((d) => d.id === dishId);
  if (!dish) return;
  dish[field] = val;
  if (field === 'price' && dish.branchDiscounts) {
    const base = Math.max(0, parseInt(val, 10) || 0);
    Object.keys(dish.branchDiscounts).forEach((key) => {
      if (base <= 0 || Number(dish.branchDiscounts[key]) >= base) {
        delete dish.branchDiscounts[key];
      }
    });
    const block = document.querySelector(
      `#dishList_${catKey} .dish-admin-card[data-dish-id="${dishId}"] .dish-discount-block`
    );
    if (block) {
      block.classList.toggle('has-discount', dishHasBranchDiscounts(dish));
    }
  }
};

window.addDish = function (catKey) {
  const newDish = { id: genId(), name: '', ingredients: '', price: 0, emoji: '🍽️', image: '', available: true, branchDiscounts: {} };
  menuData[catKey].items.push(newDish);
  const list = document.getElementById('dishList_' + catKey);
  const card = createDishEl(catKey, newDish);
  list?.appendChild(card);
  updateCatCount(catKey);
  showToast('Тағам қосылды', 'success');
  requestAnimationFrame(() => {
    scrollAdminTo(card);
    setTimeout(() => {
      card.querySelector('.dish-name-input')?.focus({ preventScroll: true });
    }, 350);
  });
};

window.deleteDish = function (catKey, dishId) {
  menuData[catKey].items = menuData[catKey].items.filter((d) => d.id !== dishId);
  renderDishes(catKey);
  updateCatCount(catKey);
};

function updateCatCount(catKey) {
  const acc = document.querySelector(`.cat-accordion[data-cat-key="${catKey}"]`);
  const countEl = acc?.querySelector('.cat-acc-count');
  if (countEl) countEl.textContent = menuData[catKey].items.length + ' тағам';
}

let _pendingCatKey = null;
let _pendingDishCatKey = null;
let _pendingDishId = null;

window.triggerCatImg = function (catKey) {
  _pendingCatKey = catKey;
  document.getElementById('catImgInput')?.click();
};

window.triggerDishImg = function (catKey, dishId) {
  _pendingDishCatKey = catKey;
  _pendingDishId = dishId;
  document.getElementById('dishImgInput')?.click();
};

async function handleImageFile(file, onUrl, options = {}) {
  try {
    const { url } = await uploadImage(file, options);
    onUrl(url);
    showToast('Сурет жүктелді', 'success');
  } catch (e) {
    showToast(e.message || 'Жүктеу қатесі', 'error');
  }
}

window.uploadLogo = function (e) {
  const file = e.target.files?.[0];
  if (!file) return;
  handleImageFile(file, (url) => {
    logoSrc = url;
    const img = document.getElementById('logoImg');
    const emoji = document.getElementById('logoEmoji');
    if (img) {
      img.src = url;
      img.style.display = 'block';
    }
    if (emoji) emoji.style.display = 'none';
  }, { allowTransparency: true });
  e.target.value = '';
};

function renderWhyEditor() {
  const box = document.getElementById('whyEditor');
  if (!box) return;
  box.innerHTML = '';
  whyItems.forEach((item, i) => {
    const row = document.createElement('div');
    row.className = 'admin-card';
    row.style.marginBottom = '12px';
    row.innerHTML = `
      <div class="field-group">
        <label class="field-label">Тақырып ${i + 1}</label>
        <input class="field-input why-title" data-i="${i}" value="${escapeHtml(item.title || '')}">
      </div>
      <div class="field-group">
        <label class="field-label">Мәтін</label>
        <textarea class="field-input why-body" data-i="${i}" rows="2">${escapeHtml(item.body || '')}</textarea>
      </div>
      <div class="field-group">
        <label class="field-label">Түс</label>
        <select class="field-input why-badge" data-i="${i}">
          <option value="green" ${item.badge === 'green' ? 'selected' : ''}>Жасыл</option>
          <option value="orange" ${item.badge === 'orange' ? 'selected' : ''}>Қызғылт</option>
          <option value="blue" ${item.badge === 'blue' ? 'selected' : ''}>Көк</option>
          <option value="pink" ${item.badge === 'pink' ? 'selected' : ''}>Қызыл</option>
        </select>
      </div>`;
    box.appendChild(row);
  });
}

function collectWhyItems() {
  return [...document.querySelectorAll('#whyEditor .admin-card')].map((row, i) => ({
    title: row.querySelector('.why-title')?.value.trim() || '',
    body: row.querySelector('.why-body')?.value.trim() || '',
    badge: row.querySelector('.why-badge')?.value || 'orange',
  }));
}

function menuDataForSave() {
  const copy = JSON.parse(JSON.stringify(menuData));
  Object.values(copy).forEach((cat) => {
    (cat.items || []).forEach((d) => {
      d.desc = d.ingredients || d.desc || '';
      delete d.ingredients;
      delete d._dbId;
      delete d._discountDirty;
      normalizeDishBranchDiscounts(d);
    });
    delete cat._dbId;
    delete cat.sort_order;
  });
  return copy;
}

function buildSavePayload() {
  return {
    cafeName: document.getElementById('cafeName')?.value.trim(),
    cafeSubtitle: document.getElementById('cafeSubtitle')?.value.trim(),
    logoSrc: logoSrc || document.getElementById('logoImg')?.src || '',
    address: document.getElementById('infoAddress')?.value.trim(),
    hours: document.getElementById('infoHours')?.value.trim(),
    phone: formatKzPhone(document.getElementById('infoPhone')?.value.trim()),
    delivery: document.getElementById('infoDelivery')?.value.trim(),
    minOrder: document.getElementById('infoMinOrder')?.value.trim(),
    deliveryNote: document.getElementById('infoDeliveryNote')?.value.trim(),
    whatsapp: formatKzPhone(document.getElementById('infoWhatsapp')?.value.trim()),
    footerText: document.getElementById('infoFooter')?.value.trim(),
    whyItems: collectWhyItems(),
    branches: branchesForSave(),
    menuData: menuDataForSave(),
  };
}

async function persistMenuToServer() {
  await apiPost('/api/admin/save', buildSavePayload(), true);
}

window.saveAll = async function () {
  const saveBtn = document.querySelector('.btn-save-main');
  const headerBtn = document.querySelector('.header-save-btn');
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.textContent = 'Сақталуда...';
  }
  if (headerBtn) headerBtn.disabled = true;

  try {
    await persistMenuToServer();
    await loadAdminData();
    Object.values(menuData).forEach((cat) => {
      (cat.items || []).forEach((d) => {
        delete d._discountDirty;
      });
    });
    document.querySelectorAll('.dish-discount-block.dirty').forEach((el) => el.classList.remove('dirty'));
    showToast('Барлық өзгерістер сақталды ✅', 'success');
  } catch (e) {
    if (e.message === 'AUTH') logout();
    else showToast(e.message || 'Сақтау қатесі', 'error');
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.innerHTML = '<i class="ti ti-device-floppy"></i> Барлығын сақтау';
    }
    if (headerBtn) headerBtn.disabled = false;
  }
};

function currentYearMonth() {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}`;
}

const reportState = {
  period: 'daily',
  month: currentYearMonth(),
  selectedDate: '',
  dayModalBranchKey: '',
  dayModalListType: 'orders',
  dayModalCache: null,
  chart: null,
  loading: false,
};

function branchReportKey(report) {
  if (!report) return '';
  return report.branchId > 0 ? String(report.branchId) : `name:${report.branchName || 'unknown'}`;
}

const MONTH_NAMES_KK = [
  'Қаңтар', 'Ақпан', 'Наурыз', 'Сәуір', 'Мамыр', 'Маусым',
  'Шілде', 'Тамыз', 'Қыркүйек', 'Қазан', 'Қараша', 'Желтоқсан',
];

function formatReportDate(iso, timeOnly = false) {
  if (!iso) return '—';
  const d = new Date(iso.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return iso;
  if (timeOnly) {
    return d.toLocaleString('kk-KZ', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleString('kk-KZ', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatReportDayTitle(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T12:00:00');
  return d.toLocaleDateString('kk-KZ', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function shortRevenue(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace('.0', '') + 'M';
  if (n >= 1000) return Math.round(n / 1000) + 'K';
  return String(n);
}

function renderReportPeriod(prefix, data) {
  const totalEl = document.getElementById(prefix + 'Total');
  const countEl = document.getElementById(prefix + 'Count');
  if (!totalEl || !countEl) return;
  const count = data?.count || 0;
  const total = data?.total || 0;
  totalEl.textContent = formatPrice(total) + ' ₸';
  countEl.textContent = count + ' тапсырыс';
}

function renderGrowthBadge(elId, growth) {
  const el = document.getElementById(elId);
  if (!el || !growth) {
    if (el) el.innerHTML = '';
    return;
  }
  const dir = growth.direction || 'neutral';
  const icon = dir === 'up' ? 'ti-trending-up' : dir === 'down' ? 'ti-trending-down' : 'ti-minus';
  const cls = dir === 'up' ? 'up' : dir === 'down' ? 'down' : 'neutral';
  const val = growth.value || 0;
  el.className = 'crm-growth ' + cls;
  el.innerHTML = `<i class="ti ${icon}"></i> ${val}%`;
}

function renderKpis(kpis) {
  const rev = document.getElementById('kpiTodayRevenue');
  const ord = document.getElementById('kpiTodayOrders');
  const avg = document.getElementById('kpiAvgCheck');
  const dish = document.getElementById('kpiTopDish');
  if (rev) rev.textContent = formatPrice(kpis?.todayRevenue || 0) + ' ₸';
  if (ord) ord.textContent = String(kpis?.todayOrders || 0);
  if (avg) avg.textContent = formatPrice(kpis?.avgCheck || 0) + ' ₸';
  if (dish) {
    const top = kpis?.topDish;
    dish.textContent = top?.name ? `${top.name} (${top.qty})` : '—';
    dish.title = top?.name || '';
  }
}

function renderCalendar(days) {
  const cal = document.getElementById('reportCalendar');
  const label = document.getElementById('calMonthLabel');
  if (!cal) return;

  const [y, m] = reportState.month.split('-').map(Number);
  if (label) label.textContent = `${MONTH_NAMES_KK[m - 1]} ${y}`;

  if (!days?.length) {
    cal.innerHTML = '<div class="report-empty crm-cal-msg">Дерек жоқ</div>';
    return;
  }

  const firstDow = new Date(y, m - 1, 1).getDay();
  const offset = firstDow === 0 ? 6 : firstDow - 1;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  cal.innerHTML = '';

  for (let i = 0; i < offset; i++) {
    const blank = document.createElement('div');
    blank.className = 'crm-cal-day empty';
    cal.appendChild(blank);
  }

  days.forEach((day) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'crm-cal-day';
    if (day.level && day.level !== 'none') btn.classList.add('crm-cal-day--' + day.level);
    if (day.date === today) btn.classList.add('today');
    if (day.date === reportState.selectedDate) btn.classList.add('selected');

    btn.innerHTML = `
      <span class="crm-cal-num">${day.day}</span>
      ${day.total > 0 ? `<span class="crm-cal-rev">${shortRevenue(day.total)}</span>` : ''}
      ${day.count > 0 ? `<span class="crm-cal-cnt">${day.count} тап.</span>` : ''}`;

    btn.addEventListener('click', () => openDayModal(day.date));
    cal.appendChild(btn);
  });
}

function orderSourceTag(source) {
  if (source === 'website') return '<span class="report-order-tag"><i class="ti ti-world"></i> Сайт</span>';
  return '<span class="report-order-tag"><i class="ti ti-brand-whatsapp"></i> WA</span>';
}

function deliveryTypeTag(type) {
  if (type === 'pickup') return '<span class="report-order-tag"><i class="ti ti-shopping-bag"></i> Самовывоз</span>';
  return '<span class="report-order-tag"><i class="ti ti-truck-delivery"></i> Жеткізу</span>';
}

function renderOrderCard(order, isReturn = false) {
  const itemsHtml = (order.items || [])
    .map((it) => `${escapeHtml(it.name)} × ${it.qty} — ${formatPrice(it.line_total || it.price * it.qty)} ₸`)
    .join('<br>');

  const el = document.createElement('div');
  el.className = 'report-order' + (isReturn ? ' report-order--return' : '');
  el.innerHTML = `
    <div class="report-order-top">
      <div class="report-order-sum">${formatPrice(order.total)} ₸</div>
      <div class="report-order-date">${formatReportDate(order.createdAt, true)}</div>
    </div>
    ${isReturn ? '<div class="report-order-return-tag"><i class="ti ti-arrow-back-up"></i> Қайтару</div>' : ''}
    <div class="report-order-name">${escapeHtml(order.name)}</div>
    <div class="report-order-meta">
      <span><i class="ti ti-phone"></i> ${escapeHtml(formatKzPhone(order.phone))}</span>
      <span><i class="ti ti-map-pin"></i> ${escapeHtml(order.address)}</span>
      ${order.comment ? `<span><i class="ti ti-message"></i> ${escapeHtml(order.comment)}</span>` : ''}
      ${orderSourceTag(order.source)}
      ${deliveryTypeTag(order.deliveryType)}
    </div>
    <div class="report-order-items">${itemsHtml || '—'}</div>`;
  return el;
}

function groupOrdersByBranch(orders) {
  const groups = new Map();

  orders.forEach((order) => {
    const id = order.branchId || 0;
    const key = id > 0 ? String(id) : `name:${order.branchName || 'unknown'}`;
    const name = order.branchName || 'Филиал көрсетілмеген';

    if (!groups.has(key)) {
      groups.set(key, { branchId: id, name, orders: [], total: 0 });
    }
    const g = groups.get(key);
    g.orders.push(order);
    g.total += order.total || 0;
  });

  return [...groups.values()].sort((a, b) => b.total - a.total);
}

function pickDefaultDayBranchKey(reports, orderMap) {
  const withOrders = reports.find((r) => (orderMap.get(branchReportKey(r)) || []).length > 0);
  if (withOrders) return branchReportKey(withOrders);
  return reports.length ? branchReportKey(reports[0]) : '';
}

function renderDayModalSummary(report, returnOrders = null) {
  const summary = document.getElementById('dayModalSummary');
  if (!summary) return;

  if (!report && !returnOrders) {
    summary.innerHTML = '';
    return;
  }

  if (reportState.dayModalListType === 'returns' && returnOrders) {
    const count = returnOrders.length;
    const total = returnOrders.reduce((s, o) => s + (o.total || 0), 0);
    summary.innerHTML = `
      <div class="crm-sheet-sum-item">
        <div class="crm-sheet-sum-val">${formatPrice(total)} ₸</div>
        <div class="crm-sheet-sum-lbl">Қайтару сомасы</div>
      </div>
      <div class="crm-sheet-sum-item">
        <div class="crm-sheet-sum-val">${count}</div>
        <div class="crm-sheet-sum-lbl">Қайтару</div>
      </div>`;
    return;
  }

  if (!report) {
    summary.innerHTML = '';
    return;
  }

  const count = report.count || 0;
  const total = report.total || 0;
  const avg = report.avgCheck || (count > 0 ? Math.round(total / count) : 0);

  summary.innerHTML = `
    <div class="crm-sheet-sum-item">
      <div class="crm-sheet-sum-val">${formatPrice(total)} ₸</div>
      <div class="crm-sheet-sum-lbl">Табыс</div>
    </div>
    <div class="crm-sheet-sum-item">
      <div class="crm-sheet-sum-val">${count}</div>
      <div class="crm-sheet-sum-lbl">Тапсырыс</div>
    </div>
    <div class="crm-sheet-sum-item">
      <div class="crm-sheet-sum-val">${formatPrice(avg)} ₸</div>
      <div class="crm-sheet-sum-lbl">Орташа чек</div>
    </div>`;
}

function renderDayModalBranchTabs(reports) {
  const wrap = document.getElementById('dayModalBranchTabsWrap');
  const tabs = document.getElementById('dayModalBranchTabs');
  if (!wrap || !tabs) return;

  if (!reports.length) {
    wrap.hidden = true;
    tabs.innerHTML = '';
    return;
  }

  wrap.hidden = false;
  tabs.innerHTML = '';

  reports.forEach((report) => {
    const key = branchReportKey(report);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'crm-branch-tab' + (key === reportState.dayModalBranchKey ? ' active' : '');
    btn.dataset.branchKey = key;
    btn.innerHTML = `
      <span class="crm-branch-tab-name">${escapeHtml(report.branchName)}</span>
      <span class="crm-branch-tab-meta">${report.count} тап. · ${shortRevenue(report.total)}</span>`;
    btn.addEventListener('click', () => switchDayModalBranch(key));
    tabs.appendChild(btn);
  });
}

function scrollDayBranchTabIntoView(key) {
  const btn = document.querySelector(`.crm-branch-tab[data-branch-key="${CSS.escape(key)}"]`);
  btn?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}

function switchDayModalBranch(key) {
  if (!key || reportState.dayModalBranchKey === key) return;
  reportState.dayModalBranchKey = key;
  renderDayModalBranchContent();
  scrollDayBranchTabIntoView(key);
}

function switchDayModalListType(type) {
  if (!type || reportState.dayModalListType === type) return;
  reportState.dayModalListType = type;
  document.querySelectorAll('.crm-list-type-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.listType === type);
  });
  renderDayModalBranchContent();
}

function renderDayModalBranchContent() {
  const cache = reportState.dayModalCache;
  const list = document.getElementById('dayModalOrders');
  if (!cache || !list) return;

  const report = cache.reports.find((r) => branchReportKey(r) === reportState.dayModalBranchKey);
  const isReturns = reportState.dayModalListType === 'returns';
  const branchOrders = isReturns
    ? cache.returnMap.get(reportState.dayModalBranchKey) || []
    : cache.orderMap.get(reportState.dayModalBranchKey) || [];

  document.querySelectorAll('.crm-branch-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.branchKey === reportState.dayModalBranchKey);
  });

  renderDayModalSummary(report, isReturns ? branchOrders : null);

  list.innerHTML = '';
  if (!branchOrders.length) {
    list.innerHTML = `<div class="report-empty">${isReturns ? 'Бұл күні қайтару жоқ' : 'Бұл күні тапсырыс жоқ'}</div>`;
    return;
  }
  branchOrders.forEach((order) => list.appendChild(renderOrderCard(order, isReturns)));
}

function renderDayModalOrders(orders, dateStr, branchReports, returns = []) {
  const list = document.getElementById('dayModalOrders');
  const title = document.getElementById('dayModalTitle');
  const sub = document.getElementById('dayModalSub');
  const tabsWrap = document.getElementById('dayModalBranchTabsWrap');
  const typeWrap = document.getElementById('dayModalListTypeWrap');
  if (!list) return;

  if (title) title.textContent = formatReportDayTitle(dateStr);

  const total = orders.reduce((s, o) => s + (o.total || 0), 0);
  const count = orders.length;
  const returnTotal = returns.reduce((s, o) => s + (o.total || 0), 0);
  const returnCount = returns.length;

  const reports = branchReports?.length
    ? branchReports
    : groupOrdersByBranch(orders).map((g) => ({
        branchId: g.branchId,
        branchName: g.name,
        count: g.orders.length,
        total: g.total,
        avgCheck: g.orders.length ? Math.round(g.total / g.orders.length) : 0,
      }));

  const orderMap = new Map();
  groupOrdersByBranch(orders).forEach((g) => {
    const key = g.branchId > 0 ? String(g.branchId) : `name:${g.name}`;
    orderMap.set(key, g.orders);
  });

  const returnMap = new Map();
  groupOrdersByBranch(returns).forEach((g) => {
    const key = g.branchId > 0 ? String(g.branchId) : `name:${g.name}`;
    returnMap.set(key, g.orders);
  });

  if (sub) {
    sub.textContent = `${count} тапсырыс · ${formatPrice(total)} ₸ · ${returnCount} қайтару · ${reports.length} филиал`;
  }

  reportState.dayModalCache = { dateStr, reports, orderMap, returnMap, orders, returns };
  reportState.dayModalBranchKey = pickDefaultDayBranchKey(reports, orderMap);
  reportState.dayModalListType = 'orders';

  if (typeWrap) {
    typeWrap.hidden = false;
    document.querySelectorAll('.crm-list-type-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.listType === 'orders');
    });
  }

  if (!reports.length) {
    if (tabsWrap) tabsWrap.hidden = true;
    renderDayModalSummary(null);
    list.innerHTML = '<div class="report-empty">Бұл күні тапсырыс жоқ</div>';
    return;
  }

  renderDayModalBranchTabs(reports);
  renderDayModalBranchContent();
  scrollDayBranchTabIntoView(reportState.dayModalBranchKey);
}

const SHEET_ANIM_MS = 400;
let _sheetCloseTimer = null;

function onSheetTouchMove(e) {
  // Sheet ішінде (табтар, тапсырыс тізімі) сырғытуға рұқсат — тек overlay артқы фонды бұғаттайды
  if (e.target.closest('.crm-sheet')) return;
  e.preventDefault();
}

function lockPageScroll() {
  document.documentElement.classList.add('crm-sheet-open');
  document.body.classList.add('crm-sheet-open');
  document.body.style.overflow = 'hidden';
  document.addEventListener('touchmove', onSheetTouchMove, { passive: false });
}

function unlockPageScroll() {
  document.documentElement.classList.remove('crm-sheet-open');
  document.body.classList.remove('crm-sheet-open');
  document.body.style.overflow = '';
  document.removeEventListener('touchmove', onSheetTouchMove);
}

function playSheetOpen(overlay, sheet) {
  // display block болуын тексер, reflow алу, содан кейін open
  overlay.style.display = '';
  sheet.style.display = '';
  // getBoundingClientRect reflow мәжбүрлейді — transition дұрыс басталады
  void sheet.getBoundingClientRect();
  requestAnimationFrame(() => {
    overlay.classList.add('open');
    sheet.classList.add('open');
  });
}

function openDayModal(dateStr) {
  if (reportState.selectedDate === dateStr && document.getElementById('reportDaySheet')?.classList.contains('open')) return;
  reportState.selectedDate = dateStr;

  const overlay = document.getElementById('reportDayOverlay');
  const sheet = document.getElementById('reportDaySheet');
  const list = document.getElementById('dayModalOrders');
  const summary = document.getElementById('dayModalSummary');
  if (!overlay || !sheet) return;

  clearTimeout(_sheetCloseTimer);
  _sheetCloseTimer = null;

  // Алдымен жабық күйде контентті дайындаймыз
  if (list) list.innerHTML = '<div class="report-empty">Жүктелуде...</div>';
  if (summary) summary.innerHTML = '';
  document.getElementById('dayModalBranchTabsWrap')?.setAttribute('hidden', '');
  document.getElementById('dayModalBranchTabs')?.replaceChildren();

  // Sheet жабық болса — ашу, ашық болса тек контентті жаңарту
  if (!sheet.classList.contains('open')) {
    lockPageScroll();
    overlay.classList.remove('open');
    sheet.classList.remove('open');
    playSheetOpen(overlay, sheet);
  }

  loadOrderReports(dateStr).then((data) => {
    if (data && reportState.selectedDate === dateStr) {
      renderDayModalOrders(
        data.dayOrders || [],
        dateStr,
        data.branchReports || [],
        data.dayReturns || []
      );
    }
  });
}

function closeDayModal() {
  const overlay = document.getElementById('reportDayOverlay');
  const sheet = document.getElementById('reportDaySheet');
  if (!overlay || !sheet || !sheet.classList.contains('open')) return;

  reportState.selectedDate = '';
  reportState.dayModalBranchKey = '';
  reportState.dayModalListType = 'orders';
  reportState.dayModalCache = null;

  // Transition аяқталғанша күту — бірден алып тастамаймыз
  overlay.classList.remove('open');
  sheet.classList.remove('open');

  clearTimeout(_sheetCloseTimer);
  _sheetCloseTimer = setTimeout(() => {
    unlockPageScroll();
    _sheetCloseTimer = null;
  }, SHEET_ANIM_MS);
}

function renderBranchReports(reports, returnSummary) {
  const box = document.getElementById('reportBranchStats');
  if (!box) return;

  if (!reports?.length) {
    box.innerHTML = '<div class="report-empty" style="padding:12px">Филиал жоқ</div>';
    return;
  }

  const hasOrders = reports.some((r) => r.count > 0);
  const hasReturns = reports.some((r) => (r.returnCount || 0) > 0);
  if (!hasOrders && !hasReturns) {
    box.innerHTML = '<div class="report-empty" style="padding:12px">Осы кезеңде тапсырыс жоқ</div>';
    return;
  }

  const returnLine =
    returnSummary && returnSummary.count > 0
      ? `<div class="crm-returns-summary">
          <i class="ti ti-arrow-back-up"></i>
          <span><strong>${returnSummary.count}</strong> қайтару · <strong>${formatPrice(returnSummary.total)} ₸</strong></span>
        </div>`
      : '';

  box.innerHTML =
    returnLine +
    reports
      .map(
        (r) => `
      <div class="crm-branch-stat-row${r.count === 0 && !(r.returnCount > 0) ? ' is-empty' : ''}">
        <div class="crm-branch-stat-name">
          <i class="ti ti-building-store"></i>
          ${escapeHtml(r.branchName)}
        </div>
        <div class="crm-branch-stat-meta">
          <span>${r.count} тап.</span>
          <span class="crm-branch-stat-total">${formatPrice(r.total)} ₸</span>
          ${r.count > 0 ? `<span class="crm-branch-stat-avg">~${formatPrice(r.avgCheck)} ₸</span>` : ''}
          ${r.returnCount > 0 ? `<span class="crm-branch-stat-returns">${r.returnCount} қайтар. · ${formatPrice(r.returnTotal)} ₸</span>` : ''}
        </div>
      </div>`
      )
      .join('');
}

function renderPeakHour(peak) {
  const box = document.getElementById('reportPeakHour');
  if (!box) return;

  const timeEl = box.querySelector('.crm-peak-time');
  const metaEl = box.querySelector('.crm-peak-meta');
  if (!peak?.hour && peak?.hour !== 0) {
    if (timeEl) timeEl.textContent = '—';
    if (metaEl) metaEl.textContent = 'тапсырыс жоқ';
    return;
  }

  if (timeEl) timeEl.textContent = peak.label || '—';
  if (metaEl) metaEl.textContent = `${peak.count} тапсырыс`;
}

function renderChartPanel(data) {
  const panelDaily = document.getElementById('reportPanelDaily');
  const panelChart = document.getElementById('reportPanelChart');
  const title = document.getElementById('chartPanelTitle');
  const badge = document.getElementById('chartGrowthBadge');
  const stats = document.getElementById('chartStats');

  if (reportState.period === 'daily') {
    panelDaily?.classList.remove('crm-panel--hidden');
    panelChart?.classList.add('crm-panel--hidden');
    return;
  }

  panelDaily?.classList.add('crm-panel--hidden');
  panelChart?.classList.remove('crm-panel--hidden');

  const isWeekly = reportState.period === 'weekly';
  const monthNav = document.getElementById('chartMonthNav');
  const chartMonthLabel = document.getElementById('chartMonthLabel');
  if (monthNav) monthNav.hidden = isWeekly;
  if (!isWeekly && chartMonthLabel) {
    const [y, m] = reportState.month.split('-').map(Number);
    chartMonthLabel.textContent = `${MONTH_NAMES_KK[m - 1]} ${y}`;
  }
  if (title) {
    title.innerHTML = isWeekly
      ? '<i class="ti ti-chart-line"></i> Апталық табыс'
      : '<i class="ti ti-chart-bar"></i> Айлық табыс';
  }

  const periodData = data.summary?.[reportState.period] || {};
  const growth = periodData.growth?.revenue;
  if (badge) {
    if (growth) {
      const cls = growth.direction === 'up' ? 'up' : growth.direction === 'down' ? 'down' : '';
      badge.className = 'crm-growth-badge ' + cls;
      const icon = growth.direction === 'up' ? 'ti-trending-up' : 'ti-trending-down';
      badge.innerHTML = `<i class="ti ${icon}"></i> ${growth.value}%`;
    } else {
      badge.innerHTML = '';
    }
  }

  const chartData = data.chart || [];
  const totalRev = chartData.reduce((s, d) => s + (d.total || 0), 0);
  const totalCnt = chartData.reduce((s, d) => s + (d.count || 0), 0);
  const maxDay = chartData.reduce((best, d) => ((d.total || 0) > (best.total || 0) ? d : best), { total: 0, label: '—' });

  if (stats) {
    stats.innerHTML = `
      <div class="crm-chart-stat">
        <div class="crm-chart-stat-val">${formatPrice(totalRev)} ₸</div>
        <div class="crm-chart-stat-lbl">Жалпы табыс</div>
      </div>
      <div class="crm-chart-stat">
        <div class="crm-chart-stat-val">${totalCnt}</div>
        <div class="crm-chart-stat-lbl">Тапсырыс</div>
      </div>
      <div class="crm-chart-stat">
        <div class="crm-chart-stat-val">${maxDay.label}</div>
        <div class="crm-chart-stat-lbl">Ең жоғары күн</div>
      </div>`;
  }

  drawReportChart(chartData, isWeekly);
}

function drawReportChart(chartData, isWeekly) {
  const canvas = document.getElementById('reportChart');
  if (!canvas || typeof Chart === 'undefined') return;

  if (reportState.chart) {
    reportState.chart.destroy();
    reportState.chart = null;
  }

  const labels = chartData.map((d) => d.label);
  const values = chartData.map((d) => d.total);

  reportState.chart = new Chart(canvas, {
    type: isWeekly ? 'line' : 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Табыс (₸)',
        data: values,
        borderColor: '#F46B1A',
        backgroundColor: isWeekly ? 'rgba(244,107,26,0.12)' : 'rgba(244,107,26,0.75)',
        borderWidth: 2.5,
        fill: isWeekly,
        tension: 0.35,
        pointRadius: isWeekly ? 4 : 0,
        pointBackgroundColor: '#E8510A',
        borderRadius: isWeekly ? 0 : 6,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1A0A02',
          titleFont: { family: 'Nunito', weight: '800' },
          bodyFont: { family: 'Nunito', weight: '700' },
          callbacks: {
            label(ctx) {
              const cnt = chartData[ctx.dataIndex]?.count || 0;
              return [`${formatPrice(ctx.raw)} ₸`, `${cnt} тапсырыс`];
            },
          },
        },
      },
      layout: {
        padding: { bottom: 4, left: 0, right: 0 },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: {
            maxRotation: 0,
            minRotation: 0,
            autoSkip: false,
            font: { family: 'Nunito', size: 11, weight: '700' },
            color: '#8A7A6A',
            padding: 6,
          },
        },
        y: {
          beginAtZero: true,
          grid: { color: 'rgba(232,229,224,0.8)' },
          ticks: {
            font: { family: 'Nunito', size: 9, weight: '700' },
            color: '#8A7A6A',
            callback(v) {
              return shortRevenue(v);
            },
          },
        },
      },
    },
  });
}

function buildReportQuery(dateStr) {
  const params = new URLSearchParams({
    period: reportState.period,
    month: reportState.month,
  });
  if (dateStr) params.set('date', dateStr);
  return '/api/admin/orders/stats?' + params.toString();
}

function applyReportData(data) {
  const summary = data.summary || {};
  renderReportPeriod('reportDaily', summary.daily);
  renderReportPeriod('reportWeekly', summary.weekly);
  renderReportPeriod('reportMonthly', summary.monthly);
  renderGrowthBadge('reportWeeklyGrowth', summary.weekly?.growth?.revenue);
  renderGrowthBadge('reportMonthlyGrowth', summary.monthly?.growth?.revenue);
  renderKpis(data.kpis);
  renderCalendar(data.calendar);
  renderChartPanel(data);
  renderBranchReports(data.branchReports, data.returnSummary);
  renderPeakHour(data.peakHour);
}

async function loadOrderReports(dateStr) {
  if (reportState.loading && !dateStr) return null;
  reportState.loading = true;

  const refreshBtn = document.getElementById('reportRefreshBtn');
  refreshBtn?.classList.add('spinning');

  const cal = document.getElementById('reportCalendar');
  if (!dateStr && cal && reportState.period === 'daily') {
    cal.innerHTML = '<div class="report-empty crm-cal-msg">Жүктелуде...</div>';
  }

  try {
    const data = await apiGet(buildReportQuery(dateStr), true);
    if (!dateStr) applyReportData(data);
    return data;
  } catch (e) {
    if (e.message === 'AUTH') logout();
    else {
      if (!dateStr && cal) cal.innerHTML = '<div class="report-empty crm-cal-msg">Есеп жүктелмеді</div>';
      showToast('Есеп жүктелмеді', 'error');
    }
    return null;
  } finally {
    reportState.loading = false;
    refreshBtn?.classList.remove('spinning');
  }
}

function shiftReportMonth(delta) {
  const [y, m] = reportState.month.split('-').map(Number);
  let newY = y;
  let newM = m + delta;
  if (newM > 12) {
    newM = 1;
    newY += 1;
  } else if (newM < 1) {
    newM = 12;
    newY -= 1;
  }
  reportState.month = `${newY}-${String(newM).padStart(2, '0')}`;
  loadOrderReports();
}

function setReportPeriod(period) {
  reportState.period = period;
  document.querySelectorAll('.crm-period-card').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.period === period);
  });
  loadOrderReports();
}

function initReportUI() {
  document.querySelectorAll('.crm-period-card').forEach((btn) => {
    btn.addEventListener('click', () => setReportPeriod(btn.dataset.period));
  });

  document.getElementById('reportRefreshBtn')?.addEventListener('click', () => loadOrderReports());

  document.getElementById('calPrevMonth')?.addEventListener('click', () => shiftReportMonth(-1));

  document.getElementById('calNextMonth')?.addEventListener('click', () => {
    shiftReportMonth(1);
  });

  document.getElementById('chartPrevMonth')?.addEventListener('click', () => shiftReportMonth(-1));
  document.getElementById('chartNextMonth')?.addEventListener('click', () => shiftReportMonth(1));

  document.getElementById('dayModalClose')?.addEventListener('click', closeDayModal);
  document.getElementById('reportDayOverlay')?.addEventListener('click', closeDayModal);

  document.querySelectorAll('.crm-list-type-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchDayModalListType(btn.dataset.listType));
  });
}

async function loadAdminData() {
  try {
    const data = await apiGet('/api/admin/data', true);

    if (data.cafeName) {
      document.getElementById('cafeName').value = data.cafeName;
    }
    if (data.cafeSubtitle) document.getElementById('cafeSubtitle').value = data.cafeSubtitle;
    if (data.logoSrc) {
      logoSrc = data.logoSrc;
      const logoImg = document.getElementById('logoImg');
      if (logoImg) {
        logoImg.src = data.logoSrc;
        logoImg.style.display = 'block';
        document.getElementById('logoEmoji').style.display = 'none';
      }
    }
    document.getElementById('infoAddress').value = data.address || '';
    document.getElementById('infoHours').value = data.hours || '';
    const phoneEl = document.getElementById('infoPhone');
    if (phoneEl) phoneEl.value = data.phone ? formatKzPhone(data.phone) : '';
    const waEl = document.getElementById('infoWhatsapp');
    if (waEl) waEl.value = data.whatsapp ? formatKzPhone(data.whatsapp) : '';
    document.getElementById('infoDelivery').value = data.delivery || '';
    document.getElementById('infoMinOrder').value = data.minOrder || '';
    document.getElementById('infoDeliveryNote').value = data.deliveryNote || '';
    document.getElementById('infoFooter').value = data.footerText || '';

    whyItems = data.whyItems?.length ? data.whyItems : whyItems;
    renderWhyEditor();

    if (Array.isArray(data.branches)) {
      branches = data.branches.map((b) => ({
        ...b,
        isActive: b.isActive !== false,
      }));
      renderBranches();
    }

    if (data.menuData && Object.keys(data.menuData).length) {
      menuData = data.menuData;
      Object.values(menuData).forEach((cat) => {
        (cat.items || []).forEach((d) => {
          d.ingredients = d.desc || '';
          d.available = d.available !== false;
          if (!d.branchDiscounts || typeof d.branchDiscounts !== 'object') {
            d.branchDiscounts = {};
          } else {
            normalizeDishBranchDiscounts(d);
          }
        });
      });
    }
    renderCategories();
  } catch (e) {
    if (e.message === 'AUTH') logout();
    else showToast('Деректер жүктелмеді', 'error');
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  if (document.body.dataset.page !== 'admin-dashboard') return;

  if (!(await requireAuth())) return;

  document.getElementById('logoutBtn')?.addEventListener('click', logout);

  document.getElementById('catImgInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    const catKey = _pendingCatKey;
    e.target.value = '';
    if (!file || !catKey) return;
    await handleImageFile(file, (url) => {
      menuData[catKey].image = url;
      renderCategories();
    });
  });

  document.getElementById('dishImgInput')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !_pendingDishCatKey || !_pendingDishId) return;
    await handleImageFile(file, (url) => {
      const dish = menuData[_pendingDishCatKey]?.items.find((d) => d.id === _pendingDishId);
      if (dish) {
        dish.image = url;
        renderDishes(_pendingDishCatKey);
      }
    });
  });

  whyItems = [
    { title: '', body: '', badge: 'green' },
    { title: '', body: '', badge: 'orange' },
    { title: '', body: '', badge: 'blue' },
    { title: '', body: '', badge: 'pink' },
  ];

  initAdminPhoneFields();
  initReportUI();
  await loadAdminData();
});
