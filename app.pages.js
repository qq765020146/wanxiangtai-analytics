(function () {
  'use strict';
  const W = window.W;
  const esc = W.esc;

  const COPY_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>';
  function pageCopyBtn(value, label) {
    if (!value) return '';
    return '<button class="copy-btn" data-pcopy="' + esc(value) + '" data-pcopy-label="' + esc(label) + '" title="复制' + label + '" tabindex="-1">' + COPY_SVG + '</button>';
  }

  // 兼容中文输入法：拼音组合期间不重绘，组合结束后再刷新
  function bindRealtimeSearch(input, apply) {
    if (!input) return;
    let composing = false;
    input.addEventListener('compositionstart', () => { composing = true; });
    input.addEventListener('compositionend', () => { composing = false; apply(); });
    input.addEventListener('input', e => { if (!composing && !e.isComposing) apply(); });
  }

  /* ============ 导航与视图切换 ============ */
  function setActiveNav(view) {
    const navKey = view === 'shops' ? 'overview' : view;
    document.querySelectorAll('#nav button[data-view]').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-view') === navKey);
    });
  }

  W.setView = function (view) {
    if (view === 'help') { openHelp(); return; }
    W.ui.view = view;
    setActiveNav(view);
    ['overview', 'drill', 'import', 'categories', 'ai', 'focus', 'ranking', 'shops'].forEach(v => {
      const el = document.getElementById('view-' + v);
      if (el) el.classList.toggle('hidden', v !== view);
    });
    if (view === 'overview') W.renderOverview();
    else if (view === 'drill') W.renderDrill();
    else if (view === 'import') W.renderImport();
    else if (view === 'categories') W.renderCategories();
    else if (view === 'focus') W.renderFocus();
    else if (view === 'ai' && W.renderAI) W.renderAI();
    else if (view === 'ranking') W.renderRanking();
    else if (view === 'shops') W.renderShops();
  };

  /* ============ 总览：每日营销场景花费占比 ============ */
  const SCENE_COLORS = {
    '货品全站推广': '#2563eb',
    '关键词推广': '#0e9f6e',
    '人群推广': '#f59e0b',
    '内容营销短视频推广': '#8b5cf6',
    '超级短视频': '#ec4899',
    '商品报表': '#64748b'
  };
  const SCENE_EXTRA = ['#ef4444', '#06b6d4', '#84cc16', '#a855f7', '#f43f5e', '#0ea5e9'];
  const SCENE_SHORT = { '货品全站推广': '全站', '关键词推广': '关键词', '人群推广': '人群', '内容营销短视频推广': '内容', '超级短视频': '短视频' };

  function sceneShort(s) { return SCENE_SHORT[s] || s.slice(0, 4); }

  W.drillFromOverview = function (date, scene) {
    const s = W.ui.sel;
    s.kind = null; s.sid = null; s.pid = null;
    s.scene = scene || null;
    s.from = date; s.to = date; s.dateMode = 'day';
    const hasDetail = W.data.rows.some(r => r.d === date && r.scene === scene && r.sid);
    W.ui.level = hasDetail ? 'kind' : 'subject';
    W.ui.quickCustomOpen = false;
    W.setView('drill');
  };

  W.drillFromOverviewRange = function (scene) {
    const s = W.ui.sel;
    s.kind = null; s.sid = null; s.pid = null;
    s.scene = scene || null;
    s.from = W.ui.ovFrom;
    s.to = W.ui.ovTo;
    s.dateMode = W.ui.ovDateMode === 'all' ? 'custom' : W.ui.ovDateMode;
    const from = s.from, to = s.to;
    const hasDetail = W.data.rows.some(r => r.scene === scene && r.sid && (!from || (r.d >= from && r.d <= to)));
    W.ui.level = hasDetail ? 'kind' : 'subject';
    W.ui.quickCustomOpen = false;
    W.setView('drill');
  };

  W.ui.ovDateMode = 'all';
  W.ui.ovFrom = null;
  W.ui.ovTo = null;
  W.ui.ovCustomOpen = false;

  const OV_ARROW_L = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
  const OV_ARROW_R = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';

  W.ovQuickHTML = function () {
    const ds = W.data.dates;
    const mode = W.ui.ovDateMode, from = W.ui.ovFrom, to = W.ui.ovTo;
    const presets = [['all', '全部'], ['d7', '近7天'], ['d15', '近15天'], ['d30', '近30天'], ['day', '日'], ['week', '周'], ['custom', '自定义']];
    const active = W.ui.ovCustomOpen ? 'custom' : mode;
    const chips = presets.map(p =>
      '<button class="chip' + (active === p[0] ? ' active' : '') + '" data-ovpreset="' + p[0] + '">' + p[1] + '</button>'
    ).join('');
    const rangeText = mode === 'all' || !from
      ? '统计区间：<b>全部日期</b>'
      : '统计区间：<b>' + esc(W.rangeLabel(from, to)) + '</b>';
    const isWeek = mode === 'week';
    const idx = mode === 'day' ? ds.indexOf(from) : -1;
    let canPrev = idx > 0;
    let canNext = idx >= 0 && idx < ds.length - 1;
    if (isWeek) {
      canPrev = W.canShiftWeek(from, -1);
      canNext = W.canShiftWeek(from, 1);
    }
    const arrows = '<span class="quick-arrows">'
      + '<button class="quick-arrow" data-ovshift="-1" title="' + (isWeek ? '前一周' : '前一天') + '"' + (canPrev ? '' : ' disabled') + '>' + OV_ARROW_L + '</button>'
      + '<button class="quick-arrow" data-ovshift="1" title="' + (isWeek ? '后一周' : '后一天') + '"' + (canNext ? '' : ' disabled') + '>' + OV_ARROW_R + '</button>'
      + '</span>';
    const open = W.ui.ovCustomOpen || mode === 'custom';
    const fromVal = from || (ds[0] || '');
    const toVal = to || (ds[ds.length - 1] || '');
    return '<div class="date-quick">'
      + '<span class="hint-line">' + rangeText + '</span>'
      + '<span class="quick-chips">' + chips + arrows + '</span>'
      + (open
        ? '<span class="quick-custom">'
          + '<input type="date" id="ov-quick-from" min="' + (ds[0] || '') + '" max="' + (ds[ds.length - 1] || '') + '" value="' + fromVal + '">'
          + '<span class="hint-line">至</span>'
          + '<input type="date" id="ov-quick-to" min="' + (ds[0] || '') + '" max="' + (ds[ds.length - 1] || '') + '" value="' + toVal + '">'
          + '<button class="btn sm primary" data-ovapply>应用</button>'
          + '</span>'
        : '')
      + '</div>';
  };

  W.renderOverview = function () { return W.withScroll(renderOverviewImpl); };
  function renderOverviewImpl() {
    const root = document.getElementById('view-overview');
    if (!root) return;
    const d = W.data;
    if (!d.rows.length) {
      root.innerHTML = '<div class="panel"><div class="empty" style="padding:70px 20px"><div class="big">还没有数据</div>'
        + '先在「数据导入」里拖入报表，这里会按天展示各营销场景的花费占比'
        + '<div style="margin-top:14px"><button class="btn primary" data-view-link="import">去导入数据</button></div></div></div>';
      return;
    }
    const mode = W.ui.ovDateMode;
    const useRange = mode !== 'all';
    if (useRange && (!W.ui.ovFrom || !W.ui.ovTo)) {
      if (mode === 'day') {
        const day = W.defaultDay ? W.defaultDay() : (d.dates[d.dates.length - 1] || null);
        W.ui.ovFrom = day;
        W.ui.ovTo = day;
      } else {
        const r = W.presetRange(mode === 'custom' ? 'd7' : mode);
        W.ui.ovFrom = r[0];
        W.ui.ovTo = r[1];
      }
    }
    const from = useRange ? W.ui.ovFrom : null;
    const to = useRange ? W.ui.ovTo : null;
    const rowsIn = d.rows.filter(r => !useRange || (from && r.d >= from && r.d <= to));

    const dayMap = new Map();
    const sceneTotals = new Map();
    let grand = 0;
    for (const r of rowsIn) {
      let day = dayMap.get(r.d);
      if (!day) { day = { total: 0, scenes: new Map() }; dayMap.set(r.d, day); }
      day.total += r.cost;
      day.scenes.set(r.scene, (day.scenes.get(r.scene) || 0) + r.cost);
      sceneTotals.set(r.scene, (sceneTotals.get(r.scene) || 0) + r.cost);
      grand += r.cost;
    }
    const scenes = [...sceneTotals.entries()].filter(x => x[1] > 0)
      .sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const colors = {};
    let extra = 0;
    scenes.forEach(s => { colors[s] = SCENE_COLORS[s] || SCENE_EXTRA[extra++ % SCENE_EXTRA.length]; });

    const legend = scenes.map(s => {
      const v = sceneTotals.get(s) || 0;
      const pct = grand ? (v / grand * 100) : 0;
      return '<span class="ov-legend-item"><i style="background:' + colors[s] + '"></i>'
        + esc(s) + ' <b>' + W.fmtMoney(v) + '</b> <span>' + pct.toFixed(1) + '%</span></span>';
    }).join('');

    const dates = [...dayMap.keys()].sort().reverse();
    const rangeLabel = from ? (from === to ? W.shortDate(from) : W.shortDate(from) + '~' + W.shortDate(to)) : '';

    const buildRow = (label, sub, total, sceneMap, attrFor, big) => {
      const segs = scenes.map(s => {
        const v = sceneMap.get(s) || 0;
        if (!(v > 0)) return '';
        const pct = total ? v / total * 100 : 0;
        return '<button class="ov-seg" ' + attrFor(s) + ' style="width:' + pct.toFixed(3) + '%;background:' + colors[s] + '"'
          + ' title="点击下钻：' + esc(s) + ' ' + W.fmtMoney(v) + ' · ' + pct.toFixed(1) + '%">'
          + (pct >= 3 ? '<em>' + (pct < 10 ? pct.toFixed(1) : Math.round(pct)) + '%</em>' : '') + '</button>';
      }).join('');
      const chips = scenes.map(s => {
        const v = sceneMap.get(s) || 0;
        if (!(v > 0)) return '';
        const pct = total ? v / total * 100 : 0;
        return '<button class="ov-chip" ' + attrFor(s) + ' title="点击下钻">'
          + '<i style="background:' + colors[s] + '"></i>' + esc(sceneShort(s)) +
          ' ' + W.fmtMoney(v) + ' · ' + pct.toFixed(1) + '%</button>';
      }).join('');
      return '<div class="ov-row' + (big ? ' ov-row-total' : '') + '">'
        + '<div class="ov-date"><b>' + label + '</b><span>' + W.fmtMoney(sub) + '</span></div>'
        + '<div class="ov-body"><div class="ov-bar">' + (segs || '<span class="ov-seg empty"></span>') + '</div>'
        + '<div class="ov-chips">' + chips + '</div></div></div>';
    };

    let rowsHTML;
    if (useRange) {
      rowsHTML = buildRow(rangeLabel, grand, grand, sceneTotals, s => 'data-ovscene="' + esc(s) + '"', true);
    } else {
      rowsHTML = dates.map(dt => {
        const day = dayMap.get(dt);
        return buildRow(W.shortDate(dt), day.total, day.total, day.scenes,
          s => 'data-ovdate="' + dt + '" data-ovscene="' + esc(s) + '"', false);
      }).join('');
    }

    const hint = useRange
      ? '统计区间 ' + W.rangeLabel(from, to) + ' · 总花费 ' + W.fmtMoney(grand)
      : (dates.length + ' 天 · 总花费 ' + W.fmtMoney(grand) + ' · 日均 ' + W.fmtMoney(grand / Math.max(1, dates.length)));

    root.innerHTML = '<div class="quick-card">' + W.ovQuickHTML() + '</div>'
      + '<div class="panel">'
      + '<div class="panel-head"><div class="panel-title">' + (useRange ? '营销场景花费占比' : '每日营销场景花费占比')
      + ' <span class="hint">' + esc(hint) + '</span></div>'
      + '<div class="panel-actions"><button class="btn sm" id="ovExport">导出 CSV</button></div></div>'
      + '<div class="ov-legend">' + legend + '</div>'
      + '<div class="ov-list">' + rowsHTML + '</div>'
      + '</div>';

    bindOverview(root);

    const ex = document.getElementById('ovExport');
    if (ex) ex.addEventListener('click', () => {
      const header = ['日期', '总花费'];
      scenes.forEach(s => { header.push(s + '花费', s + '占比%'); });
      let out;
      if (useRange) {
        const line = [rangeLabel, grand.toFixed(2)];
        scenes.forEach(s => {
          const v = sceneTotals.get(s) || 0;
          line.push(v.toFixed(2), (grand ? v / grand * 100 : 0).toFixed(2));
        });
        out = [line];
      } else {
        out = dates.map(dt => {
          const day = dayMap.get(dt);
          const line = [dt, day.total.toFixed(2)];
          scenes.forEach(s => {
            const v = day.scenes.get(s) || 0;
            line.push(v.toFixed(2), (day.total ? v / day.total * 100 : 0).toFixed(2));
          });
          return line;
        });
      }
      W.download('总览_' + (useRange ? '场景花费占比_' + (from || '') + '_' + (to || '') : '每日场景花费占比') + '_' + new Date().toISOString().slice(0, 10) + '.csv',
        W.toCsv(header, out), 'text/csv;charset=utf-8');
      W.toast('已导出 ' + out.length + ' 行');
    });

    root.querySelectorAll('[data-ovscene]').forEach(el => {
      el.addEventListener('click', () => {
        const scene = el.getAttribute('data-ovscene');
        if (el.hasAttribute('data-ovdate')) W.drillFromOverview(el.getAttribute('data-ovdate'), scene);
        else W.drillFromOverviewRange(scene);
      });
    });
  }

  function bindOverview(root) {
    root.querySelectorAll('[data-ovpreset]').forEach(b => b.addEventListener('click', () => {
      const mode = b.getAttribute('data-ovpreset');
      if (mode === 'custom') { W.ui.ovCustomOpen = true; W.renderOverview(); return; }
      W.ui.ovDateMode = mode;
      W.ui.ovCustomOpen = false;
      if (mode === 'all') {
        W.ui.ovFrom = null;
        W.ui.ovTo = null;
      } else if (mode === 'day') {
        const day = W.defaultDay ? W.defaultDay() : (W.data.dates[W.data.dates.length - 1] || null);
        W.ui.ovFrom = day;
        W.ui.ovTo = day;
      } else {
        const r = W.presetRange(mode);
        W.ui.ovFrom = r[0];
        W.ui.ovTo = r[1];
      }
      W.renderOverview();
    }));
    root.querySelectorAll('[data-ovshift]').forEach(b => b.addEventListener('click', () => {
      const dir = parseInt(b.getAttribute('data-ovshift'), 10);
      if (W.ui.ovDateMode === 'week' && W.ui.ovFrom) {
        if (!W.canShiftWeek(W.ui.ovFrom, dir)) return;
        const nr = W.weekShiftRange(W.ui.ovFrom, dir);
        W.ui.ovFrom = nr[0]; W.ui.ovTo = nr[1];
        W.renderOverview();
        return;
      }
      if (W.ui.ovDateMode !== 'day' || !W.ui.ovFrom) return;
      const ds = W.data.dates;
      const i = ds.indexOf(W.ui.ovFrom);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= ds.length) return;
      W.ui.ovFrom = W.ui.ovTo = ds[j];
      W.renderOverview();
    }));
    const apply = root.querySelector('[data-ovapply]');
    if (apply) apply.addEventListener('click', () => {
      const a = document.getElementById('ov-quick-from');
      const b = document.getElementById('ov-quick-to');
      if (!a || !b || !a.value || !b.value) { W.toast('请选择开始和结束日期'); return; }
      let from = a.value, to = b.value;
      if (from > to) { const t = from; from = to; to = t; }
      W.ui.ovFrom = from;
      W.ui.ovTo = to;
      W.ui.ovDateMode = 'custom';
      W.ui.ovCustomOpen = false;
      W.renderOverview();
    });
  }

  function updateSummary() {
    const d = W.data;
    const el = document.getElementById('dsSummary');
    if (!el) return;
    const shop = W.shopManager.current();
    const shopPrefix = shop ? '[' + shop.name + '] ' : '';
    if (!d.rows.length) { el.textContent = shopPrefix + '暂无数据'; return; }
    const span = d.dates[0] + ' ~ ' + d.dates[d.dates.length - 1];
    el.textContent = shopPrefix + '数据 ' + span + ' · ' + d.rows.length.toLocaleString('zh-CN') + ' 行 · '
      + d.subjects.size + ' 个商品 · ' + d.kinds.length + ' 个种类';
  }
  W.updateSummary = updateSummary;

  /* ============ 帮助弹层 ============ */
  function openHelp() { document.getElementById('helpModal').classList.remove('hidden'); }
  function closeHelp() { document.getElementById('helpModal').classList.add('hidden'); }
  function openImportGuide() { const m = document.getElementById('importGuideModal'); if (m) m.classList.remove('hidden'); }
  function closeImportGuide() { const m = document.getElementById('importGuideModal'); if (m) m.classList.add('hidden'); }

  /* ============ 数据导入页 ============ */
  W._importResults = null;

  W.renderImport = function () { return W.withScroll(renderImportImpl); };
  function renderImportImpl() {
    const root = document.getElementById('view-import');
    if (!root) return;
    const d = W.data;
    const unclassified = [...d.subjects.keys()].filter(sid => !d.categories[sid]).length;
    const results = W._importResults || [];
    const memWarn = W.storage.mode === 'memory'
      ? '<div class="datebar" style="margin:0 0 12px"><span style="color:#b45309">当前浏览器无法自动保存数据，请关闭页面后用「启动.bat」重新打开，导入的数据才会保留。</span></div>'
      : '';
    const files = d.files.slice().reverse().slice(0, 10);
    const shop = W.shopManager.current();
    const shopBanner = '<div class="shop-banner">当前店铺：<b>' + esc(shop ? shop.name : '默认店铺') + '</b>'
      + ' <span class="hint">— 导入的报表、分类、设置都只进入这个店铺。用顶部的店铺切换按钮管理其他店铺。</span></div>';

    root.innerHTML = shopBanner +
      '<div class="panel">'
      + '<div class="panel-head"><div class="panel-title">导入报表 <span class="hint">把文件拖进来即可，自动识别类型并去重合并</span>'
      + '<button class="mini-btn" id="importGuideBtn" title="查看各类报表在万相台/生意参谋里的下载路径和选项">导入报表说明书</button></div></div>'
      + '<div class="dropzone" id="dropzone">'
      + '<div class="big">把报表拖到这里</div>'
      + '<div class="sub">或点击选择文件（可一次选多个）</div>'
      + '<div class="formats">支持：单元报表 / 计划报表 / 货品全站推广报表 / 人群报表（CSV、XLSX）· 生意参谋商品表（XLS、XLSX）· 产品名称ID对照表（XLSX）· 本工具备份（JSON，单店铺或全部店铺均可识别）<br>计划报表（无主体ID）用于补充超级短视频等计划数据，与已有商品明细重复的计划行会自动跳过；生意参谋商品表以商品ID为参照，用于补充链接支付金额、退款、净支付和跳出率。</div>'
      + '</div>'
      + '<input type="file" id="file-input" multiple accept=".csv,.xlsx,.xls,.json" class="hidden">'
      + (results.length
        ? '<div class="import-results">' + results.map(r =>
          '<div class="import-item ' + (r.ok ? 'ok' : 'err') + '"><b>' + esc(r.name) + '</b><span>' + esc(r.msg) + '</span></div>'
        ).join('') + '</div>'
        : '')
      + '</div>'

      + '<div class="panel">'
      + '<div class="panel-head"><div class="panel-title">数据概况</div>'
      + '<div class="panel-actions">'
      + '<button class="btn sm" data-act="backup">备份当前店铺</button>'
      + '<button class="btn sm primary" data-act="backup-all">备份全部店铺</button>'
      + '<button class="btn sm" data-act="import-backup">导入备份</button>'
      + '<button class="btn sm danger" data-act="clear">清空当前店铺</button>'
      + '</div></div>'
      + '<input type="file" id="backup-input" accept=".json" class="hidden">'
      + memWarn
      + '<div class="stats-grid" style="padding-top:18px">'
      + stat('数据行数', d.rows.length.toLocaleString('zh-CN'))
      + stat('日期范围', d.dates.length ? d.dates[0].replace(/-/g, '/') + ' ~ ' + d.dates[d.dates.length - 1].replace(/-/g, '/') : '—', 1)
      + stat('商品数', d.subjects.size)
      + stat('未分类商品', unclassified, 1)
      + stat('计划数', d.plans.size)
      + stat('单元数', d.units.size)
      + '</div>'
      + '<div class="file-list"><div class="hint-line" style="padding:4px 0 10px">最近导入记录</div>'
      + (files.length ? files.map(f =>
        '<div class="file-row"><span class="fname" title="' + esc(f.name) + '">' + esc(f.name) + '</span>'
        + '<span class="f-meta">' + esc(f.type || '报表') + ' · ' + (f.rows || 0) + ' 行' + (f.from ? ' · ' + f.from + '~' + f.to : '') + ' · ' + esc(f.time || '') + '</span>'
        + '<button class="f-clear" data-fileclear="' + esc(f.id) + '" title="清除该导入记录及其数据">清除</button></div>'
      ).join('') : '<div class="empty" style="padding:18px">还没有导入记录</div>')
      + '</div></div>'
      + importQualityHTML();

    bindImport();
  }

  /* ---------- 数据质检小结（导入页） ---------- */
  function missingDates(dates) {
    const ds = (dates || []).slice().sort();
    const set = new Set(ds);
    const out = [];
    let span = 0;
    if (ds.length) {
      let cur = ds[0];
      const last = ds[ds.length - 1];
      while (cur <= last && span < 10000) {
        span++;
        if (!set.has(cur)) out.push(cur);
        cur = shiftIsoDay(cur, 1);
      }
    }
    return { total: ds.length, missing: out, span };
  }
  function importQualityHTML() {
    const d = W.data;
    if (!d.rows.length) return '';
    const md = missingDates(d.dates);
    const dateItem = md.missing.length
      ? '<div class="q-item warn"><b>日期缺失</b><span>数据覆盖 ' + md.total + ' / ' + md.span + ' 天，缺 ' + md.missing.length + ' 天：'
        + esc(md.missing.slice(0, 10).join('、')) + (md.missing.length > 10 ? ' 等' : '') + '</span></div>'
      : '<div class="q-item ok"><b>日期完整</b><span>共 ' + md.total + ' 天数据（' + esc(d.dates[0]) + ' ~ ' + esc(d.dates[d.dates.length - 1]) + '），中间没有缺失日期</span></div>';
    const uncatSids = [...d.subjects.keys()].filter(sid => !d.categories[sid] || d.categories[sid] === '未分类');
    const rules = W.classRules();
    const preview = rules.length ? W.applyClassRules(true, true) : 0;
    const uncatNames = uncatSids.slice(0, 3).map(sid => {
      const n = d.subjects.get(sid) || sid;
      return n.length > 16 ? n.slice(0, 16) + '…' : n;
    });
    const catItem = uncatSids.length
      ? '<div class="q-item warn"><b>未分类商品</b><span>' + uncatSids.length + ' 个'
        + (uncatNames.length ? '（' + esc(uncatNames.join('、')) + (uncatSids.length > 3 ? ' 等' : '') + '）' : '')
        + (rules.length ? '；现有 ' + rules.length + ' 条自动匹配规则可命中 ' + preview + ' 个' : '')
        + '</span><span class="q-acts">'
        + (rules.length && preview ? '<button class="mini-btn" data-qact="applyrules">按规则自动分类</button>' : '')
        + '<button class="mini-btn" data-view-link="categories">去分类</button></span></div>'
      : '<div class="q-item ok"><b>商品分类</b><span>全部 ' + d.subjects.size + ' 个商品都已分类</span></div>';
    let zeroCost = 0;
    const planCost = new Map(), planDeal = new Map(), planName = new Map();
    for (const r of d.rows) {
      if (r.cost <= 0 && (r.imp > 0 || r.clk > 0)) zeroCost++;
      if (r.pid) {
        planCost.set(r.pid, (planCost.get(r.pid) || 0) + r.cost);
        planDeal.set(r.pid, (planDeal.get(r.pid) || 0) + r.dealAmt);
        if (r.pname && !planName.get(r.pid)) planName.set(r.pid, r.pname);
      }
    }
    const zeroDeal = [...planCost.keys()].filter(pid => planCost.get(pid) > 0 && !(planDeal.get(pid) > 0))
      .map(pid => ({ pid, cost: planCost.get(pid), name: planName.get(pid) || pid })).sort((a, b) => b.cost - a.cost);
    let abItem;
    if (zeroCost || zeroDeal.length) {
      abItem = '<div class="q-item warn"><b>数据异常</b><span>'
        + (zeroCost ? '有展现/点击但花费为 0：' + zeroCost.toLocaleString('zh-CN') + ' 行；' : '')
        + (zeroDeal.length
          ? '有花费但成交为 0 的计划：' + zeroDeal.length + ' 个，花费最高：'
            + esc(zeroDeal.slice(0, 3).map(x => (x.name.length > 14 ? x.name.slice(0, 14) + '…' : x.name) + ' ' + W.fmtMoney(x.cost)).join('、'))
            + (zeroDeal.length > 3 ? ' 等' : '')
          : '')
        + '</span></div>';
    } else {
      abItem = '<div class="q-item ok"><b>数据异常</b><span>没有零花费行，也没有「有花费无成交」的计划</span></div>';
    }
    return '<div class="panel q-panel" id="qualityPanel">'
      + '<div class="panel-head"><div class="panel-title">数据质检 <span class="hint">每次导入后自动检查当前店铺数据，发现异常按提示处理</span></div></div>'
      + '<div class="q-list">' + dateItem + catItem + abItem + '</div></div>';
  }

  function stat(label, value, small) {
    return '<div class="stat"><div class="l">' + label + '</div><div class="v' + (small ? ' small' : '') + '">' + esc(String(value)) + '</div></div>';
  }

  async function doImport(files) {
    if (!files || !files.length) return;
    const res = await W.importFiles(Array.from(files));
    W._importResults = res;
    W.updateSummary();
    W.renderImport();
    const ok = res.filter(r => r.ok).length;
    W.toast(ok ? ('导入完成：' + ok + ' 个文件成功' + (res.length > ok ? '，' + (res.length - ok) + ' 个失败' : '')) : '导入失败，请检查文件内容');
  }

  function bindImport() {
    const drop = document.getElementById('dropzone');
    const input = document.getElementById('file-input');
    const backupInput = document.getElementById('backup-input');
    if (drop && input) {
      drop.addEventListener('click', () => input.click());
      input.addEventListener('change', () => { doImport(input.files); input.value = ''; });
      ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('drag'); }));
      ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('drag'); }));
      drop.addEventListener('drop', e => {
        if (e.dataTransfer && e.dataTransfer.files) doImport(e.dataTransfer.files);
      });
    }
    if (backupInput) {
      backupInput.addEventListener('change', async () => {
        if (backupInput.files.length) {
          await doImport(backupInput.files);
          backupInput.value = '';
        }
      });
    }
    document.querySelectorAll('#view-import [data-act]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const act = btn.getAttribute('data-act');
        if (act === 'backup') W.exportBackup();
        else if (act === 'backup-all') W.exportAllShops();
        else if (act === 'import-backup') { const b = document.getElementById('backup-input'); if (b) b.click(); }
        else if (act === 'clear') {
          const shopName = (W.shopManager.current() || {}).name || '当前店铺';
          if (!confirm('确定清空店铺「' + shopName + '」的所有数据吗？报表数据会全部删除，需要重新导入；分类、生命周期、毛利/退款等设置会保留。其他店铺不受影响。')) return;
          W.data = {
            dates: [], scenes: [], subjects: new Map(), plans: new Map(), units: new Map(),
            categories: W.data.categories || {}, kinds: W.data.kinds || ['未分类'],
            rows: [], files: [], attachments: [], starPlans: [],
            planTags: W.data.planTags || {},
            planTagKinds: W.data.planTagKinds || ['拉新计划', '收割计划', '人群纠偏计划'],
            linkPositions: W.data.linkPositions || {}, linkPositionKinds: W.data.linkPositionKinds || [],
            productStages: W.data.productStages || {}, productStageKinds: W.data.productStageKinds || ['新品', '潜力', '爆品', '清仓'],
            productRoi: W.data.productRoi || {},
            blockedPlans: W.data.blockedPlans || [],
            blockedUnits: W.data.blockedUnits || [],
            colConfigs: W.data.colConfigs || {},
            planOps: W.data.planOps || {},
            alertCfg: W.data.alertCfg || null,
            goalCfg: W.data.goalCfg || null,
            classRules: W.data.classRules || [],
            contentRows: [],
            kwRows: [], audRows: [], creRows: [], geoRows: [],
            biz: {}
          };
          W._importResults = null;
          await W.persist();
          W.updateSummary();
          W.setView('import');
          W.toast('已清空数据，请导入报表');
        }
      });
    });
    document.querySelectorAll('#view-import [data-fileclear]').forEach(btn => {
      btn.addEventListener('click', async e => {
        e.stopPropagation();
        const id = btn.getAttribute('data-fileclear');
        const f = (W.data.files || []).find(x => x.id === id);
        if (!f) return;
        const isMapping = (f.type || '报表') === '对照表';
        const isBiz = (f.type || '报表') === '生意参谋';
        const isRoi = f.type === '毛利率表';
        const isContent = f.type === '内容报表';
        const extraKey = { '内容报表': 'contentRows', '关键词报表': 'kwRows', '人群报表': 'audRows', '创意报表': 'creRows', '地域报表': 'geoRows' }[f.type];
        const bizCount = isBiz ? Object.values(W.data.biz || {}).filter(b => b && b.fid === id).length : 0;
        const rowCount = (isMapping || isBiz || isRoi) ? 0 : (extraKey ? (W.data[extraKey] || []).filter(r => r.fid === id).length : W.data.rows.filter(r => r.fid === id).length);
        const msg = isMapping
          ? '删除「' + f.name + '」这条导入记录，并回退它修改过的商品分类？\n（之后导入的分类修改不受影响）'
          : (isRoi
            ? '删除「' + f.name + '」这条导入记录，并回退它写入的商品毛利率/退款率？'
            : (isBiz
              ? '删除「' + f.name + '」的导入记录' + (bizCount ? '，并移除它导入的 ' + bizCount.toLocaleString('zh-CN') + ' 个商品数据？' : '？')
              : (rowCount
                ? '删除「' + f.name + '」的导入记录，并移除它导入的 ' + rowCount.toLocaleString('zh-CN') + ' 行数据？'
                : '删除「' + f.name + '」这条导入记录？（该记录没有可追踪的数据行）')));
        if (!confirm(msg)) return;
        const res = W.removeFileById(id);
        await W.persist();
        W.updateSummary();
        W.renderImport();
        if (!res) return;
        if (res.removedRows) W.toast('已清除：移除 ' + res.removedRows.toLocaleString('zh-CN') + ' 行数据');
        else if (res.bizRemoved) W.toast('已清除：移除 ' + res.bizRemoved.toLocaleString('zh-CN') + ' 个商品数据');
        else if (res.reverted) W.toast('已删除记录，回退 ' + res.reverted + ' 条商品设置');
        else W.toast(res.legacy ? '已删除导入记录（该记录没有可追踪的数据行）' : '已删除导入记录');
      });
    });
    const qApply = document.querySelector('#view-import [data-qact="applyrules"]');
    if (qApply) qApply.addEventListener('click', async () => {      const n = W.applyClassRules(true);
      if (n) {
        await W.persist();
        W.updateSummary();
        W.renderImport();
        W.toast('已按规则自动分类 ' + n + ' 个商品');
      } else {
        W.toast('没有可自动分类的商品');
      }
    });
    const igb = document.getElementById('importGuideBtn');
    if (igb) igb.addEventListener('click', openImportGuide);
  }

  /* ============ 商品分类 / 计划归属 ============ */
  W.ui.catSearch = '';
  W.ui.catFilter = '';
  W.ui.catTab = 'cats';
  W.ui.tagSearch = '';
  W.ui.catSort = { k: 'cost', dir: 'desc' };
  W.ui.stageSort = { k: 'cost', dir: 'desc' };
  W.ui.tagSort = { k: 'cost', dir: 'desc' };

  function catTabsHTML(tab) {
    return '<div class="cat-tabs">'
      + '<button class="cat-tab' + (tab === 'cats' ? ' active' : '') + '" data-cattab="cats">商品分类</button>'
      + '<button class="cat-tab' + (tab === 'stages' ? ' active' : '') + '" data-cattab="stages">生命周期</button>'
      + '<button class="cat-tab' + (tab === 'tags' ? ' active' : '') + '" data-cattab="tags">计划归属</button>'
      + '</div>';
  }

  W.renderCategories = function () { return W.withScroll(renderCategoriesImpl); };
  function renderCategoriesImpl() {
    const root = document.getElementById('view-categories');
    if (!root) return;
    if (W.ui.catTab === 'tags') renderTagManage(root);
    else if (W.ui.catTab === 'stages') renderStageManage(root);
    else renderCatList(root);
  }

  function renderStageManage(root) {
    const d = W.data;
    const spend = new Map();
    for (const r of d.rows) spend.set(r.sid, (spend.get(r.sid) || 0) + r.cost);
    let list = [...d.subjects.entries()].map(([sid, name]) => ({
      sid, name, kind: W.kindOf(sid), stage: W.stageOf(sid), cost: spend.get(sid) || 0
    }));
    const q = (W.ui.stageSearch || '').trim().toLowerCase();
    if (q) list = list.filter(it => (it.sid + ' ' + it.name + ' ' + it.kind + ' ' + it.stage).toLowerCase().includes(q));
    const cols = [
      { k: 'sid', t: '宝贝ID', cls: 'idcell', get: it => it.sid },
      { k: 'name', t: '商品名称', get: it => it.name || '' },
      { k: 'kind', t: '商品种类', get: it => it.kind },
      { k: 'stage', t: '生命周期', get: it => it.stage || '' },
      { k: 'cost', t: '总花费', num: 1, get: it => it.cost, fmt: W.fmtMoney }
    ];
    W.sortList(list, cols, W.ui.stageSort);
    const stageKinds = W.productStageKinds();
    const counts = {};
    for (const it of list) if (it.stage) counts[it.stage] = (counts[it.stage] || 0) + 1;
    const stageSummary = stageKinds.map(s =>
      '<span class="cat-pill static">' + esc(s) + ' ' + (counts[s] || 0) + '</span>').join('');

    root.innerHTML = '<div class="panel">'
      + '<div class="panel-head"><div class="panel-title">商品生命周期 <span class="hint">按商品标记新品/潜力/爆品/清仓，用于分层分析；自动保存</span></div>'
      + '<div class="panel-actions"><div class="search">'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>'
      + '<input id="stage-search" placeholder="搜索宝贝ID / 名称 / 种类 / 阶段" value="' + esc(W.ui.stageSearch || '') + '">'
      + '</div></div></div>'
      + catTabsHTML('stages')
      + '<div class="cat-summary"><span class="hint-line">阶段分布：</span>' + stageSummary + '</div>'
      + '<div class="table-wrap"><table class="data' + (W.tblHasWidths('cats:stages') ? ' fixed' : '') + '" data-wscope="cats:stages"><thead><tr>'
      + W.tblHeadHTML(cols, { sortKey: W.ui.stageSort.k, sortDir: W.ui.stageSort.dir, widths: W.colWidths('cats:stages') })
      + '</tr></thead><tbody>'
      + (list.length ? list.map(it =>
        '<tr><td class="idcell">' + esc(it.sid) + pageCopyBtn(it.sid, '宝贝ID') + '</td>'
        + '<td><span class="cell-ellipsis" title="' + esc(it.name) + '">' + esc(it.name || '—') + '</span></td>'
        + '<td>' + esc(it.kind) + '</td>'
        + '<td><select class="kind-select stage-select' + (it.stage ? ' has' : '') + '" data-stage-sid="' + esc(it.sid) + '">'
        + stageOptionList(stageKinds, it.stage) + '</select></td>'
        + '<td class="num">' + W.fmtMoney(it.cost) + '</td></tr>'
      ).join('') : '<tr><td colspan="' + cols.length + '"><div class="empty">没有匹配的商品</div></td></tr>')
      + '</tbody></table></div></div>';
    bindStageManage(root);
  }

  function stageOptionList(kinds, cur) {
    return '<option value="">未设置</option>'
      + [...new Set([...kinds, ...(cur ? [cur] : [])])].map(k =>
        '<option value="' + esc(k) + '"' + (k === cur ? ' selected' : '') + '>' + esc(k) + '</option>').join('');
  }

  function bindStageManage(root) {
    bindCatTabs();
    const search = root.querySelector('#stage-search');
    if (search) bindRealtimeSearch(search, () => { W.ui.stageSearch = search.value; W.renderCategories(); });
    root.querySelectorAll('select[data-stage-sid]').forEach(sel => {
      sel.addEventListener('change', () => {
        W.setProductStage(sel.getAttribute('data-stage-sid'), sel.value);
        W.renderCategories();
      });
    });
    W.bindSortClicks(root, 'data-sort', W.ui.stageSort, () => W.renderCategories());
    W.tblBindAll(root, () => W.renderCategories());
  }

  function linkOptionList(kinds, cur) {
    const all = [...new Set([...kinds, ...(cur ? [cur] : [])])];
    return '<option value="">未设置</option>'
      + all.map(k => '<option value="' + esc(k) + '"' + (k === cur ? ' selected' : '') + '>' + esc(k) + '</option>').join('');
  }

  function renderCatList(root) {
    const d = W.data;
    const spend = new Map();
    for (const r of d.rows) spend.set(r.sid, (spend.get(r.sid) || 0) + r.cost);
    let list = [...d.subjects.entries()].map(([sid, name]) => ({
      sid, name, kind: W.kindOf(sid), cost: spend.get(sid) || 0, link: W.linkPositionOf(sid)
    }));
    const counts = {};
    for (const it of list) counts[it.kind] = (counts[it.kind] || 0) + 1;
    const kinds = [...new Set([...d.kinds, ...Object.keys(counts)])].sort((a, b) => (counts[b] || 0) - (counts[a] || 0));

    const q = W.ui.catSearch.trim().toLowerCase();
    if (q) list = list.filter(it => (it.sid + ' ' + it.name + ' ' + it.kind + ' ' + it.link).toLowerCase().includes(q));
    if (W.ui.catFilter) list = list.filter(it => it.kind === W.ui.catFilter);
    const cols = [
      { k: 'sid', t: '宝贝ID', cls: 'idcell', get: it => it.sid },
      { k: 'name', t: '商品名称', get: it => it.name || '' },
      { k: 'kind', t: '商品种类', get: it => it.kind },
      { k: 'link', t: '链接定位', get: it => it.link || '' },
      { k: 'margin', t: '毛利率%', num: 1, get: it => { const rc = W.roiOfSid(it.sid); return rc.custom ? rc.margin : W.roiCfg.margin; } },
      { k: 'refund', t: '退款率%', num: 1, get: it => { const rc = W.roiOfSid(it.sid); return rc.custom ? rc.refund : W.roiCfg.refund; } },
      { k: 'cost', t: '总花费', num: 1, get: it => it.cost }
    ];
    W.sortList(list, cols, W.ui.catSort);

    const unclassified = [...d.subjects.keys()].filter(sid => !d.categories[sid]).length;
    const posKinds = W.linkPositionKinds();
    const posCounts = {};
    for (const it of list) {
      const p = W.linkPositionOf(it.sid);
      if (p) posCounts[p] = (posCounts[p] || 0) + 1;
    }
    const rules = W.classRules();
    const previewCnt = rules.length ? W.applyClassRules(true, true) : 0;
    const ruleHTML = '<div class="cat-rules">'
      + '<div class="rule-head"><b>自动分类规则</b>'
      + '<span class="hint-line">商品名称包含关键词 → 自动归入该种类（导入新报表时自动应用，只处理未分类商品）</span>'
      + '<span class="grow"></span>'
      + (rules.length ? '<button class="mini-btn" id="ruleApply"' + (previewCnt ? '' : ' disabled') + '>应用规则（可命中 ' + previewCnt + ' 个未分类）</button>' : '')
      + '<button class="mini-btn" id="ruleAdd">＋ 添加规则</button>'
      + '<button class="mini-btn" id="roiImportBtn" title="Excel/CSV：主体ID(宝贝ID) + 毛利率% + 退款率%">批量导入毛利率/退款率</button>'
      + '<input type="file" id="roiImportInput" accept=".xlsx,.xls,.csv" class="hidden">'
      + '</div>'
      + (rules.length
        ? '<div class="rule-list">' + rules.map((r, i) =>
          '<span class="rule-chip">名称含「' + esc(r.kw) + '」→ <b>' + esc(r.kind) + '</b>'
          + '<span class="kind-del" data-delrule="' + i + '" title="删除该规则">×</span></span>').join('') + '</div>'
        : '<div class="rule-list"><span class="hint-line">还没有规则。例如：关键词「衣柜」→ 种类「百叶衣柜」，之后导入带该关键词的新商品会自动归类。</span></div>')
      + '</div>';

    root.innerHTML =
      '<div class="panel">'
      + '<div class="panel-head">'
      + '<div class="panel-title">商品分类 <span class="hint">' + d.subjects.size + ' 个商品，其中 ' + unclassified + ' 个未分类；下拉即可修改，自动保存</span></div>'
      + '<div class="panel-actions"><div class="search">'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>'
      + '<input id="cat-search" placeholder="搜索宝贝ID / 商品名称 / 种类 / 定位" value="' + esc(W.ui.catSearch) + '">'
      + '</div></div></div>'
      + catTabsHTML('cats')
      + '<div class="cat-summary">'
      + '<button class="cat-pill' + (W.ui.catFilter === '' ? ' active' : '') + '" data-catfilter="">全部 ' + list.length + '</button>'
      + kinds.map(k => '<button class="cat-pill' + (W.ui.catFilter === k ? ' active' : '') + '" data-catfilter="' + esc(k) + '">' + esc(k) + ' ' + (counts[k] || 0)
        + (k !== '未分类' ? '<span class="kind-del" data-delkind="' + esc(k) + '" title="删除该种类">×</span>' : '') + '</button>').join('')
      + '</div>'
      + (posKinds.length
        ? '<div class="cat-summary cat-summary-sub"><span class="hint-line">链接定位：</span>'
          + posKinds.map(p => '<span class="cat-pill static">' + esc(p) + ' ' + (posCounts[p] || 0)
            + '<span class="kind-del" data-delpos="' + esc(p) + '" title="删除该定位">×</span></span>').join('')
          + '</div>'
        : '')
      + ruleHTML
      + '<div class="profit-edit-hint hint-line">毛利率 / 退款率按商品单独设置（留空则沿用全局口径 ' + (W.roiCfg.margin * 100).toFixed(0) + '% / ' + (W.roiCfg.refund * 100).toFixed(0) + '%），改完自动保存，真实投产比按各商品加权重算。</div>'
      + '<div class="table-wrap"><table class="data' + (W.tblHasWidths('cats:list') ? ' fixed' : '') + '" data-wscope="cats:list"><thead><tr>'
      + W.tblHeadHTML(cols, { sortKey: W.ui.catSort.k, sortDir: W.ui.catSort.dir, widths: W.colWidths('cats:list') })
      + '</tr></thead><tbody>'
      + (list.length ? list.map(it => {
        const roi = W.roiOfSid(it.sid);
        const mv = roi.custom ? (roi.margin * 100).toFixed(1).replace(/\.0$/, '') : '';
        const rv = roi.custom ? (roi.refund * 100).toFixed(1).replace(/\.0$/, '') : '';
        return '<tr><td class="idcell">' + esc(it.sid) + pageCopyBtn(it.sid, '宝贝ID') + '</td>'
          + '<td><span class="cell-ellipsis" title="' + esc(it.name) + '">' + esc(it.name || '—') + '</span></td>'
          + '<td><select class="kind-select' + (!d.categories[it.sid] ? ' uncat' : '') + '" data-sid="' + esc(it.sid) + '">'
          + optionList(kinds, it.kind) + '<option value="__new__">＋ 新建种类…</option></select></td>'
          + '<td><select class="kind-select link-select' + (it.link ? ' has' : '') + '" data-linkpos-sid="' + esc(it.sid) + '">'
          + linkOptionList(posKinds, it.link) + '<option value="__new__">＋ 新建定位…</option></select></td>'
          + '<td class="num"><input class="roi-cell" type="number" min="0" max="100" step="0.5" data-roi-margin="' + esc(it.sid) + '" value="' + esc(mv) + '" placeholder="' + (W.roiCfg.margin * 100).toFixed(0) + '" title="该商品毛利率%，留空用全局默认"></td>'
          + '<td class="num"><input class="roi-cell" type="number" min="0" max="100" step="0.5" data-roi-refund="' + esc(it.sid) + '" value="' + esc(rv) + '" placeholder="' + (W.roiCfg.refund * 100).toFixed(0) + '" title="该商品退款率%，留空用全局默认"></td>'
          + '<td class="num">' + W.fmtMoney(it.cost) + '</td></tr>';
      }).join('') : '<tr><td colspan="' + cols.length + '"><div class="empty">没有匹配的商品</div></td></tr>')
      + '</tbody></table></div></div>';

    bindCatList();
  }

  function optionList(kinds, cur) {
    const all = [...new Set([...kinds, cur, '未分类'])];
    return all.map(k => '<option value="' + esc(k) + '"' + (k === cur ? ' selected' : '') + '>' + esc(k) + '</option>').join('');
  }

  function bindCatTabs() {
    document.querySelectorAll('#view-categories [data-cattab]').forEach(b => {
      b.addEventListener('click', () => {
        W.ui.catTab = b.getAttribute('data-cattab');
        W.renderCategories();
      });
    });
  }

  function bindCatList() {
    bindCatTabs();
    const saveRoiPair = () => {
      // margin 与 refund 两条输入各自触发，需合并读取同一商品的两个值
      const inputs = document.querySelectorAll('#view-categories input.roi-cell');
      const pairs = {};
      inputs.forEach(inp => {
        const sid = inp.getAttribute('data-roi-margin') || inp.getAttribute('data-roi-refund');
        if (!sid) return;
        if (!pairs[sid]) pairs[sid] = { margin: NaN, refund: NaN };
        const v = inp.value === '' ? NaN : parseFloat(inp.value);
        if (inp.hasAttribute('data-roi-margin')) pairs[sid].margin = v;
        if (inp.hasAttribute('data-roi-refund')) pairs[sid].refund = v;
      });
      Object.keys(pairs).forEach(sid => W.setProductRoi(sid, pairs[sid].margin, pairs[sid].refund));
      refreshAfterMetricChange();
    };
    document.querySelectorAll('#view-categories input.roi-cell').forEach(inp => {
      inp.addEventListener('change', saveRoiPair);
    });
    const search = document.getElementById('cat-search');
    bindRealtimeSearch(search, () => {
      const el = document.getElementById('cat-search');
      W.ui.catSearch = el ? el.value : '';
      W.renderCategories();
      const nel = document.getElementById('cat-search');
      if (nel) { nel.focus(); nel.setSelectionRange(nel.value.length, nel.value.length); }
    });
    document.querySelectorAll('#view-categories [data-catfilter]').forEach(b => {
      b.addEventListener('click', () => {
        W.ui.catFilter = b.getAttribute('data-catfilter');
        W.renderCategories();
      });
    });
    document.querySelectorAll('#view-categories [data-delkind]').forEach(x => {
      x.addEventListener('click', async e => {
        e.stopPropagation();
        const k = x.getAttribute('data-delkind');
        if (!confirm('删除商品种类「' + k + '」？该种类下的商品会变为未分类。')) return;
        for (const sid of Object.keys(W.data.categories)) {
          if (W.data.categories[sid] === k) delete W.data.categories[sid];
        }
        W.data.kinds = W.data.kinds.filter(v => v !== k);
        if (W.ui.catFilter === k) W.ui.catFilter = '';
        await W.persist();
        W.updateSummary();
        W.renderCategories();
        W.toast('已删除种类「' + k + '」');
      });
    });
    document.querySelectorAll('#view-categories [data-delpos]').forEach(x => {
      x.addEventListener('click', async e => {
        e.stopPropagation();
        const p = x.getAttribute('data-delpos');
        if (!confirm('删除链接定位「' + p + '」？使用该定位的商品会变为未设置。')) return;
        W.data.linkPositionKinds = W.linkPositionKinds().filter(v => v !== p);
        const lp = W.data.linkPositions || {};
        for (const sid of Object.keys(lp)) if (lp[sid] === p) delete lp[sid];
        await W.persist();
        W.renderCategories();
        W.toast('已删除定位「' + p + '」');
      });
    });
    document.querySelectorAll('#view-categories select[data-sid]').forEach(sel => {
      sel.addEventListener('change', async () => {
        const sid = sel.getAttribute('data-sid');
        let v = sel.value;
        if (v === '__new__') {
          const name = (prompt('请输入新的商品种类名称（例如：阳台柜）') || '').trim();
          if (!name) { W.renderCategories(); return; }
          v = name;
        }
        W.data.categories[sid] = v;
        if (!W.data.kinds.includes(v)) W.data.kinds.push(v);
        await W.persist();
        W.updateSummary();
        W.toast('已归入「' + v + '」');
        W.renderCategories();
      });
    });
    document.querySelectorAll('#view-categories select[data-linkpos-sid]').forEach(sel => {
      sel.addEventListener('change', async () => {
        const sid = sel.getAttribute('data-linkpos-sid');
        let v = sel.value;
        if (v === '__new__') {
          const name = (prompt('请输入新的链接定位名称（例如：车位柜主链接）') || '').trim();
          if (!name) { W.renderCategories(); return; }
          v = name;
          const kinds = W.linkPositionKinds();
          if (!kinds.includes(v)) kinds.push(v);
        }
        W.setLinkPosition(sid, v);
        await W.persist();
        W.toast(v ? ('已设置定位「' + v + '」') : '已清除定位');
        W.renderCategories();
      });
    });
    const ruleAdd = document.getElementById('ruleAdd');
    if (ruleAdd) ruleAdd.addEventListener('click', async () => {
      const kw = (prompt('关键词：商品名称包含它就自动归类（例如：衣柜）') || '').trim();
      if (!kw) return;
      const kindsHint = [...new Set([...W.data.kinds, ...W.classRules().map(r => r.kind)])].filter(k => k && k !== '未分类').join('、');
      const kind = (prompt('归入哪个商品种类？（已有：' + (kindsHint || '暂无，可直接输入新种类名') + '）') || '').trim();
      if (!kind) return;
      const rules = W.classRules();
      rules.push({ kw, kind });
      const n = W.applyClassRules(true);
      await W.persist();
      W.updateSummary();
      W.renderCategories();
      W.toast('已添加规则「' + kw + ' → ' + kind + '」' + (n ? '，自动分类 ' + n + ' 个商品' : ''));
    });
    document.querySelectorAll('#view-categories [data-delrule]').forEach(x => {
      x.addEventListener('click', async e => {
        e.stopPropagation();
        const i = +x.getAttribute('data-delrule');
        const rules = W.classRules();
        const r = rules[i];
        if (!r) return;
        rules.splice(i, 1);
        await W.persist();
        W.renderCategories();
        W.toast('已删除规则「' + r.kw + '」');
      });
    });
    const ruleApply = document.getElementById('ruleApply');
    if (ruleApply) ruleApply.addEventListener('click', async () => {
      const n = W.applyClassRules(true);
      await W.persist();
      W.updateSummary();
      W.renderCategories();
      W.toast(n ? ('已按规则自动分类 ' + n + ' 个商品') : '没有命中未分类商品');
    });
    const roiBtn = document.getElementById('roiImportBtn');
    const roiInput = document.getElementById('roiImportInput');
    if (roiBtn && roiInput) {
      roiBtn.addEventListener('click', () => roiInput.click());
      roiInput.addEventListener('change', async () => {
        const f = roiInput.files && roiInput.files[0];
        roiInput.value = '';
        if (!f) return;
        try {
          const r = await W.handleFile(f);
          if (r.type !== 'roi') {
            W.toast('这个文件不是毛利率表（需要 主体ID/宝贝ID 列 + 毛利率% / 退款率% 列）');
            return;
          }
          await W.persist();
          W.updateSummary();
          W.renderCategories();
          W.toast('毛利率表：更新 ' + r.result.updated + ' 个商品' + (r.result.skipped ? '，跳过 ' + r.result.skipped + ' 行' : ''));
        } catch (err) {
          W.toast('导入失败：' + (err.message || err));
        }
      });
    }
    W.bindSortClicks(document.getElementById('view-categories'), 'data-sort', W.ui.catSort, () => W.renderCategories());
    W.tblBindAll(document.getElementById('view-categories'), () => W.renderCategories());
  }

  /* ---------- 计划归属管理 ---------- */
  function renderTagManage(root) {
    const d = W.data;
    const kinds = W.planTagKinds();
    const spend = new Map();
    const scene = new Map();
    for (const r of d.rows) {
      if (!r.pid) continue;
      spend.set(r.pid, (spend.get(r.pid) || 0) + r.cost);
      if (!scene.has(r.pid)) scene.set(r.pid, r.scene);
    }
    let list = [...d.plans.entries()].map(([pid, name]) => ({
      pid, name: name || '—', scene: scene.get(pid) || '—', tag: W.planTagOf(pid), cost: spend.get(pid) || 0
    }));
    const counts = {};
    for (const x of list) {
      const t = x.tag || '未标记';
      counts[t] = (counts[t] || 0) + 1;
    }
    const q = (W.ui.tagSearch || '').trim().toLowerCase();
    if (q) list = list.filter(x => (x.pid + ' ' + x.name + ' ' + x.scene + ' ' + x.tag).toLowerCase().includes(q));
    const cols = [
      { k: 'pid', t: '计划ID', cls: 'idcell', get: x => x.pid },
      { k: 'name', t: '计划名字', get: x => x.name },
      { k: 'scene', t: '场景', get: x => x.scene },
      { k: 'tag', t: '计划归属', get: x => x.tag || '' },
      { k: 'cost', t: '总花费', num: 1, get: x => x.cost, fmt: W.fmtMoney }
    ];
    W.sortList(list, cols, W.ui.tagSort);

    root.innerHTML =
      '<div class="panel">'
      + '<div class="panel-head">'
      + '<div class="panel-title">计划归属 <span class="hint">' + d.plans.size + ' 个计划 · 归属以计划ID为参照</span></div>'
      + '<div class="panel-actions">'
      + '<div class="search">'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>'
      + '<input id="tag-search" placeholder="搜索计划ID / 计划名字 / 场景 / 归属" value="' + esc(W.ui.tagSearch) + '">'
      + '</div>'
      + '<button class="btn sm primary" id="tag-new">＋ 新建归属</button>'
      + '</div></div>'
      + catTabsHTML('tags')
      + '<div class="tag-manage"><span class="hint-line">归属类型（点 × 删除，删除后相关计划变为未标记）：</span>'
      + (kinds.length
        ? kinds.map(k => '<span class="tag-manage-chip">' + esc(k) + ' <b>' + (counts[k] || 0) + '</b>'
          + '<span class="kind-del" data-deltag="' + esc(k) + '" title="删除该归属类型">×</span></span>').join('')
        : '<span class="hint-line">暂无</span>')
      + '</div>'
      + '<div class="table-wrap"><table class="data' + (W.tblHasWidths('cats:tags') ? ' fixed' : '') + '" data-wscope="cats:tags"><thead><tr>'
      + W.tblHeadHTML(cols, { sortKey: W.ui.tagSort.k, sortDir: W.ui.tagSort.dir, widths: W.colWidths('cats:tags') })
      + '</tr></thead><tbody>'
      + (list.length ? list.map(x =>
        '<tr><td class="idcell">' + esc(x.pid) + pageCopyBtn(x.pid, '计划ID') + '</td>'
        + '<td><span class="cell-ellipsis" title="' + esc(x.name) + '">' + esc(x.name) + '</span></td>'
        + '<td>' + esc(x.scene) + '</td>'
        + '<td><select class="tag-select' + (x.tag ? ' has' : '') + '" data-tagplan="' + esc(x.pid) + '">'
        + '<option value="">未标记</option>'
        + kinds.map(k => '<option value="' + esc(k) + '"' + (x.tag === k ? ' selected' : '') + '>' + esc(k) + '</option>').join('')
        + '<option value="__new__">＋ 新建归属…</option></select></td>'
        + '<td class="num">' + W.fmtMoney(x.cost) + '</td></tr>'
      ).join('') : '<tr><td colspan="' + cols.length + '"><div class="empty">没有匹配的计划</div></td></tr>')
      + '</tbody></table></div></div>';

    bindTagManage();
  }

  function bindTagManage() {
    bindCatTabs();
    const search = document.getElementById('tag-search');
    bindRealtimeSearch(search, () => {
      const el = document.getElementById('tag-search');
      W.ui.tagSearch = el ? el.value : '';
      W.renderCategories();
      const nel = document.getElementById('tag-search');
      if (nel) { nel.focus(); nel.setSelectionRange(nel.value.length, nel.value.length); }
    });
    const addTag = async name => {
      name = (name || '').trim();
      if (!name) return;
      const kinds = W.planTagKinds();
      if (!kinds.includes(name)) kinds.push(name);
      await W.persist();
      W.renderCategories();
      W.toast('已新增归属「' + name + '」');
    };
    const nb = document.getElementById('tag-new');
    if (nb) nb.addEventListener('click', () => {
      const name = prompt('新建计划归属名称（例如：全站计划）');
      if (name) addTag(name);
    });
    document.querySelectorAll('#view-categories [data-deltag]').forEach(x => {
      x.addEventListener('click', async e => {
        e.stopPropagation();
        const t = x.getAttribute('data-deltag');
        if (!confirm('删除归属类型「' + t + '」？相关计划会变为未标记。')) return;
        W.data.planTagKinds = W.planTagKinds().filter(v => v !== t);
        const tags = W.data.planTags || {};
        for (const pid of Object.keys(tags)) if (tags[pid] === t) delete tags[pid];
        await W.persist();
        W.renderCategories();
        W.toast('已删除归属「' + t + '」');
      });
    });
    document.querySelectorAll('#view-categories select[data-tagplan]').forEach(sel => {
      sel.addEventListener('change', async () => {
        const pid = sel.getAttribute('data-tagplan');
        let v = sel.value;
        if (v === '__new__') {
          const name = (prompt('新建计划归属名称（例如：全站计划）') || '').trim();
          if (!name) { W.renderCategories(); return; }
          v = name;
          const kinds = W.planTagKinds();
          if (!kinds.includes(v)) kinds.push(v);
        }
        if (!W.data.planTags) W.data.planTags = {};
        if (v) W.data.planTags[pid] = v;
        else delete W.data.planTags[pid];
        await W.persist();
        W.renderCategories();
        W.toast(v ? ('已归入「' + v + '」') : '已设为未标记');
      });
    });
    W.bindSortClicks(document.getElementById('view-categories'), 'data-sort', W.ui.tagSort, () => W.renderCategories());
    W.tblBindAll(document.getElementById('view-categories'), () => W.renderCategories());
  }

  /* ============ 重点关注 / 异常预警 ============ */
  W.ui.focusSearch = '';
  W.ui.focusTab = 'stars';
  W.ui.focusDateMode = 'd7';
  W.ui.focusFrom = null;
  W.ui.focusTo = null;
  W.ui.focusCustomOpen = false;
  W.ui.focusSort = { k: 'cost', dir: 'desc' };
  W.ui.focusColWidths = {};
  W.ui.alertSearch = '';
  W.ui.alertSort = { k: 'cost', dir: 'desc' };
  W.ui.blockedSearch = '';
  W.ui.blockedSort = { k: 'cost', dir: 'desc' };
  W.ui.blockedUnitSort = { k: 'cost', dir: 'desc' };
  W.ui.opsSearch = '';
  W.ui.opsSort = { k: 'cost', dir: 'desc' };
  W.ui.budgetSearch = '';
  W.ui.budgetSort = { k: 'cost', dir: 'desc' };
  W.ui.goalSort = { targets: { k: '', dir: 'desc' }, progress: { k: '', dir: 'desc' }, events: { k: '', dir: 'desc' } };

  const STAR_SVG2 = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.4l-5.8 3 1.1-6.4L2.6 9.4l6.5-.9z"/></svg>';
  const ARROW_L = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
  const ARROW_R = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg>';

  function focusInitRange() {
    if (W.ui.focusFrom === null && W.data.dates.length) {
      const r = W.presetRange('d7');
      W.ui.focusFrom = r[0];
      W.ui.focusTo = r[1];
      W.ui.focusDateMode = 'd7';
    }
  }

  function focusQuickHTML() {
    const ds = W.data.dates;
    const from = W.ui.focusFrom, to = W.ui.focusTo, mode = W.ui.focusDateMode;
    const presets = [['d7', '近7天'], ['d15', '近15天'], ['d30', '近30天'], ['day', '日'], ['week', '周'], ['custom', '自定义']];
    const active = W.ui.focusCustomOpen ? 'custom' : mode;
    const chips = presets.map(p =>
      '<button class="chip' + (active === p[0] ? ' active' : '') + '" data-fpreset="' + p[0] + '">' + p[1] + '</button>'
    ).join('');
    const rangeText = from ? '统计区间：<b>' + esc(W.rangeLabel(from, to)) + '</b>' : '统计区间：<b>全部日期</b>';
    const isWeek = mode === 'week';
    const idx = mode === 'day' ? ds.indexOf(from) : -1;
    let canPrev = idx > 0;
    let canNext = idx >= 0 && idx < ds.length - 1;
    if (isWeek) {
      canPrev = W.canShiftWeek(from, -1);
      canNext = W.canShiftWeek(from, 1);
    }
    const arrows = '<span class="quick-arrows">'
      + '<button class="quick-arrow" data-fshift="-1" title="' + (isWeek ? '前一周' : '前一天') + '"' + (canPrev ? '' : ' disabled') + '>' + ARROW_L + '</button>'
      + '<button class="quick-arrow" data-fshift="1" title="' + (isWeek ? '后一周' : '后一天') + '"' + (canNext ? '' : ' disabled') + '>' + ARROW_R + '</button>'
      + '</span>';
    const open = W.ui.focusCustomOpen || mode === 'custom';
    const fromVal = from || (ds[0] || '');
    const toVal = to || (ds[ds.length - 1] || '');
    return '<div class="date-quick">'
      + '<span class="hint-line">' + rangeText + '</span>'
      + '<span class="quick-chips">' + chips + arrows + (W.periodChgBtnHTML ? W.periodChgBtnHTML() : '') + '</span>'
      + (open
        ? '<span class="quick-custom">'
          + '<input type="date" id="focus-quick-from" min="' + (ds[0] || '') + '" max="' + (ds[ds.length - 1] || '') + '" value="' + fromVal + '">'
          + '<span class="hint-line">至</span>'
          + '<input type="date" id="focus-quick-to" min="' + (ds[0] || '') + '" max="' + (ds[ds.length - 1] || '') + '" value="' + toVal + '">'
          + '<button class="btn sm primary" data-fapply>应用</button>'
          + '</span>'
        : '')
      + '</div>';
  }

  function focusAgg(onlySubject, range) {
    const from = range ? range.from : W.ui.focusFrom;
    const to = range ? range.to : W.ui.focusTo;
    const map = new Map();
    for (const r of W.data.rows) {
      if (!r.pid) continue;
      if (onlySubject && !r.sid) continue;
      if (W.isRowBlocked && W.isRowBlocked(r)) continue;
      if (from && (r.d < from || r.d > to)) continue;
      let o = map.get(r.pid);
      if (!o) {
        o = { pid: r.pid, pname: '', scene: '', units: new Set(), sums: W.blankSums() };
        map.set(r.pid, o);
      }
      W.addToSums(o.sums, r);
      if (!o.pname) o.pname = r.pname || '';
      if (!o.scene) o.scene = r.scene || '';
      if (r.uid) o.units.add(r.uid);
    }
    return map;
  }

  function focusCols() {
    const mv = (x, k) => x.m ? x.m[k] : NaN;
    return [
      { k: 'pid', t: '计划ID', cls: 'idcell', copy: 1, get: x => x.pid },
      { k: 'pname', t: '计划名字', get: x => x.pname, ell: 1 },
      { k: 'scene', t: '场景', get: x => x.scene },
      { k: 'units', t: '单元ID', cls: 'idcell', get: x => x.units && x.units.size ? [...x.units].join(', ') : '（无）', ell: 1 },
      { k: 'cost', t: '花费', num: 1, get: x => mv(x, 'cost'), fmt: W.fmtMoney },
      { k: 'ctr', t: '点击率', num: 1, get: x => mv(x, 'ctr'), fmt: W.fmtPct },
      { k: 'carts', t: '总购物车数', num: 1, get: x => mv(x, 'carts'), fmt: W.fmtInt },
      { k: 'cartCost', t: '加购成本', num: 1, get: x => mv(x, 'cartCost'), fmt: W.fmtMoney },
      { k: 'cons', t: '旺旺咨询量', num: 1, get: x => mv(x, 'cons'), fmt: W.fmtInt },
      { k: 'consultCost', t: '咨询成本', num: 1, get: x => mv(x, 'consultCost'), fmt: W.fmtMoney },
      { k: 'roi', t: '投入产出比', num: 1, get: x => mv(x, 'roi'), fmt: W.fmtRatio },
      { k: 'profitRoi', t: '真实投产比*', num: 1, get: x => mv(x, 'profitRoi'), fmt: W.fmtRatio },
      { k: 'breakevenRoi', t: '保本投产比*', num: 1, get: x => mv(x, 'breakevenRoi'), fmt: W.fmtRatio },
      { k: 'dealAmt', t: '总成交金额', num: 1, get: x => mv(x, 'dealAmt'), fmt: W.fmtMoney },
      { k: 'dealCost', t: '总成交成本', num: 1, get: x => mv(x, 'dealCost'), fmt: W.fmtMoney },
      { k: 'cvr', t: '点击转化率', num: 1, get: x => mv(x, 'cvr'), fmt: W.fmtPct },
      { k: 'ops', t: '优化操作', cls: 'opscell', minW: 110, get: x => W.planOpOf(W.opKeyOf(x.pid, x.units)), html: x => W.opsInputHTML(W.opKeyOf(x.pid, x.units), false) }
    ];
  }

  function focusSortList(list, cols, state) {
    return W.sortList(list, cols, state, 'cost');
  }

  function focusHeadHTML(cols, state, tab, sortAttr) {
    tab = tab || W.ui.focusTab || 'stars';
    return W.tblHeadHTML(cols, {
      sortKey: state.k, sortDir: state.dir, widths: W.colWidths('focus:' + tab), sortAttr: sortAttr || 'data-fsort'
    });
  }
  function focusHasWidths(tab) {
    return W.tblHasWidths('focus:' + tab);
  }

  function focusStarCol() {
    return { k: '__fstar', t: '', cls: 'starcell', minW: 40, get: x => (x && x.pid && W.isStarred(x.pid) ? 1 : 0), html: x => focusStarBtn(x) };
  }
  function focusBlockCol() {
    return { k: '__fblock', t: '屏蔽', cls: 'actcell', minW: 56, get: x => (x && x.pid && W.isBlocked(x.pid) ? 1 : 0), html: x => focusBlockBtn(x) };
  }
  function focusUnblockCol() {
    return { k: '__bact', t: '操作', cls: 'actcell', minW: 70, get: x => (x && x.pid && W.isBlocked(x.pid) ? 1 : 0), html: x => focusUnblockBtn(x) };
  }

  function focusStarBtn(x) {
    if (!x || !x.pid) return '';
    const on = W.isStarred(x.pid);
    return '<button class="star-btn' + (on ? ' on' : '') + '" data-fstar="' + esc(x.pid) + '" data-scene="' + esc(x.scene === '—' ? '' : (x.scene || '')) + '" data-pname="' + esc(x.pname === '—' ? '' : (x.pname || '')) + '" title="' + (on ? '取消重点关注' : '加入重点关注') + '">' + STAR_SVG2 + '</button>';
  }

  function focusRowCells(cols, x, withCopy) {
    return cols.map(c => {
      if (c.html) return '<td class="' + (c.num ? 'num ' : '') + (c.cls || '') + '">' + c.html(x) + '</td>';
      const v = c.get(x);
      let inner = c.num ? (c.fmt || W.fmtInt)(v) : esc(v == null ? '' : v);
      if (c.ell) inner = '<span class="cell-ellipsis" title="' + esc(v == null ? '' : v) + '">' + esc(v == null ? '' : v) + '</span>';
      if (withCopy && c.copy && v) inner += pageCopyBtn(v, c.copyLabel || '计划ID');
      return '<td class="' + (c.num ? 'num' : '') + (c.cls ? ' ' + c.cls : '') + '">' + inner + '</td>';
    }).join('');
  }

  function focusBlockBtn(x) {
    if (!x || !x.pid) return '';
    return '<button class="mini-btn block-btn" data-blockpid="' + esc(x.pid) + '" data-scene="' + esc(x.scene === '—' ? '' : (x.scene || '')) + '" data-pname="' + esc(x.pname === '—' ? '' : (x.pname || '')) + '" title="屏蔽后不在重点关注、异常预警显示，可在关停计划页恢复">屏蔽</button>';
  }

  function focusUnblockBtn(x) {
    if (!x || !x.pid) return '';
    return '<button class="mini-btn block-btn" data-blockpid="' + esc(x.pid) + '" data-scene="' + esc(x.scene === '—' ? '' : (x.scene || '')) + '" data-pname="' + esc(x.pname === '—' ? '' : (x.pname || '')) + '" title="取消屏蔽后恢复显示">取消屏蔽</button>';
  }

  function visibleStarList() {
    return W.starList().filter(st => st && !W.isBlocked(st.pid));
  }

  // 重点关注：按「计划ID + 单元ID + 宝贝ID」细分汇总
  function focusUnitAgg(range) {
    const from = range ? range.from : W.ui.focusFrom;
    const to = range ? range.to : W.ui.focusTo;
    const map = new Map();
    for (const r of W.data.rows) {
      if (!r.pid) continue;
      if (W.isRowBlocked && W.isRowBlocked(r)) continue;
      if (from && (r.d < from || r.d > to)) continue;
      const uid = r.uid || '', sid = r.sid || '';
      const k = r.pid + '|' + uid + '|' + sid;
      let o = map.get(k);
      if (!o) {
        o = { pid: r.pid, uid, sid, pname: r.pname || '', scene: r.scene || '', un: r.un || '', sums: W.blankSums() };
        map.set(k, o);
      }
      W.addToSums(o.sums, r);
      if (!o.pname) o.pname = r.pname || '';
      if (!o.scene) o.scene = r.scene || '';
      if (!o.un && r.un) o.un = r.un;
    }
    for (const o of map.values()) o.m = W.metrics(o.sums);
    return map;
  }

  function starsTableHTML() {
    const stars = visibleStarList();
    const agg = focusUnitAgg();
    let list = [];
    for (const st of stars) {
      let combos = W.planCombos ? W.planCombos(st.pid) : [];
      if (!combos.length) combos = [{ uid: '', sid: '', pname: st.pname || '', un: '', scene: st.scene || '' }];
      // 有花费的单元 / 宝贝排在前面，便于一眼看到主力
      combos = combos.slice().sort((a, b) => {
        const ka = st.pid + '|' + (a.uid || '') + '|' + (a.sid || '');
        const kb = st.pid + '|' + (b.uid || '') + '|' + (b.sid || '');
        const oa = agg.get(ka), ob = agg.get(kb);
        return ((ob ? ob.sums.cost : 0) || 0) - ((oa ? oa.sums.cost : 0) || 0);
      });
      for (const c of combos) {
        const k = st.pid + '|' + (c.uid || '') + '|' + (c.sid || '');
        const o = agg.get(k);
        list.push({
          pid: st.pid,
          pname: (o && o.pname) || c.pname || st.pname || '—',
          scene: (o && o.scene) || c.scene || st.scene || '—',
          sid: c.sid || '',
          uid: c.uid || '',
          un: (o && o.un) || c.un || '',
          units: c.uid ? new Set([c.uid]) : new Set(),
          m: o ? o.m : null
        });
      }
    }
    const q = (W.ui.focusSearch || '').trim().toLowerCase();
    if (q) list = list.filter(x => (x.pid + ' ' + x.pname + ' ' + x.scene + ' ' + x.sid + ' ' + x.uid + ' ' + x.un + ' ' + [...x.units].join(' ')).toLowerCase().includes(q));
    // 列：计划ID / 计划名字 / 场景 / 宝贝ID / 单元ID / 指标 / 优化操作
    const base = focusCols();
    const starCols = [];
    for (const c of base) {
      if (c.k === 'units') {
        starCols.push({ k: 'sid', t: '宝贝ID', cls: 'idcell', get: x => x.sid || '', html: x => x.sid ? esc(x.sid) + pageCopyBtn(x.sid, '宝贝ID') : '<span class="muted">—</span>' });
        starCols.push({ k: 'units', t: '单元ID', cls: 'idcell', get: x => x.uid || '（无）', html: x => x.uid ? esc(x.uid) + pageCopyBtn(x.uid, '单元ID') : '<span class="muted">（无）</span>' });
      } else starCols.push(c);
    }
    const allCols = [focusStarCol()].concat(starCols, [focusBlockCol()]);
    W._colCfgContext = { scope: 'focus:stars', cols: allCols };
    const cols = W.applyColConfig(allCols, 'focus:stars');
    focusSortList(list, allCols, W.ui.focusSort);
    W._focusTables.stars = { list, cols };
    const head = focusHeadHTML(cols, W.ui.focusSort, 'stars');
    const rowHtmls = list.map(x => '<tr>' + focusRowCells(cols, x, true) + '</tr>');
    let rows = rowHtmls.join('');
    if (W.getPeriodChg && W.getPeriodChg()) {
      const pr = W.prevPeriodRange(W.ui.focusFrom, W.ui.focusTo);
      if (pr) {
        const prevAgg = focusUnitAgg(pr);
        const prevOf = x => {
          const o = prevAgg.get(x.pid + '|' + (x.uid || '') + '|' + (x.sid || ''));
          return o ? { m: o.m } : null;
        };
        rows = W.withPeriodChgRows(rowHtmls, list, cols, prevOf, x => x);
      }
    }
    return '<div class="table-wrap"><table class="data' + (focusHasWidths('stars') ? ' fixed' : '') + '" data-wscope="focus:stars"><thead><tr>' + head + '</tr></thead><tbody>'
      + (rows || '<tr><td colspan="' + cols.length + '"><div class="empty">没有匹配的重点计划</div></td></tr>')
      + '</tbody></table></div>';
  }

  const ALERT_METRICS = {
    cartCost: { t: '加购成本', unit: '元', costFallback: true },
    consultCost: { t: '咨询成本', unit: '元', costFallback: true },
    dealCost: { t: '成交成本', unit: '元', costFallback: true },
    roi: { t: '投产比', unit: '' },
    profitRoi: { t: '真实投产比*', unit: '' },
    breakevenRoi: { t: '保本投产比*', unit: '' },
    cost: { t: '花费', unit: '元' },
    cpc: { t: '平均点击花费', unit: '元' },
    ctr: { t: '点击率', unit: '%', pct: true },
    cvr: { t: '点击转化率', unit: '%', pct: true },
    imp: { t: '展现量', unit: '' },
    clk: { t: '点击量', unit: '' },
    carts: { t: '总购物车数', unit: '' },
    cons: { t: '旺旺咨询量', unit: '' },
    dealAmt: { t: '总成交金额', unit: '元' },
    dealCnt: { t: '总成交笔数', unit: '' }
  };
  const ALERT_OPS = { gt: '大于', lt: '小于', chgUp: '环比涨超', chgDown: '环比跌超' };
  function defaultAlertCfg() {
    return {
      rules: [
        { metric: 'cartCost', op: 'gt', value: 50, on: false },
        { metric: 'consultCost', op: 'gt', value: 100, on: false },
        { metric: 'dealCost', op: 'gt', value: 200, on: false },
        { metric: 'roi', op: 'lt', value: 2, on: false },
        { metric: 'ctr', op: 'lt', value: 2, on: false }
      ],
      cat: '', tag: ''
    };
  }
  function alertCfg() {
    const d = W.data;
    let c = d.alertCfg;
    if (!c || typeof c !== 'object') { c = defaultAlertCfg(); d.alertCfg = c; }
    if (!Array.isArray(c.rules)) c.rules = defaultAlertCfg().rules;
    c.rules = c.rules.map(r => ({
      metric: r && ALERT_METRICS[r.metric] ? r.metric : 'roi',
      op: r && ALERT_OPS[r.op] ? r.op : 'lt',
      value: r && Number.isFinite(+r.value) ? +r.value : 0,
      on: !!(r && r.on)
    }));
    if (c.cat == null) c.cat = '';
    if (c.tag == null) c.tag = '';
    return c;
  }
  function alertKindOptions() {
    const set = new Set();
    for (const r of W.data.rows) { if (r.sid) set.add(W.kindOf(r.sid)); }
    return [...set].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  }
  function alertTagOptions() {
    const set = new Set(W.planTagKinds());
    Object.values(W.data.planTags || {}).forEach(t => { if (t) set.add(t); });
    return [...set];
  }
  function alertCondHTML() {
    const cfg = alertCfg();
    const count = cfg.rules.filter(r => r.on).length;
    const cats = alertKindOptions();
    if (cfg.cat && !cats.includes(cfg.cat)) cats.unshift(cfg.cat);
    const tags = alertTagOptions();
    if (cfg.tag && cfg.tag !== '__none' && !tags.includes(cfg.tag)) tags.unshift(cfg.tag);
    const ruleHTML = (r, i) => {
      const meta = ALERT_METRICS[r.metric] || ALERT_METRICS.roi;
      const isChg = r.op === 'chgUp' || r.op === 'chgDown';
      const unit = isChg ? '%' : (meta.unit || '');
      return '<div class="alert-rule' + (r.on ? ' on' : '') + '" data-ridx="' + i + '">'
        + '<label class="alert-on" title="启用/停用这条条件"><input type="checkbox" data-arule-on="' + i + '"' + (r.on ? ' checked' : '') + '><span>启用</span></label>'
        + '<select data-arule-metric="' + i + '" title="指标">'
        + Object.keys(ALERT_METRICS).map(k => '<option value="' + k + '"' + (r.metric === k ? ' selected' : '') + '>' + esc(ALERT_METRICS[k].t) + '</option>').join('')
        + '</select>'
        + '<select data-arule-op="' + i + '" title="比较方式">'
        + Object.keys(ALERT_OPS).map(k => '<option value="' + k + '"' + (r.op === k ? ' selected' : '') + '>' + esc(ALERT_OPS[k]) + '</option>').join('')
        + '</select>'
        + '<input type="number" step="0.01" data-arule-val="' + i + '" value="' + esc(r.value) + '" title="阈值">'
        + '<span class="alert-unit">' + esc(unit) + '</span>'
        + '<button class="mini-btn" data-arule-del="' + i + '" title="删除这条条件">×</button>'
        + '</div>';
    };
    return '<div class="alert-bar alert-bar-v2">'
      + '<div class="alert-rules">'
      + (cfg.rules.map(ruleHTML).join('') || '<span class="hint-line">还没有条件，点击「＋ 添加条件」创建。</span>')
      + '</div>'
      + '<div class="alert-filters">'
      + '<label class="alert-filter">品类 <select data-afilter-cat><option value="">全部品类</option>'
      + cats.map(c => '<option value="' + esc(c) + '"' + (cfg.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>').join('')
      + '</select></label>'
      + '<label class="alert-filter">计划归属 <select data-afilter-tag><option value="">全部归属</option>'
      + '<option value="__none"' + (cfg.tag === '__none' ? ' selected' : '') + '>未标记</option>'
      + tags.map(t => '<option value="' + esc(t) + '"' + (cfg.tag === t ? ' selected' : '') + '>' + esc(t) + '</option>').join('')
      + '</select></label>'
      + '<button class="mini-btn" id="alertAddRule">＋ 添加条件</button>'
      + '<button class="btn sm primary" id="alertQuery">查询</button>'
      + '<span class="hint-line">' + (count ? '已启用 ' + count + ' 个条件，需同时满足' : '请启用至少一个条件') + '；无加购/咨询/成交时成本按花费比较</span>'
      + '</div>'
      + '</div>';
  }

  function alertMetricVal(x, key) {
    const m = x && x.m;
    if (!m) return NaN;
    let v = m[key];
    const meta = ALERT_METRICS[key];
    if (meta && meta.costFallback && !isFinite(v)) v = m.cost;
    return isFinite(v) ? v : NaN;
  }
  function alertCostVal(x, key) {
    return alertMetricVal(x, key);
  }
  function alertPeriod() {
    const from = W.ui.focusFrom, to = W.ui.focusTo;
    if (!from || !to) return null;
    const days = Math.round((Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10)) - Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10))) / 86400000) + 1;
    const prevTo = shiftIsoDay(from, -1), prevFrom = shiftIsoDay(prevTo, -(days - 1));
    return { from, to, prevFrom, prevTo };
  }
  function alertAggMap(from, to, cat) {
    const map = new Map();
    for (const r of W.data.rows) {
      if (!r.pid || !r.sid) continue;
      if (W.isRowBlocked && W.isRowBlocked(r)) continue;
      if (from && to && (r.d < from || r.d > to)) continue;
      if (cat && W.kindOf(r.sid) !== cat) continue;
      let o = map.get(r.pid);
      if (!o) { o = { pid: r.pid, pname: '', scene: '', units: new Set(), sums: W.blankSums() }; map.set(r.pid, o); }
      W.addToSums(o.sums, r);
      if (!o.pname) o.pname = r.pname || '';
      if (!o.scene) o.scene = r.scene || '';
      if (r.uid) o.units.add(r.uid);
    }
    return map;
  }
  function evalAlertRule(x, prevM, rule) {
    const meta = ALERT_METRICS[rule.metric];
    if (!meta) return false;
    const curV = alertMetricVal(x, rule.metric);
    if (rule.op === 'gt' || rule.op === 'lt') {
      if (!isFinite(curV)) return false;
      const v = meta.pct ? curV * 100 : curV;
      return rule.op === 'gt' ? v > rule.value : v < rule.value;
    }
    if (!prevM) return false;
    const prevV = alertMetricVal({ m: prevM }, rule.metric);
    if (!isFinite(curV) || !isFinite(prevV) || prevV <= 0) return false;
    const chg = (curV - prevV) / prevV * 100;
    return rule.op === 'chgUp' ? chg > rule.value : chg < -rule.value;
  }
  function alertList() {
    const cfg = alertCfg();
    const active = cfg.rules.filter(r => r.on);
    if (!active.length) return [];
    const period = alertPeriod();
    if (!period) return [];
    const curMap = alertAggMap(period.from, period.to, cfg.cat);
    const needPrev = active.some(r => r.op === 'chgUp' || r.op === 'chgDown');
    const prevMap = needPrev ? alertAggMap(period.prevFrom, period.prevTo, cfg.cat) : null;
    let list = [...curMap.values()].filter(o => {
      if (!cfg.tag) return true;
      const t = W.planTagOf(o.pid) || '';
      return cfg.tag === '__none' ? !t : t === cfg.tag;
    }).map(o => ({
      pid: o.pid, pname: o.pname || '—', scene: o.scene || '—', units: o.units, m: W.metrics(o.sums)
    }));
    list = list.filter(x => {
      const po = prevMap && prevMap.get(x.pid);
      const prevM = po ? W.metrics(po.sums) : null;
      return active.every(r => evalAlertRule(x, prevM, r));
    });
    const q = (W.ui.alertSearch || '').trim().toLowerCase();
    if (q) list = list.filter(x => (x.pid + ' ' + x.pname + ' ' + x.scene + ' ' + [...x.units].join(' ')).toLowerCase().includes(q));
    list = list.filter(x => !W.isBlocked(x.pid));
    return list;
  }

  // 六步排查：把异常计划按「花费→展现→点击率→转化率→成本」做环比分解，定位问题环节
  function shiftIsoDay(iso, delta) {
    const p = String(iso).split('-').map(Number);
    const dt = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    dt.setUTCDate(dt.getUTCDate() + delta);
    return dt.toISOString().slice(0, 10);
  }
  function planRangeSums(pid, from, to) {
    const s = W.blankSums();
    for (const r of W.data.rows) {
      if (r.pid !== pid || !r.sid) continue;
      if (W.isRowBlocked && W.isRowBlocked(r)) continue;
      if (from && (r.d < from || r.d > to)) continue;
      W.addToSums(s, r);
    }
    return W.metrics(s);
  }
  function chgPct(cur, prev) {
    if (!isFinite(cur) || !isFinite(prev) || prev <= 0) return null;
    return (cur - prev) / prev * 100;
  }
  function diagLine(label, cur, prev, fmt, lowerBad) {
    const chg = chgPct(cur, prev);
    if (chg === null) return '<div class="diag-line"><span>' + esc(label) + '</span><b>' + (fmt ? fmt(cur) : (isFinite(cur) ? cur.toFixed(2) : '—')) + '</b><span class="diag-note">无对比</span></div>';
    let cls = 'flat', txt = '持平';
    if (Math.abs(chg) >= 10) {
      const bad = lowerBad ? chg < 0 : chg > 0;
      cls = bad ? 'bad' : 'good';
      txt = (chg > 0 ? '↑' : '↓') + Math.abs(chg).toFixed(0) + '%';
    }
    return '<div class="diag-line"><span>' + esc(label) + '</span><b>' + (fmt ? fmt(cur) : (isFinite(cur) ? cur.toFixed(2) : '—')) + '</b>'
      + '<span class="diag-note ' + cls + '">' + txt + '</span></div>';
  }
  function diagnosePlan(pid) {
    const from = W.ui.focusFrom, to = W.ui.focusTo;
    if (!from || !to) return '<div class="diag-empty">请选择统计区间后查看诊断</div>';
    const days = Math.round((Date.UTC(+to.slice(0,4), +to.slice(5,7)-1, +to.slice(8,10)) - Date.UTC(+from.slice(0,4), +from.slice(5,7)-1, +from.slice(8,10))) / 86400000) + 1;
    const prevTo = shiftIsoDay(from, -1), prevFrom = shiftIsoDay(prevTo, -(days - 1));
    const cur = planRangeSums(pid, from, to), prev = planRangeSums(pid, prevFrom, prevTo);
    const notes = [];
    const costChg = chgPct(cur.cost, prev.cost);
    if (costChg !== null && costChg < -30) notes.push('花费环比下降 ' + Math.abs(costChg).toFixed(0) + '%：先查预算是否撞线或计划被缩量。');
    else if (costChg !== null && costChg > 50 && chgPct(cur.roi, prev.roi) !== null && cur.roi < prev.roi) notes.push('放量 ' + costChg.toFixed(0) + '% 但投产下滑：警惕扩量后效率衰减，建议回调出价或收窄人群。');
    const ctrChg = chgPct(cur.ctr, prev.ctr);
    if (ctrChg !== null && ctrChg < -20) notes.push('点击率下降 ' + Math.abs(ctrChg).toFixed(0) + '%：问题在入口环节，检查创意素材、词包与人群精准度。');
    const cvrChg = chgPct(cur.cvr, prev.cvr);
    if (cvrChg !== null && cvrChg < -20) notes.push('转化率下降 ' + Math.abs(cvrChg).toFixed(0) + '%：流量承接变差，检查详情页、价格竞争力与库存。');
    const cpcChg = chgPct(cur.cpc, prev.cpc);
    if (cpcChg !== null && cpcChg > 20) notes.push('点击花费上升 ' + cpcChg.toFixed(0) + '%：竞争加剧或出价偏高，核对竞价环境。');
    if (!notes.length) {
      if (W.roiCfg && W.roiCfg.enabled && isFinite(cur.profitRoi) && isFinite(cur.breakevenRoi) && cur.profitRoi < cur.breakevenRoi) {
        notes.push('各环节环比无明显异常，但真实投产比 ' + cur.profitRoi.toFixed(2) + ' 低于保本线 ' + cur.breakevenRoi.toFixed(2) + '：属于长期盈利结构问题，建议优化毛利率结构或降低获客成本。');
      } else {
        notes.push('各环节环比无显著异常：可能是本期阈值设得偏严，或问题来自平台流量波动，建议结合更长周期观察。');
      }
    }
    return '<div class="diag-card"><div class="diag-title">六步排查 · ' + esc(pid) + ' <span class="hint">对比区间 ' + esc(W.rangeLabel(prevFrom, prevTo)) + ' → ' + esc(W.rangeLabel(from, to)) + '</span></div>'
      + '<div class="diag-grid">'
      + diagLine('花费', cur.cost, prev.cost, W.fmtMoney, false)
      + diagLine('展现量', cur.imp, prev.imp, W.fmtInt, false)
      + diagLine('点击率', cur.ctr, prev.ctr, W.fmtPct, false)
      + diagLine('点击花费', cur.cpc, prev.cpc, W.fmtMoney, true)
      + diagLine('转化率', cur.cvr, prev.cvr, W.fmtPct, false)
      + diagLine('投产比', cur.roi, prev.roi, W.fmtRatio, false)
      + '</div><div class="diag-conclusion"><b>诊断结论</b><ul>' + notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul></div></div>';
  }

  /* ============ 预算决策：边际 ROI 估算 ============ */
  function budgetRangeSums(pid, from, to) {
    const s = W.blankSums();
    const byDay = new Map();
    for (const r of W.data.rows) {
      if (r.pid !== pid || !r.sid) continue;
      if (W.isRowBlocked && W.isRowBlocked(r)) continue;
      if (from && (r.d < from || r.d > to)) continue;
      W.addToSums(s, r);
      if (!byDay.has(r.d)) byDay.set(r.d, { cost: 0, dealAmt: 0 });
      const b = byDay.get(r.d);
      b.cost += r.cost; b.dealAmt += r.dealAmt;
    }
    const dayRois = [...byDay.values()].filter(b => b.cost > 0).map(b => b.dealAmt / b.cost);
    return { sums: s, m: W.metrics(s), dayRois };
  }
  function advText(level, text) {
    return '<span class="advice ' + level + '">' + esc(text) + '</span>';
  }
  function budgetAdvice(cur, prev, marginal, cv, be) {
    const roi = cur.m.roi, costPerDay = cur.m.cost / Math.max(1, cur.dayRois.length);
    if (cur.m.cost <= 0) return ['muted', '无花费'];
    if (marginal === null) {
      if (roi >= (isFinite(be) ? be * 1.3 : 3)) return ['good', '高效但无增量数据，可小步扩量试水'];
      return ['muted', '缺少对比期，先积累数据'];
    }
    if (marginal < 0) return ['bad', '边际为负：加预算反降成交，暂停扩量并排查'];
    if (marginal < 1) return ['bad', '边际投产 <1：新增预算不划算，建议缩减'];
    if (isFinite(be) && marginal < be) return ['warn', '边际投产低于保本线，谨慎维持'];
    if (cv > 0.5) return ['warn', '边际尚可但波动大，扩量需小步（+10~20%）'];
    if (roi > 3 && costPerDay < 500) return ['good', '高效低耗，建议逐步加预算放量'];
    return ['good', '边际健康，可维持或温和加量'];
  }
  function budgetTableHTML() {
    const from = W.ui.focusFrom, to = W.ui.focusTo;
    if (!from || !to) return '<div class="empty" style="padding:50px">请选择统计区间</div>';
    const days = Math.round((Date.UTC(+to.slice(0,4), +to.slice(5,7)-1, +to.slice(8,10)) - Date.UTC(+from.slice(0,4), +from.slice(5,7)-1, +from.slice(8,10))) / 86400000) + 1;
    const prevTo = shiftIsoDay(from, -1), prevFrom = shiftIsoDay(prevTo, -(days - 1));
    const agg = focusAgg(true);
    let list = [...agg.values()].map(o => {
      const cur = budgetRangeSums(o.pid, from, to);
      const prev = budgetRangeSums(o.pid, prevFrom, prevTo);
      const dc = cur.sums.cost - prev.sums.cost;
      const da = cur.sums.dealAmt - prev.sums.dealAmt;
      const marginal = dc > 0 ? da / dc : (dc < 0 ? null : (da > 0 ? Infinity : null));
      let cv = NaN;
      if (cur.dayRois.length > 1) {
        const mean = cur.dayRois.reduce((a, b) => a + b, 0) / cur.dayRois.length;
        if (mean > 0) {
          const v = cur.dayRois.reduce((a, b) => a + (b - mean) * (b - mean), 0) / cur.dayRois.length;
          cv = Math.sqrt(v) / mean;
        }
      }
      return { pid: o.pid, pname: o.pname || '—', scene: o.scene || '—', cur: cur.m, cost: cur.sums.cost,
        prevCost: prev.sums.cost, marginal, cv, adv: budgetAdvice(cur, prev, marginal, cv, cur.m.breakevenRoi) };
    }).filter(x => x.cost > 0);
    const q = (W.ui.budgetSearch || '').trim().toLowerCase();
    if (q) list = list.filter(x => (x.pid + ' ' + x.pname + ' ' + x.scene).toLowerCase().includes(q));
    const margText = v => v === Infinity ? '∞' : ((v === null || v === undefined || !isFinite(v)) ? '—' : v.toFixed(2));
    const allCols = [focusStarCol(),
      { k: 'pid', t: '计划ID', cls: 'idcell', get: x => x.pid, html: x => esc(x.pid) + pageCopyBtn(x.pid, '计划ID') },
      { k: 'pname', t: '计划名字', get: x => x.pname, html: x => '<span class="cell-ellipsis" title="' + esc(x.pname) + '">' + esc(x.pname) + '</span>' },
      { k: 'scene', t: '场景', get: x => x.scene },
      { k: 'cost', t: '本期花费', num: 1, get: x => x.cost, fmt: W.fmtMoney },
      { k: 'prevCost', t: '上期花费', num: 1, get: x => x.prevCost, fmt: W.fmtMoney },
      { k: 'roi', t: '投产比', num: 1, get: x => x.cur.roi, fmt: W.fmtRatio },
      { k: 'marginal', t: '边际投产', num: 1, get: x => (x.marginal === null ? NaN : x.marginal), fmt: v => '<b>' + margText(v) + '</b>' },
      { k: 'cv', t: '波动率', num: 1, get: x => x.cv, fmt: v => (isFinite(v) ? (v * 100).toFixed(0) + '%' : '—') },
      { k: 'advice', t: '建议动作', get: x => x.adv[1], html: x => advText(x.adv[0], x.adv[1]) }
    ];
    W._colCfgContext = { scope: 'focus:budget', cols: allCols };
    const cols = W.applyColConfig(allCols, 'focus:budget');
    focusSortList(list, allCols, W.ui.budgetSort);
    W._focusTables.budget = { list, cols };
    const rowHtmls = list.map(x => '<tr' + (W.isStarred(x.pid) ? ' class="starred"' : '') + '>' + focusRowCells(cols, x, false) + '</tr>');
    let rows = rowHtmls.join('');
    if (W.getPeriodChg && W.getPeriodChg()) {
      const pr = W.prevPeriodRange(from, to);
      if (pr) {
        const prevMap = new Map();
        for (const po of focusAgg(true, pr).values()) {
          const pm = W.metrics(po.sums);
          prevMap.set(po.pid, { pid: po.pid, cost: po.sums.cost, prevCost: NaN, cur: pm, marginal: null, cv: NaN, advice: '' });
        }
        rows = W.withPeriodChgRows(rowHtmls, list, cols, x => prevMap.get(x.pid) || null, x => x);
      }
    }
    return '<div class="budget-hint hint-line">边际投产比 = 本期成交增量 ÷ 花费增量（相对上一等长周期），衡量「下一元预算」的效率；波动率为日投产比的变异系数。估算值仅供参考。对比期 ' + esc(W.rangeLabel(prevFrom, prevTo)) + '</div>'
      + '<div class="search" style="margin:10px 0"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>'
      + '<input id="budget-search" placeholder="搜索计划ID / 名字 / 场景" value="' + esc(W.ui.budgetSearch || '') + '"></div>'
      + '<div class="table-wrap"><table class="data' + (focusHasWidths('budget') ? ' fixed' : '') + '" data-wscope="focus:budget"><thead><tr>'
      + focusHeadHTML(cols, W.ui.budgetSort, 'budget')
      + '</tr></thead><tbody>'
      + (rows || '<tr><td colspan="' + cols.length + '"><div class="empty">没有可分析的计划</div></td></tr>')
      + '</tbody></table></div>';
  }

  // 优化操作效果：操作前 N 天 vs 操作后 N 天（N=3、7），主指标为真实投产比，回退投产比
  // key 为 u:单元ID 或 p:计划ID；单元记录只对比该单元的数据
  function opEffect(key, date) {
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    const parts = W.opParts(key);
    if (!parts.uid && !parts.pid) return null;
    const match = parts.uid ? (r => r.uid === parts.uid) : (r => r.pid === parts.pid);
    const res = {};
    for (const n of [3, 7]) {
      const bFrom = shiftIsoDay(date, -n), bTo = shiftIsoDay(date, -1);
      const aFrom = date, aTo = shiftIsoDay(date, n - 1);
      const b = W.blankSums(), a = W.blankSums();
      const bDays = new Set(), aDays = new Set();
      for (const r of W.data.rows) {
        if (!match(r)) continue;
        if (r.d >= bFrom && r.d <= bTo) { W.addToSums(b, r); bDays.add(r.d); }
        else if (r.d >= aFrom && r.d <= aTo) { W.addToSums(a, r); aDays.add(r.d); }
      }
      if (!bDays.size || !aDays.size) continue;
      const mb = W.metrics(b), ma = W.metrics(a);
      const useProfit = isFinite(mb.profitRoi) && isFinite(ma.profitRoi) && mb.profitRoi > 0;
      const kb = useProfit ? mb.profitRoi : mb.roi, ka = useProfit ? ma.profitRoi : ma.roi;
      const chg = (isFinite(kb) && isFinite(ka) && kb > 0) ? (ka - kb) / kb : NaN;
      const verdict = !isFinite(chg) ? ['muted', '—'] : (chg >= 0.1 ? ['good', '有效'] : (chg <= -0.1 ? ['bad', '变差'] : ['muted', '持平']));
      res[n] = { bDays: bDays.size, aDays: aDays.size, label: useProfit ? '真实ROI' : 'ROI', mb, ma, kb, ka, chg, verdict };
    }
    return Object.keys(res).length ? res : null;
  }
  function opEffectHTML(pid, date) {
    if (!date) return '<span class="muted">先选择操作日期</span>';
    const eff = opEffect(pid, date);
    if (!eff) return '<span class="muted" title="操作日期前后没有可对比的报表数据">暂无对比数据</span>';
    return [3, 7].filter(n => eff[n]).map(n => {
      const e = eff[n];
      const chgText = isFinite(e.chg) ? ((e.chg >= 0 ? '+' : '') + (e.chg * 100).toFixed(0) + '%') : '—';
      const tip = '操作前' + n + '天（' + e.bDays + '天有数据）' + e.label + ' ' + (isFinite(e.kb) ? e.kb.toFixed(2) : '—')
        + ' → 操作后' + n + '天（' + e.aDays + '天有数据）' + (isFinite(e.ka) ? e.ka.toFixed(2) : '—')
        + '；花费 ' + W.fmtMoney(e.mb.cost) + '→' + W.fmtMoney(e.ma.cost)
        + '；成交 ' + W.fmtMoney(e.mb.dealAmt) + '→' + W.fmtMoney(e.ma.dealAmt);
      return '<div class="op-eff-line" title="' + esc(tip) + '"><b>' + n + '天</b> ' + esc(e.label) + ' <i>' + chgText + '</i> '
        + '<span class="advice ' + e.verdict[0] + '">' + esc(e.verdict[1]) + '</span>'
        + (e.aDays < n ? ' <span class="hint-line">观察中</span>' : '') + '</div>';
    }).join('');
  }

  function opsTableHTML() {
    const map = W.planOps();
    const agg = focusAgg(false);
    const from = W.ui.focusFrom, to = W.ui.focusTo;
    let list = Object.keys(map).filter(k => W.planOpOf(k).trim() || W.planOpDateOf(k)).map(k => {
      const parts = W.opParts(k);
      let pid = parts.pid, uid = parts.uid;
      let pname = '—', scene = '—';
      let units = new Set();
      const sums = W.blankSums();
      if (uid) {
        let hintRow = null;
        for (const r of W.data.rows) {
          if (r.uid !== uid) continue;
          if (!hintRow) hintRow = r;
          if (from && (r.d < from || r.d > to)) continue;
          W.addToSums(sums, r);
        }
        if (hintRow) {
          if (!pid) pid = hintRow.pid || '';
          if (hintRow.pname) pname = hintRow.pname;
          if (hintRow.scene) scene = hintRow.scene;
        }
        units.add(uid);
        if (pid) {
          const o = agg.get(pid);
          if (o && pname === '—') pname = o.pname || '—';
          if (o && scene === '—') scene = o.scene || '—';
        }
      } else if (pid) {
        const o = agg.get(pid);
        if (o) {
          pname = o.pname || '—';
          scene = o.scene || '—';
          units = o.units;
          Object.assign(sums, o.sums);
        } else {
          for (const r of W.data.rows) {
            if (r.pid !== pid) continue;
            if (from && (r.d < from || r.d > to)) continue;
            W.addToSums(sums, r);
          }
        }
      }
      return { key: k, pid: pid || '', uid, pname, scene, units, m: W.metrics(sums) };
    });
    const q = (W.ui.opsSearch || '').trim().toLowerCase();
    if (q) list = list.filter(x => (x.pid + ' ' + x.uid + ' ' + x.pname + ' ' + x.scene + ' ' + [...x.units].join(' ') + ' ' + W.planOpOf(x.key)).toLowerCase().includes(q));
    const opsCol = { k: 'ops', t: '优化操作', cls: 'opscell', minW: 110, get: x => W.planOpOf(x.key), html: x => W.opsInputHTML(x.key, true) };
    const dateCol = { k: 'opdate', t: '操作日期', cls: 'datecell', get: x => W.planOpDateOf(x.key), html: x => '<input type="date" class="opdate-input" data-opdate="' + esc(x.key) + '" value="' + esc(W.planOpDateOf(x.key)) + '" title="操作生效日期，用来对比操作前后 3 天 / 7 天效果">' };
    const opEffVal = x => {
      const eff = opEffect(x.key, W.planOpDateOf(x.key));
      if (!eff) return NaN;
      const e = eff[3] || eff[7];
      return e && isFinite(e.chg) ? e.chg : NaN;
    };
    const effCol = { k: 'opeff', t: '效果对比（前3/7天 vs 后3/7天）', cls: 'effcell', get: opEffVal, html: x => opEffectHTML(x.key, W.planOpDateOf(x.key)) };
    const rest = focusCols().filter(c => c.k !== 'ops');
    const uidCol = { k: 'uid', t: '单元ID', cls: 'idcell', get: x => x.uid || '（无单元）', copy: 1, copyLabel: '单元ID' };
    const allCols = [opsCol, dateCol, effCol].concat(rest.slice(0, 1), [uidCol], rest.slice(1));
    W._colCfgContext = { scope: 'focus:ops', cols: allCols };
    const cols = W.applyColConfig(allCols, 'focus:ops');
    focusSortList(list, allCols, W.ui.opsSort);
    W._focusTables.ops = { list, cols };
    const rows = list.map(x => '<tr>' + focusRowCells(cols, x, true) + '</tr>').join('');
    return '<div class="table-wrap"><table class="data ops-table' + (focusHasWidths('ops') ? ' fixed' : '') + '" data-wscope="focus:ops"><thead><tr>' + focusHeadHTML(cols, W.ui.opsSort, 'ops') + '</tr></thead><tbody>'
      + (rows || '<tr><td colspan="' + cols.length + '"><div class="empty">还没有优化操作记录；可在计划ID页、重点关注、异常预警的「优化操作」列填写</div></td></tr>')
      + '</tbody></table></div>';
  }

  function sidListCellHTML(sids) {
    if (!sids || !sids.size) return '<span class="muted">—</span>';
    const all = [...sids].sort();
    const shown = all.slice(0, 2).join(', ') + (all.length > 2 ? ' +' + (all.length - 2) : '');
    const full = all.join(', ');
    return '<span class="cell-ellipsis" title="' + esc(full) + '">' + esc(shown) + '</span>' + pageCopyBtn(full, '宝贝ID');
  }

  // 关停计划页：把每个已屏蔽对象按「计划ID + 宝贝ID + 单元ID」拆成独立一行；
  // 人群计划没有单元ID时按宝贝ID单独成行；旧的整计划屏蔽记录也按宝贝/单元展开
  function blockedObjectsList() {
    const from = W.ui.focusFrom, to = W.ui.focusTo;
    const out = [];
    const seen = new Set();
    const addRow = (pid, uid, sid, meta) => {
      pid = pid || ''; uid = uid || ''; sid = sid || '';
      const key = pid + '|' + uid + '|' + sid;
      if (seen.has(key)) return;
      seen.add(key);
      const s = W.blankSums();
      let pname = (meta && meta.pname) || '';
      let un = (meta && meta.un) || '';
      let scene = (meta && meta.scene) || '';
      for (const r of W.data.rows) {
        if (pid && r.pid !== pid) continue;
        if ((r.uid || '') !== uid) continue;
        if ((r.sid || '') !== sid) continue;
        if (!pname && r.pname) pname = r.pname;
        if (!un && r.un) un = r.un;
        if (!scene && r.scene) scene = r.scene;
        if (from && (r.d < from || r.d > to)) continue;
        W.addToSums(s, r);
      }
      if (!pname && pid) pname = W.data.plans.get(pid) || '';
      if (!un && uid) un = W.data.units.get(uid) || '';
      const sname = sid ? (W.data.subjects.get(sid) || '') : '';
      out.push({
        key, pid, uid, sid, sids: sid ? [sid] : [],
        pname: pname || '—', un: un || '—', sname,
        scene: scene || '—', m: W.metrics(s)
      });
    };
    const expandWildcard = (pid, uid, meta) => {
      const filterUid = uid === null || uid === undefined ? null : (uid || '');
      const combos = W.planCombos(pid).filter(c => filterUid === null || (c.uid || '') === filterUid);
      if (combos.length) combos.forEach(c => addRow(pid, c.uid || '', c.sid || '', meta));
      else addRow(pid, uid || '', '', meta);
    };
    for (const b of W.blockedList()) {
      if (!b || !b.pid) continue;
      const combos = W.planCombos(b.pid);
      if (combos.length) combos.forEach(c => addRow(b.pid, c.uid || '', c.sid || '', b));
      else addRow(b.pid, '', '', b);
    }
    for (const b of W.blockedUnitList()) {
      if (!b) continue;
      const uid = b.uid || '';
      let sids = [];
      if (Array.isArray(b.sids) && b.sids.length) sids = b.sids.filter(Boolean);
      else if (b.sid) sids = [b.sid];
      if (sids.length) {
        for (const sid of sids) addRow(b.pid || '', uid, sid, b);
      } else {
        expandWildcard(b.pid || '', uid, b);
      }
    }
    return out;
  }

  function blockedTableHTML() {
    const all = blockedObjectsList();
    const hasAny = all.length > 0;
    const q = (W.ui.blockedSearch || '').trim().toLowerCase();
    let list = all;
    if (q) list = list.filter(x => (x.pid + ' ' + x.pname + ' ' + x.scene + ' ' + x.uid + ' ' + x.un + ' ' + x.sid + ' ' + x.sname + ' ' + x.sids.join(' ')).toLowerCase().includes(q));
    const allCols = [
      { k: 'sid', t: '宝贝ID', cls: 'idcell', minW: 110, get: x => x.sid, html: x => x.sid ? esc(x.sid) + pageCopyBtn(x.sid, '宝贝ID') : '<span class="muted">—</span>' },
      { k: 'uid', t: '单元ID', cls: 'idcell', get: x => x.uid, html: x => x.uid ? esc(x.uid) + pageCopyBtn(x.uid, '单元ID') : '<span class="muted">（无单元，按宝贝屏蔽）</span>' },
      { k: 'name', t: '单元 / 宝贝', get: x => x.uid ? x.un : (x.sname || x.sid || ''), html: x => { const v = x.uid ? x.un : (x.sname || x.sid || '—'); return '<span class="cell-ellipsis" title="' + esc(v) + '">' + esc(v) + '</span>'; } },
      { k: 'pid', t: '计划ID', cls: 'idcell', get: x => x.pid, html: x => esc(x.pid) + (x.pid ? pageCopyBtn(x.pid, '计划ID') : '') },
      { k: 'pname', t: '计划名字', get: x => x.pname, html: x => '<span class="cell-ellipsis" title="' + esc(x.pname || '—') + '">' + esc(x.pname || '—') + '</span>' },
      { k: 'scene', t: '场景', get: x => x.scene },
      { k: 'cost', t: '花费', num: 1, get: x => x.m.cost, fmt: W.fmtMoney },
      { k: 'ctr', t: '点击率', num: 1, get: x => x.m.ctr, fmt: W.fmtPct },
      { k: 'carts', t: '总购物车数', num: 1, get: x => x.m.carts, fmt: W.fmtInt },
      { k: 'cartCost', t: '加购成本', num: 1, get: x => x.m.cartCost, fmt: W.fmtMoney },
      { k: 'cons', t: '旺旺咨询量', num: 1, get: x => x.m.cons, fmt: W.fmtInt },
      { k: 'consultCost', t: '咨询成本', num: 1, get: x => x.m.consultCost, fmt: W.fmtMoney },
      { k: 'roi', t: '投入产出比', num: 1, get: x => x.m.roi, fmt: W.fmtRatio },
      { k: 'dealAmt', t: '总成交金额', num: 1, get: x => x.m.dealAmt, fmt: W.fmtMoney },
      { k: 'cvr', t: '点击转化率', num: 1, get: x => x.m.cvr, fmt: W.fmtPct },
      { k: 'act', t: '操作', cls: 'actcell', minW: 70, get: x => x.pid + '|' + x.uid + '|' + x.sid,
        html: x => '<button class="mini-btn block-btn" data-unblockcombo="1" data-pid="' + esc(x.pid) + '" data-sid="' + esc(x.sid) + '" data-uid="' + esc(x.uid) + '" title="取消屏蔽后恢复显示">取消屏蔽</button>' }
    ];
    W._colCfgContext = { scope: 'focus:blocked', cols: allCols };
    const cols = W.applyColConfig(allCols, 'focus:blocked');
    focusSortList(list, allCols, W.ui.blockedSort);
    W._focusTables.blocked = { list, cols };
    const head = focusHeadHTML(cols, W.ui.blockedSort, 'blocked');
    const rows = list.map(x => '<tr>' + focusRowCells(cols, x, false) + '</tr>').join('');
    return '<div class="table-wrap"><table class="data' + (focusHasWidths('blocked') ? ' fixed' : '') + '" data-wscope="focus:blocked"><thead><tr>' + head + '</tr></thead><tbody>'
      + (rows || '<tr><td colspan="' + cols.length + '"><div class="empty">' + (hasAny ? '没有匹配的已屏蔽对象' : '还没有屏蔽的计划 / 单元 / 宝贝') + '</div></td></tr>')
      + '</tbody></table></div>';
  }

  /* ============ 目标与预算进度 ============ */
  function goalToday() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function defaultGoalCfg() {
    const ym = goalToday().slice(0, 7);
    return {
      mode: 'month', month: ym, from: '', to: '', name: '',
      targets: [{ scope: 'shop', key: '', gmv: 0, cost: 0, roi: 0, profit: 0 }],
      events: []
    };
  }
  function goalCfg() {
    const d = W.data;
    let c = d.goalCfg;
    if (!c || typeof c !== 'object') { c = defaultGoalCfg(); d.goalCfg = c; }
    if (c.mode !== 'custom') c.mode = 'month';
    if (!c.month) c.month = defaultGoalCfg().month;
    if (c.from == null) c.from = '';
    if (c.to == null) c.to = '';
    if (c.name == null) c.name = '';
    if (!Array.isArray(c.targets)) c.targets = [{ scope: 'shop', key: '', gmv: 0, cost: 0, roi: 0, profit: 0 }];
    c.targets = c.targets.map(t => {
      const scope = (t && (t.scope === 'cat' || t.scope === 'tag')) ? t.scope : 'shop';
      return {
        scope,
        key: scope === 'shop' ? '' : ((t && t.key) || (scope === 'tag' ? '__none' : '')),
        gmv: Number.isFinite(+((t && t.gmv) || 0)) ? +((t && t.gmv) || 0) : 0,
        cost: Number.isFinite(+((t && t.cost) || 0)) ? +((t && t.cost) || 0) : 0,
        roi: Number.isFinite(+((t && t.roi) || 0)) ? +((t && t.roi) || 0) : 0,
        profit: Number.isFinite(+((t && t.profit) || 0)) ? +((t && t.profit) || 0) : 0
      };
    });
    if (!Array.isArray(c.events)) c.events = [];
    c.events = c.events.filter(e => e && typeof e === 'object').map(e => ({ date: e.date || '', name: e.name || '' }));
    return c;
  }
  function goalPeriod(cfg) {
    if (cfg.mode === 'month' && /^\d{4}-\d{2}$/.test(cfg.month || '')) {
      const y = +cfg.month.slice(0, 4), m = +cfg.month.slice(5, 7);
      const from = cfg.month + '-01';
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const to = cfg.month + '-' + String(last).padStart(2, '0');
      return { from, to };
    }
    let from = cfg.from || '', to = cfg.to || '';
    if (from && to && from > to) { const t = from; from = to; to = t; }
    return { from, to };
  }
  function goalDayDiff(a, b) {
    return Math.round((Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10)) - Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10))) / 86400000);
  }
  function goalTimeStats(from, to) {
    const today = goalToday();
    const valid = !!(from && to && /^\d{4}-\d{2}-\d{2}$/.test(from) && /^\d{4}-\d{2}-\d{2}$/.test(to) && to >= from);
    if (!valid) return { today, from, to, totalDays: 0, elapsed: 0, timeProg: NaN, remainDays: 0 };
    const totalDays = goalDayDiff(from, to) + 1;
    let elapsed = 0;
    if (today >= to) elapsed = totalDays;
    else if (today >= from) elapsed = goalDayDiff(from, today) + 1;
    let remainDays = 0;
    if (today > to) remainDays = 0;
    else if (today < from) remainDays = totalDays;
    else remainDays = goalDayDiff(today, to) + 1;
    return { today, from, to, totalDays, elapsed, timeProg: elapsed / totalDays, remainDays };
  }
  function goalCatOptions() {
    const set = new Set();
    for (const r of W.data.rows) set.add(r.sid ? W.kindOf(r.sid) : '短视频');
    return [...set].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  }
  function goalTagOptions() {
    const set = new Set(W.planTagKinds());
    Object.values(W.data.planTags || {}).forEach(t => { if (t) set.add(t); });
    return [...set];
  }
  function goalActualRows(scope, key, from, to) {
    return W.data.rows.filter(r => {
      if (from && r.d < from) return false;
      if (to && r.d > to) return false;
      if (scope === 'cat') return (r.sid ? W.kindOf(r.sid) : '短视频') === key;
      if (scope === 'tag') {
        if (!r.pid) return false;
        const t = W.planTagOf(r.pid) || '';
        const k = key || '__none';
        return k === '__none' ? !t : t === k;
      }
      return true;
    });
  }
  function goalScopeLabel(t) {
    if (t.scope === 'cat') return '品类 · ' + (t.key || '未选择');
    if (t.scope === 'tag') return '计划归属 · ' + (t.key === '__none' || !t.key ? '未标记' : t.key);
    return '店铺 · 全店';
  }
  function goalOptsHTML(list, cur, placeholder) {
    let h = placeholder != null ? '<option value="">' + esc(placeholder) + '</option>' : '';
    let found = false;
    h += list.map(o => {
      const val = Array.isArray(o) ? o[0] : (typeof o === 'string' ? o : o.v);
      const label = Array.isArray(o) ? o[1] : (typeof o === 'string' ? o : o.t);
      if (val === cur) found = true;
      return '<option value="' + esc(val) + '"' + (val === cur ? ' selected' : '') + '>' + esc(label) + '</option>';
    }).join('');
    if (cur && !found) h = '<option value="' + esc(cur) + '" selected>' + esc(cur) + '</option>' + h;
    return h;
  }
  function eventCountdown(date, today) {
    if (!date) return '<span class="muted">未设日期</span>';
    const d = goalDayDiff(today, date);
    if (d === 0) return '<span class="advice warn">今天</span>';
    if (d > 0) return '<span class="advice ' + (d <= 7 ? 'warn' : 'good') + '">还有 ' + d + ' 天</span>';
    return '<span class="muted">已过 ' + (-d) + ' 天</span>';
  }
  function goalsPageHTML() {
    const cfg = goalCfg();
    const p = goalPeriod(cfg);
    const st = goalTimeStats(p.from, p.to);
    const cats = goalCatOptions();
    const tags = goalTagOptions();
    const scopeOpts = [['shop', '店铺（全店）'], ['cat', '品类'], ['tag', '计划归属']];
    const progress = cfg.targets.map(t => {
      const rows = (p.from && p.to) ? goalActualRows(t.scope, t.key, p.from, p.to) : [];
      const m = rows.length ? W.agg(rows) : null;
      const gmv = m ? m.dealAmt : 0;
      const cost = m ? m.cost : 0;
      const roi = m && isFinite(m.roi) ? m.roi : NaN;
      const profit = m ? (m.profit - m.cost) : 0;
      const gmvRate = t.gmv > 0 ? gmv / t.gmv : NaN;
      const costRate = t.cost > 0 ? cost / t.cost : NaN;
      const profitRate = t.profit > 0 ? profit / t.profit : NaN;
      const remain = t.cost > 0 ? Math.max(0, t.cost - cost) : NaN;
      const suggestDaily = t.cost > 0 ? (st.remainDays > 0 ? remain / st.remainDays : 0) : NaN;
      const alerts = [];
      if (!st.totalDays) alerts.push(['muted', '未设置有效周期']);
      else {
        if (!m) alerts.push(['muted', '周期内暂无数据']);
        if (t.cost > 0) {
          if (cost > t.cost) alerts.push(['bad', '已超支 ' + W.fmtMoney(cost - t.cost)]);
          else if (st.timeProg > 0.2 && costRate - st.timeProg > 0.15) alerts.push(['warn', '花费偏快']);
          else if (st.timeProg > 0.2 && st.timeProg - costRate > 0.15) alerts.push(['warn', '花费滞后']);
        }
        if (t.gmv > 0) {
          if (st.today > p.to && gmv < t.gmv) alerts.push(['bad', 'GMV 未达标']);
          else if (st.today <= p.to && st.timeProg - gmvRate > 0.15) alerts.push(['warn', 'GMV 滞后']);
          else if (gmvRate - st.timeProg > 0.05) alerts.push(['good', 'GMV 领先']);
          else if (st.today > p.to && gmv >= t.gmv) alerts.push(['good', 'GMV 达标']);
        }
        if (t.roi > 0 && isFinite(roi)) {
          if (roi < t.roi * 0.8) alerts.push(['bad', 'ROI 明显偏低']);
          else if (roi < t.roi) alerts.push(['warn', 'ROI 低于目标']);
        }
        if (t.profit > 0) {
          if (st.today > p.to && profit < t.profit) alerts.push(['bad', '利润未达标']);
          else if (st.today <= p.to && st.timeProg - profitRate > 0.15) alerts.push(['warn', '利润滞后']);
        }
        if (!alerts.length) alerts.push(['good', '正常']);
      }
      return { t, m, gmv, cost, roi, profit, gmvRate, costRate, remaining: remain, suggestDaily, alerts };
    });
    const alertTotal = progress.reduce((a, x) => a + (x.alerts.some(al => al[0] === 'bad' || al[0] === 'warn') ? 1 : 0), 0);

    const gsT = W.ui.goalSort.targets, gsP = W.ui.goalSort.progress, gsE = W.ui.goalSort.events;
    const targetCols = [
      { k: 'scope', t: '类型', get: r => r.t.scope },
      { k: 'key', t: '范围', get: r => r.t.key || '' },
      { k: 'gmv', t: '目标GMV（元）', num: 1, get: r => +r.t.gmv || 0 },
      { k: 'cost', t: '花费上限（元）', num: 1, get: r => +r.t.cost || 0 },
      { k: 'roi', t: '目标ROI', num: 1, get: r => +r.t.roi || 0 },
      { k: 'profit', t: '利润目标（元）', num: 1, get: r => +r.t.profit || 0 },
      { k: 'del', t: '操作', cls: 'actcell', minW: 70, get: r => r.i }
    ];
    const targetOrder = cfg.targets.map((t, i) => ({ t, i }));
    W.sortList(targetOrder, targetCols, gsT);
    const progressCols = [
      { k: 'scope', t: '目标范围', get: x => goalScopeLabel(x.t) },
      { k: 'gmv', t: '实际GMV', num: 1, get: x => (x.m ? x.gmv : NaN), fmt: W.fmtMoney, html: x => x.m ? W.fmtMoney(x.gmv) : '—' },
      { k: 'gmvTarget', t: '目标GMV', num: 1, get: x => (x.t.gmv > 0 ? x.t.gmv : NaN), fmt: W.fmtMoney, html: x => x.t.gmv > 0 ? W.fmtMoney(x.t.gmv) : '—' },
      { k: 'gmvRate', t: 'GMV完成率', num: 1, get: x => x.gmvRate, fmt: W.fmtPct, html: x => isFinite(x.gmvRate) ? W.fmtPct(x.gmvRate) : '—' },
      { k: 'cost', t: '实际花费', num: 1, get: x => (x.m ? x.cost : NaN), fmt: W.fmtMoney, html: x => x.m ? W.fmtMoney(x.cost) : '—' },
      { k: 'costTarget', t: '花费上限', num: 1, get: x => (x.t.cost > 0 ? x.t.cost : NaN), fmt: W.fmtMoney, html: x => x.t.cost > 0 ? W.fmtMoney(x.t.cost) : '—' },
      { k: 'costRate', t: '花费进度', num: 1, get: x => x.costRate, fmt: W.fmtPct, html: x => isFinite(x.costRate) ? W.fmtPct(x.costRate) : '—' },
      { k: 'remaining', t: '剩余预算', num: 1, get: x => (x.t.cost > 0 ? x.remaining : NaN), fmt: W.fmtMoney, html: x => x.t.cost > 0 ? W.fmtMoney(x.remaining) : '—' },
      { k: 'suggestDaily', t: '建议日预算', num: 1, get: x => (x.t.cost > 0 ? x.suggestDaily : NaN), fmt: W.fmtMoney, html: x => x.t.cost > 0 ? W.fmtMoney(x.suggestDaily) : '—' },
      { k: 'roi', t: '实际ROI', num: 1, get: x => (x.m ? x.roi : NaN), fmt: W.fmtRatio, html: x => x.m && isFinite(x.roi) ? W.fmtRatio(x.roi) : '—' },
      { k: 'roiTarget', t: '目标ROI', num: 1, get: x => (x.t.roi > 0 ? x.t.roi : NaN), fmt: W.fmtRatio, html: x => x.t.roi > 0 ? W.fmtRatio(x.t.roi) : '—' },
      { k: 'profit', t: '实际利润', num: 1, get: x => (x.m ? x.profit : NaN), fmt: W.fmtMoney, html: x => x.m ? W.fmtMoney(x.profit) : '—' },
      { k: 'profitTarget', t: '利润目标', num: 1, get: x => (x.t.profit > 0 ? x.t.profit : NaN), fmt: W.fmtMoney, html: x => x.t.profit > 0 ? W.fmtMoney(x.t.profit) : '—' },
      { k: 'alerts', t: '状态提醒', get: x => x.alerts.map(a => a[1]).join(' '), html: x => x.alerts.map(a => '<span class="advice ' + a[0] + '">' + esc(a[1]) + '</span>').join(' ') }
    ];
    W.sortList(progress, progressCols, gsP);
    W._colCfgContext = { scope: 'goals:progress', cols: progressCols };
    const progressShowCols = W.applyColConfig(progressCols, 'goals:progress');
    const eventCols = [
      { k: 'date', t: '日期', get: r => r.e.date || '' },
      { k: 'name', t: '节点名称', get: r => r.e.name || '' },
      { k: 'count', t: '倒计时', num: 1, get: r => (r.e.date ? goalDayDiff(st.today, r.e.date) : NaN) },
      { k: 'del', t: '操作', cls: 'actcell', minW: 70, get: r => r.i }
    ];
    const eventOrder = cfg.events.map((e, i) => ({ e, i }));
    W.sortList(eventOrder, eventCols, gsE);
    W._focusTables = W._focusTables || {};
    W._focusTables.goals = {
      targets: { list: targetOrder, cols: targetCols.filter(c => c.k !== 'del') },
      progress: { list: progress, cols: progressShowCols },
      events: { list: eventOrder, cols: eventCols.filter(c => c.k !== 'del') }
    };

    const periodFields = cfg.mode === 'month'
      ? '<input type="month" data-goal-month value="' + esc(cfg.month) + '">'
      : '<input type="date" data-goal-from value="' + esc(cfg.from || '') + '"> <span class="hint-line">至</span> <input type="date" data-goal-to value="' + esc(cfg.to || '') + '">';

    const targetRows = targetOrder.map(r => {
      const t = r.t, i = r.i;
      let keyHTML;
      if (t.scope === 'cat') keyHTML = '<select data-goal-key="' + i + '">' + goalOptsHTML(cats, t.key, '请选择品类') + '</select>';
      else if (t.scope === 'tag') {
        const opts = [{ v: '__none', t: '未标记' }].concat(tags.map(x => ({ v: x, t: x })));
        keyHTML = '<select data-goal-key="' + i + '">' + goalOptsHTML(opts, t.key || '__none', null) + '</select>';
      } else keyHTML = '<span class="muted">全店汇总</span>';
      const numInp = (field, val) => '<input class="goal-num" type="number" min="0" step="0.01" data-goal-field="' + field + '" data-gidx="' + i + '" value="' + (val ? esc(val) : '') + '" placeholder="0">';
      return '<tr>'
        + '<td><select data-goal-scope="' + i + '">' + goalOptsHTML(scopeOpts, t.scope, null) + '</select></td>'
        + '<td>' + keyHTML + '</td>'
        + '<td class="num">' + numInp('gmv', t.gmv) + '</td>'
        + '<td class="num">' + numInp('cost', t.cost) + '</td>'
        + '<td class="num">' + numInp('roi', t.roi) + '</td>'
        + '<td class="num">' + numInp('profit', t.profit) + '</td>'
        + '<td class="actcell"><button class="mini-btn" data-goal-del="' + i + '">删除</button></td>'
        + '</tr>';
    }).join('');

    const progressRows = progress.map(x => '<tr>' + focusRowCells(progressShowCols, x, false) + '</tr>').join('');

    const eventRows = eventOrder.map(r => {
      const e = r.e, i = r.i;
      return '<tr><td><input type="date" data-event-date="' + i + '" value="' + esc(e.date) + '"></td>'
        + '<td><input class="goal-text" type="text" data-event-name="' + i + '" value="' + esc(e.name) + '" placeholder="节点名称，如 双12、年货节"></td>'
        + '<td>' + eventCountdown(e.date, st.today) + '</td>'
        + '<td class="actcell"><button class="mini-btn" data-event-del="' + i + '">删除</button></td></tr>';
    }).join('');

    return '<div class="goal-wrap">'
      + '<div class="goal-period">'
      + '<label>目标类型 <select data-goal-mode><option value="month"' + (cfg.mode === 'month' ? ' selected' : '') + '>月度</option><option value="custom"' + (cfg.mode === 'custom' ? ' selected' : '') + '>活动期</option></select></label>'
      + '<label>周期 ' + periodFields + '</label>'
      + '<label>名称 <input class="goal-name" type="text" data-goal-name value="' + esc(cfg.name) + '" placeholder="如 12月投放目标 / 双12活动"></label>'
      + '<span class="hint-line">修改后自动保存</span>'
      + '</div>'
      + '<div class="goal-summary">'
      + '<div class="goal-card"><span>统计周期</span><b>' + esc(p.from || '—') + ' ~ ' + esc(p.to || '—') + '</b><em>今天 ' + esc(st.today) + '</em></div>'
      + '<div class="goal-card"><span>时间进度</span><b>' + (isFinite(st.timeProg) ? W.fmtPct(st.timeProg) : '—') + '</b><em>已过 ' + st.elapsed + ' / ' + st.totalDays + ' 天 · 剩余 ' + st.remainDays + ' 天</em></div>'
      + '<div class="goal-card"><span>目标项</span><b>' + cfg.targets.length + '</b><em>店铺 / 品类 / 计划归属</em></div>'
      + '<div class="goal-card' + (alertTotal ? ' warn' : '') + '"><span>超支 / 滞后提醒</span><b>' + alertTotal + ' 项</b><em>' + (alertTotal ? '需关注下方状态' : '暂无风险提醒') + '</em></div>'
      + '</div>'
      + '<div class="goal-section">'
      + '<div class="goal-sec-head"><b>目标设置</b><span class="hint-line">GMV、花费上限、目标 ROI、利润目标（留空或 0 表示不考核该项）</span>'
      + '<button class="mini-btn" id="goalAddTarget">＋ 添加目标</button></div>'
      + '<div class="table-wrap"><table class="data goal-table' + (W.tblHasWidths('goals:targets') ? ' fixed' : '') + '" data-wscope="goals:targets"><thead><tr>' + W.tblHeadHTML(targetCols, { sortKey: gsT.k, sortDir: gsT.dir, widths: W.colWidths('goals:targets'), sortAttr: 'data-gsort-targets' }) + '</tr></thead><tbody>'
      + (targetRows || '<tr><td colspan="' + targetCols.length + '"><div class="empty">还没有目标，点击右上角「＋ 添加目标」开始设置</div></td></tr>')
      + '</tbody></table></div>'
      + '</div>'
      + '<div class="goal-section">'
      + '<div class="goal-sec-head"><b>目标进度</b><span class="hint-line">实际利润 = 贡献毛利（成交金额 × (1−退款率) × 毛利率）− 推广花费；建议日预算 = 剩余预算 ÷ 剩余天数</span></div>'
      + '<div class="table-wrap"><table class="data goal-table' + (W.tblHasWidths('goals:progress') ? ' fixed' : '') + '" data-wscope="goals:progress"><thead><tr>'
      + W.tblHeadHTML(progressShowCols, { sortKey: gsP.k, sortDir: gsP.dir, widths: W.colWidths('goals:progress'), sortAttr: 'data-gsort-progress' })
      + '</tr></thead><tbody>'
      + (progressRows || '<tr><td colspan="' + progressShowCols.length + '"><div class="empty">暂无目标进度</div></td></tr>')
      + '</tbody></table></div>'
      + '</div>'
      + '<div class="goal-section">'
      + '<div class="goal-sec-head"><b>大促节点</b><span class="hint-line">配置活动日期，按今天自动显示倒计时</span>'
      + '<button class="mini-btn" id="eventAdd">＋ 添加节点</button></div>'
      + '<div class="table-wrap"><table class="data goal-table' + (W.tblHasWidths('goals:events') ? ' fixed' : '') + '" data-wscope="goals:events"><thead><tr>' + W.tblHeadHTML(eventCols, { sortKey: gsE.k, sortDir: gsE.dir, widths: W.colWidths('goals:events'), sortAttr: 'data-gsort-events' }) + '</tr></thead><tbody>'
      + (eventRows || '<tr><td colspan="' + eventCols.length + '"><div class="empty">还没有配置大促节点</div></td></tr>')
      + '</tbody></table></div>'
      + '</div>'
      + '</div>';
  }
  function bindGoals(root) {
    const cfg = goalCfg();
    const save = () => { W.persist(); W.renderFocus(); };
    const modeSel = root.querySelector('[data-goal-mode]');
    if (modeSel) modeSel.addEventListener('change', () => {
      const oldP = goalPeriod(cfg);
      cfg.mode = modeSel.value === 'custom' ? 'custom' : 'month';
      if (cfg.mode === 'custom') {
        if (!cfg.from) cfg.from = oldP.from || '';
        if (!cfg.to) cfg.to = oldP.to || '';
      }
      save();
    });
    const monthInp = root.querySelector('[data-goal-month]');
    if (monthInp) monthInp.addEventListener('change', () => { cfg.month = monthInp.value || cfg.month; save(); });
    const fromInp = root.querySelector('[data-goal-from]');
    if (fromInp) fromInp.addEventListener('change', () => { cfg.from = fromInp.value || ''; save(); });
    const toInp = root.querySelector('[data-goal-to]');
    if (toInp) toInp.addEventListener('change', () => { cfg.to = toInp.value || ''; save(); });
    const nameInp = root.querySelector('[data-goal-name]');
    if (nameInp) nameInp.addEventListener('change', () => { cfg.name = nameInp.value || ''; W.persist(); });
    const cats = goalCatOptions(), tags = goalTagOptions();
    root.querySelectorAll('[data-goal-scope]').forEach(sel => sel.addEventListener('change', () => {
      const i = +sel.getAttribute('data-goal-scope');
      const t = cfg.targets[i];
      if (!t) return;
      t.scope = sel.value;
      if (t.scope === 'shop') t.key = '';
      else if (t.scope === 'cat') t.key = cats[0] || '';
      else t.key = '__none';
      save();
    }));
    root.querySelectorAll('[data-goal-key]').forEach(sel => sel.addEventListener('change', () => {
      const i = +sel.getAttribute('data-goal-key');
      if (cfg.targets[i]) cfg.targets[i].key = sel.value;
      save();
    }));
    root.querySelectorAll('[data-goal-field]').forEach(inp => inp.addEventListener('change', () => {
      const i = +inp.getAttribute('data-gidx');
      const f = inp.getAttribute('data-goal-field');
      const v = parseFloat(inp.value);
      if (cfg.targets[i]) cfg.targets[i][f] = isFinite(v) && v > 0 ? v : 0;
      save();
    }));
    root.querySelectorAll('[data-goal-del]').forEach(btn => btn.addEventListener('click', () => {
      cfg.targets.splice(+btn.getAttribute('data-goal-del'), 1);
      save();
    }));
    const addTarget = document.getElementById('goalAddTarget');
    if (addTarget) addTarget.addEventListener('click', () => {
      cfg.targets.push({ scope: 'shop', key: '', gmv: 0, cost: 0, roi: 0, profit: 0 });
      save();
    });
    root.querySelectorAll('[data-event-date]').forEach(inp => inp.addEventListener('change', () => {
      const e = cfg.events[+inp.getAttribute('data-event-date')];
      if (e) { e.date = inp.value || ''; save(); }
    }));
    root.querySelectorAll('[data-event-name]').forEach(inp => inp.addEventListener('change', () => {
      const e = cfg.events[+inp.getAttribute('data-event-name')];
      if (e) { e.name = inp.value || ''; save(); }
    }));
    root.querySelectorAll('[data-event-del]').forEach(btn => btn.addEventListener('click', () => {
      cfg.events.splice(+btn.getAttribute('data-event-del'), 1);
      save();
    }));
    const addEvent = document.getElementById('eventAdd');
    if (addEvent) addEvent.addEventListener('click', () => {
      cfg.events.push({ date: '', name: '' });
      save();
    });
  }

  W.renderFocus = function () { return W.withScroll(renderFocusImpl); };
  function renderFocusImpl() {
    const root = document.getElementById('view-focus');
    if (!root) return;
    W._colCfgContext = null;
    W._focusTables = {};
    focusInitRange();
    const tab = W.ui.focusTab || 'stars';
    const isStars = tab === 'stars';
    const isBudget = tab === 'budget';
    const isBlocked = tab === 'blocked';
    const isOps = tab === 'ops';
    const isGoals = tab === 'goals';
    const isAlert = !isStars && !isBudget && !isBlocked && !isOps && !isGoals;
    const cols = focusCols();
    const stars = visibleStarList();
    const condCount = alertCfg().rules.filter(r => r.on).length;
    let hint, title;
    if (isStars) { hint = stars.length + ' 个计划 · 指标按上方统计区间合计（已细分到单元 / 宝贝）'; title = '重点关注对象'; }
    else if (isBudget) { hint = '按相邻周期估算边际投产，辅助预算决策'; title = '预算决策建议'; }
    else if (isGoals) { hint = '月度/活动期目标 · 时间进度与预算节奏'; title = '目标与预算进度'; }
    else if (isBlocked) { hint = blockedObjectsList().length + ' 个已屏蔽对象 · 仅隐藏显示，不影响数值计算'; title = '关停计划'; }
    else if (isOps) { hint = Object.keys(W.planOps()).filter(k => W.planOpOf(k).trim()).length + ' 条优化操作记录（按单元ID/计划ID保存）· 填操作日期自动对比前后 3/7 天效果'; title = '优化操作'; }
    else { hint = alertList().length + ' 个异常计划 · 计划维度'; title = '异常预警'; }
    const searchId = isStars ? 'focus-search' : (isBudget ? 'budget-search' : (isBlocked ? 'blocked-search' : (isOps ? 'ops-search' : (isGoals ? '' : 'alert-search'))));
    const searchVal = isStars ? W.ui.focusSearch : (isBudget ? (W.ui.budgetSearch || '') : (isBlocked ? (W.ui.blockedSearch || '') : (isOps ? (W.ui.opsSearch || '') : W.ui.alertSearch)));

    let body;
    if (isBudget) {
      body = budgetTableHTML();
    } else if (isGoals) {
      body = goalsPageHTML();
    } else if (isStars) {
      if (!stars.length) {
        body = W.starList().length
          ? '<div class="empty" style="padding:60px 20px"><div class="big">重点关注的计划已全部屏蔽</div>可到「关停计划」页取消屏蔽'
          : '<div class="empty" style="padding:60px 20px"><div class="big">还没有重点关注的计划</div>'
            + '在「推广分析」的计划ID页面点 ☆ 即可收藏，之后在这里持续关注'
            + '<div style="margin-top:14px"><button class="btn primary" data-view-link="drill">去推广分析</button></div></div>';
      } else {
        body = starsTableHTML();
      }
    } else if (isBlocked) {
      body = blockedTableHTML();
    } else if (isOps) {
      body = opsTableHTML();
    } else {
      const list = alertList();
      const alertCols = cols.map(c => {
        if (c.k === 'cartCost' || c.k === 'consultCost' || c.k === 'dealCost') {
          return Object.assign({}, c, { get: x => alertCostVal(x, c.k) });
        }
        return c;
      });
      const diagCol = { k: '_diag', t: '诊断', minW: 70, get: x => (W.ui.diagPid === x.pid ? 1 : 0), html: x => '<button class="btn sm diag-btn" data-diag="' + esc(x.pid) + '">' + (W.ui.diagPid === x.pid ? '收起' : '诊断') + '</button>' };
      const allCols = [focusStarCol()].concat(alertCols, [diagCol, focusBlockCol()]);
      W._colCfgContext = { scope: 'focus:alert', cols: allCols };
      const showCols = W.applyColConfig(allCols, 'focus:alert');
      focusSortList(list, allCols, W.ui.alertSort);
      W._focusTables.alert = { list, cols: showCols };
      const rowHtmls = list.map(x => {
        const open = W.ui.diagPid === x.pid;
        const starred = W.isStarred(x.pid);
        const main = '<tr class="alert-row' + (open ? ' diag-open' : '') + (starred ? ' starred' : '') + '">'
          + focusRowCells(showCols, x, true) + '</tr>';
        return main + (open ? '<tr class="diag-detail"><td colspan="' + showCols.length + '">' + diagnosePlan(x.pid) + '</td></tr>' : '');
      });
      let rows = rowHtmls.join('');
      if (W.getPeriodChg && W.getPeriodChg()) {
        const pr = W.prevPeriodRange(W.ui.focusFrom, W.ui.focusTo);
        if (pr) {
          const pchgPrev = new Map();
          for (const po of focusAgg(false, pr).values()) pchgPrev.set(po.pid, W.metrics(po.sums));
          rows = list.map((x, i) => rowHtmls[i] + W.pchgRowHTML(x, pchgPrev.get(x.pid) || null, showCols)).join('');
        }
      }
      body = alertCondHTML()
        + '<div class="table-wrap"><table class="data' + (focusHasWidths('alert') ? ' fixed' : '') + '" data-wscope="focus:alert"><thead><tr>' + focusHeadHTML(showCols, W.ui.alertSort, 'alert') + '</tr></thead><tbody>'
        + (rows || '<tr><td colspan="' + showCols.length + '"><div class="empty">' + (condCount ? '没有符合条件的异常计划' : '请勾选预警条件') + '</div></td></tr>')
        + '</tbody></table></div>';
    }

    const tabsHTML = '<div class="cat-tabs">'
      + '<button class="cat-tab' + (isStars ? ' active' : '') + '" data-ftab="stars">重点关注</button>'
      + '<button class="cat-tab' + (isAlert ? ' active' : '') + '" data-ftab="alert">异常预警</button>'
      + '<button class="cat-tab' + (isBudget ? ' active' : '') + '" data-ftab="budget">预算建议</button>'
      + '<button class="cat-tab' + (isGoals ? ' active' : '') + '" data-ftab="goals">目标预算</button>'
      + '<button class="cat-tab' + (isBlocked ? ' active' : '') + '" data-ftab="blocked">关停计划</button>'
      + '<button class="cat-tab' + (isOps ? ' active' : '') + '" data-ftab="ops">优化操作</button>'
      + '</div>';

    root.innerHTML = '<div class="quick-card">' + focusQuickHTML() + '</div>'
      + '<div class="panel">'
      + '<div class="panel-head"><div class="panel-title">' + title + ' <span class="hint">' + esc(hint) + '</span></div>'
      + '<div class="panel-actions">'
        + W.colConfigBtnHTML()
        + '<button class="btn sm" id="focusExport" onclick="W.exportFocusTab()">导出 CSV</button>'
        + ((isBudget || isGoals) ? '' : '<div class="search">'
          + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>'
          + '<input id="' + searchId + '" placeholder="' + (isBlocked ? '搜索计划ID / 计划名字 / 宝贝ID / 场景' : '搜索计划ID / 计划名字 / 场景') + '" value="' + esc(searchVal) + '">'
          + '</div>')
        + '</div>'
      + '</div>'
      + tabsHTML
      + ((isBudget || isGoals) ? '' : '<div class="profit-hint hint-line" style="padding:6px 20px 0">* 真实/保本投产比为毛利率 ' + (W.roiCfg.margin * 100).toFixed(0) + '%、退款率 ' + (W.roiCfg.refund * 100).toFixed(0) + '% 口径估算，可在顶部折线图图标处修改。</div>')
      + body
      + '</div>';

    bindFocus();
  }

  /* ---------- 重点关注 6 个分页统一导出 CSV ---------- */
  const FOCUS_EXPORT_NAME = {
    stars: '重点关注对象', alert: '异常预警', budget: '预算建议',
    goals: '目标预算', blocked: '关停计划', ops: '优化操作'
  };

  // 这些列是页面内的操作按钮，导出时跳过
  const FOCUS_EXPORT_SKIP_KEYS = { act: 1, del: 1, _diag: 1, __fblock: 1, __bact: 1 };

  // 取一列的原始值（用于 CSV）；html 列取 get() 的文本，数值列按类型输出
  function focusExportVal(col, x) {
    if (col.k === '__fstar') return W.isStarred(x.pid) ? '是' : '否';
    let v;
    if (typeof col.get === 'function') v = col.get(x);
    else v = '';
    if (v && typeof v === 'object' && v.size !== undefined) v = [...v].join(', ');
    if (v === null || v === undefined) return '';
    if (typeof v === 'string') return v;
    if (!isFinite(v)) return '';
    // 百分比列 ×100，其余保留两位
    if (/ctr|cvr|Rate|rate|Prog|prog/.test(String(col.k))) return (v * 100).toFixed(2);
    return Math.round(v * 100) / 100;
  }

  function focusExportFile(sections, tabName) {
    const from = W.ui.focusFrom, to = W.ui.focusTo;
    if (!sections || !sections.length) { W.toast('当前分页没有可导出的数据'); return; }
    const blocks = [];
    let usable = 0;
    sections.forEach(sec => {
      if (!sec.list || !sec.list.length) return;
      // 去重同名列（如 ops 页的「单元ID」出现两次），并跳过页面操作列
      const seenTitle = new Set();
      const cols = sec.cols.filter(c => {
        if (FOCUS_EXPORT_SKIP_KEYS[c.k]) return false;
        const t = String(c.t || '').replace(/\*$/, '');
        if (t && seenTitle.has(t)) return false;
        if (t) seenTitle.add(t);
        return true;
      });
      if (!cols.length) return;
      if (usable) blocks.push([]);
      usable++;
      if (sections.length > 1 && sec.title) blocks.push([sec.title]);
      blocks.push(cols.map(c => String(c.t || '').replace(/\*$/, '')));
      sec.list.forEach(x => blocks.push(cols.map(c => focusExportVal(c, x))));
    });
    if (!usable) { W.toast('当前分页没有可导出的数据'); return; }
    const lines = blocks.map(r => r.map(v => {
      const s = String(v == null ? '' : v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(','));
    W.download('重点关注_' + tabName + '_' + (from || '全部') + '_' + (to || '') + '_' + new Date().toISOString().slice(0, 10) + '.csv',
      '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    W.toast('已导出「' + tabName + '」' + (sections.length > 1 ? '（' + usable + ' 张表）' : ' ' + sections[0].list.length + ' 行'));
  }

  function exportFocusTab() {
    const tab = W.ui.focusTab || 'stars';
    const tables = W._focusTables || {};
    const name = FOCUS_EXPORT_NAME[tab] || '重点关注';
    if (tab === 'goals') {
      const g = tables.goals;
      if (!g) { W.toast('当前分页没有可导出的数据'); return; }
      focusExportFile([
        { title: '目标设置', list: g.targets.list, cols: g.targets.cols },
        { title: '目标进度', list: g.progress.list, cols: g.progress.cols },
        { title: '大促节点', list: g.events.list, cols: g.events.cols }
      ], name);
      return;
    }
    const t = tables[tab];
    if (!t) { W.toast('当前分页没有可导出的数据'); return; }
    focusExportFile([t], name);
  }

  W.exportFocusTab = exportFocusTab;

  function bindFocus() {
    const root = document.getElementById('view-focus');
    if (!root) return;
    if (W.bindPeriodChgClick) W.bindPeriodChgClick();
    root.querySelectorAll('[data-ftab]').forEach(b => b.addEventListener('click', () => {
      W.ui.focusTab = b.getAttribute('data-ftab');
      W.ui.diagPid = null;
      W.renderFocus();
    }));
    root.querySelectorAll('[data-diag]').forEach(b => b.addEventListener('click', () => {
      const pid = b.getAttribute('data-diag');
      W.ui.diagPid = (W.ui.diagPid === pid) ? null : pid;
      W.renderFocus();
    }));
    root.querySelectorAll('[data-fpreset]').forEach(b => b.addEventListener('click', () => {
      const mode = b.getAttribute('data-fpreset');
      if (mode === 'custom') { W.ui.focusCustomOpen = true; W.renderFocus(); return; }
      if (mode === 'day') {
        const d = W.defaultDay ? W.defaultDay() : (W.data.dates[W.data.dates.length - 1] || null);
        if (d) { W.ui.focusFrom = d; W.ui.focusTo = d; W.ui.focusDateMode = 'day'; }
      } else {
        const r = W.presetRange(mode);
        W.ui.focusFrom = r[0];
        W.ui.focusTo = r[1];
        W.ui.focusDateMode = mode;
      }
      W.ui.focusCustomOpen = false;
      W.renderFocus();
    }));
    root.querySelectorAll('[data-fshift]').forEach(b => b.addEventListener('click', () => {
      const dir = parseInt(b.getAttribute('data-fshift'), 10);
      if (W.ui.focusDateMode === 'week' && W.ui.focusFrom) {
        if (!W.canShiftWeek(W.ui.focusFrom, dir)) return;
        const nr = W.weekShiftRange(W.ui.focusFrom, dir);
        W.ui.focusFrom = nr[0]; W.ui.focusTo = nr[1];
        W.renderFocus();
        return;
      }
      if (W.ui.focusDateMode !== 'day' || !W.ui.focusFrom) return;
      const ds = W.data.dates;
      const i = ds.indexOf(W.ui.focusFrom);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= ds.length) return;
      W.ui.focusFrom = W.ui.focusTo = ds[j];
      W.renderFocus();
    }));
    const apply = root.querySelector('[data-fapply]');
    if (apply) apply.addEventListener('click', () => {
      const a = document.getElementById('focus-quick-from');
      const b = document.getElementById('focus-quick-to');
      if (!a || !b || !a.value || !b.value) { W.toast('请选择开始和结束日期'); return; }
      let from = a.value, to = b.value;
      if (from > to) { const t = from; from = to; to = t; }
      W.ui.focusFrom = from;
      W.ui.focusTo = to;
      W.ui.focusDateMode = 'custom';
      W.ui.focusCustomOpen = false;
      W.renderFocus();
    });
    const ftab = W.ui.focusTab;
    const searchId = ftab === 'stars' ? 'focus-search' : (ftab === 'budget' ? 'budget-search' : (ftab === 'blocked' ? 'blocked-search' : (ftab === 'ops' ? 'ops-search' : (ftab === 'goals' ? null : 'alert-search'))));
    const search = searchId ? document.getElementById(searchId) : null;
    bindRealtimeSearch(search, () => {
      const el = document.getElementById(searchId);
      if (!el) return;
      if (searchId === 'focus-search') W.ui.focusSearch = el.value;
      else if (searchId === 'budget-search') W.ui.budgetSearch = el.value;
      else if (searchId === 'blocked-search') W.ui.blockedSearch = el.value;
      else if (searchId === 'ops-search') W.ui.opsSearch = el.value;
      else W.ui.alertSearch = el.value;
      W.renderFocus();
      const nel = document.getElementById(searchId);
      if (nel) { nel.focus(); nel.setSelectionRange(nel.value.length, nel.value.length); }
    });
    const ftabNow = W.ui.focusTab || 'stars';
    const fsSort = { stars: W.ui.focusSort, alert: W.ui.alertSort, budget: W.ui.budgetSort, ops: W.ui.opsSort, blocked: W.ui.blockedSort }[ftabNow];
    const ccb = root.querySelector('[data-colconfig]');
    if (ccb) ccb.addEventListener('click', e => {
      e.stopPropagation();
      const ctx = W._colCfgContext;
      if (!ctx) return;
      W.openColConfig(ccb, ctx.scope, ctx.cols, () => W.renderFocus());
    });
    if (fsSort) W.bindSortClicks(root, 'data-fsort', fsSort, () => W.renderFocus());
    if (ftabNow === 'blocked') W.bindSortClicks(root, 'data-fusort', W.ui.blockedUnitSort, () => W.renderFocus());
    if (ftabNow === 'goals') {
      W.bindSortClicks(root, 'data-gsort-targets', W.ui.goalSort.targets, () => W.renderFocus());
      W.bindSortClicks(root, 'data-gsort-progress', W.ui.goalSort.progress, () => W.renderFocus());
      W.bindSortClicks(root, 'data-gsort-events', W.ui.goalSort.events, () => W.renderFocus());
    }
    root.querySelectorAll('[data-unstar]').forEach(b => b.addEventListener('click', () => {
      W.toggleStar(b.getAttribute('data-unstar'));
    }));
    root.querySelectorAll('[data-fstar]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      W.toggleStar(b.getAttribute('data-fstar'), b.getAttribute('data-scene'), b.getAttribute('data-pname'));
    }));
    root.querySelectorAll('[data-blockpid]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      W.toggleBlocked(b.getAttribute('data-blockpid'), b.getAttribute('data-scene'), b.getAttribute('data-pname'));
    }));
    root.querySelectorAll('[data-blockuid]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const attr = b.getAttribute('data-blocksids') || '';
      const sids = attr ? attr.split(',').filter(Boolean) : [''];
      W.toggleBlockedUnit(b.getAttribute('data-blockuid'), sids, b.getAttribute('data-pid'), b.getAttribute('data-pname'), b.getAttribute('data-un'), b.getAttribute('data-scene'));
    }));
    root.querySelectorAll('[data-blocksid]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      W.toggleBlockedUnit('', [b.getAttribute('data-blocksid')], b.getAttribute('data-pid'), b.getAttribute('data-pname'), '', b.getAttribute('data-scene') || '');
    }));
    root.querySelectorAll('[data-unblockcombo]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      W.unblockBlockedCombo(b.getAttribute('data-pid'), b.getAttribute('data-sid'), b.getAttribute('data-uid'));
    }));
    root.querySelectorAll('[data-oppid]').forEach(inp => {
      inp.addEventListener('click', e => e.stopPropagation());
      inp.addEventListener('input', () => W.setPlanOp(inp.getAttribute('data-oppid'), inp.value, false));
      inp.addEventListener('change', () => {
        W.setPlanOp(inp.getAttribute('data-oppid'), inp.value, true);
        if ((W.ui.focusTab || 'stars') === 'ops') W.renderFocus();
      });
    });
    root.querySelectorAll('[data-opdate]').forEach(inp => inp.addEventListener('change', () => {
      W.setPlanOpDate(inp.getAttribute('data-opdate'), inp.value, true);
      W.renderFocus();
    }));
    const saveAlert = () => { W.persist(); W.renderFocus(); };
    root.querySelectorAll('[data-arule-on]').forEach(cb => cb.addEventListener('change', () => {
      const i = +cb.getAttribute('data-arule-on');
      const c = alertCfg();
      if (c.rules[i]) c.rules[i].on = cb.checked;
      saveAlert();
    }));
    root.querySelectorAll('[data-arule-metric]').forEach(sel => sel.addEventListener('change', () => {
      const i = +sel.getAttribute('data-arule-metric');
      const c = alertCfg();
      if (c.rules[i]) c.rules[i].metric = sel.value;
      saveAlert();
    }));
    root.querySelectorAll('[data-arule-op]').forEach(sel => sel.addEventListener('change', () => {
      const i = +sel.getAttribute('data-arule-op');
      const c = alertCfg();
      if (c.rules[i]) c.rules[i].op = sel.value;
      saveAlert();
    }));
    root.querySelectorAll('[data-arule-val]').forEach(inp => inp.addEventListener('change', () => {
      const i = +inp.getAttribute('data-arule-val');
      const c = alertCfg();
      const v = parseFloat(inp.value);
      if (c.rules[i]) c.rules[i].value = isFinite(v) ? v : 0;
      saveAlert();
    }));
    root.querySelectorAll('[data-arule-del]').forEach(btn => btn.addEventListener('click', () => {
      const i = +btn.getAttribute('data-arule-del');
      const c = alertCfg();
      c.rules.splice(i, 1);
      saveAlert();
    }));
    const addRuleBtn = document.getElementById('alertAddRule');
    if (addRuleBtn) addRuleBtn.addEventListener('click', () => {
      const c = alertCfg();
      c.rules.push({ metric: 'roi', op: 'lt', value: 2, on: true });
      saveAlert();
    });
    const catSel = root.querySelector('[data-afilter-cat]');
    if (catSel) catSel.addEventListener('change', () => { alertCfg().cat = catSel.value; saveAlert(); });
    const tagSel = root.querySelector('[data-afilter-tag]');
    if (tagSel) tagSel.addEventListener('change', () => { alertCfg().tag = tagSel.value; saveAlert(); });
    const qbtn = document.getElementById('alertQuery');
    if (qbtn) qbtn.addEventListener('click', () => W.renderFocus());
    if (ftabNow === 'goals') bindGoals(root);
    root.querySelectorAll('table.data[data-wscope]').forEach(t => W.tblBind(t, t.getAttribute('data-wscope'), () => W.renderFocus()));
  }

  /* ============ 指标口径设置（设置 → 通用） ============ */
  W.openRoiCfg = function openRoiCfg() {
    if (W.openSettings) W.openSettings('general');
  }
  function closeRoiCfg() {
    if (W.closeSettings) W.closeSettings();
  }
  function bindRoiCfg() {
    const btn = document.getElementById('roiCfgBtn');
    if (btn) btn.addEventListener('click', W.openRoiCfg);
    const reset = document.getElementById('roiCfgReset');
    if (reset) reset.addEventListener('click', () => {
      W.roiCfg = { margin: 0.3, refund: 0.1, enabled: true };
      W.saveRoiCfg();
      W.openRoiCfg();
      W.toast('已重置为默认口径');
      refreshAfterMetricChange();
    });
    const save = document.getElementById('roiCfgSave');
    if (save) save.addEventListener('click', () => {
      const mi = document.getElementById('roiMargin'), rf = document.getElementById('roiRefund');
      let margin = parseFloat((mi && mi.value) || '0'), refund = parseFloat((rf && rf.value) || '0');
      if (!isFinite(margin) || margin < 0) margin = 0;
      if (!isFinite(refund) || refund < 0) refund = 0;
      margin = Math.min(100, margin) / 100;
      refund = Math.min(100, refund) / 100;
      W.roiCfg.margin = margin;
      W.roiCfg.refund = refund;
      W.roiCfg.enabled = true;
      W.saveRoiCfg();
      closeRoiCfg();
      W.toast('口径已保存：毛利率 ' + (margin * 100).toFixed(1) + '% / 退款率 ' + (refund * 100).toFixed(1) + '%');
      refreshAfterMetricChange();
    });
    bindPackageClear();
  }

  /* ---------- 设置 → 打包分发：清空店铺数据 / 恢复 ---------- */
  function pkgRefreshUI() {
    // 不要调用 loadAi：它会重新播撒内置提示词/技能，导致刚清空的内容又出现
    try { if (W.updateModelChip) W.updateModelChip(); } catch (e) { /* ignore */ }
    try { if (W.renderShopSwitch) W.renderShopSwitch(); } catch (e) { /* ignore */ }
    try { if (W.updateSummary) W.updateSummary(); } catch (e) { /* ignore */ }
    try { if (W.setView) W.setView('import'); } catch (e) { /* ignore */ }
  }
  function pkgStatus(msg, isErr) {
    const el = document.getElementById('pkgStatus');
    if (!el) return;
    el.textContent = msg || '';
    el.style.color = isErr ? 'var(--bad)' : '';
  }
  function bindPackageClear() {
    const clearBtn = document.getElementById('pkgClearBtn');
    if (clearBtn) clearBtn.addEventListener('click', async () => {
      const shops = (W.shops || []).length;
      const rows = (W.shops || []).reduce((n, s) => n + ((s.data && s.data.rows) || []).length, 0);
      const ok = confirm('将清空本机保存的店铺数据（' + shops + ' 个店铺、' + rows.toLocaleString('zh-CN') + ' 行报表明细，以及分类、记事本、AI 模型配置与对话），并清空 data/seed.js 里的内置商品分类。\n\n会先自动下载一份完整备份，之后可用「恢复清空前数据」找回。\n\n确定继续？');
      if (!ok) return;
      clearBtn.disabled = true;
      try {
        const r = await W.clearAndBackupForPackage();
        let msg = '已清空 ' + r.count + ' 个店铺，备份已下载：' + r.name + '（' + (r.size / 1024).toFixed(0) + ' KB）。';
        if (r.seed && r.seed.ok) {
          msg += ' 内置分类已清空' + (r.seed.backup ? '（原文件已备份到 data/seed-backup/' + r.seed.backup + '）' : '') + '。';
        } else if (r.seed && r.seed.skipped) {
          msg += ' 内置分类未处理：请用「启动.bat」打开本工具后再清空。';
        } else if (r.seed && r.seed.error) {
          msg += ' 内置分类清空失败：' + r.seed.error;
        }
        msg += ' 现在可以复制整个文件夹发给别人了。';
        pkgStatus(msg);
        W.toast('已清空店铺数据，备份已下载');
        setTimeout(pkgRefreshUI, 50);
      } catch (e) {
        pkgStatus('清空失败：' + (e.message || e), true);
      } finally {
        clearBtn.disabled = false;
      }
    });

    const restoreBtn = document.getElementById('pkgRestoreBtn');
    const fileInput = document.getElementById('pkgRestoreFile');
    if (restoreBtn && fileInput) {
      restoreBtn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', async () => {
        const f = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (!f) return;
        if (!confirm('用「' + f.name + '」覆盖当前数据？当前数据会被替换。\n\n同时会从 data/seed-backup/ 恢复内置商品分类（如果之前清空过）。')) return;
        restoreBtn.disabled = true;
        try {
          const r = await W.restorePackageBackup(f);
          const seed = await W.pkgSeedApi('restore');
          let msg = '已恢复 ' + r.shops + ' 个店铺，共 ' + r.rows.toLocaleString('zh-CN') + ' 行。';
          if (r.aiRestored) msg += ' AI 模型配置已一并恢复。';
          if (seed && seed.ok) msg += ' 内置分类已从 data/seed-backup/' + seed.file + ' 恢复，刷新页面后生效。';
          else if (seed && seed.error && !seed.skipped) msg += ' 内置分类恢复提示：' + seed.error;
          pkgStatus(msg);
          W.toast('数据已恢复');
          // 恢复后需要重新读一次 AI 配置，界面才会显示恢复的模型
          if (r.aiRestored && W.reloadAiState) { try { W.reloadAiState(); } catch (e) { /* ignore */ } }
          setTimeout(pkgRefreshUI, 50);
        } catch (e) {
          pkgStatus('恢复失败：' + (e.message || e), true);
        } finally {
          restoreBtn.disabled = false;
        }
      });
    }
  }
  function refreshAfterMetricChange() {
    if (W.ui.view === 'drill' && W.renderDrill) W.renderDrill();
    else if (W.ui.view === 'focus' && W.renderFocus) W.renderFocus();
    else if (W.ui.view === 'overview' && W.renderOverview) W.renderOverview();
    else if (W.ui.view === 'ranking' && W.renderRanking) W.renderRanking();
    else if (W.ui.view === 'shops' && W.renderShops) W.renderShops();
    else if (W.ui.view === 'categories' && W.renderCategories) W.renderCategories();
  }

  /* ============ 多店铺切换 ============ */
  let _renameShopId = null;
  function renderShopSwitch() {
    const nameEl = document.getElementById('shopName');
    if (nameEl) nameEl.textContent = (W.shopManager.current() || {}).name || '默认店铺';
    const list = document.getElementById('shopList');
    if (!list) return;
    list.innerHTML = W.shops.map(s => {
      const rows = Array.isArray(s.data && s.data.rows) ? s.data.rows.length : 0;
      const active = s.id === W.currentShopId;
      return '<div class="shop-item' + (active ? ' active' : '') + '" data-shop="' + esc(s.id) + '">'
        + '<button class="shop-item-main" data-shop-go="' + esc(s.id) + '">'
        + '<span class="shop-dot"></span><span class="shop-item-name">' + esc(s.name) + '</span>'
        + '<span class="shop-item-rows">' + rows.toLocaleString('zh-CN') + ' 行</span></button>'
        + '<button class="shop-item-edit" data-shop-rename="' + esc(s.id) + '" title="重命名">✎</button>'
        + '<button class="shop-item-del" data-shop-del="' + esc(s.id) + '" title="删除店铺">×</button>'
        + '</div>';
    }).join('');
  }
  W.renderShopSwitch = renderShopSwitch;

  function closeShopPop() {
    const p = document.getElementById('shopPop');
    if (p) p.classList.add('hidden');
  }
  function afterShopChanged(msg, view) {
    W.resetSel();
    W.ui.focusFrom = null; W.ui.focusTo = null; W.ui.diagPid = null;
    W.ui.ovFrom = null; W.ui.ovTo = null;
    W.ui.rankFrom = null; W.ui.rankTo = null; W.ui.rankKind = ''; W.ui.rankStage = ''; W.ui.rankSearch = ''; W.ui.rankOnlyLoss = false;
    W.ui.rankTab = 'goods';
    W.ui.geoOpen = '';
    W.ui.geoCitySort = { k: 'cost', dir: 'desc' };
    W.ui.shopsMode = 'all';
    W.ui.budgetSearch = ''; W.ui.focusSearch = ''; W.ui.alertSearch = '';
    W.ui.catSearch = ''; W.ui.catFilter = '';
    renderShopSwitch();
    W.updateSummary();
    W.setView(view || (W.data.rows.length ? 'overview' : 'import'));
    if (msg) W.toast(msg);
  }
  W.switchShop = async function (id) {
    closeShopPop();
    if (id === W.currentShopId) return;
    if (!W.shopManager.activate(id)) return;
    await W.persist();
    afterShopChanged('已切换到店铺：' + W.shopManager.current().name);
  };
  function openRenameShop(id) {
    const shop = W.shops.find(s => s.id === id);
    if (!shop) return;
    _renameShopId = id;
    const inp = document.getElementById('shopRenameInput');
    if (inp) inp.value = shop.name;
    const m = document.getElementById('shopRenameModal');
    if (m) m.classList.remove('hidden');
    closeShopPop();
  }
  function bindShopSwitch() {
    const btn = document.getElementById('shopCurrent');
    if (btn) btn.addEventListener('click', e => {
      e.stopPropagation();
      renderShopSwitch();
      const p = document.getElementById('shopPop');
      if (p) p.classList.toggle('hidden');
    });
    const pop = document.getElementById('shopPop');
    if (pop) pop.addEventListener('click', e => e.stopPropagation());
    document.addEventListener('click', () => closeShopPop());
    const list = document.getElementById('shopList');
    if (list) list.addEventListener('click', async e => {
      const go = e.target.closest('[data-shop-go]');
      if (go) { await W.switchShop(go.getAttribute('data-shop-go')); return; }
      const rn = e.target.closest('[data-shop-rename]');
      if (rn) { openRenameShop(rn.getAttribute('data-shop-rename')); return; }
      const del = e.target.closest('[data-shop-del]');
      if (del) {
        const id = del.getAttribute('data-shop-del');
        const shop = W.shops.find(s => s.id === id);
        if (!shop) return;
        if (W.shops.length <= 1) { W.toast('至少要保留一个店铺'); return; }
        if (!confirm('删除店铺「' + shop.name + '」？该店铺的所有数据、分类、设置都会被删除，且无法恢复。')) return;
        W.shopManager.syncCurrent();
        W.shopManager.remove(id);
        W.data = W.decode(W.shopManager.current().data);
        W.applyClassCache();
        await W.persist();
        afterShopChanged('已删除店铺：' + shop.name);
      }
    });
    const add = document.getElementById('shopAdd');
    if (add) add.addEventListener('click', async () => {      const name = (prompt('新店铺名称（例如：XX旗舰店）') || '').trim();
      if (!name) return;
      W.shopManager.create(name);
      await W.persist();
      afterShopChanged('已新建店铺：' + name);
    });
    const cmp = document.getElementById('shopCompare');
    if (cmp) cmp.addEventListener('click', () => { closeShopPop(); W.setView('shops'); });
    const rc = document.getElementById('shopRenameClose');
    if (rc) rc.addEventListener('click', () => { document.getElementById('shopRenameModal').classList.add('hidden'); });
    const rcancel = document.getElementById('shopRenameCancel');
    if (rcancel) rcancel.addEventListener('click', () => { document.getElementById('shopRenameModal').classList.add('hidden'); });
    const rsave = document.getElementById('shopRenameSave');
    if (rsave) rsave.addEventListener('click', async () => {
      const inp = document.getElementById('shopRenameInput');
      const name = ((inp && inp.value) || '').trim();
      if (!name) { W.toast('请输入店铺名称'); return; }
      W.shopManager.rename(_renameShopId, name);
      document.getElementById('shopRenameModal').classList.add('hidden');
      renderShopSwitch();
      await W.persist();
      W.toast('已重命名为：' + name);
    });
  }

  /* ============ 排行榜（商品 / 计划 / 单元 / 内容） ============ */
  W.ui.rankMode = 'd7';
  W.ui.rankFrom = null;
  W.ui.rankTo = null;
  W.ui.rankCustomOpen = false;
  W.ui.rankSearch = '';
  W.ui.rankKind = '';
  W.ui.rankStage = '';
  W.ui.rankOnlyLoss = false;
  W.ui.rankSort = { k: 'cost', dir: 'desc' };
  W.ui.rankTab = 'goods';
  W.ui.kwRoot = true;
  W.ui.geoMetric = 'roi';
  W.ui.geoOpen = '';
  W.ui.geoCitySort = { k: 'cost', dir: 'desc' };
  const RANK_TABS = [['goods', '商品排行'], ['plan', '计划排行'], ['unit', '单元排行'], ['channel', '渠道排行'], ['video', '短视频排行'], ['keyword', '关键词排行'], ['aud', '人群排行'], ['creative', '创意排行'], ['geo', '地域排行']];
  const RANK_TAB_HINT = {
    goods: '按宝贝ID汇总全部场景/计划',
    plan: '按计划ID汇总',
    unit: '按单元ID汇总（仅含单元级报表的计划）',
    channel: '按营销渠道（场景）汇总：货品全站推广、关键词推广、人群推广、内容营销短视频、超级短视频等',
    video: '来自内容报表/短视频场景，按内容（主体ID、主体名称）汇总',
    keyword: '来自关键词报表（到单元级），按词根/关键词汇总花费、投产比、加购成本；可导出否词候选',
    aud: '来自人群报表，人群包效率对比（花费、投产比、加购成本等）',
    creative: '来自创意报表，重点对比点击率、加购率、加购成本',
    geo: '来自地域报表，按商品种类把各计划的地域合并，每个品类一张热力图 + 投放建议'
  };
  const RANK_IMPORT_TIP = {
    keyword: ['还没有关键词报表数据', '把万相台「关键词报表」拖进「数据导入」，这里会按单元/词根汇总关键词效率，并支持导出否词候选'],
    aud: ['还没有人群报表数据', '把万相台「人群报表」拖进「数据导入」，这里会对比各人群包的花费、投产比、加购成本'],
    creative: ['还没有创意报表数据', '把万相台「创意报表」拖进「数据导入」，这里会对比创意点击率、加购率、加购成本'],
    geo: ['还没有地域报表数据', '把万相台「地域报表」拖进「数据导入」，这里会按商品种类合并地域并生成热力图和投放建议']
  };
  function kwRootOf(kw) {
    const s = String(kw || '').trim();
    return s.split(/[\s,，、\/|]+/)[0] || s;
  }

  function rankTab() {
    return RANK_TABS.some(t => t[0] === W.ui.rankTab) ? W.ui.rankTab : 'goods';
  }

  function rankRange() {
    const mode = W.ui.rankMode;
    if (mode === 'all') return { from: null, to: null };
    if (mode === 'day') {
      if (!W.ui.rankFrom || !W.ui.rankTo || W.ui.rankFrom !== W.ui.rankTo) {
        const d = W.defaultDay ? W.defaultDay() : (W.data.dates[W.data.dates.length - 1] || null);
        W.ui.rankFrom = d; W.ui.rankTo = d;
      }
      return { from: W.ui.rankFrom, to: W.ui.rankTo };
    }
    if (!W.ui.rankFrom || !W.ui.rankTo) {
      const r = W.presetRange(mode === 'week' ? 'week' : (mode === 'custom' ? 'd7' : mode));
      W.ui.rankFrom = r[0];
      W.ui.rankTo = r[1];
    }
    return { from: W.ui.rankFrom, to: W.ui.rankTo };
  }

  // 与推广分析顶部统计区间保持一致：近7天 / 近15天 / 近30天 / 日 / 周 / 自定义（日、周可左右切换）
  function rankQuickHTML() {
    const ds = W.data.dates;
    const mode = W.ui.rankMode, from = W.ui.rankFrom, to = W.ui.rankTo;
    const presets = [['d7', '近7天'], ['d15', '近15天'], ['d30', '近30天'], ['day', '日'], ['week', '周'], ['custom', '自定义']];
    const active = W.ui.rankCustomOpen ? 'custom' : mode;
    const chips = presets.map(p => '<button class="chip' + (active === p[0] ? ' active' : '') + '" data-rpreset="' + p[0] + '">' + p[1] + '</button>').join('');
    const rangeText = from ? '统计区间：<b>' + esc(W.rangeLabel(from, to)) + '</b>' : '统计区间：<b>全部日期</b>';
    const isWeek = mode === 'week';
    const idx = mode === 'day' ? ds.indexOf(from) : -1;
    let canPrev = idx > 0;
    let canNext = idx >= 0 && idx < ds.length - 1;
    if (isWeek) {
      canPrev = W.canShiftWeek(from, -1);
      canNext = W.canShiftWeek(from, 1);
    }
    const arrows = '<span class="quick-arrows">'
      + '<button class="quick-arrow" data-rshift="-1" title="' + (isWeek ? '前一周' : '前一天') + '"' + (canPrev ? '' : ' disabled') + '>' + ARROW_L + '</button>'
      + '<button class="quick-arrow" data-rshift="1" title="' + (isWeek ? '后一周' : '后一天') + '"' + (canNext ? '' : ' disabled') + '>' + ARROW_R + '</button>'
      + '</span>';
    const open = W.ui.rankCustomOpen || mode === 'custom';
    const fromVal = from || (ds[0] || '');
    const toVal = to || (ds[ds.length - 1] || '');
    return '<div class="date-quick"><span class="hint-line">' + rangeText + '</span>'
      + '<span class="quick-chips">' + chips + arrows + (W.periodChgBtnHTML ? W.periodChgBtnHTML() : '') + '</span>'
      + (open ? '<span class="quick-custom">'
        + '<input type="date" id="rank-quick-from" min="' + (ds[0] || '') + '" max="' + (ds[ds.length - 1] || '') + '" value="' + fromVal + '">'
        + '<span class="hint-line">至</span>'
        + '<input type="date" id="rank-quick-to" min="' + (ds[0] || '') + '" max="' + (ds[ds.length - 1] || '') + '" value="' + toVal + '">'
        + '<button class="btn sm primary" data-rapply>应用</button></span>' : '')
      + '</div>';
  }

  function rankCommonCols() {
    return [
      { k: 'cost', t: '花费', num: 1 },
      { k: 'costShare', t: '花费占比', num: 1 },
      { k: 'ctr', t: '点击率', num: 1 },
      { k: 'cvr', t: '点击转化率', num: 1 },
      { k: 'dealAmt', t: '总成交金额', num: 1 },
      { k: 'roi', t: '投产比', num: 1 },
      { k: 'profitRoi', t: '真实投产比*', num: 1 },
      { k: 'breakevenRoi', t: '保本投产比*', num: 1 },
      { k: 'estProfit', t: '预估利润*', num: 1 },
      { k: 'verdict', t: '盈利判断' }
    ];
  }

  function rankCols(tab) {
    if (tab === 'plan') return [
      { k: 'pid', t: '计划ID', cls: 'idcell' },
      { k: 'pname', t: '计划名字' },
      { k: 'scene', t: '场景' },
      { k: 'tag', t: '计划归属' }
    ].concat(rankCommonCols());
    if (tab === 'unit') return [
      { k: 'uid', t: '单元ID', cls: 'idcell' },
      { k: 'uname', t: '单元名字' },
      { k: 'pid', t: '计划ID', cls: 'idcell' },
      { k: 'pname', t: '计划名字' },
      { k: 'scene', t: '场景' }
    ].concat(rankCommonCols());
    if (tab === 'channel') return [
      { k: 'scene', t: '渠道（场景）' },
      { k: 'nPlan', t: '计划数', num: 1 }
    ].concat(rankCommonCols());
    if (tab === 'video') return [
      { k: 'cname', t: '内容名称' },
      { k: 'cid', t: '内容ID', cls: 'idcell' },
      { k: 'scene', t: '场景' },
      { k: 'pname', t: '计划名字' }
    ].concat(rankCommonCols());
    if (tab === 'keyword') {
      const cols = [{ k: 'kw', t: W.ui.kwRoot ? '词根' : '关键词' }];
      if (W.ui.kwRoot) cols.push({ k: 'nKw', t: '关键词数', num: 1 });
      return cols.concat([
        { k: 'nUnit', t: '单元数', num: 1 },
        { k: 'nPlan', t: '计划数', num: 1 },
        { k: 'cost', t: '花费', num: 1 },
        { k: 'costShare', t: '花费占比', num: 1 },
        { k: 'ctr', t: '点击率', num: 1 },
        { k: 'cartCost', t: '加购成本', num: 1 },
        { k: 'cartRate', t: '加购率', num: 1 },
        { k: 'cvr', t: '点击转化率', num: 1 },
        { k: 'dealAmt', t: '总成交金额', num: 1 },
        { k: 'roi', t: '投产比', num: 1 },
        { k: 'profitRoi', t: '真实投产比*', num: 1 },
        { k: 'breakevenRoi', t: '保本投产比*', num: 1 },
        { k: 'verdict', t: '盈利判断' }
      ]);
    }
    if (tab === 'aud') return [
      { k: 'aud', t: '人群名称' },
      { k: 'nPlan', t: '计划数', num: 1 },
      { k: 'cost', t: '花费', num: 1 },
      { k: 'costShare', t: '花费占比', num: 1 },
      { k: 'ctr', t: '点击率', num: 1 },
      { k: 'cartCost', t: '加购成本', num: 1 },
      { k: 'cartRate', t: '加购率', num: 1 },
      { k: 'cvr', t: '点击转化率', num: 1 },
      { k: 'dealAmt', t: '总成交金额', num: 1 },
      { k: 'roi', t: '投产比', num: 1 },
      { k: 'profitRoi', t: '真实投产比*', num: 1 },
      { k: 'breakevenRoi', t: '保本投产比*', num: 1 },
      { k: 'verdict', t: '盈利判断' }
    ];
    if (tab === 'creative') return [
      { k: 'cre', t: '创意名称' },
      { k: 'creId', t: '创意ID', cls: 'idcell' },
      { k: 'nPlan', t: '计划数', num: 1 },
      { k: 'cost', t: '花费', num: 1 },
      { k: 'costShare', t: '花费占比', num: 1 },
      { k: 'ctr', t: '点击率', num: 1 },
      { k: 'cartRate', t: '加购率', num: 1 },
      { k: 'cartCost', t: '加购成本', num: 1 },
      { k: 'dealAmt', t: '总成交金额', num: 1 },
      { k: 'roi', t: '投产比', num: 1 },
      { k: 'verdict', t: '盈利判断' }
    ];
    return [
      { k: 'sid', t: '宝贝ID', cls: 'idcell' },
      { k: 'name', t: '商品名称' },
      { k: 'kind', t: '商品种类' },
      { k: 'stage', t: '生命周期' },
      { k: 'margin', t: '毛利率%', num: 1 },
      { k: 'refund', t: '退款率%', num: 1 }
    ].concat(rankCommonCols());
  }

  function rankList(tab, rangeOverride) {
    const { from, to } = rangeOverride || rankRange();
    const map = new Map();
    const isContentScene = sc => /短视频|内容/.test(sc || '');
    const cr = W.data.contentRows || [];
    const src = tab === 'video'
      ? (cr.length ? cr : W.data.rows.filter(r => isContentScene(r.scene)))
      : tab === 'keyword' ? (W.data.kwRows || [])
        : tab === 'aud' ? (W.data.audRows || [])
          : tab === 'creative' ? (W.data.creRows || [])
            : W.data.rows;
    for (const r of src) {
      if (from && (r.d < from || r.d > to)) continue;
      let key;
      if (tab === 'goods') key = r.sid;
      else if (tab === 'plan') key = r.pid;
      else if (tab === 'unit') key = r.uid;
      else if (tab === 'channel') key = r.scene;
      else if (tab === 'keyword') {
        const kw = String(r.kw || '').trim();
        if (!kw) continue;
        key = W.ui.kwRoot ? kwRootOf(kw) : kw;
      } else if (tab === 'aud') key = r.aud || '';
      else if (tab === 'creative') key = r.creId || r.cre || '';
      else {
        key = r.cid || r.sid || r.cname || r.name || '';
        if (!key && r.pid) key = 'p:' + r.pid;
      }
      if (!key) continue;
      let o = map.get(key);
      if (!o) {
        o = { key, sums: W.blankSums(), sids: new Set(), pids: new Set(), uids: new Set(), scenes: new Set(), kws: new Set(), name: '', pname: '', uname: '', pid: '', scene: '', cid: '', cname: '' };
        map.set(key, o);
      }
      W.addToSums(o.sums, r);
      if (r.sid) o.sids.add(r.sid);
      if (r.pid) o.pids.add(r.pid);
      if (r.uid) o.uids.add(r.uid);
      if (r.scene) o.scenes.add(r.scene);
      if (tab === 'keyword') { if (r.kw) o.kws.add(String(r.kw)); }
      if (tab === 'creative' && !o.cname) o.cname = r.cre || '';
      if (tab === 'goods') { if (!o.name) o.name = W.data.subjects.get(r.sid) || r.name || ''; }
      else if (tab === 'plan') {
        if (!o.pname) o.pname = r.pname || '';
        if (!o.scene) o.scene = r.scene || '';
      } else if (tab === 'unit') {
        if (!o.uname) o.uname = r.un || W.data.units.get(r.uid) || '';
        if (!o.pid) o.pid = r.pid || '';
        if (!o.pname) o.pname = r.pname || '';
        if (!o.scene) o.scene = r.scene || '';
      } else if (tab === 'video') {
        if (!o.cid) o.cid = r.cid || r.sid || '';
        if (!o.cname) o.cname = r.cname || r.name || '';
        if (!o.pname) o.pname = r.pname || '';
        if (!o.scene) o.scene = r.scene || '';
      } else if (!o.scene) o.scene = r.scene || '';
    }
    let totalCost = 0;
    let list = [...map.values()].map(o => {
      const m = W.metrics(o.sums);
      totalCost += m.cost || 0;
      // 有花费但无成交（投产为 0）一律算亏损
      const verdict = (m.cost > 0) ? ((m.dealAmt > 0 && isFinite(m.profitRoi) && isFinite(m.breakevenRoi) && m.profitRoi >= m.breakevenRoi) ? '盈利' : '亏损') : '';
      const base = Object.assign({}, m, {
        key: o.key,
        costShare: 0,
        estProfit: (m.profit || 0) - (m.cost || 0),
        verdict,
        nPlan: o.pids.size,
        nScene: o.scenes.size
      });
      if (tab === 'goods') {
        const rc = W.roiOfSid(o.key);
        return Object.assign(base, {
          sid: o.key, name: o.name, kind: W.kindOf(o.key), stage: W.stageOf(o.key) || '',
          margin: rc.margin, refund: rc.refund
        });
      }
      if (tab === 'plan') {
        return Object.assign(base, {
          pid: o.key, pname: o.pname || '—', scene: o.scene || '—', tag: W.planTagOf(o.key) || '未标记'
        });
      }
      if (tab === 'unit') {
        return Object.assign(base, {
          uid: o.key, uname: o.uname || '—', pid: o.pid, pname: o.pname || '—', scene: o.scene || '—'
        });
      }
      if (tab === 'video') {
        return Object.assign(base, {
          cid: o.cid || '', cname: o.cname || o.pname || o.cid || '（未命名内容）',
          pname: o.pname || '—', scene: o.scene || '短视频'
        });
      }
      if (tab === 'keyword') {
        return Object.assign(base, { kw: o.key, nKw: o.kws.size, nUnit: o.uids.size, nPlan: o.pids.size });
      }
      if (tab === 'aud') return Object.assign(base, { aud: o.key, nPlan: o.pids.size });
      if (tab === 'creative') return Object.assign(base, { cre: o.cname || o.key, creId: o.key, nPlan: o.pids.size });
      return Object.assign(base, { scene: o.key });
    });
    for (const x of list) x.costShare = totalCost > 0 ? x.cost / totalCost : NaN;
    const q = (W.ui.rankSearch || '').trim().toLowerCase();
    if (q) list = list.filter(x => {
      const hay = tab === 'goods' ? [x.sid, x.name, x.kind]
        : (tab === 'plan' ? [x.pid, x.pname, x.scene, x.tag]
          : (tab === 'unit' ? [x.uid, x.uname, x.pid, x.pname, x.scene]
            : (tab === 'video' ? [x.cid, x.cname, x.pname, x.scene]
              : (tab === 'keyword' ? [x.kw] : (tab === 'aud' ? [x.aud] : (tab === 'creative' ? [x.cre, x.creId] : [x.scene]))))));
      return hay.join(' ').toLowerCase().includes(q);
    });
    if (tab === 'goods') {
      if (W.ui.rankKind) list = list.filter(x => x.kind === W.ui.rankKind);
      if (W.ui.rankStage) list = list.filter(x => (x.stage || '__none') === W.ui.rankStage);
    }
    if (W.ui.rankOnlyLoss) list = list.filter(x => x.verdict === '亏损');
    const cols = rankCols(tab);
    const st = W.ui.rankSort;
    const col = cols.find(c => c.k === st.k) || cols.find(c => c.k === 'cost') || cols[0];
    const dir = st.dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let av = a[col.k], bv = b[col.k];
      if (col.num) {
        av = isFinite(av) ? av : -Infinity; bv = isFinite(bv) ? bv : -Infinity;
        return (av - bv) * dir;
      }
      return String(av == null ? '' : av).localeCompare(String(bv == null ? '' : bv), 'zh-CN') * dir;
    });
    const merged = W.blankSums();
    for (const x of list) {
      merged.imp += x.imp || 0; merged.clk += x.clk || 0; merged.cost += x.cost || 0; merged.carts += x.carts || 0;
      merged.cons += x.cons || 0; merged.dealAmt += x.dealAmt || 0; merged.dealCnt += x.dealCnt || 0;
      merged.netDeal += x.netDeal || 0; merged.profit += x.profit || 0;
    }
    return { list, allM: W.metrics(merged), cols };
  }

  function rankCell(col, x) {
    const c = col.k;
    if (c === 'sid') return esc(x.sid) + pageCopyBtn(x.sid, '宝贝ID');
    if (c === 'pid') return esc(x.pid || '—') + (x.pid ? pageCopyBtn(x.pid, '计划ID') : '');
    if (c === 'uid') return esc(x.uid) + pageCopyBtn(x.uid, '单元ID');
    if (c === 'cname') return '<span class="cell-ellipsis" title="' + esc(x.cname) + '">' + esc(x.cname || '—') + '</span>';
    if (c === 'cid') return x.cid ? esc(x.cid) + pageCopyBtn(x.cid, '内容ID') : '<span class="muted">—</span>';
    if (c === 'creId') return x.creId ? esc(x.creId) + pageCopyBtn(x.creId, '创意ID') : '<span class="muted">—</span>';
    if (c === 'name' || c === 'uname' || c === 'pname' || c === 'kw' || c === 'aud' || c === 'cre') return '<span class="cell-ellipsis" title="' + esc(x[c]) + '">' + esc(x[c] || '—') + '</span>';
    if (c === 'kind') return '<span class="tag">' + esc(x.kind) + '</span>';
    if (c === 'scene') return '<span class="tag scene">' + esc(x.scene) + '</span>';
    if (c === 'stage') return '<span class="stage-tag' + (x.stage ? ' has' : '') + '">' + esc(x.stage || '—') + '</span>';
    if (c === 'tag') return x.tag && x.tag !== '未标记' ? '<span class="advice muted">' + esc(x.tag) + '</span>' : '<span class="muted">未标记</span>';
    if (c === 'verdict') return x.verdict ? '<span class="advice ' + (x.verdict === '盈利' ? 'good' : 'bad') + '">' + x.verdict + '</span>' : '<span class="muted">—</span>';
    const v = x[c];
    if (c === 'margin' || c === 'refund' || c === 'ctr' || c === 'cvr' || c === 'costShare' || c === 'cartRate') return W.fmtPct(v);
    if (c === 'roi' || c === 'profitRoi' || c === 'breakevenRoi') return W.fmtRatio(v);
    if (c === 'nPlan' || c === 'nKw' || c === 'nUnit') return W.fmtInt(v);
    return W.fmtMoney(v);
  }

  function rankRaw(col, x) {
    const c = col.k;
    if (['sid', 'pid', 'uid', 'name', 'uname', 'pname', 'kind', 'scene', 'stage', 'tag', 'verdict', 'cname', 'cid', 'kw', 'aud', 'cre', 'creId'].includes(c)) return x[c] == null ? '' : x[c];
    const v = x[c];
    if (!isFinite(v)) return '';
    if (c === 'margin' || c === 'refund' || c === 'ctr' || c === 'cvr' || c === 'costShare' || c === 'cartRate') return (v * 100).toFixed(2);
    return Math.round(v * 100) / 100;
  }

  W.renderRanking = function () { return W.withScroll(renderRankingImpl); };
  function renderRankingImpl() {
    const root = document.getElementById('view-ranking');
    if (!root) return;
    const d = W.data;
    const hasAny = d.rows.length || (d.contentRows || []).length || (d.kwRows || []).length || (d.audRows || []).length || (d.creRows || []).length || (d.geoRows || []).length;
    if (!hasAny) {
      root.innerHTML = '<div class="panel"><div class="empty" style="padding:70px 20px"><div class="big">还没有数据</div>'
        + '先导入报表，这里会按商品、计划、单元、渠道、短视频、关键词、人群、创意、地域分别排行，看哪些在赚钱、哪些在亏'
        + '<div style="margin-top:14px"><button class="btn primary" data-view-link="import">去导入数据</button></div></div></div>';
      return;
    }
    rankRange();
    const tab = rankTab();
    const tabsOnly = '<div class="cat-tabs">' + RANK_TABS.map(t =>
      '<button class="cat-tab' + (tab === t[0] ? ' active' : '') + '" data-rtab="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>';
    const specialEmpty = (tab === 'keyword' && !(d.kwRows || []).length) || (tab === 'aud' && !(d.audRows || []).length)
      || (tab === 'creative' && !(d.creRows || []).length) || (tab === 'geo' && !(d.geoRows || []).length);
    if (specialEmpty) {
      const tip = RANK_IMPORT_TIP[tab] || ['还没有数据', '请先在「数据导入」导入对应报表'];
      root.innerHTML = '<div class="quick-card">' + rankQuickHTML() + '</div>'
        + '<div class="panel"><div class="panel-head"><div class="panel-title">排行榜 <span class="hint">' + esc(RANK_TAB_HINT[tab] || '') + '</span></div></div>'
        + tabsOnly
        + '<div class="empty" style="padding:46px 20px"><div class="big">' + esc(tip[0]) + '</div>' + esc(tip[1]) + '</div></div>';
      bindRanking(root, tab);
      return;
    }
    if (tab === 'geo') { renderGeoRank(root, tab, tabsOnly); return; }
    if (tab === 'video') {
      const hasVideo = (d.contentRows || []).length > 0 || d.rows.some(r => /短视频|内容/.test(r.scene || ''));
      if (!hasVideo) {
        root.innerHTML = '<div class="quick-card">' + rankQuickHTML() + '</div>'
          + '<div class="panel"><div class="panel-head"><div class="panel-title">排行榜 <span class="hint">' + esc(RANK_TAB_HINT.video) + '</span></div></div>'
          + tabsOnly
          + '<div class="empty" style="padding:46px 20px"><div class="big">还没有短视频内容数据</div>把万相台「内容报表」拖进「数据导入」即可（场景名字含「短视频」或「内容」，主体ID 就是内容ID、主体名称就是内容名称），这里会按内容汇总排行</div></div>';
        bindRanking(root, tab);
        return;
      }
    }
    const { list, allM, cols: allCols } = rankList(tab);
    const kinds = [...new Set([...d.subjects.keys()].map(sid => W.kindOf(sid)))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
    const stages = W.productStageKinds();
    const st = W.ui.rankSort;
    const rankScope = 'rank:' + tab;
    const cols = W.applyColConfig(allCols, rankScope);
    const rankWidths = W.colWidths(rankScope);
    const tabsHTML = '<div class="cat-tabs">' + RANK_TABS.map(t =>
      '<button class="cat-tab' + (tab === t[0] ? ' active' : '') + '" data-rtab="' + t[0] + '">' + t[1] + '</button>').join('') + '</div>';
    const head = W.tblHeadHTML(cols, { sortKey: st.k, sortDir: st.dir, widths: rankWidths, sortAttr: 'data-rsort' });
    const rankRowHtmls = list.map(x => '<tr>' + cols.map(c => '<td class="' + (c.num ? 'num' : '') + (c.cls ? ' ' + c.cls : '') + '">' + rankCell(c, x) + '</td>').join('') + '</tr>');
    let rows = rankRowHtmls.join('');
    if (W.getPeriodChg && W.getPeriodChg()) {
      const { from: rFrom, to: rTo } = rankRange();
      const pr = W.prevPeriodRange(rFrom, rTo);
      if (pr) {
        const prevRes = rankList(tab, pr);
        const prevMap = new Map();
        for (const px of prevRes.list) prevMap.set(String(px.key != null ? px.key : ''), px);
        rows = W.withPeriodChgRows(rankRowHtmls, list, cols,
          x => prevMap.get(String(x.key != null ? x.key : '')) || null,
          x => x);
      }
    }
    const totalCells = cols.map((c, idx) => {
      if (idx === 0) return '<td>合计</td>';
      if (c.k === 'cost') return '<td class="num">' + W.fmtMoney(allM.cost) + '</td>';
      if (c.k === 'costShare') return '<td class="num">' + (list.length ? '100.00%' : '—') + '</td>';
      if (c.k === 'ctr') return '<td class="num">' + W.fmtPct(allM.ctr) + '</td>';
      if (c.k === 'cvr') return '<td class="num">' + W.fmtPct(allM.cvr) + '</td>';
      if (c.k === 'dealAmt') return '<td class="num">' + W.fmtMoney(allM.dealAmt) + '</td>';
      if (c.k === 'roi') return '<td class="num">' + W.fmtRatio(allM.roi) + '</td>';
      if (c.k === 'profitRoi') return '<td class="num">' + W.fmtRatio(allM.profitRoi) + '</td>';
      if (c.k === 'breakevenRoi') return '<td class="num">' + W.fmtRatio(allM.breakevenRoi) + '</td>';
      if (c.k === 'estProfit') return '<td class="num">' + W.fmtMoney((allM.profit || 0) - (allM.cost || 0)) + '</td>';
      return '<td class="num"></td>';
    }).join('');
    const lose = list.filter(x => x.verdict === '亏损').length, win = list.filter(x => x.verdict === '盈利').length;
    const unitLabel = { goods: '个商品', plan: '个计划', unit: '个单元', channel: '个渠道', video: '个内容', keyword: (W.ui.kwRoot ? '个词根' : '个关键词'), aud: '个人群', creative: '个创意' }[tab];
    const hint = list.length + ' ' + unitLabel + '（' + RANK_TAB_HINT[tab] + '） · 花费 ' + W.fmtMoney(allM.cost) + ' · 盈利 ' + win + ' / 亏损 ' + lose;
    root.innerHTML = '<div class="quick-card">' + rankQuickHTML() + '</div>'
      + '<div class="panel">'
      + '<div class="panel-head"><div class="panel-title">排行榜 <span class="hint">' + esc(hint) + '</span></div>'
      + '<div class="panel-actions">'
      + (tab === 'keyword'
        ? '<button class="chip' + (W.ui.kwRoot ? ' active' : '') + '" id="kwRootToggle" title="切换按词根 / 按关键词汇总">' + (W.ui.kwRoot ? '按词根' : '按关键词') + '</button>'
          + '<button class="btn sm" id="kwNegExport" title="有花费但无成交的关键词，按花费从高到低，可导出后加否词">导出否词候选</button>'
        : '')
      + '<button class="chip' + (W.ui.rankOnlyLoss ? ' active' : '') + '" id="rankOnlyLoss" title="只看真实投产比低于保本线的对象">只看亏损</button>'
      + W.colConfigBtnHTML()
      + '<button class="btn sm" id="rankExport">导出 CSV</button>'
      + '</div></div>'
      + tabsHTML
      + '<div class="rank-filters">'
      + '<div class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>'
      + '<input id="rank-search" placeholder="' + (tab === 'goods' ? '搜索宝贝ID / 商品名称 / 种类' : (tab === 'plan' ? '搜索计划ID / 计划名字 / 场景 / 归属' : (tab === 'unit' ? '搜索单元ID / 单元名字 / 计划' : (tab === 'video' ? '搜索内容ID / 内容名称 / 计划' : (tab === 'keyword' ? (W.ui.kwRoot ? '搜索词根' : '搜索关键词') : (tab === 'aud' ? '搜索人群名称' : (tab === 'creative' ? '搜索创意名称 / 创意ID' : '搜索渠道（场景）名字'))))))) + '" value="' + esc(W.ui.rankSearch) + '"></div>'
      + (tab === 'goods'
        ? '<select id="rank-kind" class="tag-select"><option value="">全部品类</option>'
          + kinds.map(k => '<option value="' + esc(k) + '"' + (W.ui.rankKind === k ? ' selected' : '') + '>' + esc(k) + '</option>').join('') + '</select>'
          + '<select id="rank-stage" class="tag-select"><option value="">全部生命周期</option>'
          + stages.map(k => '<option value="' + esc(k) + '"' + (W.ui.rankStage === k ? ' selected' : '') + '>' + esc(k) + '</option>').join('')
          + '<option value="__none"' + (W.ui.rankStage === '__none' ? ' selected' : '') + '>未设置</option></select>'
        : '')
      + '</div>'
      + '<div class="profit-hint hint-line">* 真实/保本投产比按毛利率/退款率口径估算（全局口径在设置里改，单个商品在「商品分类」页改）；预估利润 = 贡献毛利 − 花费；盈利判断：有花费且真实投产比 ≥ 保本投产比</div>'
      + '<div class="table-wrap"><table class="data rank-table' + (W.tblHasWidths(rankScope) ? ' fixed' : '') + '" data-wscope="' + rankScope + '"><thead><tr>' + head + '</tr></thead><tbody>'
      + (rows || '<tr><td colspan="' + cols.length + '"><div class="empty">没有符合条件的对象</div></td></tr>')
      + '</tbody>'
      + (list.length ? '<tfoot><tr>' + totalCells + '</tr></tfoot>' : '')
      + '</table></div></div>';
    bindRanking(root, tab);
    W.tblBindAll(root, () => W.renderRanking());
  }

  function bindRanking(root, tab) {
    if (W.bindPeriodChgClick) W.bindPeriodChgClick();
    root.querySelectorAll('[data-rtab]').forEach(b => b.addEventListener('click', () => {
      W.ui.rankTab = b.getAttribute('data-rtab');
      W.ui.rankSort = { k: 'cost', dir: 'desc' };
      W.ui.rankSearch = '';
      W.ui.rankOnlyLoss = false;
      W.ui.geoOpen = '';
      W.ui.geoCitySort = { k: 'cost', dir: 'desc' };
      W.renderRanking();
    }));
    root.querySelectorAll('[data-rpreset]').forEach(b => b.addEventListener('click', () => {
      const mode = b.getAttribute('data-rpreset');
      if (mode === 'custom') { W.ui.rankCustomOpen = true; W.renderRanking(); return; }
      W.ui.rankMode = mode;
      W.ui.rankCustomOpen = false;
      if (mode === 'day') {
        const d = W.defaultDay ? W.defaultDay() : (W.data.dates[W.data.dates.length - 1] || null);
        W.ui.rankFrom = d; W.ui.rankTo = d;
      } else {
        const r = W.presetRange(mode === 'week' ? 'week' : mode);
        W.ui.rankFrom = r[0]; W.ui.rankTo = r[1];
      }
      W.renderRanking();
    }));
    root.querySelectorAll('[data-rshift]').forEach(b => b.addEventListener('click', () => {
      const dir = parseInt(b.getAttribute('data-rshift'), 10);
      const mode = W.ui.rankMode;
      const ds = W.data.dates;
      if (mode === 'week' && W.ui.rankFrom) {
        if (!W.canShiftWeek(W.ui.rankFrom, dir)) return;
        const nr = W.weekShiftRange(W.ui.rankFrom, dir);
        W.ui.rankFrom = nr[0]; W.ui.rankTo = nr[1];
        W.renderRanking();
        return;
      }
      if (mode !== 'day' || !W.ui.rankFrom) return;
      const i = ds.indexOf(W.ui.rankFrom);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= ds.length) return;
      W.ui.rankFrom = W.ui.rankTo = ds[j];
      W.renderRanking();
    }));
    const apply = root.querySelector('[data-rapply]');
    if (apply) apply.addEventListener('click', () => {
      const a = document.getElementById('rank-quick-from'), b = document.getElementById('rank-quick-to');
      if (!a || !b || !a.value || !b.value) { W.toast('请选择开始和结束日期'); return; }
      let from = a.value, to = b.value;
      if (from > to) { const t = from; from = to; to = t; }
      W.ui.rankFrom = from; W.ui.rankTo = to; W.ui.rankMode = 'custom'; W.ui.rankCustomOpen = false;
      W.renderRanking();
    });
    bindRealtimeSearch(document.getElementById('rank-search'), () => {
      const el = document.getElementById('rank-search');
      if (!el) return;
      W.ui.rankSearch = el.value;
      W.renderRanking();
      const nel = document.getElementById('rank-search');
      if (nel) { nel.focus(); nel.setSelectionRange(nel.value.length, nel.value.length); }
    });
    const ks = document.getElementById('rank-kind');
    if (ks) ks.addEventListener('change', () => { W.ui.rankKind = ks.value; W.renderRanking(); });
    const ss = document.getElementById('rank-stage');
    if (ss) ss.addEventListener('change', () => { W.ui.rankStage = ss.value; W.renderRanking(); });
    const ol = document.getElementById('rankOnlyLoss');
    if (ol) ol.addEventListener('click', () => { W.ui.rankOnlyLoss = !W.ui.rankOnlyLoss; W.renderRanking(); });
    const kt = document.getElementById('kwRootToggle');
    if (kt) kt.addEventListener('click', () => {
      W.ui.kwRoot = !W.ui.kwRoot;
      W.ui.rankSort = { k: 'cost', dir: 'desc' };
      W.ui.rankSearch = '';
      W.renderRanking();
    });
    const kneg = document.getElementById('kwNegExport');
    if (kneg) kneg.addEventListener('click', () => {
      const { from, to } = rankRange();
      const rows = (W.data.kwRows || []).filter(r => (!from || (r.d >= from && r.d <= to)) && (r.cost || 0) > 0 && !((r.dealAmt || 0) > 0));
      rows.sort((a, b) => (b.cost || 0) - (a.cost || 0));
      if (!rows.length) { W.toast('所选区间内没有「有花费但无成交」的关键词'); return; }
      const header = ['关键词', '词根', '词类型', '计划ID', '计划名字', '单元ID', '展现量', '点击量', '花费', '平均点击花费', '总购物车数', '旺旺咨询量'];
      const out = rows.map(r => [r.kw, kwRootOf(r.kw), r.kwType || '', r.pid || '', r.pname || '', r.uid || '',
        Math.round(r.imp || 0), Math.round(r.clk || 0), Math.round((r.cost || 0) * 100) / 100,
        r.clk > 0 ? Math.round((r.cost || 0) / r.clk * 100) / 100 : '', Math.round(r.carts || 0), Math.round(r.cons || 0)]);
      W.download('否词候选_' + (from || '全部') + '_' + (to || '') + '_' + new Date().toISOString().slice(0, 10) + '.csv',
        W.toCsv(header, out), 'text/csv;charset=utf-8');
      W.toast('已导出否词候选 ' + out.length + ' 个关键词（按花费降序）');
    });
    root.querySelectorAll('[data-rsort]').forEach(th => th.addEventListener('click', () => {
      const k = th.getAttribute('data-rsort');
      const st = W.ui.rankSort;
      if (st.k === k) st.dir = st.dir === 'asc' ? 'desc' : 'asc';
      else W.ui.rankSort = { k, dir: 'desc' };
      W.renderRanking();
    }));
    const ex = document.getElementById('rankExport');
    if (ex) ex.addEventListener('click', () => {
      const { list, cols } = rankList(tab);
      const showCols = W.applyColConfig(cols, 'rank:' + tab);
      const header = showCols.map(c => c.t.replace(/\*$/, ''));
      const out = list.map(x => showCols.map(c => rankRaw(c, x)));
      const { from, to } = rankRange();
      const tabName = (RANK_TABS.find(t => t[0] === tab) || ['', '排行榜'])[1];
      W.download('排行榜_' + tabName + '_' + (from || '全部') + '_' + (to || '') + '_' + new Date().toISOString().slice(0, 10) + '.csv',
        W.toCsv(header, out), 'text/csv;charset=utf-8');
      W.toast('已导出 ' + out.length + ' 行');
    });
    const ccb = root.querySelector('[data-colconfig]');
    if (ccb) ccb.addEventListener('click', e => {
      e.stopPropagation();
      W.openColConfig(ccb, 'rank:' + tab, tab === 'geo' ? geoCityCols() : rankCols(tab), () => W.renderRanking());
    });
  }

  /* ---------- 地域排行：按商品种类合并地域，热力图 + 点击省份下钻市级 + 投放建议 ---------- */
  function geoKindMap() {
    const agg = new Map();
    for (const r of W.data.rows) {
      if (!r.pid || !r.sid) continue;
      const k = r.pid + '|' + W.kindOf(r.sid);
      agg.set(k, (agg.get(k) || 0) + (r.cost || 0));
    }
    const best = new Map();
    for (const [k, c] of agg) {
      const i = k.indexOf('|');
      const pid = k.slice(0, i), kind = k.slice(i + 1);
      const cur = best.get(pid);
      if (!cur || c > cur.cost) best.set(pid, { kind, cost: c });
    }
    const m = new Map();
    for (const [pid, o] of best) m.set(pid, o.kind);
    return m;
  }
  function geoMetrics(o) {
    return W.metrics({ imp: o.imp || 0, clk: o.clk || 0, cost: o.cost || 0, carts: o.carts || 0, cons: o.cons || 0, dealAmt: o.dealAmt || 0, dealCnt: o.dealCnt || 0, netDeal: 0, profit: 0 });
  }
  function geoEmptySums() { return { imp: 0, clk: 0, cost: 0, carts: 0, cons: 0, dealAmt: 0, dealCnt: 0 }; }
  function geoCityCols() {
    return [
      { k: 'city', t: '城市' }, { k: 'cost', t: '花费', num: 1 }, { k: 'dealAmt', t: '成交金额', num: 1 }, { k: 'roi', t: '投产比', num: 1 },
      { k: 'ctr', t: '点击率', num: 1 }, { k: 'cartRate', t: '加购率', num: 1 }, { k: 'cartCost', t: '加购成本', num: 1 },
      { k: 'dealCost', t: '成交成本', num: 1 }, { k: 'consultCost', t: '咨询成本', num: 1 }, { k: 'clk', t: '点击量', num: 1 }, { k: 'carts', t: '加购数', num: 1 }
    ];
  }
  function geoAddSums(o, r) {
    o.imp += r.imp || 0; o.clk += r.clk || 0; o.cost += r.cost || 0; o.carts += r.carts || 0;
    o.cons += r.cons || 0; o.dealAmt += r.dealAmt || 0; o.dealCnt += r.dealCnt || 0;
  }
  function renderGeoRank(root, tab, tabsOnly) {
    const { from, to } = rankRange();
    const kindOfPid = geoKindMap();
    const cat = new Map(); // kind -> Map(prov -> { prov, sums, cities: Map(city -> sums) })
    for (const r of W.data.geoRows || []) {
      if (from && (r.d < from || r.d > to)) continue;
      const kind = kindOfPid.get(r.pid) || '未分类';
      let pm = cat.get(kind);
      if (!pm) { pm = new Map(); cat.set(kind, pm); }
      let p = pm.get(r.prov);
      if (!p) { p = { prov: r.prov, sums: geoEmptySums(), cities: new Map() }; pm.set(r.prov, p); }
      geoAddSums(p.sums, r);
      const cname = r.city || '（未知城市）';
      let c = p.cities.get(cname);
      if (!c) { c = geoEmptySums(); p.cities.set(cname, c); }
      geoAddSums(c, r);
    }
    const GEO_OPTS = [['roi', '按投产比'], ['cost', '按花费'], ['dealAmt', '按成交金额'], ['ctr', '按点击率'], ['cartRate', '按加购率'], ['cartCost', '按加购成本'], ['dealCost', '按成交成本'], ['consultCost', '按咨询成本']];
    const metric = GEO_OPTS.some(o => o[0] === W.ui.geoMetric) ? W.ui.geoMetric : 'roi';
    const fmtMetric = (m, k) => {
      if (k === 'ctr' || k === 'cartRate') return W.fmtPct(m[k]);
      if (k === 'roi') return m.cost > 0 ? W.fmtRatio(m[k]) : '—';
      return W.fmtMoney(m[k]);
    };
    const catCost = kind => [...cat.get(kind).values()].reduce((s, p) => s + p.sums.cost, 0);
    const kinds = [...cat.keys()].sort((a, b) => catCost(b) - catCost(a));
    const openKey = W.ui.geoOpen || '';
    const blocks = kinds.map(kind => {
      const pm = cat.get(kind);
      const plist = [...pm.values()].sort((a, b) => b.sums.cost - a.sums.cost);
      const totS = geoEmptySums();
      for (const p of plist) geoAddSums(totS, p.sums);
      const tm = geoMetrics(totS);
      const totalRoi = tm.roi;
      const valOf = p => { const m = geoMetrics(p.sums); return metric === 'roi' ? (m.cost > 0 ? m.dealAmt / m.cost : NaN) : m[metric]; };
      const maxV = Math.max.apply(null, plist.map(valOf).filter(v => isFinite(v)).concat([0.0001]));
      const cells = plist.map(p => {
        const m = geoMetrics(p.sums);
        const v = valOf(p);
        const ratio = isFinite(v) && maxV > 0 ? Math.max(0, Math.min(1, v / maxV)) : 0;
        const alpha = (0.06 + 0.68 * ratio).toFixed(3);
        const show = fmtMetric(m, metric);
        const tip = p.prov + '：花费 ' + W.fmtMoney(m.cost) + ' · 成交 ' + W.fmtMoney(m.dealAmt) + ' · 投产比 ' + (isFinite(m.roi) ? m.roi.toFixed(2) : '—')
          + ' · 点击率 ' + W.fmtPct(m.ctr) + ' · 加购率 ' + W.fmtPct(m.cartRate) + ' · 加购成本 ' + W.fmtMoney(m.cartCost)
          + ' · 成交成本 ' + W.fmtMoney(m.dealCost) + ' · 咨询成本 ' + W.fmtMoney(m.consultCost) + '（点击查看市级明细）';
        const k = kind + '|' + p.prov;
        return '<div class="geo-cell' + (openKey === k ? ' active' : '') + '" data-geo-open="' + esc(k) + '" style="background:rgba(37,99,235,' + alpha + ')" title="' + esc(tip) + '">'
          + '<b>' + esc(p.prov) + '</b><span>' + esc(show) + '</span></div>';
      }).join('');
      let drill = '';
      const openProv = plist.find(p => openKey === kind + '|' + p.prov);
      if (openProv) {
        const p = openProv;
        const pm2 = geoMetrics(p.sums);
        const cs = W.ui.geoCitySort || { k: 'cost', dir: 'desc' };
        const cityCols = geoCityCols();
        const cityVal = (c, k) => {
          if (k === 'city') return c.city;
          const cm = geoMetrics(c);
          if (k === 'roi') return cm.cost > 0 ? cm.dealAmt / cm.cost : NaN;
          return cm[k];
        };
        const clist = [...p.cities.entries()].map(([city, s]) => Object.assign({ city }, s));
        clist.sort((a, b) => {
          const dir = cs.dir === 'asc' ? 1 : -1;
          const av = cityVal(a, cs.k), bv = cityVal(b, cs.k);
          if (cs.k === 'city') return String(av).localeCompare(String(bv), 'zh-CN') * dir;
          const aOk = isFinite(av), bOk = isFinite(bv);
          if (!aOk && !bOk) return 0;
          if (!aOk) return 1;
          if (!bOk) return -1;
          return (av - bv) * dir;
        });
        const geoCityScope = 'geo-city:' + kind + '|' + p.prov;
        const visCityCols = W.applyColConfig(cityCols, 'geo-city');
        const cityHead = W.tblHeadHTML(visCityCols, { sortKey: cs.k, sortDir: cs.dir, widths: W.colWidths(geoCityScope), sortAttr: 'data-geo-csort' });
        const cityKnown = clist.some(c => c.city && c.city !== '（未知城市）');
        const cityCellHTML = (col, obj) => {
          const k = col.k;
          if (k === 'city') return '<td><b>' + esc(obj.city) + '</b></td>';
          const cm = geoMetrics(obj);
          const val = cityVal(obj, k);
          let txt;
          if (k === 'roi') txt = cm.cost > 0 ? W.fmtRatio(val) : '—';
          else if (k === 'ctr' || k === 'cartRate') txt = W.fmtPct(val);
          else if (k === 'clk' || k === 'carts') txt = W.fmtInt(val);
          else txt = W.fmtMoney(val);
          return '<td class="' + (col.num ? 'num' : '') + '">' + txt + '</td>';
        };
        const crows = clist.map(c => '<tr>' + visCityCols.map(col => cityCellHTML(col, c)).join('') + '</tr>').join('');
        drill = '<div class="geo-drill"><div class="geo-drill-head"><b>' + esc(kind) + ' · ' + esc(p.prov) + ' 市级明细</b>'
          + '<span class="hint-line">花费 ' + W.fmtMoney(pm2.cost) + ' · 成交 ' + W.fmtMoney(pm2.dealAmt) + ' · 投产比 ' + (pm2.cost > 0 ? W.fmtRatio(pm2.roi) : '—')
          + ' · 点击率 ' + W.fmtPct(pm2.ctr) + ' · 加购率 ' + W.fmtPct(pm2.cartRate) + ' · 加购成本 ' + W.fmtMoney(pm2.cartCost)
          + ' · 成交成本 ' + W.fmtMoney(pm2.dealCost) + ' · 咨询成本 ' + W.fmtMoney(pm2.consultCost) + '</span>'
          + '<button class="mini-btn" data-geo-close>收起</button></div>'
          + '<div class="table-wrap"><table class="data geo-city-table' + (W.tblHasWidths(geoCityScope) ? ' fixed' : '') + '" data-wscope="' + esc(geoCityScope) + '"><thead><tr>' + cityHead + '</tr></thead><tbody>' + (crows && cityKnown ? crows : '<tr><td colspan="' + visCityCols.length + '"><div class="empty">当前是旧版导入的省级汇总数据（没有城市字段），请到「数据导入」重新拖入「地域报表」一次，即可按城市下钻</div></td></tr>') + '</tbody></table></div></div>';
      }
      const sug = [];
      if (isFinite(totalRoi) && totalRoi > 0) {
        const good = plist.filter(p => p.sums.cost >= totS.cost * 0.03 && p.sums.cost > 0 && p.sums.dealAmt / p.sums.cost >= totalRoi * 1.2).slice(0, 3);
        const bad = plist.filter(p => p.sums.cost >= totS.cost * 0.05 && p.sums.cost > 0 && p.sums.dealAmt / p.sums.cost < totalRoi * 0.6).slice(0, 3);
        if (good.length) sug.push('<div class="geo-sug good">建议加投：' + good.map(p => esc(p.prov) + '（ROI ' + (p.sums.dealAmt / p.sums.cost).toFixed(2) + '）').join('、') + '——花费占比不高、投产高于整体 20%，可提高出价或单独建计划。</div>');
        if (bad.length) sug.push('<div class="geo-sug bad">建议降价/收缩：' + bad.map(p => esc(p.prov) + '（ROI ' + (p.sums.dealAmt / p.sums.cost).toFixed(2) + '）').join('、') + '——花费占比较高、投产低于整体 40%，可降价或屏蔽该地域。</div>');
        if (!sug.length) sug.push('<div class="geo-sug">各地域投放较均衡，暂无明显可加投/收缩的地域，可继续观察。</div>');
      } else {
        sug.push('<div class="geo-sug">该品类暂无成交，建议先小预算测试花费前 3 的省份；花费高、点击少或无加购的省份可先降价观察。</div>');
      }
      return '<div class="geo-cat"><div class="geo-cat-head"><b>' + esc(kind) + '</b>'
        + '<span class="hint-line">花费 ' + W.fmtMoney(tm.cost) + ' · 成交 ' + W.fmtMoney(tm.dealAmt) + ' · 整体投产比 ' + (tm.cost > 0 ? W.fmtRatio(tm.roi) : '—')
        + ' · 点击率 ' + W.fmtPct(tm.ctr) + ' · 加购率 ' + W.fmtPct(tm.cartRate) + ' · 加购成本 ' + W.fmtMoney(tm.cartCost)
        + ' · 成交成本 ' + W.fmtMoney(tm.dealCost) + ' · 咨询成本 ' + W.fmtMoney(tm.consultCost) + ' · ' + plist.length + ' 个省份</span></div>'
        + '<div class="geo-grid">' + cells + '</div>'
        + drill
        + '<div class="geo-sugs">' + sug.join('') + '</div></div>';
    }).join('');
    root.innerHTML = '<div class="quick-card">' + rankQuickHTML() + '</div>'
      + '<div class="panel"><div class="panel-head"><div class="panel-title">地域排行 <span class="hint">' + esc(RANK_TAB_HINT.geo) + '</span></div>'
      + '<div class="panel-actions">'
      + '<select id="geo-metric" class="tag-select">'
      + GEO_OPTS.map(p => '<option value="' + p[0] + '"' + (metric === p[0] ? ' selected' : '') + '>' + p[1] + '</option>').join('')
      + '</select>'
      + W.colConfigBtnHTML()
      + '<button class="btn sm" id="geoExport">导出 CSV</button></div></div>'
      + tabsOnly
      + '<div class="profit-hint hint-line">地域按计划所属商品种类合并（多商品计划按花费最大的商品归类）；颜色越深表示所选指标越大；点击省份可查看市级明细；投放建议按整体 ROI 的 +20% / -40% 粗略判断，仅供参考</div>'
      + '<div class="geo-wrap">' + (blocks || '<div class="empty" style="padding:40px">所选统计区间内没有地域数据</div>') + '</div></div>';
    bindRanking(root, tab);
    const sel = document.getElementById('geo-metric');
    if (sel) sel.addEventListener('change', () => { W.ui.geoMetric = sel.value; W.renderRanking(); });
    root.querySelectorAll('[data-geo-open]').forEach(el => el.addEventListener('click', () => {
      const k = el.getAttribute('data-geo-open');
      W.ui.geoOpen = (W.ui.geoOpen === k) ? '' : k;
      W.renderRanking();
    }));
    const gc = root.querySelector('[data-geo-close]');
    if (gc) gc.addEventListener('click', () => { W.ui.geoOpen = ''; W.renderRanking(); });
    root.querySelectorAll('[data-geo-csort]').forEach(th => th.addEventListener('click', () => {
      const k = th.getAttribute('data-geo-csort');
      const cs = W.ui.geoCitySort || { k: 'cost', dir: 'desc' };
      if (cs.k === k) cs.dir = cs.dir === 'asc' ? 'desc' : 'asc';
      else W.ui.geoCitySort = { k, dir: k === 'city' ? 'asc' : 'desc' };
      W.renderRanking();
    }));
    const ex = document.getElementById('geoExport');
    if (ex) ex.addEventListener('click', () => {
      const header = ['商品种类', '省份', '花费', '成交金额', '投产比', '点击率%', '加购率%', '加购成本', '成交成本', '咨询成本', '点击量', '加购数', '成交笔数'];
      const out = [];
      for (const kind of kinds) {
        const plist = [...cat.get(kind).values()].sort((a, b) => b.sums.cost - a.sums.cost);
        for (const p of plist) {
          const m = geoMetrics(p.sums);
          const r2 = v => isFinite(v) ? Math.round(v * 100) / 100 : '';
          out.push([kind, p.prov, r2(m.cost), r2(m.dealAmt), r2(m.roi),
            isFinite(m.ctr) ? (m.ctr * 100).toFixed(2) : '', isFinite(m.cartRate) ? (m.cartRate * 100).toFixed(2) : '',
            r2(m.cartCost), r2(m.dealCost), r2(m.consultCost), Math.round(m.clk), Math.round(m.carts), Math.round(m.dealCnt)]);
        }
      }
      const { from, to } = rankRange();
      W.download('地域排行_' + (from || '全部') + '_' + (to || '') + '_' + new Date().toISOString().slice(0, 10) + '.csv',
        W.toCsv(header, out), 'text/csv;charset=utf-8');
      W.toast('已导出 ' + out.length + ' 行');
    });
    W.tblBindAll(root, () => W.renderRanking());
  }

  /* ============ 多店铺对比 ============ */
  W.ui.shopsMode = 'all';
  W.ui.shopsSort = { k: 'cost', dir: 'desc' };
  function shopBizDays(from, to) {
    return Math.round((Date.UTC(+to.slice(0, 4), +to.slice(5, 7) - 1, +to.slice(8, 10)) - Date.UTC(+from.slice(0, 4), +from.slice(5, 7) - 1, +from.slice(8, 10))) / 86400000) + 1;
  }
  // 与宝贝ID页生意参谋列同口径：近7/15/30天按周期长度匹配并取最晚一份；全部取每个商品最晚一份
  function shopBizFor(decoded, mode) {
    const biz = (decoded && decoded.biz) || {};
    const want = { d7: 7, d15: 15, d30: 30 }[mode] || 0;
    const bySid = new Map();
    for (const k of Object.keys(biz)) {
      const e = biz[k];
      if (!e) continue;
      const sid = e.sid || String(k).split('@')[0];
      if (!sid) continue;
      if (!bySid.has(sid)) bySid.set(sid, []);
      bySid.get(sid).push(e);
    }
    let pay = 0, refund = 0, netPay = 0, has = false;
    const periods = new Set();
    for (const [, list] of bySid) {
      let pool = list.filter(e => e.from && e.to && /^\d{4}-\d{2}-\d{2}$/.test(e.from) && /^\d{4}-\d{2}-\d{2}$/.test(e.to));
      if (want) pool = pool.filter(e => shopBizDays(e.from, e.to) === want);
      if (!pool.length) continue;
      const best = pool.slice().sort((a, b) => a.to < b.to ? 1 : (a.to > b.to ? -1 : 0))[0];
      has = true;
      pay += best.pay || 0; refund += best.refund || 0; netPay += best.netPay || 0;
      periods.add(best.from + '~' + best.to);
    }
    return has ? { pay, refund, netPay, periods: [...periods] } : null;
  }
  function shopGoalSummary(decoded) {
    const cfg = decoded && decoded.goalCfg;
    if (!cfg || typeof cfg !== 'object' || !Array.isArray(cfg.targets)) return null;
    let from = '', to = '';
    if (cfg.mode === 'month' && /^\d{4}-\d{2}$/.test(cfg.month || '')) {
      const y = +cfg.month.slice(0, 4), m = +cfg.month.slice(5, 7);
      from = cfg.month + '-01';
      to = cfg.month + '-' + String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0');
    } else {
      from = cfg.from || ''; to = cfg.to || '';
      if (from && to && from > to) { const t = from; from = to; to = t; }
    }
    const t = cfg.targets.find(x => x && (x.scope || 'shop') === 'shop' && ((+x.gmv || 0) > 0 || (+x.cost || 0) > 0));
    if (!t || !from || !to) return null;
    let cost = 0;
    for (const r of decoded.rows) {
      if (r.d < from || r.d > to) continue;
      cost += r.cost || 0;
    }
    // 成交按生意参谋净成交金额：每个商品取与目标周期重叠最多的一份；没有生意参谋数据时退回报表成交金额
    let net = 0, hasBiz = false;
    const biz = (decoded && decoded.biz) || {};
    const bySid = new Map();
    for (const k of Object.keys(biz)) {
      const e = biz[k];
      if (!e || !/^\d{4}-\d{2}-\d{2}$/.test(e.from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(e.to || '')) continue;
      const sid = e.sid || String(k).split('@')[0];
      if (!sid) continue;
      const s = e.from > from ? e.from : from;
      const en = e.to < to ? e.to : to;
      if (s > en) continue;
      if (!bySid.has(sid)) bySid.set(sid, []);
      bySid.get(sid).push({ e, ov: shopBizDays(s, en) });
    }
    for (const [, list] of bySid) {
      list.sort((a, b) => (b.ov - a.ov) || (a.e.to < b.e.to ? 1 : -1));
      net += list[0].e.netPay || 0;
      hasBiz = true;
    }
    let gmv = net;
    if (!hasBiz) {
      for (const r of decoded.rows) { if (r.d < from || r.d > to) continue; gmv += r.dealAmt || 0; }
    }
    return {
      name: cfg.name || '', from, to, bizBased: hasBiz,
      gmv, gmvTarget: +t.gmv || 0, gmvRate: (+t.gmv > 0) ? gmv / (+t.gmv) : NaN,
      cost, costTarget: +t.cost || 0, costRate: (+t.cost > 0) ? cost / (+t.cost) : NaN
    };
  }
  async function openShopDrill(id) {
    if (id !== W.currentShopId) {
      if (!W.shopManager.activate(id)) return;
      await W.persist();
      afterShopChanged(null, 'drill');
    } else {
      W.resetSel();
      W.setView('drill');
    }
  }
  W.renderShops = function () { return W.withScroll(renderShopsImpl); };
  function renderShopsImpl() {
    const root = document.getElementById('view-shops');
    if (!root) return;
    const items = W.shops.map(s => {
      const decoded = (s.id === W.currentShopId) ? W.data : W.decode(s.data || { rows: [] });
      return { shop: s, d: decoded, cur: s.id === W.currentShopId };
    });
    let lastDate = '';
    for (const it of items) {
      const ds = it.d.dates || [];
      if (ds.length && ds[ds.length - 1] > lastDate) lastDate = ds[ds.length - 1];
    }
    const mode = W.ui.shopsMode;
    let from = null;
    if (mode !== 'all' && lastDate) {
      const n = mode === 'd7' ? 7 : (mode === 'd15' ? 15 : 30);
      from = shiftIsoDay(lastDate, -(n - 1));
    }
    const rowsData = items.map(it => {
      const d = it.d;
      const sums = W.blankSums();
      for (const r of d.rows) {
        if (from && (r.d < from || r.d > lastDate)) continue;
        W.addToSums(sums, r);
      }
      const m = W.metrics(sums);
      return { it, m, biz: shopBizFor(d, mode), goal: shopGoalSummary(d), hasData: d.rows.length > 0 };
    });
    const totalCost = rowsData.reduce((a, x) => a + (x.m.cost || 0), 0);
    let tPay = 0, tRefund = 0, tNet = 0, anyBiz = false;
    for (const x of rowsData) {
      if (!x.biz) continue;
      anyBiz = true;
      tPay += x.biz.pay || 0; tRefund += x.biz.refund || 0; tNet += x.biz.netPay || 0;
    }
    const tDeal = rowsData.reduce((a, x) => a + (x.m.dealAmt || 0), 0);
    const tRoi = totalCost > 0 ? tDeal / totalCost : NaN;
    const chips = [['all', '全部'], ['d7', '近7天'], ['d15', '近15天'], ['d30', '近30天']].map(p =>
      '<button class="chip' + (mode === p[0] ? ' active' : '') + '" data-spreset="' + p[0] + '">' + p[1] + '</button>').join('');
    const rangeText = from ? ('统计区间：<b>' + esc(W.rangeLabel(from, lastDate)) + '</b> <span class="hint-line">（按全部店铺最晚日期 ' + esc(lastDate) + ' 往前推算）</span>') : '统计区间：<b>全部数据</b>';
    const shopCols = [
      { k: 'shop', t: '店铺', get: x => x.it.shop.name },
      { k: 'dates', t: '数据日期', get: x => { const ds = x.it.d.dates || []; return ds.length ? ds[0] + '~' + ds[ds.length - 1] : ''; } },
      { k: 'cost', t: '花费', num: 1, get: x => x.m.cost },
      { k: 'dealAmt', t: '计划成交金额', num: 1, get: x => x.m.dealAmt },
      { k: 'roi', t: '计划投产比', num: 1, get: x => x.m.roi },
      { k: 'costShare', t: '各店铺总花费占比', num: 1, get: x => (totalCost > 0 && x.hasData ? (x.m.cost || 0) / totalCost : NaN) },
      { k: 'bizPay', t: '店铺成交金额', num: 1, get: x => (x.biz ? x.biz.pay : NaN) },
      { k: 'bizRefund', t: '店铺退款金额', num: 1, get: x => (x.biz ? x.biz.refund : NaN) },
      { k: 'bizNet', t: '店铺净成交金额', num: 1, get: x => (x.biz ? x.biz.netPay : NaN) },
      { k: 'bizRatio', t: '店铺开支占比', num: 1, get: x => (x.biz && x.biz.netPay > 0 ? (x.m.cost || 0) / x.biz.netPay : NaN) },
      { k: 'goal', t: '目标完成率', num: 1, get: x => (x.goal && isFinite(x.goal.gmvRate) ? x.goal.gmvRate : NaN) }
    ];
    W.sortList(rowsData, shopCols, W.ui.shopsSort);
    const bizTd = (v, fmt, ok, tip) => ok
      ? '<td class="num"' + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + fmt(v) + '</td>'
      : '<td class="num muted" title="未导入生意参谋商品表">—</td>';
    const trs = rowsData.map(x => {
      const it = x.it, d = it.d, m = x.m, biz = x.biz;
      const dateSpan = (d.dates && d.dates.length) ? W.shortDate(d.dates[0]) + '~' + W.shortDate(d.dates[d.dates.length - 1]) : '';
      const bizTip = biz && biz.periods && biz.periods.length ? '生意参谋周期：' + biz.periods.join('、') : '';
      let goalHTML = '<span class="muted">—</span>';
      if (x.goal) {
        const g = x.goal;
        const lines = [];
        if (g.name) lines.push('<div class="hint-line">' + esc(g.name) + ' · ' + esc(g.from.slice(5)) + '~' + esc(g.to.slice(5)) + '</div>');
        if (g.gmvTarget > 0) lines.push('<div>GMV 完成 <b>' + W.fmtPct(g.gmvRate) + '</b>（目标 ' + W.fmtMoney(g.gmvTarget) + '，' + (g.bizBased ? '净成交' : '报表成交') + '口径）</div>');
        if (g.costTarget > 0) lines.push('<div>花费 <b>' + W.fmtPct(g.costRate) + '</b>（上限 ' + W.fmtMoney(g.costTarget) + '）</div>');
        if (lines.length) goalHTML = lines.join('');
      }
      const ratio = biz && biz.netPay > 0 ? (m.cost || 0) / biz.netPay : NaN;
      return '<tr class="clickable' + (it.cur ? ' starred' : '') + '" data-spdrill="' + esc(it.shop.id) + '" title="点击进入该店铺的推广分析">'
        + '<td><b>' + esc(it.shop.name) + '</b>' + (it.cur ? ' <span class="advice good">当前</span>' : '') + '</td>'
        + '<td>' + (x.hasData ? esc(dateSpan) : '<span class="muted">暂无数据</span>') + '</td>'
        + '<td class="num">' + W.fmtMoney(m.cost) + '</td>'
        + '<td class="num">' + W.fmtMoney(m.dealAmt) + '</td>'
        + '<td class="num">' + W.fmtRatio(m.roi) + '</td>'
        + '<td class="num">' + (totalCost > 0 && x.hasData ? W.fmtPct((m.cost || 0) / totalCost) : '—') + '</td>'
        + bizTd(biz ? biz.pay : NaN, W.fmtMoney, !!biz, bizTip)
        + bizTd(biz ? biz.refund : NaN, W.fmtMoney, !!biz, bizTip)
        + bizTd(biz ? biz.netPay : NaN, W.fmtMoney, !!biz, bizTip)
        + bizTd(ratio, W.fmtPct, !!biz, bizTip ? bizTip + '；店铺开支占比 = 花费 ÷ 净成交金额' : '')
        + '<td>' + goalHTML + '</td>'
        + '</tr>';
    }).join('');
    root.innerHTML = '<div class="quick-card"><div class="date-quick"><span class="hint-line">' + rangeText + '</span>'
      + '<span class="quick-chips">' + chips + '</span></div></div>'
      + '<div class="panel">'
      + '<div class="panel-head"><div class="panel-title">店铺对比 <span class="hint">' + W.shops.length + ' 个店铺 · 点击店铺行进入该店推广分析</span></div>'
      + '<div class="panel-actions"><button class="btn sm" id="shopsExport">导出 CSV</button>'
      + '<button class="btn sm" data-view-link="overview">回总览</button></div></div>'
      + '<div class="profit-hint hint-line">店铺成交/退款/净成交金额来自生意参谋商品表（规则同宝贝ID页）；各店铺总花费占比 = 该店花费 ÷ 所有店铺花费合计；店铺开支占比 = 该店花费 ÷ 店铺净成交金额；目标完成率取自各店铺「目标预算」的全店目标，成交按净成交金额</div>'
      + '<div class="table-wrap"><table class="data shops-table' + (W.tblHasWidths('shops') ? ' fixed' : '') + '" data-wscope="shops"><thead><tr>'
      + W.tblHeadHTML(shopCols, { sortKey: W.ui.shopsSort.k, sortDir: W.ui.shopsSort.dir, widths: W.colWidths('shops') })
      + '</tr></thead><tbody>' + trs + '</tbody>'
      + '<tfoot><tr><td>合计</td><td></td>'
      + '<td class="num">' + W.fmtMoney(totalCost) + '</td><td class="num">' + W.fmtMoney(tDeal) + '</td><td class="num">' + W.fmtRatio(tRoi) + '</td>'
      + '<td class="num">' + (totalCost > 0 ? '100.00%' : '—') + '</td>'
      + (anyBiz
        ? '<td class="num">' + W.fmtMoney(tPay) + '</td><td class="num">' + W.fmtMoney(tRefund) + '</td><td class="num">' + W.fmtMoney(tNet) + '</td><td class="num">' + W.fmtPct(tNet > 0 ? totalCost / tNet : NaN) + '</td>'
        : '<td class="num muted">—</td><td class="num muted">—</td><td class="num muted">—</td><td class="num muted">—</td>')
      + '<td></td></tr></tfoot>'
      + '</table></div></div>';
    const ex = document.getElementById('shopsExport');
    if (ex) ex.addEventListener('click', () => {
      const header = ['店铺', '数据范围', '花费', '计划成交金额', '计划投产比', '各店铺总花费占比%', '店铺成交金额', '店铺退款金额', '店铺净成交金额', '店铺开支占比%', '目标GMV完成率%', '花费进度%'];
      const out = rowsData.map(x => {
        const m = x.m, d = x.it.d, biz = x.biz;
        const rate = v => isFinite(v) ? (v * 100).toFixed(2) : '';
        const r2 = v => isFinite(v) ? Math.round(v * 100) / 100 : '';
        const ratio = biz && biz.netPay > 0 ? (m.cost || 0) / biz.netPay : NaN;
        return [x.it.shop.name,
          (d.dates && d.dates.length) ? d.dates[0] + '~' + d.dates[d.dates.length - 1] : '',
          r2(m.cost), r2(m.dealAmt), r2(m.roi),
          totalCost > 0 ? ((m.cost || 0) / totalCost * 100).toFixed(2) : '',
          biz ? r2(biz.pay) : '', biz ? r2(biz.refund) : '', biz ? r2(biz.netPay) : '', biz ? rate(ratio) : '',
          x.goal ? rate(x.goal.gmvRate) : '', x.goal ? rate(x.goal.costRate) : ''];
      });
      W.download('店铺对比_' + new Date().toISOString().slice(0, 10) + '.csv', W.toCsv(header, out), 'text/csv;charset=utf-8');
      W.toast('已导出 ' + out.length + ' 行');
    });
    root.querySelectorAll('[data-spreset]').forEach(b => b.addEventListener('click', () => {
      W.ui.shopsMode = b.getAttribute('data-spreset');
      W.renderShops();
    }));
    root.querySelectorAll('[data-spdrill]').forEach(tr => tr.addEventListener('click', () => {
      openShopDrill(tr.getAttribute('data-spdrill'));
    }));
    W.bindSortClicks(root, 'data-sort', W.ui.shopsSort, () => W.renderShops());
    W.tblBindAll(root, () => W.renderShops());
  }

  /* ============ 全局事件与初始化 ============ */
  function bindGlobal() {
    document.querySelectorAll('#nav button[data-view]').forEach(b => {
      b.addEventListener('click', () => W.setView(b.getAttribute('data-view')));
    });
    bindShopSwitch();
    bindRoiCfg();
    const hc = document.getElementById('helpClose');
    if (hc) hc.addEventListener('click', closeHelp);
    const hm = document.getElementById('helpModal');
    if (hm) hm.addEventListener('click', e => { if (e.target === hm) closeHelp(); });
    const igc = document.getElementById('importGuideClose');
    if (igc) igc.addEventListener('click', closeImportGuide);
    const igm = document.getElementById('importGuideModal');
    if (igm) igm.addEventListener('click', e => { if (e.target === igm) closeImportGuide(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeHelp(); closeImportGuide(); } });
    // 优化操作输入有 0.5 秒防抖保存，关闭/切走页面前强制落盘
    const flushOps = () => { if (W.flushPlanOps) W.flushPlanOps(); };
    window.addEventListener('pagehide', flushOps);
    window.addEventListener('beforeunload', flushOps);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flushOps(); });
    document.addEventListener('click', e => {
      const l = e.target.closest('[data-view-link]');
      if (l) W.setView(l.getAttribute('data-view-link'));
      const cp = e.target.closest('[data-pcopy]');
      if (cp) {
        e.stopPropagation();
        W.copyText(cp.getAttribute('data-pcopy'), cp.getAttribute('data-pcopy-label'));
      }
    });
    // 滚动/缩放时联动页面底部悬浮横向滚动条
    let hsRaf = 0;
    const hsSync = () => {
      if (hsRaf) return;
      hsRaf = requestAnimationFrame(() => { hsRaf = 0; if (W.syncHScroll) W.syncHScroll(); });
    };
    window.addEventListener('scroll', hsSync, { passive: true });
    window.addEventListener('resize', hsSync);
  }

  async function init() {
    let stored = null;
    try { stored = await W.storage.load(); } catch (e) { stored = null; }
    const seed = window.WXT_SEED;

    // 多店铺初始化：兼容旧版单数据集
    let rawForLegacy = stored;
    if (stored && Array.isArray(stored.shops) && stored.shops.length) {
      const cid = stored.currentId || stored.shops[0].id;
      const cur = stored.shops.find(s => s.id === cid) || stored.shops[0];
      rawForLegacy = cur.data || {};
    }
    W.shopManager.init(stored, seed);
    W.data = W.decode(W.shopManager.current().data || { rows: [] });

    const UPGRADE_FLAG = 'wxt_upgrade_cleanup_v1';
    let upgraded = false;
    try { upgraded = !!localStorage.getItem(UPGRADE_FLAG); } catch (e) { /* ignore */ }
    const files = (rawForLegacy && rawForLegacy.files) || [];
    const legacyOnly = files.length > 0 && files.every(f => f && (f.legacy || !f.id));
    if (legacyOnly && !upgraded) {
      // 旧版内置报表：首次升级时清掉报表数据，保留商品分类和已有附件
      W.data = W.decode({
        v: 1, dates: [], scenes: [], subjects: [], plans: [], units: [],
        categories: (rawForLegacy && rawForLegacy.categories) || {},
        kinds: (rawForLegacy && rawForLegacy.kinds) || [],
        rows: [], files: [], attachments: (rawForLegacy && rawForLegacy.attachments) || [],
        linkPositions: (rawForLegacy && rawForLegacy.linkPositions) || {},
        linkPositionKinds: (rawForLegacy && rawForLegacy.linkPositionKinds) || [],
        blockedPlans: (rawForLegacy && rawForLegacy.blockedPlans) || [],
        blockedUnits: (rawForLegacy && rawForLegacy.blockedUnits) || [],
        planOps: (rawForLegacy && rawForLegacy.planOps) || {},
        alertCfg: (rawForLegacy && rawForLegacy.alertCfg) || null,
        goalCfg: (rawForLegacy && rawForLegacy.goalCfg) || null,
        classRules: (rawForLegacy && rawForLegacy.classRules) || [],
        contentRows: (rawForLegacy && rawForLegacy.contentRows) || [],
        kwRows: (rawForLegacy && rawForLegacy.kwRows) || [],
        audRows: (rawForLegacy && rawForLegacy.audRows) || [],
        creRows: (rawForLegacy && rawForLegacy.creRows) || [],
        geoRows: (rawForLegacy && rawForLegacy.geoRows) || [],
        biz: (rawForLegacy && rawForLegacy.biz) || {}
      });
      W.shopManager.syncCurrent();
    }
    W.applyClassCache();
    if (!W.data.kinds.includes('未分类')) W.data.kinds.push('未分类');
    if (legacyOnly && !upgraded) await W.persist();
    else if (!stored || !Array.isArray(stored.shops)) await W.persist(); // 迁移旧格式到多店铺
    try { localStorage.setItem(UPGRADE_FLAG, '1'); } catch (e) { /* ignore */ }

    bindGlobal();
    renderShopSwitch();
    W.updateSummary();
    W.setView(W.data.rows.length ? 'overview' : 'import');
    if (W.storage.mode === 'memory') {
      W.toast('数据无法自动保存：请用「启动.bat」打开工具', 5000);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
