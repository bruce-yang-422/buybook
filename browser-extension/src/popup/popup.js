const statusEl = document.querySelector('#status');
const autoStatusEl = document.querySelector('#auto-status');
const platformBadge = document.querySelector('#platform-badge');
const platformIcon = document.querySelector('#platform-icon');
const platformName = document.querySelector('#platform-name');
const runBadge = document.querySelector('#run-badge');
const runBadgeText = document.querySelector('#run-badge-text');
const ledgerTotalPill = document.querySelector('#ledger-total-pill');

const heroKpi = document.querySelector('#hero-kpi');
const kpiSaved = document.querySelector('#kpi-saved');
const kpiComplete = document.querySelector('#kpi-complete');
const kpiPending = document.querySelector('#kpi-pending');
const kpiCompleteBox = document.querySelector('#kpi-complete-box');
const kpiPendingBox = document.querySelector('#kpi-pending-box');

const heroRunning = document.querySelector('#hero-running');
const captureDial = document.querySelector('#capture-dial');
const capturePercent = document.querySelector('#capture-percent');
const captureSpinner = document.querySelector('#capture-spinner');
const runningTitle = document.querySelector('#running-title');
const runningSub = document.querySelector('#running-sub');
const runProgress = document.querySelector('#run-progress');
const stopCapture = document.querySelector('#stop-capture');

const pageGuideActions = document.querySelector('#page-guide-actions');
const goShopee = document.querySelector('#go-shopee');
const goPchome = document.querySelector('#go-pchome');
const reloadTab = document.querySelector('#reload-tab');

const captureFlow = document.querySelector('#capture-flow');
const stepFind = document.querySelector('#step-find');
const stepDetail = document.querySelector('#step-detail');
const stepExport = document.querySelector('#step-export');
const scanState = document.querySelector('#scan-state');
const fillState = document.querySelector('#fill-state');
const exportState = document.querySelector('#export-state');

const scanList = document.querySelector('#scan-list');
const platformCapture = document.querySelector('#platform-capture');
const fillDetails = document.querySelector('#fill-details');
const platformDetails = document.querySelector('#platform-details');
const detailDoneChip = document.querySelector('#detail-done-chip');
const detailWaitChip = document.querySelector('#detail-wait-chip');
const downloadCsv = document.querySelector('#download-csv');

const shopeeQuickSync = document.querySelector('#shopee-quick-sync');
const refreshRecent = document.querySelector('#refresh-recent');
const syncRefunds = document.querySelector('#sync-refunds');

const activityDrawer = document.querySelector('#activity-drawer');
const activityPreview = document.querySelector('#activity-preview');
const activityCount = document.querySelector('#activity-count');
const activityList = document.querySelector('#activity-list');

const advancedTools = document.querySelector('#advanced-tools');
const advancedTitle = document.querySelector('#advanced-title');
const advancedHint = document.querySelector('#advanced-hint');
const shopeeScanSetting = document.querySelector('#shopee-scan-setting');
const limitEnabled = document.querySelector('#scan-limit-enabled');
const limitChoice = document.querySelector('#scan-limit-choice');
const limitValue = document.querySelector('#scan-limit');
const scanFull = document.querySelector('#scan-full');
const refillDetails = document.querySelector('#refill-details');
const clearCapture = document.querySelector('#clear-capture');
const exportRaw = document.querySelector('#export-raw');
const rawExportStatus = document.querySelector('#raw-export-status');

let activityRevision;
let csvDownloading = false;
let transientAlertUntil = 0;

limitEnabled.disabled = true;
const scanPreferencesReady = chrome.storage.local.get(['scanLimitEnabled', 'scanLimitCount']).then(async values => {
  limitEnabled.checked = values.scanLimitEnabled !== false;
  if (values.scanLimitCount === 200) {
    limitValue.value = '150';
    await chrome.storage.local.set({scanLimitCount: 150});
  } else if ([25, 50, 100, 150].includes(values.scanLimitCount)) {
    limitValue.value = String(values.scanLimitCount);
  }
}).catch(console.error).finally(() => {
  limitEnabled.disabled = false;
  limitChoice.hidden = !limitEnabled.checked;
});

function saveScanPreferences() {
  limitChoice.hidden = !limitEnabled.checked;
  chrome.storage.local.set({
    scanLimitEnabled: limitEnabled.checked,
    scanLimitCount: Number(limitValue.value)
  }).catch(console.error);
}
limitEnabled.addEventListener('change', saveScanPreferences);
limitValue.addEventListener('change', saveScanPreferences);

const activityTime = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});

function formatActivityMessage(entry) {
  const status = buyerLabels.status(entry.status);
  return {
    scan: '開始掃描購買清單',
    continue: '從目前位置繼續掃描',
    batch: '開始讀取下一批明細',
    reading: `${entry.id} · 讀取明細中`,
    refreshing: `${entry.id} · 重新讀取明細`,
    captured: `${entry.id} · 已取得明細${status ? `（${status}）` : ''}`,
    failed: `${entry.id} · 未取得明細`,
    retry: `${entry.id} · 重試讀取中`,
    skipped: entry.status > 1 ? `跳過 ${entry.status} 筆已知訂單` : `${entry.id} · 已存在，跳過`
  }[entry.kind] || '採集狀態更新';
}

