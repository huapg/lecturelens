(function (root) {
  'use strict';
  // SM-2 (Wozniak, 1990): EF' = EF + (0.1 - (5-q) * (0.08 + (5-q) * 0.02)); EF >= 1.3.
  // q < 3: n=0, I=1. q >= 3: n=0 -> I=1; n=1 -> I=6; n>=2 -> I=round(previous I * EF').
  const QUALITY = { again: 0, hard: 3, good: 4, easy: 5 };
  function updateEF(EF, q) {
    return Math.max(1.3, EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  }
  function preview(review, q) {
    const nextEF = updateEF(review.EF, q);
    let n, I;
    if (q < 3) { n = 0; I = 1; }
    else if (review.n === 0) { n = 1; I = 1; }
    else if (review.n === 1) { n = 2; I = 6; }
    else { n = review.n + 1; I = Math.round(review.I * nextEF); }
    return { n, I, EF: nextEF, due: addDays(new Date().toISOString().slice(0, 10), I) };
  }
  function grade(review, q) {
    if (!(q in QUALITY) && ![0, 3, 4, 5].includes(q)) throw new Error('Invalid SM-2 quality');
    const next = preview(review, q);
    return { ...review, ...next, reps: review.reps + 1, lapses: review.lapses + (q < 3 ? 1 : 0), last: new Date().toISOString(), history: [...(review.history || []).slice(-364), { at: new Date().toISOString(), q }] };
  }
  function blankFormula(formula) {
    const relation = formula.search(/[=<>≤≥]/);
    if (relation >= 0) return formula.slice(0, relation + 1) + ' □';
    return formula.replace(/[A-Za-z0-9]+(?=[^A-Za-z0-9]*$)/, '□');
  }
  function makeCards(notes, cardReviews = {}) {
    const cards = [];
    const pools = {};
    notes.forEach(note => {
      const subject = note.subject || '其他';
      pools[subject] ||= [];
      note.points.forEach(p => { if (p) pools[subject].push({ noteId: note.id, point: p }); });
    });
    notes.forEach(note => {
      note.points.forEach((point, index) => {
        const id = `${note.id}:p:${index}`;
        if (note.formulas[index]) cards.push({ id, noteId: note.id, type: 'formula', question: `补全《${note.title}》的公式：\n${blankFormula(note.formulas[index])}`, answer: note.formulas[index], context: point });
        else {
          const distractors = [...new Set((pools[note.subject] || []).filter(x => x.noteId !== note.id).map(x => x.point))].slice(0, 3);
          if (distractors.length === 3) cards.push({ id, noteId: note.id, type: 'choice', question: `关于《${note.title}》，下列哪项是课堂要点？`, answer: point, options: [point, ...distractors].sort(() => Math.random() - 0.5), context: '请选择与照片 / 课堂笔记原文一致的选项。' });
        }
      });
      note.formulas.forEach((formula, index) => {
        if (note.points[index]) return;
        cards.push({ id: `${note.id}:f:${index}`, noteId: note.id, type: 'formula', question: '根据公式结构，补全关键部分：\n' + blankFormula(formula), answer: formula, context: note.title });
      });
    });
    return cards.map(card => ({ ...card, review: cardReviews[card.id] || { n: 0, I: 0, EF: 2.5, due: new Date().toISOString().slice(0, 10), reps: 0, lapses: 0, last: null, history: [] } }));
  }
  function dailyQueue(notes, cards, maxNew = 5) {
    const t = new Date().toISOString().slice(0, 10);
    const due = cards.filter(card => card.review.reps > 0 && card.review.due <= t);
    const newCards = cards.filter(card => card.review.reps === 0 && card.review.due <= t).slice(0, maxNew);
    return [...due, ...newCards];
  }
  function addDays(date, days) {
    const d = new Date(date + 'T12:00:00');
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }
  const api = { QUALITY, updateEF, preview, grade, makeCards, dailyQueue };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LectureLens = Object.assign(root.LectureLens || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
