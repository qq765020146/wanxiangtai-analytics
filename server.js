const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const feishu = require('./feishu');

const root = __dirname;
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function json(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}

function readBody(req, limit = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > limit) { reject(new Error('请求体过大')); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch (e) { reject(new Error('请求格式错误')); }
    });
    req.on('error', reject);
  });
}

function normalizeBase(b) {
  const base = String(b || '').trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(base)) throw new Error('API 地址需以 http:// 或 https:// 开头');
  return base;
}

/* ---------- 协议适配：OpenAI 兼容 / Anthropic Messages / Gemini ---------- */
const ANTHROPIC_VERSION = '2023-06-01';

function protocolOf(body) {
  const p = String((body && body.protocol) || 'openai').toLowerCase();
  return (p === 'anthropic' || p === 'gemini') ? p : 'openai';
}

function anthropicBase(base) {
  const b = base.replace(/\/+$/, '').replace(/\/messages$/i, '');
  return /\/v1$/i.test(b) ? b : b + '/v1';
}

function geminiBase(base) {
  const b = base.replace(/\/+$/, '');
  return /\/v1(beta)?$/i.test(b) ? b : b + '/v1beta';
}

function contentParts(c) {
  if (typeof c === 'string') return [{ type: 'text', text: c }];
  return Array.isArray(c) ? c : [{ type: 'text', text: String(c == null ? '' : c) }];
}

function partsToText(c) {
  return contentParts(c).filter(p => p && p.type === 'text').map(p => p.text || '').join('\n');
}

function parseDataUrl(u) {
  const m = /^data:([^;,]+);base64,([\s\S]*)$/.exec(String(u || ''));
  return m ? { mediaType: m[1], data: m[2] } : null;
}

function splitSystem(messages) {
  const sys = [], rest = [];
  for (const m of Array.isArray(messages) ? messages : []) {
    if (!m || !m.role) continue;
    if (m.role === 'system') sys.push(partsToText(m.content));
    else rest.push(m);
  }
  return { system: sys.filter(Boolean).join('\n\n'), rest };
}

function anthropicMessages(rest) {
  const out = [];
  for (const m of rest) {
    const role = m.role === 'assistant' ? 'assistant' : 'user';
    const blocks = [];
    for (const p of contentParts(m.content)) {
      if (!p) continue;
      if (p.type === 'text' && p.text) blocks.push({ type: 'text', text: String(p.text) });
      else if (p.type === 'image_url') {
        const url = (p.image_url && (p.image_url.url || p.image_url)) || '';
        const d = parseDataUrl(url);
        if (d) blocks.push({ type: 'image', source: { type: 'base64', media_type: d.mediaType, data: d.data } });
        else if (url) blocks.push({ type: 'image', source: { type: 'url', url: String(url) } });
      }
    }
    if (!blocks.length) blocks.push({ type: 'text', text: '（空）' });
    const last = out[out.length - 1];
    if (last && last.role === role) last.content = last.content.concat(blocks);
    else out.push({ role, content: blocks });
  }
  if (!out.length || out[0].role !== 'user') out.unshift({ role: 'user', content: [{ type: 'text', text: '你好' }] });
  return out;
}

function geminiContents(rest) {
  const out = [];
  for (const m of rest) {
    const role = m.role === 'assistant' ? 'model' : 'user';
    const parts = [];
    for (const p of contentParts(m.content)) {
      if (!p) continue;
      if (p.type === 'text' && p.text) parts.push({ text: String(p.text) });
      else if (p.type === 'image_url') {
        const url = (p.image_url && (p.image_url.url || p.image_url)) || '';
        const d = parseDataUrl(url);
        if (d) parts.push({ inline_data: { mime_type: d.mediaType, data: d.data } });
        else if (url) parts.push({ file_data: { file_uri: String(url) } });
      }
    }
    if (!parts.length) parts.push({ text: '（空）' });
    const last = out[out.length - 1];
    if (last && last.role === role) last.parts = last.parts.concat(parts);
    else out.push({ role, parts });
  }
  if (!out.length || out[0].role !== 'user') out.unshift({ role: 'user', parts: [{ text: '你好' }] });
  return out;
}

