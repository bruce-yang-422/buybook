const query = document.querySelector('#query');
const dateFrom = document.querySelector('#date-from');
const dateTo = document.querySelector('#date-to');
const filterStatus = document.querySelector('#filter-status');
const filterPlatform = document.querySelector('#filter-platform');
const filterCaptureStage = document.querySelector('#filter-capture-stage');
const filterYear = document.querySelector('#filter-year');
const monthButtons = document.querySelector('#month-buttons');
const drawer = document.querySelector('#order-drawer');
const orderList = document.querySelector('#records');
const summary = document.querySelector('#summary');
const queueStatus = document.querySelector('#queue-status');
const previous = document.querySelector('#previous');
const next = document.querySelector('#next');
const firstPageBtn = document.querySelector('#first-page');
const lastPageBtn = document.querySelector('#last-page');
const pageLabel = document.querySelector('#page');
const erpRangeInfo = document.querySelector('#erp-range-info');
const erpPageSizeSelect = document.querySelector('#erp-page-size');
const downloadAll = document.querySelector('#download-all');
const downloadFiltered = document.querySelector('#download-filtered');
const downloadFilteredLabel = document.querySelector('#download-filtered-label');
const jumpToOrders = document.querySelector('#jump-to-orders');
const viewSubtitle = document.querySelector('#view-subtitle');
const exportReadyCount = document.querySelector('#export-ready-count');
const downloadStatus = document.querySelector('#download-status');
const navOrdersCount = document.querySelector('#nav-orders-count');
const ordersEmpty = document.querySelector('#orders-empty');
const emptyReset = document.querySelector('#empty-reset');
const pagerEl = document.querySelector('#pager');
const platformTabs = [...document.querySelectorAll('[data-platform-tab]')];
const resetPeriodBtn = document.querySelector('#reset-period');
const quickFilterButtons = [...document.querySelectorAll('[data-quick-filter]')];
const allChipCount = document.querySelector('#all-chip-count');
const refundChipCount = document.querySelector('#refund-chip-count');
const incompleteChipCount = document.querySelector('#incomplete-chip-count');
const erpPlatform = document.querySelector('#erp-platform');
const erpDateFrom = document.querySelector('#erp-date-from');
const erpDateTo = document.querySelector('#erp-date-to');
const erpPeriodPresets = [...document.querySelectorAll('[data-erp-period]')];
const sortButtons = [...document.querySelectorAll('[data-sort]')];
const erpSelectAll = document.querySelector('#erp-select-all');
const erpExpandAll = document.querySelector('#erp-expand-all');
const erpExpandSwitch = document.querySelector('#erp-expand-switch');
const erpSelectionBar = document.querySelector('#erp-selection-bar');
const erpSelectionText = document.querySelector('#erp-selection-text');
const erpExportSelected = document.querySelector('#erp-export-selected');
const erpClearSelection = document.querySelector('#erp-clear-selection');
const erpStatCount = document.querySelector('#erp-stat-count');
const erpStatGross = document.querySelector('#erp-stat-gross');
const erpStatRefund = document.querySelector('#erp-stat-refund');
const erpTfoot = document.querySelector('#erp-tfoot');
const tfootPageCount = document.querySelector('#tfoot-page-count');
const tfootGross = document.querySelector('#tfoot-gross');
const tfootRefund = document.querySelector('#tfoot-refund');
const tfootNet = document.querySelector('#tfoot-net');
const resetFiltersBtn = document.querySelector('#reset-filters');
let pageSize = 50;
let erpSortKey = 'orderedAt';
let erpSortDir = 'desc';
let erpPeriodMode = 'all';
let erpTotalPages = 1;
const selectedOrderIds = new Set();
let expandAllMode = false;
const expandedOrderIds = new Set();
const collapsedOrderIds = new Set();

function isOrderExpanded(order) {
  if (!(order.products?.length > 0)) return false;
  return expandAllMode ? !collapsedOrderIds.has(order.id) : expandedOrderIds.has(order.id);
}

function setExpandAll(enabled) {
  expandAllMode = Boolean(enabled);
  expandedOrderIds.clear();
  collapsedOrderIds.clear();
  render();
}
const effectiveStatuses = new Set(['待出貨', '待收貨', '已送達', '訂單已完成']);
const captureStageLabels = {
  list: '清單已取得 · 資料不完整',
  retry: '明細待重試 · 資料不完整',
  detail: '明細已取得',
  index: '僅舊版索引 · 資料不完整'
};
const platformLabels = {
  shopee: '蝦皮購物', pchome: 'PChome 24h購物', momo: 'momo購物網', momoshopplus: 'mo店+'
};
const today = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Taipei', dateStyle: 'short'}).format(new Date());
const [currentYear, currentMonth, currentDay] = today.split('-');
let orders = [];
let storedOrders = [];
let page = 0;
let selectedMonths = new Set([Number(currentMonth)]);
let initialMonth = true;
let archivedCount = 0;
let downloading = false;
let lastMatchedComplete = [];
let lastPageOrders = [];

function monthRange(year, month) {
  const last = new Date(Date.UTC(Number(year), month, 0)).getUTCDate();
  const prefix = `${year}-${String(month).padStart(2, '0')}`;
  return [`${prefix}-01`, `${prefix}-${last}`];
}

function updateYears() {
  const selected = filterYear.value || currentYear;
  const years = new Set([currentYear]);
  if (selected && selected !== 'all') years.add(selected);
  for (const order of orders) {
    const year = order.orderedAt?.match(/^\d{4}(?=-)/)?.[0];
    if (year) years.add(year);
  }
  const sortedYears = [...years].sort((a, b) => Number(b) - Number(a));
  const allOption = document.createElement('option');
  allOption.value = 'all';
  allOption.textContent = '全部年份';
  filterYear.replaceChildren(allOption, ...sortedYears.map(year => {
    const option = document.createElement('option');
    option.value = year;
    option.textContent = `${year} 年`;
    return option;
  }));
  filterYear.value = selected;
  showMonthSelection();
}

function showMonthSelection() {
  const isAllYears = filterYear.value === 'all';
  for (const button of monthButtons.children) {
    const month = Number(button.dataset.month);
    const selected = isAllYears
      ? !month
      : selectedMonths !== null && (month ? selectedMonths.has(month) : !selectedMonths.size);
    button.setAttribute('aria-pressed', String(selected));
  }
  const label = document.querySelector('#month-scope');
  if (isAllYears) {
    const years = [...filterYear.options].map(opt => opt.value).filter(v => /^\d{4}$/.test(v)).sort();
    label.textContent = years.length > 1
      ? `全部年份（${years[0]} ～ ${years.at(-1)}）`
      : '全部年份 · 跨年全部紀錄';
    resetPeriodBtn.textContent = '回到本月';
    resetPeriodBtn.hidden = false;
    return;
  }
  resetPeriodBtn.textContent = '看全部年份';
  resetPeriodBtn.hidden = false;
  if (selectedMonths === null) {
    label.textContent = `自訂日期：${dateFrom.value || '—'} ～ ${dateTo.value || '—'}`;
    return;
  }
  const months = [...selectedMonths].sort((a, b) => a - b);
  if (!months.length) {
    label.textContent = `${filterYear.value} 年全部月份`;
  } else {
    const quarter = months.length === 3 && months[0] % 3 === 1 &&
      months[1] === months[0] + 1 && months[2] === months[0] + 2;
    label.textContent = `${filterYear.value} 年${quarter ? ` Q${Math.ceil(months[0] / 3)}` : ''} · ${months.join('、')} 月`;
  }
}

