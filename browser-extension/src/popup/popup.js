const status = document.querySelector('#status');
const autoStatus = document.querySelector('#auto-status');
const scanList = document.querySelector('#scan-list');
const scanFull = document.querySelector('#scan-full');
const fillDetails = document.querySelector('#fill-details');
const refreshRecent = document.querySelector('#refresh-recent');
const syncRefunds = document.querySelector('#sync-refunds');
const stopCapture = document.querySelector('#stop-capture');
const clearCapture = document.querySelector('#clear-capture');
const refillDetails = document.querySelector('#refill-details');
const exportRaw = document.querySelector('#export-raw');
const rawExportStatus = document.querySelector('#raw-export-status');
const runBadge = document.querySelector('#run-badge');
const activityList = document.querySelector('#activity-list');
const limitEnabled = document.querySelector('#scan-limit-enabled');
const limitChoice = document.querySelector('#scan-limit-choice');
const limitValue = document.querySelector('#scan-limit');
let activityRevision;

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
    scanLimitEnabled: limitEnabled.checked, scanLimitCount: Number(limitValue.value)
  }).catch(console.error);
}
limitEnabled.addEventListener('change', saveScanPreferences);
limitValue.addEventListener('change', saveScanPreferences);

const activityTime = new Intl.DateTimeFormat('zh-TW', {
  timeZone: 'Asia/Taipei', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});

function renderActivity(run) {
  const revision = JSON.stringify(run?.activity || []);
  document.querySelector('#duplicate-count').textContent = run?.refundSync
    ? '本輪同步退貨／退款訂單'
    : run?.refreshRecent
    ? '本輪只更新近期與未完成訂單'
    : run?.force ? '本輪重撈全部已採集訂單'
    : run?.phase === 'scan' ? `新增 ${run.added || 0} 筆 · 已保存，跳過 ${run.skipped || 0} 筆`
      : `未取得明細 ${run?.missed || 0} 筆`;
  if (activityRevision === revision) return;
  activityRevision = revision;
  const entries = [...(run?.activity || [])].reverse();
  const rows = entries.map(entry => {
    const row = document.createElement('li');
    const time = document.createElement('time');
    time.className = 'muted';
    time.dateTime = entry.at;
    time.textContent = activityTime.format(new Date(entry.at));
    const status = buyerLabels.status(entry.status);
    const message = {
      scan: '掃描全部購買清單',
      continue: '從目前位置繼續往下找訂單',
      batch: '開始讀取下一批訂單明細',
      reading: `${entry.id} · 讀取明細中`,
      refreshing: `${entry.id} · 已採集，重新讀取`,
      captured: `${entry.id} · 已取得明細${status ? ` · ${status}` : ''}`,
      failed: `${entry.id} · 未取得明細`,
      retry: `${entry.id} · 重新嘗試讀取`,
      skipped: entry.status > 1 ? `已跳過 ${entry.status} 筆重複訂單（含 ${entry.id}）`
        : `${entry.id} · 已採集，跳過`
    }[entry.kind];
    row.append(time, document.createTextNode(message || '採集狀態更新'));
    return row;
  });
  if (!rows.length) {
    const empty = document.createElement('li');
    empty.className = 'muted';
    empty.textContent = '開始採集後會顯示進度。';
    rows.push(empty);
  }
  activityList.replaceChildren(...rows);
}

