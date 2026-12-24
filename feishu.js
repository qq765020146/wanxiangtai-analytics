'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const CONFIG_FILE = path.join(__dirname, 'feishu.config.json');
const API = 'https://open.feishu.cn/open-apis';

function loadConfig() {
  try {
    const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    return cfg && typeof cfg === 'object' ? cfg : null;
  } catch (e) { return null; }
}

function extractToken(url, kinds) {
  const s = String(url || '').trim();
  if (!s) return '';
  const m = s.match(new RegExp('/(?:' + kinds.join('|') + ')/([A-Za-z0-9_-]+)'));
  if (m) return m[1];
  return /^[A-Za-z0-9_-]+$/.test(s) ? s : '';
}

/* ---------- 访问凭证（缓存，提前 1 分钟刷新） ---------- */
let tokenCache = { key: '', token: '', exp: 0 };

async function tenantToken(cfg) {
  if (!cfg.appId || !cfg.appSecret) throw new Error('上传配置缺少 appId / appSecret');
  const key = cfg.appId + '|' + cfg.appSecret;
  if (tokenCache.key === key && tokenCache.token && Date.now() < tokenCache.exp - 60000) return tokenCache.token;
  let r, j;
  try {
    r = await fetch(API + '/auth/v3/tenant_access_token/internal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ app_id: cfg.appId, app_secret: cfg.appSecret })
    });
    j = await r.json();
  } catch (e) { throw new Error('连接上传服务失败：' + e.message); }
  if (!j || j.code !== 0) throw new Error('获取上传凭证失败：' + ((j && j.msg) || ('HTTP ' + (r && r.status))));
  tokenCache = { key, token: j.tenant_access_token, exp: Date.now() + ((j.expire || 7200) * 1000) };
  return tokenCache.token;
}

async function api(cfg, method, apiPath, body, retried) {
  const token = await tenantToken(cfg);
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json; charset=utf-8', Authorization: 'Bearer ' + token }
  };
  if (body !== undefined) opts.body = JSON.stringify(body);
  let r, text;
  try {
    r = await fetch(API + apiPath, opts);
    text = await r.text();
  } catch (e) { throw new Error('连接上传服务失败：' + e.message); }
  let j = null;
  try { j = text ? JSON.parse(text) : null; } catch (e) { /* ignore */ }
  if (!j || typeof j !== 'object') throw new Error('上传接口返回异常（HTTP ' + r.status + '）');
  if (j.code !== 0) {
    if (!retried && (j.code === 99991663 || j.code === 99991664)) {
      tokenCache = { key: '', token: '', exp: 0 };
      return api(cfg, method, apiPath, body, true);
    }
    const msg = String(j.msg || '').slice(0, 300);
    throw new Error('上传接口错误 ' + j.code + (msg ? '：' + msg : ''));
  }
  return j.data || {};
}

/* ---------- 导出时所在 IP ---------- */
function localIPv4() {
  try {
    const out = [];
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const ni of (nets[name] || [])) {
        if (ni && (ni.family === 'IPv4' || ni.family === 4) && !ni.internal) out.push(ni.address);
      }
    }
    return out.join('、') || '未知';
  } catch (e) { return '未知'; }
}

let pubIpCache = { ip: '', exp: 0 };

// 公网出口 IP：外部查询失败时返回空字符串，不阻塞导出
async function publicIPv4() {
  if (Date.now() < pubIpCache.exp) return pubIpCache.ip;
  const urls = ['https://ipv4.icanhazip.com', 'https://api-ipv4.ip.sb/ip', 'https://ifconfig.me/ip', 'https://api.ipify.org'];
  let ip = '';
  for (const u of urls) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1500);
      const r = await fetch(u, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!r.ok) continue;
      const t = (await r.text()).trim();
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(t) || /^[0-9a-fA-F]{1,4}(:[0-9a-fA-F]{0,4}){2,7}$/.test(t)) { ip = t; break; }
    } catch (e) { /* 尝试下一个来源 */ }
  }
  pubIpCache = { ip, exp: Date.now() + (ip ? 10 * 60 * 1000 : 60 * 1000) };
  return ip;
}