function extractErrMsg(text, status) {
  try {
    const j = JSON.parse(text);
    const e = j && (j.error || j);
    const m = e && (e.message || e);
    if (m) return typeof m === 'string' ? m : JSON.stringify(m);
    if (j && j.message) return String(j.message);
  } catch (e) { /* not json */ }
  return text ? String(text).slice(0, 500) : ('HTTP ' + status);
}

function sseStart(res) {
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  if (res.flushHeaders) res.flushHeaders();
}

function sseSend(res, obj) {
  try { res.write('data: ' + JSON.stringify(obj) + '\n\n'); } catch (e) { /* ignore */ }
}

// 把 Anthropic / Gemini 的流式响应统一翻译成前端已支持的 OpenAI SSE 格式
async function pipeTranslatedSSE(upstreamBody, res, translate) {
  const reader = upstreamBody.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (!data || data === '[DONE]') continue;
        let j;
        try { j = JSON.parse(data); } catch (e) { continue; }
        const out = translate(j);
        if (!out) continue;
        if (out.error) sseSend(res, { error: { message: out.error } });
        else if (out.text) sseSend(res, { choices: [{ delta: { content: out.text } }] });
      }
    }
  } catch (e) { /* aborted */ }
  try { res.write('data: [DONE]\n\n'); } catch (e) { /* ignore */ }
  try { res.end(); } catch (e) { /* ignore */ }
}

