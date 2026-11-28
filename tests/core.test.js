const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('../data.js');
const SM2 = require('../sm2.js');
const H = require('../handwriting.js');

const initial = { n: 0, I: 0, EF: 2.5 };
const expected = { again: [1.70, 1], hard: [2.36, 1], good: [2.50, 1], easy: [2.60, 1] };
for (const [name, [ef, interval]] of Object.entries(expected)) {
  const result = SM2.preview(initial, SM2.QUALITY[name]);
  assert.equal(Number(result.EF.toFixed(2)), ef, `${name} EF`);
  assert.equal(result.I, interval, `${name} interval`);
}
assert.equal(SM2.preview({ n: 1, I: 1, EF: 2.5 }, 4).I, 6);
assert.equal(SM2.preview({ n: 2, I: 6, EF: 2.5 }, 4).I, 15);
assert.equal(SM2.preview({ n: 2, I: 6, EF: 2.5 }, 0).n, 0);
assert.equal(SM2.preview({ n: 9, I: 30, EF: 1.2 }, 0).EF, 1.3);
const graded = SM2.grade({ ...initial, due: D.today(), reps: 0, history: [] }, 4);
assert.equal(graded.n, 1);
assert.equal(graded.I, 1);
assert.equal(graded.reps, 1);
assert.equal(graded.history.length, 1);

const notes = [
  D.newNote({ id: 'a', subject: '数学', title: '求导', points: ['链式法则'], formulas: ["y'=f'(u)g'(x)"], ocr: '复合函数别漏内层导数' }),
  D.newNote({ id: 'b', subject: '数学', title: '极限', points: ['左极限', '右极限', '连续性'] }),
  D.newNote({ id: 'c', subject: '英语', title: '写作', points: ['Thesis'] }),
  D.newNote({ id: 'd', subject: '数学', title: '积分', points: ['不定积分', '定积分', '换元积分'] })
];
const cards = SM2.makeCards(notes);
assert.equal(cards.length, 7);
assert.ok(cards.find(c => c.type === 'formula').question.includes('□'));
assert.ok(!cards.find(c => c.type === 'formula').question.includes(cards.find(c => c.type === 'formula').answer));
assert.equal(SM2.dailyQueue(notes, cards, 5).length, 5);
for (const card of cards.filter(c => c.type === 'choice')) {
  assert.equal(card.options.length, 4);
  assert.equal(new Set(card.options).size, 4);
  assert.ok(card.options.includes(card.answer));
  for (const option of card.options) assert.ok(notes.filter(n => n.subject === '数学' && n.id !== card.noteId).some(n => n.points.includes(option)) || option === card.answer);
}
assert.equal(D.searchNotes(notes, '内层导数')[0].photoHit, true);
const spacedOcr = D.newNote({ ocr: '不 受 力\n匀 速 直 线 运 动\n第 二 定 律' });
for (const query of ['不受力', '匀速直线运动', '第二定律']) {
  assert.equal(D.searchNotes([spacedOcr], query)[0]?.note.id, spacedOcr.id);
}
assert.deepEqual(D.extractRules('不 受 力\n匀 速 直 线 运 动', '大学物理').points, ['不受力', '匀速直线运动']);
assert.equal(D.normalizeSubject('高等数学'), '高等数学');
assert.equal(D.normalizeSubject('边际效用递减', [{ name: '微观经济学', keywords: ['边际', '供需', '效用'] }]), '微观经济学');
assert.notEqual(D.normalizeSubject('目光所及'), '大学物理');
assert.equal(D.normalizeSubject('经济学原理', [{ name: '经济学原理', keywords: ['博弈', '均衡'] }]), '经济学原理');
assert.equal(D.ocrToLatex('第二定律：F合 = ma'), 'F_{\\text{合}} = ma');
assert.ok(D.ocrToLatex('m = 2 kg, a = 3 m/s²').includes('^{2}'));
assert.ok(D.extractRules('标题\nF合 = ma', '物理').formulas[0].includes('\\text'));