function applySelectedMonths() {
  const year = filterYear.value;
  if (year === 'all') {
    selectedMonths = new Set();
    dateFrom.value = '';
    dateTo.value = '';
  } else {
    const months = [...selectedMonths].sort((a, b) => a - b);
    dateFrom.value = monthRange(year, months[0] || 1)[0];
    dateTo.value = monthRange(year, months.at(-1) || 12)[1];
  }
  showMonthSelection();
  page = 0;
  render();
}

function pickMonth(month) {
  if (month && filterYear.value === 'all') {
    filterYear.value = [...filterYear.options].find(opt => opt.value !== 'all')?.value || currentYear;
  }
  if (!month || initialMonth || selectedMonths === null) selectedMonths = new Set(month ? [month] : []);
  else if (selectedMonths.has(month)) selectedMonths.delete(month);
  else selectedMonths.add(month);
  initialMonth = false;
  applySelectedMonths();
}

function syncPlatformTabs() {
  const current = filterPlatform.value;
  for (const tab of platformTabs) {
    tab.setAttribute('aria-pressed', String(tab.dataset.platformTab === current));
  }
}

function updatePlatformCounts(customCounts = null) {
  let counts = customCounts;
  if (!counts) {
    counts = {'': 0, shopee: 0, pchome: 0};
    for (const order of orders) {
      if (!inSelectedPeriod(order)) continue;
      counts['']++;
      const p = order.platform || 'shopee';
      if (Object.hasOwn(counts, p)) counts[p]++;
    }
  }
  for (const badge of document.querySelectorAll('[data-count-for]')) {
    const key = badge.dataset.countFor;
    badge.textContent = (counts[key] ?? 0).toLocaleString('zh-TW');
  }
}

function syncQuickChips() {
  const mode = filterCaptureStage.value === 'incomplete' && !filterStatus.value ? 'incomplete'
    : filterStatus.value === '退貨／退款' && !filterCaptureStage.value ? 'refund'
    : filterStatus.value === 'effective' && !filterCaptureStage.value ? 'effective'
    : !filterStatus.value && !filterCaptureStage.value ? 'all' : '';
  for (const button of quickFilterButtons) {
    button.setAttribute('aria-selected', String(button.dataset.quickFilter === mode));
  }
}

function syncErpPeriodButtons() {
  for (const button of erpPeriodPresets) {
    button.setAttribute('aria-pressed', String(button.dataset.erpPeriod === erpPeriodMode));
  }
}

function applyErpPeriodPreset(mode) {
  erpPeriodMode = mode;
  const nowYear = Number(currentYear);
  const nowMonth = Number(currentMonth);
  if (mode === 'all') {
    erpDateFrom.value = '';
    erpDateTo.value = '';
  } else if (mode === 'this-month') {
    const [from, to] = monthRange(nowYear, nowMonth);
    erpDateFrom.value = from;
    erpDateTo.value = to;
  } else if (mode === 'last-month') {
    const prevMonth = nowMonth === 1 ? 12 : nowMonth - 1;
    const prevYear = nowMonth === 1 ? nowYear - 1 : nowYear;
    const [from, to] = monthRange(prevYear, prevMonth);
    erpDateFrom.value = from;
    erpDateTo.value = to;
  } else if (mode === 'last-90') {
    const endDate = new Date(today + 'T00:00:00Z');
    const startDate = new Date(endDate);
    startDate.setUTCDate(startDate.getUTCDate() - 89);
    erpDateFrom.value = startDate.toISOString().slice(0, 10);
    erpDateTo.value = today;
  } else if (mode === 'this-year') {
    erpDateFrom.value = `${nowYear}-01-01`;
    erpDateTo.value = `${nowYear}-12-31`;
  } else if (mode === 'last-year') {
    const prevYear = nowYear - 1;
    erpDateFrom.value = `${prevYear}-01-01`;
    erpDateTo.value = `${prevYear}-12-31`;
  }
  syncErpPeriodButtons();
  page = 0;
  render();
}

function updateFilterIndicators() {
  syncQuickChips();
  syncErpPeriodButtons();
  const hasReconcileFilter = Boolean(
    query.value.trim() || erpPlatform.value || filterStatus.value ||
    filterCaptureStage.value || erpDateFrom.value || erpDateTo.value
  );
  resetFiltersBtn.hidden = !hasReconcileFilter;
}

function resetAllFilters() {
  query.value = '';
  erpPlatform.value = '';
  filterStatus.value = '';
  filterCaptureStage.value = '';
  erpDateFrom.value = '';
  erpDateTo.value = '';
  erpPeriodMode = 'all';
  selectedOrderIds.clear();
  page = 0;
  render();
}

function syncSortIndicators() {
  for (const button of sortButtons) {
    const ind = button.querySelector('.sort-ind');
    if (button.dataset.sort === erpSortKey) {
      ind.textContent = erpSortDir === 'desc' ? '↓' : '↑';
    } else {
      ind.textContent = '';
    }
  }
}

resetPeriodBtn.addEventListener('click', () => {
  if (filterYear.value === 'all') {
    filterYear.value = currentYear;
    selectedMonths = new Set([Number(currentMonth)]);
    initialMonth = true;
  } else {
    filterYear.value = 'all';
    selectedMonths = new Set();
    initialMonth = false;
  }
  applySelectedMonths();
});

for (const button of erpPeriodPresets) {
  button.addEventListener('click', () => applyErpPeriodPreset(button.dataset.erpPeriod));
}

for (const button of sortButtons) {
  button.addEventListener('click', () => {
    const key = button.dataset.sort;
    if (erpSortKey === key) {
      erpSortDir = erpSortDir === 'desc' ? 'asc' : 'desc';
    } else {
      erpSortKey = key;
      erpSortDir = 'desc';
    }
    syncSortIndicators();
    page = 0;
    render();
  });
}

for (const button of quickFilterButtons) {
  button.addEventListener('click', () => {
    const mode = button.dataset.quickFilter;
    if (mode === 'all') {
      filterStatus.value = '';
      filterCaptureStage.value = '';
    } else if (mode === 'effective') {
      filterStatus.value = 'effective';
      filterCaptureStage.value = '';
    } else if (mode === 'refund') {
      filterStatus.value = filterStatus.value === '退貨／退款' ? '' : '退貨／退款';
      filterCaptureStage.value = '';
    } else if (mode === 'incomplete') {
      filterCaptureStage.value = filterCaptureStage.value === 'incomplete' ? '' : 'incomplete';
      filterStatus.value = '';
    }
    page = 0;
    render();
  });
}

for (const tab of platformTabs) {
  tab.addEventListener('click', () => {
    filterPlatform.value = tab.dataset.platformTab;
    syncPlatformTabs();
    page = 0;
    render();
  });
}

jumpToOrders.addEventListener('click', () => {
  erpPlatform.value = filterPlatform.value;
  erpDateFrom.value = dateFrom.value;
  erpDateTo.value = dateTo.value;
  erpPeriodMode = (!dateFrom.value && !dateTo.value) ? 'all' : '';
  page = 0;
  render();
});

erpPlatform.addEventListener('change', () => { page = 0; render(); });
for (const input of [erpDateFrom, erpDateTo]) {
  input.addEventListener('input', () => {
    erpPeriodMode = (!erpDateFrom.value && !erpDateTo.value) ? 'all' : '';
    page = 0;
    render();
  });
}
erpPageSizeSelect.addEventListener('change', () => {
  const val = Number(erpPageSizeSelect.value);
  pageSize = val > 0 ? val : Infinity;
  page = 0;
  render();
});

