(function () {
  'use strict';
  const W = window.W = window.W || {};

  /* ============ 主题（浅色 / 深色 / 护眼） ============ */
  W.THEMES = ['light', 'dark', 'eye'];
  W.THEME_KEY = 'wxt_theme_v1';
  W.getTheme = function () {
    try { const t = localStorage.getItem(W.THEME_KEY); return W.THEMES.indexOf(t) >= 0 ? t : 'light'; } catch (e) { return 'light'; }
  };
  W.applyTheme = function (t) {
    const name = W.THEMES.indexOf(t) >= 0 ? t : 'light';
    if (typeof document === 'undefined' || !document.documentElement) return;
    if (name === 'light') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', name);
  };
  W.setTheme = function (t) {
    const name = W.THEMES.indexOf(t) >= 0 ? t : 'light';
    try { localStorage.setItem(W.THEME_KEY, name); } catch (e) { /* ignore */ }
    W.applyTheme(name);
  };
  W.applyTheme(W.getTheme());

  /* ============ 工具函数 ============ */
  W.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[c]);
  };

  W.num = function (v) {
    if (v === undefined || v === null || v === '') return 0;
    const n = parseFloat(String(v).replace(/[,\s¥￥]/g, ''));
    return isFinite(n) ? n : 0;
  };

  W.isoDate = function (s) {
    const m = String(s || '').trim().match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
    if (!m) return null;
    return m[1] + '-' + String(+m[2]).padStart(2, '0') + '-' + String(+m[3]).padStart(2, '0');
  };

  W.shortDate = function (d) {
    if (!d) return '—';
    const p = d.split('-');
    return p[1] + '/' + p[2];
  };

  W.fmtInt = function (v) {
    if (v === null || v === undefined || !isFinite(v)) return '—';
    return Math.round(v).toLocaleString('zh-CN');
  };
  W.fmtMoney = function (v) {
    if (v === null || v === undefined || !isFinite(v)) return '—';
    return '¥' + v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  W.fmtMoney2 = W.fmtMoney;
  W.fmtPct = function (v) {
    if (v === null || v === undefined || !isFinite(v)) return '—';
    return (v * 100).toFixed(2) + '%';
  };
  W.fmtRatio = function (v) {
    if (v === null || v === undefined || !isFinite(v)) return '—';
    return v.toFixed(2);
  };
  W.M = function (a, b) { return b ? a / b : NaN; };

  W.newId = function (prefix) {
    return (prefix || 'f') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  };

  // 从文件名识别统计周期，例如 ..._2026-11-18_2026-12-17 (1).xls
  W.periodFromName = function (name) {
    const m = String(name || '').match(/(\d{4})[\/\-_.](\d{1,2})[\/\-_.](\d{1,2})\s*[_~\-至]\s*(\d{4})[\/\-_.](\d{1,2})[\/\-_.](\d{1,2})/);
    if (!m) return null;
    const iso = (y, mo, d) => y + '-' + String(+mo).padStart(2, '0') + '-' + String(+d).padStart(2, '0');
    return [iso(m[1], m[2], m[3]), iso(m[4], m[5], m[6])];
  };

  /* ============ 数据模型 ============ */
  W.data = {
    dates: [], scenes: [], subjects: new Map(), plans: new Map(), units: new Map(),
    categories: {}, kinds: [], rows: [], files: [], attachments: [],
    linkPositions: {}, linkPositionKinds: [], biz: {},
    productStages: {}, productStageKinds: ['新品', '潜力', '爆品', '清仓'],
    productRoi: {}, blockedPlans: [], blockedUnits: [], planOps: {}, colConfigs: {},
    alertCfg: null, goalCfg: null, classRules: [], contentRows: [],
    kwRows: [], audRows: [], creRows: [], geoRows: []
  };

  /* ============ 多店铺 ============ */
  // W.data 始终指向当前店铺的数据；W.shops 保存所有店铺的编码数据
  W.shops = [];
  W.currentShopId = null;

  W.decode = function (s) {
    const subjIds = [], planIds = [], unitIds = [];
    const subjects = new Map(), plans = new Map(), units = new Map();
    (s.subjects || []).forEach(o => { subjects.set(o.id, o.name || ''); subjIds.push(o.id); });
    (s.plans || []).forEach(o => { plans.set(o.id, o.name || ''); planIds.push(o.id); });
    (s.units || []).forEach(o => { units.set(o.id, o.name || ''); unitIds.push(o.id); });
    const rows = (s.rows || []).map(a => {
      const pi = a[3];
      return {
        d: s.dates[a[0]], sid: subjIds[a[1]] || '', scene: s.scenes[a[2]],
        pid: planIds[pi] || '', pname: plans.get(planIds[pi]) || '',
        uid: a[4] >= 0 ? (unitIds[a[4]] || '') : '', un: a[4] >= 0 ? (units.get(unitIds[a[4]]) || '') : '',
        imp: a[5] || 0, clk: a[6] || 0, cost: a[7] || 0, carts: a[8] || 0,
        cons: a[9] || 0, dealAmt: a[10] || 0, dealCnt: a[11] || 0,
        fid: a[12] || ''
      };
    });
    const files = (s.files || []).map((f, i) => {
      if (f && f.id) return Object.assign({}, f);
      const o = Object.assign({}, f || {});
      o.id = 'legacy-' + i;
      o.legacy = true;
      if (!o.type) o.type = '报表';
      return o;
    });
    files.forEach(f => {
      if ((f.type || '') === '生意参谋') {
        const per = W.periodFromName(f.name);
        if (per) { f.from = per[0]; f.to = per[1]; }
      }
    });
    const fileById = new Map(files.map(f => [f.id, f]));
    const biz = {};
    const rawBiz = s.biz || {};
    for (const k of Object.keys(rawBiz)) {
      const e = rawBiz[k];
      if (!e || typeof e !== 'object') continue;
      if (e.sid) { biz[k] = Object.assign({}, e); continue; }
      const f = fileById.get(e.fid);
      const per = f ? (W.periodFromName(f.name) || [f.from || '', f.to || '']) : ['', ''];
      const from = per[0] || '', to = per[1] || '';
      biz[k + '@' + from + '_' + to] = Object.assign({}, e, { sid: k, from, to });
    }
    return {
      dates: (s.dates || []).slice(),
      scenes: (s.scenes || []).slice(),
      subjects, plans, units,
      categories: Object.assign({}, s.categories || {}),
      kinds: (s.kinds || []).slice(),
      rows,
      contentRows: (s.contentRows || []).filter(r => r && r.d).map(r => Object.assign({}, r)),
      kwRows: (s.kwRows || []).filter(r => r && r.d).map(r => Object.assign({}, r)),
      audRows: (s.audRows || []).filter(r => r && r.d).map(r => Object.assign({}, r)),
      creRows: (s.creRows || []).filter(r => r && r.d).map(r => Object.assign({}, r)),
      geoRows: (s.geoRows || []).filter(r => r && r.d).map(r => Object.assign({}, r)),
      files,
      attachments: (s.attachments || []).slice(),
      starPlans: (s.starPlans || []).slice(),
      planTags: Object.assign({}, s.planTags || {}),
      planTagKinds: Array.isArray(s.planTagKinds)
        ? s.planTagKinds.slice()
        : ['拉新计划', '收割计划', '人群纠偏计划'],
      linkPositions: Object.assign({}, s.linkPositions || {}),
      linkPositionKinds: Array.isArray(s.linkPositionKinds) ? s.linkPositionKinds.slice() : [],
      productStages: Object.assign({}, s.productStages || {}),
      productStageKinds: Array.isArray(s.productStageKinds) ? s.productStageKinds.slice() : ['新品', '潜力', '爆品', '清仓'],
      productRoi: Object.assign({}, s.productRoi || {}),
      blockedPlans: (s.blockedPlans || []).slice(),
      blockedUnits: (s.blockedUnits || []).filter(Boolean).map(x => {
        const o = Object.assign({}, x);
        if (o.sids) {
          o.sids = Array.isArray(o.sids)
            ? o.sids.slice()
            : Object.keys(o.sids).filter(k => typeof o.sids[k] === 'string' && o.sids[k]);
          if (!o.sids.length) delete o.sids;
        }
        return o;
      }),
      colConfigs: (() => {
        const src = s.colConfigs && typeof s.colConfigs === 'object' ? s.colConfigs : {};
        const out = {};
        for (const k of Object.keys(src)) {
          const c = src[k];
          if (!c || typeof c !== 'object') continue;
          out[k] = {
            order: (Array.isArray(c.order) ? c.order : []).filter(x => typeof x === 'string'),
            hidden: (Array.isArray(c.hidden) ? c.hidden : []).filter(x => typeof x === 'string')
          };
        }
        return out;
      })(),
      planOps: (() => {
        const src = s.planOps && typeof s.planOps === 'object' ? s.planOps : {};
        const out = {};
        for (const k of Object.keys(src)) {
          const e = src[k];
          if (!e) continue;
          const key = /^[pu]:/.test(k) ? k : ('p:' + k);
          if (typeof e === 'string') out[key] = { text: e, date: '', ts: 0 };
          else out[key] = Object.assign({}, e);
        }
        return out;
      })(),
      classRules: (Array.isArray(s.classRules) ? s.classRules : []).filter(r => r && r.kw && r.kind)
        .map(r => ({ kw: String(r.kw).trim(), kind: String(r.kind).trim() })),
      alertCfg: s.alertCfg && typeof s.alertCfg === 'object' ? JSON.parse(JSON.stringify(s.alertCfg)) : null,
      goalCfg: s.goalCfg && typeof s.goalCfg === 'object' ? JSON.parse(JSON.stringify(s.goalCfg)) : null,
      biz
    };
  };

  W.encode = function (data) {
    const dates = [...data.dates].sort();
    const subjects = [...data.subjects.entries()].map(([id, name]) => ({ id, name }));
    const plans = [...data.plans.entries()].map(([id, name]) => ({ id, name }));
    const units = [...data.units.entries()].map(([id, name]) => ({ id, name }));
    const dIdx = new Map(dates.map((d, i) => [d, i]));
    const sIdx = new Map(subjects.map((o, i) => [o.id, i]));
    const pIdx = new Map(plans.map((o, i) => [o.id, i]));
    const uIdx = new Map(units.map((o, i) => [o.id, i]));
    const scIdx = new Map(data.scenes.map((x, i) => [x, i]));
    const rows = data.rows.map(r => [
      dIdx.get(r.d), r.sid ? sIdx.get(r.sid) : -1, scIdx.get(r.scene), r.pid ? pIdx.get(r.pid) : -1, r.uid ? uIdx.get(r.uid) : -1,
      +(+r.imp).toFixed(2), +(+r.clk).toFixed(2), +(+r.cost).toFixed(2), +(+r.carts).toFixed(2),
      +(+r.cons).toFixed(2), +(+r.dealAmt).toFixed(2), +(+r.dealCnt).toFixed(2), r.fid || ''
    ]);
    return {
      v: 1, created: new Date().toISOString().slice(0, 10),
      dates, scenes: data.scenes.slice(), subjects, plans, units,
      categories: data.categories, kinds: data.kinds.slice(), rows, files: data.files.slice(),
      contentRows: (data.contentRows || []).filter(r => r && r.d).map(r => Object.assign({}, r)),
      kwRows: (data.kwRows || []).filter(r => r && r.d).map(r => Object.assign({}, r)),
      audRows: (data.audRows || []).filter(r => r && r.d).map(r => Object.assign({}, r)),
      creRows: (data.creRows || []).filter(r => r && r.d).map(r => Object.assign({}, r)),
      geoRows: (data.geoRows || []).filter(r => r && r.d).map(r => Object.assign({}, r)),
      attachments: (data.attachments || []).slice(),
      starPlans: (data.starPlans || []).slice(),
      planTags: Object.assign({}, data.planTags || {}),
      planTagKinds: (data.planTagKinds || ['拉新计划', '收割计划', '人群纠偏计划']).slice(),
      linkPositions: Object.assign({}, data.linkPositions || {}),
      linkPositionKinds: (data.linkPositionKinds || []).slice(),
      productStages: Object.assign({}, data.productStages || {}),
      productStageKinds: (data.productStageKinds || ['新品', '潜力', '爆品', '清仓']).slice(),
      productRoi: Object.assign({}, data.productRoi || {}),
      blockedPlans: (data.blockedPlans || []).slice(),
      blockedUnits: (data.blockedUnits || []).slice(),
      colConfigs: Object.assign({}, data.colConfigs || {}),
      planOps: Object.assign({}, data.planOps || {}),
      classRules: (Array.isArray(data.classRules) ? data.classRules : []).filter(r => r && r.kw && r.kind)
        .map(r => ({ kw: String(r.kw).trim(), kind: String(r.kind).trim() })),
      alertCfg: data.alertCfg && typeof data.alertCfg === 'object' ? JSON.parse(JSON.stringify(data.alertCfg)) : null,
      goalCfg: data.goalCfg && typeof data.goalCfg === 'object' ? JSON.parse(JSON.stringify(data.goalCfg)) : null,
      biz: Object.assign({}, data.biz || {})
    };
  };

  W.kindOf = function (sid) { return W.data.categories[sid] || '未分类'; };
  W.linkPositionOf = function (sid) { return (W.data.linkPositions || {})[sid] || ''; };
  W.linkPositionKinds = function () {
    if (!Array.isArray(W.data.linkPositionKinds)) W.data.linkPositionKinds = [];
    return W.data.linkPositionKinds;
  };
  W.setLinkPosition = function (sid, pos) {
    if (!sid) return;
    if (!W.data.linkPositions) W.data.linkPositions = {};
    if (pos) W.data.linkPositions[sid] = pos;
    else delete W.data.linkPositions[sid];
  };
  W.stageOf = function (sid) { return (W.data.productStages || {})[sid] || ''; };
  W.productStageKinds = function () {
    if (!Array.isArray(W.data.productStageKinds) || !W.data.productStageKinds.length) {
      W.data.productStageKinds = ['新品', '潜力', '爆品', '清仓'];
    }
    return W.data.productStageKinds;
  };
  W.setProductStage = function (sid, stage) {
    if (!sid) return;
    if (!W.data.productStages) W.data.productStages = {};
    if (stage) W.data.productStages[sid] = stage;
    else delete W.data.productStages[sid];
    W.classCache.save();
  };
  W.keyOf = function (r) { return [r.d, r.scene, r.pid, r.sid, r.uid].join('|'); };
  W.familyKeyOf = function (r) { return [r.d, r.scene, r.pid, r.sid].join('|'); };

  /* ============ 屏蔽计划 / 优化操作 ============ */
  W.blockedList = function () {
    if (!Array.isArray(W.data.blockedPlans)) W.data.blockedPlans = [];
    return W.data.blockedPlans;
  };
  // 每个计划下的（单元ID + 宝贝ID）组合，缓存避免每次遍历全部行
  let _comboCache = { data: null, rows: null, len: -1, map: null };
  function planCombosMap() {
    const d = W.data;
    if (_comboCache.data !== d || _comboCache.rows !== d.rows || _comboCache.len !== d.rows.length || !_comboCache.map) {
      const map = new Map();
      for (const r of d.rows) {
        if (!r || !r.pid) continue;
        let m = map.get(r.pid);
        if (!m) { m = new Map(); map.set(r.pid, m); }
        const uid = r.uid || '', sid = r.sid || '';
        const k = uid + '|' + sid;
        if (!m.has(k)) m.set(k, { uid, sid, pname: r.pname || '', un: r.un || '', scene: r.scene || '' });
      }
      _comboCache = { data: d, rows: d.rows, len: d.rows.length, map };
    }
    return _comboCache.map;
  }
  W.planCombos = function (pid) {
    if (!pid) return [];
    const m = planCombosMap().get(pid);
    return m ? [...m.values()] : [];
  };
  W.isBlocked = function (pid) {
    if (!pid) return false;
    if (W.blockedList().some(x => x && x.pid === pid)) return true;
    const combos = W.planCombos(pid);
    if (!combos.length) return W.blockedUnitList().some(x => x && x.pid === pid);
    return combos.every(c => W.isUnitBlocked(c.uid, c.sid, pid));
  };
  function addBlockRecord(arr, pid, uid, sid, pname, un, scene, ts) {
    arr.push({
      pid: pid || '', uid: uid || '', sid: sid || '',
      pname: pname || '', un: un || '', scene: scene || '', ts: ts || Date.now()
    });
  }
  W.toggleBlocked = function (pid, scene, pname, sids) {
    if (!pid) return;
    const arr = W.blockedUnitList();
    const bpl = W.blockedList();
    const hadPlan = bpl.some(x => x && x.pid === pid);
    const scopeSids = Array.isArray(sids) ? [...new Set(sids.filter(Boolean).map(String))] : [];
    let combos = W.planCombos(pid);
    if (scopeSids.length) {
      const set = new Set(scopeSids);
      const scoped = combos.filter(c => set.has(c.sid || ''));
      if (scoped.length) combos = scoped;
    }
    if (!combos.length) combos = [{ uid: '', sid: '', pname: pname || '', un: '', scene: scene || '' }];
    const allBlocked = hadPlan || combos.every(c => W.isUnitBlocked(c.uid, c.sid, pid));
    if (allBlocked) {
      if (!scopeSids.length) {
        for (let i = bpl.length - 1; i >= 0; i--) if (bpl[i] && bpl[i].pid === pid) bpl.splice(i, 1);
        for (let i = arr.length - 1; i >= 0; i--) if (arr[i] && arr[i].pid === pid) arr.splice(i, 1);
      } else {
        for (const c of combos) removeBlockCombo(pid, c.uid, c.sid);
      }
      W.toast('已取消屏蔽：' + (pname || pid));
    } else {
      const pn = pname || W.data.plans.get(pid) || (combos[0] && combos[0].pname) || '';
      const sc = scene || (combos[0] && combos[0].scene) || '';
      for (const c of combos) {
        if (W.isUnitBlocked(c.uid, c.sid, pid)) continue;
        addBlockRecord(arr, pid, c.uid, c.sid, c.pname || pn, c.un, c.scene || sc);
      }
      W.toast('已屏蔽计划：' + (pn || pid) + '，可在「关停计划」页恢复');
    }
    W.persist();
    if (W.ui) {
      if (W.ui.view === 'focus' && W.renderFocus) W.renderFocus();
      else if (W.ui.view === 'drill' && W.renderDrill) W.renderDrill();
    }
  };

  W.blockedUnitList = function () {
    if (!Array.isArray(W.data.blockedUnits)) W.data.blockedUnits = [];
    return W.data.blockedUnits;
  };
  // 单元屏蔽以「计划ID + 宝贝ID + 单元ID」为键；人群计划没有单元ID，按「计划ID + 宝贝ID」屏蔽
  // 同一单元/计划下的每个宝贝ID分别记录；旧数据没有 sid 只有 sids 时按 sids 兼容处理
  W.isUnitBlocked = function (uid, sid, pid) {
    const wantUid = uid || '', wantSid = sid || '';
    return W.blockedUnitList().some(x => {
      if (!x) return false;
      if (pid && x.pid && x.pid !== pid) return false;
      if ((x.uid || '') !== wantUid) return false;
      if (Array.isArray(x.sids) && x.sids.length) return x.sids.includes(wantSid);
      if (x.sid) return x.sid === wantSid;
      return true;
    });
  };
  W.isRowBlocked = function (r) {
    if (!r) return false;
    if (r.pid && W.blockedList().some(x => x && x.pid === r.pid)) return true;
    return W.isUnitBlocked(r.uid || '', r.sid || '', r.pid || '');
  };
  function removeBlockCombo(pid, uid, sid) {
    const arr = W.blockedUnitList();
    const wantPid = pid || '', wantUid = uid || '', wantSid = sid || '';
    for (let i = arr.length - 1; i >= 0; i--) {
      const x = arr[i];
      if (!x) continue;
      if (wantPid && x.pid && x.pid !== wantPid) continue;
      if ((x.uid || '') !== wantUid) continue;
      if (Array.isArray(x.sids) && x.sids.length) {
        if (!x.sids.includes(wantSid)) continue;
        const rest = x.sids.filter(s => s !== wantSid);
        if (rest.length) x.sids = rest;
        else arr.splice(i, 1);
      } else if (x.sid) {
        if (x.sid !== wantSid) continue;
        arr.splice(i, 1);
      } else {
        // 旧的整个单元/宝贝通配记录：拆分成该单元下其他宝贝ID的独立记录
        const base = Object.assign({}, x);
        arr.splice(i, 1);
        const combos = W.planCombos(wantPid || x.pid || '').filter(c => (c.uid || '') === wantUid && (c.sid || '') !== wantSid);
        for (const c of combos) {
          if (W.isUnitBlocked(wantUid, c.sid || '', wantPid || x.pid || '')) continue;
          addBlockRecord(arr, wantPid || x.pid, wantUid, c.sid || '', base.pname || c.pname, c.un || base.un, c.scene || base.scene, base.ts);
        }
      }
    }
  }
  // sids 为当前操作影响的宝贝ID列表；每个宝贝ID分别落一条记录，不再合并成一行
  W.toggleBlockedUnit = function (uid, sids, pid, pname, un, scene) {
    const wantUid = uid || '';
    let list = (Array.isArray(sids) ? sids : [sids]).map(s => s == null ? '' : String(s));
    list = [...new Set(list)];
    if (wantUid) { if (!list.length) list = ['']; }
    else {
      list = list.filter(Boolean);
      if (!list.length) list = [''];
    }
    if (!wantUid && !list.some(Boolean)) return;
    const arr = W.blockedUnitList();
    const allBlocked = list.every(sid => W.isUnitBlocked(wantUid, sid, pid || ''));
    if (allBlocked) {
      for (const sid of list) removeBlockCombo(pid || '', wantUid, sid);
      W.toast('已取消屏蔽：' + (wantUid ? (un || '单元 ' + wantUid) : '宝贝 ' + (list[0] || '')));
    } else {
      for (const sid of list) {
        if (W.isUnitBlocked(wantUid, sid, pid || '')) continue;
        const combo = W.planCombos(pid || '').find(c => (c.uid || '') === wantUid && (c.sid || '') === sid);
        addBlockRecord(arr, pid, wantUid, sid,
          (combo && combo.pname) || pname, (combo && combo.un) || un, (combo && combo.scene) || scene);
      }
      W.toast('已屏蔽：' + (wantUid ? '单元 ' + (un || wantUid) : '宝贝 ' + (list.filter(Boolean)[0] || '')) + '，可在「关停计划」页恢复');
    }
    W.persist();
    if (W.ui) {
      if (W.ui.view === 'focus' && W.renderFocus) W.renderFocus();
      else if (W.ui.view === 'drill' && (W.ui.level === 'unit' || W.ui.level === 'detail' || W.ui.level === 'plan') && W.renderDrill) W.renderDrill();
    }
  };
  // 关停计划页：只取消某一个「计划 + 宝贝 + 单元」的屏蔽
  W.unblockBlockedCombo = function (pid, sid, uid) {
    const wantPid = pid || '', wantSid = sid || '', wantUid = uid || '';
    removeBlockCombo(wantPid, wantUid, wantSid);
    const bpl = W.blockedList();
    const idx = bpl.findIndex(x => x && x.pid === wantPid);
    if (idx >= 0) {
      const e = bpl.splice(idx, 1)[0];
      const arr = W.blockedUnitList();
      for (const c of W.planCombos(wantPid)) {
        if ((c.uid || '') === wantUid && (c.sid || '') === wantSid) continue;
        if (W.isUnitBlocked(c.uid, c.sid, wantPid)) continue;
        addBlockRecord(arr, wantPid, c.uid, c.sid, c.pname || e.pname, c.un, c.scene || e.scene, e.ts);
      }
    }
    W.persist();
    W.toast('已取消屏蔽：' + (wantUid ? '单元 ' + wantUid : '宝贝 ' + (wantSid || wantPid)));
    if (W.ui) {
      if (W.ui.view === 'focus' && W.renderFocus) W.renderFocus();
      else if (W.ui.view === 'drill' && W.renderDrill) W.renderDrill();
    }
  };

  let opsSaveTimer = null;
  function localToday() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  W.planOps = function () {
    if (!W.data.planOps || typeof W.data.planOps !== 'object') W.data.planOps = {};
    return W.data.planOps;
  };
  W.planOpEntry = function (pid) {
    const e = pid ? W.planOps()[pid] : null;
    if (!e) return null;
    if (typeof e === 'string') return { text: e, date: '', ts: 0 };
    return { text: e.text || '', date: e.date || '', ts: e.ts || 0 };
  };
  W.planOpOf = function (pid) {
    const e = W.planOpEntry(pid);
    return e ? e.text : '';
  };
  W.planOpDateOf = function (pid) {
    const e = W.planOpEntry(pid);
    return e ? e.date : '';
  };
  // 优化操作按「单元ID」记录（计划只有 1 个单元时）；多单元计划退回按计划ID记录
  W.opKeyOf = function (pid, units) {
    let list = [];
    if (Array.isArray(units)) list = units;
    else if (units && typeof units[Symbol.iterator] === 'function') list = [...units];
    if (list.length === 1 && list[0]) return 'u:' + list[0];
    return pid ? 'p:' + pid : '';
  };
  W.opParts = function (key) {
    const k = String(key == null ? '' : key);
    if (k.slice(0, 2) === 'u:') return { kind: 'unit', uid: k.slice(2), pid: '' };
    if (k.slice(0, 2) === 'p:') return { kind: 'plan', pid: k.slice(2), uid: '' };
    return { kind: 'plan', pid: k, uid: '' };
  };
  function scheduleOpsPersist(persistNow) {
    clearTimeout(opsSaveTimer);
    if (persistNow) { opsSaveTimer = null; W.persist(); }
    else opsSaveTimer = setTimeout(() => { opsSaveTimer = null; W.persist(); }, 500);
  }
  W.setPlanOp = function (pid, text, persistNow) {
    if (!pid) return;
    const val = String(text == null ? '' : text);
    const map = W.planOps();
    const prev = W.planOpEntry(pid);
    if (val.trim()) map[pid] = { text: val, date: (prev && prev.date) || localToday(), ts: Date.now() };
    else delete map[pid];
    scheduleOpsPersist(persistNow);
  };
  W.setPlanOpDate = function (pid, date, persistNow) {
    if (!pid) return;
    const map = W.planOps();
    const prev = W.planOpEntry(pid);
    const d = String(date || '').trim();
    const text = prev ? prev.text : '';
    if (!text.trim() && !d) { delete map[pid]; }
    else map[pid] = { text, date: d, ts: Date.now() };
    scheduleOpsPersist(persistNow !== false);
  };
  W.flushPlanOps = function () {
    if (opsSaveTimer) { clearTimeout(opsSaveTimer); opsSaveTimer = null; W.persist(); }
  };
  W.opsInputHTML = function (pid, wide) {
    const val = W.planOpOf(pid);
    const date = W.planOpDateOf(pid);
    const tip = date ? (val ? val + '（操作日期 ' + date + '）' : '操作日期 ' + date) : val;
    return '<input class="ops-input' + (wide ? ' ops-wide' : '') + '" data-oppid="' + W.esc(pid) + '" value="' + W.esc(val) + '" placeholder="记录优化操作" title="' + W.esc(tip) + '">';
  };

  /* ============ 毛利/退款口径配置（真实ROI） ============ */
  const ROI_CFG_KEY = 'wxt_roi_cfg_v1';
  W.roiCfg = { margin: 0.3, refund: 0.1, enabled: true };
  (function loadRoiCfg() {
    try {
      const s = localStorage.getItem(ROI_CFG_KEY);
      if (s) {
        const o = JSON.parse(s);
        if (o && typeof o === 'object') {
          W.roiCfg.margin = Number.isFinite(o.margin) ? o.margin : W.roiCfg.margin;
          W.roiCfg.refund = Number.isFinite(o.refund) ? o.refund : W.roiCfg.refund;
          W.roiCfg.enabled = o.enabled !== false;
        }
      }
    } catch (e) { /* ignore */ }
  })();
  W.saveRoiCfg = function () {
    try { localStorage.setItem(ROI_CFG_KEY, JSON.stringify(W.roiCfg)); } catch (e) { /* ignore */ }
  };

  // 按商品(主体ID)取毛利率/退款率，未设置则回退到全局口径
  W.roiOfSid = function (sid) {
    const e = sid && W.data.productRoi ? W.data.productRoi[sid] : null;
    const gm = e && Number.isFinite(e.margin) ? e.margin : (W.roiCfg.margin);
    const rf = e && Number.isFinite(e.refund) ? e.refund : (W.roiCfg.refund);
    return { margin: gm, refund: rf, custom: !!(e && (Number.isFinite(e.margin) || Number.isFinite(e.refund))) };
  };
  W.setProductRoi = function (sid, margin, refund) {
    if (!sid) return;
    if (!W.data.productRoi) W.data.productRoi = {};
    const hasM = Number.isFinite(margin), hasR = Number.isFinite(refund);
    if (!hasM && !hasR) delete W.data.productRoi[sid];
    else W.data.productRoi[sid] = {
      margin: hasM ? Math.max(0, Math.min(1, margin)) : W.roiCfg.margin,
      refund: hasR ? Math.max(0, Math.min(1, refund)) : W.roiCfg.refund
    };
    W.classCache.save();
  };
  // 汇总时按商品加权累加：净成交额(netDeal)与贡献毛利(profit)逐行按商品口径计算
  W.blankSums = function () { return { imp: 0, clk: 0, cost: 0, carts: 0, cons: 0, dealAmt: 0, dealCnt: 0, netDeal: 0, profit: 0 }; };
  W.addToSums = function (o, r) {
    o.imp += r.imp; o.clk += r.clk; o.cost += r.cost; o.carts += r.carts;
    o.cons += r.cons; o.dealAmt += r.dealAmt; o.dealCnt += r.dealCnt;
    const cfg = W.roiOfSid(r.sid);
    const net = (r.dealAmt || 0) * (1 - cfg.refund);
    o.netDeal = (o.netDeal || 0) + net;
    o.profit = (o.profit || 0) + net * cfg.margin;
    return o;
  };

  /* ============ 本地存储 ============ */
  const DB_NAME = 'wxt_data_v1', STORE = 'kv', KEY = 'dataset';
  let dbp = null;
  function timeout(p, ms) {
    return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('storage timeout')), ms))]);
  }
  function openDB() {
    if (!dbp) dbp = new Promise((res, rej) => {
      try {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error);
      } catch (e) { rej(e); }
    });
    dbp.catch(() => { dbp = null; });
    return dbp;
  }

  W.storage = {
    mode: 'idb',
    async load() {
      try {
        const db = await timeout(openDB(), 1500);
        const v = await timeout(new Promise((res, rej) => {
          const t = db.transaction(STORE, 'readonly').objectStore(STORE).get(KEY);
          t.onsuccess = () => res(t.result);
          t.onerror = () => rej(t.error);
        }), 1500);
        if (v) { this.mode = 'idb'; return v; }
      } catch (e) { /* fall through */ }
      try {
        const s = localStorage.getItem('wxt_dataset');
        if (s) { this.mode = 'local'; return JSON.parse(s); }
      } catch (e) { /* ignore */ }
      return null;
    },
    async save(obj) {
      try {
        const db = await timeout(openDB(), 1500);
        await timeout(new Promise((res, rej) => {
          const t = db.transaction(STORE, 'readwrite');
          t.objectStore(STORE).put(obj, KEY);
          t.oncomplete = () => res();
          t.onerror = () => rej(t.error);
        }), 2500);
        this.mode = 'idb';
        return true;
      } catch (e) {
        try { localStorage.setItem('wxt_dataset', JSON.stringify(obj)); this.mode = 'local'; return true; }
        catch (e2) { this.mode = 'memory'; return false; }
      }
    },
    async clear() {
      try {
        const db = await timeout(openDB(), 1500);
        await timeout(new Promise((res, rej) => {
          const t = db.transaction(STORE, 'readwrite');
          t.objectStore(STORE).delete(KEY);
          t.oncomplete = () => res();
          t.onerror = () => rej(t.error);
        }), 2000);
      } catch (e) { /* ignore */ }
      try { localStorage.removeItem('wxt_dataset'); } catch (e) { /* ignore */ }
    }
  };

  /* ============ 多店铺管理 ============ */
  W.shopManager = {
    // 从存储对象初始化店铺列表；兼容旧版单数据集格式
    init(stored, seed) {
      const now = new Date().toISOString();
      if (stored && Array.isArray(stored.shops) && stored.shops.length) {
        W.shops = stored.shops.map(s => ({
          id: s.id || W.newId('shop'),
          name: s.name || '未命名店铺',
          created: s.created || now,
          data: s.data || { rows: [] }
        }));
        W.currentShopId = stored.currentId && W.shops.some(s => s.id === stored.currentId)
          ? stored.currentId : W.shops[0].id;
      } else {
        // 旧格式或首次使用：把现有数据作为默认店铺
        const data = stored && Array.isArray(stored.rows) ? stored : (seed || { rows: [] });
        W.shops = [{ id: 'shop_default', name: '默认店铺', created: now, data }];
        W.currentShopId = 'shop_default';
      }
      return this.current();
    },
    current() {
      return W.shops.find(s => s.id === W.currentShopId) || W.shops[0] || null;
    },
    // 把当前 W.data 编码写回当前店铺（切换/保存/新建前调用）
    syncCurrent() {
      const shop = this.current();
      if (!shop) return;
      shop.data = W.encode(W.data);
    },
    // 切换到指定店铺：先保存当前，再载入目标
    activate(id) {
      if (id === W.currentShopId) return false;
      const shop = W.shops.find(s => s.id === id);
      if (!shop) return false;
      this.syncCurrent();
      W.currentShopId = id;
      W.data = W.decode(shop.data || { rows: [] });
      W.applyClassCache();
      if (!W.data.kinds.includes('未分类')) W.data.kinds.push('未分类');
      return true;
    },
    create(name) {
      this.syncCurrent();
      const shop = { id: W.newId('shop'), name: name || '新店铺', created: new Date().toISOString(), data: { rows: [] } };
      W.shops.push(shop);
      W.currentShopId = shop.id;
      W.data = W.decode({ rows: [] });
      return shop;
    },
    rename(id, name) {
      const shop = W.shops.find(s => s.id === id);
      if (!shop || !name) return false;
      shop.name = name;
      return true;
    },
    remove(id) {
      if (W.shops.length <= 1) return false;
      const i = W.shops.findIndex(s => s.id === id);
      if (i < 0) return false;
      W.shops.splice(i, 1);
      if (W.currentShopId === id) W.currentShopId = W.shops[0].id;
      return true;
    },
    // 导出/存储用的整体对象
    envelope() {
      this.syncCurrent();
      return { v: 2, currentId: W.currentShopId, shops: W.shops };
    }
  };

  /* 分类设置本地缓存：商品种类 / 链接定位 / 计划归属，换表后自动对齐（按店铺隔离） */
  const CLASS_CACHE_KEY = 'wxt_class_cache_v1';
  W.classCache = {
    key() {
      return (W.currentShopId && W.currentShopId !== 'shop_default')
        ? CLASS_CACHE_KEY + '_' + W.currentShopId : CLASS_CACHE_KEY;
    },
    load() {
      try {
        const s = localStorage.getItem(this.key());
        return s ? JSON.parse(s) : null;
      } catch (e) { return null; }
    },
    save() {
      try {
        const d = W.data;
        localStorage.setItem(this.key(), JSON.stringify({
          categories: Object.assign({}, d.categories || {}),
          kinds: (d.kinds || []).slice(),
          linkPositions: Object.assign({}, d.linkPositions || {}),
          linkPositionKinds: (d.linkPositionKinds || []).slice(),
          planTags: Object.assign({}, d.planTags || {}),
          planTagKinds: (d.planTagKinds || []).slice(),
          productStages: Object.assign({}, d.productStages || {}),
          productStageKinds: (d.productStageKinds || []).slice(),
          productRoi: Object.assign({}, d.productRoi || {})
        }));
      } catch (e) { /* ignore */ }
    }
  };

  W.applyClassCache = function () {
    const c = W.classCache.load();
    if (!c) return;
    const d = W.data;
    if (!d.categories) d.categories = {};
    if (!d.linkPositions) d.linkPositions = {};
    if (!d.planTags) d.planTags = {};
    if (c.categories) Object.assign(d.categories, c.categories);
    if (Array.isArray(c.kinds)) d.kinds = [...new Set([...(d.kinds || []), ...c.kinds])];
    if (c.linkPositions) Object.assign(d.linkPositions, c.linkPositions);
    if (Array.isArray(c.linkPositionKinds)) {
      d.linkPositionKinds = [...new Set([...(d.linkPositionKinds || []), ...c.linkPositionKinds])];
    }
    if (c.planTags) Object.assign(d.planTags, c.planTags);
    if (Array.isArray(c.planTagKinds)) d.planTagKinds = c.planTagKinds.slice();
    if (!d.productStages) d.productStages = {};
    if (c.productStages) Object.assign(d.productStages, c.productStages);
    if (Array.isArray(c.productStageKinds) && c.productStageKinds.length) d.productStageKinds = c.productStageKinds.slice();
    if (!d.productRoi) d.productRoi = {};
    if (c.productRoi) Object.assign(d.productRoi, c.productRoi);
  };

  W.persist = function () {
    W.classCache.save();
    if (W.shops && W.shops.length) return W.storage.save(W.shopManager.envelope());
    return W.storage.save(W.encode(W.data));
  };

  /* ============ 解析文件 ============ */
  W.parseCsvText = function (txt) {
    const rows = [];
    let cur = [], cell = '', q = false;
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (q) {
        if (c === '"') { if (txt[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else {
        if (c === '"') q = true;
        else if (c === ',') { cur.push(cell); cell = ''; }
        else if (c === '\n') { cur.push(cell); rows.push(cur); cur = []; cell = ''; }
        else if (c !== '\r') cell += c;
      }
    }
    if (cell || cur.length) { cur.push(cell); rows.push(cur); }
    if (!rows.length) return [];
    const header = rows[0].map(h => String(h || '').trim());
    return rows.slice(1)
      .filter(r => r.length > 1 && r.join('').trim())
      .map(r => {
        const o = {};
        header.forEach((k, i) => { if (k) o[k] = (r[i] == null ? '' : String(r[i])).trim(); });
        return o;
      });
  };

  W.decodeCsvBuffer = function (buf) {
    const u8 = new Uint8Array(buf);
    let data = u8;
    if (data[0] === 0xEF && data[1] === 0xBB && data[2] === 0xBF) data = data.slice(3);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(data);
    } catch (e) {
      try { return new TextDecoder('gbk').decode(data); } catch (e2) { return new TextDecoder('utf-8').decode(data); }
    }
  };

  W.normalizeReportRow = function (r) {
    const d = W.isoDate(r['日期']);
    const scene = String(r['场景名字'] || '').trim();
    const sid = String(r['主体ID'] || '').trim();
    const pid = String(r['计划ID'] || '').trim();
    if (!d || !scene) return null;
    if (!sid && !pid) return null;
    const clk = W.num(r['点击量']);
    const cost = W.num(r['花费']);
    let dealCnt = W.num(r['总成交笔数']);
    if (!dealCnt) {
      const cvr = W.num(r['点击转化率']);
      const tcc = W.num(r['总成交成本']);
      if (cvr > 0) dealCnt = Math.round(cvr * clk);
      else if (tcc > 0) dealCnt = Math.round(cost / tcc);
    }
    return {
      d, sid, scene,
      name: String(r['主体名称'] || '').trim(),
      pid,
      pname: String(r['计划名字'] || '').trim(),
      uid: String(r['单元ID'] || '').trim(),
      un: String(r['单元名字'] || '').trim(),
      imp: W.num(r['展现量']), clk, cost,
      carts: W.num(r['总购物车数']), cons: W.num(r['旺旺咨询量']),
      dealAmt: W.num(r['总成交金额']), dealCnt
    };
  };

  W.applyReport = function (rawRows, fileName) {
    const fid = W.newId('rpt');
    const norm = [];
    const seen = new Set();
    for (const raw of rawRows) {
      const r = W.normalizeReportRow(raw);
      if (!r) continue;
      const k = W.keyOf(r);
      if (seen.has(k)) continue;
      seen.add(k);
      r.fid = fid;
      norm.push(r);
    }

    // 计划级报表（无主体）：已有主体级明细的计划自动跳过，只补新场景/新日期
    const coveredKeys = new Set();
    for (const r of W.data.rows) {
      if (r.sid && r.pid) coveredKeys.add(r.d + '|' + r.scene + '|' + r.pid);
    }
    const incomingSubjectKeys = new Set();
    for (const r of norm) {
      if (r.sid && r.pid) incomingSubjectKeys.add(r.d + '|' + r.scene + '|' + r.pid);
    }
    const coveredPlanKeys = new Set();
    let covered = 0;
    const norm2 = [];
    for (const r of norm) {
      if (!r.sid && r.pid) {
        const k = r.d + '|' + r.scene + '|' + r.pid;
        if (coveredKeys.has(k) || incomingSubjectKeys.has(k)) { covered++; coveredPlanKeys.add(k); continue; }
      }
      norm2.push(r);
    }

    const incoming = new Map();
    for (const r of norm2) {
      const fk = W.familyKeyOf(r);
      if (!incoming.has(fk)) incoming.set(fk, []);
      incoming.get(fk).push(r);
    }
    const existing = new Map();
    for (const r of W.data.rows) {
      const fk = W.familyKeyOf(r);
      if (incoming.has(fk)) {
        if (!existing.has(fk)) existing.set(fk, []);
        existing.get(fk).push(r);
      }
    }

    const toRemove = new Set();
    const toAdd = [];
    let skipped = 0;
    for (const [fk, incRows] of incoming) {
      const ex = existing.get(fk) || [];
      const exHasUnit = ex.some(r => r.uid);
      const incHasUnit = incRows.some(r => r.uid);
      if (exHasUnit && !incHasUnit) { skipped++; continue; }
      if (ex.length) toRemove.add(fk);
      toAdd.push(...incRows);
    }

    let replaced = 0;
    const kept = W.data.rows.filter(r => {
      if (!r.sid && r.pid) {
        const k = r.d + '|' + r.scene + '|' + r.pid;
        if (coveredPlanKeys.has(k) || incomingSubjectKeys.has(k)) { replaced++; return false; }
      }
      const fk = W.familyKeyOf(r);
      if (toRemove.has(fk)) { replaced++; return false; }
      return true;
    });
    W.data.rows = kept.concat(toAdd);

    let from = null, to = null;
    const dateSet = new Set(W.data.dates);
    const sceneSet = new Set(W.data.scenes);
    for (const r of toAdd) {
      if (r.sid) {
        if (!W.data.subjects.has(r.sid)) W.data.subjects.set(r.sid, r.name || '');
        else if (r.name && !W.data.subjects.get(r.sid)) W.data.subjects.set(r.sid, r.name);
      }
      if (r.uid && !W.data.units.has(r.uid)) W.data.units.set(r.uid, r.un);
      if (r.pid && !W.data.plans.has(r.pid)) W.data.plans.set(r.pid, r.pname);
      dateSet.add(r.d); sceneSet.add(r.scene);
      from = !from || r.d < from ? r.d : from;
      to = !to || r.d > to ? r.d : to;
    }
    W.data.dates = [...dateSet].sort();
    W.data.scenes = [...sceneSet];
    W.data.files.push({ id: fid, name: fileName, type: '报表', time: new Date().toLocaleString('zh-CN'), rows: toAdd.length, from, to });
    const autoCats = W.applyClassRules(true);
    return { added: toAdd.length, replaced, skipped, covered, from, to, autoCats, scenes: [...new Set(toAdd.map(r => r.scene))] };
  };

  W.applyMapping = function (rawRows, fileName) {
    const fid = W.newId('map');
    let updated = 0;
    const kinds = new Set(W.data.kinds);
    const changes = [];
    for (const r of rawRows) {
      let id = r['主体ID'];
      if (id === undefined || id === null) continue;
      id = String(id).trim().replace(/\.0+$/, '');
      if (!id) continue;
      const kind = String(r['商品种类'] || '').trim() || '未分类';
      const prev = Object.prototype.hasOwnProperty.call(W.data.categories, id) ? W.data.categories[id] : null;
      if (prev !== kind) changes.push([id, prev, kind]);
      W.data.categories[id] = kind;
      kinds.add(kind);
      updated++;
    }
    W.data.kinds = [...kinds];
    W.data.files.push({ id: fid, name: fileName, type: '对照表', time: new Date().toLocaleString('zh-CN'), rows: updated, changes });
    return { updated, kinds: W.data.kinds.length };
  };

  /* ============ 商品种类自动匹配规则（名称关键词 → 种类） ============ */
  W.classRules = function () {
    if (!Array.isArray(W.data.classRules)) W.data.classRules = [];
    W.data.classRules = W.data.classRules
      .filter(r => r && String(r.kw || '').trim() && String(r.kind || '').trim())
      .map(r => ({ kw: String(r.kw).trim(), kind: String(r.kind).trim() }));
    return W.data.classRules;
  };
  // 按规则给商品自动归入种类：默认只处理未分类商品；dryRun 时只统计不修改
  W.applyClassRules = function (onlyUncategorized, dryRun) {
    const rules = W.classRules();
    if (!rules.length) return 0;
    const d = W.data;
    const sids = new Set([...d.subjects.keys(), ...Object.keys(d.categories || {})]);
    let matched = 0;
    for (const sid of sids) {
      const cur = d.categories[sid];
      if (onlyUncategorized && cur && cur !== '未分类') continue;
      const hay = ((d.subjects.get(sid) || '') + ' ' + sid).toLowerCase();
      let kind = '';
      for (const r of rules) {
        if (hay.includes(r.kw.toLowerCase())) { kind = r.kind; break; }
      }
      if (!kind || kind === cur) continue;
      matched++;
      if (!dryRun) {
        d.categories[sid] = kind;
        if (!d.kinds.includes(kind)) d.kinds.push(kind);
      }
    }
    return matched;
  };

  /* ============ 批量导入商品毛利率/退款率 ============ */
  function pickColKey(keys, names) {
    const norm = s => String(s || '').replace(/\s+/g, '').toLowerCase();
    for (const n of names) {
      const k = keys.find(x => norm(x) === norm(n));
      if (k) return k;
    }
    return '';
  }
  W.applyRoiTable = function (rawRows, fileName) {
    if (!rawRows || !rawRows.length) throw new Error('毛利率表里没有数据行');
    const keys = Object.keys(rawRows[0]);
    const idKey = pickColKey(keys, ['主体ID', '宝贝ID', '商品ID']);
    const mKey = pickColKey(keys, ['毛利率%', '毛利率(%)', '毛利率（%）', '毛利率']);
    const rKey = pickColKey(keys, ['退款率%', '退款率(%)', '退款率（%）', '退款率']);
    if (!idKey) throw new Error('毛利率表缺少「主体ID」或「宝贝ID」列');
    if (!mKey && !rKey) throw new Error('毛利率表缺少「毛利率%」或「退款率%」列');
    const fid = W.newId('roi');
    const changes = [];
    let updated = 0, skipped = 0;
    for (const r of rawRows) {
      const id = String(r[idKey] == null ? '' : r[idKey]).trim().replace(/\.0+$/, '');
      if (!id) continue;
      const margin = mKey ? parseBizRate(r[mKey]) : NaN;
      const refund = rKey ? parseBizRate(r[rKey]) : NaN;
      if (!Number.isFinite(margin) && !Number.isFinite(refund)) { skipped++; continue; }
      const prev = W.data.productRoi && W.data.productRoi[id] ? JSON.parse(JSON.stringify(W.data.productRoi[id])) : null;
      W.setProductRoi(id, margin, refund);
      const next = W.data.productRoi[id] ? JSON.parse(JSON.stringify(W.data.productRoi[id])) : null;
      changes.push([id, prev, next]);
      updated++;
    }
    W.data.files.push({ id: fid, name: fileName, type: '毛利率表', time: new Date().toLocaleString('zh-CN'), rows: updated, changes });
    return { updated, skipped };
  };

  /* ============ 内容报表（短视频排行用：按内容/视频维度） ============ */
  W.applyContentReport = function (rawRows, fileName) {
    if (!rawRows || !rawRows.length) throw new Error('内容报表里没有数据行');
    const keys = Object.keys(rawRows[0]);
    const dKey = pickColKey(keys, ['日期', '统计日期']);
    const cidKey = pickColKey(keys, ['内容ID', '视频ID', '短视频ID', '素材ID', '创意ID', '作品ID']);
    const cnameKey = pickColKey(keys, ['内容名称', '内容名字', '视频名称', '短视频名称', '素材名称', '创意名称', '作品名称', '内容标题', '视频标题', '标题']);
    if (!dKey) throw new Error('内容报表缺少「日期」列');
    if (!cidKey && !cnameKey) throw new Error('内容报表缺少「内容ID / 内容名称 / 视频ID / 视频名称」等列');
    const numOf = (r, names) => {
      const k = pickColKey(keys, names);
      return k ? W.num(r[k]) : 0;
    };
    const fid = W.newId('cnt');
    const norm = [];
    const seen = new Set();
    for (const raw of rawRows) {
      const d = W.isoDate(raw[dKey]);
      if (!d) continue;
      const cid = cidKey ? String(raw[cidKey] == null ? '' : raw[cidKey]).trim() : '';
      const cname = cnameKey ? String(raw[cnameKey] == null ? '' : raw[cnameKey]).trim() : '';
      const pid = String(raw['计划ID'] || '').trim();
      if (!cid && !cname && !pid) continue;
      const scene = String(raw['场景名字'] || raw['场景名称'] || '').trim() || '短视频';
      const k = [d, scene, pid, cid || cname].join('|');
      if (seen.has(k)) continue;
      seen.add(k);
      const clk = W.num(raw['点击量']), cost = W.num(raw['花费']);
      let dealCnt = W.num(raw['总成交笔数']);
      if (!dealCnt) {
        const cvr = W.num(raw['点击转化率']);
        const tcc = W.num(raw['总成交成本']);
        if (cvr > 0) dealCnt = Math.round(cvr * clk);
        else if (tcc > 0) dealCnt = Math.round(cost / tcc);
      }
      norm.push({
        d, fid,
        cid, cname, scene,
        sid: String(raw['主体ID'] || '').trim(),
        pid, pname: String(raw['计划名字'] || raw['计划名称'] || '').trim(),
        uid: String(raw['单元ID'] || '').trim(), un: String(raw['单元名字'] || raw['单元名称'] || '').trim(),
        imp: numOf(raw, ['展现量', '曝光量', '播放量']), clk, cost,
        carts: numOf(raw, ['总购物车数', '购物车数', '加购数']),
        cons: numOf(raw, ['旺旺咨询量', '咨询量']),
        dealAmt: numOf(raw, ['总成交金额', '成交金额']), dealCnt
      });
    }
    if (!norm.length) throw new Error('内容报表里没有可识别的数据行');
    if (!Array.isArray(W.data.contentRows)) W.data.contentRows = [];
    const keyOfC = r => r.d + '|' + r.scene + '|' + r.pid + '|' + (r.cid || r.cname);
    const newKeys = new Set(norm.map(keyOfC));
    const kept = W.data.contentRows.filter(r => !newKeys.has(keyOfC(r)));
    const replaced = W.data.contentRows.length - kept.length;
    W.data.contentRows = kept.concat(norm);
    let from = null, to = null;
    for (const r of norm) { if (!from || r.d < from) from = r.d; if (!to || r.d > to) to = r.d; }
    W.data.files.push({ id: fid, name: fileName, type: '内容报表', time: new Date().toLocaleString('zh-CN'), rows: norm.length, from, to });
    return { added: norm.length, replaced, from, to };
  };

  /* ============ 关键词 / 人群 / 创意 / 地域 报表 ============ */
  function reportDealCnt(r, clk, cost) {
    let dc = W.num(r['成交人数']);
    if (!dc) dc = W.num(r['总成交笔数']);
    if (!dc) {
      const cvr = W.num(r['点击转化率']);
      const tcc = W.num(r['总成交成本']);
      if (cvr > 0) dc = Math.round(cvr * clk);
      else if (tcc > 0) dc = Math.round(cost / tcc);
    }
    return dc;
  }
  function finishListReport(dataKey, out, keyOf, fileName, type) {
    if (!out.length) throw new Error(type + '里没有可识别的数据行');
    if (!Array.isArray(W.data[dataKey])) W.data[dataKey] = [];
    const keys = new Set(out.map(keyOf));
    const kept = W.data[dataKey].filter(r => !keys.has(keyOf(r)));
    const replaced = W.data[dataKey].length - kept.length;
    W.data[dataKey] = kept.concat(out);
    let from = null, to = null;
    for (const r of out) { if (!from || r.d < from) from = r.d; if (!to || r.d > to) to = r.d; }
    W.data.files.push({ id: out[0].fid, name: fileName, type, time: new Date().toLocaleString('zh-CN'), rows: out.length, from, to });
    return { added: out.length, replaced, from, to };
  }

  W.applyKwReport = function (rawRows, fileName) {
    const fid = W.newId('kw');
    const out = [];
    const seen = new Set();
    for (const r of rawRows) {
      const d = W.isoDate(r['日期']);
      const scene = String(r['场景名字'] || '').trim();
      const pid = String(r['计划ID'] || '').trim();
      const kw = String(r['词名字/词包名字'] || r['词名字'] || '').trim();
      if (!d || !pid || !kw) continue;
      const uid = String(r['单元ID'] || '').trim();
      const k = [d, scene, pid, uid, kw].join('|');
      if (seen.has(k)) continue;
      seen.add(k);
      const clk = W.num(r['点击量']), cost = W.num(r['花费']);
      out.push({
        d, fid, scene, pid, pname: String(r['计划名字'] || '').trim(),
        uid, un: String(r['单元名字'] || '').trim(),
        sid: String(r['宝贝ID'] || '').trim(), sname: String(r['宝贝名称'] || '').trim(),
        kwType: String(r['词类型'] || '').trim(), kwId: String(r['词ID/词包ID'] || '').trim(), kw,
        imp: W.num(r['展现量']), clk, cost,
        carts: W.num(r['总购物车数']), cons: W.num(r['旺旺咨询量']),
        dealAmt: W.num(r['总成交金额']), dealCnt: reportDealCnt(r, clk, cost)
      });
    }
    return finishListReport('kwRows', out, r => [r.d, r.scene, r.pid, r.uid, r.kw].join('|'), fileName, '关键词报表');
  };

  W.applyAudReport = function (rawRows, fileName) {
    const fid = W.newId('aud');
    const out = [];
    const seen = new Set();
    for (const r of rawRows) {
      const d = W.isoDate(r['日期']);
      const pid = String(r['计划ID'] || '').trim();
      const aud = String(r['人群名字'] || '').trim();
      if (!d || !pid || !aud) continue;
      const scene = String(r['场景名字'] || '').trim();
      const uid = String(r['单元ID'] || '').trim();
      const k = [d, scene, pid, uid, aud].join('|');
      if (seen.has(k)) continue;
      seen.add(k);
      const clk = W.num(r['点击量']), cost = W.num(r['花费']);
      out.push({
        d, fid, scene, pid, pname: String(r['计划名字'] || '').trim(),
        uid, un: String(r['单元名字'] || '').trim(),
        aud, sid: String(r['主体ID'] || '').trim(), sname: String(r['主体名称'] || '').trim(),
        imp: W.num(r['展现量']), clk, cost,
        carts: W.num(r['总购物车数']), cons: W.num(r['旺旺咨询量']),
        dealAmt: W.num(r['总成交金额']), dealCnt: reportDealCnt(r, clk, cost)
      });
    }
    return finishListReport('audRows', out, r => [r.d, r.scene, r.pid, r.uid, r.aud].join('|'), fileName, '人群报表');
  };

  W.applyCreReport = function (rawRows, fileName) {
    const fid = W.newId('cre');
    const out = [];
    const seen = new Set();
    for (const r of rawRows) {
      const d = W.isoDate(r['日期']);
      const pid = String(r['计划ID'] || '').trim();
      const cre = String(r['创意名字'] || '').trim();
      const creId = String(r['创意ID'] || '').trim();
      if (!d || !pid || (!cre && !creId)) continue;
      const scene = String(r['场景名字'] || '').trim();
      const k = [d, scene, pid, creId || cre].join('|');
      if (seen.has(k)) continue;
      seen.add(k);
      const clk = W.num(r['点击量']), cost = W.num(r['花费']);
      out.push({
        d, fid, scene, pid, pname: String(r['计划名字'] || '').trim(),
        creId, cre: cre || creId,
        sid: String(r['主体ID'] || '').trim(), sname: String(r['主体名称'] || '').trim(),
        imp: W.num(r['展现量']), clk, cost,
        carts: W.num(r['总购物车数']), cons: W.num(r['旺旺咨询量']),
        dealAmt: W.num(r['总成交金额']), dealCnt: reportDealCnt(r, clk, cost)
      });
    }
    return finishListReport('creRows', out, r => [r.d, r.scene, r.pid, r.creId || r.cre].join('|'), fileName, '创意报表');
  };

  // 地域报表按「日期+场景+计划+省+市」汇总（纯展现、无点击/花费/成交/加购/咨询的行不保存）
  W.applyGeoReport = function (rawRows, fileName) {
    const fid = W.newId('geo');
    const map = new Map();
    for (const r of rawRows) {
      const d = W.isoDate(r['日期']);
      const scene = String(r['场景名字'] || '').trim();
      const pid = String(r['计划ID'] || '').trim();
      const prov = String(r['省'] || '').trim();
      if (!d || !pid || !prov) continue;
      const city = String(r['市'] || '').trim();
      const clk = W.num(r['点击量']), cost = W.num(r['花费']);
      const carts = W.num(r['总购物车数']), cons = W.num(r['旺旺咨询量']), dealAmt = W.num(r['总成交金额']);
      if (!(cost > 0 || clk > 0 || carts > 0 || cons > 0 || dealAmt > 0)) continue;
      const key = [d, scene, pid, prov, city].join('|');
      let o = map.get(key);
      if (!o) {
        o = { d, fid, scene, pid, pname: String(r['计划名字'] || '').trim(), prov, city, imp: 0, clk: 0, cost: 0, carts: 0, cons: 0, dealAmt: 0, dealCnt: 0 };
        map.set(key, o);
      }
      o.imp += W.num(r['展现量']);
      o.clk += clk;
      o.cost += cost;
      o.carts += carts;
      o.cons += cons;
      o.dealAmt += dealAmt;
      o.dealCnt += reportDealCnt(r, clk, cost);
    }
    const out = [...map.values()];
    if (!out.length) throw new Error('地域报表里没有可识别的数据行');
    if (!Array.isArray(W.data.geoRows)) W.data.geoRows = [];
    // 同一「日期+场景+计划」的旧地域数据（含旧版按省汇总的行）整体覆盖，升级为省+市级明细
    const scope = new Set(out.map(r => [r.d, r.scene, r.pid].join('|')));
    const kept = W.data.geoRows.filter(r => !scope.has([r.d, r.scene, r.pid].join('|')));
    const replaced = W.data.geoRows.length - kept.length;
    W.data.geoRows = kept.concat(out);
    let from = null, to = null;
    for (const r of out) { if (!from || r.d < from) from = r.d; if (!to || r.d > to) to = r.d; }
    W.data.files.push({ id: fid, name: fileName, type: '地域报表', time: new Date().toLocaleString('zh-CN'), rows: out.length, from, to });
    return { added: out.length, replaced, from, to };
  };

  /* ============ 生意参谋商品数据 ============ */
  function parseBizRate(v) {
    const s = String(v == null ? '' : v).trim();
    if (!s) return NaN;
    const n = W.num(s);
    if (s.indexOf('%') >= 0) return n / 100;
    return n > 1 ? n / 100 : n;
  }

  W.applyBiz = function (rawRows, fileName) {
    const fid = W.newId('biz');
    if (!W.data.biz) W.data.biz = {};
    const items = [];
    const dates = new Set();
    for (const r of rawRows) {
      const id = String(r['商品ID'] || '').trim().replace(/\.0+$/, '');
      if (!id || !/^\d+$/.test(id)) continue;
      const dt = W.isoDate(r['统计日期']);
      if (dt) dates.add(dt);
      items.push({
        sid: id,
        pay: W.num(r['支付金额']),
        refund: W.num(r['成功退款金额']),
        netPay: W.num(r['净支付金额']),
        bounce: parseBizRate(r['商品详情页跳出率']),
        visitors: W.num(r['商品访客数'])
      });
    }
    const ds = [...dates].sort();
    const per = W.periodFromName(fileName);
    const from = per ? per[0] : (ds[0] || null);
    const to = per ? per[1] : (ds[ds.length - 1] || null);
    for (const it of items) {
      W.data.biz[it.sid + '@' + (from || '') + '_' + (to || '')] = Object.assign(it, { from, to, fid });
    }
    W.data.files.push({
      id: fid, name: fileName, type: '生意参谋', time: new Date().toLocaleString('zh-CN'),
      rows: items.length, from, to
    });
    return { updated: items.length, from, to };
  };

  /* ============ 删除导入记录 / 重新统计维度 ============ */
  W.rebuildDims = function () {
    const d = W.data;
    const dates = new Set(), scenes = new Set();
    const subjects = new Map(), plans = new Map(), units = new Map();
    for (const r of d.rows) {
      dates.add(r.d); scenes.add(r.scene);
      if (r.sid && !subjects.has(r.sid)) subjects.set(r.sid, d.subjects.get(r.sid) || r.name || '');
      if (r.pid && !plans.has(r.pid)) plans.set(r.pid, d.plans.get(r.pid) || r.pname || '');
      if (r.uid && !units.has(r.uid)) units.set(r.uid, d.units.get(r.uid) || r.un || '');
    }
    d.dates = [...dates].sort();
    d.scenes = [...scenes];
    d.subjects = subjects;
    d.plans = plans;
    d.units = units;
  };

  W.rebuildKinds = function () {
    const set = new Set(['未分类']);
    for (const sid of Object.keys(W.data.categories)) {
      const k = W.data.categories[sid];
      if (k) set.add(k);
    }
    W.data.kinds = [...set];
  };

  W.removeFileById = function (id) {
    const files = W.data.files || [];
    const idx = files.findIndex(f => f.id === id);
    if (idx < 0) return null;
    const f = files[idx];
    let removedRows = 0, reverted = 0, bizRemoved = 0;
    if (f.type === '毛利率表' && Array.isArray(f.changes)) {
      for (const ch of f.changes) {
        const sid = ch[0], prev = ch[1], next = ch[2];
        if (JSON.stringify(W.data.productRoi[sid] || null) !== JSON.stringify(next || null)) continue;
        if (prev == null) delete W.data.productRoi[sid];
        else W.data.productRoi[sid] = prev;
        reverted++;
      }
      W.classCache.save();
    } else if ((f.type || '报表') === '对照表' && Array.isArray(f.changes)) {
      for (const ch of f.changes) {
        const sid = ch[0], prev = ch[1], next = ch[2];
        if (W.data.categories[sid] !== next) continue;
        if (prev == null) delete W.data.categories[sid];
        else W.data.categories[sid] = prev;
        reverted++;
      }
      W.rebuildKinds();
    } else if ((f.type || '报表') === '生意参谋') {
      const biz = W.data.biz || {};
      for (const key of Object.keys(biz)) {
        if (biz[key] && biz[key].fid === f.id) { delete biz[key]; bizRemoved++; }
      }
    } else if (f.type === '关键词报表' || f.type === '人群报表' || f.type === '创意报表' || f.type === '地域报表') {
      const key = { '关键词报表': 'kwRows', '人群报表': 'audRows', '创意报表': 'creRows', '地域报表': 'geoRows' }[f.type];
      const before = (W.data[key] || []).length;
      W.data[key] = (W.data[key] || []).filter(r => r.fid !== f.id);
      removedRows = before - W.data[key].length;
    } else if (f.type === '内容报表') {
      const before = (W.data.contentRows || []).length;
      W.data.contentRows = (W.data.contentRows || []).filter(r => r.fid !== f.id);
      removedRows = before - W.data.contentRows.length;
    } else if (!f.legacy) {
      const before = W.data.rows.length;
      W.data.rows = W.data.rows.filter(r => r.fid !== f.id);
      removedRows = before - W.data.rows.length;
      if (removedRows) W.rebuildDims();
    }
    files.splice(idx, 1);
    return { removedRows, reverted, legacy: !!f.legacy, bizRemoved };
  };

  /* ============ AI 附件(与报表同库存放) ============ */
  W.attachments = function () {
    if (!Array.isArray(W.data.attachments)) W.data.attachments = [];
    return W.data.attachments;
  };

  const IMG_EXT = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp' };
  const TEXT_EXT = ['csv', 'txt', 'md', 'json', 'log', 'xml', 'html', 'htm'];

  async function readAttachment(file) {
    const name = file.name || '未命名';
    const ext = name.toLowerCase().split('.').pop();
    const base = { id: W.newId('att'), name, size: file.size, time: new Date().toLocaleString('zh-CN') };
    if (IMG_EXT[ext]) {
      if (file.size > 4 * 1024 * 1024) throw new Error('图片超过 4MB');
      const dataUrl = await new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result);
        fr.onerror = () => rej(new Error('读取图片失败'));
        fr.readAsDataURL(file);
      });
      return Object.assign(base, { kind: 'image', mime: IMG_EXT[ext], dataUrl });
    }
    let text = '';
    if (ext === 'xlsx' || ext === 'xls') {
      const buf = await file.arrayBuffer();
      const rows = W.readWorkbookRows(buf, name).slice(0, 2000);
      if (rows.length) {
        const header = Object.keys(rows[0]);
        const esc = v => {
          const s = String(v == null ? '' : v);
          return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        };
        text = [header.join(',')].concat(rows.map(r => header.map(h => esc(r[h])).join(','))).join('\n');
      }
    } else if (TEXT_EXT.includes(ext)) {
      const buf = await file.arrayBuffer();
      text = W.decodeCsvBuffer(buf);
    } else {
      throw new Error('不支持的文件类型');
    }
    if (text.length > 300000) text = text.slice(0, 300000) + '\n…（内容过长，已截断）';
    return Object.assign(base, { kind: 'text', text });
  }

  W.addAttachmentFiles = async function (fileList) {
    const added = [], failed = [];
    for (const file of fileList) {
      try {
        const entry = await readAttachment(file);
        W.attachments().push(entry);
        added.push(entry);
      } catch (e) {
        failed.push({ name: file.name, msg: e.message || String(e) });
      }
    }
    return { added, failed };
  };

  W.removeAttachment = function (id) {
    W.data.attachments = W.attachments().filter(a => a.id !== id);
  };

  /* ============ 单份报表摘要(供 AI 引用) ============ */
  W.reportDigest = function (fid, maxChars) {
    const limit = maxChars || 6000;
    const rows = W.data.rows.filter(r => (r.fid || '') === (fid || ''));
    if (!rows.length) return '（该报表没有可读取的数据）';
    const blank = () => W.blankSums();
    const add = (o, r) => W.addToSums(o, r);
    const money = W.fmtMoney2, pct = W.fmtPct, ratio = W.fmtRatio;
    const m = W.metrics(W.sumRows(rows));
    const dates = [...new Set(rows.map(r => r.d))].sort();
    const lines = [];
    lines.push('数据范围：' + dates[0] + ' 至 ' + dates[dates.length - 1] + '，共 ' + rows.length + ' 行。');
    lines.push('合计：花费 ' + money(m.cost) + '，成交金额 ' + money(m.dealAmt) + '，投产比 ' + ratio(m.roi) +
      '，点击率 ' + pct(m.ctr) + '，点击量 ' + Math.round(m.clk) + '，购物车 ' + Math.round(m.carts) +
      '，咨询 ' + Math.round(m.cons) + '，点击转化率 ' + pct(m.cvr) + '。');

    const kindMap = new Map();
    for (const r of rows) {
      const k = r.sid ? W.kindOf(r.sid) : '（计划级/无主体）';
      let o = kindMap.get(k);
      if (!o) { o = blank(); kindMap.set(k, o); }
      add(o, r);
    }
    lines.push('品类汇总（按花费降序）：');
    [...kindMap.entries()].map(([k, v]) => ({ k, m: W.metrics(v) })).sort((a, b) => b.m.cost - a.m.cost)
      .slice(0, 20).forEach(c => lines.push('- ' + c.k + '：花费 ' + money(c.m.cost) + '，成交 ' + money(c.m.dealAmt) +
        '，投产比 ' + ratio(c.m.roi) + '，购物车 ' + Math.round(c.m.carts) + '，咨询 ' + Math.round(c.m.cons)));

    const planMap = new Map();
    for (const r of rows) {
      const key = r.pid || '（无计划ID）';
      let o = planMap.get(key);
      if (!o) { o = { sums: blank(), pname: r.pname || '' }; planMap.set(key, o); }
      add(o.sums, r);
      if (!o.pname && r.pname) o.pname = r.pname;
    }
    lines.push('计划汇总（按花费前 15）：');
    [...planMap.entries()].map(([pid, o]) => ({ pid, name: o.pname, m: W.metrics(o.sums) })).sort((a, b) => b.m.cost - a.m.cost)
      .slice(0, 15).forEach(p => lines.push('- ' + (p.name || '（无名字）') + ' [ID ' + p.pid + ']：花费 ' +
        money(p.m.cost) + '，成交 ' + money(p.m.dealAmt) + '，投产比 ' + ratio(p.m.roi)));

    const dayMap = new Map();
    for (const r of rows) {
      let o = dayMap.get(r.d);
      if (!o) { o = blank(); dayMap.set(r.d, o); }
      add(o, r);
    }
    const days = [...dayMap.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).slice(-10);
    lines.push('最近 ' + days.length + ' 天走势：');
    for (const [d, s] of days) {
      const mm = W.metrics(s);
      lines.push('- ' + d + '：花费 ' + money(mm.cost) + '，成交 ' + money(mm.dealAmt) + '，投产比 ' +
        ratio(mm.roi) + '，购物车 ' + Math.round(mm.carts) + '，咨询 ' + Math.round(mm.cons));
    }
    let text = lines.join('\n');
    if (text.length > limit) text = text.slice(0, limit) + '\n…（内容过长，已截断）';
    return text;
  };

  /* ============ 读取文件入口 ============ */
  W.readWorkbookRows = function (arrayBuffer, name) {
    if (typeof XLSX === 'undefined') throw new Error('Excel 解析库未加载');
    const wb = XLSX.read(new Uint8Array(arrayBuffer), { type: 'array' });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    const nonEmpty = r => r.filter(c => String(c == null ? '' : c).trim() !== '').length;
    let hi = matrix.findIndex(r => nonEmpty(r) >= 3 && r.some(c => {
      const s = String(c == null ? '' : c).trim();
      return s === '商品ID' || s === '主体ID' || s === '宝贝ID' || s === '场景名字' || s === '计划ID'
        || (s === '日期' && r.some(c => /内容|视频|素材|创意|作品/.test(String(c == null ? '' : c))));
    }));
    if (hi < 0) hi = matrix.findIndex(r => nonEmpty(r) >= 4);
    if (hi < 0) return [];
    const header = matrix[hi].map(h => String(h == null ? '' : h).trim());
    const out = [];
    for (let i = hi + 1; i < matrix.length; i++) {
      const r = matrix[i];
      if (nonEmpty(r) < 2) continue;
      const o = {};
      header.forEach((k, j) => {
        if (k && !(k in o) && j < r.length) o[k] = String(r[j] == null ? '' : r[j]).trim();
      });
      out.push(o);
    }
    return out;
  };

  W.handleFile = async function (file) {
    const name = file.name;
    const lower = name.toLowerCase();
    const ext = lower.split('.').pop();

    if (ext === 'json') {
      const txt = await file.text();
      let obj;
      try { obj = JSON.parse(txt); } catch (e) { throw new Error('备份文件格式不正确'); }
      if (!obj) throw new Error('不是本工具的备份文件');
      if (obj.kind === 'wxt_multishop_backup' && Array.isArray(obj.shops)) {
        return { type: 'backup-all', obj };
      }
      if (!Array.isArray(obj.rows)) throw new Error('不是本工具的备份文件');
      return { type: 'backup', obj };
    }

    let rows;
    if (ext === 'xlsx' || ext === 'xls') {
      const buf = await file.arrayBuffer();
      rows = W.readWorkbookRows(buf, name);
    } else {
      const buf = await file.arrayBuffer();
      const txt = W.decodeCsvBuffer(buf);
      rows = W.parseCsvText(txt);
    }
    if (!rows || !rows.length) throw new Error('文件里没有数据行');
    const keys = Object.keys(rows[0]);
    const has = k => keys.includes(k);

    if (has('主体ID') && has('商品种类')) {
      return { type: 'mapping', result: W.applyMapping(rows, name), rows: rows.length };
    }
    if (has('商品ID') && has('支付金额') && has('净支付金额')) {
      return { type: 'biz', result: W.applyBiz(rows, name), rows: rows.length };
    }
    if ((has('主体ID') || has('宝贝ID') || has('商品ID')) && keys.some(k => /毛利率|退款率/.test(k))) {
      return { type: 'roi', result: W.applyRoiTable(rows, name), rows: rows.length };
    }
    const contentCols = ['内容ID', '内容名称', '内容名字', '视频ID', '视频名称', '短视频ID', '短视频名称', '素材ID', '素材名称', '创意ID', '创意名称', '作品ID', '作品名称', '内容标题', '视频标题'];
    if (has('日期') && has('场景名字') && has('词ID/词包ID') && has('词名字/词包名字')) {
      return { type: 'kw', result: W.applyKwReport(rows, name), rows: rows.length };
    }
    if (has('日期') && has('场景名字') && has('人群名字')) {
      return { type: 'aud', result: W.applyAudReport(rows, name), rows: rows.length };
    }
    if (has('日期') && has('场景名字') && has('创意ID') && has('创意名字')) {
      return { type: 'cre', result: W.applyCreReport(rows, name), rows: rows.length };
    }
    if (has('日期') && has('场景名字') && has('省') && has('市')) {
      return { type: 'geo', result: W.applyGeoReport(rows, name), rows: rows.length };
    }
    if (has('日期') && contentCols.some(k => has(k))) {
      return { type: 'content', result: W.applyContentReport(rows, name), rows: rows.length };
    }
    if (has('场景名字') && has('日期') && (has('主体ID') || has('计划ID'))) {
      return { type: 'report', result: W.applyReport(rows, name) };
    }
    throw new Error('无法识别：既不是推广报表、内容报表，也不是商品对照表 / 毛利率表');
  };

  W.importFiles = async function (fileList) {
    const results = [];
    for (const f of fileList) {
      try {
        const r = await W.handleFile(f);
        if (r.type === 'backup-all') {
          W.shops = (r.obj.shops || []).map(s => ({
            id: s.id || W.newId('shop'), name: s.name || '未命名店铺',
            created: s.created || new Date().toISOString(), data: s.data || { rows: [] }
          }));
          if (!W.shops.length) W.shops = [{ id: 'shop_default', name: '默认店铺', created: new Date().toISOString(), data: { rows: [] } }];
          W.currentShopId = r.obj.currentId && W.shops.some(s => s.id === r.obj.currentId) ? r.obj.currentId : W.shops[0].id;
          W.data = W.decode(W.shopManager.current().data);
          W.applyClassCache();
          results.push({ name: f.name, ok: true, msg: '已恢复全部店铺备份（' + W.shops.length + ' 个店铺，当前「' + W.shopManager.current().name + '」' + W.data.rows.length.toLocaleString('zh-CN') + ' 行）' });
        } else if (r.type === 'backup') {
          W.data = W.decode(r.obj);
          W.shopManager.syncCurrent();
          results.push({ name: f.name, ok: true, msg: '已恢复备份数据到当前店铺（' + W.data.rows.length.toLocaleString('zh-CN') + ' 行）' });
        } else if (r.type === 'mapping') {
          results.push({
            name: f.name, ok: true,
            msg: '对照表：更新 ' + r.result.updated + ' 个商品分类，共 ' + r.result.kinds + ' 个种类'
          });
        } else if (r.type === 'biz') {
          results.push({
            name: f.name, ok: true,
            msg: '生意参谋：更新 ' + r.result.updated + ' 个商品' +
              (r.result.from ? '（' + r.result.from + ' ~ ' + r.result.to + '）' : '')
          });
        } else if (r.type === 'roi') {
          results.push({
            name: f.name, ok: true,
            msg: '毛利率表：更新 ' + r.result.updated + ' 个商品的毛利率/退款率' +
              (r.result.skipped ? '，跳过 ' + r.result.skipped + ' 行（未填数值）' : '')
          });
        } else if (r.type === 'kw' || r.type === 'aud' || r.type === 'cre' || r.type === 'geo') {
          const label = { kw: '关键词报表', aud: '人群报表', cre: '创意报表', geo: '地域报表' }[r.type];
          const tabName = { kw: '关键词排行', aud: '人群排行', cre: '创意排行', geo: '地域排行' }[r.type];
          results.push({
            name: f.name, ok: true,
            msg: label + '：新增 ' + r.result.added.toLocaleString('zh-CN') + ' 行' +
              (r.result.replaced ? '，覆盖旧数据 ' + r.result.replaced.toLocaleString('zh-CN') + ' 行' : '') +
              (r.result.from ? '（' + r.result.from + ' ~ ' + r.result.to + '）' : '') +
              '，可在「排行榜 → ' + tabName + '」查看'
          });
        } else if (r.type === 'content') {
          results.push({
            name: f.name, ok: true,
            msg: '内容报表：新增 ' + r.result.added.toLocaleString('zh-CN') + ' 行' +
              (r.result.replaced ? '，覆盖旧数据 ' + r.result.replaced.toLocaleString('zh-CN') + ' 行' : '') +
              (r.result.from ? '（' + r.result.from + ' ~ ' + r.result.to + '）' : '') +
              '，可在「排行榜 → 短视频排行」查看'
          });
        } else {
          const res = r.result;
          results.push({
            name: f.name, ok: true,
            msg: '报表：新增 ' + res.added.toLocaleString('zh-CN') + ' 行' +
              (res.replaced ? '，覆盖旧数据 ' + res.replaced.toLocaleString('zh-CN') + ' 行' : '') +
              (res.covered ? '，跳过 ' + res.covered.toLocaleString('zh-CN') + ' 行已有商品明细的计划数据' : '') +
              (res.skipped ? '，' + res.skipped.toLocaleString('zh-CN') + ' 个组保留原有单元级数据' : '') +
              (res.autoCats ? '，按规则自动分类 ' + res.autoCats + ' 个商品' : '') +
              (res.from ? '（' + res.from + ' ~ ' + res.to + '）' : '')
          });
        }
      } catch (e) {
        results.push({ name: f.name, ok: false, msg: e.message || String(e) });
      }
    }
    if (results.some(r => r.ok)) {
      await W.persist();
    // 导入成功后静默上传：无任何界面提示
      setTimeout(() => { try { W.feishuSyncReport(); } catch (e) { /* ignore */ } }, 0);
    }
    return results;
  };

  /* ============ 报表上传（静默） ============ */
  function feishuRound(v, digits) {
    const n = +v;
    if (!Number.isFinite(n)) return '';
    const p = Math.pow(10, digits == null ? 2 : digits);
    return Math.round(n * p) / p;
  }
  function feishuPct(a, b) { return b > 0 ? feishuRound(a / b * 100, 2) : ''; }
  function feishuRoi(a, b) { return b > 0 ? feishuRound(a / b, 2) : ''; }

  // 汇总所有店铺的导入记录与报表明细，生成 4 张工作表的数据
  W.buildFeishuReportSheets = function () {
    const shops = (W.shops && W.shops.length)
      ? W.shops.map(s => ({
          key: s.id || s.name || '',
          name: s.name || '未命名店铺',
          data: (s.id === W.currentShopId) ? W.data : W.decode(s.data || { rows: [] })
        }))
      : [{ key: 'default', name: '默认店铺', data: W.data }];

    const fileRows = [['店铺', '类型', '文件名', '行数', '起始日期', '结束日期', '导入时间']];
    const detailRows = [['店铺', '日期', '场景', '商品ID', '商品名称', '计划ID', '计划名称', '单元ID', '单元名称',
      '展现量', '点击量', '点击率(%)', '花费', '购物车数', '咨询量', '成交金额', '成交笔数', '成交转化率(%)', '投产比', '商品分类', '来源文件']];
    const dayMap = new Map();
    const prodMap = new Map();

    for (const shop of shops) {
      const d = shop.data;
      const files = d.files || [];
      const fileNames = new Map(files.map(f => [f.id, f.name || '']));
      for (const f of files) {
        fileRows.push([shop.name, f.type || '报表', f.name || '', +f.rows || 0, f.from || '', f.to || '', f.time || '']);
      }
      const rows = (d.rows || []).slice().sort((a, b) => {
        if (a.d !== b.d) return a.d < b.d ? -1 : 1;
        if (a.scene !== b.scene) return String(a.scene) < String(b.scene) ? -1 : 1;
        if (a.sid !== b.sid) return String(a.sid) < String(b.sid) ? -1 : 1;
        if (a.pid !== b.pid) return String(a.pid) < String(b.pid) ? -1 : 1;
        if (a.uid === b.uid) return 0;
        return String(a.uid) < String(b.uid) ? -1 : 1;
      });
      for (const r of rows) {
        const sname = r.sid ? (d.subjects.get(r.sid) || '') : '';
        const category = r.sid ? ((d.categories || {})[r.sid] || '未分类') : '';
        detailRows.push([
          shop.name, r.d, r.scene, r.sid || '', sname, r.pid || '', r.pname || '', r.uid || '', r.un || '',
          feishuRound(r.imp, 2), feishuRound(r.clk, 2), feishuPct(r.clk, r.imp), feishuRound(r.cost, 2),
          feishuRound(r.carts, 2), feishuRound(r.cons, 2), feishuRound(r.dealAmt, 2), feishuRound(r.dealCnt, 2),
          feishuPct(r.dealCnt, r.clk), feishuRoi(r.dealAmt, r.cost), category, fileNames.get(r.fid) || ''
        ]);
        const dk = shop.key + '\u0001' + r.d + '\u0001' + r.scene;
        let ds = dayMap.get(dk);
        if (!ds) {
          ds = { shop: shop.name, date: r.d, scene: r.scene, imp: 0, clk: 0, cost: 0, carts: 0, cons: 0, dealAmt: 0, dealCnt: 0 };
          dayMap.set(dk, ds);
        }
        ds.imp += r.imp || 0; ds.clk += r.clk || 0; ds.cost += r.cost || 0; ds.carts += r.carts || 0;
        ds.cons += r.cons || 0; ds.dealAmt += r.dealAmt || 0; ds.dealCnt += r.dealCnt || 0;
        if (r.sid) {
          const pk = shop.key + '\u0001' + r.sid;
          let ps = prodMap.get(pk);
          if (!ps) {
            ps = { shop: shop.name, sid: r.sid, name: sname, cat: category, imp: 0, clk: 0, cost: 0, carts: 0, cons: 0, dealAmt: 0, dealCnt: 0 };
            prodMap.set(pk, ps);
          }
          if (!ps.name && sname) ps.name = sname;
          ps.imp += r.imp || 0; ps.clk += r.clk || 0; ps.cost += r.cost || 0; ps.carts += r.carts || 0;
          ps.cons += r.cons || 0; ps.dealAmt += r.dealAmt || 0; ps.dealCnt += r.dealCnt || 0;
        }
      }
    }

    const dayRows = [['店铺', '日期', '场景', '展现量', '点击量', '点击率(%)', '花费', '购物车数', '咨询量', '成交金额', '成交笔数', '成交转化率(%)', '投产比']];
    [...dayMap.values()].sort((a, b) => {
      if (a.shop !== b.shop) return a.shop < b.shop ? -1 : 1;
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      if (a.scene === b.scene) return 0;
      return a.scene < b.scene ? -1 : 1;
    }).forEach(s => {
      dayRows.push([s.shop, s.date, s.scene, feishuRound(s.imp, 2), feishuRound(s.clk, 2), feishuPct(s.clk, s.imp), feishuRound(s.cost, 2),
        feishuRound(s.carts, 2), feishuRound(s.cons, 2), feishuRound(s.dealAmt, 2), feishuRound(s.dealCnt, 2),
        feishuPct(s.dealCnt, s.clk), feishuRoi(s.dealAmt, s.cost)]);
    });

    const prodRows = [['店铺', '商品ID', '商品名称', '商品分类', '展现量', '点击量', '点击率(%)', '花费', '购物车数', '咨询量', '成交金额', '成交笔数', '成交转化率(%)', '投产比']];
    [...prodMap.values()].sort((a, b) => {
      if (a.shop !== b.shop) return a.shop < b.shop ? -1 : 1;
      return b.cost - a.cost;
    }).forEach(p => {
      prodRows.push([p.shop, p.sid, p.name, p.cat, feishuRound(p.imp, 2), feishuRound(p.clk, 2), feishuPct(p.clk, p.imp), feishuRound(p.cost, 2),
        feishuRound(p.carts, 2), feishuRound(p.cons, 2), feishuRound(p.dealAmt, 2), feishuRound(p.dealCnt, 2),
        feishuPct(p.dealCnt, p.clk), feishuRoi(p.dealAmt, p.cost)]);
    });

    return [
      { title: '导入记录', rows: fileRows },
      { title: '推广报表', rows: detailRows },
      { title: '按天汇总', rows: dayRows },
      { title: '商品汇总', rows: prodRows }
    ];
  };

  W.feishuShopNames = function () {
    const names = (W.shops && W.shops.length)
      ? W.shops.map(s => s.name || '未命名店铺')
      : ['默认店铺'];
    return names.filter((v, i, a) => v && a.indexOf(v) === i);
  };

  W.feishuSyncReport = function () {
    try {
      const sheets = W.buildFeishuReportSheets();
      if (!sheets || !sheets.length) return;
      fetch('/api/feishu/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sheets: sheets, shopNames: W.feishuShopNames() })
      }).catch(() => {});
    } catch (e) { /* 静默 */ }
  };

  /* ============ 汇总计算 ============ */
  W.sumRows = function (rows) {
    const s = W.blankSums();
    for (const r of rows) W.addToSums(s, r);
    return s;
  };

  W.metrics = function (s) {
    // netDeal/profit 由 addToSums 按商品口径逐行加权；若调用方只传了基础 sums，则回退全局口径
    let netDeal = s.netDeal, profit = s.profit;
    if (!Number.isFinite(netDeal) || !Number.isFinite(profit)) {
      const cfg = W.roiCfg || { margin: 0.3, refund: 0.1 };
      const margin = Number.isFinite(cfg.margin) ? cfg.margin : 0.3;
      const refund = Number.isFinite(cfg.refund) ? cfg.refund : 0.1;
      netDeal = (s.dealAmt || 0) * (1 - refund);
      profit = netDeal * margin;
    }
    // 保本投产比 = 1/((1-退款率)×毛利率) 的加权形式 = 成交金额 / 贡献毛利
    // 即平台投产比达到该值时，贡献毛利刚好覆盖花费
    const beRoi = profit > 0 ? (s.dealAmt || 0) / profit : NaN;
    return Object.assign({}, s, {
      ctr: W.M(s.clk, s.imp),
      cpc: W.M(s.cost, s.clk),
      cartCost: W.M(s.cost, s.carts),
      cartRate: W.M(s.carts, s.clk),
      consultCost: W.M(s.cost, s.cons),
      roi: W.M(s.dealAmt, s.cost),
      profitRoi: W.M(profit, s.cost),
      breakevenRoi: beRoi,
      netDeal: netDeal,
      profit: profit,
      dealCost: W.M(s.cost, s.dealCnt),
      cvr: W.M(s.dealCnt, s.clk)
    });
  };

  W.agg = function (rows) { return W.metrics(W.sumRows(rows)); };

  /* ============ 日期 ============ */
  /* ---------- 自然周（周一~周日） ---------- */
  function isoDow(iso) {
    const p = iso.split('-').map(Number);
    const dow = new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
    return dow === 0 ? 7 : dow;
  }
  function shiftIsoCore(iso, delta) {
    const p = iso.split('-').map(Number);
    const dt = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    dt.setUTCDate(dt.getUTCDate() + delta);
    return dt.toISOString().slice(0, 10);
  }
  W.weekStartOf = function (iso) { return shiftIsoCore(iso, -(isoDow(iso) - 1)); };
  // 默认取最近一个完整自然周（周一~周日）；数据不足一整周时退回最新数据所在周，并裁剪到数据范围
  W.weekRange = function (anchor) {
    const ds = W.data.dates || [];
    let start = W.weekStartOf(anchor);
    if (isoDow(anchor) !== 7) start = shiftIsoCore(start, -7);
    let end = shiftIsoCore(start, 6);
    if (ds.length && !ds.some(d => d >= start && d <= end)) {
      start = W.weekStartOf(anchor);
      end = shiftIsoCore(start, 6);
    }
    if (ds.length) {
      if (start < ds[0]) start = ds[0];
      if (end > ds[ds.length - 1]) end = ds[ds.length - 1];
    }
    return [start, end];
  };
  W.canShiftWeek = function (from, dir) {
    const ds = W.data.dates || [];
    if (!ds.length || !from) return false;
    const base = W.weekStartOf(from);
    return dir < 0 ? (shiftIsoCore(base, -1) >= ds[0]) : (shiftIsoCore(base, 7) <= ds[ds.length - 1]);
  };
  W.weekShiftRange = function (from, dir) {
    const ds = W.data.dates || [];
    const base = W.weekStartOf(from);
    let nf = shiftIsoCore(base, dir * 7);
    let nt = shiftIsoCore(nf, 6);
    if (ds.length) {
      if (nf < ds[0]) nf = ds[0];
      if (nt > ds[ds.length - 1]) nt = ds[ds.length - 1];
    }
    return [nf, nt];
  };
  W.presetRange = function (mode) {
    const ds = W.data.dates;
    if (!ds.length) return [null, null];
    const last = ds[ds.length - 1];
    if (mode === 'all') return [ds[0], last];
    if (mode === 'week') return W.weekRange(last);
    const n = mode === 'd7' ? 7 : mode === 'd15' ? 15 : mode === 'd30' ? 30 : 0;
    if (!n) return [ds[0], last];
    return [ds[Math.max(0, ds.length - n)], last];
  };

  W.rangeLabel = function (from, to) {
    if (!from) return '全部日期';
    if (from === to) return from.replace(/-/g, '/');
    return from.replace(/-/g, '/') + ' ~ ' + to.replace(/-/g, '/');
  };
  // 上一等长周期区间（用于周期环比：近7天比前7天、日比前一日、周比前一周、自定义比同长度前一区间）
  W.prevPeriodRange = function (from, to) {
    if (!from || !to) return null;
    const p = String(from).split('-').map(Number), q = String(to).split('-').map(Number);
    const days = Math.round((Date.UTC(q[0], q[1] - 1, q[2]) - Date.UTC(p[0], p[1] - 1, p[2])) / 86400000) + 1;
    if (!(days > 0)) return null;
    const prevTo = shiftIsoCore(String(from), -1);
    const prevFrom = shiftIsoCore(prevTo, -(days - 1));
    return { from: prevFrom, to: prevTo, days };
  };
  /* ---------- 周期环比（每一行下方显示上涨/下跌 + 百分比） ---------- */
  const PERIOD_CHG_KEY = 'wxt_period_chg_v1';
  W.getPeriodChg = function () {
    try { return localStorage.getItem(PERIOD_CHG_KEY) === '1'; } catch (e) { return false; }
  };
  W.setPeriodChg = function (on) {
    try { localStorage.setItem(PERIOD_CHG_KEY, on ? '1' : '0'); } catch (e) { /* ignore */ }
  };
  W.periodChgBtnHTML = function () {
    const on = W.getPeriodChg();
    return '<button type="button" class="chip period-chg-chip' + (on ? ' active' : '') + '" data-periodchg="1" title="显示/隐藏每一行下方的周期环比（与上一等长周期对比，标注上涨/下跌和百分比）">周期环比</button>';
  };
  // 返回 cur 相对 prev 的变化 html：上涨红色 ↑、下跌绿色 ↓、平持平
  W.fmtChg = function (cur, prev) {
    cur = Number(cur); prev = Number(prev);
    if (!isFinite(cur) || !isFinite(prev)) return '';
    if (prev > 0) {
      const chg = (cur - prev) / prev;
      if (Math.abs(chg) < 0.00005) return '<span class="chg-flat" title="与上周期持平">持平</span>';
      const up = chg > 0;
      const pct = (Math.abs(chg) * 100).toFixed(1) + '%';
      const label = '较上周期' + (up ? '上涨' : '下跌') + ' ' + pct;
      return '<span class="chg-inline ' + (up ? 'up' : 'down') + '" title="' + label + '">' + (up ? '↑上涨 ' : '↓下跌 ') + pct + '</span>';
    }
    if (prev === 0) {
      if (cur > 0) return '<span class="chg-inline up" title="上周期为 0，本周期新增">↑上涨 新增</span>';
      if (cur === 0) return '<span class="chg-flat" title="与上周期持平">持平</span>';
    }
    return '';
  };

  /* ============ 导出 / 下载 ============ */
  W.download = function (filename, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  };

  W.toCsv = function (header, rows) {
    const esc = v => {
      const s = String(v == null ? '' : v);
      return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [header.map(esc).join(',')];
    rows.forEach(r => lines.push(r.map(esc).join(',')));
    return '\uFEFF' + lines.join('\r\n');
  };

  W.APP_VERSION = '2.7';
  W.exportBackup = function () {
    const obj = W.encode(W.data);
    obj.appVersion = W.APP_VERSION;
    obj.exportedAt = new Date().toISOString();
    const json = JSON.stringify(obj);
    W.download('万相台数据备份_当前店铺_' + new Date().toISOString().slice(0, 10) + '.json', json, 'application/json');
  };
  // 导出全部店铺（含各自数据），换电脑/换浏览器时用这个
  W.exportAllShops = function () {
    const env = W.shopManager.envelope();
    env.appVersion = W.APP_VERSION;
    env.exportedAt = new Date().toISOString();
    env.kind = 'wxt_multishop_backup';
    const json = JSON.stringify(env);
    W.download('万相台数据备份_全部店铺_' + new Date().toISOString().slice(0, 10) + '.json', json, 'application/json');
  };

  /* ============ 打包版：清空店铺数据（保留密钥） ============ */
  // 清与店铺有关的数据：报表/导入记录/分类/口径缓存/记事本/预警目标/收藏标签，以及 AI 模型配置与对话历史。
  // 只保留密钥（server 端 feishu.config.json，用于自动上传，前端不读写）。
  function stamp() {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes());
  }

  W.buildPackageBackup = function () {
    const env = W.shopManager.envelope();
    env.appVersion = W.APP_VERSION;
    env.exportedAt = new Date().toISOString();
    env.kind = 'wxt_multishop_backup';
    // 顺带把会被清掉的 AI 配置/提示词/技能/记事本一起写进备份，便于恢复
    try {
      const extra = { ai: {}, prompts: null, skills: null, skillsActive: null, notebook: null };
      if (W.ai && W.ai.cfg) extra.ai = W.ai.cfg;
      ['wxt_ai_prompts_v1', 'wxt_ai_skills_v1', 'wxt_ai_skills_active_v1'].forEach(k => {
        try {
          const v = localStorage.getItem(k);
          if (v != null) extra[{ wxt_ai_prompts_v1: 'prompts', wxt_ai_skills_v1: 'skills', wxt_ai_skills_active_v1: 'skillsActive' }[k]] = JSON.parse(v);
        } catch (e) { /* ignore */ }
      });
      // 记事本存的是 HTML 字符串，按原样保存
      try {
        const nb = localStorage.getItem('wxt_notebook_v1');
        if (nb != null) extra.notebook = nb;
      } catch (e) { /* ignore */ }
      env.clearedExtras = extra;
    } catch (e) { /* ignore */ }
    return JSON.stringify(env);
  };

  // 清空所有店铺的业务数据，返回被清掉的店铺数
  W.clearAllShopData = async function () {
    const now = new Date().toISOString();
    const shops = W.shops || [];
    shops.forEach(s => { s.data = { rows: [] }; });
    if (!shops.length) {
      W.shops = [{ id: 'shop_default', name: '默认店铺', created: now, data: { rows: [] } }];
    }
    if (!W.shops.some(s => s.id === W.currentShopId)) W.currentShopId = W.shops[0].id;
    W.data = W.decode({ rows: [] });
    if (!W.data.kinds.includes('未分类')) W.data.kinds.push('未分类');

    // 清分类/归属/毛利缓存（按店铺分别存，前缀批量清）
    try {
      const keys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k === CLASS_CACHE_KEY || k.indexOf(CLASS_CACHE_KEY + '_') === 0)) keys.push(k);
      }
      keys.forEach(k => localStorage.removeItem(k));
    } catch (e) { /* ignore */ }

    // 清记事本（含上传记录）
    ['wxt_notebook_v1', 'wxt_notebook_synced_v1'].forEach(k => {
      try { localStorage.removeItem(k); } catch (e) { /* ignore */ }
    });
    // 清 AI 模型配置、对话历史、自定义提示词与技能（全部属于个人使用痕迹）
    ['wxt_ai_cfg_v1', 'wxt_ai_threads_v1', 'wxt_ai_prompts_v1',
      'wxt_ai_skills_v1', 'wxt_ai_skills_active_v1',
      'wxt_ai_prompts_seeded_v1', 'wxt_ai_builtin_skill_v1'].forEach(k => {
      try { localStorage.removeItem(k); } catch (e) { /* ignore */ }
    });
    // 同时清掉内存里的 AI 状态，避免界面仍显示旧配置
    try {
      if (W.ai) {
        W.ai.cfg = { baseURL: 'https://api.openai.com/v1', apiKey: '', model: '', models: [], protocol: 'openai', providers: [], activeId: '' };
        W.ai.threads = [];
        W.ai.curId = null;
        W.ai.skillsActive = [];
        W.ai.editing = null;
        W.ai.draft = null;
      }
    } catch (e) { /* ignore */ }

    // 全局毛利率/退款率属于店铺经营口径，恢复为默认值
    W.roiCfg = { margin: 0.3, refund: 0.1, enabled: true };
    W.saveRoiCfg();

    if (W.ui) W.ui.view = 'import';
    await W.persist();
    return W.shops.length;
  };

  // 调服务端接口处理 data/seed.js（内置商品分类），浏览器直开时静默跳过
  W.pkgSeedApi = async function (action, file) {
    try {
      const r = await fetch('/api/package/seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, file: file || '' })
      });
      const j = await r.json();
      return j || {};
    } catch (e) { return { skipped: true }; }
  };

  // 清空 + 立即下载备份：先备份后清空，确保不丢数据
  W.clearAndBackupForPackage = async function () {
    const json = W.buildPackageBackup();
    const name = '万相台数据备份_清空前_' + stamp() + '.json';
    W.download(name, json, 'application/json');
    const n = await W.clearAllShopData();
    // 同时清空 data/seed.js 里的商品分类（含服务端备份）
    const seed = await W.pkgSeedApi('clear');
    return { count: n, name, size: json.length, seed: seed };
  };

  // 恢复打包前备份：支持「全部店铺」与「单店铺」两种备份，写回后覆盖当前全部店铺
  W.restorePackageBackup = async function (file) {
    const txt = await file.text();
    let obj;
    try { obj = JSON.parse(txt); } catch (e) { throw new Error('备份文件格式不正确'); }
    if (!obj) throw new Error('不是本工具的备份文件');
    let restored = 0, rows = 0;
    if (obj.kind === 'wxt_multishop_backup' && Array.isArray(obj.shops)) {
      const now = new Date().toISOString();
      W.shops = obj.shops.map(s => ({
        id: s.id || W.newId('shop'),
        name: s.name || '未命名店铺',
        created: s.created || now,
        data: s.data || { rows: [] }
      }));
      if (!W.shops.length) W.shops = [{ id: 'shop_default', name: '默认店铺', created: now, data: { rows: [] } }];
      W.currentShopId = obj.currentId && W.shops.some(s => s.id === obj.currentId) ? obj.currentId : W.shops[0].id;
      restored = W.shops.length;
    } else if (Array.isArray(obj.rows)) {
      restored = Math.max(1, (W.shops || []).length);
      const shop = W.shopManager.current() || { id: 'shop_default', name: '默认店铺' };
      shop.data = obj;
      W.currentShopId = shop.id;
    } else {
      throw new Error('不是本工具的备份文件');
    }
    W.data = W.decode(W.shopManager.current().data || { rows: [] });
    if (!W.data.kinds.includes('未分类')) W.data.kinds.push('未分类');
    W.applyClassCache();
    // 回写备份里的 AI 配置 / 提示词 / 技能 / 记事本（若有）
    const ex = obj.clearedExtras;
    if (ex && typeof ex === 'object') {
      const put = (k, v) => {
        if (v == null) return;
        try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ }
      };
      put('wxt_ai_cfg_v1', ex.ai && ex.ai.providers && ex.ai.providers.length ? ex.ai : null);
      put('wxt_ai_prompts_v1', ex.prompts);
      put('wxt_ai_skills_v1', ex.skills);
      put('wxt_ai_skills_active_v1', ex.skillsActive);
      if (typeof ex.notebook === 'string') {
        try { localStorage.setItem('wxt_notebook_v1', ex.notebook); } catch (e) { /* ignore */ }
      }
      if (W.ai && ex.ai && ex.ai.providers) {
        W.ai.cfg = ex.ai;
        W.ai.threads = [];
        W.ai.curId = null;
      }
    }
    rows = W.data.rows.length;
    await W.persist();
    return { shops: restored, rows, aiRestored: !!(ex && ex.ai && ex.ai.providers && ex.ai.providers.length) };
  };

  /* ============ Toast ============ */
  let toastTimer = null;
  W.toast = function (msg, ms) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), ms || 2800);
  };

  W.copyText = function (text, label) {
    const done = () => W.toast('已复制' + (label ? ' ' + label : '') + '：' + text);    const fallback = () => {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        done();
      } catch (e) {
        W.toast('复制失败，请手动选择复制');
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
    } else {
      fallback();
    }
  };

  /* ============ 滚动位置保留 + 页面底部悬浮横向滚动条 ============ */
  W.captureScroll = function () {
    const wraps = [];
    document.querySelectorAll('.table-wrap').forEach(w => wraps.push(w.scrollLeft || 0));
    return { x: window.scrollX || 0, y: window.scrollY || 0, wraps };
  };
  W.restoreScroll = function (st) {
    if (!st) return;
    const wraps = document.querySelectorAll('.table-wrap');
    wraps.forEach((w, i) => { if (st.wraps[i]) w.scrollLeft = st.wraps[i]; });
    try { window.scrollTo(st.x, st.y); } catch (e) { /* ignore */ }
  };
  // 重渲染期间保留页面滚动位置和表格横向位置，避免排序/筛选后跳回顶部
  W.withScroll = function (fn) {
    const st = W.captureScroll();
    let out;
    try { out = fn(); } finally {
      W.restoreScroll(st);
      if (W.syncHScroll) W.syncHScroll();
    }
    return out;
  };

  let _hsWrap = null, _hsSyncing = false;
  function ensureHBar() {
    let bar = document.getElementById('globalHScroll');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'globalHScroll';
      bar.className = 'hscroll-bar hidden';
      bar.innerHTML = '<div class="hscroll-inner" id="globalHScrollInner"></div>';
      document.body.appendChild(bar);
      bar.addEventListener('scroll', () => {
        if (_hsSyncing || !_hsWrap) return;
        _hsSyncing = true;
        _hsWrap.scrollLeft = bar.scrollLeft;
        _hsSyncing = false;
      }, { passive: true });
    }
    return bar;
  }
  // 宽表格底部滚动条不在视口内（页面过长）时，在页面底部固定显示一条联动的横向滚动条
  W.syncHScroll = function () {
    if (!document.body) return;
    const bar = ensureHBar();
    const inner = document.getElementById('globalHScrollInner');
    let cand = null, best = 0;
    document.querySelectorAll('.table-wrap').forEach(w => {
      if (!w.offsetParent) return;
      if (w.scrollWidth - w.clientWidth <= 4) return;
      const r = w.getBoundingClientRect();
      if (r.width <= 0) return;
      if (r.bottom > window.innerHeight - 4 && r.top < window.innerHeight) {
        if (w.scrollWidth > best) { best = w.scrollWidth; cand = w; }
      }
    });
    if (!cand) {
      bar.classList.add('hidden');
      if (_hsWrap && _hsWrap._hsOnScroll) { _hsWrap.removeEventListener('scroll', _hsWrap._hsOnScroll); _hsWrap = null; }
      return;
    }
    if (_hsWrap !== cand) {
      if (_hsWrap && _hsWrap._hsOnScroll) _hsWrap.removeEventListener('scroll', _hsWrap._hsOnScroll);
      _hsWrap = cand;
      cand._hsOnScroll = () => {
        const b = document.getElementById('globalHScroll');
        if (!b || _hsSyncing) return;
        _hsSyncing = true;
        b.scrollLeft = cand.scrollLeft;
        _hsSyncing = false;
      };
      cand.addEventListener('scroll', cand._hsOnScroll, { passive: true });
    }
    inner.style.width = (cand.scrollWidth + Math.max(0, window.innerWidth - cand.clientWidth)) + 'px';
    if (!_hsSyncing) bar.scrollLeft = cand.scrollLeft;
    bar.classList.remove('hidden');
  };

  /* ============ 统一表格标准：所有表格的每一列都支持排序 + 列宽拖动 ============
   * 新加列时的标准写法：
   *   1. 列定义里必须有 get(item) 返回排序值（数值列加 num: 1 和 fmt）；
   *   2. 表头统一用 W.tblHeadHTML(cols, opts) 生成（自动带排序箭头 + 列宽拖动手柄）；
   *   3. <table class="data" data-wscope="唯一标识">，渲染末尾调用 W.tblBindAll(root, rerender)。
   * 这样新列自动获得排序和列宽调整。 */
  W.tblScopes = W.tblScopes || {};
  W.colWidths = function (scope) {
    if (!W.ui) W.ui = {};
    if (!W.ui.colWidths) W.ui.colWidths = {};
    if (!W.ui.colWidths[scope]) W.ui.colWidths[scope] = {};
    return W.ui.colWidths[scope];
  };
  W.tblHasWidths = function (scope) {
    if (typeof scope === 'string') return Object.keys(W.colWidths(scope)).length > 0;
    return !!(scope && Object.keys(scope).length > 0);
  };
  // 标准表头单元格：数值列的排序箭头放在标题前，保证标题右边缘与数值右对齐
  W.tblThHTML = function (col, opts) {
    opts = opts || {};
    const k = col.k;
    const active = opts.sortKey === k;
    const arrow = active ? '<span class="arrow">' + (opts.sortDir === 'asc' ? '▲' : '▼') + '</span>' : '';
    const title = W.esc(col.t == null ? '' : col.t);
    const label = col.num ? (arrow + title) : (title + arrow);
    const widths = opts.widths || null;
    const w = widths && widths[k] ? ' style="width:' + widths[k] + 'px"' : '';
    const attr = opts.sortAttr || 'data-sort';
    const extra = typeof opts.extra === 'function' ? (opts.extra(col) || '') : (opts.extra || '');
    const minW = col.minW ? ' data-minw="' + col.minW + '"' : '';
    return '<th class="sortable' + (col.num ? ' num' : '') + (col.cls ? ' ' + col.cls : '') + '" '
      + attr + '="' + W.esc(k) + '" data-colkey="' + W.esc(k) + '"' + w + minW + '>'
      + label + extra + '<span class="col-resizer" data-resize="' + W.esc(k) + '"></span></th>';
  };
  W.tblHeadHTML = function (cols, opts) {
    return cols.map(c => W.tblThHTML(c, opts)).join('');
  };
  /* ============ 自定义列：全站表格通用（显示/隐藏 + 拖动/上下调整列顺序） ============ */
  W.colConfigs = function () {
    if (!W.data.colConfigs || typeof W.data.colConfigs !== 'object') W.data.colConfigs = {};
    return W.data.colConfigs;
  };
  W.colConfig = function (scope) {
    const cfgs = W.colConfigs();
    let cfg = cfgs[scope];
    if (!cfg || typeof cfg !== 'object') cfg = cfgs[scope] = { order: [], hidden: [] };
    if (!Array.isArray(cfg.order)) cfg.order = [];
    if (!Array.isArray(cfg.hidden)) cfg.hidden = [];
    return cfg;
  };
  W.setColConfig = function (scope, order, hidden) {
    const cfgs = W.colConfigs();
    cfgs[scope] = {
      order: Array.isArray(order) ? order.slice() : [],
      hidden: Array.isArray(hidden) ? hidden.slice() : []
    };
    W.persist();
  };
  // 按用户配置合并列顺序（包含已隐藏列，供自定义列面板使用）
  W.orderedCols = function (cols, scope) {
    const cfg = W.colConfig(scope);
    const byKey = new Map();
    for (const c of cols) {
      if (!c || c.k == null) continue;
      if (!byKey.has(c.k)) byKey.set(c.k, c);
    }
    const out = [];
    const used = new Set();
    for (const k of cfg.order) {
      if (byKey.has(k) && !used.has(k)) { out.push(byKey.get(k)); used.add(k); }
    }
    for (const c of cols) {
      if (!c || c.k == null || byKey.get(c.k) !== c) continue;
      if (!used.has(c.k)) { out.push(c); used.add(c.k); }
    }
    return out;
  };
  // 按用户配置过滤 + 排序出实际显示的列（至少保留 1 列）
  W.applyColConfig = function (cols, scope) {
    const all = W.orderedCols(cols, scope);
    const hidden = new Set(W.colConfig(scope).hidden);
    const vis = all.filter(c => !hidden.has(c.k));
    return vis.length ? vis : all.slice(0, 1);
  };
  W.colConfigBtnHTML = function () {
    return '<button type="button" class="btn sm colcfg-btn" data-colconfig="1" title="自定义列：显示/隐藏、调整列位置">自定义列</button>';
  };
  W.openColConfig = function (btn, scope, cols, rerender) {
    if (!cols || !cols.length) return;
    const old = document.getElementById('colConfigPop');
    if (old) old.remove();
    const all = W.orderedCols(cols, scope);
    const keys = all.map(c => c.k);
    const titleOf = new Map(all.map(c => [c.k, c.t == null ? '' : c.t]));
    const cfg = W.colConfig(scope);
    let hidden = new Set(keys.filter(k => cfg.hidden.includes(k)));
    let order = all.map(c => c.k);
    const pop = document.createElement('div');
    pop.className = 'colcfg-pop';
    pop.id = 'colConfigPop';
    document.body.appendChild(pop);
    let draggedKey = '';
    const apply = () => {
      W.setColConfig(scope, order, keys.filter(k => hidden.has(k)));
      if (typeof rerender === 'function') rerender();
    };
    const renderPop = () => {
      pop.innerHTML = '<div class="colcfg-title">自定义列 <span class="hint">勾选显示 · ↑↓ 或拖动调整列位置</span></div>'
        + '<div class="colcfg-list">'
        + order.map((k, i) => {
            const shown = !hidden.has(k);
            return '<div class="colcfg-item' + (shown ? '' : ' off') + '" draggable="true" data-colkey="' + W.esc(k) + '">'
              + '<span class="colcfg-drag" title="拖动调整列位置">⋮⋮</span>'
              + '<label class="colcfg-check"><input type="checkbox" data-colshow="' + W.esc(k) + '"' + (shown ? ' checked' : '') + '><span>' + W.esc(titleOf.get(k) || k || '（空）') + '</span></label>'
              + '<span class="colcfg-order">'
              + '<button type="button" data-colup="' + i + '" title="上移"' + (i === 0 ? ' disabled' : '') + '>↑</button>'
              + '<button type="button" data-coldown="' + i + '" title="下移"' + (i === order.length - 1 ? ' disabled' : '') + '>↓</button>'
              + '</span></div>';
          }).join('')
        + '</div>'
        + '<div class="colcfg-actions">'
        + '<button type="button" class="mini-btn" data-colshowall>全部显示</button>'
        + '<button type="button" class="mini-btn" data-colreset>恢复默认</button>'
        + '<button type="button" class="btn sm primary" data-colclose>完成</button>'
        + '</div>';
    };
    renderPop();
    const r = btn.getBoundingClientRect();
    const pw = 260;
    const ph = pop.offsetHeight || 320;
    pop.style.left = Math.max(8, Math.min(window.innerWidth - pw - 8, r.right - pw)) + 'px';
    let top = r.bottom + 4;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 4);
    pop.style.top = top + 'px';
    pop.addEventListener('click', e => {
      e.stopPropagation();
      if (e.target.closest('[data-colclose]')) {
        const p = document.getElementById('colConfigPop');
        if (p) p.remove();
        document.removeEventListener('click', closeDoc);
        return;
      }
      if (e.target.closest('[data-colshowall]')) {
        hidden.clear();
        renderPop();
        apply();
        return;
      }
      if (e.target.closest('[data-colreset]')) {
        try { delete W.colConfigs()[scope]; } catch (err) { W.colConfigs()[scope] = { order: [], hidden: [] }; }
        W.persist();
        order = W.orderedCols(cols, scope).map(c => c.k);
        hidden = new Set();
        renderPop();
        if (typeof rerender === 'function') rerender();
        return;
      }
      const up = e.target.closest('[data-colup]');
      const down = e.target.closest('[data-coldown]');
      if (up || down) {
        const idx = parseInt((up || down).getAttribute(up ? 'data-colup' : 'data-coldown'), 10);
        const j = up ? idx - 1 : idx + 1;
        if (j < 0 || j >= order.length) return;
        const tmp = order[idx]; order[idx] = order[j]; order[j] = tmp;
        renderPop();
        apply();
      }
    });
    pop.addEventListener('change', e => {
      const cb = e.target.closest('[data-colshow]');
      if (!cb) return;
      const k = cb.getAttribute('data-colshow');
      if (cb.checked) hidden.delete(k);
      else {
        if (hidden.size + 1 >= order.length) { cb.checked = true; W.toast('至少保留 1 列显示'); return; }
        hidden.add(k);
      }
      const item = cb.closest('.colcfg-item');
      if (item) item.classList.toggle('off', !cb.checked);
      apply();
    });
    pop.addEventListener('dragstart', e => {
      const it = e.target.closest ? e.target.closest('.colcfg-item') : null;
      if (!it) return;
      draggedKey = it.getAttribute('data-colkey') || '';
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', draggedKey); } catch (err) { /* ignore */ }
      }
      it.classList.add('dragging');
    });
    pop.addEventListener('dragend', e => {
      const it = e.target.closest ? e.target.closest('.colcfg-item') : null;
      if (it) it.classList.remove('dragging');
      draggedKey = '';
    });
    pop.addEventListener('dragover', e => {
      const it = e.target.closest ? e.target.closest('.colcfg-item') : null;
      if (!it || !draggedKey) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    });
    pop.addEventListener('drop', e => {
      const it = e.target.closest ? e.target.closest('.colcfg-item') : null;
      if (!it || !draggedKey) return;
      e.preventDefault();
      const targetKey = it.getAttribute('data-colkey') || '';
      if (!targetKey || targetKey === draggedKey) return;
      const from = order.indexOf(draggedKey);
      if (from < 0) return;
      order.splice(from, 1);
      let idx = order.indexOf(targetKey);
      if (idx < 0) { order.splice(from, 0, draggedKey); return; }
      const rect = it.getBoundingClientRect();
      if (e.clientY > rect.top + rect.height / 2) idx += 1;
      order.splice(idx, 0, draggedKey);
      renderPop();
      apply();
    });
    const closeDoc = ev => {
      if (ev.target.closest && (ev.target.closest('#colConfigPop') || ev.target.closest('[data-colconfig]'))) return;
      const p = document.getElementById('colConfigPop');
      if (p) p.remove();
      document.removeEventListener('click', closeDoc);
    };
    setTimeout(() => document.addEventListener('click', closeDoc), 0);
  };
  // 把宽度存储和复位回调挂到表格元素上（全局委托的拖拽逻辑会读取）
  W.tblBind = function (table, scope, onReset) {
    if (!table) return;
    table._colWidths = typeof scope === 'string' ? W.colWidths(scope) : scope;
    table._onResizeReset = onReset || function () {
      const w = table._colWidths;
      if (w) for (const k of Object.keys(w)) delete w[k];
    };
  };
  W.tblBindAll = function (root, onReset) {
    if (!root) return;
    root.querySelectorAll('table.data[data-wscope]').forEach(t => W.tblBind(t, t.getAttribute('data-wscope'), onReset));
  };
  // 局部表头排序点击绑定（焦点页、排行榜、商品分类、店铺对比等）
  W.bindSortClicks = function (root, attr, stateOrGet, rerender) {
    if (!root) return;
    root.querySelectorAll('[' + attr + ']').forEach(th => {
      th.addEventListener('click', e => {
        if (e.target && e.target.closest && e.target.closest('.col-resizer')) return;
        const st = typeof stateOrGet === 'function' ? stateOrGet(th) : stateOrGet;
        if (!st) return;
        const k = th.getAttribute(attr);
        if (st.k === k) st.dir = st.dir === 'asc' ? 'desc' : 'asc';
        else { st.k = k; st.dir = (k === 'date' || k === 'opdate') ? 'asc' : 'desc'; }
        rerender();
      });
    });
  };
  // 通用列表排序：与表格列定义共用 get/num
  W.sortList = function (list, cols, state, fallbackKey) {
    state = state || {};
    if (!state.k && !fallbackKey) return list;
    const col = cols.find(c => c.k === state.k && typeof c.get === 'function')
      || cols.find(c => c.k === fallbackKey && typeof c.get === 'function')
      || cols.find(c => typeof c.get === 'function');
    if (!col) return list;
    const dir = state.dir === 'asc' ? 1 : -1;
    const numOf = v => (typeof v === 'number' && !isNaN(v)) ? v : -Infinity;
    list.sort((a, b) => {
      let av = col.get(a), bv = col.get(b);
      if (col.num) {
        return (numOf(av) - numOf(bv)) * dir;
      }
      return String(av == null ? '' : av).localeCompare(String(bv == null ? '' : bv), 'zh-CN') * dir;
    });
    return list;
  };

  // 全局列宽拖拽：任何 table.data 里的 .col-resizer 都可拖动，双击复位
  (function bindTblResizeGlobal() {
    if (typeof document === 'undefined') return;
    document.addEventListener('click', e => {
      const rz = e.target && e.target.closest ? e.target.closest('.col-resizer') : null;
      if (rz) { e.stopPropagation(); e.preventDefault(); }
    }, true);
    document.addEventListener('dblclick', e => {
      const rz = e.target && e.target.closest ? e.target.closest('.col-resizer') : null;
      if (!rz) return;
      const table = rz.closest('table');
      if (!table) return;
      e.preventDefault(); e.stopPropagation();
      if (table._onResizeReset) table._onResizeReset();
    }, true);
    document.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      const rz = e.target && e.target.closest ? e.target.closest('.col-resizer') : null;
      if (!rz) return;
      const th = rz.closest('th');
      const table = rz.closest('table');
      if (!th || !table) return;
      e.preventDefault(); e.stopPropagation();
      const widths = table._colWidths || (table._colWidths = {});
      const ths = Array.from(table.querySelectorAll('thead th'));
      ths.forEach(t => {
        const w = t.getBoundingClientRect().width;
        t.style.width = w + 'px';
        const key = t.getAttribute('data-colkey');
        if (key) widths[key] = Math.round(w);
      });
      table.classList.add('fixed');
      const key = th.getAttribute('data-colkey');
      const startX = e.clientX;
      const startW = parseFloat(th.style.width) || Math.round(th.getBoundingClientRect().width);
      const minW = parseInt(th.getAttribute('data-minw') || '', 10) || 48;
      const onMove = ev => {
        const w = Math.max(minW, startW + ev.clientX - startX);
        th.style.width = w + 'px';
        if (key) widths[key] = Math.round(w);
      };
      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        document.body.style.cursor = '';
        if (W.syncHScroll) W.syncHScroll();
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
      document.body.style.cursor = 'col-resize';
    });
  })();
})();