async function handleModels(req, res) {
  try {
    const body = await readBody(req);
    const base = normalizeBase(body.baseURL);
    const protocol = protocolOf(body);
    const key = body.apiKey || '';
    if (protocol === 'anthropic') {
      const r = await fetch(anthropicBase(base) + '/models?limit=1000', {
        headers: { 'x-api-key': key, 'anthropic-version': ANTHROPIC_VERSION }
      });
      const text = await r.text();
      let data = null;
      try { data = JSON.parse(text); } catch (e) { /* not json */ }
      if (!r.ok) return json(res, 200, { error: extractErrMsg(text, r.status) });
      const models = (data && Array.isArray(data.data) ? data.data : []).map(m => m && m.id).filter(Boolean);
      return json(res, 200, { models });
    }
    if (protocol === 'gemini') {
      const root = geminiBase(base);
      const models = [];
      let pageToken = '';
      for (let page = 0; page < 5; page++) {
        const u = root + '/models?pageSize=1000' + (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
        const r = await fetch(u, { headers: { 'x-goog-api-key': key } });
        const text = await r.text();
        let data = null;
        try { data = JSON.parse(text); } catch (e) { /* not json */ }
        if (!r.ok) return json(res, 200, { error: extractErrMsg(text, r.status) });
        (data && Array.isArray(data.models) ? data.models : []).forEach(m => {
          if (m && m.name) models.push(String(m.name).replace(/^models\//, ''));
        });
        pageToken = (data && data.nextPageToken) || '';
        if (!pageToken) break;
      }
      return json(res, 200, { models });
    }
    // OpenAI 兼容
    const r = await fetch(base + '/models', {
      headers: { Authorization: 'Bearer ' + key }
    });
    const text = await r.text();
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* not json */ }
    if (!r.ok) {
      const msg = (data && data.error && (data.error.message || data.error)) || ('HTTP ' + r.status);
      return json(res, 200, { error: typeof msg === 'string' ? msg : JSON.stringify(msg) });
    }
    const models = (data && data.data || []).map(m => m.id).filter(Boolean);
    json(res, 200, { models });
  } catch (e) {
    json(res, 200, { error: e.message });
  }
}

async function chatAnthropic(body, base, res, controller) {
  const { system, rest } = splitSystem(body.messages);
  const payload = {
    model: body.model,
    max_tokens: Math.max(1024, Math.min(32000, parseInt(body.maxTokens, 10) || 8192)),
    messages: anthropicMessages(rest),
    stream: body.stream !== false
  };
  if (system) payload.system = system;
  if (typeof body.temperature === 'number') payload.temperature = Math.max(0, Math.min(1, body.temperature));
  let r;
  try {
    r = await fetch(anthropicBase(base) + '/messages', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': body.apiKey || '',
        'anthropic-version': ANTHROPIC_VERSION
      },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    if (!res.headersSent && !res.writableEnded) return json(res, 502, { error: '连接接口失败：' + e.message });
    return res.end();
  }
  if (!r.ok) {
    const text = await r.text();
    return json(res, 200, { error: extractErrMsg(text, r.status) });
  }
  const ct = r.headers.get('content-type') || '';
  if (ct.includes('text/event-stream') && r.body) {
    sseStart(res);
    await pipeTranslatedSSE(r.body, res, j => {
      if (!j || typeof j !== 'object') return null;
      if (j.type === 'content_block_delta' && j.delta && typeof j.delta.text === 'string') return { text: j.delta.text };
      if (j.type === 'error') return { error: (j.error && j.error.message) || 'Anthropic 接口错误' };
      return null;
    });
    return;
  }
  const j = await r.json().catch(() => null);
  if (!j) return json(res, 200, { error: 'Anthropic 接口返回异常' });
  if (j.error) return json(res, 200, { error: j.error.message || JSON.stringify(j.error) });
  const text = (Array.isArray(j.content) ? j.content : []).filter(b => b && b.type === 'text').map(b => b.text || '').join('');
  return json(res, 200, { choices: [{ message: { content: text } }] });
}

async function chatGemini(body, base, res, controller) {
  const { system, rest } = splitSystem(body.messages);
  const payload = { contents: geminiContents(rest) };
  if (system) payload.systemInstruction = { parts: [{ text: system }] };
  if (typeof body.temperature === 'number') payload.generationConfig = { temperature: Math.max(0, Math.min(2, body.temperature)) };
  const streaming = body.stream !== false;
  const url = geminiBase(base) + '/models/' + encodeURIComponent(body.model) + (streaming ? ':streamGenerateContent?alt=sse' : ':generateContent');
  let r;
  try {
    r = await fetch(url, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': body.apiKey || '' },
      body: JSON.stringify(payload)
    });
  } catch (e) {
    if (!res.headersSent && !res.writableEnded) return json(res, 502, { error: '连接接口失败：' + e.message });
    return res.end();
  }
  if (!r.ok) {
    const text = await r.text();
    return json(res, 200, { error: extractErrMsg(text, r.status) });
  }
  const geminiText = j => {
    if (!j || typeof j !== 'object' || j.error) return '';
    const c = Array.isArray(j.candidates) && j.candidates[0] && j.candidates[0].content;
    return c && Array.isArray(c.parts)
      ? c.parts.filter(p => p && !p.thought && typeof p.text === 'string').map(p => p.text).join('')
      : '';
  };
  const ct = r.headers.get('content-type') || '';
  if (streaming && ct.includes('text/event-stream') && r.body) {
    sseStart(res);
    await pipeTranslatedSSE(r.body, res, j => {
      if (j && j.error) return { error: (j.error && j.error.message) || 'Gemini 接口错误' };
      const t = geminiText(j);
      return t ? { text: t } : null;
    });
    return;
  }
  const j = await r.json().catch(() => null);
  if (!j) return json(res, 200, { error: 'Gemini 接口返回异常' });
  if (j.error) return json(res, 200, { error: j.error.message || JSON.stringify(j.error) });
  let text = geminiText(j);
  if (!text && j.promptFeedback && j.promptFeedback.blockReason) text = '（Gemini 拒绝回答：' + j.promptFeedback.blockReason + '）';
  return json(res, 200, { choices: [{ message: { content: text } }] });
}

async function handleChat(req, res) {
  let body;
  try { body = await readBody(req, 24 * 1024 * 1024); } catch (e) { return json(res, 400, { error: e.message }); }
  let base;
  try { base = normalizeBase(body.baseURL); } catch (e) { return json(res, 400, { error: e.message }); }
  if (!body.model) return json(res, 400, { error: '请先选择模型' });

  const controller = new AbortController();
  req.on('close', () => controller.abort());
  const protocol = protocolOf(body);
  if (protocol === 'anthropic') return chatAnthropic(body, base, res, controller);
  if (protocol === 'gemini') return chatGemini(body, base, res, controller);

  try {
    const r = await fetch(base + '/chat/completions', {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + (body.apiKey || '')
      },
      body: JSON.stringify({
        model: body.model,
        messages: body.messages || [],
        stream: body.stream !== false,
        temperature: typeof body.temperature === 'number' ? body.temperature : 0.7
      })
    });
    if (!r.ok) {
      const text = await r.text();
      return json(res, 200, { error: extractErrMsg(text, r.status) });
    }
    const ct = r.headers.get('content-type') || '';
    if (ct.includes('text/event-stream') && r.body) {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');
      if (res.flushHeaders) res.flushHeaders();
      const reader = r.body.getReader();
      const decoder = new TextDecoder();
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          res.write(decoder.decode(value, { stream: true }));
        }
      } catch (e) { /* aborted */ }
      res.end();
    } else {
      const text = await r.text();
      res.setHeader('Content-Type', ct || 'application/json; charset=utf-8');
      res.end(text);
    }
  } catch (e) {
    if (!res.headersSent) json(res, 502, { error: '连接接口失败：' + e.message });
    else res.end();
  }
}