erpClearSelection.addEventListener('click', () => {
  selectedOrderIds.clear();
  render();
});

erpExportSelected.addEventListener('click', () => {
  if (selectedOrderIds.size) exportOrdersCsv(new Set(selectedOrderIds));
});

resetFiltersBtn.addEventListener('click', resetAllFilters);
emptyReset.addEventListener('click', resetAllFilters);
syncErpPeriodButtons();
syncSortIndicators();

for (let month = 0; month <= 12; month++) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.month = month;
  button.textContent = month ? `${month} 月` : '全部月份';
  button.addEventListener('click', () => pickMonth(month));
  monthButtons.append(button);
}
updateYears();
applySelectedMonths();

function amount(value, currency = 'TWD') {
  if (value === '' || value == null || !Number.isFinite(Number(value))) return '';
  return new Intl.NumberFormat('zh-TW', {
    style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 0
  }).format(Math.round(Number(value)));
}

function billRows(entries) {
  const bill = document.createElement('dl');
  bill.className = 'bill';
  for (const [label, value] of entries) {
    if (!value) continue;
    const term = document.createElement('dt');
    const detail = document.createElement('dd');
    term.textContent = label;
    detail.textContent = value;
    const row = document.createElement('div');
    row.append(term, detail);
    bill.append(row);
  }
  return bill;
}

function shopeeOrderLink(order) {
  if (order.platform === 'pchome' && order.sourceUrl) {
    const link = document.createElement('a');
    link.className = 'order-source-link';
    link.href = order.sourceUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = '在 PChome 查看';
    return link;
  }
  if (!/^\d+$/.test(order.id)) return null;
  const base = 'https://shopee.tw';
  let route = `/user/purchase/order/${order.id}`;
  if (order.route) {
    const match = /^\/user\/purchase\/order\/(\d+)\/?(?:\?[^#]*)?$/.exec(order.route);
    if (match?.[1] === order.id) route = order.route;
  }
  const link = document.createElement('a');
  link.href = base + route;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.className = 'order-source-link';
  link.textContent = '在蝦皮查看';
  return link;
}

function orderParcels(products) {
  const parcels = new Map();
  for (const product of products) {
    const number = String(product.parcelNo || '—');
    if (!parcels.has(number)) parcels.set(number, []);
    parcels.get(number).push(product);
  }
  return [...parcels].sort(([a], [b]) => a.localeCompare(b, 'zh-TW', {numeric: true}))
    .map(([number, items]) => ({
      number,
      items: items.sort((a, b) => (a.lineIndex || 0) - (b.lineIndex || 0)),
      charges: items.find(item => item.paymentRows?.length)?.paymentRows || [],
      subtotal: items.find(item => item.parcelPaidTotal !== '' && item.parcelPaidTotal != null)?.parcelPaidTotal
    }));
}

function chargeAmount(row) {
  return Number(row.type) === 5 && /^-?\d+$/.test(String(row.value)) ? Number(row.value) / 100000 : null;
}

function parcelCard(parcel, order) {
  const currency = order.currency;
  const panel = document.createElement('section');
  panel.className = 'parcel';
  const title = document.createElement('h3');
  title.textContent = '包裹 ' + parcel.number;
  const list = document.createElement('ul');
  for (const product of parcel.items) {
    const item = document.createElement('li');
    const refundTag = productRefundLabel(order, product);
    const name = document.createElement('span');
    name.className = 'parcel-item-name';
    if (refundTag) {
      item.classList.add('is-refunded');
      const badge = document.createElement('span');
      badge.className = 'erp-tag danger item-refund-tag';
      badge.textContent = refundTag;
      const nameText = document.createElement('span');
      nameText.className = 'item-refund-name';
      nameText.textContent = product.name || '商品名稱未取得';
      name.append(badge, nameText);
    } else {
      name.textContent = product.name || '商品名稱未取得';
    }
    const variant = document.createElement('span');
    variant.className = 'muted parcel-item-meta';
    variant.textContent = product.variant || '';
    const price = document.createElement('span');
    price.className = 'number parcel-item-price';
    price.textContent = [product.quantity != null ? '× ' + product.quantity : '', amount(product.unitPrice, currency)]
      .filter(Boolean).join(' · ');
    item.append(name, variant, price);
    list.append(item);
  }
  panel.append(title, list);
  const payment = parcel.charges.map(row => {
    const value = chargeAmount(row);
    return [buyerLabels.charge(row.label), value === null ? String(row.value ?? '') : amount(value, currency)];
  });
  payment.push(['包裹實付小計', amount(parcel.subtotal, currency) || '—']);
  const bill = billRows(payment);
  bill.lastElementChild.classList.add('parcel-total');
  panel.append(bill);
  return panel;
}

function refundEditor(order, trigger) {
  const details = document.createElement('details');
  details.className = 'refund-editor';
  if (order.refundDetectedTotal > 0 && !(order.refundTotal > 0)) {
    details.classList.add('has-detected');
    details.open = true;
  }
  const summary = document.createElement('summary');
  summary.textContent = order.refundTotal > 0 ? '修改已確認退款' : '登記已確認退款';
  const form = document.createElement('form');
  const label = document.createElement('label');
  label.textContent = '累計已完成退款金額';
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  input.max = String(order.paidTotal);
  input.step = '0.01';
  input.required = true;
  input.value = order.refundTotal > 0 ? order.refundTotal : order.refundDetectedTotal || '';
  label.append(input);
  const save = document.createElement('button');
  save.type = 'submit';
  save.textContent = '儲存退款';
  const note = document.createElement('p');
  note.className = 'muted metric-note';
  note.setAttribute('role', 'status');
  note.textContent = order.refundDetectedTotal > 0
    ? `已從蝦皮明細抓到 ${amount(order.refundDetectedTotal, order.currency)}；確認退款完成後按「套用退款」。`
    : order.platform === 'pchome' && String(order.status ?? '').trim() === '5' && !order.refundUpdatedAt
    ? 'PChome 退貨／退款預設不計入實際支出（$0）；若僅為部分退款，請填入實際退款金額以計算淨支出。'
    : '尚未從平台取得明確退款金額，請依已完成退款填入總額。填 0 可取消調整。';
  if (order.refundDetectedTotal > 0 && !(order.refundTotal > 0)) save.textContent = '套用退款';
  form.append(label, save, note);
  details.append(summary, form);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    save.disabled = true;
    try {
      const refund = await expenseHistory.saveRefund(order.id, input.valueAsNumber);
      if (drawer.open && details.isConnected) showOrder({...order, ...refund}, trigger);
      await readRecords();
    } catch (error) {
      note.textContent = error.message || '退款資料儲存失敗。';
      save.disabled = false;
    }
  });
  return details;
}

