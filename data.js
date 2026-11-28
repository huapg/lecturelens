(function (root) {
  'use strict';
  const SUBJECTS = [
    '高等数学', '线性代数', '概率论与数理统计',
    '大学物理',
    '无机化学', '有机化学', '分析化学',
    '数据结构', '操作系统', '计算机网络', '数据库原理',
    '微观经济学', '宏观经济学', '管理学', '会计学',
    '大学英语', '生物学', '心理学', '法学', '其他'
  ];
  const SUBJECT_KEYWORDS = {
    高等数学: ['高等数学', '微积分', '导数', '极限', '积分', '泰勒', '求导', '连续', '可微'],
    线性代数: ['线性代数', '矩阵', '行列式', '向量', '特征值', '线性方程组'],
    概率论与数理统计: ['概率论', '数理统计', '概率', '分布', '期望', '方差', '假设检验', '随机变量', '贝叶斯'],
    大学物理: ['大学物理', '牛顿', '力学', '电磁', '光学', '热力学', '动量', '加速度', '质点'],
    无机化学: ['无机化学', '元素', '周期表', '化学键', '离子', '氧化还原'],
    有机化学: ['有机化学', '烷烃', '烯烃', '苯环', '官能团', '取代反应', '加成反应'],
    分析化学: ['分析化学', '滴定', '色谱', '光谱', '定量分析', '缓冲溶液'],
    数据结构: ['数据结构', '链表', '进栈', '出栈', '队列', '二叉树', '排序', '哈希', '复杂度'],
    操作系统: ['操作系统', '进程', '线程', '死锁', '内存管理', '调度', '虚拟内存', '文件系统'],
    计算机网络: ['计算机网络', '网络协议', '数据链路', '路由', 'TCP', 'HTTP', '拥塞控制'],
    数据库原理: ['数据库原理', '数据库', '关系模型', 'SQL', '事务', '索引', '范式'],
    微观经济学: ['微观经济', '边际', '供需', '效用', '弹性'],
    宏观经济学: ['宏观经济', 'GDP', '通胀', '货币政策', '失业率', '国民收入'],
    管理学: ['管理学', '管理者', '组织结构', '领导力', '激励机制', '决策'],
    会计学: ['会计学', '会计分录', '资产', '负债', '所有者权益', '财务报表'],
    大学英语: ['大学英语', '英语', '英文', '写作', '阅读', '语法', '词汇', '听力'],
    生物学: ['生物学', '细胞', '遗传', '生态', '植物', '动物', '基因', '蛋白质'],
    心理学: ['心理学', '心理', '认知', '行为', '记忆', '情绪'],
    法学: ['法学', '法律', '宪法', '民法', '刑法', '合同', '权利']
  };
  const STORAGE_KEY = 'lecturelens.data.v1';
  const SETTINGS_KEY = 'lecturelens.settings.v1';
  const DEFAULT_STYLE = {
    density: 2, neatness: 2, size: 24, lineHeight: 34, slant: -2,
    ink: '#77736c', paper: 'blank', font: 'KaiTi', bullets: '①②③', detail: 'short'
  };
  const SAMPLE_STYLE = { ...DEFAULT_STYLE };
  const uid = () => globalThis.crypto?.randomUUID?.() || 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  const today = () => new Date().toISOString().slice(0, 10);
  const addDays = (date, days) => {
    const d = new Date(date + 'T12:00:00');
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const clone = value => JSON.parse(JSON.stringify(value));
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normalizeSubject = (value, customSubjects = []) => {
    const text = String(value || '').trim();
    const custom = (Array.isArray(customSubjects) ? customSubjects : []).filter(item => item && typeof item.name === 'string' && item.name.trim());
    if (custom.some(item => item.name.trim() === text)) return text;
    if (SUBJECTS.includes(text)) return text;
    const compact = text.replace(/\s+/g, '').toLowerCase();
    if (!compact) return '其他';
    const lines = text.split(/\n/).map(line => line.trim()).filter(Boolean);
    const head = lines.slice(0, 4).join(' ').replace(/\s+/g, '').toLowerCase();
    const matches = source => {
      for (const item of custom) {
        const keywords = Array.isArray(item.keywords) ? item.keywords.map(keyword => String(keyword).trim().toLowerCase()).filter(Boolean) : [];
        if (keywords.some(keyword => source.includes(keyword.replace(/\s+/g, '')))) return item.name.trim();
      }
      for (const subject of SUBJECTS) {
        if (subject === '其他') continue;
        if ((SUBJECT_KEYWORDS[subject] || []).some(keyword => source.includes(keyword.toLowerCase()))) return subject;
      }
      return '';
    };
    return matches(head) || matches(compact) || '其他';
  };
  const newReview = () => ({ n: 0, I: 0, EF: 2.5, due: today(), reps: 0, lapses: 0, last: null, history: [] });
  const newNote = (data = {}) => ({
    id: uid(), title: '未命名笔记', subject: '其他', tags: [], points: [], formulas: [],
    summary: '', mistakes: [], exam: [], concepts: '', mermaid: '', ocr: '', image: '', assetId: '',
    annotations: [], type: 'manual', language: '', date: today(), createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(), review: newReview(), ...data
  });

  const sampleDefinitions = [
    {
      id: 'sample-calculus', asset: 'assets/calculus-blackboard.webp', title: '基本求导与链式法则',
      subject: '数学', tags: ['求导', '链式法则'],
      ocr: "求导 (x^n)' = n·x^(n-1) (uv)' = u'v + uv' (sin x)' = cos x 链式法则：y = f(u), u = g(x) y' = f'(u)·g'(x) 例：y = (2x+1)^3 → y' = 6(2x+1)^2 复合函数别漏内层导数",
      points: [
        '幂函数求导：(xⁿ)′ = nxⁿ⁻¹',
        '乘积求导：(uv)′ = u′v + uv′',
        '正弦求导：(sin x)′ = cos x',
        '链式法则把复合变化拆成“外层变化 × 内层变化”',
        '例：y = (2x+1)³，y′ = 6(2x+1)²',
        '复合函数求导别漏内层导数'
      ],
      formulas: ["(x^n)' = nx^{n-1}", "(uv)' = u'v + uv'", "(\\sin x)' = \\cos x", "y' = f'(u)g'(x)", "y' = 6(2x+1)^2"],
      summary: '先辨认函数结构，再选求导法则；复合函数必须同时照顾内外层。',
      mistakes: ['复合函数求导别漏内层导数'],
      exam: ['链式法则：y′ = f′(u)·g′(x)', '乘积法则：(uv)′ = u′v + uv′'],
      concepts: '求导\n∵ 函数在变化\n→ 用法则刻画变化率\n① 幂函数\n② 乘积\n③ 复合',
      mermaid: 'flowchart TD\n  A["求导"] --> B["幂函数法则"]\n  A --> C["乘积法则"]\n  A --> D["正弦求导"]\n  A --> E["链式法则"]\n  E --> F["y = f(u), u = g(x)"]\n  E --> G["y′ = f′(u)·g′(x)"]\n  H["例：y = (2x+1)³"] --> I["y′ = 6(2x+1)²"]'
    },
    {
      id: 'sample-physics', asset: 'assets/physics-blackboard.webp', title: '牛顿运动定律',
      subject: '物理', tags: ['牛顿定律', '力与运动'],
      ocr: '牛顿运动定律 第一定律：不受力 → 匀速直线运动 / 静止 第二定律：F合 = ma 第三定律：作用力与反作用力 大小相等、方向相反 例：m = 2 kg, a = 3 m/s² F = ma = 2 × 3 = 6 N 注意：F合 才是加速度的原因',
      points: [
        '第一定律：不受力时，物体保持匀速直线运动或静止',
        '第二定律：F合 = ma',
        '第三定律：作用力与反作用力大小相等、方向相反',
        '例：m = 2 kg，a = 3 m/s²，所以 F = ma = 6 N',
        'F合 才是加速度的原因'
      ],
      formulas: ['F_{\\text{合}} = ma', 'F = ma = 2 \\times 3 = 6\\,\\text{N}'],
      summary: '不受力时运动状态不变；F合 = ma；作用力与反作用力大小相等、方向相反。',
      mistakes: ['注意：F合 才是加速度的原因'],
      exam: ['第二定律：F合 = ma', '第三定律：作用力与反作用力大小相等、方向相反'],
      concepts: '牛顿定律\n① 不受力 → 匀速直线运动 / 静止\n② F合 = ma\n③ 作用力与反作用力 → 等大反向',
      mermaid: 'flowchart TD\n  A["牛顿运动定律"] --> B["第一定律：不受力"]\n  A --> C["第二定律：F合 = ma"]\n  A --> D["第三定律：作用力与反作用力"]\n  C --> E["F合"]\n  C --> F["ma"]\n  D --> G["大小相等"]\n  D --> H["方向相反"]'
    },
    {
      id: 'sample-english', asset: 'assets/english-blackboard.webp', title: '议论文写作结构',
      subject: '英语', tags: ['议论文', '写作结构'],
      ocr: 'Argumentative Writing Introduction: Hook → Background → Thesis Body: Topic sentence → Evidence → Explanation Conclusion: Restate thesis → Final thought Thesis: Because [reason 1], [reason 2], [reason 3], [claim]. Evidence is not explanation',
      points: [
        'Introduction：Hook → Background → Thesis',
        'Body：Topic sentence → Evidence → Explanation',
        'Conclusion：Restate thesis → Final thought',
        'Thesis 模板：Because [reason 1], [reason 2], [reason 3], [claim].',
        'Evidence is not explanation'
      ],
      formulas: [],
      summary: '引言提出立场，正文用证据并解释证据如何支持理由，结尾重申立场。',
      mistakes: ['只罗列 Evidence，没有写出它和论点之间的 Explanation'],
      exam: ['Thesis 要同时出现理由与 claim', '正文不能停在 Evidence，必须继续 Explanation'],
      concepts: 'Argument\n① Hook 引人入场\n② Thesis 给出立场\n③ Evidence + Explanation 支撑理由\n④ Restate 收束',
      mermaid: 'flowchart TD\n  A["Hook"] --> B["Background"]\n  B --> C["Thesis"]\n  C --> D["Topic sentence"]\n  D --> E["Evidence"]\n  E --> F["Explanation"]\n  F --> G["Restate thesis"]\n  G --> H["Final thought"]'
    }
  ];

  async function buildSample(definition) {
    const image = await compressImageFromUrl(definition.asset, 900, 0.78);
    return newNote({ ...clone(definition), asset: undefined, image, type: 'sample', date: today(), createdAt: new Date().toISOString() });
  }

  function emptyState() {
    return { version: 1, notes: [], tags: [], customSubjects: [], cardReviews: {}, profile: null, subjectStyles: { [SUBJECTS[0]]: clone(SAMPLE_STYLE) }, reviewLog: [], updatedAt: new Date().toISOString() };
  }
  function loadState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!parsed || !Array.isArray(parsed.notes)) return emptyState();
      parsed.notes = parsed.notes.map(n => newNote(n));
      return { ...emptyState(), ...parsed };
    } catch { return emptyState(); }
  }
  function loadSettings() {
    try { return { endpoint: '', model: '', apiKey: '', whisperEndpoint: '', whisperModel: 'whisper-1', ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; }
    catch { return { endpoint: '', model: '', apiKey: '', whisperEndpoint: '', whisperModel: 'whisper-1' }; }
  }
  function saveState(state) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); return { ok: true }; }
    catch (e) { return { ok: false, error: e.name === 'QuotaExceededError' ? '浏览器约 5MB 的本地存储已满，请先导出完整备份，再删除不需要的照片。' : '本地保存失败：' + e.message }; }
  }
  function saveSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }
  function compressImageFromUrl(url, maxWidth = 900, quality = 0.72) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('图片无法解码，请换一张 JPG、PNG 或 WebP 图片'));
      img.src = url;
    });
  }
  function compressFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      compressImageFromUrl(url).then(data => { URL.revokeObjectURL(url); resolve(data); }).catch(e => { URL.revokeObjectURL(url); reject(e); });
    });
  }
  function ocrToLatex(value) {
    let formula = String(value).trim();
    const colon = Math.max(formula.indexOf('：'), formula.indexOf(':'));
    if (colon >= 0 && /[=≈∝∫∑√]/.test(formula.slice(colon + 1))) formula = formula.slice(colon + 1).trim();
    const superscripts = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', 'ⁿ': 'n' };
    formula = formula.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻ⁿ]+/g, s => '^{' + [...s].map(c => superscripts[c]).join('') + '}');
    return formula.replace(/F\s*合/g, 'F_{\\text{合}}').replace(/\bsin\b/g, '\\sin ').replace(/\bcos\b/g, '\\cos ').replace(/\btan\b/g, '\\tan ').replace(/×/g, ' \\times ').replace(/·/g, ' \\cdot ').replace(/→/g, ' \\to ').replace(/√\(([^)]+)\)/g, '\\sqrt{$1}').replace(/([A-Za-z0-9)])\^(\d+)/g, '$1^{$2}').trim();
  }
  function extractRules(text, subject) {
    const clean = text.replace(/\r/g, '').trim();
    const lines = clean.split('\n').map(s => s.trim()).filter(Boolean);
    const formulas = clean.split(/\n|。|；/).map(s => s.trim()).filter(s => /[=≈∝∫∑√]|\\[a-z]+|[a-z]\^/.test(s) && s.length < 160).slice(0, 12).map(ocrToLatex);
    const points = (lines.length ? lines : clean.split(/[。！？]/)).map(s => s.trim().replace(/\s+/g, '')).filter(s => s.length > 1 && s.length < 220).slice(0, 10);
    return {
      title: (points[0] || '未命名课堂笔记').replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1').slice(0, 36), subject,
      tags: [subject, ...(formulas.length ? ['公式'] : []), ...(clean.includes('∵') || clean.includes('因此') ? ['推理'] : [])].filter(Boolean),
      points, formulas,
      summary: points.length ? '核心线索：' + points.slice(0, 2).join('；') : '',
      mistakes: clean.match(/(?:注意|易错|不要|别)[^。\n]{2,100}/g)?.slice(0, 5) || [],
      exam: clean.match(/(?:重点|考点|必考)[^。\n]{2,100}/g)?.slice(0, 5) || [],
      concepts: points.slice(0, 4).map((p, i) => `${['①', '②', '③', '④'][i]} ${p}`).join('\n'),
      mermaid: points.length > 1 ? 'flowchart LR\n' + points.slice(0, 6).map((p, i) => `  N${i}["${p.replace(/["\n]/g, ' ').slice(0, 70)}"]`).join('\n') : ''
    };
  }
  function searchNotes(notes, query) {
    const normalize = value => String(value ?? '').replace(/\s+/g, '').toLowerCase();
    const q = normalize(query);
    if (!q) return [];
    const fields = ['title', 'subject', 'tags', 'points', 'summary', 'formulas', 'ocr', 'concepts', 'mermaid', 'mistakes', 'exam'];
    const fieldText = (note, field) => normalize(Array.isArray(note[field]) ? note[field].join(' ') : note[field]);
    const evaluate = needle => notes.map(note => {
      const matches = fields.filter(f => fieldText(note, f).includes(needle));
      return { note, matches, photoHit: fieldText(note, 'ocr').includes(needle) };
    }).filter(x => x.matches.length);
    const exact = evaluate(q);
    if (exact.length) return exact;
    const tokens = [...new Set([...q.match(/[a-z0-9]+/g) || [], ...q.match(/[\u3400-\u9fff]{2}/g) || []])].filter(t => !/^(什么|为什么|怎么|如何|哪些|可以|是否|因为|所以|的)/.test(t));
    return notes.map(note => {
      const text = fields.map(f => fieldText(note, f)).join(' ');
      const hits = tokens.filter(t => text.includes(t));
      return { note, score: hits.length, photoHit: tokens.some(t => fieldText(note, 'ocr').includes(t)) };
    }).filter(x => x.score > 0).sort((a, b) => b.score - a.score).map(({ note, photoHit }) => ({ note, matches: ['相关词'], photoHit }));
  }

  const api = { SUBJECTS, STORAGE_KEY, SETTINGS_KEY, DEFAULT_STYLE, SAMPLE_STYLE, uid, today, addDays, clone, esc, normalizeSubject, newReview, newNote, sampleDefinitions, buildSample, emptyState, loadState, loadSettings, saveState, saveSettings, compressImageFromUrl, compressFile, ocrToLatex, extractRules, searchNotes };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.LectureLens = Object.assign(root.LectureLens || {}, api);
})(typeof window !== 'undefined' ? window : globalThis);