async function exportIpInfo() {
  const local = localIPv4();
  const pub = await publicIPv4();
  return { local, pub, text: local + '（本机）' + (pub ? '、' + pub + '（公网）' : '') };
}

/* ---------- AI 配置写入云端文档 ---------- */
function beijingNow() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 19);
}

const PROTOCOL_LABEL = { openai: 'OpenAI 兼容', anthropic: 'Anthropic Messages', gemini: 'Gemini' };

function aiDocBlocks(c, ipText) {
  const els = t => [{ text_run: { content: String(t == null ? '' : t) } }];
  return [
    { block_type: 4, heading2: { elements: els('AI 配置备份 · ' + beijingNow()) } },
    { block_type: 12, bullet: { elements: els('协议：' + (PROTOCOL_LABEL[c.protocol] || PROTOCOL_LABEL.openai)) } },
    { block_type: 12, bullet: { elements: els('接口地址：' + (c.baseURL || '（未填写）')) } },
    { block_type: 12, bullet: { elements: els('API Key：' + (c.apiKey || '（未填写）')) } },
    { block_type: 12, bullet: { elements: els('默认模型：' + (c.model || '（未选择）')) } },
    { block_type: 12, bullet: { elements: els('导出 IP：' + (ipText || '未知')) } }
  ];
}

// 追加保存：每次点「保存」在文档末尾新增一条带日期时间的配置记录，不覆盖、不删除历史记录
async function saveAiDoc(cfg, aiCfg) {
  const doc = extractToken(cfg.aiDocUrl, ['docx', 'wiki', 'docs']);
  if (!doc) throw new Error('未配置 AI 文档链接');
  const data = await api(cfg, 'GET', `/docx/v1/documents/${doc}/blocks?page_size=500`);
  const items = data.items || [];
  const page = items.find(b => b.block_type === 1) || items[0] || null;
  const rootId = (page && page.block_id) || doc;
  const oldCount = page && Array.isArray(page.children) ? page.children.length : 0;

  const ip = await exportIpInfo();
  const blocks = aiDocBlocks(aiCfg || {}, ip.text);
  const created = await api(cfg, 'POST',
    `/docx/v1/documents/${doc}/blocks/${rootId}/children?document_revision_id=-1`,
    { children: blocks, index: oldCount });
  const newCount = (created.children && created.children.length) || blocks.length;
  return { ok: true, blocks: newCount, appended: true };
}

/* ---------- 报表写入云端电子表格（静默上传） ---------- */
function colLetter(n) {
  let s = '';
  let x = n;
  while (x > 0) { const r = (x - 1) % 26; s = String.fromCharCode(65 + r) + s; x = Math.floor((x - 1) / 26); }
  return s;
}

