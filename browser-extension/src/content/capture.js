(() => {
  const installed = Symbol.for('purchase-exporter.capture.v2');
  if (window[installed]) return;
  window[installed] = true;
  const responses = [];
  const rawResponses = [];
  const automation = {state: 'idle'};
  let sessionReady = false;
  const isCapturePage = () => /^\/user\/purchase(?:\/|$)/.test(location.pathname) ||
    /^\/return\/detail\/returnid\/\d+\/?$/.test(location.pathname);
  const listPath = '/api/v4/order/get_all_order_and_checkout_list';
  const detailPath = '/api/v4/order/get_order_detail';
  const returnPath = '/api/v4/return/return_data/get_return_refund_list';
  const returnDetailPath = '/api/v4/return/return_data/get_buyer_return_refund_detail';
  const batchSize = 25;
  const knownTargets = new Map();
  const scannedTargets = new Set();
  const scanLimits = [25, 50, 100, 150];
  let knownIds = new Set();
  let previewBackfillIds = new Set();

  function sessionRequest(action, value) {
    return new Promise(resolve => {
      const id = crypto.randomUUID();
      const name = `purchase-exporter:session:${id}`;
      const timeout = setTimeout(() => {
        document.removeEventListener(name, receive);
        resolve({ok: false});
      }, 10000);
      function receive(event) {
        clearTimeout(timeout);
        resolve(JSON.parse(event.detail));
      }
      document.addEventListener(name, receive, {once: true});
      document.dispatchEvent(new CustomEvent('purchase-exporter:session', {
        detail: JSON.stringify({id, action, value})
      }));
    });
  }

  async function persistRun(discoveries = [], failedId) {
    const sent = automation.phase === 'scan' ? [] : responses.slice();
    const result = await sessionRequest('set', {
      automation, discoveries, failedId,
      responses: sent
    });
    if (result?.ok) {
      for (const response of sent) {
        const index = responses.indexOf(response);
        if (index !== -1) responses.splice(index, 1);
      }
    } else {
      automation.state = 'storage-error';
    }
    return result?.ok;
  }

  function listPreview(order) {
    const card = order.info_card || {};
    const cards = card.order_list_cards || [];
    const time = order.create_time ?? card.create_time;
    const shops = cards.map(item => item.shop_info?.shop_name).filter(Boolean);
    return {
      orderNumber: order.order_sn ?? card.order_sn,
      orderedAt: Number.isSafeInteger(time) && time > 0
        ? new Intl.DateTimeFormat('sv-SE', {
          timeZone: 'Asia/Taipei', dateStyle: 'short', timeStyle: 'medium'
        }).format(time * 1000) : undefined,
      status: order.status?.status_label?.text ?? order.status?.list_view_status_label?.text,
      listedTotal: Number.isSafeInteger(card.final_total) ? String(card.final_total / 100000) : undefined,
      currency: card.currency || 'TWD',
      shops: [...new Set(shops)],
      products: cards.flatMap(item => (item.product_info?.item_groups || [])
        .flatMap(group => group.items || [])
        .flatMap(product => {
          const components = product.ext_info?.bundle_order?.bundle_deal_items;
          return components?.length ? components : [product];
        })
        .map(product => ({
          name: product.name,
          variant: product.model_name,
          shopName: item.shop_info?.shop_name,
          quantity: product.amount,
          unitPrice: Number.isSafeInteger(product.item_price) ? String(product.item_price / 100000) : undefined
        })))
    };
  }

  function record(pageUrl, url, status, rawBody) {
    if (!url) return;
    rawResponses.push({capturedAt: new Date().toISOString(), pageUrl, url, status, rawBody});
    if (rawResponses.length > 200) rawResponses.shift();
    const parsedUrl = new URL(url);
    if (parsedUrl.hostname === 'ecvip.pchome.com.tw' &&
        /^\/fsapi\/(?:order\/(?:v2\/(?:main|detail|shippingtime|listid\/(?:all|refund))|v1\/pay)|refund\/schedule\/\d+)$/.test(parsedUrl.pathname)) {
      const captured = {capturedAt: new Date().toISOString(), pageUrl, url, status, rawBody};
      responses.push(captured);
      if (responses.length > 20) responses.shift();
      if (sessionReady && (!['pchome-details', 'pchome-refunds'].includes(automation.phase) || automation.state !== 'running')) {
        sessionRequest('set', {automation, responses: responses.slice()}).catch(() => {});
      }
      return;
    }
    if (parsedUrl.origin !== location.origin) return;
    const pathname = new URL(url).pathname;
    if (pathname !== detailPath && pathname !== listPath && pathname !== returnPath &&
        pathname !== returnDetailPath) return;
    try {
      const data = JSON.parse(rawBody, (key, value, context) =>
        key === 'order_id' && typeof value === 'number' && context?.source ? context.source : value);
      if (!data || data.error) return;
      if (pathname === listPath) {
        for (const entry of data.new_data?.order_or_checkout_data || []) {
          const order = entry.order_list_detail;
          const id = order?.info_card?.order_id;
          const key = String(id);
          if (/^\d+$/.test(key) && !(typeof id === 'number' && !Number.isSafeInteger(id)) &&
              !scannedTargets.has(key)) {
            const prior = knownTargets.get(key);
            const preview = !knownIds.has(key) || previewBackfillIds.has(key)
              ? listPreview(order) : undefined;
            knownTargets.set(key, {route: prior?.route || `${listPage}order/${key}`, preview});
          }
        }
        return;
      }
      if (pathname === returnPath) {
        for (const entry of data.data?.return_refund_list?.return_refund_previews || []) {
          const id = String(entry.return_preview?.order_id || '');
          if (!/^\d+$/.test(id) || scannedTargets.has(id)) continue;
          knownTargets.set(id, {
            route: `${listPage}order/${id}`,
            preview: {
              status: entry.return_header?.status_text_key,
              currency: entry.return_preview?.currency || 'TWD'
            }
          });
        }
        responses.push({capturedAt: new Date().toISOString(), pageUrl, url, status, rawBody});
        if (responses.length > 4) responses.shift();
        return;
      }
      if (pathname === returnDetailPath) {
        const captured = {capturedAt: new Date().toISOString(), pageUrl, url, status, rawBody};
        responses.push(captured);
        if (responses.length > 4) responses.shift();
        // A return-detail page is opened outside the normal capture automation. Save its
        // structured refund immediately; the background only persists parsed order fields.
        sessionRequest('set', {automation, responses: [captured]}).catch(() => {});
        return;
      }
    } catch {
      return;
    }
    const id = new URL(url).searchParams.get('order_id');
    const prior = responses.findIndex(response => new URL(response.url).searchParams.get('order_id') === id);
    if (prior !== -1) responses.splice(prior, 1);
    responses.push({capturedAt: new Date().toISOString(), pageUrl, url, status, rawBody});
    if (responses.length > 4) responses.shift();
  }

  const originalFetch = window.fetch;
  window.fetch = function (...args) {
    const result = originalFetch.apply(this, args);
    if (/^https?:$/.test(location.protocol)) {
      const pageUrl = location.href;
      result.then(response => {
        if (!response.url) return;
        const type = response.headers.get('content-type') || '';
        if (!/json|text\/plain/i.test(type)) return;
        return response.clone().text().then(body => record(pageUrl, response.url, response.status, body));
      }).catch(() => {});
    }
    return result;
  };

  const originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    if (/^https?:$/.test(location.protocol)) {
      const pageUrl = location.href;
      this.addEventListener('loadend', () => {
        if (this.responseType === '' || this.responseType === 'text') {
          record(pageUrl, this.responseURL, this.status, this.responseText);
        } else if (this.responseType === 'json' && this.response !== null) {
          record(pageUrl, this.responseURL, this.status, JSON.stringify(this.response));
        }
      }, {once: true});
    }
    return originalSend.apply(this, args);
  };

  document.addEventListener('purchase-capture:v2:request', event => {
    if (!/^https?:$/.test(location.protocol)) return;
    const {targets, knownIds, previewIds, ...progress} = automation;
    progress.targetCount = automation.phase === 'pchome' ? automation.total || 0 : targets?.length || 0;
    const sourcePage = {
      url: location.href,
      title: document.title,
      origin: location.origin,
      referrer: document.referrer || '',
      language: document.documentElement.lang || navigator.language || '',
      capturedAt: new Date().toISOString()
    };
    const snapshot = event.detail
      ? {sourcePage, pageUrl: location.href, exportedAt: new Date().toISOString(), responses,
        rawResponses, rawCount: rawResponses.length, automation: progress}
      : {sourcePage, count: responses.length + knownTargets.size,
        rawCount: rawResponses.length, automation: progress};
    document.dispatchEvent(new CustomEvent('purchase-capture:v2:response', {
      detail: JSON.stringify(snapshot)
    }));
  });

  const listPage = '/user/purchase/';
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  let running = false;

  function logActivity(kind, id, status) {
    const activity = automation.activity ||= [];
    activity.push({kind, id, status, at: new Date().toISOString()});
    if (activity.length > 16) activity.shift();
  }

  function stopRun() {
    automation.state = 'stopped';
    persistRun();
  }

  function scrollTarget() {
    const link = document.querySelector('a[href*="/user/purchase/order/"]');
    for (let node = link?.parentElement; node && node !== document.body; node = node.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(node).overflowY) &&
          node.scrollHeight > node.clientHeight + 4) return node;
    }
    return document.scrollingElement;
  }

  function orderTargets() {
    for (const anchor of document.querySelectorAll('a[href*="/user/purchase/order/"]')) {
      const url = new URL(anchor.href);
      const match = /^\/user\/purchase\/order\/(\d+)\/?$/.exec(url.pathname);
      if (url.origin === location.origin && match && !scannedTargets.has(match[1])) {
        const id = match[1];
        knownTargets.set(id, {preview: knownTargets.get(id)?.preview, route: url.pathname + url.search});
      }
    }
    return knownTargets;
  }

  function capturedDetails() {
    return new Set(responses.filter(response => {
      if (new URL(response.url).pathname !== detailPath || response.status !== 200) return false;
      const body = JSON.parse(response.rawBody);
      return body?.data && !body.error;
    }).map(response => new URL(response.url).searchParams.get('order_id')));
  }

  function capturedStatus(id) {
    const response = responses.findLast(entry => {
      const url = new URL(entry.url);
      return url.pathname === detailPath && url.searchParams.get('order_id') === id;
    });
    return response && JSON.parse(response.rawBody).data?.status?.status_label?.text;
  }

  async function scanList() {
    let unchanged = 0;
    let found = automation.found || 0;
    let added = automation.added || 0;
    let skipped = automation.skipped || 0;
    let backfilled = automation.backfilled || 0;
    while (automation.state === 'running') {
      const remaining = automation.scanLimit ? automation.scanLimit - found : 50;
      const discoveries = [];
      const viewed = [];
      const batchLimit = Math.min(remaining, 50);
      for (const [id, {route, preview}] of orderTargets()) {
        if (viewed.length >= batchLimit) break;
        viewed.push(id);
        if (automation.refundSync && !automation.refundTargets.some(target => target[0] === id)) {
          automation.refundTargets.push([id, route]);
        }
        if (!knownIds.has(id)) {
          discoveries.push([id, route, preview]);
          added++;
        } else if (preview && previewBackfillIds.has(id)) {
          discoveries.push([id, route, preview]);
          backfilled++;
        } else {
          skipped++;
        }
      }
      found += viewed.length;
      automation.found = found;
      automation.added = added;
      automation.skipped = skipped;
      automation.backfilled = backfilled;
      if (viewed.length && !await persistRun(discoveries)) break;
      for (const id of viewed) {
        scannedTargets.add(id);
        knownTargets.delete(id);
      }
      if (automation.state !== 'running') break;
      if (automation.scanLimit && found >= automation.scanLimit) {
        automation.limitReached = true;
        if (automation.refundSync) await startRefundFill();
        else {
          automation.state = 'done';
          await persistRun();
        }
        return;
      }
      if (knownTargets.size) continue;
      if (unchanged >= 8) {
        automation.reachedEnd = true;
        if (automation.refundSync) await startRefundFill();
        else {
          automation.state = 'done';
          await persistRun();
        }
        return;
      }
      const scroller = scrollTarget();
      const position = scroller.scrollTop;
      const before = knownTargets.size;
      scroller.scrollBy(0, Math.max(300, scroller.clientHeight * 0.85));
      await wait(1100);
      orderTargets();
      unchanged = scroller.scrollTop === position && before === knownTargets.size ? unchanged + 1 : 0;
    }
  }

  async function startRefundFill() {
    automation.phase = 'fill';
    automation.targets = automation.refundTargets;
    automation.index = 0;
    automation.processed = 0;
    automation.missed = 0;
    automation.pending = null;
    automation.retryPending = false;
    automation.batch = 1;
    if (!automation.targets.length) {
      automation.state = 'done';
      await persistRun();
      return;
    }
    const [id, route] = automation.targets[0];
    automation.pending = id;
    logActivity('reading', id);
    if (await persistRun() && automation.state === 'running') location.assign(route);
  }

  function pchomePageButton(label) {
    return [...document.querySelectorAll('button, a')].find(element =>
      element.textContent?.trim() === label && element.offsetParent !== null);
  }

  function buttonDisabled(button) {
    return !button || button.disabled || button.getAttribute('aria-disabled') === 'true' ||
      button.classList.contains('disabled');
  }

  async function fetchPchomeRefund(orderId) {
    const url = `https://ecvip.pchome.com.tw/fsapi/refund/schedule/${orderId}`;
    try {
      const response = await originalFetch.call(window, url, {credentials: 'include'});
      if (!response.ok) return null;
      const rawBody = await response.text();
      return {url, pageUrl: location.href, status: response.status, rawBody, capturedAt: new Date().toISOString()};
    } catch {
      return null;
    }
  }

  async function scanPchomePages() {
    const limit = 10;
    let page = 1;
    let total = Infinity;
    let found = 0;
    const savedIds = new Set();
    while (automation.state === 'running' && found < total && page <= 500) {
      let body;
      try {
        const response = await fetch(`https://ecvip.pchome.com.tw/fsapi/order/v2/listid/all?site=ecshop&offset=${page}&limit=${limit}&timestamp=${Date.now()}`,
          {credentials: 'include'});
        if (!response.ok) throw new Error('PChome list request failed');
        body = await response.json();
        if (!Array.isArray(body?.Rows) || body.isOffline) throw new Error('PChome list unavailable');
      } catch {
        if (automation.state !== 'running') return;
        automation.state = 'error';
        await persistRun();
        return;
      }
      if (automation.state !== 'running') return;
      const ids = [...new Set(body.Rows.map(row => String(row?.Id ?? ''))
        .filter(id => /^\d+$/.test(id)))].filter(id => !savedIds.has(id));
      total = Number(body.TotalRows);
      if (!Number.isSafeInteger(total) || total < 0) throw new Error('Invalid PChome order count');
      automation.total = total;
      if (!ids.length) break;
      try {
        const url = `https://ecvip.pchome.com.tw/fsapi/order/v2/main?id=${ids.join(',')}`;
        const response = await originalFetch.call(window, url, {credentials: 'include'});
        if (!response.ok) throw new Error('PChome order request failed');
        const rawBody = await response.text();
        if (automation.state !== 'running') return;
        const batchResponses = [{
          url, pageUrl: location.href, status: response.status, rawBody, capturedAt: new Date().toISOString()
        }];
        try {
          const parsedMain = JSON.parse(rawBody);
          for (const [orderId, entry] of Object.entries(parsedMain || {})) {
            if (automation.state !== 'running') return;
            if (/^\d+$/.test(orderId) && (String(entry?.OrderStatus) === '5' || entry?.RefundCompleteUrl)) {
              const refundResponse = await fetchPchomeRefund(orderId);
              if (refundResponse) batchResponses.push(refundResponse);
              await wait(150);
            }
          }
        } catch {}
        if (automation.state !== 'running') return;
        const result = await sessionRequest('set', {automation, responses: batchResponses});
        if (!result?.ok) {
          automation.state = 'storage-error';
          return;
        }
        for (const id of ids) if (result.pchomeIds?.includes(id)) savedIds.add(id);
      } catch {
        if (automation.state !== 'running') return;
        break;
      }
      if (automation.state !== 'running') return;
      found = savedIds.size;
      automation.found = found;
      automation.processed = found;
      logActivity('continue', `第 ${page} 頁`);
      await wait(350);
      if (!await persistRun()) return;
      page++;
    }
    if (automation.state !== 'running') return;
    automation.state = found >= total ? 'done' : 'error';
    automation.reachedEnd = found >= total;
    await persistRun();
  }

  async function fillPchomeDetails() {
    if (location.origin !== 'https://24h.pchome.com.tw' || !/^\/vip\/order(?:\/\d+)?\/?$/.test(location.pathname)) {
      automation.state = 'error';
      await persistRun();
      return;
    }
    while (automation.state === 'running' && automation.index < automation.targets.length) {
      const id = automation.targets[automation.index];
      const detailUrl = new URL(`/vip/order/${id}`, 'https://24h.pchome.com.tw');
      if (location.pathname.replace(/\/$/, '') !== detailUrl.pathname) {
        automation.pending = id;
        logActivity('reading', id);
        if (await persistRun() && automation.state === 'running') location.assign(detailUrl.href);
        return;
      }
      automation.pending = id;
      const ready = () => {
        const parts = new Set();
        for (const response of responses) {
          const url = new URL(response.url);
          if (url.hostname !== 'ecvip.pchome.com.tw' || response.status !== 200) continue;
          try {
            const order = JSON.parse(response.rawBody)?.[id];
            if (url.pathname === '/fsapi/order/v2/main' && order?.OrderDate) parts.add('main');
            if (url.pathname === '/fsapi/order/v2/detail' &&
                Object.values(order?.Detail || {}).some(item => item?.ProdName)) parts.add('detail');
          } catch {}
        }
        return parts.size === 2;
      };
      for (let attempt = 0; attempt < 24 && automation.state === 'running' && !ready(); attempt++) {
        await wait(500);
      }
      if (automation.state !== 'running') return;
      if (!ready() && !automation.retryPending) {
        automation.retryPending = true;
        logActivity('retry', id);
        if (await persistRun() && automation.state === 'running') location.reload();
        return;
      }
      if (ready()) {
        const needsRefund = responses.some(response => {
          const url = new URL(response.url);
          if (url.hostname !== 'ecvip.pchome.com.tw' || url.pathname !== '/fsapi/order/v2/main') return false;
          try {
            const entry = JSON.parse(response.rawBody)?.[id];
            return String(entry?.OrderStatus) === '5' || Boolean(entry?.RefundCompleteUrl);
          } catch {
            return false;
          }
        });
        if (needsRefund) {
          const refundResponse = await fetchPchomeRefund(id);
          if (refundResponse) responses.push(refundResponse);
        }
        automation.processed++;
        logActivity('captured', id);
      } else {
        automation.missed++;
        logActivity('failed', id);
      }
      automation.index++;
      automation.pending = null;
      automation.retryPending = false;
      if (!await persistRun()) return;
    }
    if (automation.state === 'running') {
      automation.state = 'done';
      if (await persistRun()) location.assign('https://24h.pchome.com.tw/vip/order');
    }
  }

  async function syncPchomeRefunds() {
    if (location.origin !== 'https://24h.pchome.com.tw') {
      automation.state = 'error';
      await persistRun();
      return;
    }
    while (automation.state === 'running' && automation.index < automation.targets.length) {
      const id = automation.targets[automation.index];
      automation.pending = id;
      logActivity('reading', id);
      const refundResponse = await fetchPchomeRefund(id);
      if (automation.state !== 'running') return;
      if (refundResponse) {
        responses.push(refundResponse);
        automation.processed++;
        logActivity('captured', id);
      } else {
        automation.missed++;
        logActivity('failed', id);
      }
      automation.index++;
      automation.pending = null;
      if (!await persistRun()) return;
      if (automation.index < automation.targets.length) await wait(250);
    }
    if (automation.state === 'running') {
      automation.state = 'done';
      await persistRun();
    }
  }

  async function run() {
    if (running || automation.state !== 'running') return;
    running = true;
    try {
      if (!document.body) {
        await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, {once: true}));
      }
      if (automation.phase === 'scan') {
        await scanList();
        return;
      }
      if (automation.phase === 'pchome') {
        await scanPchomePages();
        return;
      }
      if (automation.phase === 'pchome-details') {
        await fillPchomeDetails();
        return;
      }
      if (automation.phase === 'pchome-refunds') {
        await syncPchomeRefunds();
        return;
      }
      let failedId;
      const [currentId] = automation.targets[automation.index] || [];
      if (currentId && automation.pending === currentId) {
        for (let attempt = 0; attempt < 24 && automation.state === 'running'; attempt++) {
          if (capturedDetails().has(currentId)) break;
          await wait(500);
        }
        if (automation.state !== 'running') return;
        if (!capturedDetails().has(currentId)) {
          if (!automation.retryPending) {
            automation.retryPending = true;
            logActivity('retry', currentId);
            if (await persistRun() && automation.state === 'running') location.assign(automation.targets[automation.index][1]);
            return;
          }
          automation.missed++;
          failedId = currentId;
          logActivity('failed', currentId);
        } else {
          logActivity('captured', currentId, capturedStatus(currentId));
        }
        automation.processed++;
        automation.index++;
        automation.pending = null;
        automation.retryPending = false;
      }
      const captured = capturedDetails();
      while (automation.index < automation.targets.length &&
             captured.has(automation.targets[automation.index][0])) {
        const [id] = automation.targets[automation.index];
        logActivity('captured', id, capturedStatus(id));
        automation.processed++;
        automation.index++;
      }
      if (automation.index >= automation.targets.length) {
        automation.state = 'done';
        await persistRun([], failedId);
        return;
      }
      const [id, route] = automation.targets[automation.index];
      const nextBatch = Math.floor(automation.index / batchSize) + 1;
      if (nextBatch !== automation.batch) logActivity('batch');
      automation.batch = nextBatch;
      automation.pending = id;
      logActivity((automation.knownIds || []).includes(id) ? 'refreshing' : 'reading', id);
      if (await persistRun([], failedId) && automation.state === 'running') location.assign(route);
    } catch {
      automation.state = 'error';
      await persistRun();
    } finally {
      running = false;
    }
  }

  document.addEventListener('purchase-capture:v2:auto', event => {
    let accepted = false;
    const action = event.detail?.action;
    if (action === 'clear' && !running && automation.state !== 'running') {
      responses.length = 0;
      rawResponses.length = 0;
      knownTargets.clear();
      scannedTargets.clear();
      for (const key of Object.keys(automation)) delete automation[key];
      automation.state = 'idle';
      sessionRequest('clear');
      accepted = true;
    }
    if (action === 'stop' && automation.state === 'running') {
      stopRun();
      accepted = true;
    } else if (action === 'pchome-scan' && !running && automation.state !== 'running' &&
        location.hostname === '24h.pchome.com.tw' && /^\/vip\/order\/?$/.test(location.pathname)) {
      for (const key of Object.keys(automation)) delete automation[key];
      Object.assign(automation, {state: 'running', phase: 'pchome', found: 0,
        activity: [], processed: 0, missed: 0});
      logActivity('scan', 'PChome');
      persistRun().then(ok => { if (ok) run(); });
      accepted = true;
    } else if (action === 'pchome-details' && !running && automation.state !== 'running' &&
        location.hostname === '24h.pchome.com.tw') {
      const targets = (event.detail.targets || []).map(String).filter(id => /^\d+$/.test(id));
      if (targets.length) {
        for (const key of Object.keys(automation)) delete automation[key];
        Object.assign(automation, {state: 'running', phase: 'pchome-details', targets,
          index: 0, found: targets.length, activity: [], processed: 0, missed: 0, pending: null});
        logActivity('batch', 'PChome');
        persistRun().then(ok => { if (ok) run(); });
        accepted = true;
      }
    } else if (action === 'pchome-refunds' && !running && automation.state !== 'running' &&
        location.hostname === '24h.pchome.com.tw') {
      const targets = (event.detail.targets || []).map(String).filter(id => /^\d+$/.test(id));
      if (targets.length) {
        for (const key of Object.keys(automation)) delete automation[key];
        Object.assign(automation, {state: 'running', phase: 'pchome-refunds', targets,
          index: 0, found: targets.length, activity: [], processed: 0, missed: 0, pending: null});
        logActivity('batch', 'PChome 退貨明細');
        persistRun().then(ok => { if (ok) run(); });
        accepted = true;
      }
    } else if (['scan', 'refund', 'fill'].includes(action) && !running && automation.state !== 'running' && isCapturePage()) {
      const {ids = [], previewIds = [], continueInPlace = false, force = false,
        refreshRecent = false, scanLimit} = event.detail;
      const targets = (event.detail.targets || []).filter(([id, route]) =>
        /^\/user\/purchase\/order\/(\d+)\/?(?:\?[^#]*)?$/.exec(route)?.[1] === id);
      if (action === 'fill' && !targets.length) {
        document.dispatchEvent(new CustomEvent('purchase-capture:v2:auto-result', {detail: false}));
        return;
      }
      for (const key of Object.keys(automation)) delete automation[key];
      knownIds = new Set(ids);
      previewBackfillIds = new Set(previewIds);
      const scanning = action === 'scan' || action === 'refund';
      Object.assign(automation, {state: 'running', phase: scanning ? 'scan' : action,
        targets: action === 'fill' ? targets : null, found: 0, index: 0, pending: null,
        knownIds: ids, previewIds, scanLimit: scanLimits.includes(scanLimit) ? scanLimit : null,
        activity: [], processed: 0, missed: 0,
        batch: 1, force, refreshRecent, refundSync: action === 'refund',
        refundTargets: [], retryPending: false});
      logActivity(scanning ? 'scan' : 'batch');
      if (scanning) {
        const url = new URL(location.href);
        const onAllOrders = /^\/user\/purchase\/?$/.test(url.pathname) &&
          [...url.searchParams].every(([key, value]) => key === 'type' && value === '6');
        if (continueInPlace && onAllOrders) {
          logActivity('continue');
          run();
        } else {
          responses.length = 0;
          knownTargets.clear();
          scannedTargets.clear();
          persistRun().then(ok => {
            if (ok && automation.state === 'running') {
              location.assign(action === 'refund' ? `${listPage}?type=12` : listPage);
            }
          });
        }
      } else {
        responses.length = 0;
        knownTargets.clear();
        run();
      }
      accepted = true;
    }
    document.dispatchEvent(new CustomEvent('purchase-capture:v2:auto-result', {detail: accepted}));
  });
  sessionRequest('get').then(async result => {
    sessionReady = true;
    if (automation.state !== 'idle') return;
    let saved = result?.value;
    const legacyKey = 'purchase-exporter:auto-run';
    let legacy;
    try { legacy = JSON.parse(sessionStorage.getItem(legacyKey)); } catch {}
    if (!saved) saved = legacy;
    if (!saved?.automation) {
      if (location.hostname === '24h.pchome.com.tw' && responses.length) await persistRun();
      return;
    }
    responses.unshift(...(saved.responses || []).filter(response => new URL(response.url).pathname === detailPath).slice(-4));
    Object.assign(automation, saved.automation);
    knownIds = new Set(automation.knownIds);
    previewBackfillIds = new Set(automation.previewIds);
    if (automation.state === 'running' && !['scan', 'fill', 'pchome', 'pchome-details', 'pchome-refunds'].includes(automation.phase)) {
      automation.state = 'stopped';
      await persistRun();
    }
    if (legacy && (saved !== legacy || await persistRun())) {
      try { sessionStorage.removeItem(legacyKey); } catch {}
    }
    if (automation.state === 'running') run();
  });
})();