function showOrder(order, trigger) {
  document.querySelector('#drawer-title').textContent = order.orderNumber || '訂單編號待補';
  const container = document.querySelector('#drawer-items');
  const drawerPlatform = document.querySelector('#drawer-platform');
  const platform = order.platform || 'shopee';
  drawerPlatform.dataset.platform = platform;
  drawerPlatform.replaceChildren();
  if (platform === 'shopee' || platform === 'pchome') {
    const icon = document.createElement('img');
    icon.src = `../../assets/brand/platform-${platform}.svg`;
    icon.alt = '';
    icon.width = 16;
    icon.height = 16;
    drawerPlatform.append(icon);
  }
  drawerPlatform.append(platformLabels[platform] || platform);
  drawerPlatform.hidden = false;
  const status = document.querySelector('#drawer-status');
  status.textContent = order.incomplete ? '資料不完整' : orderStatusLabel(order) || '狀態未取得';
  status.className = 'badge' + (order.incomplete ? ' pending'
    : status.textContent === '訂單已完成' || status.textContent === '訂單成立' ? ' success'
    : status.textContent.includes('退') || ['訂單不成立', '訂單取消', '訂單失敗'].includes(status.textContent) ? ' danger' : '');
  document.querySelector('#drawer-paid-label').textContent = isUnpaidOrder(order)
    ? '實付金額（不計入支出）' : order.refundTotal > 0 ? '退款後淨支出' : '實付金額';
  document.querySelector('#drawer-paid').textContent = amount(paidAmount(order), order.currency) || '—';
  const metadata = billRows([
    ['購物平台', platformLabels[order.platform || 'shopee'] || order.platform],
    ['平台訂單 ID', order.platformOrderId || order.id],
    ['下單時間', order.orderedAt || '—'],
    ['付款方式', orderPaymentMethod(order) || '—'],
    ['發票號碼', order.invoiceNumbers?.join('、') || '—'],
    ['原訂單金額', isUnpaidOrder(order) && order.checkoutTotal ? amount(order.checkoutTotal, order.currency) : ''],
    ['原始實付', !isUnpaidOrder(order) && order.refundTotal > 0 ? amount(order.paidTotal, order.currency) : ''],
    ['已確認退款', !isUnpaidOrder(order) && order.refundTotal > 0 ? amount(order.refundTotal, order.currency) : ''],
    ['退款來源', !isUnpaidOrder(order) && order.refundTotal > 0 ?
      order.refundSource === 'pchome-refund-schedule' ? 'PChome 退貨明細自動同步'
      : order.refundSource?.startsWith('shopee-return-') ? '蝦皮退貨頁自動同步' : '手動確認' : ''],
    ['退貨原因', order.returnReason || ''],
    ['蝦皮抓取退款', order.refundDetectedTotal > 0 ? amount(order.refundDetectedTotal, order.currency) : '']
  ]);
  metadata.classList.add('dialog-metadata');
  container.replaceChildren(metadata);
  const isPchomeRefundDefault = order.platform === 'pchome' &&
    String(order.status ?? '').trim() === '5' && !order.refundUpdatedAt;
  if (!order.incomplete && (!isUnpaidOrder(order) || isPchomeRefundDefault) &&
      (Number(order.paidTotal) > 0 || order.refundTotal > 0)) {
    container.append(refundEditor(order, trigger));
  }
  const parcels = document.createElement('div');
  parcels.className = 'dialog-parcels';
  for (const parcel of orderParcels(order.products || [])) {
    parcels.append(parcelCard(parcel, order));
  }
  if (parcels.childElementCount) container.append(parcels);
  const source = shopeeOrderLink(order);
  const footer = document.querySelector('#drawer-footer');
  footer.replaceChildren();
  footer.hidden = !source;
  if (source) {
    source.textContent = order.platform === 'pchome' ? '到 PChome 查看訂單與物流' : '到蝦皮查看訂單與物流';
    footer.append(source);
  }
  container.scrollTop = 0;
  if (!drawer.open) {
    drawer.addEventListener('close', () => (trigger.isConnected ? trigger : query).focus(), {once: true});
    drawer.showModal();
  } else {
    drawer.querySelector('form[method="dialog"] button').focus();
  }
}

function cleanShopName(name, platform) {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (!trimmed || trimmed.toLowerCase() === 'none') {
    return platform === 'pchome' ? 'PChome 24h購物' : '';
  }
  return trimmed;
}

function orderGrossPaid(order) {
  if (order.incomplete) return null;
  if (isUnpaidOrder(order)) return 0;
  if (order.paidTotal === '' || order.paidTotal == null) return null;
  const paid = Number(order.paidTotal);
  return Number.isFinite(paid) ? paid : null;
}

function sumCurrencyMap(list, getValue) {
  const map = new Map();
  for (const order of list) {
    const val = getValue(order);
    if (val === null || val === undefined) continue;
    const currency = order.currency || 'TWD';
    map.set(currency, (map.get(currency) || 0) + val);
  }
  return map;
}

function formatCurrencyMap(map, prefix = '') {
  const parts = [...map].filter(([, value]) => value !== 0).map(([currency, value]) => prefix + amount(value, currency));
  return parts.join(' / ') || (map.size ? amount(0, map.keys().next().value) : '—');
}

function updateSelectionUi(pageOrders) {
  const selectableOnPage = pageOrders.filter(order => !order.incomplete);
  const allPageSelected = selectableOnPage.length > 0 &&
    selectableOnPage.every(order => selectedOrderIds.has(order.id));
  const somePageSelected = selectableOnPage.some(order => selectedOrderIds.has(order.id));
  erpSelectAll.checked = allPageSelected;
  erpSelectAll.indeterminate = !allPageSelected && somePageSelected;
  erpSelectAll.disabled = !selectableOnPage.length;

  const count = selectedOrderIds.size;
  erpSelectionBar.hidden = count === 0;
  erpSelectionText.textContent = `已勾選 ${count.toLocaleString('zh-TW')} 筆完整明細訂單`;
  erpExportSelected.disabled = downloading || count === 0;
}

function updateExpandUi(pageOrders) {
  const expandable = pageOrders.filter(order => order.products?.length > 0);
  const allExpanded = expandable.length > 0 && expandable.every(isOrderExpanded);
  const active = expandAllMode || allExpanded;
  erpExpandAll.disabled = !expandable.length;
  erpExpandAll.setAttribute('aria-expanded', String(active));
  erpExpandAll.title = active ? '全部收合' : '全部展開';
  erpExpandSwitch.disabled = !expandable.length && !expandAllMode;
  erpExpandSwitch.checked = active;
}

