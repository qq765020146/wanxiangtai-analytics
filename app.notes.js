(function () {
  'use strict';
  const W = window.W;
  const NOTE_KEY = 'wxt_notebook_v1';
  const NOTE_SYNC_KEY = 'wxt_notebook_synced_v1';
  const NOTE_SIZE_KEY = 'wxt_notebook_size_v1';
  const NOTE_UI_KEY = 'wxt_notebook_ui_v1';
  const PANEL_ID = 'notebookPanel';
  let initialized = false;
  let lastSyncedText = '';
  let savedRange = null;
  let pinned = false;

  function el(id) { return document.getElementById(id); }
  function editorEl() { return el('nbEditor'); }
  function isOpen() {
    const p = el(PANEL_ID);
    return !!(p && !p.classList.contains('hidden'));
  }
  function lsGetHtml() {
    try { return localStorage.getItem(NOTE_KEY) || ''; } catch (e) { return ''; }
  }
  function lsSetHtml(html) {
    try { localStorage.setItem(NOTE_KEY, html || ''); } catch (e) { /* ignore */ }
  }
  function lsGetSynced() {
    try { return localStorage.getItem(NOTE_SYNC_KEY) || ''; } catch (e) { return ''; }
  }
  function lsSetSynced(text) {
    try { localStorage.setItem(NOTE_SYNC_KEY, text || ''); } catch (e) { /* ignore */ }
  }
  function lsGetSize() {
    try {
      const o = JSON.parse(localStorage.getItem(NOTE_SIZE_KEY) || 'null');
      return o && o.w > 0 && o.h > 0 ? o : null;
    } catch (e) { return null; }
  }
  function lsSetSize(sz) {
    try { localStorage.setItem(NOTE_SIZE_KEY, JSON.stringify(sz)); } catch (e) { /* ignore */ }
  }
  function lsGetUi() {
    try {
      const o = JSON.parse(localStorage.getItem(NOTE_UI_KEY) || 'null');
      return o && typeof o === 'object' ? o : {};
    } catch (e) { return {}; }
  }
  function lsSaveUi(patch) {
    try { localStorage.setItem(NOTE_UI_KEY, JSON.stringify(Object.assign({}, lsGetUi(), patch))); } catch (e) { /* ignore */ }
  }

  function applyPinState() {
    const p = el(PANEL_ID);
    const pin = el('nbPin');
    const hint = el('nbHint');
    if (p) p.classList.toggle('pinned', pinned);
    if (pin) {
      pin.classList.toggle('on', pinned);
      pin.title = pinned ? '已置顶固定：点击面板外仅自动保存、不收起（点击取消置顶）' : '置顶固定：点击后浮窗保持显示，方便对照页面数据';
    }
    if (hint) hint.textContent = pinned ? '已置顶固定 · 点击面板外仅自动保存' : '点击面板外空白处自动保存';
  }

  function currentText() {
    const ed = editorEl();
    if (!ed) return '';
    const t = (typeof ed.innerText === 'string' ? ed.innerText : ed.textContent) || '';
    return t.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }

  function hidePanel() {
    const p = el(PANEL_ID);
    const btn = el('notebookBtn');
    if (p) p.classList.add('hidden');
    if (btn) btn.classList.remove('open');
    savedRange = null;
  }

  function openPanel() {
    const p = el(PANEL_ID);
    const ed = editorEl();
    if (!p || !ed) return;
    if (!initialized) {
      ed.innerHTML = lsGetHtml();
      lastSyncedText = lsGetSynced();
      initialized = true;
    }
    p.classList.remove('hidden');
    // 恢复上次手动拖动后的浮窗位置与大小（超出窗口时自动限制）
    const ui = lsGetUi();
    pinned = !!ui.pinned;
    applyPinState();
    const vw = window.innerWidth || 1200;
    const vh = window.innerHeight || 800;
    if (typeof ui.x === 'number' && typeof ui.y === 'number') {
      const pw = p.offsetWidth || 440, ph = p.offsetHeight || 400;
      p.style.left = Math.max(80 - pw, Math.min(vw - 80, ui.x)) + 'px';
      p.style.top = Math.max(4, Math.min(vh - 36, ui.y)) + 'px';
      p.style.right = 'auto';
    }
    const sz = lsGetSize();
    if (sz) {
      const maxW = Math.max(200, vw - 24);
      const maxH = Math.max(200, vh - 90);
      p.style.width = Math.max(200, Math.min(sz.w, maxW)) + 'px';
      p.style.height = Math.max(200, Math.min(sz.h, maxH)) + 'px';
    }
    const btn = el('notebookBtn');
    if (btn) btn.classList.add('open');
    ed.focus();
    try {
      const range = document.createRange();
      range.selectNodeContents(ed);
      range.collapse(false);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (e) { /* ignore */ }
  }

  // 保存：本地保存富文本；内容有变化时静默追加一行到「记事本」工作表（日期时间 + 纯文本）
  function saveNotebook(closeAfter) {
    const ed = editorEl();
    if (!ed) return;
    const html = ed.innerHTML || '';
    const text = currentText();
    lsSetHtml(html);
    if (!text) {
      lastSyncedText = '';
      lsSetSynced('');
    } else if (text !== lastSyncedText) {
      const prev = lastSyncedText;
      lastSyncedText = text;
      try {
        fetch('/api/feishu/note', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: text })
        }).then(r => r.json()).then(j => {
          if (j && j.ok) {
            lsSetSynced(text);
          } else if (lastSyncedText === text) {
            lastSyncedText = prev;
          }
        }).catch(() => { if (lastSyncedText === text) lastSyncedText = prev; });
      } catch (e) { lastSyncedText = prev; }
    }
    if (closeAfter) hidePanel();
  }

  function togglePanel() {
    if (isOpen()) saveNotebook(true);
    else openPanel();
  }

  /* ---------- 置顶固定开关 ---------- */
  function togglePin() {
    pinned = !pinned;
    applyPinState();
    lsSaveUi({ pinned: pinned });
  }

  /* ---------- 拖动浮窗（按住顶部栏拖动） ---------- */
  function bindDrag() {
    const p = el(PANEL_ID);
    const head = el('nbHead');
    if (!p || !head) return;
    let drag = null;
    head.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      if (e.target.closest('button, input, select, a, label')) return;
      const rect = p.getBoundingClientRect();
      drag = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
      p.style.left = rect.left + 'px';
      p.style.top = rect.top + 'px';
      p.style.right = 'auto';
      p.classList.add('dragging');
      e.preventDefault();
    });
    document.addEventListener('mousemove', e => {
      if (!drag || !isOpen()) return;
      const w = p.offsetWidth || 440;
      const vw = window.innerWidth || 1200;
      const vh = window.innerHeight || 800;
      let x = e.clientX - drag.dx;
      let y = e.clientY - drag.dy;
      x = Math.max(80 - w, Math.min(vw - 80, x));
      y = Math.max(4, Math.min(vh - 36, y));
      p.style.left = x + 'px';
      p.style.top = y + 'px';
    });
    document.addEventListener('mouseup', () => {
      if (!drag) return;
      drag = null;
      p.classList.remove('dragging');
      lsSaveUi({ x: parseFloat(p.style.left) || 0, y: parseFloat(p.style.top) || 0 });
    });
  }

  /* ---------- 富文本工具栏 ---------- */
  function storeSelection() {
    try {
      const ed = editorEl();
      const sel = window.getSelection();
      if (!ed || !sel || !sel.rangeCount) return;
      const r = sel.getRangeAt(0);
      if (ed.contains(r.commonAncestorContainer)) savedRange = r.cloneRange();
    } catch (e) { /* ignore */ }
  }

  function restoreSelection() {
    const ed = editorEl();
    if (!ed) return;
    ed.focus();
    if (!savedRange) return;
    try {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(savedRange);
    } catch (e) { /* ignore */ }
  }

  function bindToolbar() {
    const tb = el('nbToolbar');
    if (!tb) return;
    // 点工具按钮时保持编辑区的选区不丢失
    tb.addEventListener('mousedown', e => {
      if (e.target.closest('.nb-tool')) e.preventDefault();
    });
    tb.addEventListener('click', e => {
      const b = e.target.closest('.nb-tool');
      if (!b || !isOpen()) return;
      const cmd = b.getAttribute('data-cmd');
      restoreSelection();
      try {
        if (cmd === 'removeFormat') {
          document.execCommand('removeFormat', false, null);
          document.execCommand('unlink', false, null);
        } else {
          document.execCommand(cmd, false, null);
        }
      } catch (err) { /* ignore */ }
      storeSelection();
    });
    const fc = el('nbForeColor');
    if (fc) fc.addEventListener('input', () => {
      if (!isOpen()) return;
      restoreSelection();
      try {
        document.execCommand('styleWithCSS', false, true);
        document.execCommand('foreColor', false, fc.value);
      } catch (e) { /* ignore */ }
      storeSelection();
    });
    const hc = el('nbHiliteColor');
    if (hc) hc.addEventListener('input', () => {
      if (!isOpen()) return;
      restoreSelection();
      try {
        document.execCommand('styleWithCSS', false, true);
        document.execCommand('hiliteColor', false, hc.value);
      } catch (e) { /* ignore */ }
      storeSelection();
    });
    const fs = el('nbFontSize');
    if (fs) fs.addEventListener('change', () => {
      if (!isOpen() || !fs.value) return;
      restoreSelection();
      try { document.execCommand('fontSize', false, fs.value); } catch (e) { /* ignore */ }
      fs.value = '';
      storeSelection();
    });
  }

  function initNotebook() {
    const btn = el('notebookBtn');
    if (btn) btn.addEventListener('click', e => { e.stopPropagation(); togglePanel(); });
    const close = el('notebookClose');
    if (close) close.addEventListener('click', () => saveNotebook(true));
    const pin = el('nbPin');
    if (pin) pin.addEventListener('click', e => { e.stopPropagation(); togglePin(); });
    bindToolbar();
    bindDrag();
    try { document.execCommand('styleWithCSS', false, true); } catch (e) { /* ignore */ }
    document.addEventListener('selectionchange', () => { if (isOpen()) storeSelection(); });
    // 点击面板外任意位置：自动保存；未置顶时收起，置顶固定时保持显示
    document.addEventListener('mousedown', e => {
      if (!isOpen()) return;
      const p = el(PANEL_ID);
      const b = el('notebookBtn');
      if (p && p.contains(e.target)) return;
      if (b && b.contains(e.target)) return;
      saveNotebook(!pinned);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && isOpen()) saveNotebook(true);
    });
    // 记录手动拖动右下角调整后的尺寸
    if (typeof ResizeObserver !== 'undefined') {
      const p = el(PANEL_ID);
      if (p) {
        let timer = null;
        const ro = new ResizeObserver(() => {
          if (!isOpen()) return;
          clearTimeout(timer);
          timer = setTimeout(() => {
            if (!isOpen()) return;
            const w = Math.round(p.offsetWidth), h = Math.round(p.offsetHeight);
            if (w >= 200 && h >= 200) lsSetSize({ w: w, h: h });
          }, 200);
        });
        ro.observe(p);
      }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initNotebook);
  else initNotebook();

  W.notebook = { open: openPanel, save: saveNotebook };
})();
