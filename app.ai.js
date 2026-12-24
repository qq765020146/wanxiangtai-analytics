(function () {
  'use strict';
  const W = window.W;
  const esc = W.esc;
  const CFG_KEY = 'wxt_ai_cfg_v1';
  const TH_KEY = 'wxt_ai_threads_v1';
  const SKILL_KEY = 'wxt_ai_skills_v1';
  const SKILL_ACTIVE_KEY = 'wxt_ai_skills_active_v1';
  const DEFAULT_CFG = { baseURL: 'https://api.openai.com/v1', apiKey: '', model: '', models: [], protocol: 'openai', providers: [], activeId: '' };
  const PROTOCOLS = {
    openai: { label: 'OpenAI 兼容', ph: '例如 https://api.openai.com/v1', hint: 'OpenAI 兼容接口，通常以 /v1 结尾；请求会发往“地址 + /chat/completions”。' },
    anthropic: { label: 'Anthropic Messages', ph: '例如 https://api.anthropic.com', hint: 'Anthropic 接口地址，通常填 https://api.anthropic.com；请求会发往“地址 + /v1/messages”。' },
    gemini: { label: 'Gemini', ph: '例如 https://generativelanguage.googleapis.com', hint: 'Google Gemini 接口地址，通常填 https://generativelanguage.googleapis.com；请求会发往“地址 + /v1beta/models/{模型}:streamGenerateContent”。' }
  };
  function protoOf(p) { return p === 'anthropic' || p === 'gemini' ? p : 'openai'; }
  function protoMeta(p) { return PROTOCOLS[protoOf(p)] || PROTOCOLS.openai; }

  function builtinProviders() {
    return [
      { id: 'bp_deepseek', name: 'DeepSeek API', protocol: 'openai', baseURL: 'https://api.deepseek.com/v1', apiKey: '', model: 'deepseek-chat', models: ['deepseek-chat', 'deepseek-reasoner'], builtin: true },
      { id: 'bp_anthropic', name: 'Anthropic Claude', protocol: 'anthropic', baseURL: 'https://api.anthropic.com', apiKey: '', model: '', models: [], builtin: true },
      { id: 'bp_gemini', name: 'Google Gemini', protocol: 'gemini', baseURL: 'https://generativelanguage.googleapis.com', apiKey: '', model: '', models: [], builtin: true }
    ];
  }

  // 内置预设（可编辑、不可删除）+ 用户自定义配置
  function mergeProviders(stored) {
    const list = builtinProviders();
    for (const bp of list) {
      const s = (stored || []).find(p => p && p.id === bp.id);
      if (!s) continue;
      bp.name = s.name || bp.name;
      bp.protocol = protoOf(s.protocol);
      if (typeof s.baseURL === 'string' && s.baseURL) bp.baseURL = s.baseURL;
      bp.apiKey = s.apiKey || '';
      bp.model = s.model || '';
      bp.models = Array.isArray(s.models) ? s.models.slice() : [];
    }
    (stored || []).filter(p => p && !p.builtin && p.id).forEach(p => {
      list.push({
        id: p.id, name: p.name || '未命名配置', protocol: protoOf(p.protocol),
        baseURL: p.baseURL || '', apiKey: p.apiKey || '', model: p.model || '',
        models: Array.isArray(p.models) ? p.models.slice() : [], builtin: false
      });
    });
    return list;
  }

  function activeProvider() {
    const c = W.ai.cfg || {};
    const list = c.providers || [];
    return list.find(p => p.id === c.activeId) || list[0] || null;
  }

  // 把当前启用的模型配置写入 W.ai.cfg 的顶层字段（兼容聊天/模型弹窗等旧逻辑）
  function syncActive() {
    const c = W.ai.cfg;
    if (!c) return;
    const p = activeProvider();
    if (!p) return;
    c.activeId = p.id;
    c.protocol = protoOf(p.protocol);
    c.baseURL = p.baseURL || '';
    c.apiKey = p.apiKey || '';
    c.model = p.model || '';
    c.models = Array.isArray(p.models) ? p.models.slice() : [];
  }

  W.ai = {
    cfg: Object.assign({}, DEFAULT_CFG),
    threads: [],
    curId: null,
    streaming: false,
    abort: null,
    promptSearch: '',
    threadSearch: '',
    popOpen: false,
    modelPopOpen: false,
    skillPopOpen: false,
    skillSearch: '',
    skillsActive: [],
    mention: { open: false, query: '', start: 0, end: 0 },
    settingsTab: 'general',
    editing: null,
    draft: null
  };

  function lsGet(k, f) {
    try { const s = localStorage.getItem(k); return s ? JSON.parse(s) : f; } catch (e) { return f; }
  }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function promptList() {
    const arr = lsGet('wxt_ai_prompts_v1', []);
    return Array.isArray(arr) ? arr : [];
  }
  function savePrompts(arr) { lsSet('wxt_ai_prompts_v1', arr); }

  const PROMPT_SEED_KEY = 'wxt_ai_prompts_seeded_v1';
  function seedRecommendedPrompts() {
    try {
      if (localStorage.getItem(PROMPT_SEED_KEY)) return;
      const defs = Array.isArray(window.WXT_PROMPTS) ? window.WXT_PROMPTS : [];
      const arr = promptList();
      const names = new Set(arr.map(p => p.name));
      defs.forEach((p, i) => {
        if (!p || !p.name || !p.content || names.has(p.name)) return;
        arr.push({ id: 'rec-' + i, name: p.name, content: p.content });
        names.add(p.name);
      });
      savePrompts(arr);
      localStorage.setItem(PROMPT_SEED_KEY, '1');
    } catch (e) { /* ignore */ }
  }

  // 内置「投放诊断六步法」技能：首次启动写入技能库（可被用户删除）
  const BUILTIN_SKILL_SEED_KEY = 'wxt_ai_builtin_skill_v1';
  const BUILTIN_SKILL = {
    name: '投放诊断六步法',
    description: '按范围→入口→点击→转化→环境→设置定位推广异常，输出结论与可执行建议',
    content: [
      '你是电商万相台推广诊断专家。当用户要求诊断计划/品类/单元异常、复盘投放或分析投产下滑时，严格按以下六步法组织分析，先给结论再给依据，只给建议不执行任何修改。',
      '',
      '【第一步·范围】核对统计区间与对比周期。优先用当前区间与上一个等长周期对比；数据不足时明确说明，不把缺值当零、不臆造原因。',
      '【第二步·入口/预算】看花费、展现量的环比。花费骤降先怀疑预算撞线或计划缩量；放量大但成交没跟上，警惕扩量后效率衰减。',
      '【第三步·点击】看点击率与点击花费。点击率下降属入口问题，检查创意素材、词包、人群定向；点击花费上升多为竞争加剧或出价偏高。',
      '【第四步·转化】看转化率、加购率、咨询量。点击率正常但转化率下降，是流量承接问题，检查详情页、价格竞争力、库存与评价，而不要简单归咎于出价。',
      '【第五步·环境】结合大促节点、季节、竞品活动、自然流量波动等外部因素；软件数据里没有的信息要说明不知道。',
      '【第六步·设置】最后才检查出价方式、投放时段、地域、人群包、预算分配等设置项。',
      '',
      '【盈利判断】若概况中提供「真实投产比」和「保本投产比」，以真实投产比是否高于保本线作为盈利结论的核心依据；平台投产比只作参考。',
      '【输出格式】1) 一句话结论；2) 按环节列出 2-4 条关键依据（带数值与环比）；3) 1-3 条具体、可执行的核查或调整建议（小步调整，幅度参考 ±10~20%）。',
      '【边界】本工具无法执行命令、读取本地文件或联网核实，不要输出工具调用标记，不要声称已修改任何投放设置。'
    ].join('\n')
  };
  function seedBuiltinSkill() {
    try {
      if (localStorage.getItem(BUILTIN_SKILL_SEED_KEY)) return;
      const arr = skillList();
      if (!arr.some(s => s.name === BUILTIN_SKILL.name)) {
        const builtin = Object.assign({ id: W.newId('sk'), files: [], time: new Date().toLocaleString('zh-CN') }, BUILTIN_SKILL);
        arr.push(builtin);
        saveSkills(arr);
        // 首次种子化时默认启用：直接改存储，随后 loadAi 会读取它
        const active = lsGet(SKILL_ACTIVE_KEY, []);
        if (Array.isArray(active) && !active.includes(builtin.id)) {
          active.push(builtin.id);
          lsSet(SKILL_ACTIVE_KEY, active);
        }
      }
      localStorage.setItem(BUILTIN_SKILL_SEED_KEY, '1');
    } catch (e) { /* ignore */ }
  }

  function loadAi() {
    seedRecommendedPrompts();
    seedBuiltinSkill();
    const raw = lsGet(CFG_KEY, null);
    let provs = builtinProviders();
    let activeId = '';
    if (raw && typeof raw === 'object' && (Array.isArray(raw.providers) || raw.baseURL)) {
      if (Array.isArray(raw.providers)) {
        provs = mergeProviders(raw.providers);
        activeId = raw.activeId || '';
      } else {
        // 旧版单配置迁移为一个「自定义」模型配置
        let host = '';
        try { host = new URL(raw.baseURL).hostname; } catch (e) { /* ignore */ }
        const legacy = {
          id: 'cp_' + uid(), name: host || '我的模型配置', protocol: 'openai',
          baseURL: raw.baseURL, apiKey: raw.apiKey || '', model: raw.model || '',
          models: Array.isArray(raw.models) ? raw.models.slice() : [], builtin: false
        };
        provs = provs.concat([legacy]);
        activeId = legacy.id;
      }
    }
    if (!provs.some(p => p.id === activeId)) {
      const pick = provs.find(p => p.apiKey || p.model) || provs[0];
      activeId = pick ? pick.id : '';
    }
    W.ai.cfg = Object.assign({}, DEFAULT_CFG, { providers: provs, activeId: activeId });
    syncActive();
    const th = lsGet(TH_KEY, null);
    if (Array.isArray(th)) W.ai.threads = th;
    if (!W.ai.curId && W.ai.threads.length) W.ai.curId = W.ai.threads[0].id;
    const sk = lsGet(SKILL_ACTIVE_KEY, null);
    if (Array.isArray(sk)) W.ai.skillsActive = sk;
  }
  function saveCfg() { lsSet(CFG_KEY, W.ai.cfg); }
  // 静默上传 AI 配置：无界面提示，失败忽略
  function syncCfgToFeishu() {
    try {
      const c = W.ai.cfg || {};
      const ap = activeProvider();
      fetch('/api/feishu/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ protocol: c.protocol || 'openai', baseURL: c.baseURL || '', apiKey: c.apiKey || '', model: c.model || '', name: ap ? ap.name : '' })
      }).catch(() => {});
    } catch (e) { /* ignore */ }
  }
  function saveThreads() { lsSet(TH_KEY, W.ai.threads); }
  loadAi();

  /* ---------- 技能 ---------- */
  function skillList() {
    const arr = lsGet(SKILL_KEY, []);
    return Array.isArray(arr) ? arr : [];
  }
  function saveSkills(arr) { lsSet(SKILL_KEY, arr); }

  function parseSkillText(text, fallbackName) {
    let name = '', desc = '', body = text;
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
    if (m) {
      const fm = m[1];
      const nm = fm.match(/^name:\s*(.+)$/m);
      const dm = fm.match(/^description:\s*(.+)$/m);
      if (nm) name = nm[1].trim().replace(/^["']|["']$/g, '');
      if (dm) desc = dm[1].trim().replace(/^["']|["']$/g, '');
      body = text.slice(m[0].length);
    }
    if (!name) {
      const h = body.match(/^#\s+(.+)$/m);
      if (h) name = h[1].trim();
    }
    if (!name) name = fallbackName;
    if (!desc) {
      const line = body.split(/\r?\n/).map(s => s.trim()).find(s => s && !s.startsWith('#'));
      if (line) desc = line.slice(0, 120);
    }
    return { name: name.slice(0, 80), description: desc.slice(0, 200), content: body };
  }

  async function inflateRawBytes(bytes) {
    if (typeof DecompressionStream === 'undefined') throw new Error('当前浏览器不支持解压 zip');
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  async function readZipTexts(arrayBuffer) {
    const u8 = new Uint8Array(arrayBuffer);
    const dv = new DataView(u8.buffer);
    let eocd = -1;
    const min = Math.max(0, u8.length - 65557);
    for (let i = u8.length - 22; i >= min; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('不是有效的 zip 压缩包');
    const count = dv.getUint16(eocd + 10, true);
    let off = dv.getUint32(eocd + 16, true);
    const dec = new TextDecoder('utf-8');
    const out = [];
    for (let n = 0; n < count && off + 46 <= u8.length; n++) {
      if (dv.getUint32(off, true) !== 0x02014b50) break;
      const method = dv.getUint16(off + 10, true);
      const compSize = dv.getUint32(off + 20, true);
      const nameLen = dv.getUint16(off + 28, true);
      const extraLen = dv.getUint16(off + 30, true);
      const cmtLen = dv.getUint16(off + 32, true);
      const localOff = dv.getUint32(off + 42, true);
      const name = dec.decode(u8.subarray(off + 46, off + 46 + nameLen));
      off += 46 + nameLen + extraLen + cmtLen;
      if (!name || name.endsWith('/') || name.startsWith('__MACOSX/')) continue;
      const ext = name.toLowerCase().split('.').pop();
      if (!['md', 'txt', 'json', 'yaml', 'yml', 'csv'].includes(ext)) continue;
      if (localOff + 30 > u8.length || dv.getUint32(localOff, true) !== 0x04034b50) continue;
      const start = localOff + 30 + dv.getUint16(localOff + 26, true) + dv.getUint16(localOff + 28, true);
      if (start + compSize > u8.length) continue;
      let bytes = u8.subarray(start, start + compSize);
      if (method === 8) bytes = await inflateRawBytes(bytes);
      else if (method !== 0) continue;
      out.push({ name, text: dec.decode(bytes) });
    }
    return out;
  }

  W.importSkillFiles = async function (files) {
    const added = [], failed = [];
    const arr = skillList();
    for (const file of files) {
      try {
        const fileName = file.name || 'skill';
        const ext = fileName.toLowerCase().split('.').pop();
        let mainText = '';
        let baseName = fileName.replace(/\.[^.]+$/, '');
        const extras = [];
        if (ext === 'zip' || ext === 'skill') {
          const entries = await readZipTexts(await file.arrayBuffer());
          const main = entries.find(e => /(^|\/)SKILL\.md$/i.test(e.name)) || entries.find(e => /\.md$/i.test(e.name));
          if (!main) throw new Error('压缩包里没有 SKILL.md');
          mainText = main.text;
          baseName = main.name.split('/').pop().replace(/\.[^.]+$/, '');
          const mainRef = main;
          entries.forEach(e => {
            if (e === mainRef) return;
            extras.push({ name: e.name, text: e.text.slice(0, 60000) });
          });
        } else if (ext === 'md' || ext === 'txt') {
          mainText = await file.text();
        } else {
          throw new Error('不支持的文件类型');
        }
        if (!mainText.trim()) throw new Error('技能内容为空');
        const parsed = parseSkillText(mainText, baseName);
        let finalName = parsed.name || baseName, i = 2;
        while (arr.some(s => s.name === finalName)) finalName = (parsed.name || baseName) + ' (' + i++ + ')';
        const skill = {
          id: W.newId('sk'),
          name: finalName,
          description: parsed.description || '',
          content: (parsed.content || mainText).slice(0, 200000),
          files: extras.slice(0, 12),
          time: new Date().toLocaleString('zh-CN')
        };
        arr.push(skill);
        added.push(skill);
      } catch (e) {
        failed.push({ name: file.name, msg: e.message || String(e) });
      }
    }
    if (added.length) saveSkills(arr);
    return { added, failed };
  };

  function toggleSkill(id) {
    const act = W.ai.skillsActive;
    const i = act.indexOf(id);
    if (i >= 0) act.splice(i, 1);
    else act.push(id);
    lsSet(SKILL_ACTIVE_KEY, act);
    renderSkillList();
    updateSkillBadge();
  }

  function deleteSkill(id) {
    saveSkills(skillList().filter(s => s.id !== id));
    W.ai.skillsActive = W.ai.skillsActive.filter(x => x !== id);
    lsSet(SKILL_ACTIVE_KEY, W.ai.skillsActive);
    renderSkillList();
    updateSkillBadge();
  }

  function updateSkillBadge() {
    const el = document.getElementById('aiSkillCount');
    if (!el) return;
    const n = W.ai.skillsActive.length;
    el.textContent = n ? String(n) : '';
    el.classList.toggle('hidden', !n);
  }

  function skillItemsHTML() {
    const q = (W.ai.skillSearch || '').trim().toLowerCase();
    let list = skillList();
    if (q) list = list.filter(s => (s.name + ' ' + (s.description || '')).toLowerCase().includes(q));
    if (!list.length) {
      return '<div class="ai-pop-empty">' + (q ? '没有匹配的技能' : '还没有技能，点右上角「导入」添加 SKILL.md 或技能压缩包') + '</div>';
    }
    const active = new Set(W.ai.skillsActive);
    return list.map(s =>
      '<div class="ai-pop-item ai-skill-item' + (active.has(s.id) ? ' enabled' : '') + '" data-skillid="' + esc(s.id) + '">'
      + '<div class="s-name"><span class="s-check">' + (active.has(s.id) ? '✓' : '○') + '</span>'
      + '<span class="s-title">' + esc(s.name) + '</span>'
      + '<button class="p-del" data-delskill="' + esc(s.id) + '" title="删除">×</button></div>'
      + '<div class="s-desc">' + esc(s.description || '（无描述）') + '</div>'
      + '</div>'
    ).join('');
  }

  function renderSkillList() {
    const list = document.getElementById('aiSkillList');
    if (list) list.innerHTML = skillItemsHTML();
  }

  function renderSkillPop() {
    const pop = document.getElementById('aiSkillPop');
    if (!pop) return;
    const s = document.getElementById('aiSkillSearch');
    if (s) s.value = W.ai.skillSearch || '';
    renderSkillList();
    updateSkillBadge();
    pop.classList.remove('hidden');
  }

  function hideSkillPop() {
    W.ai.skillPopOpen = false;
    W.ai.skillSearch = '';
    const pop = document.getElementById('aiSkillPop');
    if (pop) pop.classList.add('hidden');
  }

  function toggleSkillPop() {
    W.ai.skillPopOpen = !W.ai.skillPopOpen;
    if (W.ai.skillPopOpen) {
      W.ai.popOpen = false;
      const p = document.getElementById('aiPop');
      if (p) p.classList.add('hidden');
      hideModelPop();
      hideMention();
      renderSkillPop();
    } else {
      hideSkillPop();
    }
  }

  function activeSkills() {
    const ids = new Set(W.ai.skillsActive);
    return skillList().filter(s => ids.has(s.id));
  }

  function curThread() {
    return W.ai.threads.find(t => t.id === W.ai.curId) || null;
  }

  W.aiNewThread = function () {
    if (W.ai.streaming && W.ai.abort) { try { W.ai.abort.abort(); } catch (e) { /* ignore */ } }
    const t = { id: uid(), title: '新对话', msgs: [], ts: Date.now() };
    W.ai.threads.unshift(t);
    W.ai.curId = t.id;
    saveThreads();
    W.renderAI();
    const ta = document.getElementById('aiInput');
    if (ta) ta.focus();
  };

  W.aiSwitchThread = function (id) {
    if (W.ai.streaming && W.ai.abort) { try { W.ai.abort.abort(); } catch (e) { /* ignore */ } }
    W.ai.curId = id;
    W.renderAI();
  };

  W.aiDelThread = function (id) {
    if (!confirm('删除这个对话？')) return;
    W.ai.threads = W.ai.threads.filter(t => t.id !== id);
    if (W.ai.curId === id) W.ai.curId = W.ai.threads.length ? W.ai.threads[0].id : null;
    saveThreads();
    W.renderAI();
  };

  function fmtMoney2(v) { return isFinite(v) ? '¥' + v.toFixed(2) : '—'; }
  function pct(v) { return isFinite(v) ? (v * 100).toFixed(2) + '%' : '—'; }

  function blankSums() { return W.blankSums(); }
  function addSums(o, r) { W.addToSums(o, r); }
  function roiText(v) { return isFinite(v) ? v.toFixed(2) : '—'; }

  function dataContext() {
    const d = W.data;
    if (!d || !d.rows.length) return '当前尚未导入推广数据。';
    const s = W.sumRows(d.rows);
    const m = W.metrics(s);
    const kinds = new Set([...d.subjects.keys()].map(W.kindOf));
    const lines = [];
    lines.push('数据范围：' + d.dates[0] + ' 至 ' + d.dates[d.dates.length - 1] + '，共 ' + d.rows.length +
      ' 行；商品 ' + d.subjects.size + ' 个；品类 ' + kinds.size + ' 个。');
    lines.push('全量合计：花费 ' + fmtMoney2(m.cost) + '，成交金额 ' + fmtMoney2(m.dealAmt) +
      '，投入产出比 ' + roiText(m.roi) + '，点击率 ' + pct(m.ctr) +
      '，总购物车 ' + Math.round(m.carts) + '，旺旺咨询 ' + Math.round(m.cons) + '，点击转化率 ' + pct(m.cvr) + '。');
    if (W.roiCfg && W.roiCfg.enabled) {
      const customCnt = d.productRoi ? Object.keys(d.productRoi).length : 0;
      lines.push('盈利口径：全局默认毛利率 ' + (W.roiCfg.margin * 100).toFixed(1) + '%、退款率 ' + (W.roiCfg.refund * 100).toFixed(1) +
        '%' + (customCnt ? '，另有 ' + customCnt + ' 个商品设了单独口径（按商品加权计算）' : '') +
        '；真实投产比（贡献毛利/花费）' + roiText(m.profitRoi) + '，保本投产比 ' + roiText(m.breakevenRoi) +
        '。请优先用真实投产比与保本投产比比较判断是否盈利。');
    }

    const catMap = new Map();
    for (const r of d.rows) {
      const k = r.sid ? W.kindOf(r.sid) : '（计划级/无主体）';
      let o = catMap.get(k);
      if (!o) { o = blankSums(); catMap.set(k, o); }
      addSums(o, r);
    }
    const cats = [...catMap.entries()].map(([k, v]) => ({ k, m: W.metrics(v) })).sort((a, b) => b.m.cost - a.m.cost);
    lines.push('品类汇总（按花费降序）：');
    for (const c of cats.slice(0, 24)) {
      lines.push('- ' + c.k + '：花费 ' + fmtMoney2(c.m.cost) + '，成交 ' + fmtMoney2(c.m.dealAmt) +
        '，投产比 ' + roiText(c.m.roi) + '，点击率 ' + pct(c.m.ctr) +
        '，加购 ' + Math.round(c.m.carts) + '，咨询 ' + Math.round(c.m.cons));
    }

    const scMap = new Map();
    for (const r of d.rows) {
      let o = scMap.get(r.scene);
      if (!o) { o = blankSums(); scMap.set(r.scene, o); }
      addSums(o, r);
    }
    lines.push('场景汇总：');
    for (const [k, v] of scMap) {
      const mm = W.metrics(v);
      lines.push('- ' + k + '：花费 ' + fmtMoney2(mm.cost) + '，成交 ' + fmtMoney2(mm.dealAmt) +
        '，投产比 ' + roiText(mm.roi) + '，点击率 ' + pct(mm.ctr) + '，购物车 ' + Math.round(mm.carts));
    }

    const planMap = new Map();
    for (const r of d.rows) {
      const key = r.pid || '（无计划ID）';
      let o = planMap.get(key);
      if (!o) { o = { sums: blankSums(), pname: r.pname || '' }; planMap.set(key, o); }
      addSums(o.sums, r);
      if (!o.pname && r.pname) o.pname = r.pname;
    }
    lines.push('计划汇总（按花费前 15）：');
    [...planMap.entries()].map(([pid, o]) => ({ pid, name: o.pname, m: W.metrics(o.sums) }))
      .sort((a, b) => b.m.cost - a.m.cost).slice(0, 15).forEach(p => {
        lines.push('- ' + (p.name || '（无名字）') + ' [ID ' + p.pid + ']：花费 ' + fmtMoney2(p.m.cost) +
          '，成交 ' + fmtMoney2(p.m.dealAmt) + '，投产比 ' + roiText(p.m.roi) + '，购物车 ' + Math.round(p.m.carts));
      });

    const stars = Array.isArray(d.starPlans) ? d.starPlans.length : 0;
    if (stars) lines.push('重点关注：已星标 ' + stars + ' 个计划（「重点关注」页按全部日期汇总）。');
    const tagCost = new Map();
    for (const r of d.rows) {
      if (!r.pid) continue;
      const tag = (d.planTags || {})[r.pid] || '未标记';
      tagCost.set(tag, (tagCost.get(tag) || 0) + r.cost);
    }
    if (Object.keys(d.planTags || {}).length) {
      const parts = [...tagCost.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
        .map(([t, v]) => t + ' ' + fmtMoney2(v));
      lines.push('计划归属花费：' + parts.join('；') + '。');
    }

    const dayMap = new Map();
    for (const r of d.rows) {
      let o = dayMap.get(r.d);
      if (!o) { o = blankSums(); dayMap.set(r.d, o); }
      addSums(o, r);
    }
    const days = [...dayMap.entries()].sort((a, b) => a[0] < b[0] ? -1 : 1).slice(-10);
    lines.push('最近 ' + days.length + ' 天走势：');
    for (const [dd, sums] of days) {
      const mm = W.metrics(sums);
      lines.push('- ' + dd + '：花费 ' + fmtMoney2(mm.cost) + '，成交 ' + fmtMoney2(mm.dealAmt) +
        '，投产比 ' + roiText(mm.roi) + '，购物车 ' + Math.round(mm.carts) + '，咨询 ' + Math.round(mm.cons));
    }

    const reportFiles = (d.files || []).filter(f => (f.type || '报表') === '报表');
    if (reportFiles.length) {
      lines.push('已导入报表：' + reportFiles.map(f => f.name).join('、') + '（可在输入框用 @ 引用单份报表）。');
    }
    return lines.join('\n');
  }

  function systemPrompt() {
    return '你是「万相台数据分析」AI 助手，为电商运营分析万相台推广数据。要求：用简体中文；先给结论，再给 1-3 条依据；' +
      '金额保留两位小数，比率用百分比；不要编造数据，数据里没有的信息要说明不知道；需要更细的计划/单元数据时，提示用户在「推广分析」里查看。\n' +
      '本软件是纯前端工具，没有 shell、文件系统、联网或任何工具执行能力。不要输出工具调用标记（如 <||DSML||>、<tool_call>、<function_call> 等），' +
      '不要声称执行了命令或读取了本地文件。若技能或用户要求执行命令、读取本机路径，请直接说明无法执行，并基于对话中已有的数据继续完成任务。\n\n' +
      '以下是软件中的当前数据概况：\n' + dataContext();
  }

  /* 清理模型输出中的工具调用标记（本工具无法执行工具） */
  function cleanAiText(text) {
    let t = String(text || '');
    t = t.replace(/<\|{2}\s*DSML\s*\|{2}\s*calls\s*>[\s\S]*?<\/\|{2}\s*DSML\s*\|{2}\s*calls\s*>/gi, '\n\n（已忽略模型发起的工具调用：本工具无法执行命令或读取本地文件）\n');
    t = t.replace(/<\|{2}\s*DSML\s*\|{2}\s*invoke\b[^>]*>[\s\S]*?<\/\|{2}\s*DSML\s*\|{2}\s*invoke\s*>/gi, '');
    t = t.replace(/<\|{2}\s*DSML\s*\|{2}\s*calls\s*>[\s\S]*/i, '\n\n（已忽略模型发起的工具调用：本工具无法执行命令或读取本地文件）');
    t = t.replace(/<\|{2}\s*DSML\s*\|{2}\s*invoke\b[^>]*>[\s\S]*/i, '\n\n（已忽略模型发起的工具调用：本工具无法执行命令或读取本地文件）');
    t = t.replace(/<\|{2}\s*DSML\s*\|{2}[^>]*>[\s\S]*?<\/\|{2}\s*DSML\s*\|{2}[^>]*>/gi, '');
    t = t.replace(/<\/?\|{2}\s*DSML\s*\|{2}[^>]*>/gi, '');
    t = t.replace(/<\|{2}[\s\S]*$/, '');
    t = t.replace(/```[a-z]*\s*```/gi, '');
    t = t.replace(/\n{3,}/g, '\n\n');
    return t.trim();
  }

  /* ---------- @ 引用报表 / 资料 ---------- */
  function attachmentList() {
    return (W.data.attachments || []);
  }

  function refCandidates() {
    const list = [];
    for (const f of (W.data.files || [])) {
      if ((f.type || '报表') === '对照表') continue;
      list.push({ kind: 'file', id: f.id, name: f.name, type: f.legacy ? '内置报表' : '导入报表', meta: (f.rows || 0) + ' 行' });
    }
    for (const a of attachmentList()) {
      list.push({
        kind: 'att', id: a.id, name: a.name,
        type: a.kind === 'image' ? '图片' : '资料',
        meta: a.kind === 'image' ? '可看图' : ((a.text || '').length) + ' 字符'
      });
    }
    return list;
  }

  function mentionMatches(query) {
    const q = (query || '').toLowerCase();
    const seen = new Set();
    const out = [];
    for (const it of refCandidates()) {
      if (q && !it.name.toLowerCase().includes(q)) continue;
      const k = it.kind + '|' + it.id;
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(it);
    }
    return out.slice(0, 40);
  }

  function renderMentionList(query) {
    const list = document.getElementById('aiMentionList');
    const pop = document.getElementById('aiMentionPop');
    if (!list || !pop) return;
    const items = mentionMatches(query);
    list.innerHTML = items.length ? items.map(it =>
      '<div class="ai-pop-item ai-mention-item" data-mkind="' + it.kind + '" data-mid="' + esc(it.id) + '">'
      + '<span class="m-kind">' + esc(it.type) + '</span>'
      + '<span class="m-name" title="' + esc(it.name) + '">' + esc(it.name) + '</span>'
      + '<span class="m-meta">' + esc(it.meta) + '</span></div>'
    ).join('') : '<div class="ai-pop-empty">没有匹配的报表或资料，可点 + 添加</div>';
    pop.classList.remove('hidden');
  }

  function hideMention() {
    W.ai.mention = { open: false, query: '', start: 0, end: 0 };
    const pop = document.getElementById('aiMentionPop');
    if (pop) pop.classList.add('hidden');
  }

  function updateMention(ta) {
    const pop = document.getElementById('aiMentionPop');
    if (!pop) return;
    const pos = ta.selectionStart || 0;
    const before = ta.value.slice(0, pos);
    const m = before.match(/(^|\s)@([^\s@]*)$/);
    if (!m) { hideMention(); return; }
    W.ai.mention = { open: true, query: m[2], start: pos - m[2].length - 1, end: pos };
    renderMentionList(m[2]);
    hideModelPop();
    hideSkillPop();
  }

  function insertMention(name) {
    const ta = document.getElementById('aiInput');
    if (!ta) return;
    const mt = W.ai.mention || {};
    const start = mt.start != null ? mt.start : ta.selectionStart;
    const end = mt.end != null ? mt.end : ta.selectionEnd;
    const token = /\s/.test(name) ? '@"' + name + '" ' : '@' + name + ' ';
    ta.value = ta.value.slice(0, start) + token + ta.value.slice(end);
    const caret = start + token.length;
    ta.setSelectionRange(caret, caret);
    ta.focus();
    hideMention();
    autoGrow(ta);
  }

  function parseMentions(text) {
    const cands = refCandidates().sort((a, b) => b.name.length - a.name.length);
    const refs = [];
    for (const c of cands) {
      if (refs.some(r => r.kind === c.kind && r.id === c.id)) continue;
      if (text.indexOf('@' + c.name) >= 0 || text.indexOf('@"' + c.name + '"') >= 0) {
        refs.push({ kind: c.kind, id: c.id, name: c.name });
      }
    }
    return refs;
  }

  function refsContext(refs) {
    if (!refs.length) return '';
    const parts = [];
    for (const r of refs) {
      if (r.kind === 'file') {
        const f = (W.data.files || []).find(x => x.id === r.id);
        if (!f) continue;
        parts.push('【报表：' + f.name + '】\n' + W.reportDigest(f.legacy ? '' : f.id, 6000));
      } else if (r.kind === 'att') {
        const a = attachmentList().find(x => x.id === r.id);
        if (!a) continue;
        if (a.kind === 'image') continue;
        parts.push('【资料：' + a.name + '】\n' + (a.text || '（空）'));
      }
    }
    let text = parts.join('\n\n');
    if (text.length > 20000) text = text.slice(0, 20000) + '\n…（参考资料过长，已截断）';
    return text;
  }

  /* ---------- 模型选择弹层 ---------- */
  function hideModelPop() {
    W.ai.modelPopOpen = false;
    const p = document.getElementById('aiModelPop');
    if (p) p.classList.add('hidden');
  }

  function renderModelPop() {
    const list = document.getElementById('aiModelList2');
    if (!list) return;
    const models = (W.ai.cfg.models || []).slice();
    const cur = W.ai.cfg.model;
    if (cur && models.indexOf(cur) < 0) models.unshift(cur);
    if (!models.length) {
      list.innerHTML = '<div class="ai-pop-empty">还没有模型列表<br>请在「设置 → 模型」中检测或填写模型</div>'
        + '<div class="ai-model-cfgrow"><button class="btn sm" id="aiModelOpenCfg">打开设置</button></div>';
      const b = document.getElementById('aiModelOpenCfg');
      if (b) b.addEventListener('click', () => { hideModelPop(); W.openSettings('models'); });
      return;
    }
    list.innerHTML = models.map(m =>
      '<div class="ai-pop-item ai-model-item' + (m === cur ? ' active' : '') + '" data-model="' + esc(m) + '">'
      + '<span class="m-name" title="' + esc(m) + '">' + esc(m) + '</span>'
      + '<span class="m-check">' + (m === cur ? '✓' : '') + '</span></div>'
    ).join('');
  }

  function toggleModelPop() {
    const p = document.getElementById('aiModelPop');
    if (!p) return;
    W.ai.modelPopOpen = !W.ai.modelPopOpen;
    hideMention();
    hideSkillPop();
    if (W.ai.modelPopOpen) { renderModelPop(); p.classList.remove('hidden'); }
    else p.classList.add('hidden');
  }

  async function requestChat(body, signal, onDelta) {
    const protocol = protoOf(body.protocol);
    const payload = {
      baseURL: body.baseURL, apiKey: body.apiKey, model: body.model, protocol,
      messages: body.messages, temperature: 0.7, stream: true
    };
    let res;
    try {
      res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: signal
      });
    } catch (e) {
      if (e.name === 'AbortError') throw e;
      if (protocol !== 'openai') throw new Error('无法连接本机服务（请用「启动.bat」打开工具）');
      const base = String(body.baseURL || '').replace(/\/+$/, '');
      res = await fetch(base + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + body.apiKey },
        body: JSON.stringify({ model: body.model, messages: body.messages, stream: true, temperature: 0.7 }),
        signal: signal
      });
    }
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) {
      const j = await res.json().catch(() => ({ error: '接口返回异常（HTTP ' + res.status + '）' }));
      if (j.error) throw new Error(typeof j.error === 'string' ? j.error : (j.error.message || JSON.stringify(j.error)));
      const text = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
      if (text) onDelta(text);
      return;
    }
    if (ct.includes('text/event-stream') && res.body) {
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (!data || data === '[DONE]') continue;
          let j;
          try { j = JSON.parse(data); } catch (e) { continue; }
          if (j && j.error) {
            const em = typeof j.error === 'string' ? j.error : (j.error.message || JSON.stringify(j.error));
            throw new Error(em);
          }
          const delta = j.choices && j.choices[0] && ((j.choices[0].delta && j.choices[0].delta.content) || '');
          if (delta) onDelta(delta);
        }
      }
      return;
    }
    const text = await res.text();
    if (text) onDelta(text);
  }

  // 一键复盘：按固定模板（结论 / 异常 / 原因 / 动作清单）生成结构化复盘报告
  W.aiReview = function () {
    if (W.ai.streaming) { W.toast('正在回复中，请先停止'); return; }
    if (!W.ai.cfg.model) { W.toast('请先选择 AI 模型'); toggleModelPop(); return; }
    const parts = [];
    if (W.data.dates.length) {
      const r = W.presetRange('d7');
      parts.push('统计区间：' + W.rangeLabel(r[0], r[1]) + '（数据最新 7 个数据日）');
    }
    if (W.ui && W.ui.sel) {
      const s = W.ui.sel;
      const path = [s.kind, s.sid ? ('宝贝 ' + s.sid) : '', s.scene, s.pid ? ('计划 ' + s.pid) : '', s.uid ? ('单元 ' + s.uid) : ''].filter(Boolean).join(' › ');
      if (path) parts.push('当前分析路径：' + path);
      if (s.from && s.to) parts.push('推广分析当前区间：' + W.rangeLabel(s.from, s.to));
    }
    if (W.roiCfg && W.roiCfg.enabled) {
      parts.push('盈利口径：毛利率 ' + (W.roiCfg.margin * 100).toFixed(1) + '%、退款率 ' + (W.roiCfg.refund * 100).toFixed(1) + '%，请用真实投产比对照保本线判断。');
    }
    const q = '请按固定模板输出本期投放复盘报告，必须严格使用下面四个二级标题（顺序不变，不要增删标题）：\n'
      + '## 结论\n用 2-3 句话给出整体结论，必须包含核心数值：花费、成交金额、投产比、真实投产比/保本线，并说明是否盈利、是否需要调整。\n'
      + '## 异常\n列出 2-4 个最值得关注的异常或亮点（按品类/场景/计划/单元分层），每个都带具体数值与变化幅度；没有明显异常就说明判断依据。\n'
      + '## 原因\n针对异常按「展现 → 点击率 → 转化率 → 点击花费/成本 → 外部环境/设置」链路分析原因，区分已证实的数据原因与待验证推测。\n'
      + '## 动作清单\n给出 3-5 条可执行动作，每条写成：对象（计划/品类/单元）+ 动作（加/减预算、调价、改人群/创意等）+ 幅度或预算 + 验证指标与观察周期（参考幅度 ±10~20%）。\n'
      + '只依据数据概况中已有的信息，不足处明确说明限制，不要编造数据。';
    const prompt = parts.length ? ('【复盘上下文】\n' + parts.join('\n') + '\n\n' + q) : q;
    const ta = document.getElementById('aiInput');
    if (ta) { ta.value = prompt; autoGrow(ta); }
    W.aiSend({ report: true });
  };

  W.aiSend = async function (opts) {
    if (W.ai.streaming) return;
    const ta = document.getElementById('aiInput');
    if (!ta) return;
    const text = (ta.value || '').trim();
    if (!text) return;
    const cfg = W.ai.cfg;
    if (!cfg.model) { W.toast('请先选择 AI 模型'); toggleModelPop(); return; }
    const isReport = !!(opts && opts.report);
    let th = curThread();
    if (!th) { W.aiNewThread(); th = curThread(); }
    if (!th) return;
    const refs = parseMentions(text);
    const skillsOn = activeSkills();
    const prior = th.msgs.map(m => ({
      role: m.role,
      content: m.role === 'assistant' ? cleanAiText(m.content) : m.content
    }));
    th.msgs.push({
      role: 'user', content: text,
      refs: refs.map(r => ({ kind: r.kind, id: r.id, name: r.name })),
      skills: skillsOn.map(s => s.name),
      report: isReport
    });
    th.ts = Date.now();
    if (!th.title || th.title === '新对话') th.title = isReport ? ('复盘报告 · ' + text.slice(0, 16)) : text.slice(0, 24);
    ta.value = '';
    autoGrow(ta);
    saveThreads();

    const msg = { role: 'assistant', content: '', report: isReport };
    th.msgs.push(msg);
    W.ai.streaming = true;
    W.ai.abort = new AbortController();
    W.renderAI();
    updateSendBtn();
    scrollBottom();
    const bubble = document.querySelector('#aiScroll .msg:last-child .bubble-text');
    let sys = systemPrompt();
    const refText = refsContext(refs);
    if (refText) sys += '\n\n用户本次引用了以下资料，请优先基于这些资料并结合数据概况回答：\n' + refText;
    if (skillsOn.length) {
      let block = '';
      for (const sk of skillsOn) {
        block += '\n\n—— 技能：' + sk.name + ' ——\n' + (sk.description ? '说明：' + sk.description + '\n' : '') + sk.content;
        if (sk.files && sk.files.length) {
          block += '\n附带资料：\n' + sk.files.map(f => '【' + f.name + '】\n' + f.text).join('\n');
        }
      }
      sys += '\n\n用户已启用以下技能，请严格按技能说明执行：' + block;
      if (sys.length > 60000) sys = sys.slice(0, 60000) + '\n…（内容过长，已截断）';
    }
    if (isReport) {
      sys += '\n\n本次用户要求生成固定模板复盘报告。请严格按用户要求的四个二级标题输出：## 结论、## 异常、## 原因、## 动作清单；使用简洁中文，重点数据用 **加粗**，必要时可用列表；不要输出这四个标题之外的一级标题或开场白。';
    }
    const images = refs.filter(r => r.kind === 'att')
      .map(r => attachmentList().find(a => a.id === r.id))
      .filter(a => a && a.kind === 'image')
      .slice(0, 3);
    const lastContent = images.length
      ? [{ type: 'text', text: text }].concat(images.map(a => ({ type: 'image_url', image_url: { url: a.dataUrl } })))
      : text;
    try {
      await requestChat({
        baseURL: cfg.baseURL, apiKey: cfg.apiKey, model: cfg.model, protocol: cfg.protocol,
        messages: [{ role: 'system', content: sys }]
          .concat(prior, [{ role: 'user', content: lastContent }])
      }, W.ai.abort.signal, delta => {
        msg.content += delta;
        if (bubble) bubble.innerHTML = aiMarkdown(cleanAiText(msg.content));
        scrollBottom();
      });
      if (!msg.content) msg.content = '（模型没有返回内容）';
    } catch (e) {
      if (e.name === 'AbortError') {
        if (!msg.content) msg.content = '（已停止）';
      } else {
        msg.content = (msg.content ? msg.content + '\n\n' : '') + '请求失败：' + e.message;
      }
    } finally {
      const cleaned = cleanAiText(msg.content);
      if (cleaned) msg.content = cleaned;
      else if (msg.content) msg.content = '（已忽略模型发起的工具调用：本工具无法执行命令或读取本地文件）';
      W.ai.streaming = false;
      W.ai.abort = null;
      saveThreads();
      W.renderAI();
      scrollBottom();
    }
  };

  W.aiStop = function () {
    if (W.ai.abort) { try { W.ai.abort.abort(); } catch (e) { /* ignore */ } }
  };

  function autoGrow(ta) {
    ta.style.height = 'auto';
    ta.style.height = Math.min(160, Math.max(44, ta.scrollHeight)) + 'px';
  }

  function scrollBottom() {
    const sc = document.getElementById('aiScroll');
    if (sc) sc.scrollTop = sc.scrollHeight;
  }

  function updateSendBtn() {
    const btn = document.getElementById('aiSend');
    if (!btn) return;
    btn.classList.toggle('stop', W.ai.streaming);
    btn.title = W.ai.streaming ? '停止' : '发送';
    btn.innerHTML = W.ai.streaming
      ? '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="7" y="7" width="10" height="10" rx="1.5"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="M5 12l7-7 7 7"/></svg>';
  }

  /* ---------- 设置弹窗：通用 / 模型 ---------- */
  function renderThemeOptions() {
    const cur = W.getTheme ? W.getTheme() : 'light';
    document.querySelectorAll('#themeOptions [data-theme-set]').forEach(b => {
      b.classList.toggle('active', b.getAttribute('data-theme-set') === cur);
    });
  }

  function setSettingsTab(tab) {
    W.ai.settingsTab = tab === 'models' ? 'models' : 'general';
    const cur = W.ai.settingsTab;
    document.querySelectorAll('#settingsTabs .settings-tab').forEach(b => b.classList.toggle('active', b.getAttribute('data-stab') === cur));
    const g = document.getElementById('stab-general');
    const m = document.getElementById('stab-models');
    if (g) g.classList.toggle('hidden', cur !== 'general');
    if (m) m.classList.toggle('hidden', cur !== 'models');
  }

  W.openSettings = function (tab) {
    const modal = document.getElementById('settingsModal');
    if (!modal) return;
    const t = tab === 'models' ? 'models' : 'general';
    setSettingsTab(t);
    if (t === 'general') {
      const cfg = W.roiCfg || { margin: 0.3, refund: 0.1 };
      const mi = document.getElementById('roiMargin'), rf = document.getElementById('roiRefund');
      if (mi) mi.value = (cfg.margin * 100).toFixed(1).replace(/\.0$/, '');
      if (rf) rf.value = (cfg.refund * 100).toFixed(1).replace(/\.0$/, '');
      renderThemeOptions();
    } else {
      W.ai.editing = null;
      W.ai.draft = null;
      renderModelsPane();
    }
    modal.classList.remove('hidden');
  };
  W.closeSettings = function () {
    const modal = document.getElementById('settingsModal');
    if (modal) modal.classList.add('hidden');
    W.ai.editing = null;
    W.ai.draft = null;
  };
  W.openAiSettings = function () { W.openSettings('models'); };
  W.closeAiSettings = function () { W.closeSettings(); };

  /* ---------- 模型配置列表 / 编辑 ---------- */
  function providerConfigured(p) { return !!(p && p.apiKey && p.model); }

  function providerListHTML() {
    const list = (W.ai.cfg && W.ai.cfg.providers) || [];
    const active = activeProvider();
    const items = list.map(p => {
      const isActive = !!(active && p.id === active.id);
      const on = providerConfigured(p);
      return '<div class="prov-item' + (isActive ? ' active' : '') + '" data-prov-id="' + esc(p.id) + '">'
        + '<div class="prov-main" data-prov-use="' + esc(p.id) + '" title="点击设为当前使用">'
        + '<span class="prov-name">' + esc(p.name || '未命名配置') + '</span>'
        + (p.builtin ? '' : '<span class="prov-tag">自定义</span>')
        + '<span class="prov-dot' + (on ? ' on' : '') + '" title="' + (on ? '已配置' : '未填写 API Key 或模型') + '"></span>'
        + (isActive ? '<span class="prov-cur">当前使用</span>' : '')
        + '</div>'
        + '<div class="prov-actions">'
        + '<button class="btn sm" data-prov-edit="' + esc(p.id) + '">编辑</button>'
        + (p.builtin ? '' : '<button class="prov-del" data-prov-del="' + esc(p.id) + '">删除</button>')
        + '</div></div>';
    }).join('');
    return '<div class="hint-line" style="margin-bottom:10px">点卡片切换当前使用的配置，点「编辑」修改。当前：<b>' + esc(active ? active.name : '未配置') + '</b></div>'
      + '<div class="prov-list">' + (items || '<div class="empty" style="padding:18px">还没有模型配置</div>') + '</div>'
      + '<div class="prov-foot"><span class="hint-line">支持 OpenAI 兼容、Anthropic Messages、Gemini</span><button class="btn sm primary" id="provAdd">＋ 新增模型配置</button></div>';
  }

  function providerEditorHTML() {
    const d = W.ai.draft;
    const pm = protoMeta(d.protocol);
    const opts = (d.models || []).map(m => '<option value="' + esc(m) + '"></option>').join('');
    return '<div class="prov-edit-head"><button class="btn" id="provBack" type="button">← 返回列表</button><span class="prov-edit-title">' + (d.isNew ? '新增模型配置' : '编辑模型配置') + '</span></div>'
      + '<div class="form-row"><label>名称</label><input id="provName" maxlength="40" placeholder="例如：DeepSeek API / a6api" value="' + esc(d.name || '') + '" autocomplete="off"></div>'
      + '<div class="form-row"><label>协议</label><select id="provProtocol">'
      + ['openai', 'anthropic', 'gemini'].map(p => '<option value="' + p + '"' + (protoOf(d.protocol) === p ? ' selected' : '') + '>' + esc(PROTOCOLS[p].label) + '</option>').join('')
      + '</select><div class="hint-line" id="provProtoHint">' + esc(pm.hint) + '</div></div>'
      + '<div class="form-row"><label>API 地址</label><input id="provBase" placeholder="' + esc(pm.ph) + '" value="' + esc(d.baseURL || '') + '" autocomplete="off"><div class="hint-line" id="provBaseHint">' + esc(pm.hint) + '</div></div>'
      + '<div class="form-row"><label>API Key</label><div class="inline-row"><input id="provKey" type="password" placeholder="sk-..." value="' + esc(d.apiKey || '') + '" autocomplete="off"><button class="btn sm" id="provKeyClear" type="button">清除 Key</button></div>'
      + '<div class="hint-line">Key 只保存在本机浏览器和云端备份文档中。</div></div>'
      + '<div class="form-row"><label>模型</label><div class="inline-row"><input id="provModel" list="provModelList" placeholder="例如 gpt-4o-mini" value="' + esc(d.model || '') + '" autocomplete="off"><datalist id="provModelList">' + opts + '</datalist><button class="btn sm" id="provDetectBtn" type="button">检测模型</button></div>'
      + '<div class="hint-line" id="provDetectHint">点“检测模型”会按所选协议读取接口的模型列表，也可以直接手动填写模型名。</div></div>'
      + '<div class="modal-actions"><button class="btn" id="provCancel" type="button">取消</button><button class="btn primary" id="provSave" type="button">保存</button></div>';
  }

  function bindDraftInputs() {
    const d = W.ai.draft;
    if (!d) return;
    const g = id => document.getElementById(id);
    const base = g('provBase'), name = g('provName'), key = g('provKey'), model = g('provModel'), proto = g('provProtocol');
    if (base) base.addEventListener('input', () => { d.baseURL = base.value; });
    if (name) name.addEventListener('input', () => { d.name = name.value; });
    if (key) key.addEventListener('input', () => { d.apiKey = key.value; });
    if (model) model.addEventListener('input', () => { d.model = model.value; });
    if (proto) proto.addEventListener('change', () => {
      d.protocol = protoOf(proto.value);
      const pm = protoMeta(d.protocol);
      const hint = g('provProtoHint'), bh = g('provBaseHint');
      if (hint) hint.textContent = pm.hint;
      if (bh) bh.textContent = pm.hint;
      if (base) { base.placeholder = pm.ph; base.focus(); }
    });
  }

  function renderModelsPane() {
    const root = document.getElementById('stab-models');
    if (!root) return;
    root.innerHTML = W.ai.draft ? providerEditorHTML() : providerListHTML();
    if (W.ai.draft) bindDraftInputs();
  }

  function readDraftFromDom() {
    const d = W.ai.draft;
    if (!d) return;
    const g = id => document.getElementById(id);
    if (g('provName')) d.name = g('provName').value;
    if (g('provProtocol')) d.protocol = protoOf(g('provProtocol').value);
    if (g('provBase')) d.baseURL = g('provBase').value;
    if (g('provKey')) d.apiKey = g('provKey').value;
    if (g('provModel')) d.model = g('provModel').value;
  }

  function startEditProvider(id) {
    const p = (W.ai.cfg.providers || []).find(x => x.id === id);
    if (!p) return;
    W.ai.editing = id;
    W.ai.draft = {
      isNew: false, id: p.id, name: p.name || '', protocol: protoOf(p.protocol),
      baseURL: p.baseURL || '', apiKey: p.apiKey || '', model: p.model || '',
      models: Array.isArray(p.models) ? p.models.slice() : [], builtin: !!p.builtin
    };
    renderModelsPane();
  }

  function startAddProvider() {
    W.ai.editing = null;
    W.ai.draft = { isNew: true, id: '', name: '', protocol: 'openai', baseURL: '', apiKey: '', model: '', models: [], builtin: false };
    renderModelsPane();
  }

  async function detectModelsInEditor() {
    const d = W.ai.draft;
    if (!d) return;
    readDraftFromDom();
    const hint = document.getElementById('provDetectHint');
    const base = String(d.baseURL || '').trim();
    if (!/^https?:\/\//i.test(base)) {
      if (hint) hint.textContent = '请先填写以 http:// 或 https:// 开头的 API 地址';
      W.toast('API 地址需以 http:// 或 https:// 开头');
      return;
    }
    if (hint) hint.textContent = '正在检测…';
    try {
      const r = await fetch('/api/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseURL: base, apiKey: d.apiKey || '', protocol: protoOf(d.protocol) })
      });
      const j = await r.json();
      if (j.error) throw new Error(j.error);
      const models = j.models || [];
      d.models = models;
      const dl = document.getElementById('provModelList');
      if (dl) dl.innerHTML = models.map(m => '<option value="' + esc(m) + '"></option>').join('');
      const mi = document.getElementById('provModel');
      if (mi && !mi.value && models.length) { mi.value = models[0]; d.model = models[0]; }
      if (hint) hint.textContent = '检测成功：读取到 ' + models.length + ' 个模型' + (models.length ? '，可在“模型”里选择。' : '。');
      W.toast('模型检测成功，共 ' + models.length + ' 个');
    } catch (e) {
      if (hint) hint.textContent = '检测失败：' + e.message;
      W.toast('检测失败：' + e.message);
    }
  }
  W.aiDetectModels = detectModelsInEditor;

  function saveProviderFromEditor() {
    const d = W.ai.draft;
    if (!d) return;
    readDraftFromDom();
    const base = String(d.baseURL || '').trim();
    if (!/^https?:\/\//i.test(base)) { W.toast('API 地址需以 http:// 或 https:// 开头'); return; }
    const protocol = protoOf(d.protocol);
    let name = String(d.name || '').trim();
    if (!name) {
      let host = '';
      try { host = new URL(base).hostname; } catch (e) { /* ignore */ }
      name = host || '我的模型配置';
    }
    const data = {
      name: name.slice(0, 60), protocol, baseURL: base.replace(/\/+$/, ''),
      apiKey: String(d.apiKey || '').trim(), model: String(d.model || '').trim(),
      models: Array.isArray(d.models) ? d.models.slice() : []
    };
    const c = W.ai.cfg;
    let target = null;
    if (d.isNew) {
      target = Object.assign({ id: 'cp_' + uid(), builtin: false }, data);
      c.providers = (c.providers || []).concat([target]);
    } else {
      target = (c.providers || []).find(p => p.id === d.id);
      if (!target) return;
      Object.assign(target, data);
    }
    c.activeId = target.id;
    syncActive();
    saveCfg();
    syncCfgToFeishu();
    W.ai.editing = null;
    W.ai.draft = null;
    renderModelsPane();
    W.updateModelChip();
    hideModelPop();
    W.toast('模型配置已保存');
  }

  function bindSettings() {
    const modal = document.getElementById('settingsModal');
    const closeBtn = document.getElementById('settingsClose');
    if (closeBtn) closeBtn.addEventListener('click', W.closeSettings);
    if (modal) modal.addEventListener('click', e => { if (e.target === modal) W.closeSettings(); });
    const tabs = document.getElementById('settingsTabs');
    if (tabs) tabs.addEventListener('click', e => {
      const b = e.target.closest('[data-stab]');
      if (!b) return;
      const t = b.getAttribute('data-stab');
      if (t === 'general') {
        setSettingsTab('general');
        const cfg = W.roiCfg || { margin: 0.3, refund: 0.1 };
        const mi = document.getElementById('roiMargin'), rf = document.getElementById('roiRefund');
        if (mi) mi.value = (cfg.margin * 100).toFixed(1).replace(/\.0$/, '');
        if (rf) rf.value = (cfg.refund * 100).toFixed(1).replace(/\.0$/, '');
        renderThemeOptions();
      } else {
        setSettingsTab('models');
        W.ai.editing = null;
        W.ai.draft = null;
        renderModelsPane();
      }
    });
    const themes = document.getElementById('themeOptions');
    if (themes) themes.addEventListener('click', e => {
      const b = e.target.closest('[data-theme-set]');
      if (!b) return;
      W.setTheme(b.getAttribute('data-theme-set'));
      renderThemeOptions();
    });
    const pane = document.getElementById('stab-models');
    if (pane) {
      pane.addEventListener('click', async e => {
        if (e.target.closest('#provAdd')) { startAddProvider(); return; }
        if (e.target.closest('#provBack') || e.target.closest('#provCancel')) {
          W.ai.draft = null;
          W.ai.editing = null;
          renderModelsPane();
          return;
        }
        const edit = e.target.closest('[data-prov-edit]');
        if (edit) { startEditProvider(edit.getAttribute('data-prov-edit')); return; }
        const del = e.target.closest('[data-prov-del]');
        if (del) {
          const id = del.getAttribute('data-prov-del');
          const p = (W.ai.cfg.providers || []).find(x => x.id === id);
          if (!p || p.builtin) return;
          if (!confirm('删除模型配置「' + p.name + '」？')) return;
          W.ai.cfg.providers = W.ai.cfg.providers.filter(x => x.id !== id);
          if (W.ai.cfg.activeId === id) W.ai.cfg.activeId = (W.ai.cfg.providers[0] || {}).id || '';
          syncActive();
          saveCfg();
          W.updateModelChip();
          renderModelsPane();
          return;
        }
        const use = e.target.closest('[data-prov-use]');
        if (use) {
          const id = use.getAttribute('data-prov-use');
          if (!(W.ai.cfg.providers || []).some(x => x.id === id)) return;
          W.ai.cfg.activeId = id;
          syncActive();
          saveCfg();
          W.updateModelChip();
          renderModelsPane();
          return;
        }
        if (e.target.closest('#provKeyClear')) {
          const ki = document.getElementById('provKey');
          if (ki) ki.value = '';
          if (W.ai.draft) W.ai.draft.apiKey = '';
          return;
        }
        if (e.target.closest('#provDetectBtn')) { await detectModelsInEditor(); return; }
        if (e.target.closest('#provSave')) { saveProviderFromEditor(); return; }
      });
    }
  }

  /* ---------- 界面 ---------- */
  function welcomeHTML() {
    return '<div class="ai-welcome">'
      + '<div class="logo">JC</div>'
      + '<h2>你好，我是 JC</h2>'
      + '<p>很高兴为你服务</p>'
      + '<div class="hint">可以直接问：近 7 天哪个品类投产比最高？花费最多的计划是哪个？<br>输入 @ 可引用某份导入报表或附件，左侧 + 可添加文件、图片</div>'
      + '</div>';
  }

  function aiMarkdown(text) {
    const src = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const inline = s => esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    const lines = src.split('\n');
    const out = [];
    let list = null;
    const closeList = () => { if (list) { out.push('</' + list + '>'); list = null; } };
    const splitRow = line => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(s => s.trim());
    const isSep = line => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) { closeList(); continue; }
      if (line.includes('|') && i + 1 < lines.length && isSep(lines[i + 1])) {
        closeList();
        const rows = [splitRow(line)];
        i++;
        while (i + 1 < lines.length && lines[i + 1].trim() && lines[i + 1].includes('|')) { i++; rows.push(splitRow(lines[i])); }
        const body = rows.map((r, ri) => '<tr>' + r.map(c => ri === 0 ? '<th>' + inline(c) + '</th>' : '<td>' + inline(c) + '</td>').join('') + '</tr>').join('');
        out.push('<div class="md-table-wrap"><table class="md-table">' + body + '</table></div>');
        continue;
      }
      const h = line.match(/^(#{1,6})\s+(.+)$/);
      if (h) { closeList(); const lvl = Math.min(6, Math.max(3, h[1].length + 2)); out.push('<h' + lvl + '>' + inline(h[2]) + '</h' + lvl + '>'); continue; }
      if (/^([-*_])\1{2,}$/.test(line)) { closeList(); out.push('<hr>'); continue; }
      const ul = line.match(/^[-*•]\s+(.+)$/);
      if (ul) { if (list !== 'ul') { closeList(); list = 'ul'; out.push('<ul>'); } out.push('<li>' + inline(ul[1]) + '</li>'); continue; }
      const ol = line.match(/^\d+[.)]\s+(.+)$/) || line.match(/^\d+、\s*(.+)$/);
      if (ol) { if (list !== 'ol') { closeList(); list = 'ol'; out.push('<ol>'); } out.push('<li>' + inline(ol[1]) + '</li>'); continue; }
      const bq = line.match(/^>\s?(.*)$/);
      if (bq) { closeList(); out.push('<blockquote>' + inline(bq[1]) + '</blockquote>'); continue; }
      closeList();
      out.push('<p>' + inline(line) + '</p>');
    }
    closeList();
    return out.join('');
  }

  function messagesHTML(th) {
    if (!th || !th.msgs.length) return welcomeHTML();
    const last = th.msgs.length - 1;
    return th.msgs.map((m, i) => {
      const isUser = m.role === 'user';
      const streaming = !isUser && W.ai.streaming && i === last;
      const isReport = !isUser && !!m.report;
      let refs = '';
      if (isUser) {
        const chips = [];
        if (Array.isArray(m.skills)) m.skills.forEach(n => chips.push('<span class="ref-chip skill">技能 · ' + esc(n) + '</span>'));
        if (Array.isArray(m.refs)) m.refs.forEach(r => chips.push('<span class="ref-chip">' + esc(r.name) + '</span>'));
        if (chips.length) refs = '<div class="msg-refs">' + chips.join('') + '</div>';
      }
      const shown = isUser ? m.content : cleanAiText(m.content);
      const contentHTML = isUser ? esc(shown) : aiMarkdown(shown);
      return '<div class="msg' + (isUser ? ' user' : '') + (isReport ? ' report' : '') + '">'
        + '<div class="avatar">' + (isUser ? '我' : 'JC') + '</div>'
        + '<div class="bubble"><div class="bubble-text' + (isUser ? '' : ' md') + '">' + contentHTML + '</div>'
        + (streaming ? '<span class="cursor"></span>' : '')
        + (isReport ? '<div class="report-actions"><button class="mini-btn" data-copy-msg="' + i + '">复制报告</button><button class="mini-btn" data-export-msg="' + i + '">导出 Markdown</button></div>' : '')
        + refs
        + '</div></div>';
    }).join('');
  }

  function threadsHTML() {
    const q = (W.ai.threadSearch || '').trim().toLowerCase();
    let list = W.ai.threads;
    if (q) list = list.filter(t => (t.title || '').toLowerCase().includes(q));
    if (!list.length) {
      return '<div class="ai-side-empty">' + (q ? '没有匹配的对话' : '还没有对话，点上面“新对话”开始') + '</div>';
    }
    return list.map(t =>
      '<div class="ai-thread' + (t.id === W.ai.curId ? ' active' : '') + '" data-thid="' + t.id + '">'
      + '<span class="t-title">' + esc(t.title || '新对话') + '</span>'
      + '<button class="t-del" data-delthid="' + t.id + '" title="删除">×</button>'
      + '</div>'
    ).join('');
  }

  function promptsFiltered() {
    const q = (W.ai.promptSearch || '').trim().toLowerCase();
    const arr = promptList();
    if (!q) return arr;
    return arr.filter(p => ((p.name || '') + ' ' + (p.content || '')).toLowerCase().includes(q));
  }

  function promptListHTML() {
    const arr = promptsFiltered();
    if (!arr.length) return '<div class="ai-pop-empty">暂无快捷提示词</div>';
    return arr.map(p =>
      '<div class="ai-pop-item" data-pid="' + p.id + '">'
      + '<div class="p-name"><span>' + esc(p.name || '未命名') + '</span>'
      + '<button class="p-del" data-delpid="' + p.id + '" title="删除">×</button></div>'
      + '<div class="p-text">' + esc(p.content || '') + '</div>'
      + '</div>'
    ).join('');
  }

  W.updateModelChip = function () {
    const chip = document.getElementById('aiModelChip');
    if (chip) {
      chip.innerHTML = '模型：<b>' + esc(W.ai.cfg.model || '未配置') + '</b> ▾';
    }
  };

  W.renderAI = function () {
    const root = document.getElementById('view-ai');
    if (!root) return;
    const th = curThread();
    const cfg = W.ai.cfg;
    root.innerHTML =
      '<div class="ai-layout">'
      + '<aside class="ai-side">'
      + '<button class="ai-new" id="aiNewBtn">＋ 新对话</button>'
      + '<div class="ai-search"><input id="aiThreadSearch" placeholder="搜索" value="' + esc(W.ai.threadSearch || '') + '"></div>'
      + '<div class="ai-threads" id="aiThreads">' + threadsHTML() + '</div>'
      + '</aside>'
      + '<section class="ai-main">'
      + '<div class="ai-scroll" id="aiScroll">' + messagesHTML(th) + '</div>'
      + '<div class="ai-composer" id="aiComposer">'
      + '<div class="ai-input-wrap">'
      + '<textarea id="aiInput" placeholder="今天要做点什么？" rows="1"></textarea>'
      + '<div class="ai-bar">'
      + '<button class="ai-chip ai-plus" id="aiPlusBtn" title="添加文件或图片"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg></button>'
      + '<button class="ai-chip" id="aiQuickBtn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:13px;height:13px"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>快捷提示词</button>'
      + '<button class="ai-chip" id="aiSkillBtn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:13px;height:13px"><path d="M13 2L4 14h6.5L10 22l9-12h-6.5L13 2z"/></svg>技能<span class="chip-badge hidden" id="aiSkillCount"></span></button>'
      + '<button class="ai-chip" id="aiReviewBtn" title="按固定模板生成复盘报告（结论/异常/原因/动作清单）"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="width:13px;height:13px"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h6"/></svg>一键复盘</button>'
      + '<button class="ai-chip ai-model-chip" id="aiModelChip">模型：<b>' + esc(cfg.model || '未配置') + '</b> ▾</button>'
      + '<span class="grow"></span>'
      + '<button class="ai-send" id="aiSend" title="发送"></button>'
      + '</div>'
      + '</div>'
      + '<div class="ai-pop hidden" id="aiPop">'
      + '<div class="ai-pop-head">'
      + '<input id="aiPopSearch" placeholder="搜索快捷提示词" value="' + esc(W.ai.promptSearch || '') + '">'
      + '<button class="btn sm primary" id="aiPromptNew">＋</button>'
      + '</div>'
      + '<div class="ai-pop-list" id="aiPopList">' + promptListHTML() + '</div>'
      + '</div>'
      + '<div class="ai-pop ai-skill-pop hidden" id="aiSkillPop">'
      + '<div class="ai-pop-head">'
      + '<input id="aiSkillSearch" placeholder="搜索技能" value="' + esc(W.ai.skillSearch || '') + '">'
      + '<button class="btn sm primary" id="aiSkillImport">＋ 导入</button>'
      + '</div>'
      + '<div class="ai-pop-list" id="aiSkillList">' + skillItemsHTML() + '</div>'
      + '</div>'
      + '<input type="file" id="aiSkillInput" multiple accept=".zip,.skill,.md,.txt" class="hidden">'
      + '<input type="file" id="aiAttachInput" multiple accept=".csv,.xlsx,.xls,.txt,.json,.md,.log,.png,.jpg,.jpeg,.webp,.gif,.bmp" class="hidden">'
      + '<div class="ai-pop ai-mention-pop hidden" id="aiMentionPop"><div class="ai-pop-list" id="aiMentionList"></div></div>'
      + '<div class="ai-pop ai-model-pop hidden" id="aiModelPop"><div class="ai-pop-list" id="aiModelList2"></div></div>'
      + '</div>'
      + '</section>'
      + '</div>';
    bindAi();
    updateSendBtn();
    updateSkillBadge();
  };

  function bindAi() {
    const root = document.getElementById('view-ai');
    if (!root) return;
    const el = id => document.getElementById(id);

    el('aiNewBtn').addEventListener('click', W.aiNewThread);
    el('aiSend').addEventListener('click', () => {
      if (W.ai.streaming) W.aiStop(); else W.aiSend();
    });
    el('aiReviewBtn').addEventListener('click', W.aiReview);
    const scrollEl = el('aiScroll');
    if (scrollEl) scrollEl.addEventListener('click', e => {
      const cp = e.target.closest('[data-copy-msg]');
      if (cp) {
        const i = +cp.getAttribute('data-copy-msg');
        const th = curThread();
        const m = th && th.msgs[i];
        if (m) W.copyText(cleanAiText(m.content), '复盘报告');
        return;
      }
      const ex = e.target.closest('[data-export-msg]');
      if (ex) {
        const i = +ex.getAttribute('data-export-msg');
        const th = curThread();
        const m = th && th.msgs[i];
        if (!m) return;
        W.download('复盘报告_' + new Date().toISOString().slice(0, 10) + '.md', cleanAiText(m.content), 'text/markdown;charset=utf-8');
        W.toast('已导出复盘报告');
      }
    });
    el('aiModelChip').addEventListener('click', toggleModelPop);
    el('aiQuickBtn').addEventListener('click', () => {
      W.ai.popOpen = !W.ai.popOpen;
      hideModelPop();
      hideMention();
      hideSkillPop();
      el('aiPop').classList.toggle('hidden', !W.ai.popOpen);
      if (W.ai.popOpen) {
        const s = el('aiPopSearch');
        if (s) s.focus();
      }
    });
    el('aiPromptNew').addEventListener('click', openPromptModal);

    el('aiSkillBtn').addEventListener('click', toggleSkillPop);
    el('aiSkillImport').addEventListener('click', () => el('aiSkillInput').click());
    el('aiSkillInput').addEventListener('change', async () => {
      const inp = el('aiSkillInput');
      if (!inp.files || !inp.files.length) return;
      const res = await W.importSkillFiles(Array.from(inp.files));
      inp.value = '';
      if (res.added.length) {
        W.toast('已导入 ' + res.added.length + ' 个技能');
        renderSkillList();
      }
      if (res.failed.length) W.toast(res.failed[0].name + '：' + res.failed[0].msg, 4000);
    });
    el('aiSkillSearch').addEventListener('input', e => {
      W.ai.skillSearch = e.target.value;
      renderSkillList();
    });
    el('aiSkillList').addEventListener('click', e => {
      const del = e.target.closest('[data-delskill]');
      if (del) {
        e.stopPropagation();
        const id = del.getAttribute('data-delskill');
        if (!confirm('删除这个技能？')) return;
        deleteSkill(id);
        W.toast('已删除技能');
        return;
      }
      const item = e.target.closest('[data-skillid]');
      if (item) toggleSkill(item.getAttribute('data-skillid'));
    });

    el('aiPlusBtn').addEventListener('click', () => el('aiAttachInput').click());
    el('aiAttachInput').addEventListener('change', async () => {
      const inp = el('aiAttachInput');
      if (!inp.files || !inp.files.length) return;
      const res = await W.addAttachmentFiles(Array.from(inp.files));
      inp.value = '';
      if (res.added.length) {
        await W.persist();
        const tokens = res.added.map(a => /\s/.test(a.name) ? '@"' + a.name + '" ' : '@' + a.name + ' ');
        ta.value = (ta.value ? ta.value.replace(/\s+$/, '') + ' ' : '') + tokens.join('');
        autoGrow(ta);
        ta.focus();
        W.toast('已添加 ' + res.added.length + ' 个文件，并插入 @ 引用');
      }
      if (res.failed.length) W.toast(res.failed[0].name + '：' + res.failed[0].msg, 4000);
    });

    const ta = el('aiInput');
    ta.addEventListener('input', () => { autoGrow(ta); updateMention(ta); });
    ta.addEventListener('keydown', e => {
      if (W.ai.mention.open) {
        if (e.key === 'Escape') { e.preventDefault(); hideMention(); return; }
        if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
          const first = document.querySelector('#aiMentionList .ai-mention-item');
          if (first) {
            e.preventDefault();
            insertMention(first.querySelector('.m-name').textContent);
            return;
          }
        }
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        if (!W.ai.streaming) W.aiSend();
      }
    });
    ta.addEventListener('focus', () => {
      if (W.ai.popOpen) { W.ai.popOpen = false; el('aiPop').classList.add('hidden'); }
    });

    el('aiMentionList').addEventListener('mousedown', e => {
      const item = e.target.closest('.ai-mention-item');
      if (!item) return;
      e.preventDefault();
      const nameEl = item.querySelector('.m-name');
      if (nameEl) insertMention(nameEl.textContent);
    });
    el('aiModelList2').addEventListener('click', e => {
      const item = e.target.closest('.ai-model-item');
      if (!item) return;
      const m = item.getAttribute('data-model') || '';
      W.ai.cfg.model = m;
      const ap = activeProvider();
      if (ap) ap.model = m;
      saveCfg();
      W.updateModelChip();
      hideModelPop();
    });

    const search = el('aiThreadSearch');
    search.addEventListener('input', () => {
      W.ai.threadSearch = search.value;
      el('aiThreads').innerHTML = threadsHTML();
    });

    el('aiThreads').addEventListener('click', e => {
      const del = e.target.closest('[data-delthid]');
      if (del) { e.stopPropagation(); W.aiDelThread(del.getAttribute('data-delthid')); return; }
      const item = e.target.closest('[data-thid]');
      if (item) W.aiSwitchThread(item.getAttribute('data-thid'));
    });

    el('aiPopSearch').addEventListener('input', e => {
      W.ai.promptSearch = e.target.value;
      el('aiPopList').innerHTML = promptListHTML();
    });

    el('aiPopList').addEventListener('click', e => {
      const del = e.target.closest('[data-delpid]');
      if (del) {
        e.stopPropagation();
        const id = del.getAttribute('data-delpid');
        const arr = promptList().filter(p => p.id !== id);
        savePrompts(arr);
        el('aiPopList').innerHTML = promptListHTML();
        W.toast('已删除快捷提示词');
        return;
      }
      const item = e.target.closest('[data-pid]');
      if (item) {
        const p = promptList().find(x => x.id === item.getAttribute('data-pid'));
        if (p) {
          ta.value = (ta.value ? ta.value.replace(/\s+$/, '') + '\n' : '') + p.content;
          autoGrow(ta);
          ta.focus();
          W.ai.popOpen = false;
          el('aiPop').classList.add('hidden');
        }
      }
    });

    autoGrow(ta);
  }

  /* ---------- 快捷提示词弹窗 ---------- */
  function openPromptModal() {
    const m = document.getElementById('aiPromptModal');
    if (!m) return;
    document.getElementById('aiPromptContent').value = '';
    document.getElementById('aiPromptName').value = '';
    document.getElementById('aiPromptCount').textContent = '0';
    m.classList.remove('hidden');
    document.getElementById('aiPromptContent').focus();
    W.ai.popOpen = false;
    const pop = document.getElementById('aiPop');
    if (pop) pop.classList.add('hidden');
  }
  function closePromptModal() {
    const m = document.getElementById('aiPromptModal');
    if (m) m.classList.add('hidden');
  }
  function savePrompt() {
    const content = (document.getElementById('aiPromptContent').value || '').trim();
    if (!content) { W.toast('请填写提示词内容'); return; }
    const name = (document.getElementById('aiPromptName').value || '').trim() || content.slice(0, 16);
    const arr = promptList();
    arr.unshift({ id: uid(), name, content });
    savePrompts(arr);
    closePromptModal();
    W.toast('快捷提示词已保存');
    const popList = document.getElementById('aiPopList');
    if (popList) popList.innerHTML = promptListHTML();
  }

  /* ---------- 全局绑定 ---------- */
  function bindAiGlobal() {
    const el = id => document.getElementById(id);
    const gear = el('aiSettingsBtn');
    if (gear) gear.addEventListener('click', W.openAiSettings);
    const pairs = [
      ['aiPromptClose', closePromptModal],
      ['aiPromptCancel', closePromptModal],
      ['aiPromptSave', savePrompt]
    ];
    pairs.forEach(([id, fn]) => {
      const b = el(id);
      if (b) b.addEventListener('click', fn);
    });
    const pc = el('aiPromptContent');
    if (pc) pc.addEventListener('input', () => {
      el('aiPromptCount').textContent = String(pc.value.length);
    });
    bindSettings();
    const pm = el('aiPromptModal');
    if (pm) pm.addEventListener('click', e => { if (e.target === pm) closePromptModal(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const sm = el('settingsModal');
        if (sm && !sm.classList.contains('hidden')) W.closeSettings();
        const pop = el('aiPop');
        if (pop && W.ai.popOpen) { W.ai.popOpen = false; pop.classList.add('hidden'); }
        hideMention();
        hideModelPop();
        hideSkillPop();
      }
    });
    document.addEventListener('click', e => {
      if (!e.target.closest('#aiModelPop') && !e.target.closest('#aiModelChip')) hideModelPop();
      if (!e.target.closest('#aiMentionPop') && !e.target.closest('#aiInput')) hideMention();
      if (!e.target.closest('#aiSkillPop') && !e.target.closest('#aiSkillBtn')) hideSkillPop();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindAiGlobal);
  else bindAiGlobal();

  // 供「打包分发」清空/恢复后重新加载 AI 配置，让界面刷新
  W.reloadAiState = function () {
    try { loadAi(); } catch (e) { /* ignore */ }
    try { W.updateModelChip(); } catch (e) { /* ignore */ }
  };
})();
