(function () {
  'use strict';
  const D = window.LectureLens;
  const Storage = window.LectureLensStorage;
  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
  const app = $('#app');
  let state = D.emptyState();
  let settings = D.loadSettings();
  let ui = {
    view: 'dashboard', noteId: null, detailTab: 'structured', query: '', subject: '全部',
    sort: 'new', reviewIndex: 0, reviewQueue: [], revealed: false, reviewDone: false,
    annotationTool: 'pen', annotationColor: '#ffd54f', annotationWidth: 4,
    draftStyle: null, stylePreviewNote: null, recording: false, audioBlob: null,
    transcript: '', detectedLanguage: '', recognition: null, mediaRecorder: null, chunks: [],
    importSummary: '', selectMode: false
  };
  const libs = { katex: false, tesseract: false, mermaid: false };
  const libPromises = {};

  async function persist(message, target = state) {
    target.updatedAt = new Date().toISOString();
    try {
      const result = await Storage.saveState(target);
      const savedNotes = new Map((result.state?.notes || []).map(note => [note.id, note]));
      target.notes.forEach(note => {
        const saved = savedNotes.get(note.id);
        if (!saved) return;
        note.assetId = saved.assetId || '';
        if (saved.image) note.image = saved.image;
        else delete note.image;
      });
      if (target !== state) state = target;
    } catch (e) {
      toast('本地保存失败：' + e.message, true);
      return false;
    }
    if (message) toast(message);
    return true;
  }
  let toastTimer;
  function toast(message, isError = false) {
    const el = $('#toast');
    el.textContent = message;
    el.className = 'show' + (isError ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.className = '', 3800);
  }
  function importSummaryMarkup() {
    return ui.importSummary ? `<div class="import-summary" role="status"><span>${D.esc(ui.importSummary)}</span><button class="text-button" data-action="dismiss-import-summary" aria-label="关闭导入汇总">×</button></div>` : '';
  }
  function loadScript(url, globalName) {
    if (window[globalName]) return Promise.resolve(true);
    if (libPromises[globalName]) return libPromises[globalName];
    libPromises[globalName] = new Promise(resolve => {
      const script = document.createElement('script');
      script.src = url; script.async = true;
      let settled = false;
      const done = ok => { if (!settled) { settled = true; resolve(ok); } };
      script.onload = () => {
        const ok = !!window[globalName];
        done(ok);
        if (ok) activateLibrary(globalName);
      };
      script.onerror = () => done(false);
      setTimeout(() => done(!!window[globalName]), 20000);
      document.head.appendChild(script);
    });
    return libPromises[globalName];
  }
  function activateLibrary(name) {
    if (name === 'katex' && window.katex) { libs.katex = true; renderMath(); }
    if (name === 'mermaid' && window.mermaid) {
      libs.mermaid = true;
      try { window.mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral', fontFamily: 'system-ui, sans-serif' }); } catch {}
      renderDiagrams();
    }
    if (name === 'Tesseract' && window.Tesseract) libs.tesseract = true;
  }
  async function loadMath() {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = 'https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css';
    css.onerror = () => {}; document.head.appendChild(css);
    libs.katex = await loadScript('https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js', 'katex');
    activateLibrary('katex');
  }
  async function loadMermaid() {
    libs.mermaid = await loadScript('https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js', 'mermaid');
    if (libs.mermaid) {
      try { window.mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral', fontFamily: 'system-ui, sans-serif' }); } catch {}
      renderDiagrams();
    }
  }
  async function loadTesseract() {
    libs.tesseract = await loadScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js', 'Tesseract');
    return libs.tesseract;
  }
  function renderMath(parent = document) {
    if (!libs.katex || !window.katex) return;
    $$('.math', parent).forEach(el => {
      if (el.dataset.rendered) return;
      try { window.katex.render(el.textContent, el, { throwOnError: false, displayMode: el.dataset.display === 'true' }); el.dataset.rendered = '1'; }
      catch { el.textContent = el.dataset.raw || el.textContent; }
    });
  }
  function mathCode(value, display = false) {
    return `<code class="math" data-display="${display}" data-raw="${D.esc(value)}">${D.esc(value)}</code>`;
  }
  function renderDiagrams() {
    if (!$$('.mermaid-source').length) return;
    if (!libs.mermaid) { loadMermaid(); return; }
    if (!window.mermaid) return;
    $$('.mermaid-source').forEach(async el => {
      if (el.dataset.rendered) return;
      el.dataset.rendered = '1';
      const raw = el.dataset.source;
      try {
        const { svg } = await window.mermaid.render('graph-' + D.uid(), raw);
        el.innerHTML = svg;
      } catch {
        el.innerHTML = `<div class="diagram-fallback">知识图暂不可用，以下为原始结构<br><pre>${D.esc(raw)}</pre></div>`;
      }
    });
  }
  function diagram(source) {
    return `<div class="mermaid-source" data-source="${D.esc(source)}">${window.mermaid ? '' : `<pre class="diagram-fallback">${D.esc(source)}</pre>`}</div>`;
  }
  function icon(name) {
    const paths = {
      plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
      image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.5"/><path d="m3 17 5-5 4 4 3-3 6 6"/>',
      copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>',
      trash: '<path d="M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/>',
      download: '<path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/>', back: '<path d="m15 5-7 7 7 7"/>',
      mic: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/>',
      spark: '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/>',
      edit: '<path d="m4 16-1 5 5-1L20 8l-4-4Z"/><path d="m14 6 4 4"/>',
      undo: '<path d="M9 7 4 12l5 5M4 12h9a6 6 0 0 1 6 6"/>'
    };
    return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.plus}</svg>`;
  }
  function navigate(view, noteId) {
    ui.view = view;
    if (noteId !== undefined) ui.noteId = noteId;
    if (view === 'review') resetReview();
    if (view === 'settings') ui.draftStyle = null;
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function render() {
    $$('.main-nav button').forEach(b => b.classList.toggle('active', b.dataset.view === ui.view));
    const views = { dashboard: renderDashboard, timeline: renderTimeline, detail: renderDetail, review: renderReview, settings: renderSettings };
    app.innerHTML = importSummaryMarkup() + (views[ui.view] || renderDashboard)();
    postRender();
  }
  function postRender() {
    renderMath(app);
    renderDiagrams();
    hydrateNoteImages();
    lazyLoadImages();
    if (ui.view === 'detail' && ui.detailTab === 'handwriting') renderHandwrittenView();
    if (ui.view === 'detail' && ui.detailTab === 'photo') setupPhotoEditor();
  }
  function currentNote() { return state.notes.find(n => n.id === ui.noteId); }
  function subjectList(extra = []) {
    const names = [...D.SUBJECTS.filter(s => s !== '其他'), ...(state.customSubjects || []).map(s => s.name), ...extra];
    return [...new Set(names.map(s => String(s || '').trim()).filter(Boolean)), '其他'];
  }
  function subjectOptions(selected, extra = []) {
    return subjectList(extra).map(s => `<option value="${D.esc(s)}" ${s === selected ? 'selected' : ''}>${D.esc(s)}</option>`).join('');
  }
  function noteSubject(note) {
    return subjectList(state.notes.map(n => n.subject)).includes(note.subject) ? note.subject : D.normalizeSubject(note.subject, state.customSubjects);
  }
  function dueCount() {
    const cards = D.makeCards(state.notes, state.cardReviews);
    return cards.filter(card => card.review.due <= D.today()).length;
  }
  function reviewStats() {
    const history = Object.values(state.cardReviews || {}).flatMap(r => r.history || []);
    const correct = history.filter(h => h.q >= 3).length;
    const dates = [...new Set(history.map(h => h.at.slice(0, 10)))].sort().reverse();
    let streak = 0;
    if (dates.length) {
      const cursor = new Date();
      if (dates[0] !== D.today()) cursor.setDate(cursor.getDate() - 1);
      if (dates[0] === cursor.toISOString().slice(0, 10)) {
        for (const date of dates) {
          if (date === cursor.toISOString().slice(0, 10)) { streak++; cursor.setDate(cursor.getDate() - 1); }
          else if (streak) break;
        }
      }
    }
    return { accuracy: history.length ? Math.round(correct / history.length * 100) : 0, streak };
  }
  function renderDashboard() {
    const recent = [...state.notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 4);
    const samples = D.sampleDefinitions;
    return `
      <section class="hero">
        <div class="hero-copy">
          <span class="eyebrow">照片优先 · 本地保存 · 无需注册</span>
          <h1>拍下黑板，<br><em>留下真正有用的笔记。</em></h1>
          <p>LectureLens 从已有照片里提炼核心，讲清 WHY。照片、公式和复习都留在你的浏览器里。</p>
          <div class="button-row">
            <button class="button primary large" data-action="import">${icon('image')} 批量导入照片</button>
          </div>
          <form id="dashboardSearch" class="hero-search" role="search"><label class="search-box">${icon('search')}<input id="dashboardSearchInput" aria-label="搜索全部笔记" placeholder="搜索笔记或照片原文…" autocomplete="off"></label><button class="button ghost" type="submit">搜索</button></form>
        </div>
        <div class="hero-note" aria-hidden="true">
          <div class="tape"></div><span>今日课堂</span><strong>∵ 变化</strong><strong>→ 变化率</strong><p>① 看结构<br>② 选法则<br>③ 查内层</p><small>LectureLens / 核心概念</small>
        </div>
      </section>
      <section class="stats-grid" aria-label="学习统计">
        <div class="stat accent"><span>待复习卡片</span><strong>${dueCount()}</strong><small><button class="text-button" data-view="review">去复习 →</button></small></div>
      </section>
      <section class="section">
        <div class="section-head"><div><span class="eyebrow">不用配 Key，先试一下</span><h2>从一张示例黑板开始</h2></div></div>
        <div class="sample-grid">
          ${samples.map((s, i) => `<button class="sample-card" data-action="sample" data-id="${s.id}">
            <img data-src="${s.asset}" alt="${D.esc(s.title)}示例黑板照片" loading="lazy" decoding="async">
            <div><span class="subject-pill">${s.subject}</span><h3>${D.esc(s.title)}</h3><p>预计算笔记 · 即点即用</p><span class="sample-arrow">打开笔记 →</span></div>
          </button>`).join('')}
        </div>
      </section>
      <section class="section">
        <div class="section-head"><h2>最近笔记</h2><button class="text-button" data-view="timeline">查看全部 →</button></div>
        ${recent.length ? `<div class="note-list">${recent.map(noteCard).join('')}</div>` : emptyNotes()}
      </section>
      <section class="local-banner"><strong>你的数据只属于你</strong><p>笔记保存在浏览器 IndexedDB，容量取决于设备与浏览器。换设备或清理浏览器前，请到设置导出完整备份 JSON。无云同步。</p><button class="text-button" data-view="settings">备份与限制 →</button></section>
    `;
  }
  function emptyNotes(filtered = false) { return filtered ? `<div class="empty-state">${icon('search')}<h3>没有匹配的笔记，换个关键词试试</h3></div>` : `<div class="empty-state">${icon('image')}<h3>还没有笔记</h3><p>导入一张黑板照片，或先打开上方示例。</p></div>`; }
  function noteImageMarkup(note, placeholder = 'image') {
    if (note.image) return `<img src="${note.image}" alt="" loading="lazy">`;
    if (note.assetId) return `<img data-note-image="${D.esc(note.assetId)}" alt="" loading="lazy">`;
    return `<div class="note-placeholder">${icon(note.type === 'recording' ? 'mic' : placeholder)}</div>`;
  }
  async function hydrateNoteImages() {
    await Promise.all($$('[data-note-image]').map(async img => {
      try { img.src = await Storage.getAssetUrl(img.dataset.noteImage); }
      catch { img.style.display = 'none'; }
    }));
  }
  function lazyLoadImages() {
    const images = $$('img[data-src]');
    if (!images.length) return;
    if (!('IntersectionObserver' in window)) { images.forEach(img => { img.src = img.dataset.src; delete img.dataset.src; }); return; }
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        const img = entry.target;
        img.src = img.dataset.src;
        delete img.dataset.src;
        observer.unobserve(img);
      });
    });
    images.forEach(img => observer.observe(img));
  }
  function noteCard(note) {
    return `<button class="note-card" data-action="open-note" data-id="${note.id}">
      ${noteImageMarkup(note)}
      <div class="note-card-body"><div class="meta-row"><span class="subject-pill ${subjectClass(note.subject)}">${D.esc(note.subject)}</span><time>${D.esc(note.date)}</time></div><h3>${D.esc(note.title)}</h3><p>${D.esc(note.summary || note.points[0] || '暂无摘要')}</p><div class="tag-row">${note.tags.slice(0, 3).map(t => `<span class="tag">${D.esc(t)}</span>`).join('')}</div></div>
    </button>`;
  }
  function subjectClass(subject) { return 'subject-' + (subjectList(state.notes.map(n => n.subject)).includes(subject) ? subject : D.normalizeSubject(subject, state.customSubjects)); }
  function renderTimeline() {
    const subjects = ['全部', ...new Set(state.notes.map(n => n.subject))];
    return `<section class="page-head"><div><span class="eyebrow">LIBRARY</span><h1>全部笔记</h1></div><div class="button-row"><button class="button primary" data-action="import">${icon('plus')} 导入</button><button class="button ghost small" data-action="record">${icon('mic')} 录音转写</button></div></section>
      <div class="toolbar"><label class="search-box">${icon('search')}<input id="timelineSearch" placeholder="搜索标题、标签、公式、照片原文…" value="${D.esc(ui.query)}" autocomplete="off"></label><div class="toolbar-selects"><select id="subjectFilter" aria-label="按科目筛选">${subjects.map(s => `<option ${ui.subject === s ? 'selected' : ''}>${D.esc(s)}</option>`).join('')}</select><select id="sortOrder" aria-label="排序"><option value="new" ${ui.sort === 'new' ? 'selected' : ''}>最新优先</option><option value="old" ${ui.sort === 'old' ? 'selected' : ''}>最早优先</option></select></div><button class="button ghost small" data-action="toggle-select-mode">${ui.selectMode ? '完成' : '选择'}</button></div>
      ${ui.selectMode ? '<div class="batch-bar"><span id="selectionCount">已选 0 篇</span><input id="batchTags" placeholder="批量标签，用逗号分隔"><button class="button small ghost" data-action="batch-tags">添加标签</button><button class="button small ghost" data-action="export-selected">导出所选</button></div>' : ''}
      <div id="timelineResults" class="${ui.selectMode ? 'selection-mode' : ''}">${timelineResults()}</div>`;
  }
  function timelineResults() {
    const results = ui.query.trim() ? D.searchNotes(state.notes, ui.query) : state.notes.map(note => ({ note, photoHit: false }));
    if (ui.subject !== '全部') {
      for (let i = results.length - 1; i >= 0; i--) if (results[i].note.subject !== ui.subject) results.splice(i, 1);
    }
    results.sort((a, b) => ui.sort === 'new' ? b.note.date.localeCompare(a.note.date) : a.note.date.localeCompare(b.note.date));
    if (!results.length) return emptyNotes(Boolean(ui.query.trim()) || ui.subject !== '全部');
    const groups = {};
    results.forEach(result => {
      const date = result.note.date;
      const group = date === D.today() ? '今天' : date >= D.addDays(D.today(), -6) ? '本周' : '更早';
      (groups[group] ||= []).push(result);
    });
    return Object.entries(groups).map(([group, items]) => `<section class="timeline-group"><h2 class="timeline-label">${group}<span>${items.length}</span></h2><div class="note-list">${items.map(({ note, photoHit }) => `<div class="note-card-wrap"><label class="select-note"><input type="checkbox" data-select-note="${note.id}" aria-label="选择${D.esc(note.title)}"></label><button class="note-card" data-action="open-note" data-id="${note.id}">
      ${noteImageMarkup(note, 'edit')}<div class="note-card-body"><div class="meta-row"><span class="subject-pill">${D.esc(note.subject)}</span><time>${D.esc(note.date)}</time></div><h3>${D.esc(note.title)}</h3><p>${D.esc(note.summary || note.points[0] || '暂无摘要')}</p>${photoHit ? '<span class="hit-label">照片原文命中</span>' : ''}<div class="tag-row">${note.tags.slice(0, 3).map(t => `<span class="tag">${D.esc(t)}</span>`).join('')}</div></div></button></div>`).join('')}</div></section>`).join('');
  }
  function renderDetail() {
    const note = currentNote();
    if (!note) return `<div class="empty-state"><h2>笔记不存在</h2><button class="button primary" data-view="timeline">返回全部笔记</button></div>`;
    return `<div class="detail-top"><button class="text-button" data-view="timeline">${icon('back')} 全部笔记</button><div class="detail-actions"><button class="icon-button" data-action="duplicate" title="复制">${icon('copy')}</button><button class="icon-button" data-action="export-note" title="导出 Markdown">${icon('download')}</button><button class="icon-button danger" data-action="delete-note" title="删除">${icon('trash')}</button></div></div>
      <header class="detail-head"><div class="meta-row"><select id="noteSubject" class="subject-select" aria-label="笔记科目">${subjectOptions(note.subject, state.notes.map(n => n.subject))}</select><time>${D.esc(note.date)}</time>${note.type === 'recording' ? `<span class="source-pill">转写自录音</span>` : ''}</div><h1 class="editable-item editable-title"><span contenteditable="plaintext-only" spellcheck="false" data-field="title" aria-label="编辑笔记标题">${D.esc(note.title)}</span>${contentControls('title')}</h1><div class="tag-row editable-tags">${note.tags.map(t => `<span class="tag">${D.esc(t)}<button data-action="remove-tag" data-tag="${D.esc(t)}" aria-label="移除标签">×</button></span>`).join('')}<input id="newTag" placeholder="+ 标签" maxlength="20"><button class="text-button" data-action="add-tag">添加</button></div></header>
      <div class="tabs" role="tablist"><button role="tab" aria-selected="${ui.detailTab === 'structured'}" data-action="tab" data-tab="structured">结构化笔记</button><button role="tab" aria-selected="${ui.detailTab === 'handwriting'}" data-action="tab" data-tab="handwriting">手写视图</button><button role="tab" aria-selected="${ui.detailTab === 'photo'}" data-action="tab" data-tab="photo">照片与批注</button></div>
      <div class="detail-content">${ui.detailTab === 'structured' ? structuredView(note) : ui.detailTab === 'handwriting' ? handwritingView(note) : photoView(note)}</div>`;
  }
  function contentControls(field, index = '') {
    return `<span class="content-actions"><button class="text-button tiny" data-action="save-content" data-field="${field}" data-index="${index}">保存</button>${['points', 'formulas'].includes(field) ? `<button class="text-button tiny danger" data-action="delete-content" data-field="${field}" data-index="${index}">删除</button>` : ''}</span>`;
  }
  function editableContent(value, field, index = '', placeholder = '点击编辑') {
    return `<span class="editable-item"><span contenteditable="plaintext-only" spellcheck="false" data-field="${field}" data-index="${index}" data-placeholder="${D.esc(placeholder)}" aria-label="${D.esc(placeholder)}">${D.esc(value)}</span>${contentControls(field, index)}</span>`;
  }
  function structuredView(note) {
    return `<div class="structured-grid answer-grid"><div class="main-column">
      <section class="paper-section"><div class="inline-heading"><h2>要点</h2><button class="text-button tiny" data-action="add-content" data-field="points">+ 添加要点</button></div>${note.points.length ? `<ol class="point-list">${note.points.map((p, i) => `<li>${editableContent(p, 'points', i, '编辑要点')}</li>`).join('')}</ol>` : '<p class="muted">暂无要点</p>'}</section>
      <section class="paper-section"><div class="inline-heading"><h2>公式</h2><button class="text-button tiny" data-action="add-content" data-field="formulas">+ 添加公式</button></div>${note.formulas.length ? `<div class="formula-list">${note.formulas.map((f, i) => `<div>${editableContent(f, 'formulas', i, '编辑公式')}</div>`).join('')}</div>` : '<p class="muted">暂无公式</p>'}</section>
      <section class="paper-section"><h2>一句话总结</h2>${editableContent(note.summary, 'summary', '', '补充一句话总结')}</section>
      ${note.type !== 'ai' ? '<section class="paper-section ai-upgrade"><h2>识别升级</h2><p class="muted">本地 OCR 可能识别错字。配置 Key 后可让 AI 按原照片重新整理。</p><button class="button ghost full" data-action="ai-reread">AI 重读升级完整版</button></section>' : ''}
      </div></div>
      <details class="more-details"><summary>更多</summary><div class="structured-grid">
      <div class="main-column">
      ${note.concepts ? `<section class="paper-section concept-section"><span class="section-kicker">只讲核心</span><h2>核心概念</h2><div class="concept-text">${D.esc(note.concepts).replace(/\n/g, '<br>')}</div></section>` : ''}
      ${note.mermaid ? `<section class="paper-section"><h2>知识图 / 解题步骤</h2>${diagram(note.mermaid)}</section>` : ''}
      </div><aside class="side-column">
        ${note.mistakes.length ? `<section class="paper-section warning-section"><h2>常见错误</h2><ul>${note.mistakes.map(x => `<li>${D.esc(x)}</li>`).join('')}</ul></section>` : ''}
        ${note.exam.length ? `<section class="paper-section exam-section"><h2>考试重点</h2><ul>${note.exam.map(x => `<li>${D.esc(x)}</li>`).join('')}</ul></section>` : ''}
        <section class="paper-section"><h2>原文与操作</h2><button class="button ghost full" data-action="toggle-ocr">${note.ocr ? '查看照片 / 转写原文' : '查看笔记'}</button><div id="ocrBox" class="ocr-box" hidden>${D.esc(note.ocr || '此笔记没有 OCR 原文。')}</div><button class="button ghost full" data-action="copy-plain">复制纯文本</button>${note.type === 'recording' ? `<label class="tiny muted">转写语言<select id="noteLanguage"><option ${note.language === '中文' ? 'selected' : ''}>中文</option><option ${note.language === '英文' ? 'selected' : ''}>英文</option><option ${note.language === '未确定' ? 'selected' : ''}>未确定</option></select></label><button class="button ghost full" data-action="regenerate-transcript">按此语言重新生成笔记</button>` : ''}<button class="button ghost full" data-action="export-note">导出 Markdown</button><p class="tiny muted">来源：${note.type === 'sample' ? '内置示例' : note.type === 'recording' ? '录音转写' : (note.assetId || note.image) ? '本地照片' : '手动笔记'}</p></section>
      </aside></div></details>`;
  }
  function activeStyle(note) {
    const key = noteSubject(note);
    return (state.subjectStyles[key] || D.DEFAULT_STYLE);
  }
  function handwritingView(note) {
    const key = noteSubject(note);
    const current = ui.tempStyleSubject && ui.tempStyleSubject !== key ? ui.tempStyleSubject : key;
    return `<div class="handwriting-toolbar"><div><span class="eyebrow">随机游走排版 · 非字体抖动</span><h2>当前：${D.esc(current)}风格</h2><p class="muted">按科目自动套用；临时预览不会覆盖已保存设置。</p></div><div class="button-row"><select id="previewStyle" aria-label="临时预览学科风格">${subjectOptions(current, state.notes.map(n => n.subject))}</select><button class="button primary" data-action="export-handwriting">导出 PNG</button></div></div>
      <div class="handwriting-notice">版式和密度能学得很像；本人字形无法 1:1 复刻，只能从字体库挑最接近的一款逼近。</div>
      <div class="canvas-shell"><canvas id="handwritingCanvas" aria-label="${D.esc(note.title)}手写笔记"></canvas></div>`;
  }
  function renderHandwrittenView() {
    const note = currentNote();
    const canvas = $('#handwritingCanvas');
    if (!note || !canvas) return;
    const subject = noteSubject(note);
    const key = ui.tempStyleSubject && ui.tempStyleSubject !== subject ? ui.tempStyleSubject : subject;
    D.drawHandwriting(canvas, note, state.subjectStyles[key] || D.DEFAULT_STYLE);
  }
  function photoView(note) {
    if (!(note.assetId || note.image)) return `<div class="empty-state"><h3>这篇笔记没有照片</h3><p>录音转写与手动笔记不包含原图。</p></div>`;
    return `<div class="annotation-toolbar"><div class="tool-group">${[['pen', '画笔'], ['highlight', '荧光笔'], ['arrow', '箭头'], ['note', '文字便利贴']].map(([v, label]) => `<button class="button small ${ui.annotationTool === v ? 'primary' : 'ghost'}" data-action="annotation-tool" data-tool="${v}">${label}</button>`).join('')}</div><label>颜色 <input type="color" id="annotationColor" value="${ui.annotationColor}"></label><label>粗细 <input type="range" id="annotationWidth" min="2" max="12" value="${ui.annotationWidth}"></label><button class="icon-button" data-action="annotation-undo" title="撤销">${icon('undo')}</button><button class="text-button danger" data-action="annotation-clear">清空</button><button class="button ghost small" data-action="export-annotated">导出合成 PNG</button></div>
      <p class="tiny muted">批注作为独立图层保存，不修改原图。支持手指和鼠标。</p><div class="photo-shell"><canvas id="annotationCanvas" aria-label="黑板照片批注画布"></canvas></div>`;
  }
  let photoCtxState = null;
  async function setupPhotoEditor() {
    const note = currentNote();
    const canvas = $('#annotationCanvas');
    if (!note || !(note.assetId || note.image) || !canvas) return;
    try {
      const src = note.image || await Storage.getAssetUrl(note.assetId);
      if (currentNote()?.id !== note.id) return;
      const img = new Image();
      img.onload = () => {
        const maxWidth = Math.min(900, window.innerWidth - 40);
        const scale = maxWidth / img.width;
        canvas.width = maxWidth * 2; canvas.height = img.height * scale * 2;
        canvas.style.width = maxWidth + 'px'; canvas.style.height = img.height * scale + 'px';
        const ctx = canvas.getContext('2d');
        photoCtxState = { note, img, canvas, ctx, drawing: false, current: null };
        drawAnnotations();
        canvas.onpointerdown = pointerDown;
        canvas.onpointermove = pointerMove;
        canvas.onpointerup = pointerUp;
        canvas.onpointercancel = pointerUp;
      };
      img.src = src;
    } catch (e) { toast('照片读取失败：' + e.message, true); }
  }
  function pointFromEvent(e) {
    const { canvas } = photoCtxState;
    const rect = canvas.getBoundingClientRect();
    return { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
  }
  function drawAnnotations() {
    const s = photoCtxState;
    if (!s) return;
    const { ctx, canvas, img, note } = s;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, canvas.width / 2, canvas.height / 2);
    ctx.drawImage(img, 0, 0, canvas.width / 2, canvas.height / 2);
    [...note.annotations, ...(s.current ? [s.current] : [])].forEach(a => drawAnnotation(ctx, a, canvas.width / 2, canvas.height / 2));
  }
  function drawAnnotation(ctx, a, width, height) {
    ctx.save(); ctx.strokeStyle = a.color; ctx.fillStyle = a.color; ctx.lineWidth = (a.width || 4) * width / 900; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.globalAlpha = a.tool === 'highlight' ? 0.38 : 1;
    const points = a.points || [];
    if (a.tool === 'note') {
      const x = a.x * width, y = a.y * height;
      ctx.font = `${Math.max(14, 22 * width / 900)}px system-ui`; ctx.globalAlpha = 0.92;
      const metrics = ctx.measureText(a.text || '便利贴');
      ctx.fillStyle = '#fff1a8'; ctx.fillRect(x, y, Math.min(width - x, metrics.width + 24), 42 * width / 900);
      ctx.fillStyle = '#4b4638'; ctx.fillText(a.text || '便利贴', x + 8, y + 27 * width / 900);
    } else if (a.tool === 'arrow' && points.length > 1) {
      const p0 = points[0], p1 = points.at(-1), angle = Math.atan2((p1.y - p0.y) * height, (p1.x - p0.x) * width);
      ctx.beginPath(); ctx.moveTo(p0.x * width, p0.y * height); ctx.lineTo(p1.x * width, p1.y * height); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(p1.x * width, p1.y * height); ctx.lineTo(p1.x * width - 16 * Math.cos(angle - 0.5), p1.y * height - 16 * Math.sin(angle - 0.5)); ctx.moveTo(p1.x * width, p1.y * height); ctx.lineTo(p1.x * width - 16 * Math.cos(angle + 0.5), p1.y * height - 16 * Math.sin(angle + 0.5)); ctx.stroke();
    } else if (points.length) {
      ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p.x * width, p.y * height) : ctx.moveTo(p.x * width, p.y * height)); ctx.stroke();
    }
    ctx.restore();
  }
  function pointerDown(e) {
    if (!photoCtxState) return;
    e.preventDefault();
    const p = pointFromEvent(e);
    if (ui.annotationTool === 'note') {
      const value = prompt('写一句批注（只做重点提醒）：', '');
      if (value?.trim()) { currentNote().annotations.push({ tool: 'note', x: p.x, y: p.y, text: value.trim().slice(0, 60) }); persist(); drawAnnotations(); }
      return;
    }
    photoCtxState.canvas.setPointerCapture(e.pointerId);
    photoCtxState.drawing = true;
    photoCtxState.current = { tool: ui.annotationTool, color: ui.annotationColor, width: ui.annotationWidth, points: [p] };
    drawAnnotations();
  }
  function pointerMove(e) {
    if (!photoCtxState?.drawing) return;
    e.preventDefault();
    photoCtxState.current.points.push(pointFromEvent(e));
    drawAnnotations();
  }
  function pointerUp(e) {
    if (!photoCtxState?.drawing) return;
    photoCtxState.drawing = false;
    const a = photoCtxState.current;
    photoCtxState.current = null;
    if (a?.points.length) { currentNote().annotations.push(a); persist(); }
    drawAnnotations();
  }
  function renderReview() {
    const stats = reviewStats();
    if (!state.notes.some(n => n.points.length || n.formulas.length)) return `<section class="page-head"><h1>复习</h1></section><div class="empty-state"><h3>还没有可出题的笔记</h3><p>先导入示例，或导入自己的课堂笔记。</p><button class="button primary" data-view="dashboard">去仪表盘</button></div>`;
    const cards = D.makeCards(state.notes, state.cardReviews);
    if (!cards.length) return `<div class="empty-state"><h3>暂时没有符合规则的真实题目</h3><p>选择题必须有同科其他笔记的真实概念作错误选项；不会编造。</p></div>`;
    const card = ui.reviewQueue[ui.reviewIndex];
    const total = ui.reviewQueue.length;
    return `<section class="page-head"><div><span class="eyebrow">SUPERMEMO SM-2 · WOZNIAK, 1990</span><h1>每日复习</h1></div><div class="review-stats"><span>今日到期 <b>${dueCount()}</b></span><span>正确率 <b>${stats.accuracy}%</b></span><span>连续学习 <b>${stats.streak} 天</b></span></div></section>
      <div class="sm2-formula">EF′ = EF + (0.1 − (5−q) × (0.08 + (5−q) × 0.02))，EF 下限 1.3。q &lt; 3：n=0、I=1；n=0→1 天、n=1→6 天、n≥2→round(上一间隔×EF′)。每日只推到期卡 + 最多 5 张新卡。</div>
      ${ui.reviewDone || !card ? `<div class="review-complete"><span class="big-check">✓</span><h2>今日队列完成</h2><p>你已经复习 ${total} 张卡片。间隔完全按 SM-2 计算。</p><button class="button primary" data-action="restart-review">再看一遍队列</button><button class="button ghost" data-view="timeline">浏览笔记</button></div>` : `<div class="review-card"><div class="review-progress"><span>第 ${ui.reviewIndex + 1} / ${total} 张</span><span>${card.type === 'choice' ? '概念选择' : '公式填空'}</span></div><div class="progress-track"><i style="width:${(ui.reviewIndex + 1) / total * 100}%"></i></div><h2 class="review-question">${D.esc(card.question).replace(/\n/g, '<br>')}</h2>
      ${card.options && !ui.revealed ? `<div class="choice-grid">${card.options.map((o, i) => `<button data-action="choose-answer" data-value="${D.esc(o)}">${String.fromCharCode(65 + i)}. ${D.esc(o)}</button>`).join('')}</div>` : ''}
      ${!ui.revealed ? `<button class="button primary large full" data-action="reveal">显示答案</button>` : `<div class="answer-box"><span>答案${ui.choiceCorrect === false ? ' · 刚才的选择不正确，请按 SM-2 自评' : ''}</span><p>${card.type === 'formula' ? mathCode(card.answer, true) : D.esc(card.answer)}</p><small>${D.esc(card.context)}</small></div><div class="grade-grid">${[['again', 'Again', 0], ['hard', 'Hard', 3], ['good', 'Good', 4], ['easy', 'Easy', 5]].map(([key, label, q]) => { const p = D.preview(card.review, q); return `<button class="grade ${key}" data-action="grade" data-quality="${q}"><b>${label}</b><span>q=${q}</span><strong>${p.I} 天</strong><small>EF ${p.EF.toFixed(2)}</small></button>`; }).join('')}</div>`}
      </div>`}`;
  }
  function resetReview() {
    ui.reviewIndex = 0; ui.revealed = false; ui.reviewDone = false;
    ui.reviewQueue = D.dailyQueue(state.notes, D.makeCards(state.notes, state.cardReviews), 5);
  }
  function renderSettings() {
    const profile = state.profile;
    return `<section class="page-head"><div><span class="eyebrow">SETTINGS</span><h1>设置与本地数据</h1></div></section>
      <div class="settings-grid">
        <section class="settings-card"><h2>视觉模型</h2><p class="muted">沿用 OpenAI 兼容接口。API key 只存当前浏览器，不会发往其他服务。</p><form id="aiForm"><label>Endpoint<input id="endpoint" type="url" placeholder="https://api.example.com/v1/chat/completions" value="${D.esc(settings.endpoint)}"></label><label>模型名<input id="model" placeholder="gpt-4o-mini" value="${D.esc(settings.model)}"></label><label>API key<input id="apiKey" type="password" autocomplete="off" placeholder="sk-…" value="${D.esc(settings.apiKey)}"></label><button class="button primary">保存模型设置</button></form><div class="library-status"><span>公式 ${libs.katex ? '已加载' : '待加载'}</span><span>OCR ${libs.tesseract ? '已加载' : '待加载'}</span><span>知识图 ${libs.mermaid ? '已加载' : '待加载'}</span></div><button class="text-button" data-action="reload-libs">重新异步加载可选库</button></section>
        <section class="settings-card"><h2>录音转写</h2><p class="muted">优先浏览器语音识别；不可用时使用下方 Whisper 兼容接口。Whisper 不传 language，自动识别语言。</p><form id="whisperForm"><label>Whisper endpoint<input id="whisperEndpoint" type="url" placeholder="https://api.example.com/v1/audio/transcriptions" value="${D.esc(settings.whisperEndpoint)}"></label><label>模型名<input id="whisperModel" value="${D.esc(settings.whisperModel)}"></label><label>API key<input id="whisperKey" type="password" autocomplete="off" value="${D.esc(settings.apiKey)}"></label><button class="button ghost">保存转写设置</button></form><p class="tiny muted">录音须先征得老师同意，不得偷录。只保存转写文字，不保存音频文件。</p></section>
        ${customSubjectSettings()}
        <section class="settings-card"><h2>备份与导出</h2><p class="muted">完整备份包含笔记、标签、压缩照片、风格画像、学科风格与复习进度。导入可完整恢复。</p><div class="button-row"><button class="button primary" data-action="backup">导出完整 JSON</button><button class="button ghost" data-action="import-backup">导入备份</button><button class="button ghost" data-action="export-all-md">全部导出 Markdown</button><button class="button ghost" data-action="export-anki">导出 Anki TSV</button></div><p class="tiny muted">笔记存于浏览器 IndexedDB，API key 存在 localStorage；换设备靠完整备份 JSON。无云同步。风格画像也只在本地保存。</p></section>
        <section class="settings-card open-source"><h2>开源与透明</h2><p>LectureLens 使用 <strong>MIT 许可证</strong>：可自由使用、修改与分发，需保留版权和许可证声明。</p><div class="button-row"><a class="button ghost" href="README.md" target="_blank" rel="noopener">README</a><a class="button ghost" href="LICENSE" target="_blank" rel="noopener">LICENSE</a><a class="button ghost" href="https://github.com/your-name/lecturelens" target="_blank" rel="noopener" aria-label="GitHub 仓库占位地址">GitHub 仓库（占位）</a></div><p class="tiny muted">可选 KaTeX 异步加载，Mermaid 与 Tesseract.js 按需加载；CDN 不可达时降级显示，不会白屏。公式与知识图会迟后补渲染。</p></section>
      </div>
      ${styleSettings()}`;
  }
  function customSubjectSettings() {
    const custom = state.customSubjects || [];
    return `<section class="settings-card"><h2>我的科目</h2><p class="muted">添加课程名和 2–5 个关键词，用于导入归类与 AI 科目识别。</p><form id="customSubjectForm"><label>科目名<input id="customSubjectName" required maxlength="30" placeholder="例如：微观经济学"></label><label>关键词（逗号分隔，2 到 5 个）<input id="customSubjectKeywords" required placeholder="边际, 供需, 效用"></label><button class="button primary">添加科目</button></form><div class="custom-subject-list">${custom.map(item => `<div class="custom-subject-row"><div><strong>${D.esc(item.name)}</strong><p>${D.esc((item.keywords || []).join('、'))}</p></div><button class="text-button danger" data-action="delete-custom-subject" data-subject="${D.esc(item.name)}">删除</button></div>`).join('') || '<p class="tiny muted">还没有自定义科目。</p>'}</div></section>`;
  }
  function styleSettings() {
    const profile = state.profile || D.SAMPLE_STYLE;
    const draft = ui.draftStyle || profile;
    const selectedSubject = ui.styleSubject || subjectList()[0];
    return `<section class="section"><div class="section-head"><div><span class="eyebrow">MY WRITING STYLE</span><h2>我的笔记风格</h2><p class="muted">上传 3–5 张旧手写笔记，视觉模型只保存风格画像，不保存照片原图。</p></div><label class="button ghost file-button">上传 3–5 张学习风格<input type="file" id="styleImages" accept="image/*" multiple></label></div>
      <div class="builtin-style-sample"><img src="assets/math-handwriting-sample.png" alt="内置数学手写样本：中值定理与罗尔定理"><div><span class="eyebrow">内置样本 · 中值定理 / 罗尔定理</span><h3>稀疏、随性、铅笔浅灰</h3><p>空白纸，短语 + 公式，①②③ 编号，大括号分组，公式独占一行。一键套用后仍可手动微调。</p><button class="button primary" data-action="use-math-sample">一键套用数学样本风格</button></div></div>
      <div class="style-layout"><div class="settings-card"><h3>手动微调</h3>${styleControls(draft)}<div class="button-row"><button class="button primary" data-action="save-profile">保存我的风格</button></div><p class="tiny muted">密度也会改变内容：稀疏只写 3–4 条核心要点、不写小结；密集最多写 8–10 条真实细节，不会补写照片里没有的内容。</p></div><div class="settings-card"><h3>实时预览</h3><div class="canvas-shell small"><canvas id="stylePreviewCanvas"></canvas></div><p class="tiny muted">本人字形无法 1:1 复刻；这里选择最接近的字体逼近。数学默认即内置中值定理 / 罗尔定理样本风格：密度 2、工整度 2、空白纸、铅笔浅灰、短语 + 公式、①②③、大括号分组、公式独占一行。</p></div></div></section>
      <section class="section"><div class="section-head"><div><span class="eyebrow">SUBJECT STYLES</span><h2>按学科套用风格</h2></div><button class="button ghost" data-action="save-subject-style">保存当前调整到「${D.esc(selectedSubject)}」</button></div><div class="subject-style-tabs">${subjectList(state.notes.map(n => n.subject)).map(s => `<button class="subject-pill ${selectedSubject === s ? 'selected' : ''}" data-action="style-subject" data-subject="${s}">${s}</button>`).join('')}</div><div class="subject-style-list">${subjectList(state.notes.map(n => n.subject)).map(s => { const st = state.subjectStyles[s]; return `<div class="subject-style-row"><div><strong>${s}</strong><p>${st ? `密度 ${st.density}/5 · 工整 ${st.neatness}/5 · ${D.clone(D.INKS).find(i => i.value === st.ink)?.label || st.ink} · ${st.paper === 'blank' ? '空白' : st.paper === 'lined' ? '横线' : '方格'} · ${st.font}` : '未保存 · 使用默认风格'}</p></div><div class="button-row"><button class="text-button" data-action="switch-style" data-subject="${s}">切换</button><button class="text-button" data-action="overwrite-style" data-subject="${s}">覆盖</button><button class="text-button danger" data-action="delete-style" data-subject="${s}">删除</button></div></div>`; }).join('')}</div><p class="tiny muted">打开笔记时按科目自动套用；「高等数学」等名称会归类到对应学科。详情页可临时预览其他学科，不改保存设置。</p></section>`;
  }
  function styleControls(style) {
    return `<div class="slider-field"><label>稀疏 <span id="densityValue">${style.density}/5</span> 密集</label><input type="range" min="1" max="5" step="1" data-style="density" value="${style.density}"></div>
      <div class="slider-field"><label>随性 <span id="neatnessValue">${style.neatness}/5</span> 工整</label><input type="range" min="1" max="5" step="1" data-style="neatness" value="${style.neatness}"></div>
      <div class="slider-field"><label>字小 <span id="sizeValue">${style.size}px</span> 字大</label><input type="range" min="18" max="34" step="1" data-style="size" value="${style.size}"></div>
      <div class="field-grid"><label>墨水<select data-style="ink">${D.INKS.map(x => `<option value="${x.value}" ${style.ink === x.value ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label><label>纸<select data-style="paper">${D.PAPERS.map(x => `<option value="${x.value}" ${style.paper === x.value ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label><label>字迹<select data-style="font">${D.FONTS.map(x => `<option value="${x.value}" ${style.font === x.value ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label><label>要点符号<select data-style="bullets">${D.BULLETS.map(x => `<option ${style.bullets === x ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>倾斜度 <span id="slantValue">${style.slant}°</span><input type="range" min="-5" max="5" step="0.5" data-style="slant" value="${style.slant}"></label><label>行距 <span id="lineHeightValue">${style.lineHeight}px</span><input type="range" min="28" max="40" step="1" data-style="lineHeight" value="${style.lineHeight}"></label><label>详略<select data-style="detail"><option value="minimal" ${style.detail === 'minimal' ? 'selected' : ''}>只要核心</option><option value="short" ${style.detail === 'short' ? 'selected' : ''}>短语 + 公式</option><option value="full" ${style.detail === 'full' ? 'selected' : ''}>保留细节</option></select></label></div>`;
  }
  function postStyleRender() {
    renderSettings();
    const note = currentNote() || state.notes[0] || D.newNote({ title: '中值定理 / 罗尔定理', subject: subjectList()[0], points: ['连续 → 可微', 'f(a) = f(b)', '① 检查条件', '② 找 f′(c) = 0', '∴ 罗尔定理'], concepts: '罗尔定理\n∵ 端点等高\n→ 内部有水平切线', formulas: ['f′(c) = 0'], exam: ['先验证连续与可微'] });
    ui.stylePreviewNote = note;
    const canvas = $('#stylePreviewCanvas');
    if (canvas) D.drawHandwriting(canvas, note, ui.draftStyle);
  }
  function download(content, filename, type = 'text/plain;charset=utf-8') {
    const blob = content instanceof Blob ? content : new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function noteMarkdown(note) {
    return `# ${note.title}\n\n- 日期：${note.date}\n- 科目：${note.subject}\n- 标签：${note.tags.join('、')}\n\n## 核心概念\n${note.concepts || '—'}\n\n## 要点\n${note.points.map((p, i) => `${i + 1}. ${p}`).join('\n')}\n\n## 公式\n${note.formulas.map(f => '$$' + f + '$$').join('\n\n')}\n\n## 总结\n${note.summary || '—'}\n\n## 常见错误\n${note.mistakes.map(x => '- ' + x).join('\n') || '—'}\n\n## 考试重点\n${note.exam.map(x => '- ' + x).join('\n') || '—'}\n\n## 照片 / 转写原文\n${note.ocr || '—'}\n`;
  }
  function allMarkdown() { return state.notes.map(noteMarkdown).join('\n\n---\n\n'); }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); toast('已复制'); }
    catch { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); toast('已复制'); }
  }
  function closeModal() { $('#modalRoot').innerHTML = ''; }
  function modal(title, body, footer = '') {
    $('#modalRoot').innerHTML = `<div class="modal-backdrop" data-action="close-modal"><section class="modal" role="dialog" aria-modal="true" aria-label="${D.esc(title)}" data-modal-content><header><h2>${D.esc(title)}</h2><button class="icon-button" data-action="close-modal" aria-label="关闭">×</button></header><div class="modal-body">${body}</div>${footer ? `<footer>${footer}</footer>` : ''}</section></div>`;
    setTimeout(() => $('.modal input, .modal button')?.focus(), 20);
  }
  function openImport() {
    modal('批量导入课堂照片', `<div class="import-actions"><label class="button primary file-button">拍黑板<input id="cameraPhoto" type="file" accept="image/*" capture="environment" hidden></label><label class="button ghost file-button">从相册选<input id="photoFiles" type="file" accept="image/*" multiple hidden></label></div><label class="check-line"><input type="checkbox" id="importAI" checked> 配好 Key 时，用 AI 重读并建议科目与标签（不配则用本地 OCR + 规则）</label><p class="tiny muted">选择照片后自动开始，科目自动归类，标签由规则或 AI 生成。照片压缩后保存在浏览器 IndexedDB，文件日期优先作为时间戳。</p>`);
    const start = files => { if (files.length) runImport(files); };
    $('#cameraPhoto').onchange = e => start([...e.target.files]);
    $('#photoFiles').onchange = e => start([...e.target.files]);
  }
  async function runImport(files) {
    const useAI = $('#importAI')?.checked && settings.apiKey;
    if (!settings.apiKey) toast('未配 Key：已用规则生成简版笔记');
    modal('正在整理', `<div class="progress-track"><i id="importProgress" class="indeterminate"></i></div><p id="importStatus">准备本地压缩…</p><p class="tiny muted">OCR 在浏览器本地运行；第一次使用需要下载语言数据。</p>`);
    const imported = [];
    let lowQuality = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      $('#importStatus').textContent = `第 ${i + 1}/${files.length} 张：${file.name}`;
      try {
        const image = await D.compressFile(file);
        let ocr = '';
        if (await loadTesseract() && window.Tesseract) {
          $('#importStatus').textContent = `第 ${i + 1}/${files.length} 张：正在准备本地 OCR…`;
          const progress = $('#importProgress');
          progress.classList.add('indeterminate');
          try {
            const worker = await Tesseract.createWorker('eng+chi_sim', 1, { logger: m => {
              const status = { 'loading tesseract core': '正在加载 OCR 引擎…', 'loading language traineddata': '正在下载中文与英文识别数据…', 'initializing api': '正在初始化本地 OCR…' }[m.status];
              if (status) $('#importStatus').textContent = `第 ${i + 1}/${files.length} 张：${status}`;
              if (m.status === 'recognizing text') {
                progress.classList.remove('indeterminate');
                progress.style.width = `${(i + 0.1 + m.progress * 0.8) / files.length * 100}%`;
              }
            } });
            const result = await worker.recognize(image);
            ocr = result.data.text;
            await worker.terminate();
          } catch { ocr = ''; toast('OCR 库不可达，已用文件名生成简版笔记', true); }
        } else toast('OCR 库不可达，已降级生成简版笔记', true);
        const sourceText = ocr || file.name.replace(/\.[^.]+$/, '');
        const subject = D.normalizeSubject(sourceText.replace(/\s+/g, ''), state.customSubjects);
        let fields = D.extractRules(sourceText, subject);
        if (useAI && settings.endpoint && settings.model) {
          try { fields = await aiReadImage(image, subject); } catch (e) { toast('AI 读取失败，保留本地简版：' + e.message, true); }
        }
        const note = D.newNote({ ...fields, subject: D.normalizeSubject(fields.subject || subject, state.customSubjects), image, ocr, type: 'photo', date: (file.lastModified ? new Date(file.lastModified) : new Date()).toISOString().slice(0, 10) });
        const nextState = { ...state, notes: [note, ...state.notes] };
        if (!await persist('', nextState)) {
          if (note.assetId) await Storage.deleteAsset(note.assetId).catch(() => {});
          continue;
        }
        imported.push(note);
        if (ocr.replace(/\s+/g, '').length < 40) lowQuality++;
        $('#importProgress').classList.remove('indeterminate');
        $('#importProgress').style.width = `${(i + 1) / files.length * 100}%`;
      } catch (e) { toast(`无法导入 ${file.name}：${e.message || '图片无法解码，请换一张 JPG、PNG 或 WebP 图片'}`, true); }
    }
    ui.query = '';
    ui.subject = '全部';
    ui.selectMode = false;
    ui.importSummary = imported.length
      ? `已导入 ${imported.length} 篇${lowQuality ? `，${lowQuality} 篇识别质量偏低` : ''}${imported.length === 1 ? '，已打开笔记详情' : ''}`
      : '没有导入成功，请换一张照片重试';
    closeModal();
    navigate(imported.length === 1 ? 'detail' : 'timeline', imported[0]?.id);
  }
  async function openSample(id) {
    const definition = D.sampleDefinitions.find(s => s.id === id);
    if (!definition) return;
    toast('正在准备示例…');
    try {
      const note = await D.buildSample(definition);
      state.notes.unshift(note);
      if (await persist()) navigate('detail', note.id);
    } catch { toast('示例图片读取失败，请通过 HTTP 服务打开', true); }
  }
  async function apiChat(messages, json = false) {
    if (!settings.apiKey || !settings.endpoint || !settings.model) throw new Error('请先在设置区填写视觉接口 endpoint、模型名和 API key');
    let endpoint = settings.endpoint.trim();
    if (!/\/chat\/completions\/?$/.test(endpoint)) endpoint = endpoint.replace(/\/$/, '') + '/chat/completions';
    const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + settings.apiKey }, body: JSON.stringify({ model: settings.model, messages, temperature: 0.2, ...(json ? { response_format: { type: 'json_object' } } : {}) }) });
    if (!response.ok) throw new Error(`模型接口 ${response.status}`);
    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (Array.isArray(content)) return content.map(c => c.text || '').join('');
    if (!content) throw new Error('模型没有返回内容');
    return content;
  }
  function parseAIJson(content) {
    const clean = content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    const start = clean.indexOf('{'), end = clean.lastIndexOf('}');
    const data = JSON.parse(clean.slice(start, end + 1));
    return {
      title: String(data.title || '课堂笔记').slice(0, 100), subject: D.normalizeSubject(data.subject, state.customSubjects),
      tags: Array.isArray(data.tags) ? data.tags.map(String).slice(0, 12) : [],
      points: (Array.isArray(data.points) ? data.points : []).map(String).filter(Boolean).slice(0, 10),
      formulas: (Array.isArray(data.formulas) ? data.formulas : []).map(String).slice(0, 12),
      summary: String(data.summary || ''), mistakes: (Array.isArray(data.mistakes) ? data.mistakes : []).map(String),
      exam: (Array.isArray(data.exam) ? data.exam : []).map(String), concepts: String(data.concepts || ''),
      mermaid: String(data.mermaid || '').replace(/^```(?:mermaid)?\s*/i, '').replace(/\s*```$/, '')
    };
  }
  const AI_PROMPT = `你是课堂笔记整理者。只根据给定内容提炼，绝不补充照片或原文没有的事实。输出 JSON 对象，字段：title,subject,tags,points,formulas(LaTeX),summary,mistakes,exam,concepts,mermaid。points 3-10 条；concepts 用短语、∵ ∴ → ①②③ 讲 WHY，不堆教科书长句。mermaid 若适用，用 flowchart TD 表示概念下挂定义法则例子或解题步骤。公式必须按 LaTeX 存。`;
  function subjectPrompt(subject) {
    return `科目清单：${subjectList().join('、')}。请只从清单中选一个最贴切的科目填入 subject 字段；都不贴切时填“其他”。\n科目提示：${subject}`;
  }
  async function aiReadImage(image, subject) {
    const content = await apiChat([{ role: 'user', content: [{ type: 'text', text: AI_PROMPT + '\n' + subjectPrompt(subject) }, { type: 'image_url', image_url: { url: image } }] }], true);
    return parseAIJson(content);
  }
  async function aiReadText(text, subject, language = '') {
    const content = await apiChat([{ role: 'user', text: AI_PROMPT + `\n${subjectPrompt(subject)}。${language ? '识别语言：' + language : ''}\n课堂原文：\n${text}` }], true);
    return parseAIJson(content);
  }
  async function aiReread(note) {
    if (!settings.apiKey) return toast('未配 Key：保留本地 OCR 与规则简版。设置 Key 后可升级。', true);
    if (!(note.assetId || note.image)) return toast('这篇笔记没有照片；可用录音或手动编辑', true);
    toast('AI 正在重读照片…');
    try {
      const image = note.image || await Storage.getAssetDataUrl(note.assetId);
      const fields = await aiReadImage(image, note.subject);
      Object.assign(note, fields, { type: 'ai', ocr: note.ocr, updatedAt: new Date().toISOString() });
      persist('已升级为 AI 完整版'); render();
    }
    catch (e) { toast(e.message, true); }
  }
  function detectLanguage(text) {
    return /[\u3400-\u9fff]/.test(text) ? '中文' : /[a-zA-Z]{3}/.test(text) ? '英文' : '未确定';
  }
  function openRecording() {
    ui.transcript = ''; ui.audioBlob = null; ui.detectedLanguage = ''; ui.chunks = [];
    modal('录音转写', `<div class="consent-warning"><strong>录音须先征得老师同意，不得偷录。</strong><p>只保存转写文字，不保存音频文件。语音识别优先使用浏览器能力。</p></div><label class="check-line"><input type="checkbox" id="recordConsent"> 我已征得老师同意</label><div class="record-panel"><button class="record-button" id="recordButton" data-action="toggle-record">开始录音</button><p id="recordStatus">尚未录音</p></div><label class="button ghost full file-button">或上传已有录音<input type="file" id="audioFile" accept="audio/*"></label><div id="transcriptArea"></div><p class="tiny muted">自动判断中文 / 英文；识别错可在完成后手动改一次，再重新生成笔记。</p>`);
    $('#audioFile').onchange = e => { ui.audioBlob = e.target.files[0]; $('#recordStatus').textContent = '已选择录音文件，音频仅暂存在内存。'; };
  }
  async function toggleRecord() {
    if (ui.recording) { ui.mediaRecorder?.stop(); (ui.recognitions || []).forEach(r => { try { r.stop(); } catch {} }); return; }
    if (!$('#recordConsent')?.checked) return toast('请先确认已征得老师同意', true);
    if (!navigator.mediaDevices?.getUserMedia) return toast('浏览器不支持录音，请上传已有录音', true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      ui.chunks = [];
      ui.mediaRecorder = new MediaRecorder(stream);
      ui.mediaRecorder.ondataavailable = e => { if (e.data.size) ui.chunks.push(e.data); };
      ui.mediaRecorder.onstop = () => { stream.getTracks().forEach(t => t.stop()); ui.audioBlob = new Blob(ui.chunks, { type: ui.mediaRecorder.mimeType }); ui.recording = false; (ui.recognitions || []).forEach(r => { try { r.stop(); } catch {} }); $('#recordButton').textContent = '重新录音'; $('#recordStatus').textContent = ui.transcript ? '录音结束，正在整理转写…' : '录音结束。若浏览器未识别，将尝试 Whisper。'; if (!ui.transcript) transcribeAudio(ui.audioBlob); };
      ui.mediaRecorder.start(); ui.recording = true;
      $('#recordButton').textContent = '停止录音'; $('#recordStatus').textContent = '正在录音…';
      startSpeechRecognition();
    } catch { toast('无法访问麦克风，请检查权限或改用上传录音', true); }
  }
  function startSpeechRecognition() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { $('#recordStatus').textContent = '浏览器无自动语音识别，将使用 Whisper（需已配置）。'; return; }
    ui.recognitions = [];
    const finals = {};
    const confidences = {};
    ['zh-CN', 'en-US'].forEach(lang => {
      const recognition = new SR();
      ui.recognitions.push(recognition);
      recognition.continuous = true; recognition.interimResults = true; recognition.lang = lang;
      recognition.onresult = e => {
        let finalText = '', interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const result = e.results[i];
          if (result.isFinal) finalText += result[0].transcript;
          else interim += result[0].transcript;
          if (result.isFinal) confidences[lang] = Math.max(confidences[lang] || 0, result[0].confidence || 0);
        }
        if (finalText) {
          finals[lang] = ((finals[lang] || '') + ' ' + finalText).trim();
          const best = Object.keys(finals).sort((a, b) => (confidences[b] || 0) - (confidences[a] || 0))[0];
          ui.transcript = finals[best];
          ui.detectedLanguage = detectLanguage(ui.transcript);
          showTranscript();
        }
        if (interim) $('#recordStatus').textContent = `并行识别 ${lang === 'zh-CN' ? '中文' : '英文'}：${interim.slice(-70)}`;
      };
      recognition.onerror = () => {};
      try { recognition.start(); } catch {}
    });
    $('#recordStatus').textContent = '正在并行识别中文 / 英文，将自动选择置信度更高的结果…';
  }
  function showTranscript() {
    const box = $('#transcriptArea');
    if (!box) return;
    ui.detectedLanguage = detectLanguage(ui.transcript);
    box.innerHTML = `<h3>转写结果 <span class="subject-pill">${ui.detectedLanguage}</span></h3><textarea id="transcriptText" rows="7">${D.esc(ui.transcript)}</textarea><label>识别语言<select id="languageSelect"><option ${ui.detectedLanguage === '中文' ? 'selected' : ''}>中文</option><option ${ui.detectedLanguage === '英文' ? 'selected' : ''}>英文</option><option ${ui.detectedLanguage === '未确定' ? 'selected' : ''}>未确定</option></select></label><label>科目<select id="transcriptSubject">${subjectOptions('', state.notes.map(n => n.subject))}</select></label><button class="button primary full" data-action="finish-transcript">生成结构化笔记</button>`;
  }
  async function transcribeAudio(blob) {
    if (!settings.whisperEndpoint || !settings.apiKey) { $('#recordStatus').textContent = '浏览器识别不可用，且未配置 Whisper 兼容接口。'; return; }
    $('#recordStatus').textContent = 'Whisper 正在自动识别语言…';
    const form = new FormData(); form.append('file', blob, 'recording.webm'); form.append('model', settings.whisperModel || 'whisper-1');
    try {
      const response = await fetch(settings.whisperEndpoint, { method: 'POST', headers: { Authorization: 'Bearer ' + settings.apiKey }, body: form });
      if (!response.ok) throw new Error('Whisper ' + response.status);
      const data = await response.json(); ui.transcript = data.text || ''; ui.detectedLanguage = detectLanguage(ui.transcript);
      showTranscript(); $('#recordStatus').textContent = '转写完成，语言：' + ui.detectedLanguage;
    } catch (e) { $('#recordStatus').textContent = 'Whisper 转写失败：' + e.message; }
  }
  async function finishTranscript() {
    const text = $('#transcriptText')?.value.trim();
    if (!text) return toast('没有可整理的转写文字', true);
    ui.transcript = text; ui.detectedLanguage = $('#languageSelect').value;
    const subject = $('#transcriptSubject').value;
    modal('生成笔记', '<div class="loading-spinner"></div><p>正在按课堂原文提炼核心…</p>');
    let fields = D.extractRules(text, subject);
    if (settings.apiKey && settings.endpoint && settings.model) {
      try { fields = await aiReadText(text, subject, ui.detectedLanguage); } catch (e) { toast('AI 不可用，使用规则简版：' + e.message, true); }
    } else toast('未配 Key：已用规则生成简版笔记');
    const note = D.newNote({ ...fields, subject, ocr: text, type: 'recording', language: ui.detectedLanguage, title: fields.title || '课堂转写' });
    state.notes.unshift(note); persist(); closeModal(); navigate('detail', note.id);
  }
  async function regenerateTranscript(note) {
    const language = $('#noteLanguage')?.value || note.language;
    if (!note.ocr) return toast('没有可重新整理的转写原文', true);
    toast('正在按修正后的语言重新生成…');
    let fields = D.extractRules(note.ocr, note.subject);
    if (settings.apiKey && settings.endpoint && settings.model) {
      try { fields = await aiReadText(note.ocr, note.subject, language); }
      catch (e) { toast('AI 不可用，保留规则简版：' + e.message, true); }
    }
    Object.assign(note, fields, { subject: D.normalizeSubject(fields.subject || note.subject, state.customSubjects), language, ocr: note.ocr, updatedAt: new Date().toISOString() });
    persist('已按修正语言重新生成'); render();
  }
  async function learnStyle(files) {
    if (files.length < 3 || files.length > 5) return toast('请选择 3–5 张旧手写笔记', true);
    if (!settings.apiKey || !settings.endpoint || !settings.model) return toast('学习风格需要已配置的视觉模型；也可直接手动微调', true);
    toast('正在分析风格，照片不会保存…');
    const images = await Promise.all([...files].map(file => D.compressFile(file)));
    const prompt = `分析这些手写笔记的整体风格。只输出 JSON：density(1-5),neatness(1-5),size(18-34),lineHeight(28-40),slant(-5到5),ink,paper(blank/lined/grid),font(KaiTi/STKaiti/FangSong/Comic Sans MS/Segoe Print/Microsoft YaHei),bullets(①②③/•/–/∴/→),detail(minimal/short/full)。只存画像，不保存照片。`;
    try {
      const content = await apiChat([{ role: 'user', content: [{ type: 'text', text: prompt }, ...images.map(url => ({ type: 'image_url', image_url: { url } }))] }], true);
      const clean = content.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
      const p = JSON.parse(clean.slice(clean.indexOf('{'), clean.lastIndexOf('}') + 1));
      state.profile = { density: Number(p.density) || 3, neatness: Number(p.neatness) || 3, size: Number(p.size) || 24, lineHeight: Number(p.lineHeight) || 34, slant: Number(p.slant) || 0, ink: p.ink || '#243c73', paper: ['blank', 'lined', 'grid'].includes(p.paper) ? p.paper : 'blank', font: D.FONTS.some(f => f.value === p.font) ? p.font : 'KaiTi', bullets: D.BULLETS.includes(p.bullets) ? p.bullets : '①②③', detail: ['minimal', 'short', 'full'].includes(p.detail) ? p.detail : 'short' };
      ui.draftStyle = state.profile; persist('风格画像已保存（未保存照片）'); render();
    } catch (e) { toast('风格分析失败：' + e.message, true); }
  }
  async function exportBackup() {
    try {
      const backupState = D.clone(state);
      await Promise.all(backupState.notes.map(async note => {
        if (!note.image && note.assetId) note.image = await Storage.getAssetDataUrl(note.assetId);
        delete note.assetId;
      }));
      const data = { app: 'LectureLens', version: 1, exportedAt: new Date().toISOString(), data: backupState, settings: { ...settings, apiKey: settings.apiKey } };
      download(JSON.stringify(data, null, 2), `LectureLens-backup-${D.today()}.json`, 'application/json');
    } catch (e) { toast('备份失败：' + e.message, true); }
  }
  async function importBackup(file) {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const incoming = parsed.data || parsed;
      if (!incoming || !Array.isArray(incoming.notes)) throw new Error('不是有效的 LectureLens 备份');
      if (incoming.notes.some(n => !n || typeof n.id !== 'string' || !/^[A-Za-z0-9:_-]+$/.test(n.id))) throw new Error('备份包含无效的笔记 ID');
      const safeStyle = style => ({
        density: Math.max(1, Math.min(5, Number(style.density) || 3)), neatness: Math.max(1, Math.min(5, Number(style.neatness) || 3)),
        size: Math.max(18, Math.min(34, Number(style.size) || 24)), lineHeight: Math.max(28, Math.min(40, Number(style.lineHeight) || 34)),
        slant: Math.max(-5, Math.min(5, Number(style.slant) || 0)), ink: /^#[0-9a-f]{6}$/i.test(style.ink || '') ? style.ink : '#77736c',
        paper: ['blank', 'lined', 'grid'].includes(style.paper) ? style.paper : 'blank', font: D.FONTS.some(f => f.value === style.font) ? style.font : 'KaiTi',
        bullets: D.BULLETS.includes(style.bullets) ? style.bullets : '①②③', detail: ['minimal', 'short', 'full'].includes(style.detail) ? style.detail : 'short'
      });
      if (!confirm(`将用备份恢复 ${incoming.notes.length} 篇笔记、风格与复习进度。当前数据会被替换，是否继续？`)) return;
      const nextState = { ...D.emptyState(), ...incoming };
      nextState.notes = nextState.notes.map(n => {
        const note = D.newNote(n);
        ['tags', 'points', 'formulas', 'mistakes', 'exam'].forEach(key => note[key] = Array.isArray(n[key]) ? n[key].map(String) : []);
        note.annotations = Array.isArray(n.annotations) ? n.annotations.filter(a => a && typeof a === 'object').slice(0, 500) : [];
        note.image = /^data:image\/(jpeg|png|webp);base64,/i.test(n.image || '') ? n.image : '';
        delete note.assetId;
        return note;
      });
      nextState.profile = nextState.profile ? safeStyle(nextState.profile) : null;
      nextState.subjectStyles = Object.fromEntries([...new Set([...D.SUBJECTS, ...(nextState.customSubjects || []).map(s => s.name), ...nextState.notes.map(n => n.subject)])].map(s => [s, nextState.subjectStyles?.[s] ? safeStyle(nextState.subjectStyles[s]) : null]).filter(([, style]) => style));
      nextState.cardReviews = nextState.cardReviews && typeof nextState.cardReviews === 'object' ? Object.fromEntries(Object.entries(nextState.cardReviews).filter(([id, r]) => /^[A-Za-z0-9:_-]+$/.test(id) && r && typeof r === 'object').map(([id, r]) => [id, { ...D.newReview(), ...r, EF: Number(r.EF) || 2.5, n: Number(r.n) || 0, I: Number(r.I) || 0, reps: Number(r.reps) || 0, history: Array.isArray(r.history) ? r.history.slice(-365) : [] }])) : {};
      let saved;
      try { saved = await Storage.saveState(nextState); }
      catch { throw new Error('本地保存失败，恢复未完成'); }
      state = saved.state;
      if (parsed.settings) {
        settings = { ...settings, ...parsed.settings };
        try { D.saveSettings(settings); }
        catch { toast('笔记已恢复，但设置保存失败', true); closeModal(); render(); return; }
      }
      closeModal(); render(); toast('完整备份已恢复');
    } catch (e) { toast('导入失败：' + e.message, true); }
  }
  function exportAnki() {
    const cards = D.makeCards(state.notes, state.cardReviews);
    const rows = cards.map(c => [c.question.replace(/\t|\n/g, ' '), c.answer.replace(/\t|\n/g, ' ')]);
    download(rows.map(r => r.join('\t')).join('\n'), 'LectureLens-Anki.tsv', 'text/tab-separated-values;charset=utf-8');
    toast(`已导出 ${rows.length} 张卡片`);
  }
  async function saveEditableContent(editor) {
    const note = currentNote();
    if (!note) return;
    const field = editor.dataset.field;
    const index = Number(editor.dataset.index);
    const value = editor.innerText.replace(/\r/g, '').trim();
    const previous = field === 'title' ? note.title : field === 'summary' ? note.summary : note[field][index];
    if (value === previous) return;
    if (!value && field !== 'summary') {
      editor.innerText = previous;
      return toast('内容不能为空', true);
    }
    if (field === 'title') note.title = value;
    else if (field === 'summary') note.summary = value;
    else note[field][index] = value;
    if (!await persist('内容已保存')) {
      if (field === 'title') note.title = previous;
      else if (field === 'summary') note.summary = previous;
      else note[field][index] = previous;
      editor.innerText = previous;
      return;
    }
    render();
  }
  function bindEvents() {
    document.addEventListener('click', async e => {
      const viewBtn = e.target.closest('[data-view]');
      if (viewBtn) return navigate(viewBtn.dataset.view);
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const note = currentNote();
      if (action === 'dismiss-import-summary') { ui.importSummary = ''; render(); return; }
      if (action === 'toggle-select-mode') { ui.selectMode = !ui.selectMode; render(); return; }
      if (action === 'close-modal') { if (e.target === btn || e.target.closest('[data-action="close-modal"]')?.classList.contains('icon-button')) closeModal(); return; }
      if (action === 'delete-custom-subject') {
        state.customSubjects = (state.customSubjects || []).filter(item => item.name !== btn.dataset.subject);
        if (await persist('自定义科目已删除')) render();
        return;
      }
      if (action === 'import') return openImport();
      if (action === 'record') return openRecording();
      if (action === 'sample') return openSample(btn.dataset.id);
      if (action === 'open-note') return navigate('detail', btn.dataset.id);
      if (action === 'tab') { ui.detailTab = btn.dataset.tab; return render(); }
      if (action === 'duplicate' && note) {
        const copy = D.newNote({ ...D.clone(note), id: D.uid(), title: note.title + '（副本）', createdAt: new Date().toISOString(), image: note.image || '', assetId: '' });
        try {
          if (note.assetId && !copy.image) {
            copy.assetId = `asset_${copy.id}`;
            await Storage.copyAsset(note.assetId, copy.assetId, copy.id);
          }
        } catch (e) { toast('图片复制失败：' + e.message, true); return; }
        state.notes.unshift(copy);
        if (!await persist('已复制笔记')) { state.notes = state.notes.filter(n => n.id !== copy.id); if (copy.assetId) await Storage.deleteAsset(copy.assetId).catch(() => {}); return; }
        return navigate('detail', copy.id);
      }
      if (action === 'delete-note' && note) {
        if (confirm(`删除《${note.title}》？此操作不可撤销，建议先导出备份。`)) {
          const assetId = note.assetId;
          const noteIndex = state.notes.findIndex(n => n.id === note.id);
          state.notes = state.notes.filter(n => n.id !== note.id);
          if (!await persist('笔记已删除')) { state.notes.splice(noteIndex, 0, note); return; }
          try { await Storage.deleteAsset(assetId); } catch { /* 已删除的孤立图片不占 state 空间，后续清理即可 */ }
          navigate('timeline');
        }
        return;
      }
      if (action === 'export-note' && note) return download(noteMarkdown(note), note.title + '.md');
      if (action === 'copy-plain' && note) return copyText(noteMarkdown(note).replace(/[#*$`]/g, ''));
      if (action === 'ai-reread' && note) return aiReread(note);
      if (action === 'regenerate-transcript' && note) return regenerateTranscript(note);
      if (action === 'toggle-ocr') { const box = $('#ocrBox'); if (box) box.hidden = !box.hidden; return; }
      if (action === 'save-content' && note) { const editor = btn.closest('.editable-item')?.querySelector('[contenteditable]'); if (editor) saveEditableContent(editor); return; }
      if (action === 'delete-content' && note) {
        const field = btn.dataset.field, index = Number(btn.dataset.index);
        const [removed] = note[field].splice(index, 1);
        if (!await persist('内容已删除')) note[field].splice(index, 0, removed);
        else render();
        return;
      }
      if (action === 'add-content' && note) {
        const field = btn.dataset.field;
        const value = (field === 'formulas' ? prompt('输入公式，支持 LaTeX') : prompt('输入新要点'))?.trim();
        if (!value) return;
        note[field].push(value);
        if (!await persist('内容已添加')) note[field].pop();
        else render();
        return;
      }
      if (action === 'add-tag' && note) { const input = $('#newTag'); const tag = input.value.trim(); if (tag && !note.tags.includes(tag)) { note.tags.push(tag); persist(); render(); } input?.focus(); return; }
      if (action === 'remove-tag' && note) { note.tags = note.tags.filter(t => t !== btn.dataset.tag); persist(); render(); return; }
      if (action === 'export-handwriting') { const c = $('#handwritingCanvas'); if (c) { c.toBlob(blob => download(blob, note.title + '-手写.png')); toast('正在导出 PNG'); } return; }
      if (action === 'export-annotated') { const c = $('#annotationCanvas'); if (c) { c.toBlob(blob => download(blob, note.title + '-批注.png')); toast('正在合成导出 PNG'); } return; }
      if (action === 'annotation-tool') { ui.annotationTool = btn.dataset.tool; render(); return; }
      if (action === 'annotation-undo' && note) { note.annotations.pop(); persist(); drawAnnotations(); return; }
      if (action === 'annotation-clear' && note) { if (confirm('清空这篇笔记的全部批注？')) { note.annotations = []; persist(); drawAnnotations(); } return; }
      if (action === 'reveal') { ui.revealed = true; ui.choiceCorrect = null; render(); return; }
      if (action === 'choose-answer') { const card = ui.reviewQueue[ui.reviewIndex]; ui.revealed = true; ui.choiceCorrect = btn.dataset.value === card.answer; render(); return; }
      if (action === 'grade') { const card = ui.reviewQueue[ui.reviewIndex]; if (!card) return; state.cardReviews ||= {}; state.cardReviews[card.id] = D.grade(card.review, Number(btn.dataset.quality)); if (!await persist()) return; ui.reviewIndex++; ui.revealed = false; ui.choiceCorrect = null; if (ui.reviewIndex >= ui.reviewQueue.length) ui.reviewDone = true; render(); return; }
      if (action === 'restart-review') { resetReview(); render(); return; }
      if (action === 'toggle-record') return toggleRecord();
      if (action === 'finish-transcript') return finishTranscript();
      if (action === 'backup') return exportBackup();
      if (action === 'import-backup') { const input = document.createElement('input'); input.type = 'file'; input.id = 'backupInput'; input.accept = 'application/json'; input.onchange = () => importBackup(input.files[0]); input.click(); return; }
      if (action === 'export-all-md') return download(allMarkdown(), `LectureLens-all-${D.today()}.md`);
      if (action === 'export-anki') return exportAnki();
      if (action === 'batch-tags') { const selected = $$('[data-select-note]:checked').map(x => state.notes.find(n => n.id === x.dataset.selectNote)).filter(Boolean); const tags = $('#batchTags').value.split(/[,，]/).map(s => s.trim()).filter(Boolean); if (!selected.length || !tags.length) return toast('请选择笔记并填写标签', true); selected.forEach(n => n.tags = [...new Set([...n.tags, ...tags])]); persist('已批量添加标签'); render(); return; }
      if (action === 'export-selected') { const selected = $$('[data-select-note]:checked').map(x => state.notes.find(n => n.id === x.dataset.selectNote)).filter(Boolean); if (!selected.length) return toast('请先选择笔记', true); download(selected.map(noteMarkdown).join('\n---\n'), 'LectureLens-selected.md'); return; }
      if (action === 'reload-libs') { loadMath(); if ($('.mermaid-source')) loadMermaid(); toast('公式库已加载；OCR 将在导入照片时按需加载'); return; }
      if (action === 'save-profile') { state.profile = D.clone(ui.draftStyle || D.SAMPLE_STYLE); persist('我的风格已保存'); return; }
      if (action === 'use-math-sample') { ui.draftStyle = D.clone(D.SAMPLE_STYLE); postStyleRender(); toast('已套用数学样本风格'); return; }
      if (action === 'save-subject-style' || action === 'overwrite-style') { const subject = btn.dataset.subject || ui.styleSubject || subjectList()[0]; state.subjectStyles[subject] = D.clone(ui.draftStyle || state.profile || D.DEFAULT_STYLE); persist(`已保存「${subject}」风格`); render(); return; }
      if (action === 'style-subject') { ui.styleSubject = btn.dataset.subject; ui.draftStyle = D.clone(state.subjectStyles[ui.styleSubject] || state.profile || D.DEFAULT_STYLE); render(); return; }
      if (action === 'switch-style') { ui.styleSubject = btn.dataset.subject; ui.draftStyle = D.clone(state.subjectStyles[ui.styleSubject] || state.profile || D.DEFAULT_STYLE); render(); return; }
      if (action === 'delete-style') { delete state.subjectStyles[btn.dataset.subject]; persist('学科风格已删除，恢复默认'); render(); return; }
    });
    document.addEventListener('submit', async e => {
      if (e.target.id === 'customSubjectForm') {
        e.preventDefault();
        const name = $('#customSubjectName').value.trim();
        const keywords = [...new Set($('#customSubjectKeywords').value.split(/[,，]/).map(s => s.trim()).filter(Boolean))];
        if (!name) return toast('请输入科目名', true);
        if (keywords.length < 2 || keywords.length > 5) return toast('请填写 2 到 5 个关键词', true);
        if ((state.customSubjects || []).some(item => item.name === name)) return toast('这个自定义科目已经存在', true);
        state.customSubjects = [...(state.customSubjects || []), { name, keywords }];
        if (await persist('自定义科目已保存')) render();
        return;
      }
      if (e.target.id === 'dashboardSearch') {
        e.preventDefault();
        ui.query = $('#dashboardSearchInput').value.trim();
        ui.subject = '全部';
        navigate('timeline');
      }
      if (e.target.id === 'aiForm') { e.preventDefault(); settings.endpoint = $('#endpoint').value.trim(); settings.model = $('#model').value.trim(); settings.apiKey = $('#apiKey').value.trim(); D.saveSettings(settings); toast('模型设置已保存在本地'); }
      if (e.target.id === 'whisperForm') { e.preventDefault(); settings.whisperEndpoint = $('#whisperEndpoint').value.trim(); settings.whisperModel = $('#whisperModel').value.trim(); settings.apiKey = $('#whisperKey').value.trim(); D.saveSettings(settings); toast('转写设置已保存'); }
    });
    document.addEventListener('input', e => {
      if (e.target.id === 'timelineSearch') { ui.query = e.target.value; $('#timelineResults').innerHTML = timelineResults(); }
      if (e.target.dataset.style) {
        const key = e.target.dataset.style;
        ui.draftStyle ||= D.clone(D.SAMPLE_STYLE);
        ui.draftStyle[key] = e.target.type === 'range' ? Number(e.target.value) : e.target.value;
        const label = $(`#${key}Value`); if (label) label.textContent = e.target.value + (key === 'size' ? 'px' : key === 'slant' ? '°' : key === 'lineHeight' ? 'px' : '/5');
        const canvas = $('#stylePreviewCanvas'); if (canvas && ui.stylePreviewNote) D.drawHandwriting(canvas, ui.stylePreviewNote, ui.draftStyle);
      }
    });
    document.addEventListener('change', async e => {
      if (e.target.id === 'noteSubject' && currentNote()) {
        const note = currentNote(), previous = note.subject;
        note.subject = e.target.value;
        if (!await persist('科目已更新')) note.subject = previous;
        render();
        return;
      }
      if (e.target.id === 'subjectFilter') { ui.subject = e.target.value; render(); }
      if (e.target.id === 'sortOrder') { ui.sort = e.target.value; $('#timelineResults').innerHTML = timelineResults(); }
      if (e.target.matches('[data-select-note]')) $('#selectionCount').textContent = `已选 ${$$('[data-select-note]:checked').length} 篇`;
      if (e.target.id === 'previewStyle') { ui.tempStyleSubject = e.target.value; render(); }
      if (e.target.id === 'annotationColor') ui.annotationColor = e.target.value;
      if (e.target.id === 'annotationWidth') ui.annotationWidth = Number(e.target.value);
      if (e.target.id === 'styleImages') learnStyle(e.target.files);
      if (e.target.id === 'languageSelect') ui.detectedLanguage = e.target.value;
    });
    document.addEventListener('toggle', e => {
      if (e.target.matches('.more-details') && e.target.open) { renderMath(e.target); renderDiagrams(); }
    }, true);
    document.addEventListener('keydown', e => {
      if (e.target.id === 'newTag' && e.key === 'Enter') { e.preventDefault(); $('[data-action="add-tag"]').click(); }
      if (e.target.isContentEditable && e.key === 'Enter') { e.preventDefault(); e.target.closest('.editable-item')?.querySelector('[data-action="save-content"]')?.click(); }
      if (e.target.isContentEditable && e.key === 'Escape') { e.target.blur(); render(); }
      if (e.key === 'Escape') closeModal();
      if (e.target.id === 'transcriptText') ui.transcript = e.target.value;
    });
  }
  async function boot() {
    try {
      state = await Storage.loadState();
    } catch (e) {
      state = D.loadState();
      toast('IndexedDB 不可用，已读取旧数据；请导出备份。' + e.message, true);
    }
    bindEvents();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(() => {});
    render();
    setTimeout(() => loadMath(), 100);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
