const analytics = (() => {
  const number = new Intl.NumberFormat('zh-TW', {maximumFractionDigits: 1});
  const integer = new Intl.NumberFormat('zh-TW', {maximumFractionDigits: 0});
  const percent = new Intl.NumberFormat('zh-TW', {style: 'percent', maximumFractionDigits: 1});
  const changeFormat = new Intl.NumberFormat('zh-TW', {
    style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero'
  });
  const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
  const excluded = new Set(['待付款', '未付款', '訂單不成立', '訂單取消', '已取消', '訂單失敗']);
  const oneDay = 86_400_000;
  const svgNs = 'http://www.w3.org/2000/svg';
  const amountBuckets = [
    {key: '<200', label: '<200', low: 0, high: 200},
    {key: '200-499', label: '200-499', low: 200, high: 500},
    {key: '500-999', label: '500-999', low: 500, high: 1000},
    {key: '1k-2k', label: '1k-2k', low: 1000, high: 2000},
    {key: '2k-5k', label: '2k-5k', low: 2000, high: 5000},
    {key: '5k+', label: '5k+', low: 5000, high: Infinity}
  ];
  const refundLabels = {
    any: '有退款訂單',
    full: '全額退款',
    partial: '部分退款'
  };
  const platformColors = {
    shopee: 'var(--c-shopee)',
    pchome: 'var(--c-pchome)',
    momo: 'var(--c-momo)',
    momoshopplus: 'var(--c-moshop)'
  };
  const paymentPalette = [
    'var(--bi-chart-1)',
    'var(--bi-chart-2)',
    'var(--bi-chart-3)',
    'var(--bi-chart-4)',
    'var(--bi-chart-5)',
    'var(--bi-chart-6)'
  ];

  const state = {
    trendMode: 'monthly',
    platformMetric: 'net',
    distView: 'hist',
    heatmapView: 'year'
  };

  // Interactive BI Cross-Filters (synced across every chart, KPI, heatmap & table)
  const filters = {
    bucket: null,      // bucket key string
    merchant: null,    // {key, label}
    payment: null,     // {label, excludeSet?}
    weekday: null,     // 0..6 (Sun..Sat)
    refund: null       // 'any' | 'full' | 'partial'
  };

  let lastRender = null;
  let controlsBound = false;

  const byId = id => document.getElementById(id);
  const ratio = (value, total) => total > 0 ? percent.format(value / total) : '—';
  const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
  const dateKey = date => date.toISOString().slice(0, 10);
  const weekdayOf = day => new Date(day).getUTCDay();

  function element(tag, content, className) {
    const node = document.createElement(tag);
    if (content != null) node.textContent = content;
    if (className) node.className = className;
    return node;
  }

  function svgElement(name, attrs = {}, text = null) {
    const node = document.createElementNS(svgNs, name);
    for (const [key, value] of Object.entries(attrs)) {
      if (value != null) node.setAttribute(key, String(value));
    }
    if (text != null) node.textContent = text;
    return node;
  }

  function note(text) {
    return element('p', text, 'metric-note muted');
  }

  function compactMoney(value, currency) {
    const rounded = Math.round(Number(value) || 0);
    const sign = rounded < 0 ? '-' : '';
    const abs = Math.abs(rounded);
    const prefix = currency === 'TWD' ? '$' : `${currency} `;
    return `${sign}${prefix}${integer.format(abs)}`;
  }

  function niceScale(maxValue, tickCount = 4) {
    if (!(maxValue > 0)) return {max: 100, ticks: [0, 25, 50, 75, 100]};
    const rawStep = maxValue / tickCount;
    const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const normalized = rawStep / magnitude;
    const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
    const step = nice * magnitude;
    const max = step * tickCount;
    const ticks = Array.from({length: tickCount + 1}, (_, i) => Math.round(step * i * 100) / 100);
    return {max, ticks};
  }

  function dayOf(order) {
    const day = order.orderedAt?.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return '';
    const date = new Date(day);
    return Number.isFinite(+date) && dateKey(date) === day ? day : '';
  }

  function eligible(order) {
    return !isUnpaidOrder(order) && !excluded.has(baseOrderStatusLabel(order));
  }

  function bucketKeyOf(net) {
    for (const b of amountBuckets) {
      if (net >= b.low && net < b.high) return b.key;
    }
    return '5k+';
  }

  function merchantInfoOf(order) {
    const platform = order.platform || 'shopee';
    const names = new Set((order.products || [])
      .map(product => cleanShopName(product.shopName, platform)).filter(Boolean));
    if (!names.size && platform === 'pchome') names.add(platformLabels.pchome);
    if (names.size === 1) {
      const name = [...names][0];
      return {key: JSON.stringify([platform, name]), name};
    }
    return {key: null, name: ''};
  }

  function moneyRows(orders) {
    return orders.flatMap(order => {
      if (!eligible(order) || order.paidTotal == null || order.paidTotal === '') return [];
      // PChome list records can already contain actual payment. Shopee list prices are estimates.
      if (isIncompleteOrder(order) && order.platform !== 'pchome') return [];
      const gross = Number(order.paidTotal);
      const net = orderNetPaid(order);
      if (!Number.isFinite(gross) || gross < 0 || net === null) return [];
      const day = dayOf(order);
      const merchant = merchantInfoOf(order);
      return [{
        order,
        day,
        weekday: day ? weekdayOf(day) : null,
        platform: order.platform || 'shopee',
        currency: order.currency || 'TWD',
        payment: orderPaymentMethod(order) || '未取得',
        merchantKey: merchant.key,
        merchantName: merchant.name,
        bucket: bucketKeyOf(net),
        gross,
        net,
        refund: Math.max(0, Math.round((gross - net) * 100) / 100)
      }];
    });
  }

  function matchesRowFilters(row, activePlatform, excludeKey = null) {
    if (excludeKey !== 'platform' && activePlatform && row.platform !== activePlatform) return false;
    if (excludeKey !== 'bucket' && filters.bucket && row.bucket !== filters.bucket) return false;
    if (excludeKey !== 'merchant' && filters.merchant && row.merchantKey !== filters.merchant.key) return false;
    if (excludeKey !== 'payment' && filters.payment) {
      if (filters.payment.excludeSet) {
        if (filters.payment.excludeSet.has(row.payment)) return false;
      } else if (row.payment !== filters.payment.label) {
        return false;
      }
    }
    if (excludeKey !== 'weekday' && filters.weekday !== null && row.weekday !== filters.weekday) return false;
    if (excludeKey !== 'refund' && filters.refund) {
      if (filters.refund === 'any' && !(row.refund > 0)) return false;
      if (filters.refund === 'full' && !(row.refund > 0 && row.net === 0)) return false;
      if (filters.refund === 'partial' && !(row.refund > 0 && row.net > 0)) return false;
    }
    return true;
  }

  function matchesRawFilters(order, activePlatform, excludeKey = null) {
    const platform = order.platform || 'shopee';
    if (excludeKey !== 'platform' && activePlatform && platform !== activePlatform) return false;
    if (excludeKey !== 'payment' && filters.payment) {
      const pay = orderPaymentMethod(order) || '未取得';
      if (filters.payment.excludeSet) {
        if (filters.payment.excludeSet.has(pay)) return false;
      } else if (pay !== filters.payment.label) {
        return false;
      }
    }
    if (excludeKey !== 'merchant' && filters.merchant) {
      if (merchantInfoOf(order).key !== filters.merchant.key) return false;
    }
    if (excludeKey !== 'weekday' && filters.weekday !== null) {
      const day = dayOf(order);
      if (!day || weekdayOf(day) !== filters.weekday) return false;
    }
    if (excludeKey !== 'bucket' && filters.bucket) {
      const net = orderNetPaid(order);
      if (net === null || bucketKeyOf(net) !== filters.bucket) return false;
    }
    if (excludeKey !== 'refund' && filters.refund) {
      const gross = Number(order.paidTotal);
      const net = orderNetPaid(order);
      if (!Number.isFinite(gross) || net === null) return false;
      const refund = Math.max(0, Math.round((gross - net) * 100) / 100);
      if (filters.refund === 'any' && !(refund > 0)) return false;
      if (filters.refund === 'full' && !(refund > 0 && net === 0)) return false;
      if (filters.refund === 'partial' && !(refund > 0 && net > 0)) return false;
    }
    return true;
  }

  function hasAnyCrossFilter() {
    return Boolean(
      filters.bucket || filters.merchant || filters.payment ||
      filters.weekday !== null || filters.refund
    );
  }

  function triggerRerender() {
    if (lastRender) render(...lastRender);
  }

  function toggleFilter(key, nextValue, matcher = (a, b) => a === b) {
    filters[key] = filters[key] !== null && matcher(filters[key], nextValue) ? null : nextValue;
    triggerRerender();
  }

  function scope(orders, from, to, months, today) {
    const observed = orders.map(dayOf).filter(Boolean).sort();
    const endLimit = [today, observed.at(-1) || today].sort().at(-1);
    const start = from || observed[0] || to || today;
    const end = to ? (to < endLimit ? to : endLimit) : observed.at(-1) || from || today;
    const includes = day => Boolean(day && day >= start && day <= end &&
      (!months?.size || months.has(Number(day.slice(5, 7)))));
    const days = [];
    for (const cursor = new Date(start); cursor <= new Date(end); cursor.setUTCDate(cursor.getUTCDate() + 1)) {
      const day = dateKey(cursor);
      if (includes(day)) days.push(day);
    }
    return {start, end, days, includes};
  }

  function group(rows, key) {
    const groups = new Map();
    for (const row of rows) {
      const label = key(row);
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(row);
    }
    return groups;
  }

  function totals(rows) {
    return {count: rows.length, gross: sum(rows, 'gross'), net: sum(rows, 'net'), refund: sum(rows, 'refund')};
  }

  function shiftedMonth(month, offset) {
    const date = new Date(month + '-01');
    date.setUTCMonth(date.getUTCMonth() + offset);
    return dateKey(date).slice(0, 7);
  }

  function table(headers, rows) {
    if (!rows.length) return note('這段期間沒有足夠資料。');
    const wrapper = element('div', null, 'bi-table-wrap');
    const result = element('table', null, 'bi-table');
    const head = result.createTHead().insertRow();
    for (const header of headers) {
      const cell = element('th', header);
      cell.scope = 'col';
      head.append(cell);
    }
    const body = result.createTBody();
    for (const [label, ...values] of rows) {
      const line = body.insertRow();
      const first = element('th', null);
      first.scope = 'row';
      if (label instanceof Node) first.append(label);
      else first.textContent = label;
      line.append(first);
      for (const value of values) {
        const cell = line.insertCell();
        if (value instanceof Node) cell.append(value);
        else cell.textContent = value;
      }
    }
    wrapper.append(result);
    return wrapper;
  }

  function bars(entries, format) {
    if (!entries.length) return note('這段期間沒有足夠資料。');
    const list = element('ul', null, 'bi-bars');
    const max = Math.max(1, ...entries.map(([, value]) => value));
    for (const [label, value] of entries) {
      const row = element('li');
      const track = element('div', null, 'bi-bar');
      const fill = element('span');
      fill.style.width = `${Math.max(0, value) / max * 100}%`;
      track.setAttribute('aria-hidden', 'true');
      track.append(fill);
      row.append(element('span', label), track, element('strong', format(value), 'number'));
      list.append(row);
    }
    return list;
  }

  function definitions(rows) {
    const list = element('dl', null, 'bi-definitions');
    for (const [name, value] of rows) {
      const pair = element('div');
      pair.append(element('dt', name), element('dd', value, 'number'));
      list.append(pair);
    }
    return list;
  }

  // Active BI Cross-Filter Chips Ribbon
  function renderFilterBar(activePlatform, filteredCount, baseCount, selectPlatform) {
    const bar = byId('bi-active-filters');
    const chipsEl = byId('bi-filter-chips');
    const summaryEl = byId('bi-filter-summary');
    if (!bar || !chipsEl) return;

    const chips = [];
    if (activePlatform) {
      chips.push({
        label: `平台：${platformLabels[activePlatform] || activePlatform}`,
        onRemove: () => selectPlatform('')
      });
    }
    if (filters.bucket) {
      chips.push({
        label: `金額區間：${filters.bucket}`,
        onRemove: () => { filters.bucket = null; triggerRerender(); }
      });
    }
    if (filters.merchant) {
      chips.push({
        label: `賣場：${filters.merchant.label}`,
        onRemove: () => { filters.merchant = null; triggerRerender(); }
      });
    }
    if (filters.payment) {
      chips.push({
        label: `付款方式：${filters.payment.label}`,
        onRemove: () => { filters.payment = null; triggerRerender(); }
      });
    }
    if (filters.weekday !== null) {
      chips.push({
        label: `星期：週${weekdays[filters.weekday]}`,
        onRemove: () => { filters.weekday = null; triggerRerender(); }
      });
    }
    if (filters.refund) {
      chips.push({
        label: `退款：${refundLabels[filters.refund] || filters.refund}`,
        onRemove: () => { filters.refund = null; triggerRerender(); }
      });
    }

    const show = hasAnyCrossFilter();
    bar.hidden = !show;
    if (!show) return;

    chipsEl.replaceChildren(...chips.map(chip => {
      const btn = element('button', null, 'bi-filter-chip');
      btn.type = 'button';
      btn.title = `移除「${chip.label}」篩選`;
      btn.append(element('span', chip.label), element('span', '×', 'bi-chip-x'));
      btn.addEventListener('click', chip.onRemove);
      return btn;
    }));
    summaryEl.textContent = `符合 ${integer.format(filteredCount)} / ${integer.format(baseCount)} 筆有效訂單`;
  }

  // Reusable Dual-Series / Bar-Line SVG Chart with Y-axis ticks, X-axis labels, gridlines, dots & click interactivity
  function comparisonSvgChart({labels, series, barsData = null, money, currency, highlightSet = null, onClickIndex = null}) {
    const allValues = [
      ...series.flatMap(s => s.values.filter(v => v != null)),
      ...(barsData ? barsData.values.filter(v => v != null) : [])
    ];
    if (!labels.length || !allValues.length) return note('目前篩選條件下沒有足夠資料可繪製趨勢圖。');

    const {max, ticks} = niceScale(Math.max(1, ...allValues), 4);
    const width = 640;
    const height = 236;
    const padL = 74;
    const padR = 18;
    const padT = 16;
    const padB = 30;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const count = labels.length;
    const slotW = plotW / Math.max(1, count);
    const xOf = index => count === 1 ? padL + plotW / 2 : padL + (barsData ? (index + 0.5) * slotW : index * plotW / (count - 1));
    const yOf = value => padT + plotH - (Math.max(0, value) / max) * plotH;

    const svg = svgElement('svg', {
      viewBox: `0 0 ${width} ${height}`,
      class: 'bi-svg-chart',
      role: 'img',
      'aria-label': series.map(s => s.name).join('與') || barsData?.name || '趨勢圖'
    });

    // Horizontal gridlines & Y-axis ticks
    for (const tick of ticks) {
      const y = yOf(tick);
      svg.append(svgElement('line', {
        x1: padL, x2: width - padR, y1: y, y2: y,
        class: tick === 0 ? 'bi-axis-base' : 'bi-grid-line'
      }));
      svg.append(svgElement('text', {
        x: padL - 10, y: y + 4,
        class: 'bi-axis-label bi-axis-y'
      }, compactMoney(tick, currency)));
    }

    // Optional bars
    if (barsData) {
      const barW = Math.min(28, Math.max(3, slotW * 0.56));
      const peak = Math.max(...barsData.values.filter(v => v != null), 0);
      barsData.values.forEach((value, index) => {
        if (value == null) return;
        const x = xOf(index) - barW / 2;
        const y = yOf(value);
        const h = Math.max(value > 0 ? 2 : 0, padT + plotH - y);
        const classes = ['bi-chart-bar'];
        if (barsData.subtle) classes.push('is-subtle');
        if (value > 0 && value === peak && !barsData.subtle) classes.push('is-peak');
        if (highlightSet?.has(index)) classes.push('is-selected');
        if (onClickIndex) classes.push('is-clickable');
        const rect = svgElement('rect', {
          x, y, width: barW, height: h, rx: Math.min(4, barW / 3),
          class: classes.join(' ')
        });
        const tip = barsData.tooltips?.[index] || `${labels[index]} · ${money(value)}`;
        rect.append(svgElement('title', {}, tip));
        if (onClickIndex) rect.addEventListener('click', () => onClickIndex(index));
        svg.append(rect);
      });
    }

    // Series paths & dots
    const dense = count > 24;
    for (const item of series) {
      const commands = [];
      let connected = false;
      item.values.forEach((value, index) => {
        if (value == null) {
          connected = false;
          return;
        }
        const x = xOf(index);
        const y = yOf(value);
        commands.push(`${connected ? 'L' : 'M'} ${x.toFixed(1)} ${y.toFixed(1)}`);
        connected = true;
      });
      if (commands.length) {
        if (item.area) {
          const validIdx = item.values.map((v, i) => v != null ? i : -1).filter(i => i >= 0);
          if (validIdx.length >= 2) {
            const firstX = xOf(validIdx[0]).toFixed(1);
            const lastX = xOf(validIdx.at(-1)).toFixed(1);
            const baseY = (padT + plotH).toFixed(1);
            svg.append(svgElement('path', {
              d: `${commands.join(' ')} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`,
              class: `bi-series-area ${item.className}`
            }));
          }
        }
        svg.append(svgElement('path', {
          d: commands.join(' '),
          class: `bi-series-line ${item.className}`
        }));
      }
      item.values.forEach((value, index) => {
        if (value == null) return;
        const x = xOf(index);
        const y = yOf(value);
        const dot = svgElement('circle', {
          cx: x.toFixed(1), cy: y.toFixed(1),
          r: highlightSet?.has(index) ? 4.5 : dense ? 2.2 : 3.5,
          class: `bi-series-dot ${item.className}` +
            (highlightSet?.has(index) ? ' is-selected' : '') +
            (onClickIndex ? ' is-clickable' : '')
        });
        const tip = item.tooltips?.[index] || `${labels[index]} · ${item.name} ${money(value)}`;
        dot.append(svgElement('title', {}, tip));
        if (onClickIndex) dot.addEventListener('click', () => onClickIndex(index));
        svg.append(dot);
      });
    }

    // X-axis labels (intelligently thinned when many points)
    const maxLabels = 12;
    const step = count <= maxLabels ? 1 : Math.ceil(count / maxLabels);
    labels.forEach((label, index) => {
      if (index % step !== 0 && index !== count - 1) return;
      svg.append(svgElement('text', {
        x: xOf(index).toFixed(1),
        y: height - 8,
        class: 'bi-axis-label bi-axis-x' + (highlightSet?.has(index) ? ' is-selected' : '')
      }, label));
    });

    const figure = element('figure', null, 'bi-chart-figure');
    figure.append(svg);

    const legendItems = [
      ...(barsData && !barsData.hideLegend ? [{name: barsData.name, className: barsData.legendClass || 'bi-s1'}] : []),
      ...series.map(s => ({name: s.name, className: s.className}))
    ];
    if (legendItems.length) {
      const legend = element('figcaption', null, 'bi-chart-legend');
      for (const item of legendItems) {
        const entry = element('span', item.name, `bi-legend-item ${item.className}`);
        legend.append(entry);
      }
      figure.append(legend);
    }
    return figure;
  }

  // Reusable Interactive SVG Donut Chart
  function donutChart(segments, centerPrimary, centerSub) {
    const total = segments.reduce((acc, seg) => acc + Math.max(0, seg.value), 0);
    const hasActive = segments.some(seg => seg.active);
    const size = 154;
    const cx = size / 2;
    const cy = size / 2;
    const radius = 56;
    const circumference = 2 * Math.PI * radius;

    const svg = svgElement('svg', {
      viewBox: `0 0 ${size} ${size}`,
      class: 'bi-donut-svg',
      role: 'img',
      'aria-label': `${centerSub} ${centerPrimary}`
    });
    svg.append(svgElement('circle', {
      cx, cy, r: radius,
      class: 'bi-donut-track'
    }));

    if (total > 0) {
      let offset = 0;
      const gap = segments.filter(s => s.value > 0).length > 1 ? 5 : 0;
      for (const seg of segments) {
        if (!(seg.value > 0)) continue;
        const frac = seg.value / total;
        const length = Math.max(1.5, frac * circumference - gap);
        const classes = ['bi-donut-arc'];
        if (seg.onClick) classes.push('is-clickable');
        if (seg.active) classes.push('is-active');
        else if (hasActive) classes.push('is-dimmed');
        const arc = svgElement('circle', {
          cx, cy, r: radius,
          class: classes.join(' '),
          stroke: seg.color,
          'stroke-dasharray': `${length.toFixed(2)} ${(circumference - length).toFixed(2)}`,
          'stroke-dashoffset': (-offset).toFixed(2),
          transform: `rotate(-90 ${cx} ${cy})`
        });
        if (seg.tooltip) arc.append(svgElement('title', {}, seg.tooltip));
        if (seg.onClick) arc.addEventListener('click', seg.onClick);
        svg.append(arc);
        offset += frac * circumference;
      }
    }

    const wrap = element('div', null, 'bi-donut-wrap');
    const center = element('div', null, 'bi-donut-center');
    center.append(
      element('strong', centerPrimary, 'number'),
      element('span', centerSub, 'muted')
    );
    wrap.append(svg, center);
    return wrap;
  }

  // Reusable Interactive Vertical Column Chart (Histogram / Weekday Slicer)
  function verticalColumns(entries, formatValue, {tooltipOf, onSelect} = {}) {
    if (!entries.length) return note('目前篩選條件下沒有足夠資料。');
    const max = Math.max(1, ...entries.map(item => item.value));
    const peak = Math.max(...entries.map(item => item.value));
    const hasSelected = entries.some(item => item.selected);
    const chart = element('div', null, 'bi-vbars');
    chart.style.setProperty('--cols', String(entries.length));

    for (const item of entries) {
      const classes = ['bi-vbar-col'];
      if (item.selected) classes.push('is-selected');
      else if (hasSelected) classes.push('is-dimmed');
      else if (item.value > 0 && item.value === peak) classes.push('is-peak');
      if (onSelect) classes.push('is-clickable');

      const col = element(onSelect ? 'button' : 'div', null, classes.join(' '));
      if (onSelect) {
        col.type = 'button';
        col.setAttribute('aria-pressed', String(Boolean(item.selected)));
        col.addEventListener('click', () => onSelect(item));
      }
      const valText = item.value > 0 ? formatValue(item.value) : '';
      const valNode = element('span', valText || '0', 'bi-vbar-val number' + (item.value === 0 ? ' is-zero' : ''));
      const track = element('div', null, 'bi-vbar-track');
      const fill = element('span', null, 'bi-vbar-fill');
      const pct = item.value > 0 ? Math.max(5, item.value / max * 100) : 0;
      fill.style.height = `${pct}%`;
      track.append(fill);
      const labelNode = element('span', item.label, 'bi-vbar-label');
      col.title = tooltipOf ? tooltipOf(item) : `${item.label}：${formatValue(item.value)}`;
      col.append(valNode, track, labelNode);
      chart.append(col);
    }
    return chart;
  }

  // Row 1: 4 Core KPI Cards + Top Scope Data Completeness Pill
  function renderOverview(rows, rawFiltered, historyFiltered, period, options, money, currency) {
    const {count, gross, net, refund} = totals(rows);
    const sorted = rows.map(row => row.net).sort((a, b) => a - b);
    const median = count ? (sorted[Math.floor((count - 1) / 2)] + sorted[Math.floor(count / 2)]) / 2 : null;
    const shoppingDays = new Set(rows.map(row => row.day).filter(Boolean)).size;
    const refundedOrders = rows.filter(row => row.refund > 0).length;

    // MoM / YoY delta respects ALL active BI cross-filters via historyFiltered
    let deltaInfo = null;
    const {year, months, today} = options;
    const monthList = months ? [...months].sort((a, b) => a - b) : [];
    const singleMonth = year && year !== 'all' && monthList.length === 1;
    if (count > 0 && singleMonth) {
      const m = monthList[0];
      const priorM = m === 1 ? 12 : m - 1;
      const priorY = m === 1 ? String(Number(year) - 1) : year;
      const [priorStart, priorEnd] = monthRange(priorY, priorM);
      const isCurrentMonth = year === today.slice(0, 4) && m === Number(today.slice(5, 7));
      const cutoffDay = isCurrentMonth
        ? `${priorStart.slice(0, 7)}-${String(Math.min(Number(today.slice(8, 10)), Number(priorEnd.slice(-2)))).padStart(2, '0')}`
        : priorEnd;
      const priorNet = sum(historyFiltered.filter(row => row.day >= priorStart && row.day <= cutoffDay), 'net');
      if (priorNet > 0) {
        const currentNet = sum(rows.filter(row => !isCurrentMonth || !row.day || row.day <= today), 'net');
        const change = (currentNet - priorNet) / priorNet;
        deltaInfo = {change, title: isCurrentMonth ? '較上月同期' : '較上月'};
      }
    } else if (count > 0 && year && year !== 'all' && monthList.length === 0) {
      const priorYear = String(Number(year) - 1);
      const cutoff = year === today.slice(0, 4) ? today.slice(5) : '12-31';
      const priorNet = sum(historyFiltered.filter(row => row.day.startsWith(priorYear + '-') && row.day.slice(5) <= cutoff), 'net');
      if (priorNet > 0) {
        const change = (net - priorNet) / priorNet;
        deltaInfo = {change, title: `較 ${priorYear} 同期`};
      }
    }

    const daySpan = Math.max(1, period.days.length);
    const avgDay = count ? net / daySpan : 0;
    const monthDuration = group(period.days, day => day.slice(0, 7));
    const fullMonths = [...monthDuration].filter(([month, days]) =>
      days.length === Number(monthRange(month.slice(0, 4), Number(month.slice(5)))[1].slice(-2)));
    const fullMonthKeys = new Set(fullMonths.map(([m]) => m));
    const fullMonthlyNet = sum(rows.filter(r => fullMonthKeys.has(r.day.slice(0, 7))), 'net');

    const netNote = !count ? '目前篩選範圍尚無已知實付'
      : refund > 0 ? `原始 ${money(gross)} · 扣退款 ${money(refund)}`
      : `日均 ${money(avgDay)} · 消費 ${number.format(shoppingDays)} 天`;
    const orderNote = !count ? '有已知實付之訂單'
      : fullMonths.length >= 2 ? `消費 ${number.format(shoppingDays)} 天 · 月均 ${compactMoney(fullMonthlyNet / fullMonths.length, currency)}`
      : `消費 ${number.format(shoppingDays)} 天 · 日均 ${compactMoney(avgDay, currency)}`;
    const avgNote = median === null ? '依有效訂單計算' : `中位數 ${money(median)}`;
    const refundNote = !count ? '退款金額占原始實付'
      : refundedOrders > 0 ? `退款 ${refundedOrders} 筆 · ${money(refund)}`
      : '目前篩選範圍無已確認退款';

    const cards = [
      ['淨支出', count ? money(net) : '—', netNote, true],
      ['有效訂單', `${integer.format(count)} 筆`, orderNote, false],
      ['平均金額', count ? money(net / count) : '—', avgNote, false],
      ['退款率', count ? ratio(refund, gross) : '—', refundNote, false]
    ];

    byId('bi-kpis').replaceChildren(...cards.map(([title, val, detail, isHero], index) => {
      const card = element('article', null, 'card kpi-card' + (isHero ? ' hero' : ''));
      const head = element('div', null, 'kpi-head');
      head.append(element('span', title, 'kpi-title'));
      if (index === 0) {
        const pill = element('span', null, 'delta-pill number');
        pill.id = 'mom-pill';
        if (deltaInfo) {
          const {change, title: tip} = deltaInfo;
          pill.textContent = `${change > 0 ? '↑' : change < 0 ? '↓' : '→'} ${changeFormat.format(change)}`;
          pill.title = tip;
          pill.className = 'delta-pill number' + (change > 0 ? ' up' : change < 0 ? ' down' : '');
          pill.hidden = false;
        } else {
          pill.hidden = true;
        }
        head.append(pill);
      }
      card.append(head, element('strong', val, 'kpi-figure number'), note(detail));
      return card;
    }));

    // Update top scope bar Data Completeness Pill + Collapsible Detail Panel
    const known = rawFiltered.filter(eligible);
    const complete = known.filter(order => !isIncompleteOrder(order));
    const amountCount = moneyRows(known).length;
    const completeness = known.length ? complete.length / known.length : 1;
    const qualityBtn = byId('bi-quality-toggle');
    if (qualityBtn) {
      qualityBtn.dataset.qualityState = !known.length ? 'neutral' : completeness >= 0.95 ? 'good' : 'warn';
      byId('bi-quality-summary').textContent = `資料完整度 ${ratio(complete.length, known.length)}`;
    }
    const progress = element('progress');
    progress.max = Math.max(1, known.length);
    progress.value = complete.length;
    progress.setAttribute('aria-label', '明細補齊進度');
    byId('bi-quality-detail').replaceChildren(
      progress,
      definitions([
        ['已補齊明細', `${integer.format(complete.length)} 筆`],
        ['待補明細', `${integer.format(known.length - complete.length)} 筆`],
        ['金額完整度', ratio(amountCount, known.length)],
        ['付款方式取得率', ratio(known.filter(order => orderPaymentMethod(order)).length, known.length)],
        ['商品明細取得率', ratio(complete.filter(order => order.products?.length).length, known.length)],
        ['取得發票號碼', `${integer.format(known.filter(order => order.invoiceNumbers?.length).length)} 筆`]
      ]),
      note('完整度統計與目前平台、期間及交叉篩選條件連動。')
    );
  }

  // Row 2 Left: Unified Trend & Comparison Chart (honors ALL Years + ALL Cross-Filters + Click-to-Slice)
  function renderTrendSection(rows, historyFiltered, period, options, money, currency) {
    const {year, months, today, selectYearMonth} = options;
    const mode = state.trendMode;
    const stage = byId('bi-trend-chart');
    const noteEl = byId('bi-trend-note');
    noteEl.classList.remove('positive', 'negative');

    const historicalDated = historyFiltered.filter(row => row.day);
    const histMonthly = group(historicalDated, row => row.day.slice(0, 7));
    const sortedHistMonths = [...histMonthly.keys()].sort();
    const allYears = [...new Set(historicalDated.map(row => row.day.slice(0, 4)))].sort();
    const latestYear = allYears.at(-1) || today.slice(0, 4);
    const targetYear = year && year !== 'all' ? year : latestYear;

    if (mode === 'monthly') {
      let monthKeys = [];
      if (year && year !== 'all') {
        monthKeys = Array.from({length: 12}, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
      } else if (sortedHistMonths.length) {
        // Show the FULL cross-year span when 「全部年份」 is selected!
        const firstKey = sortedHistMonths[0];
        const lastKey = sortedHistMonths.at(-1);
        let cur = firstKey;
        while (cur <= lastKey && monthKeys.length < 120) {
          monthKeys.push(cur);
          cur = shiftedMonth(cur, 1);
        }
      }

      if (!monthKeys.length) {
        noteEl.textContent = '目前篩選條件下尚無月度淨支出資料';
        stage.replaceChildren(note('目前篩選條件下沒有月度淨支出資料。'));
        return;
      }

      const firstObs = sortedHistMonths[0];
      const monthlyVals = monthKeys.map(key => histMonthly.has(key)
        ? sum(histMonthly.get(key), 'net')
        : (key <= today.slice(0, 7) ? 0 : null));
      const maVals = monthKeys.map(key => {
        const w = [0, -1, -2].map(offset => shiftedMonth(key, offset));
        if (!firstObs || w[2] < firstObs || key > today.slice(0, 7)) return null;
        return w.reduce((acc, k) => acc + sum(histMonthly.get(k) || [], 'net'), 0) / 3;
      });

      const sameYear = monthKeys.every(k => k.slice(0, 4) === monthKeys[0].slice(0, 4));
      const labels = monthKeys.map(k => sameYear ? `${Number(k.slice(5))}月` : `${k.slice(2, 4)}/${k.slice(5)}`);
      const selectedIdx = new Set();
      if (year && year !== 'all' && months?.size) {
        monthKeys.forEach((k, i) => {
          if (months.has(Number(k.slice(5)))) selectedIdx.add(i);
        });
      }

      const validEntries = monthKeys
        .map((k, i) => ({key: k, val: monthlyVals[i], count: histMonthly.get(k)?.length || 0}))
        .filter(e => e.val != null && e.val > 0);
      const peakEntry = [...validEntries].sort((a, b) => b.val - a.val)[0];
      const latestMA = maVals.findLast(v => v != null);
      const spanLabel = sameYear ? `${targetYear} 年` : `${monthKeys[0].slice(0, 4)}–${monthKeys.at(-1).slice(0, 4)} 年`;
      noteEl.textContent = validEntries.length
        ? `${spanLabel}月度淨支出與 3 個月移動平均` +
          (peakEntry ? ` · 最高 ${peakEntry.key} ${compactMoney(peakEntry.val, currency)}` : '') +
          (latestMA != null ? ` · 最新均線 ${compactMoney(latestMA, currency)}` : '') +
          '（點擊月份可篩選）'
        : '目前篩選範圍尚無月度淨支出資料';

      const onClickMonth = selectYearMonth ? idx => {
        const key = monthKeys[idx];
        if (!key) return;
        const y = key.slice(0, 4);
        const m = Number(key.slice(5));
        const alreadySingle = year === y && months?.size === 1 && months.has(m);
        selectYearMonth(y, alreadySingle ? null : m);
      } : null;

      stage.replaceChildren(comparisonSvgChart({
        labels,
        barsData: {
          name: '月度淨支出',
          subtle: true,
          hideLegend: true,
          values: monthlyVals,
          tooltips: monthKeys.map((k, i) => `${k} · 淨支出 ${money(monthlyVals[i] || 0)} · ${histMonthly.get(k)?.length || 0} 筆（點擊篩選此月）`)
        },
        series: [
          {
            name: '月度淨支出',
            className: 'bi-s1',
            values: monthlyVals,
            tooltips: monthKeys.map((k, i) => `${k} · 淨支出 ${money(monthlyVals[i] || 0)} · ${histMonthly.get(k)?.length || 0} 筆（點擊篩選此月）`)
          },
          {
            name: '3 個月移動平均',
            className: 'bi-s2',
            values: maVals,
            tooltips: monthKeys.map((k, i) => maVals[i] == null ? '' : `${k} · 3 個月均線 ${money(maVals[i])}`)
          }
        ],
        money,
        currency,
        highlightSet: selectedIdx,
        onClickIndex: onClickMonth
      }));
      return;
    }

    if (mode === 'yoy') {
      const currYear = Number(targetYear);
      const priorYear = currYear - 1;
      const isThisYear = String(currYear) === today.slice(0, 4);
      const currRowsAll = historicalDated.filter(row => row.day.startsWith(`${currYear}-`));
      const priorRowsAll = historicalDated.filter(row => row.day.startsWith(`${priorYear}-`));
      const maxMonth = isThisYear ? Number(today.slice(5, 7)) : 12;
      const cutoff = isThisYear ? today.slice(5) : '12-31';

      const buildCumulative = (list, limitMonth, limitMd) => {
        const byMonth = group(list.filter(r => r.day.slice(5) <= limitMd), r => Number(r.day.slice(5, 7)));
        let acc = 0;
        return Array.from({length: 12}, (_, i) => {
          const m = i + 1;
          if (m > limitMonth) return null;
          acc += sum(byMonth.get(m) || [], 'net');
          return acc;
        });
      };

      const currCum = currRowsAll.length ? buildCumulative(currRowsAll, maxMonth, cutoff) : [];
      const priorCum = priorRowsAll.length ? buildCumulative(priorRowsAll, 12, '12-31') : [];
      const priorAtCutoff = sum(priorRowsAll.filter(r => r.day.slice(5) <= cutoff), 'net');
      const currAtCutoff = sum(currRowsAll.filter(r => r.day.slice(5) <= cutoff), 'net');

      if (!currRowsAll.length && !priorRowsAll.length) {
        noteEl.textContent = '目前篩選條件下沒有足夠年度資料可供累計比較';
        stage.replaceChildren(note('目前篩選條件下沒有足夠年度資料可繪製累計比較。'));
        return;
      }

      if (currRowsAll.length && priorRowsAll.length && priorAtCutoff > 0) {
        const diff = (currAtCutoff - priorAtCutoff) / priorAtCutoff;
        noteEl.textContent = `截至 ${cutoff}：${currYear} 年累計 ${money(currAtCutoff)} vs ${priorYear} 年 ${money(priorAtCutoff)}（${changeFormat.format(diff)}）`;
        noteEl.classList.toggle('positive', diff > 0);
        noteEl.classList.toggle('negative', diff < 0);
      } else if (currRowsAll.length) {
        noteEl.textContent = `${currYear} 年累計 ${money(currAtCutoff)}（篩選條件下尚無 ${priorYear} 年資料可同期比較）`;
      } else {
        noteEl.textContent = `${priorYear} 年累計 ${money(priorAtCutoff)}（篩選條件下尚無 ${currYear} 年資料）`;
      }

      const labels = Array.from({length: 12}, (_, i) => `${i + 1}月`);
      const series = [];
      if (currCum.length) {
        series.push({
          name: `${currYear} 年`,
          className: 'bi-s1',
          area: true,
          values: currCum,
          tooltips: labels.map((l, i) => currCum[i] == null ? '' : `${currYear} 年 ${l}累計：${money(currCum[i])}`)
        });
      }
      if (priorCum.length) {
        series.push({
          name: `${priorYear} 年`,
          className: 'bi-s2',
          values: priorCum,
          tooltips: labels.map((l, i) => priorCum[i] == null ? '' : `${priorYear} 年 ${l}累計：${money(priorCum[i])}`)
        });
      }
      stage.replaceChildren(comparisonSvgChart({labels, series, money, currency}));
      return;
    }

    // Mode 3: period (Granularity-aware breakdown strictly for selected period + active cross-filters)
    const dated = rows.filter(row => row.day);
    if (!dated.length) {
      noteEl.textContent = '目前篩選範圍沒有已知實付資料';
      stage.replaceChildren(note('目前篩選範圍沒有已知實付資料。'));
      return;
    }
    const start = new Date(period.start);
    const end = new Date(period.end);
    const span = Math.round((end - start) / oneDay) + 1;
    const monthArr = months ? [...months].sort((a, b) => a - b) : [];
    const disjoint = monthArr.some((m, idx) => idx > 0 && m !== monthArr[idx - 1] + 1);
    const granularity = monthArr.length === 1 || (!disjoint && span <= 31) ? '日'
      : (!disjoint && span <= 120) ? '週'
      : (span <= 731 || disjoint) ? '月' : '年';

    const bucketOf = day => {
      const d = new Date(day);
      if (granularity === '週') d.setUTCDate(d.getUTCDate() - d.getUTCDay());
      if (granularity === '月') d.setUTCDate(1);
      if (granularity === '年') d.setUTCMonth(0, 1);
      const iso = dateKey(d);
      if (granularity === '年') return iso.slice(0, 4);
      if (granularity === '月') return iso.slice(0, 7);
      return iso;
    };

    const keys = [];
    const startKey = bucketOf(period.start);
    const cursor = new Date(startKey.length === 4 ? `${startKey}-01-01`
      : startKey.length === 7 ? `${startKey}-01` : startKey);
    while (cursor <= end) {
      if (!disjoint || monthArr.includes(cursor.getUTCMonth() + 1)) {
        const iso = dateKey(cursor);
        keys.push(granularity === '年' ? iso.slice(0, 4) : granularity === '月' ? iso.slice(0, 7) : iso);
      }
      if (granularity === '日') cursor.setUTCDate(cursor.getUTCDate() + 1);
      else if (granularity === '週') cursor.setUTCDate(cursor.getUTCDate() + 7);
      else if (granularity === '月') cursor.setUTCMonth(cursor.getUTCMonth() + 1);
      else cursor.setUTCFullYear(cursor.getUTCFullYear() + 1);
    }

    const bucketTotals = new Map();
    const bucketCounts = new Map();
    for (const row of dated) {
      const k = bucketOf(row.day);
      bucketTotals.set(k, (bucketTotals.get(k) || 0) + row.net);
      bucketCounts.set(k, (bucketCounts.get(k) || 0) + 1);
    }

    const values = keys.map(k => bucketTotals.get(k) || 0);
    const sameYear = keys.length > 0 && keys.every(k => k.slice(0, 4) === keys[0].slice(0, 4));
    const labels = keys.map(k => {
      if (granularity === '年') return `${k}年`;
      if (granularity === '月') return sameYear ? `${Number(k.slice(5))}月` : `${k.slice(2, 4)}/${k.slice(5)}`;
      if (granularity === '週') return k.slice(5);
      return `${Number(k.slice(8))}日`;
    });
    const peakVal = Math.max(...values, 0);
    const peakKey = keys[values.indexOf(peakVal)];
    noteEl.textContent = `按${granularity}彙總（${currency}）` + (peakVal > 0 ? ` · 高峰 ${peakKey}（${money(peakVal)}）` : '');

    const onClickPeriod = selectYearMonth && (granularity === '年' || granularity === '月') ? idx => {
      const k = keys[idx];
      if (!k) return;
      if (granularity === '年') selectYearMonth(k, null);
      else selectYearMonth(k.slice(0, 4), Number(k.slice(5)));
    } : null;

    stage.replaceChildren(comparisonSvgChart({
      labels,
      barsData: {
        name: `各${granularity}淨支出`,
        values,
        tooltips: keys.map((k, i) => `${k} · ${money(values[i])} · ${bucketCounts.get(k) || 0} 筆`)
      },
      series: [],
      money,
      currency,
      onClickIndex: onClickPeriod
    }));
  }

  // Row 2 Right: Platform Structure Donut Slicer (cross-filtered by ALL OTHER filters)
  function renderPlatforms(rowsAllPlatforms, rowsFullyFiltered, money, selectPlatform, activePlatform) {
    const all = totals(rowsAllPlatforms);
    const metric = state.platformMetric;
    const platformName = key => platformLabels[key] || key;
    const platforms = [...group(rowsAllPlatforms, row => row.platform)]
      .map(([key, list]) => ({key, ...totals(list)}))
      .sort((a, b) => b[metric] - a[metric]);

    const container = byId('bi-platform-share');
    const noteEl = byId('bi-platform-note');
    container.replaceChildren();

    if (!platforms.length || !all[metric]) {
      noteEl.textContent = '目前篩選條件下尚無平台資料';
      container.append(note('目前篩選範圍沒有平台實付資料。'));
    } else {
      const focus = (activePlatform && platforms.find(p => p.key === activePlatform)) || platforms[0];
      noteEl.textContent = activePlatform
        ? `已篩選 ${platformName(activePlatform)}，再次點擊可回到全部平台`
        : '點擊圖表或列項目即可交叉篩選平台';

      const segments = platforms.map(p => ({
        value: p[metric],
        color: platformColors[p.key] || 'var(--brand)',
        active: activePlatform === p.key,
        tooltip: `${platformName(p.key)} · ${metric === 'net' ? money(p.net) : `${p.count} 筆`}（${ratio(p[metric], all[metric])}）`,
        onClick: () => selectPlatform(activePlatform === p.key ? '' : p.key)
      }));

      const donut = donutChart(segments, ratio(focus[metric], all[metric]), platformName(focus.key));
      const legend = element('div', null, 'bi-platform-list');
      for (const entry of platforms) {
        const isSelected = activePlatform === entry.key;
        const btn = element('button', null, 'bi-platform-item' + (isSelected ? ' is-active' : activePlatform ? ' is-dimmed' : ''));
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(isSelected));
        const left = element('span', null, 'bi-platform-name');
        const dot = element('span', null, 'share-dot');
        dot.dataset.platform = entry.key;
        left.append(dot, element('span', platformName(entry.key)));

        const right = element('span', null, 'bi-platform-vals number');
        const mainVal = metric === 'net' ? money(entry.net) : `${integer.format(entry.count)} 筆`;
        const subVal = `${ratio(entry[metric], all[metric])}`;
        right.append(element('strong', mainVal), element('span', subVal, 'muted'));
        btn.append(left, right);
        btn.addEventListener('click', () => selectPlatform(isSelected ? '' : entry.key));
        legend.append(btn);
      }
      container.append(donut, legend);
    }

    // Advanced drawer tables reflect the fully filtered slice
    const filteredTotals = totals(rowsFullyFiltered);
    const filteredPlatforms = [...group(rowsFullyFiltered, row => row.platform)]
      .map(([key, list]) => ({key, ...totals(list)}))
      .sort((a, b) => b.net - a.net);

    byId('bi-platform-table').replaceChildren(table(
      ['平台', '淨支出', '有效訂單', '訂單占比', '平均淨支出', '原始實付', '已確認退款', '退款金額率'],
      filteredPlatforms.map(row => [
        platformName(row.key), money(row.net), row.count, ratio(row.count, filteredTotals.count),
        money(row.net / row.count), money(row.gross), money(row.refund), ratio(row.refund, row.gross)
      ])
    ));

    const byMonth = [...group(rowsFullyFiltered.filter(row => row.day), row => row.day.slice(0, 7))]
      .sort(([a], [b]) => b.localeCompare(a)).slice(0, 12).reverse();
    const peak = Math.max(1, ...byMonth.map(([, data]) => sum(data, 'net')));
    byId('bi-platform-trend').replaceChildren(table(
      ['月份', '淨支出分布', ...filteredPlatforms.map(p => platformName(p.key))],
      byMonth.map(([month, data]) => {
        const byPlatform = group(data, row => row.platform);
        const monthTotal = sum(data, 'net');
        const bar = element('div', null, 'stacked-bar bi-platform-bar');
        bar.setAttribute('role', 'img');
        bar.setAttribute('aria-label', `${month} 各平台淨支出分布`);
        const values = filteredPlatforms.map(({key}) => {
          const value = sum(byPlatform.get(key) || [], 'net');
          if (value > 0) {
            const segment = element('span', null, 'stacked-seg');
            segment.dataset.platform = key;
            segment.style.flexBasis = `${value / peak * 100}%`;
            segment.title = `${month} · ${platformName(key)}：${money(value)}（${ratio(value, monthTotal)}）`;
            bar.append(segment);
          }
          return value;
        });
        return [month, bar, ...values.map(money)];
      })
    ));
  }

  // Row 3 Left: Interactive Order Amount Distribution Histogram + Top 5 Orders Tab
  function renderDistribution(rowsForHist, rowsFullyFiltered, money, currency, openOrder) {
    const distEl = byId('bi-distribution');
    const topEl = byId('bi-top-orders');
    const noteEl = byId('bi-dist-note');
    distEl.replaceChildren();
    topEl.replaceChildren();

    const showTop = state.distView === 'top';
    distEl.hidden = showTop;
    topEl.hidden = !showTop;

    if (!rowsForHist.length) {
      noteEl.textContent = '目前篩選條件下沒有已知實付訂單';
      distEl.append(note('目前篩選條件下沒有已知實付的訂單。'));
      topEl.append(note('目前篩選條件下沒有可排行的訂單。'));
      return;
    }

    const histCount = rowsForHist.length;
    const lowCount = rowsForHist.filter(row => row.net < 500).length;
    const highCount = rowsForHist.filter(row => row.net >= 2000).length;
    const ranked = [...rowsFullyFiltered].sort((a, b) => b.net - a.net);
    const topCount = Math.ceil(rowsFullyFiltered.length / 10);
    const totalNet = sum(rowsFullyFiltered, 'net');
    const top10Net = sum(ranked.slice(0, topCount), 'net');

    noteEl.textContent = showTop
      ? `單筆淨支出最高的前 ${Math.min(5, ranked.length)} 筆訂單，點擊可開啟明細`
      : filters.bucket
        ? `已篩選金額區間 ${filters.bucket}（再次點擊取消）`
        : `前 10% 訂單（${topCount} 筆）占總支出 ${ratio(top10Net, totalNet)} · 點擊長條可篩選`;

    const entries = amountBuckets.map(bucket => {
      const bucketRows = rowsForHist.filter(row => row.bucket === bucket.key);
      return {
        key: bucket.key,
        label: bucket.label,
        value: bucketRows.length,
        spend: sum(bucketRows, 'net'),
        selected: filters.bucket === bucket.key
      };
    });

    const summaryStrip = element('div', null, 'bi-mini-stats');
    summaryStrip.append(
      element('span', `低於 500：${ratio(lowCount, histCount)}`, 'bi-mini-stat number'),
      element('span', `2,000 以上：${ratio(highCount, histCount)}`, 'bi-mini-stat number'),
      element('span', `幣別：${currency}`, 'bi-mini-stat muted')
    );

    distEl.append(
      verticalColumns(entries, v => `${v}`, {
        tooltipOf: item => `${item.label} ${currency}：${item.value} 筆（${ratio(item.value, histCount)}）· 合計 ${money(item.spend)}（點擊交叉篩選）`,
        onSelect: item => toggleFilter('bucket', item.key)
      }),
      summaryStrip
    );

    // Top 5 Highest Orders clickable list
    if (!ranked.length) {
      topEl.append(note('目前篩選條件下沒有符合的訂單。'));
      return;
    }
    const list = element('ol', null, 'order-ranking');
    for (const [index, row] of ranked.slice(0, 5).entries()) {
      const li = element('li');
      const btn = element('button', null, 'ranked-order');
      btn.type = 'button';
      const rank = element('span', String(index + 1), 'rank-index number');
      rank.setAttribute('aria-hidden', 'true');
      const main = element('span', null, 'rank-order-meta');
      const titleText = row.order.products?.[0]?.name || row.order.orderNumber || '查看訂單明細';
      main.append(
        element('span', titleText, 'rank-order-number'),
        element('span', `${row.day || '—'} · ${platformLabels[row.platform] || row.platform}`, 'muted rank-order-sub')
      );
      const price = element('strong', money(row.net), 'number');
      btn.append(rank, main, price);
      if (openOrder) btn.addEventListener('click', () => openOrder(row.order, btn));
      li.append(btn);
      list.append(li);
    }
    topEl.append(list);
  }

  // Row 3 Right: Interactive Top Merchants Slicer (+ Advanced Drawer Repeat & Returned Products)
  function renderMerchantsAndProducts(rowsForMerchants, rowsFullyFiltered, money) {
    const knownShops = new Map();
    let unassigned = 0;
    for (const row of rowsForMerchants) {
      if (row.merchantKey) {
        const shop = knownShops.get(row.merchantKey) || {key: row.merchantKey, name: row.merchantName, platform: row.platform, rows: []};
        shop.rows.push(row);
        knownShops.set(row.merchantKey, shop);
      } else {
        unassigned++;
      }
    }

    const ranked = [...knownShops.values()]
      .map(shop => ({...shop, ...totals(shop.rows)}))
      .sort((a, b) => b.net - a.net || b.count - a.count);
    const repeat = ranked.filter(shop => shop.count > 1).length;
    const top = ranked.slice(0, 6);
    if (filters.merchant && !top.some(s => s.key === filters.merchant.key)) {
      const selectedShop = ranked.find(s => s.key === filters.merchant.key);
      if (selectedShop) top[top.length - 1] = selectedShop;
    }
    const totalNet = sum(rowsForMerchants, 'net');

    const noteEl = byId('bi-merchants-note');
    const container = byId('bi-merchants-content');
    container.replaceChildren();

    if (!top.length) {
      noteEl.textContent = '目前篩選條件下尚無賣場資料';
      container.append(note('目前篩選條件下沒有可歸屬單一賣場的訂單。'));
    } else {
      noteEl.textContent = filters.merchant
        ? `已篩選「${filters.merchant.label}」（再次點擊取消）`
        : `消費 ${ranked.length} 間賣場 · 回購 ${repeat} 間（${ratio(repeat, ranked.length)}）· 前五大占 ${ratio(sum(ranked.slice(0, 5), 'net'), totalNet)}`;
      const maxNet = Math.max(1, ...top.map(s => s.net));
      const list = element('ul', null, 'bi-merchant-bars');
      for (const shop of top) {
        const isSelected = filters.merchant?.key === shop.key;
        const li = element('li', null, 'bi-merchant-item');
        const btn = element('button', null, 'bi-merchant-row' + (isSelected ? ' is-selected' : filters.merchant ? ' is-dimmed' : ''));
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(isSelected));
        btn.title = `${shop.name}（${platformLabels[shop.platform] || shop.platform}）· 點擊交叉篩選`;
        btn.addEventListener('click', () => toggleFilter(
          'merchant',
          {key: shop.key, label: shop.name},
          (a, b) => a.key === b.key
        ));

        const head = element('div', null, 'bi-merchant-head');
        const nameWrap = element('span', null, 'bi-merchant-name');
        const dot = element('span', null, 'share-dot');
        dot.dataset.platform = shop.platform;
        nameWrap.append(dot, element('span', shop.name));

        const vals = element('span', null, 'bi-merchant-val number');
        vals.append(
          element('strong', money(shop.net)),
          element('span', `${shop.count} 筆`, 'muted')
        );
        head.append(nameWrap, vals);

        const track = element('div', null, 'bi-bar');
        const fill = element('span');
        fill.style.width = `${Math.max(2, shop.net / maxNet * 100)}%`;
        track.append(fill);
        btn.append(head, track);
        li.append(btn);
        list.append(li);
      }
      container.append(list);
      if (unassigned > 0) {
        container.append(note(`另有 ${unassigned} 筆跨賣場或未取得賣場名稱的訂單，仍計入總支出。`));
      }
    }

    // Advanced drawer tables reflect the fully filtered slice
    const products = new Map();
    for (const row of rowsFullyFiltered) {
      if (isIncompleteOrder(row.order)) continue;
      for (const product of row.order.products || []) {
        const name = product.name?.trim();
        if (!name) continue;
        const variant = product.variant?.trim() || '';
        const key = JSON.stringify([row.platform, name, variant]);
        const stat = products.get(key) || {name, variant, platform: row.platform, orders: new Set(), returned: 0};
        stat.orders.add(row.order.id);
        if (row.refund > 0) stat.returned += refundedProductQty(row.order, product);
        products.set(key, stat);
      }
    }
    const productRows = [...products.values()];
    const label = product => [product.name, product.variant, platformLabels[product.platform] || product.platform].filter(Boolean).join(' · ');
    byId('bi-repeat-products').replaceChildren(table(['商品／規格', '購買訂單'],
      productRows.filter(product => product.orders.size > 1).sort((a, b) => b.orders.size - a.orders.size)
        .slice(0, 10).map(product => [label(product), product.orders.size])));
    byId('bi-returned-products').replaceChildren(table(['商品／規格', '已確認退貨件數'],
      productRows.filter(product => product.returned > 0).sort((a, b) => b.returned - a.returned)
        .slice(0, 10).map(product => [label(product), product.returned])));
  }

  // Row 4: Full-width Interactive Year x Month Heatmap + Optional Calendar View + Advanced Monthly Table
  function renderHeatmapAndMonthly(rows, historyFiltered, period, options, money) {
    const histDated = historyFiltered.filter(row => row.day);
    const histMonthly = group(histDated, row => row.day.slice(0, 7));
    const scopedMonthly = group(rows.filter(row => row.day), row => row.day.slice(0, 7));
    const monthDays = group(period.days, day => day.slice(0, 7));
    const scopedMonths = [...monthDays.keys()];
    const showCalendar = state.heatmapView === 'calendar';

    const heatmapEl = byId('bi-heatmap');
    const calendarEl = byId('bi-calendar');
    const scaleEl = byId('bi-heat-scale');
    const pickerWrap = byId('bi-calendar-month-wrap');
    const noteEl = byId('bi-heatmap-note');

    heatmapEl.hidden = showCalendar;
    calendarEl.hidden = !showCalendar;
    scaleEl.hidden = showCalendar;
    pickerWrap.hidden = !showCalendar;

    noteEl.textContent = showCalendar
      ? '點擊日期可查看當日訂單筆數與淨支出'
      : '色階越深代表淨支出越高，點擊年份或月份即可聯動切換（再次點擊可取消）';

    const allYears = [...new Set(histDated.map(row => row.day.slice(0, 4)))].sort((a, b) => Number(a) - Number(b));
    const activeYear = options.year;
    const activeMonths = options.months;
    const maxMonthNet = Math.max(1, ...[...histMonthly.values()].map(list => sum(list, 'net')));

    heatmapEl.replaceChildren();
    if (!allYears.length) {
      heatmapEl.append(note('目前篩選條件下沒有跨月份消費紀錄可顯示熱力圖。'));
    } else {
      const grid = element('div', null, 'bi-heatmap-grid');
      const headerRow = element('div', null, 'bi-heatmap-row bi-heatmap-header');
      headerRow.append(element('span', '', 'bi-heatmap-year'));
      for (let m = 1; m <= 12; m++) {
        headerRow.append(element('span', `${m}月`, 'bi-heatmap-month-label'));
      }
      grid.append(headerRow);

      for (const y of allYears) {
        const rowEl = element('div', null, 'bi-heatmap-row');
        const isWholeYearSelected = activeYear === y && (!activeMonths || activeMonths.size === 0);
        const yearBtn = element('button', y, 'bi-heatmap-year number' + (isWholeYearSelected ? ' is-active' : ''));
        yearBtn.type = 'button';
        yearBtn.title = isWholeYearSelected ? `已選 ${y} 全年（點擊回到全部年份）` : `切換至 ${y} 全年`;
        if (options.selectYearMonth) {
          yearBtn.addEventListener('click', () => options.selectYearMonth(isWholeYearSelected ? 'all' : y, null));
        }
        rowEl.append(yearBtn);

        for (let m = 1; m <= 12; m++) {
          const key = `${y}-${String(m).padStart(2, '0')}`;
          const list = histMonthly.get(key) || [];
          const net = sum(list, 'net');
          const isFuture = key > options.today.slice(0, 7);
          const isSelected = activeYear === y && (activeMonths?.size ? activeMonths.has(m) : true);
          const isSingleThis = activeYear === y && activeMonths?.size === 1 && activeMonths.has(m);
          const cell = element('button', null, 'bi-heat-tile');
          cell.type = 'button';
          if (net > 0) {
            const ratioVal = net / maxMonthNet;
            const level = ratioVal > 0.72 ? 4 : ratioVal > 0.45 ? 3 : ratioVal > 0.2 ? 2 : 1;
            cell.dataset.level = String(level);
            cell.style.setProperty('--heat', `${Math.round(18 + 72 * ratioVal)}%`);
          } else {
            cell.dataset.level = '0';
          }
          if (isFuture && !list.length) cell.classList.add('is-future');
          if (isSelected) cell.classList.add('is-selected');
          const tip = list.length
            ? `${key} · ${money(net)} · ${list.length} 筆（${isSingleThis ? '點擊回到全年' : '點擊檢視此月'}）`
            : `${key} · 無已知實付`;
          cell.title = tip;
          cell.setAttribute('aria-label', tip);
          if (options.selectYearMonth) {
            cell.addEventListener('click', () => options.selectYearMonth(y, isSingleThis ? null : m));
          }
          rowEl.append(cell);
        }
        grid.append(rowEl);
      }
      heatmapEl.append(grid);
    }

    // Calendar View
    const usableScopedMonths = scopedMonths.filter(m => scopedMonthly.has(m)).reverse();
    const picker = byId('bi-calendar-month');
    const selection = picker.value;
    const calendarMonths = scopedMonths.slice().reverse();
    picker.replaceChildren(...calendarMonths.map(month => element('option', month)));
    const calendarMonth = monthDays.has(selection) ? selection : usableScopedMonths[0] || scopedMonths.at(-1);
    picker.value = calendarMonth || '';
    picker.disabled = calendarMonths.length <= 1;

    calendarEl.replaceChildren();
    if (calendarMonth) {
      const grid = element('div', null, 'bi-calendar');
      const detail = note('點擊日期查看當日訂單數與淨支出。');
      detail.setAttribute('aria-live', 'polite');
      const [first, last] = monthRange(calendarMonth.slice(0, 4), Number(calendarMonth.slice(5)));
      const daily = group(scopedMonthly.get(calendarMonth) || [], row => row.day);
      const peak = Math.max(1, ...[...daily.values()].map(list => sum(list, 'net')));
      for (const day of weekdays) grid.append(element('strong', day));
      for (let index = 0; index < weekdayOf(first); index++) grid.append(element('span'));
      for (let index = 1; index <= Number(last.slice(-2)); index++) {
        const day = calendarMonth + '-' + String(index).padStart(2, '0');
        const list = daily.get(day) || [];
        const net = list.length ? sum(list, 'net') : null;
        const outside = !period.includes(day);
        const cell = element(outside ? 'span' : 'button', String(index), 'bi-heat-cell' + (outside ? ' bi-outside' : ''));
        if (cell.tagName === 'BUTTON') cell.type = 'button';
        if (net > 0) cell.style.setProperty('--heat', `${18 + 68 * net / peak}%`);
        const info = `${day} · ${outside ? '期間外' : list.length ? `${list.length} 筆 · ${money(net)}` : '無已知實付'}`;
        cell.title = info;
        if (cell.tagName === 'BUTTON') {
          cell.addEventListener('click', () => { detail.textContent = info; });
        }
        grid.append(cell);
      }
      calendarEl.append(grid, detail);
    }

    // Advanced drawer: Detailed monthly comparison table + monthly refund bars
    function comparison(month, firstDay, lastDay) {
      const sameDates = histMonthly.get(month)?.filter(row => {
        const date = Number(row.day.slice(-2));
        return date >= firstDay && date <= lastDay;
      });
      return sameDates?.length ? sum(sameDates, 'net') : null;
    }

    function movingAverage(month) {
      const keys = [0, -1, -2].map(offset => shiftedMonth(month, offset));
      if (!keys.every(key => monthDays.get(key)?.length ===
        Number(monthRange(key.slice(0, 4), Number(key.slice(5)))[1].slice(-2)))) return null;
      return keys.some(key => scopedMonthly.has(key))
        ? keys.reduce((total, key) => total + sum(scopedMonthly.get(key) || [], 'net'), 0) / keys.length
        : null;
    }

    byId('bi-monthly').replaceChildren(table(
      ['月份', '淨支出', '訂單', '平均淨支出', '3 月均線', '月增率', '年增率'],
      usableScopedMonths.slice(0, 24).map(month => {
        const current = scopedMonthly.get(month);
        const net = sum(current, 'net');
        const days = monthDays.get(month);
        const first = Number(days[0].slice(-2));
        const last = Number(days.at(-1).slice(-2));
        const fullMonth = last === Number(monthRange(month.slice(0, 4), Number(month.slice(5)))[1].slice(-2)) && first === 1;
        const prior = offset => comparison(shiftedMonth(month, offset), first, fullMonth ? 31 : last);
        const moving = movingAverage(month);
        const change = previous => previous > 0 ? changeFormat.format((net - previous) / previous) : '—';
        return [month, money(net), current.length, money(net / current.length),
          moving === null ? '—' : money(moving), change(prior(-1)), change(prior(-12))];
      })
    ));

    byId('bi-refund-trend').replaceChildren(bars(
      usableScopedMonths.slice(0, 12).reverse().map(month => [month, sum(scopedMonthly.get(month), 'refund')]),
      money
    ));
  }

  // Row 5 Left & Middle: Interactive Payment Methods Donut Slicer + Weekday Vertical Columns Slicer
  function renderBehavior(rowsForPayment, rowsForWeekday, period, money, currency) {
    // 1. Payment Methods Donut Slicer
    const payEl = byId('bi-payments');
    const payNote = byId('bi-payments-note');
    payEl.replaceChildren();
    const payTotalCount = rowsForPayment.length;
    if (!payTotalCount) {
      payNote.textContent = '目前篩選條件下尚無付款資料';
      payEl.append(note('目前篩選條件下沒有已知實付的訂單。'));
    } else {
      const grouped = [...group(rowsForPayment, row => row.payment)]
        .map(([label, list]) => ({label, count: list.length, net: sum(list, 'net')}))
        .sort((a, b) => b.count - a.count || b.net - a.net);

      const maxSlices = 5;
      const topLabels = new Set(grouped.slice(0, maxSlices - 1).map(g => g.label));
      const sliced = grouped.length > maxSlices
        ? [
            ...grouped.slice(0, maxSlices - 1).map(g => ({...g, filterVal: {label: g.label}})),
            {
              label: '其他付款方式',
              count: grouped.slice(maxSlices - 1).reduce((a, b) => a + b.count, 0),
              net: grouped.slice(maxSlices - 1).reduce((a, b) => a + b.net, 0),
              filterVal: {label: '其他付款方式', excludeSet: topLabels}
            }
          ]
        : grouped.map(g => ({...g, filterVal: {label: g.label}}));

      const focus = (filters.payment && sliced.find(s => s.label === filters.payment.label)) || sliced[0];
      payNote.textContent = filters.payment
        ? `已篩選 ${filters.payment.label}（再次點擊取消）`
        : `共 ${grouped.length} 種付款方式 · 點擊可篩選`;

      const segments = sliced.map((item, idx) => ({
        value: item.count,
        color: paymentPalette[idx % paymentPalette.length],
        active: filters.payment?.label === item.label,
        tooltip: `${item.label} · ${item.count} 筆（${ratio(item.count, payTotalCount)}）· ${money(item.net)}（點擊篩選）`,
        onClick: () => toggleFilter('payment', item.filterVal, (a, b) => a.label === b.label)
      }));

      const donut = donutChart(segments, ratio(focus.count, payTotalCount), focus.label);
      const legend = element('ul', null, 'bi-pay-legend');
      sliced.forEach((item, idx) => {
        const isSelected = filters.payment?.label === item.label;
        const li = element('li');
        const btn = element('button', null, 'bi-pay-btn' + (isSelected ? ' is-selected' : filters.payment ? ' is-dimmed' : ''));
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(isSelected));
        btn.title = `${item.label} · 淨支出 ${money(item.net)}（點擊篩選）`;
        btn.addEventListener('click', () => toggleFilter('payment', item.filterVal, (a, b) => a.label === b.label));

        const dot = element('span', null, 'bi-pay-dot');
        dot.style.background = paymentPalette[idx % paymentPalette.length];
        const name = element('span', item.label, 'bi-pay-name');
        const sub = element('span', `${item.count} 筆`, 'muted number');
        const val = element('strong', `${ratio(item.count, payTotalCount)}`, 'number');
        btn.append(dot, name, sub, val);
        li.append(btn);
        legend.append(li);
      });
      const wrap = element('div', null, 'bi-donut-layout is-compact');
      wrap.append(donut, legend);
      payEl.append(wrap);
    }

    // 2. Weekday Frequency Vertical Column Slicer
    const selected = byId('bi-weekday-metric').value;
    const dated = rowsForWeekday.filter(row => row.day);
    const dayGroups = group(dated, row => row.weekday);
    const dayCounts = group(period.days, weekdayOf);
    const activeDays = [...new Set(dated.map(row => row.day))].sort();
    const intervals = activeDays.length - 1;
    const interval = intervals > 0 ? (Date.parse(activeDays.at(-1)) - Date.parse(activeDays[0])) / oneDay / intervals : null;

    const weekEl = byId('bi-weekday');
    const weekNote = byId('bi-weekday-note');
    weekEl.replaceChildren();
    if (!dated.length) {
      weekNote.textContent = '目前篩選條件下尚無日期資料';
      weekEl.append(note('目前篩選條件下沒有已知下單日期的有效訂單。'));
    } else {
      const weekendRatio = ratio((dayGroups.get(0)?.length || 0) + (dayGroups.get(6)?.length || 0), dated.length);
      weekNote.textContent = filters.weekday !== null
        ? `已篩選週${weekdays[filters.weekday]}（再次點擊取消）`
        : `週末占 ${weekendRatio}` + (interval !== null ? ` · 平均每 ${number.format(interval)} 天下單` : '');
      const entries = weekdays.map((day, index) => {
        const list = dayGroups.get(index) || [];
        const days = dayCounts.get(index)?.length || 0;
        const net = sum(list, 'net');
        const value = selected === 'count' ? list.length : selected === 'net' ? net : (days ? net / days : 0);
        return {
          index,
          label: day,
          value,
          count: list.length,
          net,
          days,
          selected: filters.weekday === index
        };
      });
      weekEl.append(verticalColumns(
        entries,
        selected === 'count' ? v => `${v}` : v => compactMoney(v, currency),
        {
          tooltipOf: item => `週${item.label} · ${item.count} 筆 · 淨支出 ${money(item.net)}` +
            (selected === 'average' && item.days ? ` · 日均 ${money(item.value)}` : '') + '（點擊交叉篩選）',
          onSelect: item => toggleFilter('weekday', item.index)
        }
      ));
      if (selected === 'average') {
        weekEl.append(note('以期間內各星期實際出現天數為分母。'));
      }
    }
  }

  // Row 5 Right: Refund Waterfall + Interactive Refund Slicer Pills
  function renderRefunds(rowsFullyFiltered, rowsNoRefund, scopedRaw, money) {
    const {gross, net, refund, count} = totals(rowsFullyFiltered);
    const allRefunded = rowsNoRefund.filter(row => row.refund > 0);
    const full = allRefunded.filter(row => row.net === 0).length;
    const partial = allRefunded.length - full;
    const statuses = scopedRaw.map(baseOrderStatusLabel);
    const cancelledCount = statuses.filter(s => ['訂單取消', '已取消', '訂單不成立'].includes(s)).length;
    const failedCount = statuses.filter(s => s === '訂單失敗').length;

    const noteEl = byId('bi-refund-note');
    noteEl.textContent = filters.refund
      ? `已篩選：${refundLabels[filters.refund]}（再次點擊取消）`
      : count
        ? `退款金額率 ${ratio(refund, gross)} · 退款訂單率 ${ratio(rowsFullyFiltered.filter(r => r.refund > 0).length, count)}`
        : '尚無可用實付資料';

    const chart = byId('bi-refund-waterfall');
    chart.replaceChildren();
    if (count) {
      const figure = element('div', null, 'bi-waterfall');
      for (const [name, value, start, type] of [
        ['原始實付', gross, 0, 'gross'],
        ['已確認退款', -refund, net, 'refund'],
        ['淨支出', net, 0, 'net']
      ]) {
        const isClickable = type === 'refund' && allRefunded.length > 0;
        const item = element(isClickable ? 'button' : 'div', null,
          'bi-waterfall-column' + (isClickable ? ' is-clickable' : '') + (type === 'refund' && filters.refund === 'any' ? ' is-selected' : ''));
        if (isClickable) {
          item.type = 'button';
          item.addEventListener('click', () => toggleFilter('refund', 'any'));
        }
        const track = element('div', null, 'bi-waterfall-track');
        track.setAttribute('aria-hidden', 'true');
        const bar = element('span');
        bar.dataset.type = type;
        bar.style.bottom = `${gross ? start / gross * 100 : 0}%`;
        const hPct = gross ? Math.abs(value) / gross * 100 : 0;
        bar.style.height = `${value !== 0 ? Math.max(4, hPct) : 0}%`;
        track.append(bar);
        item.title = `${name}：${money(value)}` + (isClickable ? '（點擊篩選有退款訂單）' : '');
        item.append(element('strong', money(value), 'number bi-wf-val'), track, element('span', name, 'bi-wf-label'));
        figure.append(item);
      }
      chart.append(figure);
    } else {
      chart.append(note('目前篩選條件下沒有可用的實付金額。'));
    }

    const metrics = byId('bi-refund-metrics');
    metrics.replaceChildren();
    const strip = element('div', null, 'bi-refund-pills');
    const items = [
      {label: '全額退款', val: `${full} 筆`, filterKey: full > 0 ? 'full' : null},
      {label: '部分退款', val: `${partial} 筆`, filterKey: partial > 0 ? 'partial' : null},
      {label: '取消／不成立', val: `${cancelledCount} 筆`, filterKey: null},
      {label: '訂單失敗', val: `${failedCount} 筆`, filterKey: null}
    ];
    for (const item of items) {
      const isSelected = Boolean(item.filterKey && filters.refund === item.filterKey);
      const pill = element(item.filterKey ? 'button' : 'div', null,
        'bi-refund-pill' + (item.filterKey ? ' is-clickable' : '') + (isSelected ? ' is-selected' : ''));
      if (item.filterKey) {
        pill.type = 'button';
        pill.setAttribute('aria-pressed', String(isSelected));
        pill.title = `點擊篩選${item.label}訂單`;
        pill.addEventListener('click', () => toggleFilter('refund', item.filterKey));
      }
      pill.append(element('span', item.label, 'muted'), element('strong', item.val, 'number'));
      strip.append(pill);
    }
    metrics.append(strip);
  }

  function renderCosts(rows, money) {
    const labels = new Set(['運費', '運費折扣小計', '賣場優惠券折抵', '蝦皮優惠券折抵', '蝦幣折抵', '組合優惠折抵', '信用卡優惠']);
    const charges = new Map();
    for (const {order} of rows) {
      if (isIncompleteOrder(order)) continue;
      for (const parcel of orderParcels(order.products || [])) {
        for (const entry of parcel.charges) {
          const label = buyerLabels.charge(entry.label);
          const value = chargeAmount(entry);
          if (!labels.has(label) || value === null) continue;
          const stat = charges.get(label) || {value: 0, ids: new Set()};
          stat.value += value;
          stat.ids.add(order.id);
          charges.set(label, stat);
        }
      }
    }
    byId('bi-costs').hidden = !charges.size;
    byId('bi-cost-content').replaceChildren(
      note('僅彙整已取得的包裹費用列。淨支出依訂單實付與已確認退款計算。'),
      table(['費用項目', '金額', '有該欄位的訂單'], [...charges].map(([label, stat]) => [label, money(stat.value), stat.ids.size]))
    );
  }

  function bindControls() {
    if (controlsBound) return;
    controlsBound = true;

    const qualityToggle = byId('bi-quality-toggle');
    const qualityPanel = byId('bi-quality-panel');
    if (qualityToggle && qualityPanel) {
      qualityToggle.addEventListener('click', () => {
        const open = qualityPanel.hidden;
        qualityPanel.hidden = !open;
        qualityToggle.setAttribute('aria-expanded', String(open));
      });
    }

    const clearBtn = byId('bi-clear-filters');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        filters.bucket = null;
        filters.merchant = null;
        filters.payment = null;
        filters.weekday = null;
        filters.refund = null;
        const opts = lastRender?.[1];
        if (opts?.activePlatform && opts?.selectPlatform) {
          opts.selectPlatform('');
        } else {
          triggerRerender();
        }
      });
    }

    const bindGroup = (selector, attr, stateKey) => {
      const buttons = [...document.querySelectorAll(selector)];
      for (const button of buttons) {
        button.addEventListener('click', () => {
          state[stateKey] = button.dataset[attr];
          for (const item of buttons) item.setAttribute('aria-pressed', String(item === button));
          triggerRerender();
        });
      }
    };

    bindGroup('[data-trend-mode]', 'trendMode', 'trendMode');
    bindGroup('[data-platform-metric]', 'platformMetric', 'platformMetric');
    bindGroup('[data-dist-view]', 'distView', 'distView');
    bindGroup('[data-heatmap-view]', 'heatmapView', 'heatmapView');
  }

  function render(allOrders, options) {
    bindControls();
    lastRender = [allOrders, options];
    const {
      from, to, months, today, activePlatform, inPeriod,
      selectPlatform, openOrder, updatePlatformCounts
    } = options;

    // 1. Period scope from all orders in period
    const periodRawAll = allOrders.filter(inPeriod);
    const period = scope(periodRawAll, from, to, months, today);

    // 2. Sync top Platform Tab counts with current period + active BI cross-filters (excluding platform itself!)
    if (updatePlatformCounts) {
      const counts = {'': 0, shopee: 0, pchome: 0};
      for (const order of periodRawAll) {
        if (!matchesRawFilters(order, activePlatform, 'platform')) continue;
        counts['']++;
        const p = order.platform || 'shopee';
        if (Object.hasOwn(counts, p)) counts[p]++;
      }
      updatePlatformCounts(counts);
    }

    // 3. Build unified enriched money rows across all platforms & years
    const allMoney = moneyRows(allOrders);
    const currencyOptions = [...new Set(allMoney.map(row => row.currency))].sort();
    const select = byId('bi-currency');
    const prior = select.value;
    select.replaceChildren(...currencyOptions.map(value => element('option', value)));
    const currency = currencyOptions.includes(prior) ? prior
      : currencyOptions.includes('TWD') ? 'TWD' : currencyOptions[0] || 'TWD';
    select.value = currency;
    byId('bi-currency-label').hidden = currencyOptions.length < 2;

    const currencyHistory = allMoney.filter(row => row.currency === currency);
    const inPeriodRow = row => period.includes(row.day) || (!from && !to && !row.day);
    const periodCurrencyBase = currencyHistory.filter(inPeriodRow);

    // 4. Compute exact BI slices:
    //    - Fully filtered slice (all active filters) -> KPIs, Trend, Heatmap, Top Orders, Advanced Tables
    //    - Per-dimension slicer slices (all OTHER filters) -> allows switching choices in 1 click without clearing!
    const historyFiltered = currencyHistory.filter(row => matchesRowFilters(row, activePlatform, null));
    const rows = periodCurrencyBase.filter(row => matchesRowFilters(row, activePlatform, null));
    const rowsNoPlatform = periodCurrencyBase.filter(row => matchesRowFilters(row, activePlatform, 'platform'));
    const rowsNoBucket = periodCurrencyBase.filter(row => matchesRowFilters(row, activePlatform, 'bucket'));
    const rowsNoMerchant = periodCurrencyBase.filter(row => matchesRowFilters(row, activePlatform, 'merchant'));
    const rowsNoPayment = periodCurrencyBase.filter(row => matchesRowFilters(row, activePlatform, 'payment'));
    const rowsNoWeekday = periodCurrencyBase.filter(row => matchesRowFilters(row, activePlatform, 'weekday'));
    const rowsNoRefund = periodCurrencyBase.filter(row => matchesRowFilters(row, activePlatform, 'refund'));
    const rawFiltered = periodRawAll.filter(order => matchesRawFilters(order, activePlatform, null));

    const money = value => amount(Math.round(value), currency);

    renderFilterBar(activePlatform, rows.length, periodCurrencyBase.length, selectPlatform);
    renderOverview(rows, rawFiltered, historyFiltered, period, options, money, currency);
    renderTrendSection(rows, historyFiltered, period, options, money, currency);
    renderPlatforms(rowsNoPlatform, rows, money, selectPlatform, activePlatform);
    renderDistribution(rowsNoBucket, rows, money, currency, openOrder);
    renderMerchantsAndProducts(rowsNoMerchant, rows, money);
    renderHeatmapAndMonthly(rows, historyFiltered, period, options, money);
    renderBehavior(rowsNoPayment, rowsNoWeekday, period, money, currency);
    renderRefunds(rows, rowsNoRefund, rawFiltered.filter(order => (order.currency || 'TWD') === currency), money);
    renderCosts(rows, money);
  }

  return {render};
})();