function erpOrderRows(order) {
  const products = order.products || [];
  const currency = order.currency || 'TWD';
  const platform = order.platform || 'shopee';
  const isSelected = selectedOrderIds.has(order.id);
  const isExpanded = isOrderExpanded(order);

  const tr = document.createElement('tr');
  tr.className = 'erp-row' + (isSelected ? ' is-selected' : '');

  // 1. Checkbox
  const tdCheck = document.createElement('td');
  tdCheck.className = 'col-check';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = isSelected;
  checkbox.disabled = Boolean(order.incomplete);
  checkbox.setAttribute('aria-label', `勾選訂單 ${order.orderNumber || order.id}`);
  checkbox.addEventListener('change', () => {
    if (checkbox.checked) selectedOrderIds.add(order.id);
    else selectedOrderIds.delete(order.id);
    tr.classList.toggle('is-selected', checkbox.checked);
    updateSelectionUi(lastPageOrders);
  });
  tdCheck.append(checkbox);

  // 2. Expand toggle
  const tdExpand = document.createElement('td');
  tdExpand.className = 'col-expand';
  if (products.length > 0) {
    const expandBtn = document.createElement('button');
    expandBtn.type = 'button';
    expandBtn.className = 'expand-btn';
    expandBtn.textContent = '▸';
    expandBtn.setAttribute('aria-expanded', String(isExpanded));
    expandBtn.setAttribute('aria-label', `展開 ${products.length} 項商品明細`);
    expandBtn.addEventListener('click', () => {
      if (expandAllMode) {
        if (collapsedOrderIds.has(order.id)) collapsedOrderIds.delete(order.id);
        else collapsedOrderIds.add(order.id);
      } else if (expandedOrderIds.has(order.id)) {
        expandedOrderIds.delete(order.id);
      } else {
        expandedOrderIds.add(order.id);
      }
      render();
    });
    tdExpand.append(expandBtn);
  }

  // 3. Date
  const tdDate = document.createElement('td');
  tdDate.className = 'col-date';
  if (order.orderedAt) {
    const [d, t] = order.orderedAt.split(' ');
    const dSpan = document.createElement('span');
    dSpan.className = 'erp-date-main';
    dSpan.textContent = d || '—';
    tdDate.append(dSpan);
    if (t) {
      const tSpan = document.createElement('span');
      tSpan.className = 'erp-date-time';
      tSpan.textContent = t.slice(0, 5);
      tdDate.append(tSpan);
    }
  } else {
    tdDate.textContent = '—';
    tdDate.classList.add('muted');
  }

  // 4. Platform & Order Code
  const tdOrder = document.createElement('td');
  tdOrder.className = 'col-order';
  const orderCell = document.createElement('div');
  orderCell.className = 'erp-order-cell';
  const pTag = document.createElement('span');
  pTag.className = 'erp-platform-tag';
  pTag.dataset.platform = platform;
  if (platform === 'shopee' || platform === 'pchome') {
    const icon = document.createElement('img');
    icon.src = `../../assets/brand/platform-${platform}.svg`;
    icon.alt = '';
    icon.width = 13;
    icon.height = 13;
    pTag.append(icon);
  }
  pTag.append(platformLabels[platform] || platform);
  const codeBtn = document.createElement('button');
  codeBtn.type = 'button';
  codeBtn.className = 'erp-order-code';
  codeBtn.textContent = order.orderNumber || '待補編號';
  codeBtn.addEventListener('click', () => showOrder(order, codeBtn));
  orderCell.append(pTag, codeBtn);
  tdOrder.append(orderCell);

  // 5. Merchant & Item Summary
  const tdDesc = document.createElement('td');
  tdDesc.className = 'col-desc';
  const mainItem = document.createElement('div');
  mainItem.className = 'erp-desc-main';
  const firstName = products[0]?.name || (order.incomplete ? '尚待補齊商品明細' : '—');
  mainItem.textContent = firstName;
  mainItem.title = firstName;
  const subRow = document.createElement('div');
  subRow.className = 'erp-desc-sub';
  const shops = [...new Set([...(order.shops || []), ...products.map(product => product.shopName)]
    .map(name => cleanShopName(name, platform)).filter(Boolean))];
  if (shops.length) {
    const shopSpan = document.createElement('span');
    shopSpan.className = 'erp-shop-name';
    shopSpan.textContent = shops.join('、');
    shopSpan.title = shops.join('、');
    subRow.append(shopSpan);
  }
  if (products.length > 1) {
    const more = document.createElement('span');
    more.className = 'erp-item-more number';
    more.textContent = `共 ${products.length} 項`;
    subRow.append(more);
  }
  tdDesc.append(mainItem, subRow);

  // 6. Payment & Invoice
  const tdPay = document.createElement('td');
  tdPay.className = 'col-pay';
  const payStr = orderPaymentMethod(order);
  const paySpan = document.createElement('span');
  paySpan.className = 'erp-pay-method' + (payStr ? '' : ' muted');
  paySpan.textContent = payStr || '—';
  paySpan.title = payStr || '';
  tdPay.append(paySpan);
  if (order.invoiceNumbers?.length) {
    const invSpan = document.createElement('span');
    invSpan.className = 'erp-invoice-code';
    invSpan.textContent = order.invoiceNumbers[0] + (order.invoiceNumbers.length > 1 ? ` +${order.invoiceNumbers.length - 1}` : '');
    invSpan.title = order.invoiceNumbers.join('、');
    tdPay.append(invSpan);
  }

  // 7. Status & Completeness
  const tdStatus = document.createElement('td');
  tdStatus.className = 'col-status';
  const statusStack = document.createElement('div');
  statusStack.className = 'erp-status-stack';
  const statusText = orderStatusLabel(order) || '狀態未取得';
  const mainTag = document.createElement('span');
  mainTag.className = 'erp-tag' +
    (statusText === '訂單已完成' || statusText === '訂單成立' ? ' success'
      : statusText.includes('退') || ['訂單不成立', '訂單取消', '訂單失敗'].includes(statusText) ? ' danger' : '');
  mainTag.textContent = statusText;
  statusStack.append(mainTag);
  if (isIncompleteOrder(order)) {
    const incTag = document.createElement('span');
    incTag.className = 'erp-tag pending';
    incTag.textContent = order.captureStage === 'retry' ? '明細待重試' : '待補明細';
    statusStack.append(incTag);
  } else if (order.platform === 'pchome' && String(order.status ?? '').trim() === '5' && !order.refundUpdatedAt) {
    const refTag = document.createElement('span');
    refTag.className = 'erp-tag pending';
    refTag.textContent = '待同步退貨明細';
    statusStack.append(refTag);
  } else if (order.refundDetectedTotal > 0 && !(order.refundTotal > 0)) {
    const detTag = document.createElement('span');
    detTag.className = 'erp-tag pending';
    detTag.textContent = '抓到退款待確認';
    statusStack.append(detTag);
  }
  tdStatus.append(statusStack);

  // 8. Gross Paid
  const tdGross = document.createElement('td');
  tdGross.className = 'col-num';
  const gross = orderGrossPaid(order);
  tdGross.textContent = order.incomplete
    ? (order.listedTotal != null ? amount(order.listedTotal, currency) : '—')
    : (gross !== null ? amount(gross, currency) : '—');
  if (order.incomplete || gross === null || isUnpaidOrder(order)) tdGross.classList.add('muted');

  // 9. Refund
  const tdRefund = document.createElement('td');
  tdRefund.className = 'col-num';
  if (order.refundTotal > 0) {
    const rSpan = document.createElement('span');
    rSpan.className = 'erp-num-refund';
    rSpan.textContent = `-${amount(order.refundTotal, currency)}`;
    tdRefund.append(rSpan);
  } else if (order.refundDetectedTotal > 0) {
    const dSpan = document.createElement('span');
    dSpan.className = 'erp-num-detected';
    dSpan.textContent = `待確認 ${amount(order.refundDetectedTotal, currency)}`;
    tdRefund.append(dSpan);
  } else {
    tdRefund.textContent = '—';
    tdRefund.classList.add('muted');
  }

  // 10. Net Paid
  const tdNet = document.createElement('td');
  tdNet.className = 'col-num';
  const net = order.incomplete ? null : paidAmount(order);
  if (net !== null) {
    const nSpan = document.createElement('span');
    nSpan.className = isUnpaidOrder(order) ? 'muted' : 'erp-num-net';
    nSpan.textContent = amount(net, currency);
    tdNet.append(nSpan);
  } else {
    tdNet.textContent = '—';
    tdNet.classList.add('muted');
  }

  // 11. Operations
  const tdOps = document.createElement('td');
  tdOps.className = 'col-ops';
  const ops = document.createElement('div');
  ops.className = 'erp-ops-group';
  const detailBtn = document.createElement('button');
  detailBtn.type = 'button';
  detailBtn.className = 'erp-op-btn';
  detailBtn.textContent = '明細';
  detailBtn.addEventListener('click', () => showOrder(order, detailBtn));
  ops.append(detailBtn);
  const srcLink = shopeeOrderLink(order);
  if (srcLink) {
    srcLink.className = 'erp-op-link';
    srcLink.textContent = '↗';
    srcLink.title = order.platform === 'pchome' ? '在 PChome 開啟訂單' : '在蝦皮開啟訂單';
    ops.append(srcLink);
  }
  tdOps.append(ops);

  tr.append(tdCheck, tdExpand, tdDate, tdOrder, tdDesc, tdPay, tdStatus, tdGross, tdRefund, tdNet, tdOps);
  const rows = [tr];

  if (isExpanded && products.length > 0) {
    const subTr = document.createElement('tr');
    subTr.className = 'erp-subrow';
    const subTd = document.createElement('td');
    subTd.colSpan = 11;
    const ul = document.createElement('ul');
    ul.className = 'erp-sub-list';
    for (const product of products) {
      const li = document.createElement('li');
      const refundTag = productRefundLabel(order, product);
      const left = document.createElement('span');
      if (refundTag) {
        li.classList.add('is-refunded');
        const badge = document.createElement('span');
        badge.className = 'erp-tag danger item-refund-tag';
        badge.textContent = refundTag;
        const nameText = document.createElement('span');
        nameText.className = 'item-refund-name';
        nameText.textContent = product.name || '—';
        left.append(badge, nameText);
      } else {
        left.textContent = product.name || '—';
      }
      if (product.variant) {
        const v = document.createElement('span');
        v.className = 'muted';
        v.textContent = ` 〔${product.variant}〕`;
        left.append(v);
      }
      const right = document.createElement('span');
      right.className = 'number muted';
      right.textContent = [product.quantity == null ? '' : `× ${product.quantity}`,
        amount(product.unitPrice, currency)].filter(Boolean).join(' · ');
      li.append(left, right);
      ul.append(li);
    }
    subTd.append(ul);
    subTr.append(subTd);
    rows.push(subTr);
  }

  return rows;
}

