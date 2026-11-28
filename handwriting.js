(function (root) {
  'use strict';
  const D = root.LectureLens;
  const FONTS = [
    { value: 'KaiTi', label: '楷体（最接近日常手写）' },
    { value: 'STKaiti', label: '华文楷体' },
    { value: 'FangSong', label: '仿宋（紧凑笔记）' },
    { value: 'Comic Sans MS', label: 'Comic Sans（圆润英文）' },
    { value: 'Segoe Print', label: 'Segoe Print（随性英文）' },
    { value: 'Microsoft YaHei', label: '微软雅黑（工整印刷感）' }
  ];
  const INKS = [
    { value: '#77736c', label: '铅笔浅灰' }, { value: '#243c73', label: '蓝黑墨水' },
    { value: '#26332f', label: '黑色墨水' }, { value: '#6f3540', label: '酒红墨水' },
    { value: '#2e6251', label: '墨绿墨水' }
  ];
  const PAPERS = [{ value: 'blank', label: '空白纸' }, { value: 'lined', label: '横线纸' }, { value: 'grid', label: '方格纸' }];
  const BULLETS = ['①②③', '•', '–', '∴', '→'];

  function rng(seedText) {
    let h = 2166136261;
    for (let i = 0; i < seedText.length; i++) { h ^= seedText.charCodeAt(i); h = Math.imul(h, 16777619); }
    return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  const plainFormula = s => String(s).replace(/\\text\{([^}]+)\}/g, '$1').replace(/\\times/g, '×').replace(/\\cdot/g, '·').replace(/\\geq/g, '≥').replace(/\\leq/g, '≤').replace(/\^\{([^}]+)\}/g, '^$1').replace(/[{}]/g, '').replace(/\\/g, '');
  function buildContent(note, style) {
    const max = style.density <= 2 ? 4 : style.density === 3 ? 6 : 10;
    let points = note.points.slice(0, max);
    if (style.density >= 4) {
      const extras = [...note.formulas.map(f => '公式：' + plainFormula(f)), ...note.mistakes.map(x => '易错：' + x), ...note.exam.map(x => '重点：' + x)];
      points = [...points, ...extras.filter(x => !points.includes(x))].slice(0, 10);
    }
    return { points, includeSummary: style.density >= 3 && !!note.summary };
  }

  function createHandwriting(note, style) {
    const canvas = document.createElement('canvas');
    drawHandwriting(canvas, note, style);
    return canvas;
  }
  function drawHandwriting(canvas, note, style) {
    const W = 840;
    const margin = 70;
    const maxWidth = W - margin * 2;
    const rand = rng(note.id + JSON.stringify(style));
    const content = buildContent(note, style);
    const measureCanvas = document.createElement('canvas');
    const mc = measureCanvas.getContext('2d');
    const fontSize = style.size + (style.density - 3) * 2;
    const ink = style.ink;
    const family = `${style.font}, KaiTi, serif`;
    const text = (value, size = fontSize) => { mc.font = `${size}px ${family}`; return String(value || ''); };
    const width = (value, size = fontSize) => mc.measureText(text(value, size)).width;
    const wrap = (value, size = fontSize) => {
      const words = String(value || '').split(/(\s+)/).filter(Boolean);
      const lines = [];
      let line = '';
      for (const word of words) {
        if (width(line + word, size) <= maxWidth || !line) line += word;
        else { lines.push(line.trim()); line = word.trimStart(); }
      }
      if (line) lines.push(line.trim());
      return lines.length ? lines : [''];
    };
    const blocks = [];
    blocks.push({ type: 'title', text: note.title, gap: 12 });
    blocks.push({ type: 'meta', text: `${note.date} · ${note.subject}${note.tags.length ? ' · ' + note.tags.join(' / ') : ''}`, gap: 8 });
    blocks.push({ type: 'heading', text: '核心概念', gap: 4 });
    if (note.concepts) blocks.push({ type: 'text', text: note.concepts, gap: 8 });
    if (content.points.length) blocks.push({ type: 'points', items: content.points, brace: content.points.length >= 3 && style.neatness <= 3, gap: 12 });
    if (note.formulas.length) {
      blocks.push({ type: 'heading', text: '公式', gap: 3 });
      note.formulas.forEach(formula => blocks.push({ type: 'formula', text: plainFormula(formula), gap: 5 }));
      blocks.push({ type: 'gap', text: '', gap: 8 });
    }
    if (note.mistakes.length && style.detail !== 'minimal') {
      blocks.push({ type: 'heading', text: '常见错误', gap: 3 });
      note.mistakes.forEach(item => blocks.push({ type: 'bullet', text: item, gap: 4 }));
    }
    if (note.exam.length) {
      blocks.push({ type: 'heading', text: '考试重点', gap: 3 });
      note.exam.forEach(item => blocks.push({ type: 'exam', text: item, gap: 7 }));
    }
    if (content.includeSummary) blocks.push({ type: 'summary', text: note.summary, gap: 8 });

    let lineHeight = style.lineHeight;
    let baselineAngle = style.slant * Math.PI / 180;
    let y = 60;
    const rows = [];
    const addRow = (value, type, indent = 0, boxed = false) => {
      rows.push({ value, type, indent, boxed, y, angle: baselineAngle, size: fontSize, lineHeight });
      baselineAngle += (rand() - 0.5) * 0.012 * (1.6 - style.neatness * 0.2);
      y += lineHeight;
      lineHeight = Math.max(28, Math.min(40, lineHeight + (rand() - 0.5) * 1.4));
    };
    for (const block of blocks) {
      y += block.gap;
      if (block.type === 'gap') continue;
      if (block.type === 'title') { addRow(block.text, 'title'); continue; }
      if (block.type === 'meta') { addRow(block.text, 'meta'); continue; }
      if (block.type === 'heading') { addRow(block.text, 'heading'); continue; }
      if (block.type === 'formula') { addRow(block.text, 'formula', 35); continue; }
      if (block.type === 'points') {
        block.items.forEach((item, i) => addRow(`${style.bullets.match(/[①②③④⑤⑥⑦⑧⑨]/)?.[i] || '•'}  ${item}`, 'point', block.brace ? 38 : 0));
        continue;
      }
      if (block.type === 'bullet' || block.type === 'exam' || block.type === 'summary') { addRow(`${block.type === 'summary' ? '∴ ' : '• '}${block.text}`, block.type, 0, block.type === 'exam'); continue; }
      String(block.text).split('\n').forEach(line => wrap(line).forEach(value => addRow(value, 'text')));
    }
    const height = Math.ceil(y + 60);
    canvas.width = W * 2;
    canvas.height = height * 2;
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);
    ctx.fillStyle = '#faf8f1';
    ctx.fillRect(0, 0, W, height);
    const paperRand = rng('paper-' + note.id);
    for (let i = 0; i < 1300; i++) {
      ctx.fillStyle = `rgba(90,75,50,${paperRand() * 0.025})`;
      ctx.fillRect(paperRand() * W, paperRand() * height, 1, 1);
    }
    if (style.paper === 'lined') {
      ctx.strokeStyle = '#cbd9e5'; ctx.lineWidth = 0.7;
      for (let ly = 45; ly < height; ly += 34) { ctx.beginPath(); ctx.moveTo(35, ly); ctx.lineTo(W - 35, ly); ctx.stroke(); }
    } else if (style.paper === 'grid') {
      ctx.strokeStyle = '#d6e0e8'; ctx.lineWidth = 0.6;
      for (let x = 35; x < W; x += 28) { ctx.beginPath(); ctx.moveTo(x, 25); ctx.lineTo(x, height); ctx.stroke(); }
      for (let ly = 25; ly < height; ly += 28) { ctx.beginPath(); ctx.moveTo(35, ly); ctx.lineTo(W - 35, ly); ctx.stroke(); }
    }
    const drawLine = (row, squeeze = 1) => {
      ctx.save();
      ctx.translate(margin + row.indent, row.y);
      ctx.rotate(row.angle);
      const size = row.type === 'title' ? row.size + 9 : row.type === 'heading' ? row.size + 3 : row.type === 'meta' ? Math.max(14, row.size - 8) : row.type === 'formula' ? row.size + 2 : row.size;
      ctx.font = `${size}px ${family}`;
      ctx.fillStyle = row.type === 'meta' ? '#99948a' : ink;
      ctx.globalAlpha = row.type === 'meta' ? 0.8 : 0.92;
      ctx.scale(squeeze, 1);
      let x = 0;
      const value = row.value;
      const tokens = value.match(/[\u4e00-\u9fff]|[A-Za-z0-9]+|\s+|./g) || [];
      for (let i = 0; i < tokens.length; i++) {
        const token = tokens[i];
        ctx.save();
        const dy = (rand() - 0.5) * (1.4 - style.neatness * 0.18);
        ctx.translate(x, dy);
        ctx.rotate((rand() - 0.5) * 0.025 * (2 - style.neatness * 0.25));
        ctx.fillText(token, 0, 0);
        ctx.restore();
        x += ctx.measureText(token).width;
      }
      ctx.restore();
    };
    rows.forEach((row, index) => {
      const rowWidth = width(row.value, row.type === 'title' ? row.size + 9 : row.type === 'heading' ? row.size + 3 : row.type === 'formula' ? row.size + 2 : row.type === 'meta' ? row.size - 8 : row.size);
      if (row.type === 'point' && rowWidth > maxWidth - row.indent - 15) drawLine(row, Math.max(0.72, (maxWidth - row.indent) / rowWidth));
      else drawLine(row);
      if (row.boxed) {
        const w = Math.min(maxWidth, rowWidth + 20);
        ctx.save(); ctx.strokeStyle = ink; ctx.globalAlpha = 0.8; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(margin - 7, row.y - row.size + 3); ctx.lineTo(margin + w, row.y - row.size + 1); ctx.lineTo(margin + w - 2, row.y + 7); ctx.lineTo(margin - 9, row.y + 8); ctx.closePath(); ctx.stroke(); ctx.restore();
      }
      if (row.type === 'point' && index === 2 && rand() > 0.45) {
        const arrowX = 34;
        ctx.save(); ctx.strokeStyle = ink; ctx.globalAlpha = 0.45; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(arrowX, row.y + 20); ctx.bezierCurveTo(arrowX + 14, row.y + 5, arrowX + 15, row.y + 40, arrowX + 5, row.y + 52); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(arrowX + 5, row.y + 52); ctx.lineTo(arrowX, row.y + 45); ctx.moveTo(arrowX + 5, row.y + 52); ctx.lineTo(arrowX + 11, row.y + 44); ctx.stroke(); ctx.restore();
      }
    });
    const pointRows = rows.filter(r => r.type === 'point');
    if (style.neatness <= 3 && pointRows.length >= 3) {
      ctx.save(); ctx.strokeStyle = ink; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.4;
      const top = pointRows[0].y - 20, bottom = pointRows[2].y + 9;
      ctx.beginPath(); ctx.moveTo(43, top); ctx.bezierCurveTo(29, top + 8, 29, bottom - 8, 43, bottom); ctx.stroke(); ctx.restore();
    }
    if (note.exam.length && rand() > 0.35) {
      ctx.save(); ctx.strokeStyle = '#a34e45'; ctx.globalAlpha = 0.35; ctx.lineWidth = 2;
      const y0 = rows.find(r => r.value === '考试重点')?.y;
      const examRows = rows.filter(r => r.type === 'exam');
      if (y0 && examRows.length) { ctx.beginPath(); ctx.ellipse(margin + maxWidth / 2, (y0 + examRows.at(-1).y) / 2, maxWidth / 2 + 8, (examRows.at(-1).y - y0) / 2 + 25, -0.012, 0, Math.PI * 2); ctx.stroke(); }
      ctx.restore();
    }
  }
  const api = { FONTS, INKS, PAPERS, BULLETS, createHandwriting, drawHandwriting, buildContent, plainFormula };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LectureLens = Object.assign(root.LectureLens || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