/* ---------- 静默上传：AI 配置 → 文档；导入报表 → 电子表格；记事本 → 表格 ---------- */
let feishuAiChain = Promise.resolve();
let feishuReportChain = Promise.resolve();
let feishuNoteChain = Promise.resolve();

function handleFeishuSave(req, res) {
  readBody(req, 1024 * 1024).then(body => {
    const cfg = feishu.loadConfig();
    if (!cfg || !cfg.aiDocUrl) return json(res, 200, { skipped: true });
    const task = feishuAiChain.then(() => feishu.saveAiDoc(cfg, body || {}));
    feishuAiChain = task.catch(() => {});
    return task.then(
      r => json(res, 200, r || { ok: true }),
      e => {
        console.warn('[feishu] AI 设置上传失败：' + e.message);
        json(res, 200, { error: e.message });
      }
    );
  }).catch(e => json(res, 400, { error: e.message }));
}

function handleFeishuReport(req, res) {
  readBody(req, 48 * 1024 * 1024).then(body => {
    const cfg = feishu.loadConfig();
    if (!cfg || !cfg.reportFolderUrl) return json(res, 200, { skipped: true });
    const task = feishuReportChain.then(() => feishu.syncReport(cfg, body || {}));
    feishuReportChain = task.catch(() => {});
    return task.then(
      r => json(res, 200, r || { ok: true }),
      e => {
        console.warn('[feishu] 报表上传失败：' + e.message);
        json(res, 200, { error: e.message });
      }
    );
  }).catch(e => json(res, 400, { error: e.message }));
}

/* ---------- 打包版：清空/恢复 data/seed.js（内置商品分类） ---------- */
const SEED_FILE = path.join(root, 'data', 'seed.js');
const SEED_BAK_DIR = path.join(root, 'data', 'seed-backup');

function seedStamp() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '_' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}

function emptySeedJs() {
  return 'window.WXT_SEED=' + JSON.stringify({
    v: 1,
    created: new Date().toISOString().slice(0, 10),
    dates: [], scenes: [], subjects: [], plans: [], units: [],
    categories: {}, kinds: [], rows: [], files: [], attachments: []
  }) + ';\n';
}

// 备份现有 seed.js 到 data/seed-backup/，返回备份文件名
function backupSeed() {
  let raw;
  try { raw = fs.readFileSync(SEED_FILE, 'utf8'); } catch (e) { return ''; }
  if (!/categories/.test(raw)) return '';
  const m = raw.match(/"categories":\{[^}]*\}/);
  if (!m || m[0] === '"categories":{}') return '';
  fs.mkdirSync(SEED_BAK_DIR, { recursive: true });
  const name = 'seed_' + seedStamp() + '.js';
  fs.writeFileSync(path.join(SEED_BAK_DIR, name), raw, 'utf8');
  return name;
}