erpSelectAll.addEventListener('change', () => {
  for (const order of lastPageOrders) {
    if (order.incomplete) continue;
    if (erpSelectAll.checked) selectedOrderIds.add(order.id);
    else selectedOrderIds.delete(order.id);
  }
  render();
});

erpExpandAll.addEventListener('click', () => {
  const expandable = lastPageOrders.filter(order => order.products?.length > 0);
  const allExpanded = expandable.length > 0 && expandable.every(isOrderExpanded);
  setExpandAll(!(expandAllMode || allExpanded));
});

erpExpandSwitch.addEventListener('change', () => {
  setExpandAll(erpExpandSwitch.checked);
});

function inErpDateRange(order) {
  const day = order.orderedAt?.slice(0, 10);
  if (!erpDateFrom.value && !erpDateTo.value) return true;
  if (order.incomplete && !day) return true;
  if (!day) return false;
  if (erpDateFrom.value && day < erpDateFrom.value) return false;
  if (erpDateTo.value && day > erpDateTo.value) return false;
  return true;
}

function compareErpOrders(a, b) {
  const dir = erpSortDir === 'desc' ? -1 : 1;
  if (erpSortKey === 'orderedAt') {
    const ta = a.orderedAt || a.discoveredAt || '';
    const tb = b.orderedAt || b.discoveredAt || '';
    return ta.localeCompare(tb) * dir;
  }
  const valueOf = order => erpSortKey === 'gross' ? (orderGrossPaid(order) ?? -1)
    : erpSortKey === 'refund' ? (order.refundTotal || 0)
    : (order.incomplete ? -1 : (paidAmount(order) ?? -1));
  const diff = valueOf(a) - valueOf(b);
  return diff !== 0 ? diff * dir : (a.orderedAt || '').localeCompare(b.orderedAt || '') * -1;
}

function inSelectedPeriod(order) {
  const day = order.orderedAt?.slice(0, 10);
  if (order.incomplete && !day) return true;
  if ((dateFrom.value || dateTo.value) && (!day ||
      (dateFrom.value && day < dateFrom.value) || (dateTo.value && day > dateTo.value))) return false;
  return !selectedMonths?.size || selectedMonths.has(Number(day?.slice(5, 7)));
}

function isRefundOrder(order) {
  const orderStatus = orderStatusLabel(order) || 'unknown';
  return order.refundTotal > 0 || order.refundDetectedTotal > 0 || orderStatus === '退貨／退款';
}

function isIncompleteOrder(order) {
  return Boolean(order.incomplete || (order.captureStage && order.captureStage !== 'detail'));
}

function renderAnalytics() {
  analytics.render(orders, {
    from: dateFrom.value,
    to: dateTo.value,
    year: filterYear.value,
    months: selectedMonths,
    today,
    activePlatform: filterPlatform.value,
    inPeriod: inSelectedPeriod,
    openOrder: showOrder,
    updatePlatformCounts,
    selectPlatform(platform) {
      filterPlatform.value = platform;
      syncPlatformTabs();
      render();
    },
    selectYearMonth(year, month) {
      const y = String(year);
      if (y === 'all') {
        filterYear.value = 'all';
        selectedMonths = new Set();
        initialMonth = false;
        applySelectedMonths();
        return;
      }
      if (![...filterYear.options].some(option => option.value === y)) {
        const option = document.createElement('option');
        option.value = y;
        option.textContent = `${y} 年`;
        filterYear.append(option);
      }
      filterYear.value = y;
      selectedMonths = new Set(month ? [Number(month)] : []);
      initialMonth = false;
      applySelectedMonths();
    }
  });
}