async function queueState() {
  const [records, history, entries] = await Promise.all([
    chrome.storage.local.get(null), expenseHistory.readHistory({includeCsvRows: false}), expenseHistory.readQueue({includePreview: false})
  ]);
  const completed = new Set([...history.keys()].map(String).concat(
    Object.keys(records).filter(key => /^order:\d+$/.test(key)).map(key => key.slice(6))));
  const sortedHistory = [...history.values()].sort((a, b) =>
    (b.orderedAt || b.updatedAt || '').localeCompare(a.orderedAt || a.updatedAt || ''));
  const terminalStatuses = new Set([
    'label_order_completed', 'label_completed', 'label_rated',
    'label_order_cancelled', 'label_cancelled'
  ]);
  // Always revisit orders that can still change, plus a small recent window. This keeps
  // routine updates quick even when the local ledger contains thousands of old orders.
  const recentIds = new Set(sortedHistory.slice(0, 20).map(order => String(order.id)));
  for (const order of sortedHistory) {
    if (!terminalStatuses.has(order.status)) recentIds.add(String(order.id));
  }
  return {
    entries, completed, detailCount: history.size,
    refreshTargets: sortedHistory.filter(order => recentIds.has(String(order.id))).map(order => String(order.id)),
    pchomeDetailTargets: sortedHistory.filter(order => order.platform === 'pchome' &&
      order.detailComplete !== true).map(order => String(order.platformOrderId || order.id).replace(/^pchome:/, '')),
    pending: entries.filter(entry => !completed.has(entry.id)),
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

async function readActiveTab() {
  let queue = await queueState();
  const scanState = document.querySelector('#scan-state');
  const fillState = document.querySelector('#fill-state');
  function describeQueue() {
    const knownCount = new Set([...queue.completed, ...queue.entries.map(entry => entry.id)]).size;
    scanState.textContent = knownCount ? `已保存 ${knownCount} 筆訂單編號` : '先保存購買清單中的訂單編號。';
    const failed = queue.pending.filter(entry => entry.failed).length;
    fillState.textContent = knownCount
      ? `明細已取得 ${queue.detailCount} 筆 · 待補 ${queue.pending.length} 筆${failed ? `（含 ${failed} 筆待重試）` : ''} · 可更新 ${queue.refreshTargets.length} 筆近期／未完成訂單。`
      : '掃描清單後即可補明細。';
    if (platform === 'pchome') {
      const pchomeCount = [...queue.completed].filter(id => id.startsWith('pchome:')).length;
      scanState.textContent = pchomeCount
        ? `已保存 ${pchomeCount} 筆 PChome 訂單。` : '先自動翻頁保存 PChome 訂單。';
      fillState.textContent = queue.pchomeDetailTargets.length
        ? `待補 ${queue.pchomeDetailTargets.length} 筆完整商品與付款明細。`
        : pchomeCount ? 'PChome 訂單細項已補齊。' : '找到訂單後即可補明細。';
    }
  }
  const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
  const supportedPage = /^https?:\/\//.test(tab?.url || '');
  const shopeePage = /^https:\/\/shopee\.tw\/(?:user\/purchase(?:[/?#]|$)|return\/detail\/returnid\/\d+(?:[/?#]|$))/.test(tab?.url || '');
  const hostname = (() => { try { return new URL(tab?.url).hostname; } catch { return ''; } })();
  const platform = hostname === '24h.pchome.com.tw' || hostname.endsWith('.pchome.com.tw') ? 'pchome'
    : hostname === 'shopee.tw' || hostname.endsWith('.shopee.tw') ? 'shopee'
      : /(^|\.)momoshop\.com\.tw$/.test(hostname) ? 'momo'
        : /(^|\.)momoshopplus\.com\.tw$/.test(hostname) ? 'momoshopplus' : 'other';
  const platformNames = {shopee: '蝦皮購物', pchome: 'PChome 24h', momo: 'momo 購物',
    momoshopplus: 'momo 店+', other: '通用測試'};
  document.querySelector('#platform-badge').textContent = platformNames[platform];
  if (platform !== 'shopee') document.querySelector('#advanced-tools').open = true;
  const platformGuide = document.querySelector('#platform-guide');
  const platformGuideText = document.querySelector('#platform-guide-text');
  const platformCapture = document.querySelector('#platform-capture');
  const platformDetails = document.querySelector('#platform-details');
  document.querySelector('#capture-flow').hidden = !['shopee', 'pchome'].includes(platform);
  if (platform !== 'shopee') {
    platformGuide.hidden = false;
    platformGuideText.textContent = platform === 'pchome'
      ? `目前網站：${hostname}。PChome 已連接，瀏覽訂單查詢或訂單明細後，資料會自動整理到管理後台。`
      : platform === 'momo' || platform === 'momoshopplus'
        ? `目前網站：${hostname}。${platformNames[platform]}尚待建立欄位對應；目前可先匯出原始攔截 JSON。`
        : `目前網站：${hostname || '無法辨識'}。請切換到購物平台的訂單頁；此頁只能匯出原始 API 測試資料。`;
    platformCapture.hidden = platform !== 'pchome';
    platformDetails.hidden = platform !== 'pchome';
  }
  describeQueue();
  if (!tab?.id || !supportedPage) {
    status.textContent = '請先開啟 HTTP 或 HTTPS 網頁。';
    return;
  }
  let commandPending = false;
  let queueRevision;
  async function refresh() {
    const snapshot = await getSnapshot(tab.id);
    status.textContent = snapshot
      ? shopeePage ? '掃描清單與補明細可以分開進行。'
        : platform === 'pchome' ? 'PChome 訂單 API 會在瀏覽時自動採集。'
          : '測試模式：可匯出此網站攔截到的原始 API 回應。'
      : '請重新整理購買清單或訂單明細，再開啟此外掛。';
    const run = snapshot?.automation;
    const targetCount = run?.targetCount ?? run?.targets?.length ?? 0;
    const running = run?.state === 'running';
    const revision = JSON.stringify([run?.phase, run?.state, run?.found, run?.processed]);
    if (queueRevision !== revision) {
      queue = await queueState();
      queueRevision = revision;
      describeQueue();
    }
    renderActivity(run);
    const inactive = !snapshot || running || commandPending;
    scanList.hidden = !shopeePage || !snapshot || running || (queue.fullScanDone && queue.pending.length > 0 && !run?.limitReached);
    scanList.disabled = inactive;
    scanList.textContent = run?.limitReached ? '繼續掃描' : queue.fullScanDone ? '找新訂單' : '掃描購買清單';
    fillDetails.hidden = !shopeePage || !snapshot || running || !queue.pending.length;
    fillDetails.disabled = inactive;
    refreshRecent.hidden = !shopeePage || !snapshot || running || !queue.refreshTargets.length;
    refreshRecent.disabled = inactive;
    syncRefunds.hidden = !shopeePage || !snapshot || running;
    syncRefunds.disabled = inactive;
    fillDetails.textContent = queue.pending.some(entry => entry.failed) || queue.completed.size
      ? '繼續補明細' : '補齊明細';
    stopCapture.hidden = !running;
    stopCapture.disabled = commandPending;
    clearCapture.disabled = inactive || (!snapshot?.count && run?.state === 'idle');
    scanFull.disabled = inactive || !shopeePage;
    refillDetails.disabled = inactive || !shopeePage || !queue.completed.size;
    exportRaw.disabled = inactive || !(snapshot?.rawCount > 0);
    platformDetails.disabled = inactive || !queue.pchomeDetailTargets.length;
    platformDetails.textContent = queue.pchomeDetailTargets.length
      ? `補齊 PChome 訂單細項（${queue.pchomeDetailTargets.length} 筆）` : 'PChome 細項已補齊';
    platformCapture.disabled = inactive;
    platformCapture.textContent = running ? '正在採集全部訂單…' : '採集全部訂單頁面';
    runBadge.textContent = {
      running: run?.phase === 'pchome' ? 'PChome 翻頁中' : run?.phase === 'pchome-details' ? 'PChome 細項中' : run?.refundSync ? '同步退款中' : run?.phase === 'scan' ? '掃描中' : '補明細中',
      done: run?.phase === 'scan' ? '清單已保存' : '已完成', stopped: '已停止', error: '採集中斷',
      'storage-error': '暫存不足'
    }[run?.state] || '待命';
    runBadge.className = run?.state === 'done' ? 'badge success' :
      run?.state === 'running' ? 'badge pending' : 'badge';
    const progress = document.querySelector('#run-progress');
    progress.hidden = run?.state !== 'running';
    const maxProgress = ['fill', 'pchome-details', 'pchome'].includes(run?.phase) ? targetCount : 0;
    const progressCount = run?.phase === 'scan' || run?.phase === 'pchome' ? run.found || 0 : run?.index || 0;
    if (maxProgress) {
      progress.max = maxProgress;
      progress.value = progressCount;
    } else {
      progress.removeAttribute('value');
    }
    const percent = maxProgress ? Math.round(100 * progressCount / maxProgress) : null;
    const dial = document.querySelector('#capture-dial');
    dial.hidden = percent == null;
    dial.style.setProperty('--completion', `${percent ?? 0}%`);
    document.querySelector('#capture-percent').textContent = percent == null ? '—' : `${percent}%`;
    document.querySelector('#order-count').textContent = run?.phase === 'scan' ? run.found || 0 : run?.processed ?? 0;
    autoStatus.textContent = {
      running: run?.phase === 'pchome'
        ? `PChome 已採集 ${run?.found || 0}／${targetCount || '…'} 筆訂單。`
        : run?.phase === 'pchome-details'
        ? `PChome 已檢查 ${run.index}／${targetCount} 筆 · 已補 ${run.processed} 筆 · 待重試 ${run.missed} 筆。`
        : targetCount
        ? `第 ${run.batch || 1}／${Math.ceil(targetCount / 25)} 批，已處理 ${run.index}／${targetCount} 筆。`
        : `已查看 ${run?.found ?? 0}${run?.scanLimit ? `／${run.scanLimit}` : ''} 筆訂單，新增 ${run?.added ?? 0} 筆。`,
      done: run?.phase === 'pchome'
        ? `PChome 清單採集完成：${run?.processed || run?.found || 0}／${run?.targetCount || run?.total || 0} 筆。`
        : run?.phase === 'pchome-details'
        ? `PChome 已補齊 ${run.processed}／${targetCount} 筆 · 待重試 ${run.missed} 筆。`
        : run?.phase === 'scan' ? (run.found
        ? (run.limitReached ? `已達 ${run.scanLimit} 筆上限。可繼續掃描或先補明細。`
          : run.added ? `找到 ${run.added} 筆新訂單，可進到第 2 步補明細。` : '目前這段清單沒有新訂單。') +
          (run.backfilled ? `已補上 ${run.backfilled} 筆舊清單預覽。` : '')
        : (queue.entries.length ? '目前清單沒有更多可掃描的訂單。' : '未找到訂單。請確認已登入且購買清單已載入。'))
        : `${run?.refundSync ? '退貨退款同步完成' : run?.refreshRecent ? '近期訂單更新完成' : '採集完成'}：處理 ${run?.processed ?? run?.index ?? 0} 筆，${run?.missed ?? 0} 筆未取得明細。`,
      stopped: '已停止採集。已存好的紀錄可在管理後台下載。',
      error: run?.phase === 'pchome'
        ? `PChome 清單未收齊，已確認 ${run.processed || 0}／${run.total ?? '未知'} 筆。可重新採集。`
        : '採集中斷。已存好的紀錄可在管理後台下載。',
      'storage-error': '儲存失敗，已停止採集。'
    }[run?.state] || '';
  }
  async function command(action) {
    if (commandPending) return;
    commandPending = true;
    for (const button of [scanList, scanFull, fillDetails, refreshRecent, syncRefunds, refillDetails, stopCapture, clearCapture]) button.disabled = true;
    try {
      queue = await queueState();
      let instruction = {action};
      if (action === 'scan' || action === 'scan-full' || action === 'refund') {
        await scanPreferencesReady;
        instruction = {action: action === 'refund' ? 'refund' : 'scan',
          continueInPlace: action === 'scan', refundSync: action === 'refund',
          scanLimit: action !== 'refund' && limitEnabled.checked ? Number(limitValue.value) : null,
          ids: [...new Set([...queue.completed, ...queue.entries.map(entry => entry.id)])],
          previewIds: action === 'scan-full' ? queue.pending.filter(entry => !entry.hasPreview).map(entry => entry.id) : []};
      } else if (action === 'fill' || action === 'refresh' || action === 'refill') {
        const force = action !== 'fill';
        const routes = new Map(queue.entries.map(entry => [entry.id, entry.route]));
        const ids = action === 'refresh' ? queue.refreshTargets : [...queue.completed];
        instruction = {action: 'fill', force, refreshRecent: action === 'refresh', targets: force
          ? ids.map(id => [id, routes.get(id) || `/user/purchase/order/${id}`])
          : queue.pending.map(entry => [entry.id, entry.route])};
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
        autoStatus.textContent = result === null
          ? '網頁未載入採集腳本，請重新整理蝦皮購買清單。'
          : '目前無法執行。請在購買清單啟動採集，或等待目前的採集停止。';
        return;
      }
    } catch {
      autoStatus.textContent = '頁面正在切換，正在重新連線…';
    } finally {
      commandPending = false;
      await refresh().catch(() => {});
    }
  }
  scanList.addEventListener('click', () => command('scan'));
  scanFull.addEventListener('click', () => command('scan-full'));
  fillDetails.addEventListener('click', () => command('fill'));
  refreshRecent.addEventListener('click', () => command('refresh'));
  syncRefunds.addEventListener('click', () => command('refund'));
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
        rawExportStatus.textContent = '目前沒有可匯出的原始攔截資料。請先操作購買或退貨頁面。';
        return;
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
      const url = URL.createObjectURL(blob);
      try {
        const stamp = new Date().toISOString().replaceAll(':', '-').replace(/\.\d{3}Z$/, 'Z');
        await chrome.downloads.download({url, filename: `shopee-raw-capture-${stamp}.json`, saveAs: true});
        rawExportStatus.textContent = `已送出 ${payload.responses.length} 筆未篩選回應下載。檔案可能包含個人資料。`;
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 30000);
      }
    } catch {
      rawExportStatus.textContent = '原始資料匯出失敗，請重新整理蝦皮頁面後再試。';
    } finally {
      exportRaw.disabled = false;
    }
  });
  platformCapture.addEventListener('click', async () => {
    platformCapture.disabled = true;
    platformCapture.textContent = '正在採集全部頁面…';
    const [{result}] = await chrome.scripting.executeScript({
      target: {tabId: tab.id}, world: 'MAIN',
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
      platformCapture.textContent = '採集全部 PChome 頁面';
      rawExportStatus.textContent = '請停留在 PChome 訂單查詢首頁，再重新嘗試。';
    }
  });
  platformDetails.addEventListener('click', async () => {
    queue = await queueState();
    platformDetails.disabled = true;
    const targets = queue.pchomeDetailTargets;
    const [{result}] = await chrome.scripting.executeScript({
      target: {tabId: tab.id}, world: 'MAIN', args: [targets],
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
      rawExportStatus.textContent = '目前無法補細項，請停留在 PChome 訂單查詢頁再試。';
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
      status.textContent = '訂單頁面切換中，正在重新連線…';
    } finally {
      refreshing = false;
    }
  }, 1200);
}

readActiveTab().catch(() => {
  status.textContent = '無法讀取目前頁面，請重新整理後再試。';
});