const storage = new Map();
global.localStorage = { getItem: k => storage.get(k) || null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) };
D.saveSettings({ endpoint: 'https://example.test/v1/chat/completions', model: 'vision', apiKey: 'local-only' });
assert.equal(D.loadSettings().apiKey, 'local-only');
const state = D.emptyState();
assert.deepEqual(state.customSubjects, []);
assert.deepEqual(Object.keys(state.subjectStyles), [D.SUBJECTS[0]]);
state.customSubjects = [{ name: '经济学原理', keywords: ['博弈', '均衡'] }];
state.notes = notes;
state.profile = { ...D.SAMPLE_STYLE, density: 4 };
state.subjectStyles['物理'] = { ...D.DEFAULT_STYLE, ink: '#243c73' };
state.cardReviews = { 'a:p:0': graded };
assert.equal(D.saveState(state).ok, true);
const restored = D.loadState();
assert.equal(restored.notes.length, 4);
assert.deepEqual(restored.customSubjects, [{ name: '经济学原理', keywords: ['博弈', '均衡'] }]);
assert.equal(restored.profile.density, 4);
assert.equal(restored.subjectStyles['物理'].ink, '#243c73');
assert.equal(restored.cardReviews['a:p:0'].n, 1);
const backup = JSON.parse(JSON.stringify({ app: 'LectureLens', version: 1, data: restored }));
assert.equal(backup.data.notes[0].title, '求导');
const legacyState = { ...state };
delete legacyState.customSubjects;
localStorage.setItem(D.STORAGE_KEY, JSON.stringify(legacyState));
const restoredLegacy = D.loadState();
assert.deepEqual(restoredLegacy.customSubjects, []);
assert.equal(restoredLegacy.notes[0].subject, '数学');

assert.equal(H.buildContent(notes[0], { ...D.SAMPLE_STYLE, density: 1 }).points.length, 1);
assert.equal(H.buildContent(notes[0], { ...D.SAMPLE_STYLE, density: 5 }).includeSummary, false);
assert.ok(D.sampleDefinitions.every(s => s.points.length >= 5 && s.ocr));
assert.equal(D.sampleDefinitions.length, 3);
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
assert.ok(!/<script(?![^>]*\bdefer\b)[^>]*src=/i.test(html), 'external scripts must be deferred');
assert.ok(html.indexOf('storage.js') >= 0 && html.indexOf('storage.js') < html.indexOf('app.js'), 'storage must load before app');
assert.ok(!/朗读|听笔记|语音播报|文字转语音|播客版/.test(html));
const app = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
assert.ok(!/D\.saveState\(/.test(app), 'app must persist through IndexedDB storage');
assert.ok(!/朗读|听笔记|语音播报|文字转语音|播客版/.test(app));
assert.equal(D.newNote().assetId, '');
assert.ok(/if \(!note\.image && note\.assetId\)[\s\S]*?delete note\.assetId/.test(app), 'backup images must remain version 1 compatible');
assert.ok(/Storage\.copyAsset\(/.test(app) && /Storage\.deleteAsset\(/.test(app), 'duplicate and delete must manage assets');
const storageSource = fs.readFileSync(path.join(__dirname, '..', 'storage.js'), 'utf8');
assert.ok(/const DB_VERSION = 2/.test(storageSource) && /ASSET_STORE = 'assets'/.test(storageSource), 'assets must use a versioned object store');
assert.ok(/getAssetDataUrl/.test(storageSource) && /getAssetUrl/.test(storageSource), 'asset readers must be available');
assert.ok(D.sampleDefinitions.every(s => s.asset.endsWith('.webp')), 'sample photos must use WebP');
assert.ok(!/html2canvas/.test(app), 'unused html2canvas must not load');
assert.ok(app.includes('capture="environment"') && !app.includes('开始整理'), 'photo import must start from the picker');
assert.ok(/save-content/.test(app) && /delete-content/.test(app) && /add-content/.test(app), 'imported note content must be editable');
assert.ok(app.includes('没有匹配的笔记，换个关键词试试'), 'filtered empty states need a search-specific message');
assert.ok(/cards\.filter\(card => card\.review\.due <= D\.today\(\)\)/.test(app), 'new due cards must count');
assert.ok(app.indexOf('data-action="ai-reread"') < app.indexOf('<details class="more-details">'), 'AI reread belongs in the main column');
const boot = app.slice(app.indexOf('async function boot()'));
assert.ok(!/loadTesseract\(\)/.test(boot), 'OCR must not load on cold start');
assert.ok(/serviceWorker\.register\('service-worker\.js'\)\.catch/.test(app), 'service worker registration must fail silently');
const sw = fs.readFileSync(path.join(__dirname, '..', 'service-worker.js'), 'utf8');
assert.ok(sw.includes("request.mode === 'navigate'") && sw.includes("url.origin !== self.location.origin"), 'offline shell must not cache cross-origin API requests');
console.log('PASS: SM-2 acceptance, card rules, search, backup round-trip, samples, async scripts, asset storage contracts, import/editing/offline contracts, prohibited-feature scan');