function render() {
  const term = query.value.trim().toLocaleLowerCase();
  if (!document.querySelector('#overview').hidden) renderAnalytics();

  // 2) Scope for ERP Orders Reconciliation (independent ERP query bar: platform + date range + tabs + search + sort)
  const erpBaseOrders = orders.filter(order =>
    (!erpPlatform.value || (order.platform || 'shopee') === erpPlatform.value) && inErpDateRange(order)
  );
  const refundCount = erpBaseOrders.filter(isRefundOrder).length;
  const incompleteCount = erpBaseOrders.filter(isIncompleteOrder).length;
  allChipCount.textContent = erpBaseOrders.length.toLocaleString('zh-TW');
  refundChipCount.textContent = String(refundCount);
  refundChipCount.hidden = refundCount === 0;
  incompleteChipCount.textContent = String(incompleteCount);
  incompleteChipCount.hidden = incompleteCount === 0;

  const matched = erpBaseOrders.filter(order => {
    if (filterCaptureStage.value === 'incomplete') {
      if (!isIncompleteOrder(order)) return false;
    } else if (filterCaptureStage.value && order.captureStage !== filterCaptureStage.value) {
      return false;
    }
    const orderStatus = orderStatusLabel(order) || 'unknown';
    if (filterStatus.value === 'effective') {
      if (!effectiveStatuses.has(orderStatus) &&
          !(orderStatus === '已部分退款' && effectiveStatuses.has(buyerLabels.status(order.status))) &&
          !(order.platform === 'pchome' && String(order.status) === '4')) return false;
    } else if (filterStatus.value === '退貨／退款') {
      if (!isRefundOrder(order)) return false;
    } else if (filterStatus.value && orderStatus !== filterStatus.value) {
      return false;
    }
    if (!term) return true;
    const fields = [order.id, order.orderNumber, order.orderedAt, orderPaymentMethod(order),
      ...(order.invoiceNumbers || []), ...(order.shops || []),
      ...(order.products || []).flatMap(product => [product.shopName, product.name, product.variant])];
    return fields.join(' ').toLocaleLowerCase().includes(term);
  }).sort(compareErpOrders);

  // Drop selected IDs that are no longer in current dataset
  const matchedCompleteIds = new Set(matched.filter(o => !o.incomplete).map(o => o.id));
  for (const id of [...selectedOrderIds]) {
    if (!matchedCompleteIds.has(id)) selectedOrderIds.delete(id);
  }

  const effectiveSize = Number.isFinite(pageSize) ? pageSize : Math.max(1, matched.length);
  erpTotalPages = Math.max(1, Math.ceil(matched.length / effectiveSize));
  page = Math.min(page, erpTotalPages - 1);
  const startIdx = page * effectiveSize;
  const pageSlice = matched.slice(startIdx, startIdx + effectiveSize);
  lastPageOrders = pageSlice;

  orderList.replaceChildren(...pageSlice.flatMap(erpOrderRows));
  ordersEmpty.hidden = matched.length > 0;
  erpTfoot.hidden = pageSlice.length === 0;
  pagerEl.hidden = matched.length === 0;
  navOrdersCount.textContent = matched.length.toLocaleString('zh-TW');
  navOrdersCount.hidden = orders.length === 0;
  if (document.querySelector('#overview').hidden) updatePlatformCounts();
  updateFilterIndicators();
  updateSelectionUi(pageSlice);
  updateExpandUi(pageSlice);

  // Accounting totals (Query-level + Page-level)
  const complete = matched.filter(order => !order.incomplete);
  lastMatchedComplete = complete;
  downloadFiltered.disabled = downloading || !complete.length;
  downloadFilteredLabel.textContent = complete.length
    ? `匯出查詢結果 CSV (${complete.length.toLocaleString('zh-TW')})`
    : '匯出查詢結果 CSV';

  const grossMap = sumCurrencyMap(complete, orderGrossPaid);
  const refundMap = sumCurrencyMap(complete, order => order.refundTotal > 0 ? order.refundTotal : null);
  const netMap = sumCurrencyMap(complete, paidAmount);
  const unknown = complete.filter(order => paidAmount(order) === null).length;

  erpStatCount.textContent = `${matched.length.toLocaleString('zh-TW')} 筆`;
  erpStatGross.textContent = formatCurrencyMap(grossMap);
  erpStatRefund.textContent = refundMap.size ? formatCurrencyMap(refundMap, '-') : '$0';
  document.querySelector('#filtered-total').textContent = formatCurrencyMap(netMap);

  const pageComplete = pageSlice.filter(order => !order.incomplete);
  tfootPageCount.textContent = pageComplete.length.toLocaleString('zh-TW');
  tfootGross.textContent = formatCurrencyMap(sumCurrencyMap(pageComplete, orderGrossPaid));
  const pageRefundMap = sumCurrencyMap(pageComplete, order => order.refundTotal > 0 ? order.refundTotal : null);
  tfootRefund.textContent = pageRefundMap.size ? formatCurrencyMap(pageRefundMap, '-') : '—';
  tfootNet.textContent = formatCurrencyMap(sumCurrencyMap(pageComplete, paidAmount));

  const incomplete = matched.length - complete.length;
  summary.textContent = (incomplete ? `含 ${incomplete} 筆待補明細（未列入金額）` : '全部明細完整') +
    (unknown ? ` · ${unknown} 筆無實付金額` : '');
  const endIdx = Math.min(matched.length, startIdx + pageSlice.length);
  erpRangeInfo.textContent = matched.length
    ? `顯示第 ${(startIdx + 1).toLocaleString('zh-TW')}–${endIdx.toLocaleString('zh-TW')} 筆，共 ${matched.length.toLocaleString('zh-TW')} 筆`
    : '共 0 筆';
  pageLabel.textContent = `第 ${page + 1}／${erpTotalPages} 頁`;
  firstPageBtn.disabled = previous.disabled = page === 0;
  lastPageBtn.disabled = next.disabled = page + 1 >= erpTotalPages;
}

function paidAmount(order) {
  return orderNetPaid(order);
}