function renderActivity(run) {
  const entries = [...(run?.activity || [])].reverse();
  const revision = JSON.stringify(entries);
  if (activityRevision === revision) return;
  activityRevision = revision;

  activityDrawer.hidden = !entries.length;
  if (!entries.length) {
    activityList.replaceChildren();
    activityPreview.textContent = '';
    activityCount.hidden = true;
    return;
  }

  const latest = entries[0];
  const latestTime = activityTime.format(new Date(latest.at));
  activityPreview.textContent = `${latestTime} · ${formatActivityMessage(latest)}`;
  activityCount.textContent = String(entries.length);
  activityCount.hidden = false;

  const rows = entries.map(entry => {
    const row = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'activity-dot';
    dot.dataset.kind = entry.kind || 'info';
    const time = document.createElement('time');
    time.className = 'muted';
    time.dateTime = entry.at;
    time.textContent = activityTime.format(new Date(entry.at));
    const text = document.createElement('span');
    text.className = 'activity-msg';
    text.textContent = formatActivityMessage(entry);
    row.append(dot, time, text);
    return row;
  });
  activityList.replaceChildren(...rows);
}

function setStepMarker(stepEl, number, state) {
  stepEl.dataset.status = state;
  const marker = stepEl.querySelector('.step-marker');
  if (marker) marker.textContent = state === 'done' ? '✓' : String(number);
}

function setAlert(text, tone = '', durationMs = 0) {
  if (durationMs > 0) transientAlertUntil = Date.now() + durationMs;
  autoStatusEl.textContent = text || '';
  autoStatusEl.hidden = !text;
  if (tone) autoStatusEl.dataset.tone = tone;
  else autoStatusEl.removeAttribute('data-tone');
}

async function queueState() {
  const [records, history, entries] = await Promise.all([
    chrome.storage.local.get(null),
    expenseHistory.readHistory({includeCsvRows: false}),
    expenseHistory.readQueue({includePreview: false})
  ]);
  const legacyShopeeIds = Object.keys(records)
    .filter(key => /^order:\d+$/.test(key))
    .map(key => key.slice(6));
  const allOrders = [...history.values()];
  const shopeeOrders = allOrders.filter(order => (order.platform || 'shopee') === 'shopee');
  const pchomeOrders = allOrders.filter(order => order.platform === 'pchome');

  const shopeeCompleted = new Set([
    ...shopeeOrders.map(order => String(order.id)),
    ...legacyShopeeIds
  ]);
  const allCompleted = new Set([
    ...[...history.keys()].map(String),
    ...legacyShopeeIds
  ]);

  const sortedShopee = [...shopeeOrders].sort((a, b) =>
    (b.orderedAt || b.updatedAt || '').localeCompare(a.orderedAt || a.updatedAt || ''));
  const terminalStatuses = new Set([
    'label_order_completed', 'label_completed', 'label_rated',
    'label_order_cancelled', 'label_cancelled'
  ]);
  const recentIds = new Set(sortedShopee.slice(0, 20).map(order => String(order.id)));
  for (const order of sortedShopee) {
    if (!terminalStatuses.has(order.status)) recentIds.add(String(order.id));
  }

  const pending = entries.filter(entry => !shopeeCompleted.has(entry.id));
  const shopeeKnownCount = new Set([...shopeeCompleted, ...entries.map(entry => entry.id)]).size;
  const pchomeDetailTargets = pchomeOrders
    .filter(order => order.detailComplete !== true)
    .map(order => String(order.platformOrderId || order.id).replace(/^pchome:/, ''));
  const pchomeRefundOrders = pchomeOrders
    .filter(order => String(order.status ?? '').trim() === '5')
    .sort((a, b) => Number(Boolean(a.refundUpdatedAt)) - Number(Boolean(b.refundUpdatedAt)));
  const pchomeRefundTargets = pchomeRefundOrders
    .map(order => String(order.platformOrderId || order.id).replace(/^pchome:/, ''));
  const pchomeUnsyncedRefundCount = pchomeRefundOrders.filter(order => !order.refundUpdatedAt).length;

  return {
    entries,
    completed: shopeeCompleted,
    totalLedgerCount: allCompleted.size,
    shopeeKnownCount,
    shopeeDetailCount: shopeeOrders.length,
    pending,
    failedCount: pending.filter(entry => entry.failed).length,
    refreshTargets: sortedShopee.filter(order => recentIds.has(String(order.id))).map(order => String(order.id)),
    pchomeSavedCount: pchomeOrders.length,
    pchomeCompleteCount: pchomeOrders.length - pchomeDetailTargets.length,
    pchomeDetailTargets,
    pchomeRefundTargets,
    pchomeUnsyncedRefundCount,
    fullScanDone: Boolean(records.orderQueueScanComplete)
  };
}