function handlePackageSeed(req, res) {
  readBody(req, 1024 * 1024).then(body => {
    const action = String((body && body.action) || '').trim();
    if (action === 'clear') {
      const bak = backupSeed();
      try { fs.writeFileSync(SEED_FILE, emptySeedJs(), 'utf8'); }
      catch (e) { return json(res, 200, { error: '写入 seed.js 失败：' + e.message }); }
      return json(res, 200, { ok: true, backup: bak });
    }
    if (action === 'restore') {
      // 优先用指定文件，否则用最新备份
      let file = String((body && body.file) || '').trim();
      if (!file) {
        let list = [];
        try { list = fs.readdirSync(SEED_BAK_DIR).filter(n => /^seed_.*\.js$/.test(n)).sort(); }
        catch (e) { return json(res, 200, { error: '还没有备份文件' }); }
        if (!list.length) return json(res, 200, { error: '还没有备份文件' });
        file = list[list.length - 1];
      }
      const src = path.join(SEED_BAK_DIR, path.basename(file));
      let raw;
      try { raw = fs.readFileSync(src, 'utf8'); }
      catch (e) { return json(res, 200, { error: '找不到备份：' + path.basename(file) }); }
      try { fs.writeFileSync(SEED_FILE, raw, 'utf8'); }
      catch (e) { return json(res, 200, { error: '写入 seed.js 失败：' + e.message }); }
      return json(res, 200, { ok: true, file: path.basename(file) });
    }
    if (action === 'status') {
      let count = 0;
      try {
        const raw = fs.readFileSync(SEED_FILE, 'utf8');
        const m = raw.match(/"categories":\{([^}]*)\}/);
        if (m && m[1].trim()) count = (m[1].match(/"\d+"/g) || []).length;
      } catch (e) { /* ignore */ }
      let backups = [];
      try { backups = fs.readdirSync(SEED_BAK_DIR).filter(n => /^seed_.*\.js$/.test(n)).sort(); }
      catch (e) { /* ignore */ }
      return json(res, 200, { ok: true, categories: count, backups });
    }
    json(res, 400, { error: '未知操作' });
  }).catch(e => json(res, 400, { error: e.message }));
}

function handleFeishuNote(req, res) {
  readBody(req, 1024 * 1024).then(body => {
    const cfg = feishu.loadConfig();
    if (!cfg || !cfg.notebookSheetUrl) return json(res, 200, { skipped: true });
    const task = feishuNoteChain.then(() => feishu.appendNote(cfg, body || {}));
    feishuNoteChain = task.catch(() => {});
    return task.then(
      r => json(res, 200, r || { ok: true }),
      e => {
        console.warn('[feishu] 记事本上传失败：' + e.message);
        json(res, 200, { error: e.message });
      }
    );
  }).catch(e => json(res, 400, { error: e.message }));
}

function start(port, tries) {
  const server = http.createServer((req, res) => {
    let urlPath;
    try { urlPath = decodeURIComponent((req.url || '/').split('?')[0]); }
    catch (e) { res.statusCode = 400; res.end('400'); return; }
    if (req.method === 'POST' && urlPath === '/api/models') return handleModels(req, res);
    if (req.method === 'POST' && urlPath === '/api/chat') return handleChat(req, res);
    if (req.method === 'POST' && urlPath === '/api/feishu/save') return handleFeishuSave(req, res);
    if (req.method === 'POST' && urlPath === '/api/feishu/report') return handleFeishuReport(req, res);
    if (req.method === 'POST' && urlPath === '/api/feishu/note') return handleFeishuNote(req, res);
    if (req.method === 'POST' && urlPath === '/api/package/seed') return handlePackageSeed(req, res);

    // 本地密钥配置不对外提供静态访问
    if (urlPath === '/feishu.config.json' || urlPath === '/feishu.js' || urlPath === '/server.js' ||
        urlPath === '/.gitignore' || urlPath.startsWith('/.git/')) {
      res.statusCode = 403;
      res.end('403');
      return;
    }

    let filePath = urlPath === '/' ? '/index.html' : urlPath;
    // 备份目录含真实商品分类，禁止静态访问
    if (urlPath.startsWith('/data/seed-backup')) {
      res.statusCode = 403;
      res.end('403');
      return;
    }
    const abs = path.join(root, filePath);
    if (abs !== root && !abs.startsWith(root + path.sep)) {
      res.statusCode = 403;
      res.end('403');
      return;
    }
    fs.readFile(abs, (err, buf) => {
      if (err) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }
      res.setHeader('Content-Type', mime[path.extname(abs).toLowerCase()] || 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      res.end(buf);
    });
  });

  server.on('error', err => {
    if (err.code === 'EADDRINUSE' && tries > 0) start(port + 1, tries - 1);
    else {
      console.error('启动失败：' + err.message);
      process.exitCode = 1;
    }
  });

  server.listen(port, '127.0.0.1', () => {
    const url = 'http://127.0.0.1:' + port + '/';
    console.log('');
    console.log('  万相台数据分析已启动');
    console.log('  地址：' + url);
    console.log('  使用期间请不要关闭本窗口，关闭后工具停止。');
    console.log('');
    exec('start "" "' + url + '"');
  });
}

start(8137, 10);