const navigation = [...document.querySelectorAll('.side-nav a')];
const viewMeta = {
  '#view-overview': {
    title: '消費分析',
    subtitle: '掌握各平台花費趨勢、消費高峰與支出分布'
  },
  '#view-orders': {
    title: '訂單對帳',
    subtitle: '搜尋商品與發票、核對包裹明細、追蹤待補訂單與退款'
  },
  '#view-backup': {
    title: '匯出與備份',
    subtitle: '區分試算表對帳報表（CSV）與跨裝置完整備份（JSON），並檢視本機儲存狀態'
  }
};
function showDashboardView() {
  const selected = navigation.find(link => link.hash === location.hash) || navigation[0];
  for (const link of navigation) {
    const active = link === selected;
    document.getElementById(link.hash.slice('#view-'.length)).hidden = !active;
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const meta = viewMeta[selected.hash] || viewMeta['#view-overview'];
  document.querySelector('#view-title').textContent = meta.title;
  viewSubtitle.textContent = meta.subtitle;
  // BI scope bar ONLY belongs to 消費分析; ERP 訂單對帳 has its own dense query ribbon
  document.querySelector('#report-filters').hidden = selected.hash !== '#view-overview';
  jumpToOrders.hidden = selected.hash !== '#view-overview';
  downloadFiltered.hidden = selected.hash !== '#view-orders';
}
window.addEventListener('hashchange', () => {
  showDashboardView();
  if (!document.querySelector('#overview').hidden) renderAnalytics();
});
showDashboardView();

function renderQueueCount(queue, archivedIds, values) {
  const known = new Set(archivedIds);
  for (const key of Object.keys(values)) {
    if (/^order:\d+$/.test(key)) known.add(key.slice(6));
  }
  const pending = queue.filter(entry => !known.has(entry.id));
  const failed = pending.filter(entry => entry.failed).length;
  queueStatus.textContent = `已存明細 ${archivedIds.length.toLocaleString('zh-TW')} 筆 · 待補明細 ${pending.length.toLocaleString('zh-TW')} 筆` +
    (failed ? `（含 ${failed.toLocaleString('zh-TW')} 筆待重試）` : '');
}

function showOrders(queue) {
  const known = new Set(storedOrders.map(order => order.id));
  const routes = new Map(queue.map(entry => [entry.id, entry.route]));
  const previews = queue.filter(entry => !known.has(entry.id)).map(entry => ({
    ...entry.preview, id: entry.id, route: entry.route, incomplete: true, discoveredAt: entry.discoveredAt,
    captureStage: entry.failed ? 'retry' : 'list'
  }));
  const time = order => order.orderedAt?.replace(' ', 'T') || order.discoveredAt || '';
  orders = [...storedOrders.map(order => ({...order, route: routes.get(order.id)})), ...previews]
    .sort((a, b) => time(b).localeCompare(time(a)));
  const availableStatuses = new Set([...filterStatus.options].map(option => option.value));
  for (const status of new Set(orders.map(orderStatusLabel).filter(Boolean))) {
    if (availableStatuses.has(status)) continue;
    const option = document.createElement('option');
    option.value = option.textContent = status;
    filterStatus.add(option);
  }
  updateYears();
  render();
}

async function readQueueCount() {
  try {
    const [queue, ids, values] = await Promise.all([
      expenseHistory.readQueue(), expenseHistory.readOrderIds(), chrome.storage.local.get(null)
    ]);
    renderQueueCount(queue, ids, values);
    showOrders(queue);
  } catch (error) {
    console.error('Unable to read queued orders', error);
  }
}

async function readRecords() {
  try {
    const [values, history, queue] = await Promise.all([
      chrome.storage.local.get(null), expenseHistory.readHistory({includeCsvRows: false}), expenseHistory.readQueue()
    ]);
    archivedCount = history.size;
    renderQueueCount(queue, [...history.keys()], values);
    downloadAll.disabled = downloading || !archivedCount;
    exportReadyCount.textContent = archivedCount
      ? `目前共 ${archivedCount.toLocaleString('zh-TW')} 筆完整訂單可匯出`
      : '尚無已保存的完整訂單';
    for (const order of history.values()) {
      order.captureStage = order.platform === 'pchome' && order.detailComplete !== true ? 'list' : 'detail';
    }
    for (const [key, record] of Object.entries(values)) {
      if (!/^order:\d+$/.test(key)) continue;
      const id = key.slice(6);
      const previous = history.get(id);
      history.set(id, previous ? {...previous, exported: true}
        : {...(record === true ? {id} : record), exported: true, incomplete: true, captureStage: 'index'});
    }
    storedOrders = [...history.values()].map(order => ({
      ...order, platform: order.platform || 'shopee', platformOrderId: order.platformOrderId || order.id
    }));
    showOrders(queue);
  } catch {
    summary.textContent = '無法讀取採集紀錄。';
  }
}

async function exportOrdersCsv(subsetIds = null) {
  if (downloading) return;
  downloading = true;
  downloadAll.disabled = true;
  downloadFiltered.disabled = true;
  downloadStatus.hidden = false;
  downloadStatus.removeAttribute('data-tone');
  downloadStatus.textContent = '正在整理訂單 CSV…';
  let url;
  try {
    const history = await expenseHistory.readHistory();
    const list = subsetIds ? [...history.values()].filter(order => subsetIds.has(order.id)) : [...history.values()];
    if (!list.length) {
      downloadStatus.textContent = '目前沒有可匯出的完整明細訂單。';
      return;
    }
    const csv = historyPurchaseCsv(list);
    url = URL.createObjectURL(new Blob(['\uFEFF', csv], {type: 'text/csv;charset=utf-8'}));
    const prefix = subsetIds ? 'buybook-expenses-filtered' : 'buybook-expenses';
    const filename = `${prefix}-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
    await chrome.downloads.download({url, filename});
    downloadStatus.dataset.tone = 'success';
    downloadStatus.textContent = `已開始下載 ${list.length.toLocaleString('zh-TW')} 筆訂單的對帳 CSV。`;
  } catch {
    downloadStatus.dataset.tone = 'danger';
    downloadStatus.textContent = '下載失敗，請再試一次。';
  } finally {
    if (url) setTimeout(() => URL.revokeObjectURL(url), 60000);
    downloading = false;
    downloadAll.disabled = !archivedCount;
    downloadFiltered.disabled = !lastMatchedComplete.length;
  }
}

downloadAll.addEventListener('click', () => exportOrdersCsv(null));
downloadFiltered.addEventListener('click', () => exportOrdersCsv(new Set(lastMatchedComplete.map(order => order.id))));

async function renderStorage() {
  try {
    const area = chrome.storage.local;
    const bytes = await area.getBytesInUse(null);
    const max = area.QUOTA_BYTES;
    const format = value => value > 0 && value < 10485 ? '小於 0.01 MB'
      : `${(value / (1024 * 1024)).toLocaleString('zh-TW', {maximumFractionDigits: 2})} MB`;
    document.querySelector('#storage-size').textContent = max ? `${format(bytes)} / ${format(max)}` : format(bytes);
    if (max) {
      const meter = document.querySelector('#storage-meter');
      meter.max = max;
      meter.value = bytes;
      meter.hidden = false;
    }
    const estimate = await navigator.storage?.estimate?.();
    const indexed = estimate?.usageDetails?.indexedDB;
    if (typeof indexed === 'number') {
      const detail = document.querySelector('#history-storage');
      detail.textContent = `IndexedDB 約 ${format(indexed)}`;
      detail.hidden = false;
    }
  } catch (error) {
    console.error('Unable to read local storage usage', error);
  }
}

query.addEventListener('input', () => { page = 0; render(); });
filterStatus.addEventListener('change', () => {
  page = 0;
  render();
});
filterPlatform.addEventListener('change', () => { syncPlatformTabs(); page = 0; render(); });
for (const id of ['bi-currency', 'bi-calendar-month', 'bi-weekday-metric']) {
  document.getElementById(id).addEventListener('change', render);
}

filterCaptureStage.addEventListener('change', () => { page = 0; render(); });
filterYear.addEventListener('change', () => {
  if (filterYear.value === 'all') {
    selectedMonths = new Set();
    initialMonth = false;
  } else if (selectedMonths === null) {
    selectedMonths = new Set();
  }
  applySelectedMonths();
});
for (const filter of [dateFrom, dateTo]) filter.addEventListener('input', () => {
  initialMonth = false;
  const match = dateFrom.value.match(/^(\d{4})-(\d{2})-01$/);
  const wholeYear = match && dateFrom.value === `${match[1]}-01-01` && dateTo.value === `${match[1]}-12-31`;
  if (match && (wholeYear || dateTo.value === monthRange(match[1], Number(match[2]))[1])) {
    if (![...filterYear.options].some(option => option.value === match[1])) {
      const option = document.createElement('option');
      option.value = option.textContent = match[1];
      filterYear.append(option);
    }
    filterYear.value = match[1];
    selectedMonths = new Set(wholeYear ? [] : [Number(match[2])]);
  } else {
    selectedMonths = null;
  }
  showMonthSelection();
  page = 0;
  render();
});
firstPageBtn.addEventListener('click', () => { page = 0; render(); });
previous.addEventListener('click', () => { page--; render(); });
next.addEventListener('click', () => { page++; render(); });
lastPageBtn.addEventListener('click', () => { page = Math.max(0, erpTotalPages - 1); render(); });
let historyRefresh;
let readingHistory = false;
let refreshKind;
function scheduleHistoryRefresh(kind = 'history') {
  if (!refreshKind || kind === 'history') refreshKind = kind;
  if (readingHistory || historyRefresh !== undefined) return;
  historyRefresh = setTimeout(async () => {
    historyRefresh = undefined;
    readingHistory = true;
    const next = refreshKind;
    refreshKind = undefined;
    try {
      if (next === 'queue') await readQueueCount();
      else await readRecords();
    } finally {
      readingHistory = false;
      if (refreshKind) scheduleHistoryRefresh(refreshKind);
    }
  }, 250);
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local') renderStorage();
  if (area === 'local' && Object.keys(changes).some(key => key.startsWith('order:'))) scheduleHistoryRefresh();
  if (area === 'session') {
    for (const [key, change] of Object.entries(changes)) {
      if (!key.startsWith('capture:') || !change.newValue) continue;
      const before = change.oldValue?.automation;
      const after = change.newValue.automation;
      if (after?.phase === 'scan') {
        if (['added', 'backfilled'].some(field => (after[field] || 0) !== (before?.[field] || 0))) {
          scheduleHistoryRefresh('queue');
        }
      } else if (['processed', 'missed', 'state'].some(field => after?.[field] !== before?.[field])) {
        scheduleHistoryRefresh();
      }
    }
  }
});
renderStorage();
chrome.runtime.sendMessage({type: 'recover-history'}).catch(console.error).finally(scheduleHistoryRefresh);