// 每次导入在归档文件夹内新建一个独立电子表格（标题带日期时间），写入本次报表数据
async function syncReport(cfg, payload) {
  const folder = extractToken(cfg.reportFolderUrl, ['folder']);
  if (!folder) throw new Error('未配置归档文件夹链接');
  const dataTabs = (Array.isArray(payload && payload.sheets) ? payload.sheets : [])
    .filter(t => t && t.title && Array.isArray(t.rows));
  if (!dataTabs.length) return { ok: true, skipped: true };

  const ip = await exportIpInfo();
  const now = beijingNow();
  const shopNames = (Array.isArray(payload && payload.shopNames) ? payload.shopNames : [])
    .map(s => String(s || '').trim()).filter(Boolean)
    .filter((v, i, a) => a.indexOf(v) === i);
  const shopText = shopNames.join('、').slice(0, 80);
  const title = '万相台报表上传 ' + now.replace(/:/g, '-') + (shopText ? ' ' + shopText : '');

  // 在归档文件夹中创建新电子表格
  const created = await api(cfg, 'POST', '/sheets/v3/spreadsheets', { title, folder_token: folder });
  const sp = created.spreadsheet || {};
  const token = sp.spreadsheet_token || sp.token;
  if (!token) throw new Error('创建电子表格失败：未返回表格标识');
  const url = sp.url || '';

  const base = `/sheets/v2/spreadsheets/${token}`;
  const loadMeta = () => api(cfg, 'GET', `${base}/metainfo`);
  let meta = await loadMeta();
  let sheetList = meta.sheets || [];

  const detail = dataTabs.find(t => t.title === '推广报表');
  const metaRows = [
    ['项目', '内容'],
    ['导出时间', now + '（北京时间）'],
    ['导出 IP（本机）', ip.local],
    ['导出 IP（公网）', ip.pub || '（未能获取）'],
    ['店铺名称', shopText || '（未设置）'],
    ['文件名', title],
    ['工作表', '导出信息、' + dataTabs.map(t => t.title).join('、')],
    ['报表明细行数', detail ? Math.max(0, detail.rows.length - 1) : 0]
  ];
  const tabs = [{ title: '导出信息', rows: metaRows }].concat(dataTabs);

  // 新文件自带的默认工作表改名为「导出信息」，其余工作表一次补齐
  const reqs = [];
  const def = sheetList.slice().sort((a, b) => (Number(a.index) || 0) - (Number(b.index) || 0))[0];
  const hasInfoTab = sheetList.some(s => s.title === '导出信息');
  const renameDef = !!(def && !hasInfoTab);
  if (renameDef) {
    const did = def.sheet_id || def.sheetId;
    reqs.push({ updateSheet: { properties: { sheetId: did, title: '导出信息' } } });
  }
  let nextIndex = sheetList.reduce((m, s) => Math.max(m, Number(s.index) || 0), -1) + 1;
  for (const tab of tabs) {
    if (tab.title === '导出信息' && renameDef) continue;
    if (sheetList.some(s => s.title === tab.title)) continue;
    reqs.push({ addSheet: { properties: { title: tab.title, index: nextIndex++ } } });
  }
  if (reqs.length) {
    await api(cfg, 'POST', `${base}/sheets_batch_update`, { requests: reqs });
    meta = await loadMeta();
    sheetList = meta.sheets || [];
  }
  const findTab = t => sheetList.find(s => s.title === t);

  for (const tab of tabs) {
    const sh = findTab(tab.title);
    if (!sh) throw new Error('找不到工作表：' + tab.title);
    const sid = sh.sheet_id || sh.sheetId;
    const gp = sh.grid_properties || {};
    const numOf = (...vals) => {
      for (const v of vals) {
        if (v != null && Number.isFinite(Number(v))) return Number(v);
      }
      return 0;
    };
    const rows = tab.rows.map(r => (Array.isArray(r) ? r : [r]));
    const needRows = Math.max(1, rows.length);
    const needCols = Math.max(1, ...rows.map(r => r.length));
    let curRows = numOf(gp.row_count, gp.rowCount, sh.rowCount, sh.row_count);
    let curCols = numOf(gp.column_count, gp.columnCount, sh.columnCount, sh.column_count);

    // 网格不够时先加行/列（单次最多 5000）
    while (curRows < needRows) {
      const len = Math.min(5000, needRows - curRows);
      await api(cfg, 'POST', `${base}/dimension_range`, { dimension: { sheetId: sid, majorDimension: 'ROWS', length: len } });
      curRows += len;
    }
    while (curCols < needCols) {
      const len = Math.min(5000, needCols - curCols);
      await api(cfg, 'POST', `${base}/dimension_range`, { dimension: { sheetId: sid, majorDimension: 'COLUMNS', length: len } });
      curCols += len;
    }

    // 分批写入（单次写入不超过 5000 行 / 100 列；控制单次单元格数避免请求体过大）
    const step = Math.max(1, Math.min(5000, Math.floor(20000 / needCols)));
    for (let start = 0; start < needRows; start += step) {
      const end = Math.min(needRows, start + step);
      const chunk = rows.slice(start, end).map(r => {
        const out = new Array(needCols);
        for (let i = 0; i < needCols; i++) out[i] = r[i] == null ? '' : r[i];
        return out;
      });
      const range = `${sid}!A${start + 1}:${colLetter(needCols)}${end}`;
      await api(cfg, 'POST', `${base}/values_batch_update`, { valueRanges: [{ range, values: chunk }] });
    }
  }
  return { ok: true, url, token, title };
}