async function getSnapshot(tabId, includeRaw = false) {
  const [{result}] = await chrome.scripting.executeScript({
    target: {tabId},
    world: 'MAIN',
    args: [includeRaw],
    func: includeRaw => {
      let snapshot = null;
      const receive = event => { snapshot = JSON.parse(event.detail); };
      document.addEventListener('purchase-capture:v2:response', receive, {once: true});
      try {
        document.dispatchEvent(new CustomEvent('purchase-capture:v2:request', {detail: includeRaw}));
      } finally {
        document.removeEventListener('purchase-capture:v2:response', receive);
      }
      return snapshot;
    }
  });
  return result;
}

async function navigateTo(tab, url, reuseActiveTab) {
  try {
    if (reuseActiveTab && tab?.id) {
      await chrome.tabs.update(tab.id, {url});
      window.close();
      return;
    }
  } catch {}
  await chrome.tabs.create({url});
  window.close();
}

async function readActiveTab() {
  let queue = await queueState();
  const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
  const supportedPage = /^https?:\/\//.test(tab?.url || '');
  const parsedUrl = (() => { try { return new URL(tab?.url); } catch { return null; } })();
  const hostname = parsedUrl?.hostname || '';
  const pathname = parsedUrl?.pathname || '';

  const shopeePage = /^https:\/\/shopee\.tw\/(?:user\/purchase(?:[/?#]|$)|return\/detail\/returnid\/\d+(?:[/?#]|$))/.test(tab?.url || '');
  const platform = hostname === '24h.pchome.com.tw' || hostname.endsWith('.pchome.com.tw') ? 'pchome'
    : hostname === 'shopee.tw' || hostname.endsWith('.shopee.tw') ? 'shopee'
      // mo店+ 的商店頁也在 momoshop.com.tw；舊摩天商城網域 momomall.com.tw 會轉址到這裡。
      // 兩者要等訂單資料才能區分，網域層一律視為 momo。
      : /(^|\.)(?:momoshop|momomall)\.com\.tw$/.test(hostname) ? 'momo' : 'other';
  const pchomeHost = hostname === '24h.pchome.com.tw';
  const pchomeOrderPage = pchomeHost && /^\/vip\/order\/?$/.test(pathname);

  const platformMeta = {
    shopee: {name: '蝦皮購物', icon: '../../assets/brand/platform-shopee.svg'},
    pchome: {name: 'PChome 24h購物', icon: '../../assets/brand/platform-pchome.svg'},
    momo: {name: 'momo購物網／mo店+', icon: '../../assets/brand/platform-momo.svg'},
    other: {name: hostname || '一般網頁', icon: ''}
  }[platform];

  platformBadge.dataset.platform = platform;
  platformName.textContent = platformMeta.name;
  if (platformMeta.icon) {
    platformIcon.src = platformMeta.icon;
    platformIcon.hidden = false;
  } else {
    platformIcon.hidden = true;
  }

  // Platform-scoped advanced tools visibility (never show Shopee controls on PChome/other)
  const isShopee = platform === 'shopee';
  const isMomo = platform === 'momo';
  shopeeScanSetting.hidden = !isShopee;
  scanFull.hidden = !isShopee;
  refillDetails.hidden = !isShopee;
  if (isMomo) {
    advancedTitle.textContent = '開發攔截工具';
    advancedTools.open = true;
  } else if (platform === 'other') {
    advancedTitle.textContent = '開發攔截工具';
  }

  // Quick navigation actions
  goShopee.addEventListener('click', () => navigateTo(tab, 'https://shopee.tw/user/purchase', platform === 'shopee'));
  goPchome.addEventListener('click', () => navigateTo(tab, 'https://24h.pchome.com.tw/vip/order', platform === 'pchome'));
  reloadTab.addEventListener('click', async () => {
    if (!tab?.id) return;
    await chrome.tabs.reload(tab.id);
    window.close();
  });

  // Direct 1-click CSV download from popup
  downloadCsv.addEventListener('click', async () => {
    if (csvDownloading) return;
    csvDownloading = true;
    downloadCsv.disabled = true;
    const label = downloadCsv.querySelector('span');
    const original = label.textContent;
    label.textContent = '整理中…';
    let url;
    try {
      const history = await expenseHistory.readHistory();
      if (!history.size) {
        setAlert('目前尚未保存可匯出的訂單紀錄。', 'warning', 4500);
        return;
      }
      const csv = historyPurchaseCsv(history.values());
      url = URL.createObjectURL(new Blob(['\uFEFF', csv], {type: 'text/csv;charset=utf-8'}));
      const filename = `buybook-expenses-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
      await chrome.downloads.download({url, filename});
      setAlert(`已開始下載全部 ${history.size.toLocaleString('zh-TW')} 筆訂單的對帳 CSV。`, 'success', 5000);
    } catch {
      setAlert('CSV 下載失敗，請改由管理後台下載。', 'danger', 5000);
    } finally {
      if (url) setTimeout(() => URL.revokeObjectURL(url), 60000);
      label.textContent = original;
      csvDownloading = false;
      downloadCsv.disabled = !queue.totalLedgerCount;
    }
  });

  function updateLedgerPill() {
    ledgerTotalPill.textContent = queue.totalLedgerCount.toLocaleString('zh-TW');
    ledgerTotalPill.hidden = !queue.totalLedgerCount;
  }
  updateLedgerPill();

  if (!tab?.id || !supportedPage) {
    runBadge.dataset.state = 'idle';
    runBadgeText.textContent = '未連線';
    statusEl.textContent = '請開啟已支援的購物平台訂單頁，或直接進入管理後台查看紀錄。';
    pageGuideActions.hidden = false;
    goShopee.hidden = false;
    goPchome.hidden = false;
    goShopee.classList.remove('primary');
    goPchome.classList.remove('primary');
    reloadTab.hidden = true;
    advancedTools.hidden = true;
    return;
  }

  let commandPending = false;
  let queueRevision;

  async function refresh() {
    const snapshot = await getSnapshot(tab.id);
    const run = snapshot?.automation;
    const targetCount = run?.targetCount ?? run?.targets?.length ?? 0;
    const running = run?.state === 'running';
    const revision = JSON.stringify([run?.phase, run?.state, run?.found, run?.processed]);
    if (queueRevision !== revision) {
      queue = await queueState();
      queueRevision = revision;
      updateLedgerPill();
    }

    renderActivity(run);
    const inactive = !snapshot || running || commandPending;

    // Advanced hint & controls
    const rawCount = snapshot?.rawCount || 0;
    advancedHint.textContent = rawCount > 0 ? `已攔截 ${rawCount} 筆` : '';
    clearCapture.disabled = inactive || (!snapshot?.count && run?.state === 'idle');
    scanFull.disabled = inactive || !shopeePage;
    refillDetails.disabled = inactive || !shopeePage || !queue.completed.size;
    exportRaw.disabled = inactive || !rawCount;
    exportRaw.textContent = rawCount > 0 ? `匯出原始 JSON (${rawCount})` : '匯出原始 JSON';

    // Top status pill
    if (!snapshot) {
      runBadge.dataset.state = 'warning';
      runBadgeText.textContent = '需重新整理';
    } else if (running) {
      runBadge.dataset.state = 'running';
      runBadgeText.textContent = {
        pchome: '翻頁掃描中',
        'pchome-details': '補齊細項中',
        'pchome-refunds': '同步退款中',
        scan: run?.refundSync ? '同步退款中' : '掃描清單中'
      }[run?.phase] || '補明細中';
    } else if (run?.state === 'done') {
      runBadge.dataset.state = 'done';
      runBadgeText.textContent = run?.phase === 'scan' ? '清單已保存' : '已完成';
    } else if (run?.state === 'stopped') {
      runBadge.dataset.state = 'idle';
      runBadgeText.textContent = '已停止';
    } else if (run?.state === 'error' || run?.state === 'storage-error') {
      runBadge.dataset.state = 'error';
      runBadgeText.textContent = run?.state === 'storage-error' ? '暫存不足' : '採集中斷';
    } else if (shopeePage || pchomeOrderPage) {
      runBadge.dataset.state = 'ready';
      runBadgeText.textContent = '就緒';
    } else if (platform === 'shopee' || platform === 'pchome') {
      runBadge.dataset.state = 'idle';
      runBadgeText.textContent = '請切換頁面';
    } else if (isMomo) {
      runBadge.dataset.state = 'idle';
      runBadgeText.textContent = '待接入';
    } else {
      runBadge.dataset.state = 'idle';
      runBadgeText.textContent = '非購物頁';
    }

    // RUNNING VIEW
    if (running) {
      heroKpi.hidden = true;
      heroRunning.hidden = false;
      captureFlow.hidden = true;
      pageGuideActions.hidden = true;
      statusEl.hidden = true;
      setAlert('');
      stopCapture.disabled = commandPending;

      const maxProgress = ['fill', 'pchome-details', 'pchome-refunds', 'pchome'].includes(run?.phase) ? targetCount : 0;
      const progressCount = run?.phase === 'scan' || run?.phase === 'pchome' ? run.found || 0 : run?.index || 0;
      if (maxProgress) {
        runProgress.max = maxProgress;
        runProgress.value = progressCount;
        const percent = Math.min(100, Math.round(100 * progressCount / maxProgress));
        captureDial.hidden = false;
        captureSpinner.hidden = true;
        captureDial.style.setProperty('--completion', `${percent}%`);
        capturePercent.textContent = `${percent}%`;
      } else {
        runProgress.removeAttribute('value');
        captureDial.hidden = true;
        captureSpinner.hidden = false;
      }

      runningTitle.textContent = run?.phase === 'pchome' ? '正在掃描 PChome 訂單頁'
        : run?.phase === 'pchome-details' ? '正在補齊 PChome 訂單細項'
        : run?.phase === 'pchome-refunds' ? '正在同步 PChome 退貨明細'
        : run?.refundSync ? '正在同步蝦皮退貨／退款'
        : run?.phase === 'scan' ? '正在掃描蝦皮購買清單'
        : run?.refreshRecent ? '正在更新近期訂單狀態'
        : run?.force ? '正在重撈全部訂單明細'
        : '正在補齊蝦皮訂單明細';

      runningSub.textContent = run?.phase === 'pchome'
        ? `已採集 ${run?.found || 0}／${targetCount || '…'} 筆訂單`
        : run?.phase === 'pchome-details'
        ? `進度 ${run.index}／${targetCount} 筆 · 成功 ${run.processed} 筆 · 待重試 ${run.missed} 筆`
        : run?.phase === 'pchome-refunds'
        ? `進度 ${run.index}／${targetCount} 筆 · 已同步 ${run.processed} 筆${run.missed ? ` · 未取得 ${run.missed} 筆` : ''}`
        : targetCount
        ? `第 ${run.batch || 1}／${Math.ceil(targetCount / 25)} 批 · 已處理 ${run.index}／${targetCount} 筆`
        : `已查看 ${run?.found ?? 0}${run?.scanLimit ? `／${run.scanLimit}` : ''} 筆 · 新增 ${run?.added ?? 0} 筆`;
      return;
    }

    // NON-RUNNING VIEW
    heroRunning.hidden = true;
    statusEl.hidden = false;

    // Last-run completion / error alert banner
    if (run?.state === 'done') {
      const msg = run?.phase === 'pchome'
        ? `清單採集完成：已確認 ${run?.processed || run?.found || 0}／${run?.targetCount || run?.total || 0} 筆。`
        : run?.phase === 'pchome-details'
        ? `細項補齊完成：成功 ${run.processed}／${targetCount} 筆${run.missed ? `，待重試 ${run.missed} 筆` : ''}。`
        : run?.phase === 'pchome-refunds'
        ? `PChome 退貨明細同步完成：已同步 ${run.processed}／${targetCount} 筆${run.missed ? `，${run.missed} 筆未取得` : ''}。`
        : run?.phase === 'scan' ? (run.found
          ? (run.limitReached ? `已達本輪 ${run.scanLimit} 筆上限，可繼續掃描或先補明細。`
            : run.added ? `找到 ${run.added} 筆新訂單，可點擊下方補齊明細。` : '這段清單沒有新訂單。') +
            (run.backfilled ? `（補上 ${run.backfilled} 筆清單預覽）` : '')
          : (queue.entries.length ? '清單已掃描完畢，沒有更多訂單。' : '未找到訂單，請確認已登入且清單已載入。'))
        : `${run?.refundSync ? '退貨退款同步完成' : run?.refreshRecent ? '近期訂單更新完成' : '明細採集完成'}：處理 ${run?.processed ?? run?.index ?? 0} 筆${run?.missed ? `，${run.missed} 筆未取得` : ''}。`;
      setAlert(msg, run?.missed || run?.limitReached ? 'warning' : 'success');
    } else if (run?.state === 'stopped') {
      setAlert('已停止採集，已保存的紀錄可立即下載或在後台查看。', '');
    } else if (run?.state === 'error') {
      setAlert(run?.phase === 'pchome'
        ? `PChome 清單未收齊（已確認 ${run.processed || 0}／${run.total ?? '未知'} 筆），請重新掃描。`
        : '採集中斷，已保存的紀錄仍可在管理後台查看。', 'danger');
    } else if (run?.state === 'storage-error') {
      setAlert('本機暫存空間不足，已停止採集。', 'danger');
    } else if (!csvDownloading && Date.now() >= transientAlertUntil) {
      setAlert('');
    }

    // Case 1: Snapshot missing on a supported order page -> prompt 1-click reload
    if (!snapshot && (shopeePage || pchomeOrderPage)) {
      heroKpi.hidden = true;
      captureFlow.hidden = true;
      statusEl.textContent = '外掛剛安裝或頁面尚未連線，重新整理目前分頁即可開始採集。';
      pageGuideActions.hidden = false;
      goShopee.hidden = true;
      goPchome.hidden = true;
      reloadTab.hidden = false;
      return;
    }

    // Case 2: Supported platform (Shopee or PChome)
    if (platform === 'shopee' || platform === 'pchome') {
      const saved = isShopee ? queue.shopeeKnownCount : queue.pchomeSavedCount;
      const complete = isShopee ? queue.shopeeDetailCount : queue.pchomeCompleteCount;
      const pendingCount = isShopee ? queue.pending.length : queue.pchomeDetailTargets.length;

      heroKpi.hidden = false;
      kpiSaved.textContent = saved.toLocaleString('zh-TW');
      kpiComplete.textContent = complete.toLocaleString('zh-TW');
      kpiPending.textContent = pendingCount.toLocaleString('zh-TW');
      kpiCompleteBox.classList.toggle('is-complete', saved > 0 && pendingCount === 0);
      kpiPendingBox.classList.toggle('is-pending', pendingCount > 0);

      // Subcase 2a: On Shopee/PChome, but NOT on the order list page
      if ((isShopee && !shopeePage) || (platform === 'pchome' && !pchomeOrderPage)) {
        const canFillPchomeHere = platform === 'pchome' && pchomeHost && snapshot && pendingCount > 0;
        statusEl.textContent = isShopee
          ? '前往蝦皮「購買清單」頁面，即可一鍵掃描訂單與補齊明細。'
          : canFillPchomeHere
          ? `目前頁面上可直接補齊 ${pendingCount} 筆待補細項，或前往訂單查詢頁掃描全部訂單。`
          : '前往 PChome 訂單查詢頁，即可自動翻頁採集全部訂單（瀏覽訂單時亦會自動保存）。';

        pageGuideActions.hidden = false;
        goShopee.hidden = !isShopee;
        goPchome.hidden = isShopee;
        goShopee.classList.toggle('primary', isShopee);
        goPchome.classList.toggle('primary', !isShopee && !canFillPchomeHere);
        reloadTab.hidden = true;

        if (!canFillPchomeHere) {
          captureFlow.hidden = true;
          return;
        }
      } else {
        pageGuideActions.hidden = true;
        statusEl.textContent = isShopee
          ? '「找訂單」與「補明細」可分開執行，隨時中斷也不會遺失已存紀錄。'
          : '瀏覽 PChome 訂單時會自動採集，也可點擊下方按鈕批次補齊全部歷史紀錄。';
      }

      // Render guided 3-step workflow
      captureFlow.hidden = false;

      const nextStep = isShopee
        ? (saved === 0 || run?.limitReached ? 'find' : pendingCount > 0 ? 'detail' : queue.totalLedgerCount > 0 ? 'export' : 'find')
        : (saved === 0 ? 'find' : pendingCount > 0 ? 'detail' : queue.totalLedgerCount > 0 ? 'export' : 'find');

      // Step 1: Find orders
      const step1Done = saved > 0 && !run?.limitReached;
      setStepMarker(stepFind, 1, nextStep === 'find' ? 'active' : step1Done ? 'done' : 'todo');
      if (isShopee) {
        scanState.textContent = saved ? `已收錄 ${saved} 筆蝦皮訂單` : '先掃描購買清單以收集訂單編號';
        const showScanBtn = !(queue.fullScanDone && pendingCount > 0 && !run?.limitReached);
        scanList.hidden = !showScanBtn;
        platformCapture.hidden = true;
        scanList.disabled = inactive;
        scanList.textContent = run?.limitReached ? '繼續掃描' : queue.fullScanDone ? '找新訂單' : '掃描清單';
        scanList.classList.toggle('primary', nextStep === 'find');
      } else {
        scanState.textContent = saved ? `已收錄 ${saved} 筆 PChome 訂單` : '自動翻頁收錄全部 PChome 訂單';
        scanList.hidden = true;
        platformCapture.hidden = !pchomeOrderPage;
        platformCapture.disabled = inactive;
        platformCapture.textContent = saved ? '重新掃描' : '掃描全部訂單';
        platformCapture.classList.toggle('primary', nextStep === 'find');
      }

      // Step 2: Fill details
      const step2Done = saved > 0 && pendingCount === 0;
      setStepMarker(stepDetail, 2, nextStep === 'detail' ? 'active' : step2Done ? 'done' : 'todo');
      if (isShopee) {
        fillState.textContent = pendingCount
          ? `還有 ${pendingCount} 筆待補明細${queue.failedCount ? `（含 ${queue.failedCount} 筆待重試）` : ''}`
          : saved ? '所有蝦皮訂單明細皆已補齊' : '掃描清單後即可自動補齊明細';
        fillDetails.hidden = !pendingCount;
        platformDetails.hidden = true;
        fillDetails.disabled = inactive;
        fillDetails.textContent = queue.failedCount || queue.completed.size ? '繼續補明細' : '補齊明細';
        fillDetails.classList.toggle('primary', nextStep === 'detail');
      } else {
        fillState.textContent = pendingCount
          ? `還有 ${pendingCount} 筆缺少完整商品與付款細項`
          : saved ? '所有 PChome 訂單細項皆已補齊' : '收錄訂單後即可自動補齊細項';
        fillDetails.hidden = true;
        platformDetails.hidden = !pendingCount;
        platformDetails.disabled = inactive;
        platformDetails.textContent = `補齊 ${pendingCount} 筆`;
        platformDetails.classList.toggle('primary', nextStep === 'detail');
      }
      detailDoneChip.hidden = !step2Done;
      detailWaitChip.hidden = saved > 0;

      // Step 3: Export CSV
      setStepMarker(stepExport, 3, nextStep === 'export' ? 'active' : 'todo');
      exportState.textContent = queue.totalLedgerCount
        ? `立即下載全部 ${queue.totalLedgerCount.toLocaleString('zh-TW')} 筆對帳表`
        : '採集完成後即可下載對帳表';
      downloadCsv.disabled = csvDownloading || !queue.totalLedgerCount;
      downloadCsv.classList.toggle('primary', nextStep === 'export');

      // Quick-sync utilities (Shopee & PChome refunds)
      const hasShopeeQuick = isShopee && shopeePage;
      const hasPchomeRefunds = platform === 'pchome' && pchomeHost && queue.pchomeRefundTargets.length > 0;
      const hasRefresh = hasShopeeQuick && queue.refreshTargets.length > 0;
      shopeeQuickSync.hidden = !hasShopeeQuick && !hasPchomeRefunds;
      refreshRecent.hidden = !hasRefresh;
      refreshRecent.disabled = inactive;
      refreshRecent.textContent = `更新近期 (${queue.refreshTargets.length})`;
      syncRefunds.hidden = !hasShopeeQuick && !hasPchomeRefunds;
      syncRefunds.disabled = inactive;
      syncRefunds.textContent = hasPchomeRefunds
        ? (queue.pchomeUnsyncedRefundCount > 0
          ? `同步退貨明細 (${queue.pchomeUnsyncedRefundCount})`
          : `重新同步退貨明細 (${queue.pchomeRefundTargets.length})`)
        : '同步退貨退款';
      return;
    }

    // Case 3: momo / mo店+ / Other websites
    heroKpi.hidden = true;
    captureFlow.hidden = true;
    pageGuideActions.hidden = false;
    goShopee.hidden = false;
    goPchome.hidden = false;
    goShopee.classList.remove('primary');
    goPchome.classList.remove('primary');
    reloadTab.hidden = true;
    statusEl.textContent = isMomo
      ? `${platformMeta.name}的欄位對應開發中，目前可先用下方工具匯出原始攔截 JSON，或前往已支援的平台。`
      : '此網站尚未支援自動採集。請前往蝦皮或 PChome 訂單頁，或開啟管理後台檢視既有帳本。';
  }

  async function command(action) {
    if (commandPending) return;
    commandPending = true;
    for (const button of [scanList, scanFull, fillDetails, refreshRecent, syncRefunds, refillDetails, stopCapture, clearCapture]) {
      button.disabled = true;
    }
    try {
      queue = await queueState();
      let instruction = {action};
      if (action === 'scan' || action === 'scan-full' || action === 'refund') {
        await scanPreferencesReady;
        instruction = {
          action: action === 'refund' ? 'refund' : 'scan',
          continueInPlace: action === 'scan',
          refundSync: action === 'refund',
          scanLimit: action !== 'refund' && limitEnabled.checked ? Number(limitValue.value) : null,
          ids: [...new Set([...queue.completed, ...queue.entries.map(entry => entry.id)])],
          previewIds: action === 'scan-full' ? queue.pending.filter(entry => !entry.hasPreview).map(entry => entry.id) : []
        };
      } else if (action === 'fill' || action === 'refresh' || action === 'refill') {
        const force = action !== 'fill';
        const routes = new Map(queue.entries.map(entry => [entry.id, entry.route]));
        const ids = action === 'refresh' ? queue.refreshTargets : [...queue.completed];
        instruction = {
          action: 'fill',
          force,
          refreshRecent: action === 'refresh',
          targets: force
            ? ids.map(id => [id, routes.get(id) || `/user/purchase/order/${id}`])
            : queue.pending.map(entry => [entry.id, entry.route])
        };
      }
      const [{result}] = await chrome.scripting.executeScript({
        target: {tabId: tab.id},
        world: 'MAIN',
        args: [instruction],
        func: instruction => {
          let accepted = null;
          const receive = event => { accepted = event.detail; };
          document.addEventListener('purchase-capture:v2:auto-result', receive);
          try {
            document.dispatchEvent(new CustomEvent('purchase-capture:v2:auto', {detail: instruction}));
          } finally {
            document.removeEventListener('purchase-capture:v2:auto-result', receive);
          }
          return accepted;
        }
      });
      if (result !== true) {
        setAlert(result === null
          ? '網頁未載入採集腳本，請重新整理蝦皮購買清單。'
          : '目前無法執行，請在購買清單啟動或等待目前的任務結束。', 'warning', 5000);
        return;
      }
    } catch {
      setAlert('頁面切換中，正在重新連線…', '', 3000);
    } finally {
      commandPending = false;
      await refresh().catch(() => {});
    }
  }

  scanList.addEventListener('click', () => command('scan'));
  scanFull.addEventListener('click', () => command('scan-full'));
  fillDetails.addEventListener('click', () => command('fill'));
  refreshRecent.addEventListener('click', () => command('refresh'));
  syncRefunds.addEventListener('click', async () => {
    if (platform === 'pchome') {
      queue = await queueState();
      const targets = queue.pchomeRefundTargets;
      if (!targets.length) return;
      syncRefunds.disabled = true;
      const [{result}] = await chrome.scripting.executeScript({
        target: {tabId: tab.id},
        world: 'MAIN',
        args: [targets],
        func: targets => {
          let accepted = false;
          const receive = event => { accepted = event.detail; };
          document.addEventListener('purchase-capture:v2:auto-result', receive);
          document.dispatchEvent(new CustomEvent('purchase-capture:v2:auto',
            {detail: {action: 'pchome-refunds', targets}}));
          document.removeEventListener('purchase-capture:v2:auto-result', receive);
          return accepted;
        }
      });
      if (result !== true) {
        syncRefunds.disabled = false;
        setAlert('目前無法同步退貨明細，請停留在 PChome 24h購物頁面再試。', 'warning', 5000);
      } else {
        await refresh().catch(() => {});
      }
      return;
    }
    command('refund');
  });
  refillDetails.addEventListener('click', () => command('refill'));
  stopCapture.addEventListener('click', () => command('stop'));
  clearCapture.addEventListener('click', () => command('clear'));

  exportRaw.addEventListener('click', async () => {
    exportRaw.disabled = true;
    try {
      const snapshot = await getSnapshot(tab.id, true);
      const payload = {
        format: 'shopee-expense-exporter-raw-capture',
        version: 2,
        sourcePage: snapshot?.sourcePage || {
          url: tab.url || '', title: tab.title || '',
          origin: tab.url ? new URL(tab.url).origin : '',
          referrer: '', language: '', capturedAt: new Date().toISOString()
        },
        exportedAt: new Date().toISOString(),
        responses: snapshot?.rawResponses || []
      };
      if (!payload.responses.length) {
        rawExportStatus.textContent = '目前沒有可匯出的原始攔截資料，請先操作頁面。';
        return;
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
      const url = URL.createObjectURL(blob);
      try {
        const stamp = new Date().toISOString().replaceAll(':', '-').replace(/\.\d{3}Z$/, 'Z');
        await chrome.downloads.download({url, filename: `buybook-raw-capture-${stamp}.json`, saveAs: true});
        rawExportStatus.textContent = `已下載 ${payload.responses.length} 筆未篩選回應（可能含個資）。`;
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
    } catch {
      rawExportStatus.textContent = '原始資料匯出失敗，請重新整理頁面後再試。';
    } finally {
      exportRaw.disabled = false;
    }
  });

  platformCapture.addEventListener('click', async () => {
    platformCapture.disabled = true;
    platformCapture.textContent = '啟動中…';
    const [{result}] = await chrome.scripting.executeScript({
      target: {tabId: tab.id},
      world: 'MAIN',
      func: () => {
        let accepted = false;
        const receive = event => { accepted = event.detail; };
        document.addEventListener('purchase-capture:v2:auto-result', receive);
        document.dispatchEvent(new CustomEvent('purchase-capture:v2:auto', {detail: {action: 'pchome-scan'}}));
        document.removeEventListener('purchase-capture:v2:auto-result', receive);
        return accepted;
      }
    });
    if (result !== true) {
      platformCapture.disabled = false;
      platformCapture.textContent = '掃描全部訂單';
      setAlert('請停留在 PChome 訂單查詢首頁，再重新嘗試。', 'warning', 5000);
    } else {
      await refresh().catch(() => {});
    }
  });

  platformDetails.addEventListener('click', async () => {
    queue = await queueState();
    platformDetails.disabled = true;
    const targets = queue.pchomeDetailTargets;
    const [{result}] = await chrome.scripting.executeScript({
      target: {tabId: tab.id},
      world: 'MAIN',
      args: [targets],
      func: targets => {
        let accepted = false;
        const receive = event => { accepted = event.detail; };
        document.addEventListener('purchase-capture:v2:auto-result', receive);
        document.dispatchEvent(new CustomEvent('purchase-capture:v2:auto',
          {detail: {action: 'pchome-details', targets}}));
        document.removeEventListener('purchase-capture:v2:auto-result', receive);
        return accepted;
      }
    });
    if (result !== true) {
      platformDetails.disabled = false;
      setAlert('目前無法補細項，請停留在 PChome 訂單查詢頁再試。', 'warning', 5000);
    } else {
      await refresh().catch(() => {});
    }
  });

  if (!await getSnapshot(tab.id)) {
    await chrome.scripting.executeScript({
      target: {tabId: tab.id}, files: ['src/content/session.js']
    });
    await chrome.scripting.executeScript({
      target: {tabId: tab.id},
      world: 'MAIN',
      files: ['src/content/capture.js']
    });
  }
  await refresh();
  let refreshing = false;
  setInterval(async () => {
    if (refreshing) return;
    refreshing = true;
    try {
      await refresh();
    } catch {
      statusEl.textContent = '訂單頁面切換中，正在重新連線…';
    } finally {
      refreshing = false;
    }
  }, 1200);
}

readActiveTab().catch(() => {
  runBadge.dataset.state = 'warning';
  runBadgeText.textContent = '無法連線';
  statusEl.textContent = '無法讀取目前頁面，請重新整理後再試。';
});
