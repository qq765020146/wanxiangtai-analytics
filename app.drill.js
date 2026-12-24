(function () {
  'use strict';
  const W = window.W;
  const esc = W.esc;
  const NEED = { kind: 0, subject: 1, scene: 2, plan: 3, unit: 4, detail: 5 };

  W.ui = {
    view: 'drill',
    level: 'kind',
    sel: { kind: null, scene: null, sid: null, pid: null, uid: null, from: null, to: null, dateMode: 'd7' },
    search: { kind: '', subject: '', scene: '', plan: '', unit: '', detail: '' },
    sort: {},
    quickCustomOpen: false,
    colWidths: {},
    searchType: '',
    planTagFilter: [],
    kindFilter: [],
    linkFilter: [],
    stageFilter: [],
    trendMode: 'week'
  };

  const COPY_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>';
  function copyBtn(value, label) {
    if (!value) return '';
    return '<button class="copy-btn" data-copy="' + esc(value) + '" data-copy-label="' + esc(label || '') + '" title="复制' + (label || '') + '" tabindex="-1">' + COPY_SVG + '</button>';
  }
  const STAR_SVG = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.4l-5.8 3 1.1-6.4L2.6 9.4l6.5-.9z"/></svg>';
  const FILTER_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 5h18l-7 8v5l-4 2v-7L3 5z"/></svg>';

  /* ---------- 选择与导航 ---------- */
  W.resetSel = function () {
    const s = W.ui.sel;
    s.kind = null; s.scene = null; s.sid = null; s.pid = null; s.uid = null;
    s.from = null; s.to = null; s.dateMode = 'd7';
    W.ui.level = 'kind';
    W.ui.kindFilter = [];
    W.ui.planTagFilter = [];
    W.ui.linkFilter = [];
    W.ui.stageFilter = [];
  };

  W.pickKind = function (kind) {
    const s = W.ui.sel;
    s.kind = kind; s.sid = null; s.pid = null; s.uid = null;
    const hasSubject = W.data.rows.some(r => r.sid && W.kindOf(r.sid) === kind);
    W.ui.level = (kind === '短视频' && !hasSubject) ? 'plan' : 'subject';
    W.renderDrill();
  };

  W.selectRow = function (level, key) {
    const s = W.ui.sel;
    if (level === 'kind') { W.pickKind(key); return; }
    if (level === 'subject') {
      s.sid = key; s.pid = null; s.uid = null;
      W.ui.level = s.scene ? 'plan' : 'scene';
    } else if (level === 'scene') {
      s.scene = key; s.pid = null; s.uid = null;
      W.ui.level = 'plan';
    } else if (level === 'plan') {
      s.pid = key; s.uid = null;
      W.ui.level = W.data.rows.some(r => r.pid === key && r.uid) ? 'unit' : 'detail';
    } else if (level === 'unit') {
      s.uid = key;
      W.ui.level = 'detail';
    }
    W.renderDrill();
  };

  W.crumbTo = function (target) {
    const s = W.ui.sel;
    if (target === 'reset') { W.resetSel(); W.renderDrill(); return; }
    if (target === 'kind') { s.sid = null; s.pid = null; s.uid = null; s.scene = null; W.ui.level = 'kind'; W.renderDrill(); return; }
    if (target === 'subject') { s.sid = null; s.pid = null; s.uid = null; s.scene = null; W.ui.level = 'subject'; W.renderDrill(); return; }
    if (target === 'scene') { s.pid = null; s.uid = null; W.ui.level = 'scene'; W.renderDrill(); return; }
    if (target === 'plan') {
      if (s.pid && !s.kind && !s.sid && !s.scene) { s.uid = null; W.ui.level = 'plan'; W.renderDrill(); return; }
      s.pid = null; s.uid = null; W.ui.level = 'plan'; W.renderDrill(); return;
    }
    if (target === 'unit') { s.uid = null; W.ui.level = 'unit'; W.renderDrill(); return; }
  };

  W.drillBack = function () {
    const lv = W.ui.level;
    if (lv === 'kind') { W.setView('overview'); return; }
    if (lv === 'detail' && W.ui.sel.uid) { W.crumbTo('unit'); return; }
    const parent = { subject: 'kind', scene: 'subject', plan: 'scene', unit: 'plan', detail: 'plan' }[lv];
    if (parent) W.crumbTo(parent);
  };

  /* ---------- 日期区间（固定在表头，不改变下钻位置） ---------- */
  W.applyQuick = function (mode) {
    const s = W.ui.sel;
    if (mode === 'custom') { W.ui.quickCustomOpen = true; W.renderDrill(); return; }
    if (mode === 'day') {
      const d = W.defaultDay();
      if (d) { s.from = d; s.to = d; s.dateMode = 'day'; }
    } else if (mode === 'week') {
      const r = W.presetRange('week');
      s.from = r[0]; s.to = r[1]; s.dateMode = 'week';
    } else {
      const r = W.presetRange(mode === 'all' ? 'all' : mode);
      s.from = r[0]; s.to = r[1]; s.dateMode = mode;
    }
    W.ui.quickCustomOpen = false;
    W.renderDrill();
  };

  W.defaultDay = function () {
    const ds = W.data.dates;
    if (!ds.length) return null;
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    let pick = null;
    for (const x of ds) { if (x <= iso) pick = x; else break; }
    return pick || ds[ds.length - 1];
  };

  W.shiftDay = function (dir) {
    const s = W.ui.sel;
    if (!s.from) return;
    if (s.dateMode === 'week') {
      if (!W.canShiftWeek(s.from, dir)) return;
      const nr = W.weekShiftRange(s.from, dir);
      s.from = nr[0]; s.to = nr[1];
      W.renderDrill();
      return;
    }
    if (s.dateMode !== 'day') return;
    const ds = W.data.dates;
    const i = ds.indexOf(s.from);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ds.length) return;
    s.from = s.to = ds[j];
    W.renderDrill();
  };

  W.applyQuickCustom = function () {
    const a = document.getElementById('quick-from');
    const b = document.getElementById('quick-to');
    if (!a || !b || !a.value || !b.value) { W.toast('请选择开始和结束日期'); return; }
    let from = a.value, to = b.value;
    if (from > to) { const t = from; from = to; to = t; }
    const s = W.ui.sel;
    s.from = from; s.to = to; s.dateMode = 'custom';
    W.ui.quickCustomOpen = false;
    W.renderDrill();
  };

  /* ---------- 星标重点计划 ---------- */
  W.starList = function () {
    if (!Array.isArray(W.data.starPlans)) W.data.starPlans = [];
    return W.data.starPlans;
  };
  W.isStarred = function (pid) {
    return !!pid && W.starList().some(x => x.pid === pid);
  };
  W.toggleStar = function (pid, scene, pname) {
    if (!pid) return;
    const arr = W.starList();
    const i = arr.findIndex(x => x.pid === pid);
    if (i >= 0) {
      arr.splice(i, 1);
      W.toast('已取消关注 ' + pid);
    } else {
      arr.push({ pid, scene: scene || '', pname: pname || '', ts: Date.now() });
      W.toast('已加入重点关注：' + (pname || pid));
    }
    W.persist();
    if (W.ui.view === 'focus') W.renderFocus(); else W.renderDrill();
  };

  /* ---------- 计划归属 ---------- */
  W.planTagKinds = function () {
    if (!Array.isArray(W.data.planTagKinds)) {
      W.data.planTagKinds = ['拉新计划', '收割计划', '人群纠偏计划'];
    }
    return W.data.planTagKinds;
  };
  W.planTagOf = function (pid) {
    return (W.data.planTags || {})[pid] || '';
  };
  W.setPlanTag = function (pid, tag) {
    if (!pid) return;
    if (!W.data.planTags) W.data.planTags = {};
    if (tag) W.data.planTags[pid] = tag;
    else delete W.data.planTags[pid];
    W.persist();
    W.renderDrill();
  };

  /* ---------- 数据范围 ---------- */
  function kindLabelOf(r) {
    return r.sid ? W.kindOf(r.sid) : '短视频';
  }

  function matchFilters(r, level, s) {
    if (NEED[level] >= 1 && s.kind != null && kindLabelOf(r) !== s.kind) return false;
    if (level !== 'scene' && s.scene && r.scene !== s.scene) return false;
    if (NEED[level] >= 2 && s.sid != null && r.sid !== s.sid) return false;
    if ((NEED[level] >= 4 || level === 'plan') && s.pid != null && r.pid !== s.pid) return false;
    if (NEED[level] >= 5 && s.uid !== null && (r.uid || '') !== s.uid) return false;
    if (W.ui.stageFilter && W.ui.stageFilter.length && r.sid) {
      const stage = W.stageOf(r.sid) || '__none';
      if (!W.ui.stageFilter.includes(stage)) return false;
    }
    return true;
  }

  function scopeRowsIn(from, to, includeBlocked) {
    const s = W.ui.sel;
    const level = W.ui.level;
    return W.data.rows.filter(r => {
      if (from && (r.d < from || r.d > to)) return false;
      if (!matchFilters(r, level, s)) return false;
      if (!includeBlocked && W.isRowBlocked && W.isRowBlocked(r)) return false;
      return true;
    });
  }

  W.scopeRows = function () {
    return scopeRowsIn(W.ui.sel.from, W.ui.sel.to);
  };

  function emptySums() { return W.blankSums(); }

  W.groupRows = function (level, rows) {
    const map = new Map();
    for (const r of rows) {
      let key;
      if (level === 'kind') key = kindLabelOf(r);
      else if (level === 'subject') key = r.sid;
      else if (level === 'scene') key = r.scene;
      else if (level === 'plan') key = r.pid || '';
      else if (level === 'unit') key = r.uid || '';
      else key = r.d;
      let g = map.get(key);
      if (!g) {
        g = { key, sums: emptySums(), sids: new Set(), pids: new Set(), uids: new Set(), scenes: new Set(), count: 0, name: '', pname: '', scene: '', date: '', units: [] };
        map.set(key, g);
      }
      W.addToSums(g.sums, r);
      g.count++;
      if (r.sid) g.sids.add(r.sid);
      g.pids.add(r.pid);
      if (r.uid) g.uids.add(r.uid);
      g.scenes.add(r.scene);
      if (level === 'subject' && !g.name) g.name = W.data.subjects.get(r.sid) || '';
      if (level === 'plan') {
        if (!g.pname) g.pname = r.pname || '';
        if (!g.scene) g.scene = r.scene || '';
        g.units = [...g.uids];
      }
      if (level === 'unit') {
        if (!g.name) g.name = r.un || W.data.units.get(r.uid) || '';
        if (!g.pid) g.pid = r.pid || '';
        if (!g.pname) g.pname = r.pname || '';
        if (!g.scene) g.scene = r.scene || '';
      }
      if (level === 'scene') g.scene = r.scene;
      if (level === 'detail') g.date = r.d;
    }
    const out = [...map.values()];
    for (const g of out) {
      g.imp = g.sums.imp; g.clk = g.sums.clk; g.cost = g.sums.cost; g.carts = g.sums.carts;
      g.cons = g.sums.cons; g.dealAmt = g.sums.dealAmt; g.dealCnt = g.sums.dealCnt;
      Object.assign(g, W.metrics(g.sums));
    }
    return out;
  };

  function groupText(level, g) {
    const parts = [g.key];
    if (g.name) parts.push(g.name);
    if (g.pname) parts.push(g.pname);
    if (g.scene) parts.push(g.scene);
    if (g.units && g.units.length) parts.push(g.units.join(' '));
    if (g.date) parts.push(W.shortDate(g.date), g.date);
    return parts.join(' ').toLowerCase();
  }

  function applyGroupFilters(level, gs) {
    const q = (W.ui.search[level] || '').trim().toLowerCase();
    if (q) gs = gs.filter(g => groupText(level, g).includes(q));
    if (level === 'kind' && W.ui.kindFilter.length) {
      gs = gs.filter(g => W.ui.kindFilter.includes(g.key));
    }
    if (level === 'plan' && W.ui.planTagFilter.length) {
      gs = gs.filter(g => {
        const tag = W.planTagOf(g.key) || '';
        return W.ui.planTagFilter.some(f => f === '__none' ? !tag : tag === f);
      });
    }
    if (level === 'subject' && W.ui.linkFilter.length) {
      gs = gs.filter(g => {
        const pos = g.key ? W.linkPositionOf(g.key) : '';
        return W.ui.linkFilter.some(f => f === '__none' ? !pos : pos === f);
      });
    }
    return gs;
  }

  const METRIC_COLS = [
    { k: 'imp', t: '展现量', num: 1, get: g => g.imp, fmt: W.fmtInt },
    { k: 'clk', t: '点击量', num: 1, get: g => g.clk, fmt: W.fmtInt },
    { k: 'ctr', t: '点击率', num: 1, get: g => g.ctr, fmt: W.fmtPct },
    { k: 'cost', t: '花费', num: 1, get: g => g.cost, fmt: W.fmtMoney },
    { k: 'cpc', t: '平均点击花费', num: 1, get: g => g.cpc, fmt: W.fmtMoney },
    { k: 'carts', t: '总购物车数', num: 1, get: g => g.carts, fmt: W.fmtInt },
    { k: 'cartCost', t: '加购成本', num: 1, get: g => g.cartCost, fmt: W.fmtMoney },
    { k: 'cartRate', t: '加购率', num: 1, get: g => g.cartRate, fmt: W.fmtPct },
    { k: 'cons', t: '旺旺咨询量', num: 1, get: g => g.cons, fmt: W.fmtInt },
    { k: 'consultCost', t: '咨询成本', num: 1, get: g => g.consultCost, fmt: W.fmtMoney },
    { k: 'roi', t: '投入产出比', num: 1, get: g => g.roi, fmt: W.fmtRatio },
    { k: 'dealAmt', t: '总成交金额', num: 1, get: g => g.dealAmt, fmt: W.fmtMoney },
    { k: 'dealCost', t: '总成交成本', num: 1, get: g => g.dealCost, fmt: W.fmtMoney },
    { k: 'cvr', t: '点击转化率', num: 1, get: g => g.cvr, fmt: W.fmtPct }
  ];

  /* ---------- 周期环比：当前行下方追加一行，对比上一等长周期 ---------- */
  // 周期环比按钮放在统计区间里（推广分析 / 排行榜 / 重点关注共用）
  function pchgRowHTML(cur, prev, cols) {
    const special = new Set(['star', 'block', 'ublock', 'dblock', 'act', 'ops', 'opdate', 'opeff', '_diag', '__fstar', '__fblock', '__bact']);
    // 标签放在第一个非操作/非星标列（通常是 ID 或名称列）
    let labelIdx = cols.findIndex(c => c && !special.has(c.k));
    if (labelIdx < 0) labelIdx = 0;
    let html = '<tr class="pchg-row">';
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (!c) { html += '<td></td>'; continue; }
      if (i === labelIdx) {
        const cls = c.cls ? ' ' + c.cls : '';
        html += '<td class="pchg-first' + cls + '"><span class="pchg-label">周期环比</span></td>';
      } else if (c.num) {
        let curV = cur ? cur[c.k] : NaN;
        let prevV = prev ? prev[c.k] : NaN;
        if (typeof c.get === 'function') {
          try { curV = cur ? c.get(cur) : NaN; prevV = prev ? c.get(prev) : NaN; } catch (err) { /* 用字段值兜底 */ }
        }
        // 数值取上一周期（环比对比周期）的数据，放在上涨/下跌百分比上面
        const valTxt = prev ? ((c.fmt ? c.fmt : W.fmtInt)(prevV)) : '—';
        html += '<td class="num pchg-cell"><div class="pchg-val">' + valTxt + '</div><div class="pchg-chg">' + W.fmtChg(curV, prevV) + '</div></td>';
      } else {
        html += '<td' + (c.cls ? ' class="' + c.cls + '"' : '') + '></td>';
      }
    }
    return html + '</tr>';
  }

  function unitsHTML(g) {
    let list = g && g.units ? g.units : [];
    if (!list.length) return '<span class="muted">（无）</span>';
    const shown = list.slice(0, 2).join(', ') + (list.length > 2 ? ' +' + (list.length - 2) : '');
    const full = list.join(', ');
    return '<span class="cell-ellipsis" title="' + esc(full) + '">' + esc(shown) + '</span>' + copyBtn(full, '单元ID');
  }
  function unitGroupBlocked(g) {
    const sids = g && g.sids ? [...g.sids] : [];
    const pid = g && g.pid ? g.pid : '';
    if (!sids.length) return W.isUnitBlocked(g.key, '', pid);
    return sids.every(sid => W.isUnitBlocked(g.key, sid, pid));
  }

  function starHTML(g) {
    if (!g.key) return '';
    const on = W.isStarred(g.key);
    return '<button class="star-btn' + (on ? ' on' : '') + '" data-star="' + esc(g.key) + '" data-scene="' + esc(g.scene) + '" data-pname="' + esc(g.pname || '') + '" title="' + (on ? '取消重点关注' : '加入重点关注') + '">'
      + STAR_SVG + '</button>';
  }

  function blockBtnHTML(g) {
    if (!g.key) return '';
    const selSid = W.ui.sel && W.ui.sel.sid ? W.ui.sel.sid : '';
    const sids = selSid ? [selSid] : [];
    return '<button class="mini-btn block-btn" data-blockpid="' + esc(g.key) + '" data-blocksids="' + esc(sids.join(',')) + '" data-scene="' + esc(g.scene || '') + '" data-pname="' + esc(g.pname || '') + '" title="屏蔽当前宝贝下的该计划（按宝贝ID+单元ID分开），不影响同计划其他宝贝">屏蔽</button>';
  }

  function unitBlockBtnHTML(g) {
    if (!g.key) return '';
    const sids = [...g.sids];
    return '<button class="mini-btn block-btn" data-blockuid="' + esc(g.key) + '" data-blocksids="' + esc(sids.join(',')) + '" data-pid="' + esc(g.pid || '') + '" data-pname="' + esc(g.pname || '') + '" data-un="' + esc(g.name || '') + '" data-scene="' + esc(g.scene || '') + '" title="屏蔽该单元（按宝贝ID+单元ID分开屏蔽），不影响同计划其他单元">屏蔽</button>';
  }
  // 明细页（人群计划等无单元报表）：按宝贝ID屏蔽
  function sidBlockBtnHTML(s) {
    if (!s || !s.pid || (!s.sid && (s.uid === null || s.uid === undefined))) return '';
    return '<div class="detail-path" style="padding-top:8px"><button class="mini-btn block-btn" data-blockuid="' + esc(s.uid === null || s.uid === undefined ? '' : s.uid) + '" data-blocksids="' + esc(s.sid || '') + '" data-pid="' + esc(s.pid) + '" data-pname="' + esc(W.data.plans.get(s.pid) || '') + '" data-scene="' + esc(W.ui.sel.scene || '') + '" title="屏蔽当前宝贝/单元的投放，不影响同计划其他宝贝">屏蔽当前宝贝</button></div>';
  }

  function tagSelectHTML(g) {
    if (!g.key) return '<span class="muted">—</span>';
    const cur = W.planTagOf(g.key);
    const kinds = W.planTagKinds();
    let opts = '<option value="">未标记</option>';
    kinds.forEach(k => {
      opts += '<option value="' + esc(k) + '"' + (cur === k ? ' selected' : '') + '>' + esc(k) + '</option>';
    });
    opts += '<option value="__new__">＋ 新建归属…</option>';
    return '<select class="tag-select' + (cur ? ' has' : '') + '" data-tagpid="' + esc(g.key) + '">' + opts + '</select>';
  }

  function linkPosSelectHTML(sid) {
    if (!sid) return '<span class="muted">—</span>';
    const cur = W.linkPositionOf(sid);
    const kinds = W.linkPositionKinds();
    let opts = '<option value="">未设置</option>';
    kinds.forEach(k => {
      opts += '<option value="' + esc(k) + '"' + (cur === k ? ' selected' : '') + '>' + esc(k) + '</option>';
    });
    opts += '<option value="__new__">＋ 新建定位…</option>';
    return '<select class="tag-select link-select' + (cur ? ' has' : '') + '" data-linksid="' + esc(sid) + '">' + opts + '</select>';
  }

  /* ---------- 生意参谋列 ---------- */
  function bizIdsOfGroup(level, g) {
    if (level === 'kind') return g.sids;
    return g.key ? [g.key] : [];
  }

  function bizDays(from, to) {
    const p = from.split('-').map(Number), q = to.split('-').map(Number);
    return Math.round((Date.UTC(q[0], q[1] - 1, q[2]) - Date.UTC(p[0], p[1] - 1, p[2])) / 86400000) + 1;
  }

  function bizEntryFor(sid) {
    const s = W.ui.sel;
    if (!sid || !s.from || !s.to) return null;
    const biz = W.data.biz || {};
    if (s.dateMode === 'custom') return biz[sid + '@' + s.from + '_' + s.to] || null;
    const want = { d7: 7, d15: 15, d30: 30, day: 1, week: 7 }[s.dateMode] || 0;
    if (!want) return null;
    const prefix = sid + '@';
    let best = null;
    for (const k of Object.keys(biz)) {
      if (k.lastIndexOf(prefix, 0) !== 0) continue;
      const e = biz[k];
      if (!e || !e.from || !e.to) continue;
      if (bizDays(e.from, e.to) !== want) continue;
      if (!best || e.to > best.to) best = e;
    }
    return best;
  }

  function bizSum(level, groups) {
    let pay = 0, refund = 0, netPay = 0, visitors = 0, bounceW = 0, has = false;
    const seen = new Set();
    for (const g of groups) {
      for (const sid of bizIdsOfGroup(level, g)) {
        if (!sid || seen.has(sid)) continue;
        seen.add(sid);
        const b = bizEntryFor(sid);
        if (!b) continue;
        has = true;
        pay += b.pay || 0;
        refund += b.refund || 0;
        netPay += b.netPay || 0;
        const v = b.visitors || 0;
        visitors += v;
        if (isFinite(b.bounce)) bounceW += b.bounce * v;
      }
    }
    if (!has) return null;
    return { pay, refund, netPay, bounce: visitors > 0 ? bounceW / visitors : NaN };
  }

  function bizTotal(level, gs, key) {
    const a = bizSum(level, gs);
    if (!a) return key === 'ratio' ? NaN : a;
    if (key === 'ratio') {
      const cost = gs.reduce((x, g) => x + (Number(g.cost) || 0), 0);
      return a.netPay > 0 ? cost / a.netPay : NaN;
    }
    if (key === 'bounce') return a.bounce;
    return a[key];
  }

  function linkCols(level) {
    const agg = g => bizSum(level, [g]) || {};
    return [
      { k: 'bizPay', t: '链接支付金额', num: 1, get: g => agg(g).pay, fmt: W.fmtMoney, total: gs => W.fmtMoney(bizTotal(level, gs, 'pay')) },
      { k: 'bizRefund', t: '成功退款金额', num: 1, get: g => agg(g).refund, fmt: W.fmtMoney, total: gs => W.fmtMoney(bizTotal(level, gs, 'refund')) },
      { k: 'bizNet', t: '链接净支付金额', num: 1, get: g => agg(g).netPay, fmt: W.fmtMoney, total: gs => W.fmtMoney(bizTotal(level, gs, 'netPay')) },
      { k: 'bizRatio', t: '链接开支占比', num: 1, get: g => { const a = agg(g); return a.netPay > 0 ? g.cost / a.netPay : NaN; }, fmt: W.fmtPct, total: gs => W.fmtPct(bizTotal(level, gs, 'ratio')) },
      { k: 'bizBounce', t: '跳出率', num: 1, get: g => agg(g).bounce, fmt: W.fmtPct, total: gs => W.fmtPct(bizTotal(level, gs, 'bounce')) }
    ];
  }

  const COST_SHARE_COL = {
    k: 'costShare', t: '花费占比', num: 1,
    get: g => g.costShare, fmt: W.fmtPct,
    total: gs => W.fmtPct(gs.length ? 1 : NaN)
  };

  function idCols(level) {
    if (level === 'kind') return [
      { k: 'kind', t: '商品种类', get: g => g.key, filter: 'kind', html: g => '<span class="tag">' + esc(g.key) + '</span>' },
      { k: 'nSubj', t: '商品数', num: 1, get: g => g.sids.size },
      { k: 'nPlan', t: '计划数', num: 1, get: g => g.pids.size }
    ];
    if (level === 'subject') return [
      { k: 'sid', t: '宝贝ID', cls: 'idcell', get: g => g.key || '（计划级汇总）', copy: 1, raw: g => g.key },
      { k: 'name', t: '商品名称', cls: 'namecell', get: g => g.name || (g.key ? '—' : '（计划级数据）'), ell: 1, copy: 1, raw: g => g.name },
      { k: 'stage', t: '生命周期', get: g => g.key ? (W.stageOf(g.key) || '') : '',
        html: g => g.key ? '<span class="stage-tag ' + (g.key && W.stageOf(g.key) ? 'has' : '') + '">' + esc(W.stageOf(g.key) || '—') + '</span>' : '' },
      { k: 'linkPos', t: '链接定位', filter: 'linkPos', get: g => g.key ? W.linkPositionOf(g.key) : '', html: g => linkPosSelectHTML(g.key) },
      { k: 'nScene', t: '场景数', num: 1, get: g => g.scenes.size },
      { k: 'nPlan', t: '计划数', num: 1, get: g => g.pids.size }
    ];
    if (level === 'scene') return [
      { k: 'scene', t: '场景名字', get: g => g.key, html: g => '<span class="tag scene">' + esc(g.key) + '</span>' },
      { k: 'nPlan', t: '计划数', num: 1, get: g => g.pids.size },
      { k: 'nUnit', t: '单元数', num: 1, get: g => g.uids.size }
    ];
    if (level === 'plan') return [
      { k: 'star', t: '', cls: 'starcell', minW: 40, export: false, get: g => (W.isStarred(g.key) ? 1 : 0), html: g => starHTML(g) },
      { k: 'pid', t: '计划ID', cls: 'idcell', get: g => g.key || '（无计划信息）', copy: 1, raw: g => g.key },
      { k: 'pname', t: '计划名字', get: g => g.pname || '—', ell: 1, copy: 1, raw: g => g.pname },
      { k: 'tag', t: '计划归属', cls: 'tagcell', minW: 96, export: false, filter: 'planTag', get: g => W.planTagOf(g.key) || '', html: g => tagSelectHTML(g) },
      { k: 'units', t: '单元ID', cls: 'idcell', get: g => g.units && g.units.length ? g.units.join(', ') : '', html: g => unitsHTML(g) }
    ];
    if (level === 'unit') return [
      { k: 'uid', t: '单元ID', cls: 'idcell', get: g => g.key || '（无单元ID）', copy: 1, raw: g => g.key },
      { k: 'uname', t: '单元名字', cls: 'namecell', get: g => g.name || '—', ell: 1, copy: 1, raw: g => g.name },
      { k: 'nDays', t: '天数', num: 1, get: g => g.count }
    ];
    return [{ k: 'date', t: '日期', get: g => W.shortDate(g.date) }];
  }

  // 单元体检：与「当前区间全部单元的整体均值」对比，偏离超过 20% 标红/标绿
  // 若该计划只有一个单元，与自身计划比永远是 1（≈），因此改用全局单元均值作基准
  function healthCell(v, bench, fmt, opts) {
    opts = opts || {};
    const shown = v == null || !isFinite(v) ? (fmt ? fmt(v) : '—') : fmt(v);
    if (!isFinite(v)) return '<span class="unit-h">' + esc(shown) + '</span>';
    if (!isFinite(bench) || bench <= 0) return '<span class="unit-h" title="没有可比的基准">' + esc(shown) + ' <i>—</i></span>';
    const ratio = v / bench;
    const lowerIsBetter = !!opts.lower;
    let cls = 'flat', mark = '≈';
    if (ratio < 0.8) { cls = lowerIsBetter ? 'good' : 'bad'; mark = '↓'; }
    else if (ratio > 1.2) { cls = lowerIsBetter ? 'bad' : 'good'; mark = '↑'; }
    const tip = (opts.benchLabel || '整体均值') + ' ' + fmt(bench) + '；偏离 ' + ((ratio - 1) * 100).toFixed(0) + '%';
    return '<span class="unit-h ' + cls + '" title="' + esc(tip) + '">' + esc(shown) + ' <i>' + mark + '</i></span>';
  }
  const UNIT_HEALTH_COLS = [
    { k: 'hctr', t: '点击率vs整体', num: 1, get: g => g.ctr, fmt: W.fmtPct,
      html: g => healthCell(g.ctr, g._bench && g._bench.ctr, W.fmtPct), total: gs => '' },
    { k: 'hcvr', t: '转化率vs整体', num: 1, get: g => g.cvr, fmt: W.fmtPct,
      html: g => healthCell(g.cvr, g._bench && g._bench.cvr, W.fmtPct), total: gs => '' },
    { k: 'hcpc', t: '点击花费vs整体', num: 1, get: g => g.cpc, fmt: W.fmtMoney,
      html: g => healthCell(g.cpc, g._bench && g._bench.cpc, W.fmtMoney, { lower: true }), total: gs => '' }
  ];

  const METRIC_RENAME = { roi: '计划投产比', consultCost: '计划咨询成本', cons: '计划咨询量', dealAmt: '计划成交金额', dealCost: '计划成交成本' };

  const PROFIT_COLS = [
    { k: 'profitRoi', t: '真实投产比*', num: 1, get: g => g.profitRoi, fmt: W.fmtRatio },
    { k: 'breakevenRoi', t: '保本投产比*', num: 1, get: g => g.breakevenRoi, fmt: W.fmtRatio }
  ];
  function withProfit(cols) {
    // 默认展示真实投产比/保本投产比（未设置口径时用默认毛利率30%/退款率10%）
    const out = [];
    for (const c of cols) {
      out.push(c);
      if (c.k === 'roi') out.push(...PROFIT_COLS);
    }
    return out;
  }

  const OPS_COL = { k: 'ops', t: '优化操作', export: false, cls: 'opscell', minW: 120, w: 200, get: g => W.planOpOf(W.opKeyOf(g.key, g.units)), html: g => W.opsInputHTML(W.opKeyOf(g.key, g.units), false) };
  const BLOCK_COL = { k: 'block', t: '屏蔽', cls: 'actcell', minW: 56, export: false, get: g => (W.isBlocked(g.key) ? 1 : 0), html: g => blockBtnHTML(g) };
  const UNIT_BLOCK_COL = { k: 'ublock', t: '屏蔽', cls: 'actcell', minW: 56, export: false, get: g => (unitGroupBlocked(g) ? 1 : 0), html: g => unitBlockBtnHTML(g) };

  W.allCols = function (level) {
    const ids = idCols(level);
    if (level === 'kind' || level === 'subject') {
      const metrics = [];
      for (const c of METRIC_COLS) {
        const cc = METRIC_RENAME[c.k] ? Object.assign({}, c, { t: METRIC_RENAME[c.k] }) : c;
        metrics.push(cc);
        if (c.k === 'cost') metrics.push(COST_SHARE_COL);
      }
      return withProfit(ids.concat(metrics, linkCols(level)));
    }
    if (level === 'unit') return withProfit(ids.concat(UNIT_HEALTH_COLS, METRIC_COLS)).concat([UNIT_BLOCK_COL]);
    if (level === 'plan') return withProfit(ids.concat([OPS_COL], METRIC_COLS)).concat([BLOCK_COL]);
    if (level === 'detail') return withProfit(ids.concat(METRIC_COLS));
    return withProfit(ids.concat(METRIC_COLS));
  };

  const LEVEL_TITLE = { kind: '商品种类', subject: '宝贝ID', scene: '场景名字', plan: '计划ID', unit: '单元', detail: '按日期明细' };
  const LEVEL_UNIT = { kind: '个种类', subject: '个宝贝', scene: '个场景', plan: '个计划', unit: '个单元', detail: '天' };
  const SEARCH_PH = {
    kind: '搜索商品种类', subject: '搜索宝贝ID / 商品名称', scene: '搜索场景',
    plan: '搜索计划ID / 计划名字 / 单元ID', unit: '搜索单元ID / 单元名字', detail: '搜索日期，如 12/03'
  };

  /* ---------- 面包屑与日期条 ---------- */
  const BACK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';

  function crumbsHTML() {
    const s = W.ui.sel, lv = W.ui.level;
    const items = [];
    items.push({ label: '全部', go: 'reset', cur: lv === 'kind' && !s.kind && !s.scene });
    if (s.kind) items.push({ label: s.kind, go: 'kind', cur: lv === 'kind' });
    if (s.sid) items.push({ label: '宝贝 ' + s.sid, go: 'subject', cur: lv === 'subject' });
    if (s.scene) items.push({ label: s.scene, go: 'scene', cur: lv === 'scene' });
    if (s.pid) items.push({ label: '计划 ' + s.pid, go: 'plan', cur: lv === 'plan' });
    if (lv === 'unit' && (s.uid === null || s.uid === undefined)) items.push({ label: '全部单元', cur: true });
    if (s.uid !== null && s.uid !== undefined) items.push({ label: '单元 ' + (s.uid || '（无）'), go: 'unit', cur: lv === 'unit' });
    if (lv === 'detail') items.push({ label: '明细', cur: true });
    const body = items.map(it =>
      (it.cur
        ? '<span class="crumb current">' + esc(it.label) + '</span>'
        : '<button class="crumb" data-crumb="' + it.go + '">' + esc(it.label) + '</button>')
    ).join('<span class="sep">›</span>');
    return '<div class="crumbs">'
      + '<button class="crumb-back" data-drillback title="返回上一级">' + BACK_SVG + '</button>'
      + '<span class="sep">›</span>' + body + '</div>';
  }

  function quickBarHTML() {
    const s = W.ui.sel;
    const ds = W.data.dates;
    const presets = [['d7', '近7天'], ['d15', '近15天'], ['d30', '近30天'], ['day', '日'], ['week', '周'], ['custom', '自定义']];
    const active = W.ui.quickCustomOpen ? 'custom' : (s.from ? s.dateMode : '');
    const chips = presets.map(p =>
      '<button class="chip' + (active === p[0] ? ' active' : '') + '" data-quick="' + p[0] + '">' + p[1] + '</button>'
    ).join('');
    const rangeText = s.from
      ? '统计区间：<b>' + esc(W.rangeLabel(s.from, s.to)) + '</b>'
      : '统计区间：<b>全部日期</b>';
    const isWeek = s.dateMode === 'week';
    const idx = s.dateMode === 'day' ? ds.indexOf(s.from) : -1;
    let canPrev = idx > 0;
    let canNext = idx >= 0 && idx < ds.length - 1;
    if (isWeek) {
      canPrev = W.canShiftWeek(s.from, -1);
      canNext = W.canShiftWeek(s.from, 1);
    }
    const arrows = '<span class="quick-arrows">'
      + '<button class="quick-arrow" data-shift="-1" title="' + (isWeek ? '前一周' : '前一天') + '"' + (canPrev ? '' : ' disabled') + '>'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg></button>'
      + '<button class="quick-arrow" data-shift="1" title="' + (isWeek ? '后一周' : '后一天') + '"' + (canNext ? '' : ' disabled') + '>'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></button>'
      + '</span>';
    const open = W.ui.quickCustomOpen || s.dateMode === 'custom';
    const fromVal = s.from || (ds[0] || '');
    const toVal = s.to || (ds[ds.length - 1] || '');
    return '<div class="date-quick">'
      + '<span class="hint-line">' + rangeText + '</span>'
      + '<span class="quick-chips">' + chips + arrows + W.periodChgBtnHTML() + '</span>'
      + (open
        ? '<span class="quick-custom">'
          + '<input type="date" id="quick-from" min="' + (ds[0] || '') + '" max="' + (ds[ds.length - 1] || '') + '" value="' + fromVal + '">'
          + '<span class="hint-line">至</span>'
          + '<input type="date" id="quick-to" min="' + (ds[0] || '') + '" max="' + (ds[ds.length - 1] || '') + '" value="' + toVal + '">'
          + '<button class="btn sm primary" data-apply-quick>应用</button>'
          + '</span>'
        : '')
      + '</div>';
  }

  function shiftIso(iso, delta) {
    const p = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    dt.setUTCDate(dt.getUTCDate() + delta);
    return dt.toISOString().slice(0, 10);
  }

  function deltaHTML(curV, prevV) {
    if (!isFinite(curV) || !isFinite(prevV) || prevV <= 0) return '';
    const pct = (curV - prevV) / prevV * 100;
    const cls = pct >= 0 ? 'up' : 'down';
    return '<div class="kpi-delta ' + cls + '">环比 ' + (pct >= 0 ? '↑' : '↓') + ' ' + Math.abs(pct).toFixed(2) + '%</div>';
  }

  function kpisHTML() {
    const s = W.ui.sel;
    const level = W.ui.level;
    const m = W.agg(W.scopeRows());
    let prev = null;
    if (s.from && s.to) {
      const p = s.from.split('-').map(Number), q = s.to.split('-').map(Number);
      const days = Math.round((Date.UTC(q[0], q[1] - 1, q[2]) - Date.UTC(p[0], p[1] - 1, p[2])) / 86400000) + 1;
      const prevTo = shiftIso(s.from, -1);
      const prevFrom = shiftIso(prevTo, -(days - 1));
      prev = W.agg(scopeRowsIn(prevFrom, prevTo));
    }
    const rename = level === 'kind' || level === 'subject';
    const cards = [
      ['总花费', W.fmtMoney(m.cost), deltaHTML(m.cost, prev && prev.cost)],
      [rename ? '计划成交金额' : '总成交金额', W.fmtMoney(m.dealAmt), deltaHTML(m.dealAmt, prev && prev.dealAmt)],
      [rename ? '计划投产比' : '投入产出比', isFinite(m.roi) ? m.roi.toFixed(2) : '—', deltaHTML(m.roi, prev && prev.roi)],
      ['总购物车数', W.fmtInt(m.carts), deltaHTML(m.carts, prev && prev.carts)],
      [rename ? '计划咨询量' : '旺旺咨询量', W.fmtInt(m.cons), deltaHTML(m.cons, prev && prev.cons)],
      [rename ? '计划咨询成本' : '咨询成本', W.fmtMoney(m.consultCost), deltaHTML(m.consultCost, prev && prev.consultCost)]
    ];
    return '<div class="kpis">' + cards.map(c =>
      '<div class="kpi"><div class="label">' + c[0] + '</div><div class="value">' + c[1] + '</div>' + c[2] + '</div>'
    ).join('') + '</div>';
  }

  // 周趋势与波动率：按 7 个数据日一组切分当前区间，展示各周花费/ROI
  function trendHTML() {
    const rows = W.scopeRows();
    if (!rows.length) return '';
    const s = W.ui.sel;
    let from = s.from, to = s.to;
    let ds = W.data.dates;
    if (from && to) ds = ds.filter(d => d >= from && d <= to);
    if (!ds.length) return '';
    const mode = W.ui.trendMode === 'day' ? 'day' : 'week';
    let stats;
    if (mode === 'day') {
      const showDays = ds.slice(-14);
      stats = showDays.map(d => {
        const rr = rows.filter(r => r.d === d);
        return { label: d.slice(5).replace('-', '/'), m: W.agg(rr), tip: d };
      });
    } else {
      const buckets = [];
      let cur = [];
      // 从早到晚，每累计 7 个有数据的日期切一周
      for (const d of ds) {
        cur.push(d);
        if (cur.length === 7) { buckets.push(cur); cur = []; }
      }
      if (cur.length) {
        if (buckets.length && cur.length < 3) buckets[buckets.length - 1] = buckets[buckets.length - 1].concat(cur);
        else buckets.push(cur);
      }
      const show = buckets.slice(-6);
      stats = show.map(b => {
        const set = new Set(b);
        const rr = rows.filter(r => set.has(r.d));
        return { label: b[0].slice(5).replace('-', '/') + '–' + b[b.length - 1].slice(5).replace('-', '/'), m: W.agg(rr) };
      });
    }
    const rois = stats.map(x => x.m.roi).filter(v => isFinite(v));
    let cv = NaN;
    if (rois.length > 1) {
      const mean = rois.reduce((a, b) => a + b, 0) / rois.length;
      if (mean > 0) {
        const variance = rois.reduce((a, b) => a + (b - mean) * (b - mean), 0) / rois.length;
        cv = Math.sqrt(variance) / mean;
      }
    }
    const maxCost = Math.max.apply(null, stats.map(x => x.m.cost).concat([1]));
    const bars = stats.map(x => {
      const h = Math.max(4, Math.round(x.m.cost / maxCost * 42));
      const roi = isFinite(x.m.roi) ? x.m.roi.toFixed(2) : '—';
      return '<div class="trend-item" title="' + esc((x.tip || x.label) + ' · 花费 ' + W.fmtMoney(x.m.cost) + ' · ROI ' + roi) + '">'
        + '<div class="trend-bar" style="height:' + h + 'px"></div>'
        + '<div class="trend-roi">' + esc(roi) + '</div>'
        + '<div class="trend-label">' + esc(x.label) + '</div></div>';
    }).join('');
    const cvText = isFinite(cv) ? (cv * 100).toFixed(1) + '%' : '—';
    const cvCls = isFinite(cv) ? (cv > 0.5 ? 'bad' : (cv > 0.3 ? 'warn' : 'good')) : '';
    const tabs = '<span class="trend-tabs">'
      + '<button class="chip' + (mode === 'week' ? ' active' : '') + '" data-trend="week">分周趋势</button>'
      + '<button class="chip' + (mode === 'day' ? ' active' : '') + '" data-trend="day">分日趋势</button>'
      + '</span>';
    const hint = mode === 'day'
      ? '（每天一根柱，显示最近 ' + stats.length + ' 天' + (ds.length > 14 ? '，区间共 ' + ds.length + ' 天' : '') + '）'
      : '（每 7 个数据日一段，共 ' + stats.length + ' 段）';
    return '<div class="trend-card"><div class="trend-head">'
      + '<span class="trend-title">' + tabs + ' <span class="hint">' + hint + '</span></span>'
      + '<span class="trend-cv">ROI 波动率 <b class="' + cvCls + '">' + cvText + '</b>'
      + '<span class="hint">（变异系数，&gt;50% 波动大）</span></span>'
      + '</div><div class="trend-bars">' + bars + '</div></div>';
  }

  function tagSummaryHTML() {
    if (W.ui.level !== 'plan') return '';
    const gs = W.groupRows('plan', W.scopeRows());
    if (!gs.length) return '';
    const sums = new Map();
    let total = 0;
    for (const g of gs) {
      const tag = W.planTagOf(g.key) || '未标记';
      sums.set(tag, (sums.get(tag) || 0) + g.cost);
      total += g.cost;
    }
    if (!(total > 0)) return '';
    const kinds = W.planTagKinds();
    const palette = ['#2563eb', '#0e9f6e', '#f59e0b', '#ec4899', '#8b5cf6'];
    const order = kinds.concat(['未标记']);
    const chips = order.filter(t => (sums.get(t) || 0) > 0).map(t => {
      const v = sums.get(t);
      const idx = kinds.indexOf(t);
      const color = idx >= 0 ? palette[idx % palette.length] : '#94a3b8';
      return '<span class="tag-chip"><i style="background:' + color + '"></i>' + esc(t) +
        ' <b>' + W.fmtMoney(v) + '</b> · ' + (v / total * 100).toFixed(1) + '%</span>';
    }).join('');
    return '<div class="tag-summary"><span class="hint-line">计划归属花费：</span>' + chips + '</div>';
  }

  function stageFilterSelectHTML() {
    const sel = W.ui.stageFilter || [];
    const single = sel.length === 1 ? sel[0] : '';
    let html = '<select id="stageFilter" class="tag-filter" title="按商品生命周期筛选"><option value=""' + (sel.length ? '' : ' selected') + '>全部阶段</option>';
    if (sel.length > 1) html += '<option value="__multi" selected>已选 ' + sel.length + ' 项</option>';
    html += '<option value="__none"' + (single === '__none' ? ' selected' : '') + '>未设置</option>';
    W.productStageKinds().forEach(k => {
      html += '<option value="' + esc(k) + '"' + (single === k ? ' selected' : '') + '>' + esc(k) + '</option>';
    });
    return html + '</select>';
  }

  function tagFilterSelectHTML() {
    const sel = W.ui.planTagFilter;
    const single = sel.length === 1 ? sel[0] : '';
    let html = '<select id="tagFilter" class="tag-filter"><option value=""' + (sel.length ? '' : ' selected') + '>全部归属</option>';
    if (sel.length > 1) html += '<option value="__multi" selected>已选 ' + sel.length + ' 项</option>';
    html += '<option value="__none"' + (single === '__none' ? ' selected' : '') + '>未标记</option>';
    W.planTagKinds().forEach(k => {
      html += '<option value="' + esc(k) + '"' + (single === k ? ' selected' : '') + '>' + esc(k) + '</option>';
    });
    return html + '</select>';
  }

  function tablePanelHTML() {
    const level = W.ui.level;
    const cols = W.applyColConfig(W.allCols(level), level);
    const widths = W.colWidths(level);
    const hasWidths = Object.keys(widths).length > 0;
    const sort = W.ui.sort[level] || (level === 'detail' ? { k: 'date', dir: 'asc' } : { k: 'cost', dir: 'desc' });
    const head = W.tblHeadHTML(cols, {
      sortKey: sort.k, sortDir: sort.dir, widths,
      extra: c => {
        if (!c.filter) return '';
        const on = (c.filter === 'kind' && W.ui.kindFilter.length)
          || (c.filter === 'planTag' && W.ui.planTagFilter.length)
          || (c.filter === 'linkPos' && W.ui.linkFilter.length);
        return '<button class="col-filter-btn' + (on ? ' on' : '') + '" data-colfilter="' + c.filter + '" title="筛选">' + FILTER_SVG + '</button>';
      }
    });
    let path = '';
    if (level === 'detail') {
      const s = W.ui.sel;
      const name = W.data.subjects.get(s.sid) || '';
      path = '<div class="detail-path">'
        + '<span class="seg">商品种类 <b>' + esc(s.kind) + '</b></span>'
        + '<span class="seg">商品 <b>' + esc(name.length > 28 ? name.slice(0, 28) + '…' : name) + '</b>' + copyBtn(name, '商品名称') + '</span>'
        + '<span class="seg">场景 <b>' + esc(s.scene) + '</b></span>'
        + '<span class="seg">计划 <b>' + esc((s.pid || '').slice(0, 26)) + '</b>' + copyBtn(s.pid || '', '计划ID') + '</span>'
        + (s.uid !== null && s.uid !== undefined ? '<span class="seg">单元 <b>' + esc(s.uid || '（无单元ID）') + '</b>' + copyBtn(s.uid || '', '单元ID') + '</span>' : '')
        + '<span class="seg">日期 <b>' + esc(W.rangeLabel(s.from, s.to)) + '</b></span>'
        + '</div>'
        + sidBlockBtnHTML(s);
    }
    return '<div class="panel">'
      + '<div class="panel-head">'
      + '<div class="panel-title">' + LEVEL_TITLE[level] + ' <span class="hint" id="level-count"></span></div>'
      + '<div class="panel-actions">'
      + (level === 'plan' ? tagFilterSelectHTML() : '')
      + ((level === 'kind' || level === 'subject')
          ? '<button class="col-filter-btn' + (W.ui.stageFilter.length ? ' on' : '') + '" data-colfilter="stage" title="按生命周期筛选">' + FILTER_SVG + '</button>' : '')
      + '<div class="gsearch" data-gs>'
      + '<div class="gsearch-box">'
      + '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>'
      + '<select id="search-type" class="search-type" title="选择搜索范围">'
      + [['', '全部'], ['kind', '商品种类'], ['subject', '宝贝ID'], ['plan', '计划ID'], ['pname', '计划名字'], ['unit', '单元ID']]
        .map(p => '<option value="' + p[0] + '"' + (W.ui.searchType === p[0] ? ' selected' : '') + '>' + p[1] + '</option>').join('')
      + '</select>'
      + '<input id="search-input" autocomplete="off" placeholder="' + SEARCH_PH[level] + '" value="' + esc(W.ui.search[level] || '') + '">'
      + '</div><div class="gsearch-drop hidden" id="searchDrop"></div></div>'
      + W.colConfigBtnHTML()
      + '<button class="btn sm" data-export>导出 CSV</button>'
      + '</div></div>'
      + tagSummaryHTML()
      + '<div class="profit-hint hint-line">* 真实/保本投产比按当前口径估算：毛利率 ' + (W.roiCfg.margin * 100).toFixed(0) + '%、退款率 ' + (W.roiCfg.refund * 100).toFixed(0) + '%（默认值）。<button class="link-btn" id="roiCfgLink">修改口径</button></div>'
      + path
      + '<div class="table-wrap"><table class="data' + (hasWidths ? ' fixed' : '') + '" data-wscope="' + level + '"><thead><tr>' + head + '</tr></thead>'
      + '<tbody id="level-tbody"></tbody><tfoot id="level-tfoot"></tfoot></table></div>'
      + '</div>';
  }

  function cellHTML(col, g) {
    if (col.html) {
      return '<td class="' + (col.num ? 'num ' : '') + (col.cls || '') + '">' + col.html(g) + '</td>';
    }
    const v = col.get(g);
    let inner = col.num ? (col.fmt || W.fmtInt)(v) : esc(v == null ? '' : v);
    if (col.ell) inner = '<span class="cell-ellipsis" title="' + esc(v == null ? '' : v) + '">' + esc(v == null ? '' : v) + '</span>';
    if (col.copy) inner += copyBtn(col.raw ? col.raw(g) : '', col.t);
    return '<td class="' + (col.num ? 'num' : '') + (col.cls ? ' ' + col.cls : '') + '">' + inner + '</td>';
  }

  /* ---------- 全局搜索下拉 ---------- */
  const TYPE_LABEL = { kind: '商品种类', subject: '宝贝ID', plan: '计划ID', unit: '单元ID' };

  function suggestData(q) {
    const type = W.ui.searchType;
    const lower = q.toLowerCase();
    const has = x => String(x == null ? '' : x).toLowerCase().includes(lower);
    const out = [];
    const add = (t, key, label, sub) => { if (out.length < 18) out.push({ t, key, label, sub }); };
    if (!type || type === 'kind') {
      const kinds = new Set(W.data.rows.filter(r => r.sid).map(r => W.kindOf(r.sid)));
      [...kinds].forEach(k => { if (has(k)) add('kind', k, k, '商品种类'); });
      if (W.data.rows.some(r => !r.sid) && has('短视频')) add('kind', '短视频', '短视频', '计划级');
    }
    if (!type || type === 'subject') {
      W.data.subjects.forEach((name, sid) => { if (has(sid) || has(name)) add('subject', sid, name || '—', sid); });
      if (W.data.rows.some(r => !r.sid) && !W.data.subjects.has('') && (has('计划级') || has('（计划级汇总）'))) {
        add('subject', '', '（计划级汇总）', '计划级');
      }
    }
    if (!type || type === 'plan' || type === 'pname') {
      W.data.plans.forEach((name, pid) => { if (has(pid) || has(name)) add('plan', pid, name || '—', pid); });
    }
    if (!type || type === 'unit') {
      W.data.units.forEach((name, uid) => { if (has(uid) || has(name)) add('unit', uid, name || '—', uid); });
    }
    return out;
  }

  function updateSuggest() {
    const inp = document.getElementById('search-input');
    const drop = document.getElementById('searchDrop');
    if (!inp || !drop) return;
    const q = (inp.value || '').trim();
    if (!q) { W._suggest = []; drop.classList.add('hidden'); return; }
    const items = suggestData(q);
    W._suggest = items;
    if (!items.length) {
      drop.innerHTML = '<div class="gs-empty">没有匹配项</div>';
      drop.classList.remove('hidden');
      return;
    }
    drop.innerHTML = items.map((it, i) =>
      '<button class="gs-item" data-idx="' + i + '">'
      + '<span class="gs-type">' + TYPE_LABEL[it.t] + '</span>'
      + '<span class="gs-label">' + esc(it.label) + '</span>'
      + '<span class="gs-sub">' + esc(it.sub || '') + '</span></button>'
    ).join('');
    drop.classList.remove('hidden');
  }

  W.entityJump = function (idx) {
    const it = (W._suggest || [])[idx];
    if (!it) return;
    const s = W.ui.sel;
    const rows = W.data.rows;
    const clearSearch = () => { W.ui.search = { kind: '', subject: '', scene: '', plan: '', unit: '', detail: '' }; };
    if (it.t === 'kind') {
      s.kind = it.key; s.sid = null; s.scene = null; s.pid = null;
      W.ui.level = 'kind'; clearSearch(); W.ui.search.kind = it.key;
    } else if (it.t === 'subject') {
      const row = rows.find(r => r.sid === it.key);
      s.kind = row ? kindLabelOf(row) : null;
      s.sid = null; s.scene = null; s.pid = null;
      W.ui.level = 'subject'; clearSearch(); W.ui.search.subject = it.key;
    } else if (it.t === 'plan') {
      const prows = rows.filter(r => r.pid === it.key);
      if (!prows.length) return;
      const hasUnit = prows.some(r => r.uid);
      s.kind = null; s.sid = null; s.scene = null; s.uid = null;
      W.ui.kindFilter = []; W.ui.planTagFilter = []; W.ui.linkFilter = []; W.ui.stageFilter = [];
      clearSearch();
      if (hasUnit) {
        // 多链接计划：直接展示该计划下全部单元，不按某一个宝贝/场景截断
        s.pid = it.key;
        W.ui.level = 'unit';
      } else {
        s.pid = it.key;
        W.ui.level = 'plan';
      }
      if (s.from && s.to && !prows.some(r => r.d >= s.from && r.d <= s.to) && W.data.dates.length) {
        s.from = W.data.dates[0];
        s.to = W.data.dates[W.data.dates.length - 1];
        s.dateMode = 'all';
      }
      W.ui.quickCustomOpen = false;
      W.renderDrill();
      return;
    } else if (it.t === 'unit') {
      const row = rows.find(r => r.uid === it.key);
      if (!row) return;
      s.kind = kindLabelOf(row); s.scene = row.scene; s.sid = row.sid; s.pid = row.pid; s.uid = it.key;
      W.ui.level = 'unit'; clearSearch(); W.ui.search.unit = it.key;
    }
    W.ui.quickCustomOpen = false;
    const lvl = W.ui.level;
    let has = false;
    for (const r of W.data.rows) {
      if (s.from && (r.d < s.from || r.d > s.to)) continue;
      if (matchFilters(r, lvl, s)) { has = true; break; }
    }
    if (!has && W.data.dates.length) {
      s.from = W.data.dates[0];
      s.to = W.data.dates[W.data.dates.length - 1];
      s.dateMode = 'all';
    }
    W.renderDrill();
  };

  W.currentGroups = function () {
    const level = W.ui.level;
    let gs = W.groupRows(level, W.scopeRows());
    gs = applyGroupFilters(level, gs);
    const totalCost = gs.reduce((a, g) => a + (Number(g.cost) || 0), 0);
    for (const g of gs) g.costShare = totalCost > 0 ? g.cost / totalCost : NaN;
    if (level === 'unit') {
      // 基准取「当前日期区间内未屏蔽的全部单元行」的整体均值，避免单单元计划与自身比永远持平
      const s = W.ui.sel;
      const allUnitRows = W.data.rows.filter(r => r.uid && (!s.from || (r.d >= s.from && r.d <= s.to)) && !(W.isRowBlocked && W.isRowBlocked(r)));
      const bench = W.agg(allUnitRows);
      for (const g of gs) g._bench = bench;
    }
    const cols = W.allCols(level);
    let sort = W.ui.sort[level];
    if (!sort) {
      sort = level === 'detail' ? { k: 'date', dir: 'asc' } : { k: 'cost', dir: 'desc' };
      W.ui.sort[level] = sort;
    }
    const col = cols.find(c => c.k === sort.k) || cols.find(c => c.k === 'cost') || cols[0];
    const dir = sort.dir === 'asc' ? 1 : -1;
    gs.sort((a, b) => {
      let av, bv;
      if (col.k === 'date') { av = a.date; bv = b.date; }
      else { av = col.get(a); bv = col.get(b); }
      if (col.num) {
        av = (typeof av === 'number' && !isNaN(av)) ? av : -Infinity; bv = (typeof bv === 'number' && !isNaN(bv)) ? bv : -Infinity;
        return (av - bv) * dir;
      }
      return String(av == null ? '' : av).localeCompare(String(bv == null ? '' : bv), 'zh-CN') * dir;
    });
    return gs;
  };

  W.paintBody = function () {
    const level = W.ui.level;
    const tbody = document.getElementById('level-tbody');
    if (!tbody) return;
    const s = W.ui.sel;
    const allGs = W.currentGroups();
    const rawGs = applyGroupFilters(level, W.groupRows(level, scopeRowsIn(s.from, s.to, true)));
    const hiddenCount = Math.max(0, rawGs.length - allGs.length);
    const gs = allGs;
    const cols = W.applyColConfig(W.allCols(level), level);
    const pchgOn = W.getPeriodChg && W.getPeriodChg();
    const prevRange = pchgOn ? W.prevPeriodRange(s.from, s.to) : null;
    const prevMap = prevRange ? W.drillPrevMetricMap(level, prevRange.from, prevRange.to) : null;
    const cnt = document.getElementById('level-count');
    if (cnt) {
      cnt.textContent = '共 ' + gs.length + ' ' + (LEVEL_UNIT[level] || '') + (hiddenCount ? '（已屏蔽 ' + hiddenCount + ' 个）' : '');
    }
    if (!gs.length) {
      const msg = (level === 'plan' && hiddenCount)
        ? '<div class="big">计划已全部屏蔽</div>可到「重点关注 → 关停计划」页取消屏蔽'
        : ((level === 'unit' && hiddenCount)
          ? '<div class="big">单元已全部屏蔽</div>可到「重点关注 → 关停计划」页取消屏蔽'
          : ((level === 'detail' && hiddenCount)
            ? '<div class="big">该宝贝 / 单元已屏蔽</div>可到「重点关注 → 关停计划」页取消屏蔽'
            : '<div class="big">没有符合条件的数据</div>可以换个搜索词或返回上一层'));
      tbody.innerHTML = '<tr><td colspan="' + cols.length + '"><div class="empty">' + msg + '</div></td></tr>';
    } else {
      tbody.innerHTML = gs.map(g => {
        const clickable = level !== 'detail';
        const starred = level === 'plan' && W.isStarred(g.key);
        let row = '<tr class="' + (clickable ? 'clickable' : '') + (starred ? ' starred' : '') + '" data-row="' + level + '" data-key="' + esc(g.key) + '">'
          + cols.map(c => cellHTML(c, g)).join('') + '</tr>';
        if (pchgOn && prevMap) {
          const pkey = level === 'detail' ? shiftIso(g.date, -prevRange.days) : g.key;
          row += pchgRowHTML(g, prevMap.get(String(pkey)) || null, cols);
        }
        return row;
      }).join('');
    }
    const tfoot = document.getElementById('level-tfoot');
    if (tfoot) {
      if (!allGs.length) { tfoot.innerHTML = ''; return; }
      const sums = W.blankSums();
      for (const g of allGs) {
        sums.imp += g.sums.imp; sums.clk += g.sums.clk; sums.cost += g.sums.cost; sums.carts += g.sums.carts;
        sums.cons += g.sums.cons; sums.dealAmt += g.sums.dealAmt; sums.dealCnt += g.sums.dealCnt;
        sums.netDeal = (sums.netDeal || 0) + (g.sums.netDeal || 0);
        sums.profit = (sums.profit || 0) + (g.sums.profit || 0);
      }
      const m = W.metrics(sums);
      const METRIC_KEYS = new Set(METRIC_COLS.map(c => c.k).concat(['profitRoi', 'breakevenRoi']));
      let html = '<tr>';
      let labeled = false;
      for (const c of cols) {
        if (c.k === 'star' || c.k === 'block' || c.k === 'ops' || c.k === 'ublock' || c.k === 'dblock') { html += '<td></td>'; continue; }
        if (typeof c.total === 'function') {
          html += '<td class="num">' + c.total(allGs, m) + '</td>';
          continue;
        }
        if (METRIC_KEYS.has(c.k)) {
          html += '<td class="num">' + c.fmt(c.get(m)) + '</td>';
          continue;
        }
        if (c.num) {
          const total = allGs.reduce((a, g) => a + (Number(c.get(g)) || 0), 0);
          html += '<td class="num">' + (c.fmt ? c.fmt(total) : W.fmtInt(total)) + '</td>';
        } else if (!labeled) {
          html += '<td>合计</td>'; labeled = true;
        } else html += '<td></td>';
      }
      tfoot.innerHTML = html + '</tr>';
    }
  };

  W.exportCurrent = function () {
    const level = W.ui.level;
    const gs = W.currentGroups();
    const cols = W.applyColConfig(W.allCols(level), level).filter(c => c.export !== false);
    const header = cols.map(c => c.t);
    const rows = gs.map(g => cols.map(c => {
      if (c.k === 'date') return g.date;
      if (c.csvGet) return c.csvGet(g);
      const v = c.get(g);
      if (c.num && isFinite(v)) return (Math.round(v * 10000) / 10000);
      return v;
    }));
    const name = '下钻_' + LEVEL_TITLE[level] + '_' + new Date().toISOString().slice(0, 10) + '.csv';
    W.download(name, W.toCsv(header, rows), 'text/csv;charset=utf-8');
    W.toast('已导出 ' + gs.length + ' 行');
  };

  W.renderDrill = function () { return W.withScroll(renderDrillImpl); };
  function renderDrillImpl() {
    const root = document.getElementById('view-drill');
    if (!root) return;
    if (!W.data.rows.length) {
      root.innerHTML = '<div class="panel"><div class="empty" style="padding:70px 20px"><div class="big">还没有数据</div>'
        + '请在「数据导入」里拖入万相台报表 CSV，或导入《产品名称ID对照表》xlsx'
        + '<div style="margin-top:14px"><button class="btn primary" data-view-link="import">去导入数据</button></div></div></div>';
      bind();
      return;
    }
    const s = W.ui.sel;
    if (!s.from && W.data.dates.length) {
      const r = W.presetRange('d7');
      s.from = r[0]; s.to = r[1]; s.dateMode = 'd7';
    }
    const level = W.ui.level;
    let html = '<div class="drill-sticky-head">'
      + crumbsHTML()
      + '<div class="quick-card">' + quickBarHTML() + '</div>'
      + '</div>'
      + kpisHTML()
      + trendHTML()
      + tablePanelHTML();
    root.innerHTML = html;
    bind();
    W.paintBody();
    W.tblBindAll(root, () => W.renderDrill());
  }

  // 周期环比：当前周期各行下方追加一行，对比上一等长周期（共用）
  W.periodPrevRange = function (from, to) {
    if (!from || !to) return null;
    const p = String(from).split('-').map(Number), q = String(to).split('-').map(Number);
    const days = Math.round((Date.UTC(q[0], q[1] - 1, q[2]) - Date.UTC(p[0], p[1] - 1, p[2])) / 86400000) + 1;
    if (!(days > 0)) return null;
    const prevTo = shiftIso(String(from), -1);
    const prevFrom = shiftIso(prevTo, -(days - 1));
    return { from: prevFrom, to: prevTo, days };
  };
  // 通用：把项目列表按某个带 sums 的分组对象转成带指标的 prev 映射（键即对象 key）
  W.prevMetricMap = function (arr, keyOf) {
    const m = new Map();
    for (const o of arr) {
      if (!o) continue;
      const k = keyOf ? keyOf(o) : o.key;
      if (k == null) continue;
      m.set(String(k), W.metrics(o.sums || o));
    }
    return m;
  };
  // 在已有 tbody 行 HTML 后插入「周期环比」行；prevOf(item) 返回上周期指标对象，curOf(item) 返回当前指标对象
  W.pchgRowHTML = pchgRowHTML;
  W.withPeriodChgRows = function (htmls, items, cols, prevOf, curOf) {
    if (!W.getPeriodChg || !W.getPeriodChg()) return htmls.join('');
    let out = '';
    for (let i = 0; i < items.length; i++) {
      out += htmls[i] || '';
      const it = items[i];
      const cur = curOf ? curOf(it) : it;
      const prev = prevOf ? prevOf(it) : null;
      out += pchgRowHTML(cur, prev, cols);
    }
    return out;
  };
  W.bindPeriodChgClick = function () {
    if (W._pchgDocBound) return;
    W._pchgDocBound = true;
    document.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('[data-periodchg]') : null;
      if (!btn) return;
      e.stopPropagation();
      W.setPeriodChg(!W.getPeriodChg());
      const view = (W.ui && W.ui.view) || '';
      if (view === 'ranking' && W.renderRanking) W.renderRanking();
      else if (view === 'focus' && W.renderFocus) W.renderFocus();
      else if (view === 'drill' && W.renderDrill) W.renderDrill();
    });
  };
  // 推广分析：当前层级 + 当前区间 vs 上一等长周期同层级
  W.drillPrevMetricMap = function (level, prevFrom, prevTo) {
    const rows = W.data.rows.filter(r => {
      if (r.d < prevFrom || r.d > prevTo) return false;
      if (!matchFilters(r, level, W.ui.sel)) return false;
      if (W.isRowBlocked && W.isRowBlocked(r)) return false;
      return true;
    });
    let gs = applyGroupFilters(level, W.groupRows(level, rows));
    return W.prevMetricMap(gs, g => g.key);
  };

  function bind() {
    const root = document.getElementById('view-drill');
    if (!root || root.dataset.bound) return;
    root.dataset.bound = '1';
    if (W.bindPeriodChgClick) W.bindPeriodChgClick();
    if (!W._gsDocBound) {
      W._gsDocBound = true;
      document.addEventListener('click', e => {
        if (!e.target.closest('[data-gs]')) {
          const d = document.getElementById('searchDrop');
          if (d) d.classList.add('hidden');
        }
      });
    }
    root.addEventListener('click', function (e) {
      const gi = e.target.closest('.gs-item');
      if (gi) { e.preventDefault(); W.entityJump(parseInt(gi.getAttribute('data-idx'), 10)); return; }
      const cf = e.target.closest('[data-colfilter]');
      if (cf) { e.stopPropagation(); openColFilter(cf, cf.getAttribute('data-colfilter')); return; }
      if (e.target.closest('[data-drillback]')) { W.drillBack(); return; }
      const crumb = e.target.closest('[data-crumb]');
      if (crumb) { W.crumbTo(crumb.getAttribute('data-crumb')); return; }
      const quick = e.target.closest('[data-quick]');
      if (quick) { W.applyQuick(quick.getAttribute('data-quick')); return; }
      const trendBtn = e.target.closest('[data-trend]');
      if (trendBtn) { W.ui.trendMode = trendBtn.getAttribute('data-trend'); W.renderDrill(); return; }
      if (e.target.closest('[data-apply-quick]')) { W.applyQuickCustom(); return; }
      const shift = e.target.closest('[data-shift]');
      if (shift) { W.shiftDay(parseInt(shift.getAttribute('data-shift'), 10)); return; }
      const th = e.target.closest('th[data-sort]');
      if (th) { toggleSort(th.getAttribute('data-sort')); return; }
      if (e.target.closest('[data-periodchg]')) { return; }
      if (e.target.closest('[data-export]')) { W.exportCurrent(); return; }
      const ccb = e.target.closest('[data-colconfig]');
      if (ccb) {
        e.stopPropagation();
        const lv = W.ui.level;
        W.openColConfig(ccb, lv, W.allCols(lv), () => W.renderDrill());
        return;
      }
      if (e.target.id === 'roiCfgLink') { e.stopPropagation(); if (W.openRoiCfg) W.openRoiCfg(); return; }
      const cp = e.target.closest('[data-copy]');
      if (cp) { e.stopPropagation(); W.copyText(cp.getAttribute('data-copy'), cp.getAttribute('data-copy-label')); return; }
      if (e.target.closest('[data-oppid]')) { e.stopPropagation(); return; }
      const blk = e.target.closest('[data-blockpid]');
      if (blk) {
        e.stopPropagation();
        const sidsAttr = blk.getAttribute('data-blocksids') || '';
        const sids = sidsAttr ? sidsAttr.split(',').filter(Boolean) : [];
        W.toggleBlocked(blk.getAttribute('data-blockpid'), blk.getAttribute('data-scene'), blk.getAttribute('data-pname'), sids);
        return;
      }
      const blku = e.target.closest('[data-blockuid]');
      if (blku) {
        e.stopPropagation();
        const sidsAttr = blku.getAttribute('data-blocksids') || '';
        const sids = sidsAttr ? sidsAttr.split(',').filter(Boolean) : [''];
        W.toggleBlockedUnit(blku.getAttribute('data-blockuid'), sids, blku.getAttribute('data-pid'), blku.getAttribute('data-pname'), blku.getAttribute('data-un'), blku.getAttribute('data-scene'));
        return;
      }
      const bs = e.target.closest('[data-blocksid]');
      if (bs) {
        e.stopPropagation();
        W.toggleBlockedUnit('', [bs.getAttribute('data-blocksid')], bs.getAttribute('data-pid'), bs.getAttribute('data-pname'), '', bs.getAttribute('data-scene') || W.ui.sel.scene || '');
        return;
      }
      if (e.target.closest('select[data-tagpid]') || e.target.closest('select[data-linksid]')) { e.stopPropagation(); return; }
      const star = e.target.closest('[data-star]');
      if (star) {
        e.stopPropagation();
        W.toggleStar(star.getAttribute('data-star'), star.getAttribute('data-scene'), star.getAttribute('data-pname'));
        return;
      }
      const tr = e.target.closest('tr[data-row]');
      if (tr) { W.selectRow(tr.getAttribute('data-row'), tr.getAttribute('data-key')); return; }
    });
    root.addEventListener('change', function (e) {
      if (e.target.matches && e.target.matches('[data-oppid]')) {
        W.setPlanOp(e.target.getAttribute('data-oppid'), e.target.value, true);
        return;
      }
      if (e.target.id === 'search-type') {
        W.ui.searchType = e.target.value;
        updateSuggest();
        return;
      }
      if (e.target.id === 'tagFilter') {
        const v = e.target.value;
        if (v === '__multi') return;
        W.ui.planTagFilter = v ? [v] : [];
        W.renderDrill();
        return;
      }
      const ts = e.target.closest('select[data-tagpid]');
      if (ts) {
        let v = ts.value;
        const pid = ts.getAttribute('data-tagpid');
        if (v === '__new__') {
          const name = (prompt('新建计划归属名称（例如：拉新计划）') || '').trim();
          if (!name) { W.renderDrill(); return; }
          v = name;
          const kinds = W.planTagKinds();
          if (!kinds.includes(v)) kinds.push(v);
        }
        W.setPlanTag(pid, v);
        return;
      }
      const ls = e.target.closest('select[data-linksid]');
      if (ls) {
        let v = ls.value;
        const sid = ls.getAttribute('data-linksid');
        if (v === '__new__') {
          const name = (prompt('新建链接定位名称（例如：车位柜主链接）') || '').trim();
          if (!name) { W.renderDrill(); return; }
          v = name;
          const kinds = W.linkPositionKinds();
          if (!kinds.includes(v)) kinds.push(v);
        }
        W.setLinkPosition(sid, v);
        W.persist();
        W.renderDrill();
      }
    });
    root.addEventListener('focusin', function (e) {
      if (e.target.id === 'search-input') updateSuggest();
    });
    root.addEventListener('keydown', function (e) {
      if (e.target.id === 'search-input' && e.key === 'Enter') {
        if (W._suggest && W._suggest.length) {
          e.preventDefault();
          W.entityJump(0);
        }
      }
    });
    root.addEventListener('input', function (e) {
      if (e.target.matches && e.target.matches('[data-oppid]')) {
        W.setPlanOp(e.target.getAttribute('data-oppid'), e.target.value, false);
        return;
      }
      if (e.target.id === 'search-input') {
        W.ui.search[W.ui.level] = e.target.value;
        W.paintBody();
        updateSuggest();
      }
    });
  }

  function toggleSort(k) {
    const level = W.ui.level;
    const cur = W.ui.sort[level] || { k: 'cost', dir: 'desc' };
    if (cur.k === k) cur.dir = cur.dir === 'asc' ? 'desc' : 'asc';
    else W.ui.sort[level] = { k: k, dir: k === 'date' ? 'asc' : 'desc' };
    W.renderDrill();
  }

  /* ---------- 表头筛选下拉 ---------- */
  function closeColFilter() {
    const p = document.getElementById('colFilterPop');
    if (p) p.remove();
  }

  function openColFilter(btn, type) {
    closeColFilter();
    let opts, cur;
    if (type === 'kind') {
      const set = new Set();
      for (const r of W.data.rows) set.add(kindLabelOf(r));
      opts = [...set].sort((a, b) => a.localeCompare(b, 'zh-CN')).map(k => ({ v: k, label: k }));
      cur = W.ui.kindFilter.slice();
    } else if (type === 'linkPos') {
      const set = new Set(W.linkPositionKinds());
      for (const sid of Object.keys(W.data.linkPositions || {})) {
        const p = W.data.linkPositions[sid];
        if (p) set.add(p);
      }
      opts = [{ v: '__none', label: '未设置' }].concat(
        [...set].sort((a, b) => a.localeCompare(b, 'zh-CN')).map(k => ({ v: k, label: k }))
      );
      cur = W.ui.linkFilter.slice();
    } else if (type === 'stage') {
      const set = new Set(W.productStageKinds());
      opts = [{ v: '__none', label: '未设置' }].concat(
        [...set].map(k => ({ v: k, label: k }))
      );
      cur = (W.ui.stageFilter || []).slice();
    } else {
      opts = [{ v: '__none', label: '未标记' }].concat(W.planTagKinds().map(k => ({ v: k, label: k })));
      cur = W.ui.planTagFilter.slice();
    }
    const pop = document.createElement('div');
    pop.className = 'col-filter-pop';
    pop.id = 'colFilterPop';
    const cfTitle = type === 'kind' ? '按商品种类筛选（可多选）'
      : (type === 'linkPos' ? '按链接定位筛选（可多选）' : (type === 'stage' ? '按生命周期筛选（可多选）' : '按计划归属筛选（可多选）'));
    pop.innerHTML = '<div class="cf-title">' + cfTitle + '</div>'
      + '<input class="cf-search" placeholder="搜索">'
      + '<div class="cf-list">'
      + (opts.length
        ? opts.map(o => '<label class="cf-opt"><input type="checkbox" value="' + esc(o.v) + '"'
          + (cur.includes(o.v) ? ' checked' : '') + '><span>' + esc(o.label) + '</span></label>').join('')
        : '<div class="cf-empty">没有可选项</div>')
      + '</div>'
      + '<div class="cf-actions"><button class="btn sm" data-cfselectall>全选</button><button class="btn sm" data-cfclear>清除</button><button class="btn sm primary" data-cfapply>应用</button></div>';
    document.body.appendChild(pop);
    const r = btn.getBoundingClientRect();
    pop.style.left = Math.max(8, Math.min(window.innerWidth - 250, r.left - 20)) + 'px';
    pop.style.top = (r.bottom + 4) + 'px';
    const search = pop.querySelector('.cf-search');
    if (search) {
      search.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase();
        pop.querySelectorAll('.cf-opt').forEach(el => {
          const label = (el.querySelector('span') ? el.querySelector('span').textContent : '').toLowerCase();
          el.style.display = (!q || label.indexOf(q) >= 0) ? '' : 'none';
        });
      });
    }
    pop.addEventListener('click', e => {
      e.stopPropagation();
      if (e.target.closest('[data-cfselectall]')) {
        pop.querySelectorAll('.cf-opt').forEach(el => {
          if (el.style.display === 'none') return;
          const cb = el.querySelector('input');
          if (cb) cb.checked = true;
        });
        return;
      }
      if (e.target.closest('[data-cfapply]')) {
        const vals = [...pop.querySelectorAll('.cf-list input[type="checkbox"]:checked')].map(cb => cb.value);
        if (type === 'kind') W.ui.kindFilter = vals;
        else if (type === 'linkPos') W.ui.linkFilter = vals;
        else if (type === 'stage') W.ui.stageFilter = vals;
        else W.ui.planTagFilter = vals;
        closeColFilter();
        W.renderDrill();
        return;
      }
      if (e.target.closest('[data-cfclear]')) {
        if (type === 'kind') W.ui.kindFilter = [];
        else if (type === 'linkPos') W.ui.linkFilter = [];
        else if (type === 'stage') W.ui.stageFilter = [];
        else W.ui.planTagFilter = [];
        closeColFilter();
        W.renderDrill();
      }
    });
    const closeDoc = ev => {
      if (ev.target.closest('#colFilterPop') || ev.target.closest('[data-colfilter]')) return;
      document.removeEventListener('click', closeDoc);
      closeColFilter();
    };
    setTimeout(() => document.addEventListener('click', closeDoc), 0);
  }
})();