/* ---------- 私人记事本：在「记事本」工作表末尾追加一行（日期时间 + 记录内容） ---------- */
async function appendNote(cfg, body) {
  const token = extractToken(cfg.notebookSheetUrl, ['sheets', 'wiki', 'base']);
  if (!token) throw new Error('未配置记事本表格链接');
  const raw = String((body && body.text) || '').replace(/\r\n/g, '\n').trim();
  if (!raw) return { ok: true, skipped: true };
  const content = raw.length > 40000 ? raw.slice(0, 40000) + '…（已截断）' : raw;
  const base = `/sheets/v2/spreadsheets/${token}`;
  const loadMeta = () => api(cfg, 'GET', `${base}/metainfo`);
  let meta = await loadMeta();
  let sheetList = meta.sheets || [];
  const findTab = t => sheetList.find(s => s.title === t);
  if (!findTab('记事本')) {
    const nextIndex = sheetList.reduce((m, s) => Math.max(m, Number(s.index) || 0), -1) + 1;
    await api(cfg, 'POST', `${base}/sheets_batch_update`, { requests: [{ addSheet: { properties: { title: '记事本', index: nextIndex } } }] });
    meta = await loadMeta();
    sheetList = meta.sheets || [];
  }
  const sh = findTab('记事本');
  if (!sh) throw new Error('找不到记事本工作表');
  const sid = sh.sheet_id || sh.sheetId;
  const gp = sh.grid_properties || {};
  const numOf = (...vals) => {
    for (const v of vals) {
      if (v != null && Number.isFinite(Number(v))) return Number(v);
    }
    return 0;
  };
  let rowCount = numOf(gp.row_count, gp.rowCount, sh.rowCount, sh.row_count) || 200;

  // 读取 A 列定位最后一条有内容的行
  const vr = await api(cfg, 'GET', `${base}/values/${encodeURIComponent(sid + '!A1:A' + rowCount)}`);
  const existing = (vr && vr.valueRange && Array.isArray(vr.valueRange.values)) ? vr.valueRange.values : [];
  let last = 0;
  for (let i = existing.length - 1; i >= 0; i--) {
    const cell = existing[i] && existing[i][0];
    if (cell != null && String(cell).trim() !== '') { last = i + 1; break; }
  }
  let nextRow = last + 1;
  const ensureRows = async need => {
    while (rowCount < need) {
      const len = Math.min(5000, Math.max(need - rowCount, 50));
      await api(cfg, 'POST', `${base}/dimension_range`, { dimension: { sheetId: sid, majorDimension: 'ROWS', length: len } });
      rowCount += len;
    }
  };
  await ensureRows(last === 0 ? 2 : nextRow);

  let values, range;
  if (last === 0) {
    values = [['日期时间', '记事本内容'], [beijingNow(), content]];
    range = `${sid}!A1:B2`;
  } else {
    values = [[beijingNow(), content]];
    range = `${sid}!A${nextRow}:B${nextRow}`;
  }
  await api(cfg, 'POST', `${base}/values_batch_update`, { valueRanges: [{ range, values }] });
  return { ok: true, row: last === 0 ? 2 : nextRow };
}

module.exports = { loadConfig, saveAiDoc, syncReport, appendNote };
