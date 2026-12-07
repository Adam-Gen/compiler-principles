/* ==========================================================================
   Compiler Principles — Interactive Knowledge-First Study Controller
   Features: Interactive Compiler Pipeline Strip, Inline Quick-Check Quizzes,
   Step-by-Step Algorithm Walkthrough, Personal Study Notes, Dark/Light Theme,
   Live Mastery Ring, Full Practice & Real Exam Simulator.
   ========================================================================== */
(function () {
  'use strict';

  const DATA = window.COMPILER_REVIEW_DATA;
  const MD = window.CompilerMarkdown;
  const STORAGE_KEY = 'compiler_review_state_v1';

  if (!DATA || !DATA.knowledge || !DATA.questions || !DATA.exams) {
    document.getElementById('appRoot').innerHTML =
      '<div class="page-wrap"><div class="empty-state"><h3>数据未加载</h3><p>请确认 web/data/bundle.js 存在且完整</p></div></div>';
    return;
  }

  const ICON = {
    check: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    book: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    bookmark: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    bookmarkFilled: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    flag: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
    quiz: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
    note: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
    arrowLeft: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>',
    arrowRight: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>'
  };

  // Indexes
  const CHAPTERS = DATA.knowledge.chapters || [];
  const allQuestions = DATA.questions.questions || [];
  const isAiId = (id) => typeof id === 'string' && id.startsWith('q-ai-');
  const QUESTIONS = allQuestions.filter((q) => !isAiId(q.id));
  const AI_QUESTIONS = allQuestions.filter((q) => isAiId(q.id));
  function indexSources(questions) {
    const sources = new Map();
    for (const q of questions) {
      const citation = q.source?.trim() || '未注明出处';
      let names = [citation];
      if (citation.startsWith('课件改编')) {
        const titles = Array.from(citation.matchAll(/《([^》]+)》/g), match => match[1]);
        if (titles.length) names = titles;
      } else if (citation.startsWith('自编补充练习 ·')) {
        names = ['自编补充练习'];
      }
      for (const name of new Set(names)) {
        if (!sources.has(name)) sources.set(name, new Set());
        sources.get(name).add(q.id);
      }
    }
    return sources;
  }

  const practiceSources = indexSources(QUESTIONS);
  const aiSources = indexSources(AI_QUESTIONS);

  function sourceOptions(sources, selected) {
    return Array.from(sources, ([name, ids]) =>
      `<option value="${MD.escapeHtml(name)}"${name === selected ? ' selected' : ''}>${MD.escapeHtml(name)}（${ids.size} 题）</option>`
    ).join('');
  }
  const EXAMS = DATA.exams.exams || [];
  const QUESTION_TYPES = ['单选题', '多选题', '判断题', '填空题', '简答题', '计算与构造题'];

  const CHAPTER_MAP = new Map(CHAPTERS.map((c) => [c.id, c]));
  const QUESTION_MAP = new Map(allQuestions.map((q) => [q.id, q]));
  const KP_MAP = new Map();
  const KP_CHAPTER_MAP = new Map();
  const KP_INDEX_MAP = new Map();
  const KP_QUESTION_IDS = new Map();
  const QUIZ_QUESTION_ID = new Map();
  const QUIZ_OWNER = new Map();

  for (const ch of CHAPTERS) {
    (ch.keyPoints || []).forEach((kp, idx) => {
      KP_MAP.set(kp.id, kp);
      KP_CHAPTER_MAP.set(kp.id, ch);
      KP_INDEX_MAP.set(kp.id, String(ch.number).padStart(2, '0') + '.' + (idx + 1));
      KP_QUESTION_IDS.set(kp.id, []);
    });
  }
  const quizGroups = new Map();
  const quizCandidateCounts = new Map();
  // Keep one version of this near-identical setup in lesson quizzes.
  // Its changed F/P symbol gives a different answer, so saved answers stay separate.
  const quizVariantIds = new Set(['q-ch02-017']);
  for (const q of QUESTIONS) {
    if (quizVariantIds.has(q.id)) continue;
    const normalize = value => String(value).normalize('NFKC').replace(/\s+/gu, '');
    const signature = JSON.stringify([q.type, normalize(q.stem),
      (q.options || []).map(normalize), q.images || []]);
    if (!quizGroups.has(signature)) quizGroups.set(signature, { id: q.id, candidates: new Set() });
    const group = quizGroups.get(signature);
    QUIZ_QUESTION_ID.set(q.id, group.id);
    for (const kpId of new Set(q.keyPointIds || [])) {
      if (KP_QUESTION_IDS.has(kpId)) group.candidates.add(kpId);
    }
  }
  for (const group of quizGroups.values()) {
    for (const kpId of group.candidates) {
      quizCandidateCounts.set(kpId, (quizCandidateCounts.get(kpId) || 0) + 1);
    }
  }
  for (const group of quizGroups.values()) {
    // Prefer the related key point with fewer available questions.
    const owner = [...group.candidates].sort((a, b) => quizCandidateCounts.get(a) - quizCandidateCounts.get(b))[0];
    if (owner) {
      KP_QUESTION_IDS.get(owner).push(group.id);
      QUIZ_OWNER.set(group.id, owner);
    }
  }

  function cleanQuizSession(session) {
    const canonicalId = id => {
      const canonical = QUIZ_QUESTION_ID.get(id);
      return canonical && (!session.quizKey || QUIZ_OWNER.get(canonical) === session.quizKey) ? canonical : null;
    };
    const queue = [...new Set(session.queue.map(canonicalId).filter(Boolean))];
    const currentId = session.queue.slice(session.index || 0).map(canonicalId).find(id => queue.includes(id));
    const answers = {};
    for (const [id, answer] of Object.entries(session.answers || {})) {
      const canonical = canonicalId(id);
      if (queue.includes(canonical) && (!answers[canonical]?.submitted || answer.submitted)) {
        answers[canonical] = answer;
      }
    }
    return { ...session, queue, answers, index: currentId ? queue.indexOf(currentId) : Math.max(0, queue.length - 1) };
  }

  const MIXED_MODES = new Set(['focus', 'wrong', 'favorites', 'single', 'search']);
  const isPlainObject = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const isBigQuestion = (q) => q.type === '计算与构造题' || q.type === '简答题';
  const uniqueStrings = (v) => (Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string'))] : []);

  function restorePractice(session, ai) {
    if (!isPlainObject(session) || !Array.isArray(session.queue) || (session.mode === 'ai-bank') !== ai) return null;
    if (session.mode === 'quiz' || session.quizKey) session = cleanQuizSession(session);
    const allowMixed = !ai && MIXED_MODES.has(session.mode);
    const belongs = (id) => QUESTION_MAP.has(id) && (allowMixed || isAiId(id) === ai);
    const queue = session.queue.filter(belongs);
    if (!queue.length) return null;
    const rawIndex = Number.isInteger(session.index) && session.index >= 0 ? session.index : 0;
    const offset = session.queue.slice(0, rawIndex).filter(belongs).length;
    const rawAnswers = isPlainObject(session.answers) ? session.answers : {};
    return {
      ...session,
      title: typeof session.title === 'string' ? session.title : '',
      queue,
      index: Math.min(offset, queue.length - 1),
      answers: Object.fromEntries(Object.entries(rawAnswers).filter(([id, val]) => belongs(id) && isPlainObject(val)))
    };
  }

  function normalizeActiveExam(raw) {
    if (!isPlainObject(raw) || typeof raw.examId !== 'string') return null;
    const ex = EXAMS.find((e) => e.id === raw.examId);
    if (!ex || !Array.isArray(raw.queue)) return null;
    const queue = raw.queue.filter((id) => QUESTION_MAP.has(id));
    if (!queue.length) return null;
    const deadline = Number(raw.deadline);
    if (!Number.isFinite(deadline)) return null;
    const rawAnswers = isPlainObject(raw.answers) ? raw.answers : {};
    const answers = Object.fromEntries(
      Object.entries(rawAnswers).filter(([id, val]) =>
        queue.includes(id) && (typeof val === 'string' || (Array.isArray(val) && val.every((x) => typeof x === 'string')))
      )
    );
    const rawGrades = isPlainObject(raw.selfGrades) ? raw.selfGrades : {};
    const selfGrades = Object.fromEntries(
      Object.entries(rawGrades).filter(([id, val]) => queue.includes(id) && typeof val === 'boolean')
    );
    const index = Number.isInteger(raw.index) ? Math.max(0, Math.min(raw.index, queue.length - 1)) : 0;
    return {
      examId: ex.id,
      queue,
      index,
      answers,
      flagged: uniqueStrings(raw.flagged).filter((id) => queue.includes(id)),
      deadline,
      selfGrades
    };
  }

  function createEmptyState() {
    return {
      history: {},
      wrongIds: [],
      favorites: [],
      masteredKps: [],
      notes: {},
      lastPractice: null,
      lastAiPractice: null,
      activeExam: null,
      quizSessions: {},
      examRecords: {},
      lastChapterId: CHAPTERS[0] ? CHAPTERS[0].id : 'ch01',
      theme: 'light'
    };
  }

  function normalizeState(parsed, strict) {
    const fallback = createEmptyState();
    if (!isPlainObject(parsed)) {
      if (strict) throw new Error('invalid backup payload');
      return fallback;
    }
    const notes = {};
    if (isPlainObject(parsed.notes)) {
      for (const [k, v] of Object.entries(parsed.notes)) {
        if (typeof v === 'string' && v.trim()) notes[k] = v;
      }
    }
    return {
      history: isPlainObject(parsed.history) ? parsed.history : {},
      wrongIds: uniqueStrings(parsed.wrongIds),
      favorites: uniqueStrings(parsed.favorites),
      masteredKps: uniqueStrings(parsed.masteredKps),
      notes,
      lastPractice: restorePractice(parsed.lastPractice, false),
      lastAiPractice: restorePractice(parsed.lastAiPractice || parsed.lastPractice, true),
      activeExam: normalizeActiveExam(parsed.activeExam),
      quizSessions: isPlainObject(parsed.quizSessions) ? parsed.quizSessions : {},
      examRecords: isPlainObject(parsed.examRecords) ? parsed.examRecords : {},
      lastChapterId: CHAPTER_MAP.has(parsed.lastChapterId) ? parsed.lastChapterId : fallback.lastChapterId,
      theme: parsed.theme === 'dark' ? 'dark' : 'light'
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createEmptyState();
      return normalizeState(JSON.parse(raw), false);
    } catch (_) {
      return createEmptyState();
    }
  }

  // Syllabus scope & exclusions from the course group-chat review guide
  const FOCUS_EXCLUDED = new Map([
    ['q-ai-coverage_advanced-07', { section: '算符优先级', reason: '课上未讲，不考' }],
    ['q-ch06-014', { section: '6.6 非递归预测分析翻译', reason: '大纲划掉，不考' }],
    ['q-ch06-015', { section: '6.6 非递归预测分析翻译', reason: '大纲划掉，不考' }],
    ['q-ch06-016', { section: '6.6 非递归预测分析翻译', reason: '大纲划掉，不考' }],
    ['q-ch06-019', { section: '6.8 L-属性自底向上翻译', reason: '大纲划掉，不考' }],
    ['q-ch06-020', { section: '6.8 L-属性自底向上翻译', reason: '大纲划掉，不考' }],
    ['q-ch06-023', { section: '6.8 L-属性自底向上翻译', reason: '大纲划掉，不考' }]
  ]);

  const FOCUS_PARTIAL_NOTES = new Map([
    ['q-ch05-041', '考纲提示：第（5）问算符优先 / 简单优先分析课上未讲可跳过，重点完成第（1）–（4）问。'],
    ['q-ch06-012', '考纲提示：选项 D 涉及已划掉的 6.8 L-属性自底向上翻译，本题主考点为 6.4–6.5 的 S-SDD 与 L-SDD 区分。']
  ]);

  const TOPDOWN_KPS = new Set(['ch05-kp01', 'ch05-kp02', 'ch05-kp03', 'ch05-kp04']);
  const BOTTOMUP_KPS = new Set(['ch05-kp05', 'ch05-kp06', 'ch05-kp07', 'ch05-kp08', 'ch05-kp09']);
  const RUNTIME_KPS = new Set(['ch08-kp08', 'ch08-kp09']);
  const OPT_KPS = new Set(['ch08-kp01', 'ch08-kp02', 'ch08-kp03', 'ch08-kp04', 'ch08-kp05', 'ch08-kp06', 'ch08-kp07']);
  const hasAnyKp = (q, set) => (q.keyPointIds || []).some((id) => set.has(id));
  const isExerciseClassQuestion = (q) =>
    /习题课|习题\.ppt|综合练习\.ppt/.test(q.source || '') ||
    q.id.startsWith('q-ppt-focus-') ||
    q.id.startsWith('q-exam-focus-');

  const FOCUS_POOL = allQuestions.filter((q) => !FOCUS_EXCLUDED.has(q.id));
  const FOCUS_UNITS = [
    {
      id: 'ex-class', group: '必看来源', num: 'UNIT 00', title: '习题课与重点专项', badge: '老师点名', core: true, chapterId: 'ch05',
      note: '老师两次强调多看 ch01-ch9习题课.pdf 及各章习题课内容，已合并课件重点专项题。',
      tags: [{ text: 'ch01-ch9习题课.pdf', hot: true }, { text: '1-4 / ch05 / ch06-09 习题课', hot: true }, { text: '各章习题 PPT' }, { text: '课件重点专项' }],
      match: (q) => isExerciseClassQuestion(q)
    },
    {
      id: 'u1-base', group: '前半程：基础概念、文法自动机与语法分析', num: 'UNIT 01', title: '编译各阶段与词法基础', badge: '基础概念', core: false, chapterId: 'ch01',
      note: '了解编译程序各个阶段的任务、逻辑结构及词法分析基本概念，对应知识库第 1、4 章。',
      tags: [{ text: '编译各阶段任务', hot: true }, { text: '前端 / 后端与遍' }, { text: 'Token 与状态转换图' }, { text: '词法基础' }],
      match: (q) => q.chapterId === 'ch01' || q.chapterId === 'ch04'
    },
    {
      id: 'u2-lang', group: '前半程：基础概念、文法自动机与语法分析', num: 'UNIT 02', title: '第 2 章 形式语言基础', badge: '文法重点', core: true, chapterId: 'ch02',
      note: '覆盖 2.1–2.6，课件红字标出两类特性文法、文法变换方法与形式语言分类。',
      tags: [{ text: '2.1 字符串集合' }, { text: '2.2 文法定义' }, { text: '2.3 语法成分' }, { text: '2.4 两类特性文法', hot: true }, { text: '2.5 文法变换方法', hot: true }, { text: '2.6 形式语言分类', hot: true }],
      match: (q) => q.chapterId === 'ch02'
    },
    {
      id: 'u3-fa', group: '前半程：基础概念、文法自动机与语法分析', num: 'UNIT 03', title: '第 3 章 自动机基础', badge: '大题高频', core: true, chapterId: 'ch03',
      note: '覆盖 3.1–3.5，往年大题常考 NFA/DFA 等价变换、最小化与正规式文法互转。',
      tags: [{ text: '3.1 正规语言' }, { text: '3.2 有限自动机' }, { text: '3.3 等价变换 1、2', hot: true }, { text: '3.4 实现问题', hot: true }, { text: '3.5 相互转换', hot: true }],
      match: (q) => q.chapterId === 'ch03'
    },
    {
      id: 'u4-topdown', group: '前半程：基础概念、文法自动机与语法分析', num: 'UNIT 04', title: '课件第 4 章 自顶向下语法分析', badge: '大题核心', core: true, chapterId: 'ch05',
      note: '对应知识库第 5 章前半，重点训练左递归消除、FIRST/FOLLOW/SELECT 与 LL(1) 分析表。',
      tags: [{ text: '4.1 概述' }, { text: '4.2 文法转换', hot: true }, { text: '4.3 LL(1) 文法', hot: true }, { text: '4.4 递归预测分析', hot: true }, { text: '4.5 非递归预测分析', hot: true }, { text: '4.6 错误处理' }],
      match: (q) => q.chapterId === 'ch05' && (hasAnyKp(q, TOPDOWN_KPS) || !hasAnyKp(q, BOTTOMUP_KPS))
    },
    {
      id: 'u5-bottomup', group: '前半程：基础概念、文法自动机与语法分析', num: 'UNIT 05', title: '课件第 5 章 自底向上 LR 分析', badge: '大题核心', core: true, chapterId: 'ch05',
      note: '对应知识库第 5 章后半，覆盖 LR(0)、SLR、LR(1) 与 LALR；课上未讲的算符优先已排除。',
      tags: [{ text: '5.1–5.2 LR 概述' }, { text: '5.3 LR(0)', hot: true }, { text: '5.4 SLR', hot: true }, { text: '5.5 LR(1)', hot: true }, { text: '5.6 LALR', hot: true }, { text: '算符优先', skip: true }],
      match: (q) => q.chapterId === 'ch05' && (hasAnyKp(q, BOTTOMUP_KPS) || q.id === 'q-ch05-041')
    },
    {
      id: 'u6-sdt', group: '前半程：基础概念、文法自动机与语法分析', num: 'UNIT 06', title: '课件第 6 章 语法制导翻译', badge: '常规重点', core: false, chapterId: 'ch06',
      note: '保留 6.1–6.5、6.7 与符号表基础；已自动排除大纲划掉的 6.6 与 6.8 共 6 题。',
      tags: [{ text: '6.1–6.3 SDD 与求值顺序' }, { text: '6.4 S/L-属性定义', hot: true }, { text: '6.5 SDT', hot: true }, { text: '6.6 非递归预测翻译', skip: true }, { text: '6.7 递归预测翻译', hot: true }, { text: '6.8 L-属性自底向上', skip: true }],
      match: (q) => q.chapterId === 'ch06'
    },
    {
      id: 'u7-ir', group: '后半程综合大题：第 7 章及之后', num: 'UNIT 07', title: '课件第 7 章 中间代码生成', badge: '后半程大题', core: true, chapterId: 'ch07',
      note: '老师明确后几章大题集中在第 7 章及之后，重点掌握三地址码、控制流与回填翻译。',
      tags: [{ text: '7.1 声明语句翻译', hot: true }, { text: '7.2 赋值语句翻译', hot: true }, { text: '7.3 控制流翻译', hot: true }, { text: '7.4 过程调用翻译', hot: true }],
      match: (q) => q.chapterId === 'ch07'
    },
    {
      id: 'u8-runtime', group: '后半程综合大题：第 7 章及之后', num: 'UNIT 08', title: '课件第 8 章 运行时存储', badge: '后半程综合', core: true, chapterId: 'ch08',
      note: '对应知识库第 8 章存储部分，重点理解活动记录、静/动态分配与非局部数据访问。',
      tags: [{ text: '8.1 存储组织', hot: true }, { text: '8.2 静态分配' }, { text: '8.3 动态分配', hot: true }, { text: '8.4 非局部数据访问', hot: true }],
      match: (q) => q.chapterId === 'ch08' && hasAnyKp(q, RUNTIME_KPS)
    },
    {
      id: 'u9-opt', group: '后半程综合大题：第 7 章及之后', num: 'UNIT 09', title: '课件第 9 章 代码优化', badge: '后半程大题', core: true, chapterId: 'ch08',
      note: '对应知识库第 8 章优化部分，高频考查基本块与流图划分、DAG 优化与数据流分析。',
      tags: [{ text: '9.1 基本块和流图', hot: true }, { text: '9.2 常用优化方法', hot: true }, { text: '9.3 基本块 DAG 优化', hot: true }, { text: '9.4 数据流分析', hot: true }],
      match: (q) => q.chapterId === 'ch08' && (hasAnyKp(q, OPT_KPS) || !hasAnyKp(q, RUNTIME_KPS))
    },
    {
      id: 'u10-codegen', group: '后半程综合大题：第 7 章及之后', num: 'UNIT 10', title: '课件第 10 章 目标代码生成', badge: '后半程大题', core: true, chapterId: 'ch09',
      note: '对应知识库第 9 章，常与中间代码和优化串联成综合大题。',
      tags: [{ text: '10.1 主要任务' }, { text: '10.2 简单目标机模型', hot: true }, { text: '10.3 指令选择', hot: true }, { text: '10.4 寄存器选择', hot: true }],
      match: (q) => q.chapterId === 'ch09'
    }
  ];

  const store = loadState();
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (_) {}
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', store.theme);
    const sun = document.getElementById('themeIconSun');
    const moon = document.getElementById('themeIconMoon');
    if (sun && moon) {
      sun.toggleAttribute('hidden', store.theme !== 'dark');
      moon.toggleAttribute('hidden', store.theme === 'dark');
    }
  }
  applyTheme();

  // Interactive runtime state
  const ui = {
    view: 'home',
    homeExpr: 'pos = init + rate * 60',
    homeStage: 'trace',
    knowledgeChapterId: store.lastChapterId,
    knowledgeFilter: 'all',
    stepWalkthrough: {},  // { [kpId]: visibleCount | null }
    openNotes: {},        // { [kpId]: boolean }

    practice: null,
    practiceTab: 'focus',
    customOpen: false,
    focus: { scope: 'all', kind: 'all', status: 'all' },
    aiBank: { chapter: 'all', source: '', type: 'all', status: 'all', count: 15 },
    practiceSource: '',
    sourceScope: 'all',
    customBuilder: {
      chapters: CHAPTERS.map((c) => c.id),
      types: [...QUESTION_TYPES],
      count: 25,
      shuffle: true,
      onlyUnanswered: false
    },

    exam: null,
    notebookTab: 'wrong',
    notebookSource: 'all',
    notebookChapter: 'all'
  };

  // DOM refs
  const appRoot = document.getElementById('appRoot');
  const subNav = document.getElementById('subNav');
  const subNavInner = document.getElementById('subNavInner');
  const navTabs = Array.from(document.querySelectorAll('.nav-tab'));
  const readProgressBar = document.getElementById('readProgressBar');

  const searchModal = document.getElementById('searchModal');
  const globalSearchInput = document.getElementById('globalSearchInput');
  const globalSearchResults = document.getElementById('globalSearchResults');

  const kpDrawer = document.getElementById('kpDrawer');
  const kpDrawerEyebrow = document.getElementById('kpDrawerEyebrow');
  const kpDrawerTitle = document.getElementById('kpDrawerTitle');
  const kpDrawerBody = document.getElementById('kpDrawerBody');

  const sheetDrawer = document.getElementById('sheetDrawer');
  const sheetDrawerTitle = document.getElementById('sheetDrawerTitle');
  const sheetDrawerBody = document.getElementById('sheetDrawerBody');

  const lightboxModal = document.getElementById('lightboxModal');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxCaption = document.getElementById('lightboxCaption');

  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2000);
  }

  function imgSrc(relPath) {
    if (!relPath) return '';
    return relPath.startsWith('assets/') ? relPath : 'assets/' + relPath.replace(/^\/+/, '');
  }

  function renderQuestionSource(question) {
    return `<div class="kp-source question-source">出处：${MD.escapeHtml(question.source || '未注明')}</div>`;
  }

  function renderQuestionImages(question, label = '配图') {
    if (!question.images || !question.images.length) return '';
    return `<div class="img-grid">${question.images.map((im, idx) =>
      `<div class="img-thumb" data-lightbox="${MD.escapeHtml(imgSrc(im))}" data-caption="${MD.escapeHtml(label)} ${idx + 1}"><img src="${MD.escapeHtml(imgSrc(im))}" alt="${MD.escapeHtml(label)}" loading="lazy" /><div class="img-thumb__cap">图 ${idx + 1}</div></div>`
    ).join('')}</div>`;
  }

  function renderKpLinks(question) {
    const html = (question.keyPointIds || []).map((id) => KP_MAP.get(id)).filter(Boolean)
      .map((kp) => `<button class="kp-link-btn" data-open-kp="${kp.id}" type="button">${ICON.book} ${MD.escapeHtml(kp.title)}</button>`).join('');
    return html ? `<div><div class="analysis-box__title">关联知识点</div><div class="chip-group">${html}</div></div>` : '';
  }

  function removeWrongId(qId) {
    const next = store.wrongIds.filter((id) => id !== qId);
    if (next.length !== store.wrongIds.length) {
      store.wrongIds = next;
      saveState();
      return true;
    }
    return false;
  }

  function isObjective(type) {
    return type === '单选题' || type === '多选题' || type === '判断题';
  }

  function shuffleArray(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function normalizeOptionKey(opt, idx) {
    const m = String(opt).trim().match(/^([A-H])[\.\、\s]/i);
    return m ? m[1].toUpperCase() : String.fromCharCode(65 + idx);
  }

  function stripOptionPrefix(opt) {
    return String(opt).trim().replace(/^[A-H][\.\、\s]+/i, '');
  }

  function checkObjectiveAnswer(q, userVal) {
    if (q.type === '单选题') return String(userVal || '').trim().toUpperCase() === String(q.answer || '').trim().toUpperCase();
    if (q.type === '多选题') {
      const a = Array.isArray(userVal) ? userVal.slice().sort().join('') : String(userVal || '').toUpperCase().split('').sort().join('');
      const b = String(q.answer || '').trim().toUpperCase().replace(/[^A-H]/g, '').split('').sort().join('');
      return a.length > 0 && a === b;
    }
    if (q.type === '判断题') return String(userVal || '').trim() === String(q.answer || '').trim();
    return false;
  }

  function recordGlobalAnswer(qId, isCorrect, userAnswer) {
    store.history[qId] = { answered: true, isCorrect: !!isCorrect, userAnswer, updatedAt: Date.now() };
    if (!isCorrect && !store.wrongIds.includes(qId)) store.wrongIds.push(qId);
    saveState();
  }

  function toggleFavorite(qId) {
    const idx = store.favorites.indexOf(qId);
    if (idx === -1) { store.favorites.push(qId); showToast('已加入收藏'); }
    else { store.favorites.splice(idx, 1); showToast('已取消收藏'); }
    saveState();
  }

  function toggleMasteredKp(kpId) {
    const idx = store.masteredKps.indexOf(kpId);
    if (idx === -1) { store.masteredKps.push(kpId); showToast('已标记为掌握'); }
    else { store.masteredKps.splice(idx, 1); showToast('已取消掌握标记'); }
    saveState();
  }

  function persistPracticeSession() {
    if (!ui.practice) return;
    store[ui.practice.mode === 'ai-bank' ? 'lastAiPractice' : 'lastPractice'] = {
      title: ui.practice.title,
      mode: ui.practice.mode,
      quizKey: ui.practice.quizKey || '',
      queue: ui.practice.queue,
      index: ui.practice.index,
      answers: ui.practice.answers,
      studyMode: ui.practice.studyMode
    };
    if (ui.practice.mode === 'quiz' && ui.practice.quizKey) {
      store.quizSessions[ui.practice.quizKey] = {
        index: ui.practice.index,
        answers: ui.practice.answers
      };
    }
    saveState();
  }

  function getStats() {
    const validHistory = Object.keys(store.history).filter((id) => QUESTION_MAP.has(id));
    const answeredIds = validHistory.filter((id) => !isAiId(id));
    const validWrong = store.wrongIds.filter((id) => QUESTION_MAP.has(id));
    const validFavs = store.favorites.filter((id) => QUESTION_MAP.has(id));
    const masteredKps = store.masteredKps.filter((id) => KP_MAP.has(id)).length;
    return {
      totalQs: QUESTIONS.length,
      answeredQs: answeredIds.length,
      aiAnsweredQs: validHistory.length - answeredIds.length,
      wrong: validWrong.filter((id) => !isAiId(id)).length,
      aiWrong: validWrong.filter((id) => isAiId(id)).length,
      allWrong: validWrong.length,
      favorites: validFavs.filter((id) => !isAiId(id)).length,
      aiFavorites: validFavs.filter((id) => isAiId(id)).length,
      allFavorites: validFavs.length,
      masteredKps,
      totalKps: KP_MAP.size,
      kpPct: KP_MAP.size ? Math.round((masteredKps / KP_MAP.size) * 100) : 0
    };
  }

  function setView(viewName) {
    if (viewName === 'focus') {
      ui.view = 'practice';
      ui.practiceTab = 'focus';
    } else if (viewName === 'ai-bank') {
      ui.view = 'practice';
      ui.practiceTab = 'ai';
    } else {
      ui.view = viewName;
    }
    const navKey = ui.view === 'quiz' ? 'knowledge' : ui.view;
    navTabs.forEach((btn) => {
      const active = btn.dataset.view === navKey;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    if (readProgressBar) readProgressBar.style.width = '0%';
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function render() {
    clearInterval(traceTimer);
    if (ui.view === 'home') renderHome();
    else if (ui.view === 'knowledge') renderKnowledge();
    else if (ui.view === 'quiz') {
      if (ui.practice) renderPracticeRunner();
      else renderKnowledge();
    }
    else if (ui.view === 'practice') {
      if (ui.practice) renderPracticeRunner();
      else renderPracticeHub();
    }
    else if (ui.view === 'exams') renderExams();
    else if (ui.view === 'notebook') renderNotebook();
  }

  // ========================================================================
  // VIEW 0: Interactive Live Compiler Playground Home Screen
  // ========================================================================

  function lexExpression(src) {
    const tokens = [];
    let i = 0;
    while (i < src.length) {
      const ch = src[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (/[a-zA-Z_]/.test(ch)) {
        let s = '';
        while (i < src.length && /[a-zA-Z0-9_]/.test(src[i])) s += src[i++];
        tokens.push({ type: 'ID', val: s, cls: 'id' });
      } else if (/[0-9]/.test(ch)) {
        let s = '';
        while (i < src.length && /[0-9.]/.test(src[i])) s += src[i++];
        const valid = /^\d+(?:\.\d*)?$/.test(s);
        tokens.push({ type: valid ? 'NUM' : 'ERR', val: s, cls: valid ? 'num' : 'op' });
      } else if ('=+-*/'.includes(ch)) {
        tokens.push({ type: ch === '=' ? 'ASSIGN' : 'OP', val: ch, cls: 'op' });
        i++;
      } else if ('()'.includes(ch)) {
        tokens.push({ type: ch === '(' ? 'LPAREN' : 'RPAREN', val: ch, cls: 'paren' });
        i++;
      } else {
        tokens.push({ type: 'ERR', val: ch, cls: 'op' });
        i++;
      }
    }
    return tokens;
  }

  function parseExpression(tokens, onStep) {
    let pos = 0;
    const peek = () => tokens[pos];
    const next = () => tokens[pos++];

    const record = (message, tree) => onStep?.({ pos, message, tree });
    record('先向前看，判断输入是否以标识符和等号开头。');

    function parseStmt() {
      if (peek() && peek().type === 'ID' && tokens[pos + 1] && tokens[pos + 1].val === '=') {
        const left = { label: next().val, leaf: true };
        next();
        record('识别赋值目标，开始分析等号右侧。', left);
        const right = parseAdd();
        return { label: '=', left, right };
      }
      return parseAdd();
    }
    function parseAdd() {
      let node = parseMul();
      while (peek() && (peek().val === '+' || peek().val === '-')) {
        const op = next().val;
        record(`已读入 ${op}，接下来分析右侧乘除项。`, node);
        node = { label: op, left: node, right: parseMul() };
        record(`两个操作数都已就绪，构造 ${op} 节点。`, node);
      }
      return node;
    }
    function parseMul() {
      let node = parseAtom();
      while (peek() && (peek().val === '*' || peek().val === '/')) {
        const op = next().val;
        record(`已读入 ${op}，接下来分析右侧因子。`, node);
        node = { label: op, left: node, right: parseAtom() };
        record(`两个操作数都已就绪，构造 ${op} 节点。`, node);
      }
      return node;
    }
    function parseAtom() {
      const t = peek();
      if (!t) throw new Error('表达式尚未输入完整');
      if (t.val === '(') {
        next();
        record('遇到左括号，递归分析括号内部。');
        const inner = parseAdd();
        if (!peek() || peek().val !== ')') throw new Error('缺少右括号 )');
        next();
        record('匹配右括号，将子树作为一个因子返回。', inner);
        return inner;
      }
      if (t.type === 'ID' || t.type === 'NUM') {
        next();
        const node = { label: t.val, leaf: true, isNum: t.type === 'NUM' };
        record(`读取${node.isNum ? '常量' : '标识符'} ${t.val}，构造叶节点。`, node);
        return node;
      }
      throw new Error('意外符号：' + t.val);
    }

    if (!tokens.length) throw new Error('输入一条赋值或算术表达式试试');
    const root = parseStmt();
    if (pos < tokens.length) throw new Error('多余符号：' + tokens[pos].val);
    record('所有符号匹配成功，抽象语法树构造完成。', root);
    return root;
  }

  function renderAstSvg(root) {
    const nodes = [];
    const edges = [];
    let leafIdx = 0;
    const xStep = 76;
    const yStep = 66;

    function layout(node, depth) {
      if (!node.left && !node.right) {
        const x = leafIdx * xStep + 48;
        const y = depth * yStep + 34;
        leafIdx++;
        const n = { ...node, x, y };
        nodes.push(n);
        return n;
      }
      const l = node.left ? layout(node.left, depth + 1) : null;
      const r = node.right ? layout(node.right, depth + 1) : null;
      const x = l && r ? (l.x + r.x) / 2 : (l ? l.x : r.x);
      const y = depth * yStep + 34;
      const cur = { ...node, x, y };
      nodes.push(cur);
      if (l) edges.push([cur, l]);
      if (r) edges.push([cur, r]);
      return cur;
    }

    layout(root, 0);
    const maxX = Math.max(...nodes.map((n) => n.x)) + 48;
    const maxY = Math.max(...nodes.map((n) => n.y)) + 34;

    const edgeSvg = edges.map(([a, b]) => `<line class="ast-edge" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" />`).join('');
    const nodeSvg = nodes.map((n) => `
      <g class="ast-node ${n.leaf ? 'ast-node--leaf' : ''}" transform="translate(${n.x},${n.y})">
        <circle r="${n.label.length > 3 ? 24 : 20}" />
        <text>${MD.escapeHtml(n.label)}</text>
      </g>
    `).join('');

    return `<div class="ast-wrap"><svg class="ast-svg" width="${maxX}" height="${maxY}" viewBox="0 0 ${maxX} ${maxY}">${edgeSvg}${nodeSvg}</svg></div>`;
  }

  function genIrAndAsm(root) {
    const ir = [];
    const asm = [];
    let tempN = 1;
    const opName = { '+': 'ADD', '-': 'SUB', '*': 'MUL', '/': 'DIV' };
    const operand = (name) => /^\d/.test(name) ? '#' + name : `[${name}]`;

    function visit(node) {
      if (node.leaf) return node.label;
      if (node.label === '=') {
        const rhs = visit(node.right);
        ir.push({ code: `${node.left.label} = ${rhs}`, tag: 'ASSIGN' });
        if (node.right.leaf) asm.push({ code: `LOAD R1, ${operand(rhs)}`, tag: 'REG' });
        asm.push({ code: `STORE ${operand(node.left.label)}, R1`, tag: 'MEM' });
        return node.left.label;
      }
      const l = visit(node.left);
      const r = visit(node.right);
      // The prefix keeps generated storage distinct from source identifiers.
      const t = '%t' + tempN++;
      ir.push({ code: `${t} = ${l} ${node.label} ${r}`, tag: opName[node.label] || 'OP' });
      asm.push({ code: `LOAD R1, ${operand(l)}`, tag: 'REG' });
      asm.push({ code: `${opName[node.label]} R1, ${operand(r)}`, tag: 'ALU' });
      asm.push({ code: `STORE ${operand(t)}, R1`, tag: 'MEM' });
      return t;
    }

    const result = visit(root);
    if (root.leaf) asm.push({ code: `LOAD R1, ${operand(result)}`, tag: 'REG' });
    return { ir, asm };
  }

  let traceTimer;
  function showParseTrace(canvas, tokens) {
    if (tokens.length > 100) {
      canvas.textContent = '逐步推演最多支持 100 个词法单元，请缩短表达式。';
      return;
    }
    const frames = [];
    try {
      parseExpression(tokens, frame => frames.push(frame));
    } catch (err) {
      frames.push({ pos: frames[frames.length - 1].pos, message: err.message, error: true });
    }
    canvas.innerHTML = `<section class="parse-trace">
      <div class="trace-controls">
        <button class="btn btn--secondary btn--sm" data-prev>上一步</button>
        <button class="btn btn--primary btn--sm" data-play>自动播放</button>
        <button class="btn btn--secondary btn--sm" data-next>下一步</button>
        <output></output>
      </div>
      <div class="trace-tokens" aria-label="输入序列"></div>
      <p aria-live="polite"></p><div class="trace-tree"></div>
    </section>`;
    const panel = canvas.firstElementChild;
    const prev = panel.querySelector('[data-prev]');
    const next = panel.querySelector('[data-next]');
    const play = panel.querySelector('[data-play]');
    let index = 0;
    let playing = false;
    function pause() {
      clearInterval(traceTimer);
      playing = false;
    }
    function draw() {
      const frame = frames[index];
      const last = index === frames.length - 1;
      if (last) pause();
      prev.disabled = index === 0;
      next.disabled = last;
      play.textContent = playing ? '暂停' : last ? '重新播放' : '自动播放';
      panel.querySelector('output').textContent = `${index + 1} / ${frames.length}`;
      panel.querySelector('.trace-tokens').innerHTML = [...tokens.map(t => t.val), 'EOF'].map((value, i) =>
        `<span class="${i === frame.pos ? 'cursor' : i < frame.pos ? 'consumed' : ''}">${MD.escapeHtml(value)}</span>`).join('');
      const lookahead = tokens[frame.pos]?.val || 'EOF';
      panel.querySelector('p').textContent = `${frame.error ? '分析停止' : '向前看'}（${lookahead}） · ${frame.message}`;
      panel.querySelector('.trace-tree').innerHTML = frame.tree ? renderAstSvg(frame.tree) : '';
    }
    prev.onclick = () => { pause(); index--; draw(); };
    next.onclick = () => { pause(); index++; draw(); };
    play.onclick = () => {
      if (playing) pause();
      else {
        if (index === frames.length - 1) index = 0;
        playing = true;
        traceTimer = setInterval(() => { index++; draw(); }, 1400);
      }
      draw();
    };
    draw();
  }

  function renderHome() {
    subNav.classList.add('is-hidden');
    subNavInner.innerHTML = '';

    const presets = [
      'pos = init + rate * 60',
      'res = (a + b) * (c - d)',
      'val = x * 2 + y / 4'
    ];

    const stats = getStats();
    const hasResume = store.lastPractice?.queue?.length > 0;
    const hasActiveExam = ui.exam && !ui.exam.submitted;
    const chapterModules = [...new Set(CHAPTERS.map((chapter) => chapter.module))];
    const directory = chapterModules.map((module) => {
      const chapters = CHAPTERS.filter((chapter) => chapter.module === module);
      const rows = chapters.map((chapter) => {
        const done = (chapter.keyPoints || []).filter((k) => store.masteredKps.includes(k.id)).length;
        const total = (chapter.keyPoints || []).length;
        return `
        <button class="directory-row" data-home-chapter="${chapter.id}" type="button">
          <span class="directory-number">${String(chapter.number).padStart(2, '0')}</span>
          <span>${MD.escapeHtml(chapter.title.replace(/^第\d+章\s*/, ''))}</span>
          <span class="directory-count">${done}/${total}</span>
        </button>`;
      }).join('');
      return `<section class="directory-module"><h3>${MD.escapeHtml(module)}</h3>${rows}</section>`;
    }).join('');

    appRoot.innerHTML = `
      <div class="page-wrap view-enter">
        <section class="home-spread">
          <div class="home-hero">
            <h1 class="home-hero__title">编译原理</h1>
            <p class="home-intro">覆盖 9 章考点、课后习题与 4 套期末真题，支持按考纲重点训练与完全离线复习。</p>
            <div class="home-hero__actions">
              <button class="btn btn--primary btn--lg" id="homeEnterStudyBtn" type="button">${stats.masteredKps || (CHAPTERS[0] && store.lastChapterId !== CHAPTERS[0].id) ? '继续学习' : '开始学习'} ${ICON.arrowRight}</button>
              <button class="btn btn--secondary btn--lg" id="homeEnterFocusBtn" type="button">考前重点</button>
            </div>
            ${(hasResume || hasActiveExam) ? `
              <div class="home-resume-row">
                ${hasResume ? `<button class="text-link" id="homeResumeBtn" type="button">继续上次刷题 ${store.lastPractice.index + 1}/${store.lastPractice.queue.length} ${ICON.arrowRight}</button>` : ''}
                ${hasActiveExam ? `<button class="text-link" id="homeResumeExamBtn" type="button">返回进行中的模拟考 ${ICON.arrowRight}</button>` : ''}
              </div>
            ` : ''}
            <dl class="home-facts">
              <div><dt>已掌握考点</dt><dd>${stats.masteredKps}/${stats.totalKps}</dd></div>
              <div><dt>总题库</dt><dd>${allQuestions.length}</dd></div>
              <div><dt>真题套卷</dt><dd>${EXAMS.length}</dd></div>
            </dl>
          </div>

          <section class="playground-win" aria-labelledby="demoHeading">
            <div class="playground-bar">
              <h2 id="demoHeading">表达式编译演示</h2>
              <select class="field-select" id="homePreset" aria-label="选择示例表达式">
                <option value="">切换示例</option>
                ${presets.map((p) => `<option value="${MD.escapeHtml(p)}">${MD.escapeHtml(p)}</option>`).join('')}
              </select>
            </div>

            <div class="playground-input-row">
              <span class="playground-prompt">&gt;</span>
              <input class="playground-input" id="homeExprInput" aria-label="算术表达式或赋值语句" type="text" value="${MD.escapeHtml(ui.homeExpr)}" placeholder="pos = init + rate * 60" autocomplete="off" spellcheck="false" />
            </div>

            <div class="playground-tabs">
              <div class="segmented" role="tablist">
                <button class="segmented__item ${ui.homeStage === 'tokens' ? 'is-active' : ''}" data-hstage="tokens" type="button">词法流</button>
                <button class="segmented__item ${ui.homeStage === 'trace' ? 'is-active' : ''}" data-hstage="trace" type="button">推演</button>
                <button class="segmented__item ${ui.homeStage === 'ast' ? 'is-active' : ''}" data-hstage="ast" type="button">语法树</button>
                <button class="segmented__item ${ui.homeStage === 'ir' ? 'is-active' : ''}" data-hstage="ir" type="button">三地址码</button>
                <button class="segmented__item ${ui.homeStage === 'asm' ? 'is-active' : ''}" data-hstage="asm" type="button">目标指令</button>
              </div>
              <span class="meta-label" id="playgroundMeta">实时可视化</span>
            </div>

            <div class="playground-canvas" id="playgroundCanvas"></div>
          </section>
        </section>

        <section class="home-directory">
          <header class="home-directory__head">
            <div class="row-inline">
              <h2>章节目录</h2>
              <span class="meta-label">已掌握 ${stats.masteredKps} / ${stats.totalKps}</span>
            </div>
            <button class="text-link" id="homeSyntaxLesson" type="button">例 5.17 语法分析全过程 ${ICON.arrowRight}</button>
          </header>
          <div class="directory-grid">${directory}</div>
        </section>
      </div>
    `;

    function updatePlayground() {
      const canvas = document.getElementById('playgroundCanvas');
      const meta = document.getElementById('playgroundMeta');
      if (!canvas) return;
      const tokens = lexExpression(ui.homeExpr);

      clearInterval(traceTimer);
      if (ui.homeStage === 'trace') {
        meta.textContent = '递归下降分析';
        showParseTrace(canvas, tokens);
        return;
      }
      if (ui.homeStage === 'tokens') {
        meta.textContent = `${tokens.length} 个词法单元`;
        canvas.innerHTML = tokens.length
          ? `<div class="token-stream">${tokens.map((t, i) => `
              <div class="token-chip token-chip--${t.cls}" style="animation-delay:${i * 25}ms">
                <span class="token-chip__val">${MD.escapeHtml(t.val)}</span>
                <span class="token-chip__type">${t.type}</span>
              </div>
            `).join('')}</div>`
          : '<div class="playground-hint">在上方输入任意表达式，实时查看词法切分</div>';
        return;
      }

      try {
        const ast = parseExpression(tokens);
        if (ui.homeStage === 'ast') {
          meta.textContent = '根节点 → 操作数';
          canvas.innerHTML = renderAstSvg(ast);
        } else {
          const { ir, asm } = genIrAndAsm(ast);
          const list = ui.homeStage === 'ir' ? ir : asm;
          meta.textContent = `${list.length} 条${ui.homeStage === 'ir' ? '三地址码' : '目标指令'}`;
          canvas.innerHTML = `<div class="code-stage">${list.map((row, idx) => `
            <div class="code-line" style="animation-delay:${idx * 35}ms">
              <span class="code-line__ln">${String(idx + 1).padStart(2, '0')}</span>
              <span>${MD.escapeHtml(row.code)}</span>
              <span class="code-line__op">${row.tag}</span>
            </div>
          `).join('')}</div>`;
        }
      } catch (err) {
        meta.textContent = '等待完整表达式';
        canvas.innerHTML = `<div class="playground-hint">${MD.escapeHtml(err.message)}</div>`;
      }
    }

    updatePlayground();

    document.getElementById('homeSyntaxLesson').onclick = openSyntaxLesson;
    document.getElementById('homeEnterStudyBtn').onclick = () => setView('knowledge');
    document.getElementById('homeEnterFocusBtn').onclick = () => { ui.practice = null; setView('focus'); };
    const homeResumeBtn = document.getElementById('homeResumeBtn');
    if (homeResumeBtn) homeResumeBtn.onclick = () => resumeLastPractice();
    const homeResumeExamBtn = document.getElementById('homeResumeExamBtn');
    if (homeResumeExamBtn) homeResumeExamBtn.onclick = () => setView('exams');

    const input = document.getElementById('homeExprInput');
    input.oninput = () => {
      ui.homeExpr = input.value;
      updatePlayground();
    };

    const preset = document.getElementById('homePreset');
    preset.onchange = () => {
      if (!preset.value) return;
      ui.homeExpr = input.value = preset.value;
      preset.value = '';
      updatePlayground();
    };

    appRoot.querySelectorAll('[data-home-chapter]').forEach((btn) => {
      btn.onclick = () => {
        ui.knowledgeChapterId = store.lastChapterId = btn.dataset.homeChapter;
        ui.knowledgeFilter = 'all';
        saveState();
        setView('knowledge');
      };
    });

    appRoot.querySelectorAll('[data-hstage]').forEach((btn) => {
      btn.onclick = () => {
        ui.homeStage = btn.dataset.hstage;
        appRoot.querySelectorAll('[data-hstage]').forEach((b) => b.classList.toggle('is-active', b.dataset.hstage === ui.homeStage));
        updatePlayground();
      };
    });
  }

  // ========================================================================
  // VIEW 1: Interactive Knowledge Study Workspace
  // ========================================================================

  function renderKnowledge() {
    const s = getStats();
    const chIndex = Math.max(0, CHAPTERS.findIndex((c) => c.id === ui.knowledgeChapterId));
    const ch = CHAPTERS[chIndex] || CHAPTERS[0];
    const allKps = ch ? ch.keyPoints || [] : [];
    const chMastered = allKps.filter((k) => store.masteredKps.includes(k.id)).length;
    const chPct = allKps.length ? Math.round((chMastered / allKps.length) * 100) : 0;
    const chQs = QUESTIONS.filter((q) => q.chapterId === ch.id);
    const hasResume = store.lastPractice && Array.isArray(store.lastPractice.queue) && store.lastPractice.queue.length > 0;

    subNav.classList.add('is-hidden');
    subNavInner.innerHTML = '';

    const filteredKps = allKps.filter((kp) => {
      if (ui.knowledgeFilter === 'core' && kp.importance < 3) return false;
      if (ui.knowledgeFilter === 'unmastered' && store.masteredKps.includes(kp.id)) return false;
      return true;
    });

    const modules = ['编译基础', '编译前端', '编译后端'];
    let sidebarGroupsHtml = '';
    for (const mod of modules) {
      const modChs = CHAPTERS.filter((c) => c.module === mod);
      if (!modChs.length) continue;
      sidebarGroupsHtml += `<div class="sidebar-group" data-module="${MD.escapeHtml(mod)}"><div class="sidebar-group__label">${MD.escapeHtml(mod)}</div>`;
      for (const c of modChs) {
        const isCurrent = c.id === ch.id;
        const done = (c.keyPoints || []).filter((k) => store.masteredKps.includes(k.id)).length;
        const total = (c.keyPoints || []).length;
        const shortTitle = c.title.replace(/^第\d+章\s*/, '');

        sidebarGroupsHtml += `
          <button class="chapter-nav-btn ${isCurrent ? 'is-active' : ''}" data-select-ch="${c.id}" type="button">
            <span class="chapter-nav-btn__idx">${String(c.number).padStart(2, '0')}</span>
            <span class="chapter-nav-btn__title">${MD.escapeHtml(shortTitle)}</span>
            <span class="chapter-nav-btn__stat">${done}/${total}</span>
          </button>
        `;

        if (isCurrent && (c.keyPoints || []).length) {
          sidebarGroupsHtml += '<div class="kp-toc">';
          for (const kp of c.keyPoints) {
            const mastered = store.masteredKps.includes(kp.id);
            sidebarGroupsHtml += `
              <button class="kp-toc__item ${mastered ? 'is-mastered' : ''}" data-scroll-kp="${kp.id}" type="button">
                <span class="kp-toc__dot" aria-hidden="true"></span>
                <span>${MD.escapeHtml(kp.title)}</span>
              </button>
            `;
          }
          sidebarGroupsHtml += '</div>';
        }
      }
      sidebarGroupsHtml += '</div>';
    }

    const prevCh = chIndex > 0 ? CHAPTERS[chIndex - 1] : null;
    const nextCh = chIndex < CHAPTERS.length - 1 ? CHAPTERS[chIndex + 1] : null;

    appRoot.innerHTML = `
      <div class="page-wrap view-enter">
        <label class="mobile-directory">章节
          <select class="field-select" id="mobileChapter">${CHAPTERS.map((c) => `<option value="${c.id}" ${c.id === ch.id ? 'selected' : ''}>${MD.escapeHtml(c.title)}</option>`).join('')}</select>
        </label>
        <div class="study-layout">
          <aside class="study-sidebar" aria-label="课程目录">
            <div class="sidebar-summary">
              <div class="sidebar-summary__row">
                <span>考点掌握</span>
                <span class="sidebar-summary__val">${s.masteredKps} / ${s.totalKps}</span>
              </div>
              <div class="progress-line"><div class="progress-line__fill progress-line__fill--ok" style="width:${s.kpPct}%"></div></div>
              ${hasResume ? `
                <button class="sidebar-resume" id="sidebarResumeBtn" type="button">
                  <span>继续上次练习</span>
                  <span class="mono">${store.lastPractice.index + 1}/${store.lastPractice.queue.length}</span>
                </button>
              ` : ''}
            </div>
            ${sidebarGroupsHtml}
          </aside>

          <div class="study-main">
            <section class="chapter-header">
              <div class="chapter-header__top">
                <div>
                  <h1 class="chapter-header__title">${MD.escapeHtml(ch.title)}</h1>
                  <p class="chapter-header__summary">${MD.escapeHtml(ch.summary || '')}</p>
                </div>
                <button class="btn btn--primary btn--sm" id="drillChapterBtn" type="button">练本章 (${chQs.length})</button>
              </div>
              <div class="chapter-header__bar">
                <div class="segmented" role="tablist">
                  <button class="segmented__item ${ui.knowledgeFilter === 'all' ? 'is-active' : ''}" data-kp-filter="all" type="button">全部 (${allKps.length})</button>
                  <button class="segmented__item ${ui.knowledgeFilter === 'core' ? 'is-active' : ''}" data-kp-filter="core" type="button">核心必考</button>
                  <button class="segmented__item ${ui.knowledgeFilter === 'unmastered' ? 'is-active' : ''}" data-kp-filter="unmastered" type="button">未掌握</button>
                </div>
                <div class="chapter-header__meter">
                  <span class="meta-label">考频 ${MD.escapeHtml(ch.examWeight || '高')}</span>
                  <div class="progress-line"><div class="progress-line__fill progress-line__fill--ok" id="chMasteryFill" style="width:${chPct}%"></div></div>
                  <span class="meta-label mono" id="chMasteryTxt">${chMastered}/${allKps.length}</span>
                </div>
              </div>
            </section>

            ${ch.id === 'ch05' ? '<syntax-lesson id="syntax-lesson"></syntax-lesson>' : ''}
            ${filteredKps.length
              ? filteredKps.map((kp) => renderKeyPointArticle(kp, false)).join('')
              : '<div class="empty-state"><h3>当前筛选下暂无知识点</h3><p>切换上方筛选条件查看本章全部内容</p></div>'}

            <nav class="chapter-pager" aria-label="章节翻页">
              ${prevCh ? `<button class="btn btn--secondary" data-select-ch="${prevCh.id}" type="button">${ICON.arrowLeft} ${MD.escapeHtml(prevCh.title)}</button>` : '<span></span>'}
              ${nextCh ? `<button class="btn btn--secondary" data-select-ch="${nextCh.id}" type="button">${MD.escapeHtml(nextCh.title)} ${ICON.arrowRight}</button>` : '<span></span>'}
            </nav>
          </div>
        </div>
      </div>
    `;

    document.getElementById('mobileChapter').onchange = (e) => {
      appRoot.querySelector(`[data-select-ch="${e.target.value}"]`).click();
    };
    const resumeBtn = document.getElementById('sidebarResumeBtn');
    if (resumeBtn) resumeBtn.onclick = () => resumeLastPractice(resumeBtn);

    const drillChapterBtn = document.getElementById('drillChapterBtn');
    drillChapterBtn.onclick = () => {
      startPracticeSession(ch.title + ' 巩固练习', 'chapter', chQs.map((q) => q.id), false, drillChapterBtn);
    };

    appRoot.querySelectorAll('[data-select-ch]').forEach((btn) => {
      btn.onclick = () => {
        ui.knowledgeChapterId = btn.dataset.selectCh;
        store.lastChapterId = ui.knowledgeChapterId;
        saveState();
        renderKnowledge();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
    });

    appRoot.querySelectorAll('[data-scroll-kp]').forEach((btn) => {
      btn.onclick = () => {
        const el = document.getElementById('kp-' + btn.dataset.scrollKp);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        else {
          ui.knowledgeFilter = 'all';
          renderKnowledge();
          setTimeout(() => {
            const t = document.getElementById('kp-' + btn.dataset.scrollKp);
            if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 30);
        }
      };
    });

    appRoot.querySelectorAll('[data-kp-filter]').forEach((btn) => {
      btn.onclick = () => { ui.knowledgeFilter = btn.dataset.kpFilter; renderKnowledge(); };
    });

    bindKnowledgeActions(appRoot);
  }

  function renderKeyPointArticle(kp, compact) {
    const mastered = store.masteredKps.includes(kp.id);
    const linkedIds = KP_QUESTION_IDS.get(kp.id) || [];
    const idxCode = KP_INDEX_MAP.get(kp.id) || '';

    // Interactive Step-by-Step Walkthrough
    const totalSteps = (kp.algorithmSteps || []).length;
    const walkCount = ui.stepWalkthrough[kp.id];
    const isStepping = typeof walkCount === 'number' && !compact;
    const shownSteps = isStepping ? kp.algorithmSteps.slice(0, walkCount) : (kp.algorithmSteps || []);

    const stepsHtml = totalSteps
      ? `<div class="kp-section">
           <div class="kp-section__head">
             <h4 class="kp-section__label">解题与算法步骤（${totalSteps} 步）</h4>
             ${!compact && totalSteps > 1 ? `
               <button class="btn btn--ghost btn--sm" data-toggle-step="${kp.id}" type="button">
                 ${isStepping ? '展开全部步骤' : '逐步演练'}
               </button>
             ` : ''}
           </div>
           <ol class="step-list">
             ${shownSteps.map((st, idx) => `<li><span class="step-list__num">${String(idx + 1).padStart(2, '0')}</span><div class="md-content">${MD.renderInline(st)}</div></li>`).join('')}
           </ol>
           ${isStepping ? `
             <div class="step-controls">
               ${walkCount < totalSteps
                 ? `<button class="btn btn--primary btn--sm" data-next-step="${kp.id}" type="button">显示第 ${walkCount + 1} 步 / 共 ${totalSteps} 步</button>`
                 : `<span class="badge badge--correct">全部步骤已演练完成</span><button class="btn btn--ghost btn--sm" data-reset-step="${kp.id}" type="button">重新演练</button>`}
             </div>
           ` : ''}
         </div>`
      : '';

    const pitfallsHtml = (kp.pitfalls && kp.pitfalls.length)
      ? `<div class="kp-section">
           <div class="kp-section__head"><h4 class="kp-section__label">高频易错点</h4></div>
           <div class="note-block note-block--pitfall"><ul>${kp.pitfalls.map((p) => '<li>' + MD.renderInline(p) + '</li>').join('')}</ul></div>
         </div>`
      : '';

    const examplesHtml = (kp.examples && kp.examples.length)
      ? `<div class="kp-section">
           <div class="kp-section__head"><h4 class="kp-section__label">典型例题与结论</h4></div>
           <div class="note-block"><ul>${kp.examples.map((ex) => '<li>' + MD.renderInline(ex) + '</li>').join('')}</ul></div>
         </div>`
      : '';

    const imgsHtml = (kp.images && kp.images.length)
      ? `<div class="kp-section">
           <div class="kp-section__head"><h4 class="kp-section__label">课件图解（点击放大）</h4></div>
           <div class="img-grid">
             ${kp.images.map((im, idx) => `
               <div class="img-thumb" data-lightbox="${MD.escapeHtml(imgSrc(im))}" data-caption="${MD.escapeHtml(kp.title + ' · 图 ' + (idx + 1))}">
                 <img src="${MD.escapeHtml(imgSrc(im))}" alt="${MD.escapeHtml(kp.title)}" loading="lazy" />
                 <div class="img-thumb__cap">图 ${idx + 1}</div>
               </div>
             `).join('')}
           </div>
         </div>`
      : '';

    // Personal Study Note (respect explicit user collapse even when savedNote exists)
    const savedNote = store.notes[kp.id] || '';
    const noteOpen = !compact && (ui.openNotes[kp.id] ?? Boolean(savedNote));
    const noteHtml = noteOpen
      ? `<div class="personal-note">
           <span class="kp-section__label">个人速记（自动保存）</span>
           <textarea data-kp-note="${kp.id}" placeholder="写下你的记忆口诀、易混点或考前提醒...">${MD.escapeHtml(savedNote)}</textarea>
         </div>`
      : '';

    const sourcesHtml = (kp.sources && kp.sources.length)
      ? `<div class="kp-source">参考课件：${MD.escapeHtml(kp.sources.join(' / '))}</div>`
      : '';

    return `
      <article class="kp-article ${mastered ? 'is-mastered' : ''}" id="kp-${kp.id}">
        <div class="kp-article__head">
          <div>
            <div class="kp-article__title-row">
              <span class="kp-article__idx">${idxCode}</span>
              <h2 class="kp-article__title">${MD.escapeHtml(kp.title)}</h2>
            </div>
            <div class="kp-article__meta">
              ${kp.importance >= 3 ? '<span class="badge badge--accent">核心必考</span>' : ''}
              ${mastered ? '<span class="badge badge--correct">已掌握</span>' : ''}
              ${(kp.tags || []).map((t) => '<span class="badge">' + MD.escapeHtml(t) + '</span>').join('')}
            </div>
          </div>
          ${compact ? '' : `
            <div class="kp-article__actions">
              <button class="btn btn--ghost btn--sm" data-toggle-note="${kp.id}" type="button" title="记笔记">${ICON.note} 速记</button>
              <button class="btn ${mastered ? 'btn--correct' : 'btn--secondary'} btn--sm" data-toggle-master="${kp.id}" type="button">
                ${mastered ? ICON.check + ' 已掌握' : '标记掌握'}
              </button>
            </div>
          `}
        </div>
        <div class="md-content">${MD.renderMarkdown(kp.contentMarkdown)}</div>
        ${stepsHtml}
        ${pitfallsHtml}
        ${examplesHtml}
        ${imgsHtml}
        ${!compact && kp.recap ? `
          <section class="kp-recap">
            <h3>本节小结</h3>
            <p class="md-content">${MD.renderInline(kp.recap)}</p>
            ${linkedIds.length ? `<button class="btn btn--secondary btn--sm" data-start-quiz="${kp.id}" type="button">${ICON.quiz} 随堂测（${linkedIds.length} 题）</button>` : ''}
          </section>
        ` : ''}
        ${noteHtml}
        ${sourcesHtml}
      </article>
    `;
  }

  function syncKnowledgeProgress(chapterId) {
    const s = getStats();
    const sumVal = appRoot.querySelector('.sidebar-summary__val');
    if (sumVal) sumVal.textContent = `${s.masteredKps} / ${s.totalKps}`;
    const sumBar = appRoot.querySelector('.sidebar-summary .progress-line__fill');
    if (sumBar) sumBar.style.width = `${s.kpPct}%`;
    const ch = CHAPTER_MAP.get(chapterId);
    if (!ch) return;
    const allKps = ch.keyPoints || [];
    const done = allKps.filter((k) => store.masteredKps.includes(k.id)).length;
    const pct = allKps.length ? Math.round((done / allKps.length) * 100) : 0;
    const statEl = appRoot.querySelector(`[data-select-ch="${chapterId}"] .chapter-nav-btn__stat`);
    if (statEl) statEl.textContent = `${done}/${allKps.length}`;
    const chTxt = document.getElementById('chMasteryTxt');
    if (chTxt) chTxt.textContent = `${done}/${allKps.length}`;
    const chFill = document.getElementById('chMasteryFill');
    if (chFill) chFill.style.width = `${pct}%`;
    for (const kp of allKps) {
      const toc = appRoot.querySelector(`[data-scroll-kp="${kp.id}"]`);
      if (toc) toc.classList.toggle('is-mastered', store.masteredKps.includes(kp.id));
    }
  }

  function patchKeyPointCard(kpId, focusSelector) {
    const kp = KP_MAP.get(kpId);
    const oldEl = document.getElementById('kp-' + kpId);
    if (!kp || !oldEl) { renderKnowledge(); return; }
    const hiddenByFilter = ui.knowledgeFilter === 'unmastered' && store.masteredKps.includes(kpId);
    if (hiddenByFilter) {
      oldEl.remove();
      if (!appRoot.querySelector('.study-main .kp-article')) {
        const pager = appRoot.querySelector('.chapter-pager');
        if (pager) pager.insertAdjacentHTML('beforebegin', '<div class="empty-state"><h3>当前筛选下暂无知识点</h3><p>切换上方筛选条件查看本章全部内容</p></div>');
      }
    } else {
      const wrapper = document.createElement('div');
      wrapper.innerHTML = renderKeyPointArticle(kp, false);
      const nextEl = wrapper.firstElementChild;
      oldEl.replaceWith(nextEl);
      bindKnowledgeActions(nextEl);
      if (focusSelector) nextEl.querySelector(focusSelector)?.focus({ preventScroll: true });
    }
    syncKnowledgeProgress(ui.knowledgeChapterId);
  }

  function bindKnowledgeActions(container) {
    container.querySelectorAll('[data-toggle-master]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.toggleMaster;
        toggleMasteredKp(id);
        patchKeyPointCard(id, `[data-toggle-master="${id}"]`);
      };
    });
    container.querySelectorAll('[data-toggle-step]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.toggleStep;
        ui.stepWalkthrough[id] = typeof ui.stepWalkthrough[id] === 'number' ? null : 1;
        patchKeyPointCard(id, `[data-toggle-step="${id}"]`);
      };
    });
    container.querySelectorAll('[data-next-step]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.nextStep;
        ui.stepWalkthrough[id] = (ui.stepWalkthrough[id] || 1) + 1;
        patchKeyPointCard(id, `[data-next-step="${id}"], [data-reset-step="${id}"]`);
      };
    });
    container.querySelectorAll('[data-reset-step]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.resetStep;
        ui.stepWalkthrough[id] = 1;
        patchKeyPointCard(id, `[data-next-step="${id}"]`);
      };
    });
    container.querySelectorAll('[data-start-quiz]').forEach((btn) => {
      btn.onclick = () => {
        const kp = KP_MAP.get(btn.dataset.startQuiz);
        startPracticeSession(kp.title, 'quiz', KP_QUESTION_IDS.get(kp.id), false, btn, kp.id);
      };
    });
    container.querySelectorAll('[data-toggle-note]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.toggleNote;
        const currentlyOpen = ui.openNotes[id] ?? Boolean(store.notes[id]);
        ui.openNotes[id] = !currentlyOpen;
        patchKeyPointCard(id, ui.openNotes[id] ? `[data-kp-note="${id}"]` : `[data-toggle-note="${id}"]`);
      };
    });
    container.querySelectorAll('[data-kp-note]').forEach((ta) => {
      ta.oninput = () => {
        const id = ta.dataset.kpNote;
        if (ta.value.trim()) store.notes[id] = ta.value;
        else delete store.notes[id];
        saveState();
      };
    });
    bindLightboxes(container);
  }

  // ========================================================================
  // VIEW 1B: Dedicated Exam-Focus Unit Module (per instructor chat scope)
  // ========================================================================

  function filterFocusQuestions(list) {
    const f = ui.focus;
    return list.filter((q) =>
      (f.scope === 'all' || (f.scope === 'ai' ? isAiId(q.id) : !isAiId(q.id))) &&
      (f.kind === 'all' || (f.kind === 'big' ? isBigQuestion(q) : !isBigQuestion(q))) &&
      (f.status === 'all' || (f.status === 'unanswered' ? !store.history[q.id] : store.wrongIds.includes(q.id)))
    );
  }

  function renderPracticeHub() {
    subNav.classList.add('is-hidden');
    subNavInner.innerHTML = '';

    const tab = ui.practiceTab || 'focus';
    const isAi = tab === 'ai';
    const resumeSession = isAi ? store.lastAiPractice : store.lastPractice;
    const hasResume = Boolean(resumeSession?.queue?.length);
    const s = getStats();
    const subText = tab === 'focus'
      ? `按期末考纲整理 ${FOCUS_POOL.length} 题，已自动排除 ${FOCUS_EXCLUDED.size} 道不考题`
      : tab === 'ai'
        ? `根据课件改编的客观与填空题，已练 ${s.aiAnsweredQs} / ${AI_QUESTIONS.length}`
        : `课程习题与历年真题，已练 ${s.answeredQs} / ${s.totalQs}`;

    appRoot.innerHTML = `
      <div class="page-wrap page-wrap--hub view-enter">
        <header class="page-head">
          <div>
            <h1 class="page-head__title">刷题</h1>
            <p class="page-head__sub">${subText}</p>
          </div>
          <div class="page-head__actions">
            ${hasResume ? `<button class="btn btn--secondary btn--sm" id="hubResumeBtn" type="button">继续上次 (${resumeSession.index + 1}/${resumeSession.queue.length})</button>` : ''}
            <div class="segmented" role="tablist" aria-label="刷题模块">
              <button class="segmented__item ${tab === 'focus' ? 'is-active' : ''}" data-ptab="focus" type="button">考前重点</button>
              <button class="segmented__item ${tab === 'bank' ? 'is-active' : ''}" data-ptab="bank" type="button">常规题库</button>
              <button class="segmented__item ${tab === 'ai' ? 'is-active' : ''}" data-ptab="ai" type="button">AI 题库</button>
            </div>
          </div>
        </header>
        <div id="practiceTabBody" class="stack-lg"></div>
      </div>
    `;

    const hubResume = document.getElementById('hubResumeBtn');
    if (hubResume) hubResume.onclick = () => resumeLastPractice(null, resumeSession);
    appRoot.querySelectorAll('[data-ptab]').forEach((btn) => {
      btn.onclick = () => { ui.practiceTab = btn.dataset.ptab; renderPracticeHub(); };
    });

    const body = document.getElementById('practiceTabBody');
    if (tab === 'focus') renderExamFocusBody(body);
    else if (tab === 'ai') renderAiBankBody(body);
    else renderPracticeBankBody(body);
  }

  function renderExamFocusBody(container) {
    const f = ui.focus;
    const pool = FOCUS_POOL;
    const answeredCount = pool.filter((q) => store.history[q.id]).length;
    const wrongCount = pool.filter((q) => store.wrongIds.includes(q.id)).length;
    const poolPct = pool.length ? Math.round((answeredCount / pool.length) * 100) : 0;

    const coreBigIds = pool
      .filter((q) => ['ch02', 'ch03', 'ch05', 'ch07', 'ch08', 'ch09'].includes(q.chapterId) && isBigQuestion(q))
      .map((q) => q.id);
    const ch7PlusBigIds = pool
      .filter((q) => ['ch07', 'ch08', 'ch09'].includes(q.chapterId) && isBigQuestion(q))
      .map((q) => q.id);
    const ch19PdfIds = pool.filter((q) => (q.source || '').includes('ch01-ch9习题课')).map((q) => q.id);
    const filteredPoolIds = filterFocusQuestions(pool).map((q) => q.id);

    const groups = [...new Set(FOCUS_UNITS.map((u) => u.group))];
    const groupsHtml = groups.map((groupName) => {
      const units = FOCUS_UNITS.filter((u) => u.group === groupName);
      const rows = units.map((u) => {
        const allIds = pool.filter(u.match);
        const matched = filterFocusQuestions(allIds);
        const bigList = allIds.filter((q) =>
          isBigQuestion(q) &&
          (f.scope === 'all' || (f.scope === 'ai' ? isAiId(q.id) : !isAiId(q.id)))
        );
        const done = allIds.filter((q) => store.history[q.id]).length;
        const pct = allIds.length ? Math.round((done / allIds.length) * 100) : 0;
        const idxNum = u.num.replace(/^UNIT\s*/i, '');
        const outlineHtml = u.tags.map((t) => {
          const text = MD.escapeHtml(t.text);
          if (t.hot) return `<span class="unit-row__hot">${text}</span>`;
          if (t.skip) return `<span class="unit-row__skip">${text}</span>`;
          return text;
        }).join(' · ');
        return `
          <div class="unit-row ${u.core ? 'unit-row--core' : ''}">
            <span class="unit-row__idx">${idxNum}</span>
            <div class="unit-row__main">
              <div class="unit-row__title-line">
                <h3 class="unit-row__title">${MD.escapeHtml(u.title)}</h3>
                ${u.core ? `<span class="badge badge--accent">${MD.escapeHtml(u.badge)}</span>` : ''}
              </div>
              <p class="unit-row__outline">${outlineHtml}</p>
            </div>
            <div class="unit-row__progress">
              <div class="progress-line"><div class="progress-line__fill progress-line__fill--ok" style="width:${pct}%"></div></div>
              <div class="unit-row__counts"><span>${done}/${allIds.length} 已练</span><span>${allIds.filter(isBigQuestion).length} 大题</span></div>
            </div>
            <div class="unit-row__actions">
              <button class="btn ${u.core ? 'btn--primary' : 'btn--secondary'} btn--sm" data-focus-unit="${u.id}" type="button" ${matched.length ? '' : 'disabled'}>练 ${matched.length} 题</button>
              ${bigList.length ? `<button class="btn btn--ghost btn--sm" data-focus-big="${u.id}" type="button">大题</button>` : ''}
              <button class="btn btn--ghost btn--sm" data-focus-ch="${u.chapterId}" type="button" title="查看对应章节知识点">考点</button>
            </div>
          </div>
        `;
      }).join('');
      return `
        <section class="unit-group">
          <h2 class="section-label">${MD.escapeHtml(groupName)}</h2>
          <div class="sheet sheet--flush">${rows}</div>
        </section>
      `;
    }).join('');

    const excludedRows = [...FOCUS_EXCLUDED.entries()].map(([id, meta]) => {
      const q = QUESTION_MAP.get(id);
      if (!q) return '';
      const preview = q.stem.replace(/\s+/g, ' ').slice(0, 80);
      return `
        <div class="excluded-item">
          <div>
            <span class="badge badge--wrong">${MD.escapeHtml(meta.section)}</span>
            <span class="meta-label"> ${MD.escapeHtml(meta.reason)}</span>
            <div class="excluded-item__stem">${MD.escapeHtml(preview)}${q.stem.length > 80 ? '…' : ''}</div>
          </div>
          <button class="btn btn--ghost btn--sm" data-focus-peek="${id}" type="button">查看</button>
        </div>
      `;
    }).join('');

    container.innerHTML = `
      <section class="sheet focus-summary">
        <div class="focus-summary__top">
          <p class="focus-summary__desc">大题集中在文法自动机、LL(1)、SLR、LR(0)、LR(1)、LALR，以及第 7 章及之后的中间代码生成、存储分配、代码优化与目标代码生成综合题。</p>
          <span class="focus-summary__stat">已练 ${answeredCount}/${pool.length} · ${poolPct}% · 错题 ${wrongCount}</span>
        </div>
        <div class="progress-line"><div class="progress-line__fill progress-line__fill--ok" style="width:${poolPct}%"></div></div>
        <div class="focus-summary__bar">
          <div class="row-inline">
            <button class="btn btn--primary btn--sm" id="focusCoreBigBtn" type="button">核心大题 (${coreBigIds.length})</button>
            <button class="btn btn--secondary btn--sm" id="focusCh7BigBtn" type="button">第 7–10 章大题 (${ch7PlusBigIds.length})</button>
            <button class="btn btn--secondary btn--sm" id="focusFilteredBtn" type="button" ${filteredPoolIds.length ? '' : 'disabled'}>随机 20 题</button>
            ${ch19PdfIds.length ? `<button class="text-link" id="focusCh19Btn" type="button">ch01-ch9习题课 (${ch19PdfIds.length})</button>` : ''}
          </div>
          <div class="row-inline">
            <select class="field-select" id="focusKindSel" aria-label="按题型筛选">
              <option value="all" ${f.kind === 'all' ? 'selected' : ''}>全部题型</option>
              <option value="big" ${f.kind === 'big' ? 'selected' : ''}>仅大题</option>
              <option value="obj" ${f.kind === 'obj' ? 'selected' : ''}>仅客观与填空</option>
            </select>
            <select class="field-select" id="focusScopeSel" aria-label="按题库来源筛选">
              <option value="all" ${f.scope === 'all' ? 'selected' : ''}>全部来源</option>
              <option value="core" ${f.scope === 'core' ? 'selected' : ''}>仅原题库</option>
              <option value="ai" ${f.scope === 'ai' ? 'selected' : ''}>仅 AI 题</option>
            </select>
            <select class="field-select" id="focusStatusSel" aria-label="按作答状态筛选">
              <option value="all" ${f.status === 'all' ? 'selected' : ''}>全部状态</option>
              <option value="unanswered" ${f.status === 'unanswered' ? 'selected' : ''}>仅未做</option>
              <option value="wrong" ${f.status === 'wrong' ? 'selected' : ''}>仅错题</option>
            </select>
          </div>
        </div>
      </section>

      ${groupsHtml}

      <div class="sheet sheet--flush">
        <details class="disclosure">
          <summary>
            <span>已按考纲排除的题目 (${FOCUS_EXCLUDED.size})</span>
            <span class="meta-label">算符优先 · 6.6 · 6.8，另含 ${FOCUS_PARTIAL_NOTES.size} 题局部提示</span>
          </summary>
          <div class="disclosure__body">
            <p class="focus-summary__desc">排除题目仍保留在完整题库中。综合题 q-ch05-041 仅第 5 问算符优先可跳过，q-ch06-012 仅选项 D 涉及 6.8，两题保留训练并在作答页显示提示。</p>
            <div>${excludedRows}</div>
          </div>
        </details>
      </div>
    `;

    document.getElementById('focusKindSel').onchange = (e) => { ui.focus.kind = e.target.value; renderPracticeHub(); };
    document.getElementById('focusScopeSel').onchange = (e) => { ui.focus.scope = e.target.value; renderPracticeHub(); };
    document.getElementById('focusStatusSel').onchange = (e) => { ui.focus.status = e.target.value; renderPracticeHub(); };

    document.getElementById('focusCoreBigBtn').onclick = () => startPracticeSession('核心大题全练', 'focus', coreBigIds);
    document.getElementById('focusCh7BigBtn').onclick = () => startPracticeSession('第 7–10 章综合大题', 'focus', ch7PlusBigIds);
    const ch19Btn = document.getElementById('focusCh19Btn');
    if (ch19Btn) ch19Btn.onclick = () => startPracticeSession('ch01-ch9习题课原题', 'focus', ch19PdfIds);
    document.getElementById('focusFilteredBtn').onclick = () => startPracticeSession('考前重点随机 20 题', 'focus', shuffleArray(filteredPoolIds).slice(0, 20));

    container.querySelectorAll('[data-focus-unit]').forEach((btn) => {
      btn.onclick = () => {
        const unit = FOCUS_UNITS.find((u) => u.id === btn.dataset.focusUnit);
        if (!unit) return;
        startPracticeSession(unit.title, 'focus', filterFocusQuestions(pool.filter(unit.match)).map((q) => q.id));
      };
    });
    container.querySelectorAll('[data-focus-big]').forEach((btn) => {
      btn.onclick = () => {
        const unit = FOCUS_UNITS.find((u) => u.id === btn.dataset.focusBig);
        if (!unit) return;
        const ids = pool.filter((q) =>
          unit.match(q) &&
          isBigQuestion(q) &&
          (f.scope === 'all' || (f.scope === 'ai' ? isAiId(q.id) : !isAiId(q.id)))
        ).map((q) => q.id);
        startPracticeSession(unit.title + ' · 大题', 'focus', ids);
      };
    });
    container.querySelectorAll('[data-focus-ch]').forEach((btn) => {
      btn.onclick = () => {
        ui.knowledgeChapterId = store.lastChapterId = btn.dataset.focusCh;
        ui.knowledgeFilter = 'all';
        saveState();
        setView('knowledge');
      };
    });
    container.querySelectorAll('[data-focus-peek]').forEach((btn) => {
      btn.onclick = () => startPracticeSession('已排除考点预览', 'focus', [btn.dataset.focusPeek], true);
    });
  }

  // ========================================================================
  // VIEW 2: Practice Studio
  // ========================================================================

  function captureLearningPosition(trigger) {
    if (!trigger) return null;
    return {
      chapterId: ui.knowledgeChapterId,
      filter: ui.knowledgeFilter,
      scrollY: window.scrollY,
      selector: trigger.id ? '#' + trigger.id : `[data-start-quiz="${trigger.dataset.startQuiz}"]`
    };
  }

  function exitPractice() {
    const mode = ui.practice?.mode;
    const position = ui.practice && ui.practice.learningPosition;
    ui.practice = null;
    if (!position) {
      if (mode === 'exam-focus' || mode === 'exam-practice') { setView('exams'); return; }
      if (mode === 'favorites' || mode === 'single') { setView('notebook'); return; }
      if (mode === 'focus') ui.practiceTab = 'focus';
      else if (mode === 'ai-bank') ui.practiceTab = 'ai';
      else ui.practiceTab = 'bank';
      setView('practice');
      return;
    }
    ui.knowledgeChapterId = position.chapterId;
    ui.knowledgeFilter = position.filter;
    store.lastChapterId = position.chapterId;
    saveState();
    setView('knowledge');
    window.scrollTo({ top: position.scrollY, behavior: 'instant' });
    appRoot.querySelector(position.selector)?.focus({ preventScroll: true });
  }

  function startPracticeSession(title, mode, questionIds, studyMode, trigger, quizKey) {
    const allowMixed = MIXED_MODES.has(mode);
    const validIds = questionIds.filter((id) => QUESTION_MAP.has(id) && (allowMixed || isAiId(id) === (mode === 'ai-bank')));
    if (!validIds.length) { showToast('当前条件下暂无题目'); return; }
    let initialAnswers = {};
    let initialIndex = 0;
    if (mode === 'quiz' && quizKey) {
      const saved = store.quizSessions[quizKey]
        || (store.lastPractice && store.lastPractice.mode === 'quiz' && store.lastPractice.title === title ? store.lastPractice : null);
      if (saved && saved.answers && typeof saved.answers === 'object') {
        const restored = cleanQuizSession({ ...saved, quizKey, queue: validIds });
        initialAnswers = restored.answers;
        const nextUnanswered = validIds.findIndex(id => !initialAnswers[id]?.submitted);
        initialIndex = nextUnanswered < 0 ? 0 : nextUnanswered;
      }
    }
    ui.practice = {
      title, mode, quizKey: quizKey || '', queue: validIds, index: initialIndex, answers: initialAnswers, studyMode: !!studyMode,
      learningPosition: captureLearningPosition(trigger)
    };
    persistPracticeSession();
    setView(mode === 'quiz' ? 'quiz' : mode === 'ai-bank' ? 'ai-bank' : mode === 'focus' ? 'focus' : 'practice');
  }

  function resumeLastPractice(trigger, lp = store.lastPractice) {
    if (lp?.mode === 'quiz' || lp?.quizKey) lp = cleanQuizSession(lp);
    if (!lp?.queue?.length) return;
    const validQueue = lp.queue.filter((id) => QUESTION_MAP.has(id));
    if (!validQueue.length) return;
    ui.practice = {
      title: lp.title || '继续练习',
      mode: lp.mode || 'resume',
      quizKey: lp.quizKey || '',
      queue: validQueue,
      index: Math.min(lp.index || 0, validQueue.length - 1),
      answers: lp.answers || {},
      studyMode: !!lp.studyMode,
      learningPosition: captureLearningPosition(trigger)
    };
    const mode = ui.practice.mode;
    setView(mode === 'quiz' ? 'quiz' : mode === 'ai-bank' ? 'ai-bank' : mode === 'focus' ? 'focus' : 'practice');
  }

  function renderAiBankBody(container) {
    const filters = ui.aiBank;
    const types = QUESTION_TYPES.filter((t) => AI_QUESTIONS.some((q) => q.type === t));
    if (filters.type !== 'all' && !types.includes(filters.type)) filters.type = 'all';
    const options = (entries, selected) => entries.map(([value, label]) =>
      `<option value="${MD.escapeHtml(value)}"${String(selected) === value ? ' selected' : ''}>${MD.escapeHtml(label)}</option>`
    ).join('');
    const chapters = [['all', '全部章节'], ['foundations', '第 1–2 章'],
      ...CHAPTERS.map((chapter) => [chapter.id, chapter.title])];
    const hasResume = Boolean(store.lastAiPractice?.queue?.length);

    container.innerHTML = `
      <form class="sheet sheet--padded stack-md" id="aiBankForm">
        <div class="ai-filters">
          <label class="field-stack">章节<select class="field-select" name="chapter">${options(chapters, filters.chapter)}</select></label>
          <label class="field-stack">出处<select class="field-select" name="source"><option value="">全部出处</option>${sourceOptions(aiSources, filters.source)}</select></label>
          <label class="field-stack">题型<select class="field-select" name="type">${options([['all', '全部题型'], ...types.map((type) => [type, type])], filters.type)}</select></label>
          <label class="field-stack">范围<select class="field-select" name="status">${options([['all', '全部题目'], ['unanswered', '未练题目'], ['wrong', '错题重练'], ['favorites', '我的收藏']], filters.status)}</select></label>
          <label class="field-stack">每组题数<select class="field-select" name="count">${options([['15', '15 题'], ['25', '25 题'], ['all', '全部']], filters.count)}</select></label>
        </div>
        <div class="row-between">
          <span class="meta-label" id="aiBankMatches" role="status"></span>
          <div class="row-inline">
            ${hasResume ? '<button class="btn btn--secondary btn--sm" id="resumeAiBankBtn" type="button">继续上次</button>' : ''}
            <button class="btn btn--primary" id="startAiBankBtn" type="submit">开始随机练习</button>
          </div>
        </div>
      </form>
    `;

    const form = document.getElementById('aiBankForm');
    let matches = [];
    const updateMatches = () => {
      const values = new FormData(form);
      for (const key of ['chapter', 'source', 'type', 'status', 'count']) filters[key] = values.get(key);
      const chapterIds = filters.chapter === 'foundations' ? ['ch01', 'ch02'] : [filters.chapter];
      matches = AI_QUESTIONS.filter((q) =>
        (filters.chapter === 'all' || chapterIds.includes(q.chapterId)) &&
        (!filters.source || aiSources.get(filters.source)?.has(q.id)) &&
        (filters.type === 'all' || filters.type === q.type) &&
        (filters.status !== 'unanswered' || !store.history[q.id]) &&
        (filters.status !== 'wrong' || store.wrongIds.includes(q.id)) &&
        (filters.status !== 'favorites' || store.favorites.includes(q.id))
      );
      document.getElementById('aiBankMatches').textContent = matches.length ? `命中 ${matches.length} 题` : '当前条件下暂无题目';
      document.getElementById('startAiBankBtn').disabled = matches.length === 0;
    };
    form.onchange = updateMatches;
    form.onsubmit = (event) => {
      event.preventDefault();
      if (!matches.length) return;
      const count = filters.count === 'all' ? matches.length : Number(filters.count);
      const batch = shuffleArray(matches).slice(0, count);
      startPracticeSession(filters.source || 'AI 题库', 'ai-bank', batch.map((q) => q.id));
    };
    const resume = document.getElementById('resumeAiBankBtn');
    if (resume) resume.onclick = () => resumeLastPractice(null, store.lastAiPractice);
    updateMatches();
  }

  function renderPracticeBankBody(container) {
    const s = getStats();
    const unansweredIds = QUESTIONS.filter((q) => !store.history[q.id]).map((q) => q.id);
    const cb = ui.customBuilder;
    const matchedCustom = QUESTIONS.filter((q) => {
      if (!cb.chapters.includes(q.chapterId)) return false;
      if (!cb.types.includes(q.type)) return false;
      if (cb.onlyUnanswered && store.history[q.id]) return false;
      return true;
    });

    container.innerHTML = `
      <div class="mode-grid">
        <button class="mode-card" id="modeSeqBtn" type="button">
          <div class="mode-card__top"><h3 class="mode-card__title">按章节顺序</h3><span class="mode-card__count">${QUESTIONS.length}</span></div>
          <p class="mode-card__desc">按第 1 章至第 9 章顺序练习全部题目</p>
        </button>
        <button class="mode-card" id="modeRandBtn" type="button">
          <div class="mode-card__top"><h3 class="mode-card__title">随机抽题</h3><span class="mode-card__count">25</span></div>
          <p class="mode-card__desc">跨章节随机抽取 25 题进行自测</p>
        </button>
        <button class="mode-card" id="modeUnansBtn" type="button">
          <div class="mode-card__top"><h3 class="mode-card__title">未做题目</h3><span class="mode-card__count">${unansweredIds.length}</span></div>
          <p class="mode-card__desc">仅练习尚未作答的题目</p>
        </button>
        <button class="mode-card" id="modeWrongBtn" type="button">
          <div class="mode-card__top"><h3 class="mode-card__title">错题重练</h3><span class="mode-card__count">${s.wrong}</span></div>
          <p class="mode-card__desc">集中攻克答错与未掌握的原题库题目</p>
        </button>
        <button class="mode-card" id="modeBigBtn" type="button">
          <div class="mode-card__top"><h3 class="mode-card__title">计算与构造题</h3><span class="mode-card__count">${QUESTIONS.filter((q) => q.type === '计算与构造题').length}</span></div>
          <p class="mode-card__desc">自动机转换、LL(1)、LR 分析表与中间代码推导</p>
        </button>
        <button class="mode-card" id="modeStudyBtn" type="button">
          <div class="mode-card__top"><h3 class="mode-card__title">解析浏览</h3><span class="mode-card__count">${QUESTIONS.length}</span></div>
          <p class="mode-card__desc">只读展开标准答案与解析，快速核对思路</p>
        </button>
      </div>

      <form class="sheet source-bar" id="sourcePracticeForm" aria-labelledby="sourceHeading">
        <div class="source-bar__head">
          <h2 class="source-bar__title" id="sourceHeading">按出处做题</h2>
          <span class="meta-label" id="sourcePracticeStatus" role="status"></span>
        </div>
        <select class="field-select" id="practiceSource" aria-label="选择题目出处" required>
          <option value="">选择试卷、作业或课件</option>
        </select>
        <select class="field-select" id="sourceScope" aria-label="练习范围">
          <option value="all">全部题目</option>
          <option value="unanswered">只练未做</option>
          <option value="wrong">只练错题</option>
        </select>
        <button class="btn btn--primary" id="startSourceBtn" type="submit" disabled>开始练习</button>
      </form>

      <div class="sheet sheet--flush">
        <details class="disclosure" id="customBuilderDisclosure" ${ui.customOpen ? 'open' : ''}>
          <summary>
            <span>自定义组合练习</span>
            <span class="meta-label">已命中 ${matchedCustom.length} 题</span>
          </summary>
          <div class="disclosure__body">
            <div class="stack-sm">
              <div class="row-inline">
                <span class="section-label">章节</span>
                <button class="text-link" id="cbAllChBtn" type="button">全选</button>
                <button class="text-link" id="cbNoneChBtn" type="button">清空</button>
              </div>
              <div class="chip-group">
                ${CHAPTERS.map((c) => `
                  <button class="chip ${cb.chapters.includes(c.id) ? 'is-selected' : ''}" data-cb-ch="${c.id}" type="button">
                    <span class="mono">${String(c.number).padStart(2, '0')}</span> ${MD.escapeHtml(c.title.replace(/^第\d+章\s*/, ''))}
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="stack-sm">
              <span class="section-label">题型</span>
              <div class="chip-group">
                ${QUESTION_TYPES.map((t) => `
                  <button class="chip ${cb.types.includes(t) ? 'is-selected' : ''}" data-cb-type="${t}" type="button">
                    ${t} <span class="mono">${QUESTIONS.filter((q) => q.type === t).length}</span>
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="row-between">
              <div class="row-inline">
                <label class="field-label">题量
                  <select class="field-select" id="cbCountSel">
                    <option value="10" ${cb.count === 10 ? 'selected' : ''}>10</option>
                    <option value="25" ${cb.count === 25 ? 'selected' : ''}>25</option>
                    <option value="50" ${cb.count === 50 ? 'selected' : ''}>50</option>
                    <option value="999" ${cb.count === 999 ? 'selected' : ''}>全部</option>
                  </select>
                </label>
                <label class="field-check"><input type="checkbox" id="cbShuffleChk" ${cb.shuffle ? 'checked' : ''} /> 随机排序</label>
                <label class="field-check"><input type="checkbox" id="cbUnansChk" ${cb.onlyUnanswered ? 'checked' : ''} /> 仅未做</label>
              </div>
              <button class="btn btn--primary" id="cbLaunchBtn" type="button" ${matchedCustom.length ? '' : 'disabled'}>开始练习 (${matchedCustom.length})</button>
            </div>
          </div>
        </details>
      </div>
    `;

    const disc = document.getElementById('customBuilderDisclosure');
    disc.ontoggle = () => { ui.customOpen = disc.open; };

    const sourceSelect = document.getElementById('practiceSource');
    const sourceFilter = document.getElementById('sourceScope');
    sourceFilter.value = ui.sourceScope;
    let availableSources;
    function updateSourceStatus() {
      ui.practiceSource = sourceSelect.value;
      const count = availableSources.get(ui.practiceSource)?.size || 0;
      document.getElementById('startSourceBtn').disabled = count === 0;
      let status = '选一份试卷、作业或课件集中练习';
      if (ui.practiceSource) {
        if (ui.sourceScope === 'wrong') status = count ? `错题 ${count} 道` : '暂无错题';
        else if (ui.sourceScope === 'unanswered') status = count ? `未做 ${count} 道` : '已全部做过';
        else status = `共 ${count} 道题`;
      }
      document.getElementById('sourcePracticeStatus').textContent = status;
    }
    function updateSourceOptions() {
      ui.sourceScope = sourceFilter.value;
      availableSources = practiceSources;
      if (ui.sourceScope !== 'all') {
        const wrongIds = new Set(store.wrongIds);
        const matches = ui.sourceScope === 'wrong' ? (id) => wrongIds.has(id) : (id) => !store.history[id];
        availableSources = new Map();
        for (const [name, ids] of practiceSources) availableSources.set(name, new Set([...ids].filter(matches)));
      }
      sourceSelect.innerHTML = '<option value="">选择试卷、作业或课件</option>' + sourceOptions(availableSources, ui.practiceSource);
      updateSourceStatus();
    }
    sourceSelect.onchange = updateSourceStatus;
    sourceFilter.onchange = updateSourceOptions;
    updateSourceOptions();

    document.getElementById('sourcePracticeForm').onsubmit = (event) => {
      event.preventDefault();
      const ids = availableSources.get(ui.practiceSource);
      if (ids?.size) startPracticeSession(ui.practiceSource, 'source', [...ids]);
    };
    document.getElementById('modeSeqBtn').onclick = () => {
      const ordered = CHAPTERS.flatMap((ch) => QUESTIONS.filter((q) => q.chapterId === ch.id));
      startPracticeSession('按章节顺序练习', 'sequential', ordered.map((q) => q.id));
    };
    document.getElementById('modeRandBtn').onclick = () => startPracticeSession('随机 25 题', 'random', shuffleArray(QUESTIONS.map((q) => q.id)).slice(0, 25));
    document.getElementById('modeUnansBtn').onclick = () => startPracticeSession('未做题目', 'unanswered', unansweredIds);
    document.getElementById('modeWrongBtn').onclick = () => startPracticeSession('错题重练', 'wrong', store.wrongIds.filter((id) => QUESTION_MAP.has(id) && !isAiId(id)));
    document.getElementById('modeBigBtn').onclick = () => startPracticeSession('计算与构造题', 'type', QUESTIONS.filter((q) => q.type === '计算与构造题').map((q) => q.id));
    document.getElementById('modeStudyBtn').onclick = () => startPracticeSession('解析浏览', 'study', QUESTIONS.map((q) => q.id), true);

    document.getElementById('cbAllChBtn').onclick = () => { cb.chapters = CHAPTERS.map((c) => c.id); ui.customOpen = true; renderPracticeBankBody(container); };
    document.getElementById('cbNoneChBtn').onclick = () => { cb.chapters = []; ui.customOpen = true; renderPracticeBankBody(container); };
    container.querySelectorAll('[data-cb-ch]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.cbCh;
        cb.chapters = cb.chapters.includes(id) ? cb.chapters.filter((x) => x !== id) : [...cb.chapters, id];
        ui.customOpen = true;
        renderPracticeBankBody(container);
      };
    });
    container.querySelectorAll('[data-cb-type]').forEach((btn) => {
      btn.onclick = () => {
        const t = btn.dataset.cbType;
        cb.types = cb.types.includes(t) ? cb.types.filter((x) => x !== t) : [...cb.types, t];
        ui.customOpen = true;
        renderPracticeBankBody(container);
      };
    });
    document.getElementById('cbCountSel').onchange = (e) => { cb.count = Number(e.target.value); };
    document.getElementById('cbShuffleChk').onchange = (e) => { cb.shuffle = e.target.checked; };
    document.getElementById('cbUnansChk').onchange = (e) => { cb.onlyUnanswered = e.target.checked; ui.customOpen = true; renderPracticeBankBody(container); };
    document.getElementById('cbLaunchBtn').onclick = () => {
      let ids = matchedCustom.map((q) => q.id);
      if (cb.shuffle) ids = shuffleArray(ids);
      if (cb.count < 999) ids = ids.slice(0, cb.count);
      startPracticeSession('自定义练习', 'custom', ids);
    };
  }

  function renderPracticeRunner() {
    const p = ui.practice;
    const qId = p.queue[p.index];
    const q = QUESTION_MAP.get(qId);
    if (!q) { exitPractice(); return; }
    const isQuiz = p.mode === 'quiz';
    const fillAnswers = q.acceptedAnswers;

    const ans = p.answers[qId] || { selected: q.type === '多选题' ? [] : '', submitted: false, isCorrect: null, draft: '' };
    const isStarred = store.favorites.includes(qId);
    const pct = Math.round(((p.index + 1) / p.queue.length) * 100);

    subNav.classList.remove('is-hidden');
    subNavInner.innerHTML = `
      <div class="sub-bar__left">
        <button class="btn btn--ghost btn--sm" id="exitPracticeBtn" type="button">${ICON.arrowLeft} ${p.learningPosition ? '返回学习' : '返回'}</button>
        <span class="sub-bar__title">${isQuiz ? '随堂测 · ' : ''}${MD.escapeHtml(p.title)}</span>
        <span class="meta-label mono">${p.index + 1} / ${p.queue.length}</span>
      </div>
      <div class="sub-bar__controls">
        ${isQuiz ? `${Object.keys(p.answers || {}).length ? '<button class="btn btn--secondary btn--sm" id="resetQuizBtn" type="button">重做本组</button>' : ''}<button class="btn btn--primary btn--sm" id="openFullPracticeBtn" type="button">进入专练</button>` : `
        <div class="segmented">
          <button class="segmented__item ${!p.studyMode ? 'is-active' : ''}" id="modePracticeSeg" type="button">作答</button>
          <button class="segmented__item ${p.studyMode ? 'is-active' : ''}" id="modeStudySeg" type="button">解析</button>
        </div>`}
        <button class="btn btn--secondary btn--sm" id="openSheetBtn" type="button">题号</button>
      </div>
    `;

    document.getElementById('exitPracticeBtn').onclick = exitPractice;
    if (isQuiz) {
      const resetQuizBtn = document.getElementById('resetQuizBtn');
      if (resetQuizBtn) resetQuizBtn.onclick = () => {
        if (!confirm('确定清空本组随堂测的作答记录并重新作答吗？')) return;
        p.answers = {};
        p.index = 0;
        persistPracticeSession();
        renderPracticeRunner();
      };
      document.getElementById('openFullPracticeBtn').onclick = () => {
        p.mode = 'kp';
        p.title += ' 全屏专练';
        persistPracticeSession();
        setView('practice');
      };
    } else {
      document.getElementById('modePracticeSeg').onclick = () => { p.studyMode = false; persistPracticeSession(); renderPracticeRunner(); };
      document.getElementById('modeStudySeg').onclick = () => { p.studyMode = true; persistPracticeSession(); renderPracticeRunner(); };
    }
    document.getElementById('openSheetBtn').onclick = (e) => openQuestionSheet('practice', e.currentTarget);

    const showAnalysis = p.studyMode || ans.submitted;
    let bodyHtml = '';
    if (isObjective(q.type)) {
      const opts = q.type === '判断题' ? ['正确', '错误'] : (q.options || []);
      bodyHtml = '<div class="option-list">';
      opts.forEach((opt, idx) => {
        const key = q.type === '判断题' ? opt : normalizeOptionKey(opt, idx);
        const labelText = q.type === '判断题' ? opt : stripOptionPrefix(opt);
        const isSel = q.type === '多选题' ? (Array.isArray(ans.selected) && ans.selected.includes(key)) : (ans.selected === key);
        let stateCls = '';
        if (showAnalysis) {
          const rightKeys = q.type === '判断题' ? [q.answer] : String(q.answer || '').toUpperCase().split('');
          if (rightKeys.includes(key)) stateCls = 'is-correct';
          else if (isSel) stateCls = 'is-wrong';
        } else if (isSel) stateCls = 'is-selected';

        bodyHtml += `
          <button class="option-btn ${stateCls}" data-opt-key="${MD.escapeHtml(key)}" type="button" ${showAnalysis ? 'disabled' : ''}>
            <span class="option-btn__key">${q.type === '判断题' ? (idx === 0 ? 'T' : 'F') : key}</span>
            <span class="option-btn__text md-content">${MD.renderInline(labelText)}</span>
          </button>
        `;
      });
      bodyHtml += '</div>';
      if (q.type === '多选题' && !showAnalysis) {
        bodyHtml += `<div class="row-between"><span></span><button class="btn btn--primary" id="submitMultiBtn" type="button" ${(ans.selected && ans.selected.length) ? '' : 'disabled'}>提交多选</button></div>`;
      }
    } else if (fillAnswers) {
      const drafts = Array.isArray(ans.draft) ? ans.draft : [];
      bodyHtml = `
        <form class="fill-answer" id="fillAnswerForm">
          ${fillAnswers.map((_, index) => `
            <label class="field-stack">第 ${index + 1} 空
              <input class="field-input" name="blank" type="text" value="${MD.escapeHtml(drafts[index] || '')}" autocomplete="off" spellcheck="false" ${showAnalysis ? 'readonly' : 'required'} />
            </label>
          `).join('')}
          ${showAnalysis ? '' : '<button class="btn btn--primary" type="submit">提交填空</button>'}
        </form>
      `;
    } else {
      bodyHtml = `
        <div class="stack-md">
          <textarea class="subjective-textarea" id="subjDraftInput" placeholder="记录推导步骤或答案">${MD.escapeHtml(ans.draft || '')}</textarea>
          ${!showAnalysis ? `<div class="row-between"><span></span><button class="btn btn--primary" id="revealSubjBtn" type="button">查看答案与解析</button></div>` : ''}
        </div>
      `;
    }

    const qImagesHtml = renderQuestionImages(q, '配图');
    const partialNote = (p.mode === 'focus' || p.mode === 'exam-focus') ? FOCUS_PARTIAL_NOTES.get(q.id) : '';
    const objQuestion = isObjective(q.type);
    const inWrongBook = store.wrongIds.includes(qId);
    const removeWrongBtnHtml = inWrongBook ? '<button class="btn btn--ghost btn--sm" id="removeWrongBtn" type="button">移出错题本</button>' : '';

    let analysisHtml = '';
    if (showAnalysis) {
      let verdictHtml = '';
      if (!p.studyMode && ans.submitted) {
        const userChoice = objQuestion
          ? (q.type === '多选题'
            ? (Array.isArray(ans.selected) ? ans.selected.slice().sort().join('') : String(ans.selected || ''))
            : String(ans.selected || ''))
          : '';
        if (ans.isCorrect === true) {
          verdictHtml = `<div class="verdict-row verdict-row--correct"><span>回答正确</span><span class="verdict-row__actions">${objQuestion ? `<span>标准答案：${MD.renderInline(q.answer)}</span>` : ''}${removeWrongBtnHtml}</span></div>`;
        } else if (ans.isCorrect === false) {
          verdictHtml = `<div class="verdict-row verdict-row--wrong"><span>回答有误，已加入错题本</span><span class="verdict-row__actions">${userChoice ? `<span>你的选择：${MD.escapeHtml(userChoice)}</span>` : ''}${objQuestion ? `<span>标准答案：${MD.renderInline(q.answer)}</span>` : ''}${removeWrongBtnHtml}</span></div>`;
        } else {
          verdictHtml = `
            <div class="verdict-row verdict-row--neutral">
              <span>对照解析自评</span>
              <div class="verdict-row__actions">
                <button class="btn btn--correct btn--sm" id="selfCorrectBtn" type="button">已掌握</button>
                <button class="btn btn--wrong btn--sm" id="selfWrongBtn" type="button">加入错题</button>
                ${removeWrongBtnHtml}
              </div>
            </div>
          `;
        }
      } else if (objQuestion) {
        verdictHtml = `<div class="verdict-row verdict-row--neutral"><span>标准答案：${MD.renderInline(q.answer)}</span>${removeWrongBtnHtml}</div>`;
      } else if (inWrongBook) {
        verdictHtml = `<div class="verdict-row verdict-row--neutral"><span>解析浏览</span>${removeWrongBtnHtml}</div>`;
      }

      analysisHtml = `
        <div class="analysis-panel">
          ${verdictHtml}
          ${!objQuestion ? `<div class="analysis-box"><h4 class="analysis-box__title">标准答案</h4><div class="md-content">${MD.renderMarkdown(q.answer)}</div></div>` : ''}
          ${window.questionTraceMarkup(q.id)}
          <div class="analysis-box"><h4 class="analysis-box__title">解析</h4><div class="md-content">${MD.renderMarkdown(q.analysis)}</div></div>
          ${renderKpLinks(q)}
        </div>
      `;
    }

    const optLen = (q.options || []).length;
    const lastLetter = String.fromCharCode(64 + Math.max(2, optLen));
    const shortcutHint = q.type === '判断题'
      ? '<kbd class="kbd">T</kbd><kbd class="kbd">F</kbd> 选择 · <kbd class="kbd">Enter</kbd> 下一题 · <kbd class="kbd">S</kbd> 收藏'
      : objQuestion
        ? `<kbd class="kbd">A–${lastLetter}</kbd> 选择 · <kbd class="kbd">Enter</kbd> 下一题 · <kbd class="kbd">S</kbd> 收藏`
        : '<kbd class="kbd">←</kbd><kbd class="kbd">→</kbd> 切题 · <kbd class="kbd">S</kbd> 收藏';

    appRoot.innerHTML = `
      <div class="page-wrap page-wrap--runner">
        <div class="stack-md">
          <div class="progress-line"><div class="progress-line__fill" style="width:${pct}%"></div></div>
          <article class="question-card">
            <div class="row-between">
              <div class="chip-group">
                <span class="badge badge--accent">${MD.escapeHtml(q.type)}</span>
                <span class="badge">${MD.escapeHtml(q.chapterTitle)}</span>
                ${isAiId(q.id) ? '<span class="badge">AI</span>' : ''}
                ${q.examSet ? `<span class="badge badge--warn">${MD.escapeHtml(q.examSet.toUpperCase())}</span>` : ''}
              </div>
              <button class="btn btn--ghost btn--sm" id="toggleStarBtn" type="button">
                ${isStarred ? ICON.bookmarkFilled + ' 已收藏' : ICON.bookmark + ' 收藏'}
              </button>
            </div>
            ${partialNote ? `<div class="focus-note-banner">${MD.escapeHtml(partialNote)}</div>` : ''}
            <div class="question-stem md-content">${MD.renderMarkdown(q.stem)}</div>
            ${renderQuestionSource(q)}
            ${qImagesHtml}
            ${bodyHtml}
            ${analysisHtml}
          </article>

          <div class="runner-footer">
            <button class="btn btn--secondary" id="prevQBtn" type="button" ${p.index === 0 ? 'disabled' : ''}>${ICON.arrowLeft} 上一题</button>
            <span class="shortcut-hint">${shortcutHint}</span>
            <button class="btn btn--primary" id="nextQBtn" type="button">${p.index === p.queue.length - 1 ? '完成本组' : '下一题'} ${ICON.arrowRight}</button>
          </div>
        </div>
      </div>
    `;

    bindLightboxes(appRoot);
    document.getElementById('toggleStarBtn').onclick = () => { toggleFavorite(qId); renderPracticeRunner(); };
    const rmWrongBtn = document.getElementById('removeWrongBtn');
    if (rmWrongBtn) rmWrongBtn.onclick = () => { removeWrongId(qId); showToast('已移出错题本'); renderPracticeRunner(); };
    appRoot.querySelectorAll('[data-open-kp]').forEach((btn) => { btn.onclick = () => openKpDrawer(btn.dataset.openKp, btn); });

    appRoot.querySelectorAll('[data-opt-key]').forEach((btn) => {
      btn.onclick = () => {
        if (showAnalysis) return;
        const key = btn.dataset.optKey;
        if (q.type === '多选题') {
          const cur = Array.isArray(ans.selected) ? ans.selected.slice() : [];
          const i = cur.indexOf(key);
          if (i === -1) cur.push(key); else cur.splice(i, 1);
          p.answers[qId] = { ...ans, selected: cur };
          persistPracticeSession();
          renderPracticeRunner();
        } else {
          const ok = checkObjectiveAnswer(q, key);
          p.answers[qId] = { ...ans, selected: key, submitted: true, isCorrect: ok };
          recordGlobalAnswer(qId, ok, key);
          persistPracticeSession();
          renderPracticeRunner();
        }
      };
    });

    const submitMultiBtn = document.getElementById('submitMultiBtn');
    if (submitMultiBtn) submitMultiBtn.onclick = () => {
      const ok = checkObjectiveAnswer(q, ans.selected);
      p.answers[qId] = { ...ans, submitted: true, isCorrect: ok };
      recordGlobalAnswer(qId, ok, ans.selected);
      persistPracticeSession();
      renderPracticeRunner();
    };
    const draftInput = document.getElementById('subjDraftInput');
    const fillForm = document.getElementById('fillAnswerForm');
    if (fillForm && !showAnalysis) {
      const readBlanks = () => new FormData(fillForm).getAll('blank');
      fillForm.oninput = () => {
        p.answers[qId] = { ...ans, draft: readBlanks() };
        persistPracticeSession();
      };
      fillForm.onsubmit = (event) => {
        event.preventDefault();
        const draft = readBlanks();
        if (draft.some((value) => !value.trim())) return;
        const normalize = (value) => value.normalize('NFKC').replace(/\s+/gu, '').replaceAll('->', '→');
        const ok = fillAnswers.every((variants, index) =>
          variants.some((variant) => normalize(variant) === normalize(draft[index]))
        );
        p.answers[qId] = { ...ans, draft, submitted: true, isCorrect: ok };
        recordGlobalAnswer(qId, ok, draft.join(' / '));
        persistPracticeSession();
        renderPracticeRunner();
      };
    }
    if (draftInput) draftInput.oninput = () => {
      const latest = p.answers[qId] || ans;
      p.answers[qId] = { ...latest, draft: draftInput.value };
      persistPracticeSession();
    };
    const revealBtn = document.getElementById('revealSubjBtn');
    if (revealBtn) revealBtn.onclick = () => {
      const latest = p.answers[qId] || ans;
      p.answers[qId] = { ...latest, submitted: true, isCorrect: null, draft: draftInput ? draftInput.value : latest.draft };
      persistPracticeSession();
      renderPracticeRunner();
    };
    const selfOk = document.getElementById('selfCorrectBtn');
    if (selfOk) selfOk.onclick = () => {
      const latest = p.answers[qId] || ans;
      const draft = draftInput ? draftInput.value : latest.draft;
      p.answers[qId] = { ...latest, draft, submitted: true, isCorrect: true };
      recordGlobalAnswer(qId, true, draft || 'self-ok');
      persistPracticeSession();
      renderPracticeRunner();
    };
    const selfNo = document.getElementById('selfWrongBtn');
    if (selfNo) selfNo.onclick = () => {
      const latest = p.answers[qId] || ans;
      const draft = draftInput ? draftInput.value : latest.draft;
      p.answers[qId] = { ...latest, draft, submitted: true, isCorrect: false };
      recordGlobalAnswer(qId, false, draft || 'self-no');
      persistPracticeSession();
      renderPracticeRunner();
    };

    document.getElementById('prevQBtn').onclick = () => { if (p.index > 0) { p.index--; persistPracticeSession(); renderPracticeRunner(); window.scrollTo({ top: 0, behavior: 'smooth' }); } };
    document.getElementById('nextQBtn').onclick = () => {
      if (p.index < p.queue.length - 1) { p.index++; persistPracticeSession(); renderPracticeRunner(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      else { showToast(isQuiz ? '已完成随堂测' : '已完成本组练习'); exitPractice(); }
    };
  }

  // ========================================================================
  // VIEW 3: Real Exam Simulator
  // ========================================================================

  function renderExams() {
    if (!ui.exam) renderExamLobby();
    else if (ui.exam.submitted) renderExamReport();
    else renderExamRunner();
  }

  function renderExamLobby() {
    subNav.classList.add('is-hidden');
    subNavInner.innerHTML = '';

    appRoot.innerHTML = `
      <div class="page-wrap page-wrap--hub view-enter">
        <header class="page-head">
          <div>
            <h1 class="page-head__title">模拟考</h1>
            <p class="page-head__sub">4 套期末真题，每套 26 题、限时 120 分钟，作答进度自动保存</p>
          </div>
          <button class="text-link" id="openFullFocusModuleBtn" type="button">按章练考前重点 ${ICON.arrowRight}</button>
        </header>
        <div class="exam-grid">
          ${EXAMS.map((ex) => {
            const rec = store.examRecords[ex.id];
            return `
              <article class="sheet exam-card">
                <div class="row-between">
                  <span class="badge badge--accent mono">${MD.escapeHtml(ex.id.toUpperCase())}</span>
                  <span class="meta-label">${ex.durationMinutes || 120} 分钟 · 满分 ${ex.totalScore || 100}</span>
                </div>
                <h2 class="exam-card__title">${MD.escapeHtml(ex.title)}</h2>
                <p class="exam-card__desc">${MD.escapeHtml(ex.description || '')}</p>
                <div class="meta-label">${(ex.questionIds || []).length} 题 · ${rec ? `已交卷 ${rec.attempts} 次 · 客观题最高 ${rec.bestObjPct}%` : '未作答'}</div>
                <div class="exam-card__foot">
                  <button class="btn btn--primary btn--sm" data-start-exam="${ex.id}" type="button">限时模拟</button>
                  <button class="btn btn--secondary btn--sm" data-study-exam="${ex.id}" type="button">普通练习</button>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </div>
    `;

    document.getElementById('openFullFocusModuleBtn').onclick = () => { ui.practice = null; setView('focus'); };
    appRoot.querySelectorAll('[data-start-exam]').forEach((btn) => { btn.onclick = () => startExam(btn.dataset.startExam); });
    appRoot.querySelectorAll('[data-study-exam]').forEach((btn) => {
      btn.onclick = () => {
        const ex = EXAMS.find((e) => e.id === btn.dataset.studyExam);
        if (ex) startPracticeSession(ex.title, 'exam-practice', ex.questionIds || []);
      };
    });
  }

  function countExamAnswered(ex) {
    return ex.queue.filter((id) => {
      const v = ex.answers[id];
      return Array.isArray(v) ? v.length > 0 : Boolean(v && String(v).trim());
    }).length;
  }

  function persistActiveExam() {
    if (ui.exam && !ui.exam.submitted) {
      store.activeExam = {
        examId: ui.exam.examObj.id,
        queue: ui.exam.queue,
        index: ui.exam.index,
        answers: ui.exam.answers,
        flagged: ui.exam.flagged,
        deadline: ui.exam.deadline,
        selfGrades: ui.exam.selfGrades
      };
    } else {
      store.activeExam = null;
    }
    saveState();
  }

  function attachExamTimer() {
    if (!ui.exam || ui.exam.submitted) return;
    if (ui.exam.timerId) clearInterval(ui.exam.timerId);
    ui.exam.timerId = setInterval(() => {
      if (!ui.exam || ui.exam.submitted) return;
      ui.exam.remainingSec = Math.max(0, Math.ceil((ui.exam.deadline - Date.now()) / 1000));
      const t = document.getElementById('examTimerDisplay');
      if (t) { t.textContent = formatClock(ui.exam.remainingSec); t.classList.toggle('is-urgent', ui.exam.remainingSec < 600); }
      if (ui.exam.remainingSec === 0) submitExam(true);
    }, 1000);
  }

  function restoreActiveExam() {
    if (ui.exam && ui.exam.timerId) clearInterval(ui.exam.timerId);
    ui.exam = null;
    const saved = normalizeActiveExam(store.activeExam);
    if (!saved) {
      if (store.activeExam) { store.activeExam = null; saveState(); }
      return;
    }
    const ex = EXAMS.find((e) => e.id === saved.examId);
    if (!ex) return;
    const remainingSec = Math.max(0, Math.ceil((saved.deadline - Date.now()) / 1000));
    ui.exam = {
      examObj: ex,
      queue: saved.queue,
      index: saved.index,
      answers: saved.answers,
      flagged: saved.flagged,
      deadline: saved.deadline,
      remainingSec,
      submitted: false,
      selfGrades: saved.selfGrades,
      timerId: null
    };
    if (remainingSec === 0) submitExam(true);
    else attachExamTimer();
  }

  function startExam(examId) {
    const ex = EXAMS.find((e) => e.id === examId);
    if (!ex) return;
    if (ui.exam && ui.exam.timerId) clearInterval(ui.exam.timerId);
    ui.exam = {
      examObj: ex,
      queue: (ex.questionIds || []).filter((id) => QUESTION_MAP.has(id)),
      index: 0,
      answers: {},
      flagged: [],
      deadline: Date.now() + (ex.durationMinutes || 120) * 60000,
      remainingSec: (ex.durationMinutes || 120) * 60,
      submitted: false,
      selfGrades: {},
      timerId: null
    };
    persistActiveExam();
    attachExamTimer();
    renderExamRunner();
  }

  function formatClock(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return (h > 0 ? pad(h) + ':' : '') + pad(m) + ':' + pad(s);
  }

  function submitExam(autoTimeout = false) {
    if (!ui.exam || ui.exam.submitted) return;
    if (ui.exam.timerId) { clearInterval(ui.exam.timerId); ui.exam.timerId = null; }
    ui.exam.submitted = true;
    store.activeExam = null;
    let objTotal = 0, objRight = 0;
    for (const qId of ui.exam.queue) {
      const q = QUESTION_MAP.get(qId);
      if (!q || !isObjective(q.type)) continue;
      objTotal++;
      const ok = checkObjectiveAnswer(q, ui.exam.answers[qId]);
      if (ok) objRight++;
      recordGlobalAnswer(qId, ok, ui.exam.answers[qId] || '');
    }
    const pct = objTotal ? Math.round((objRight / objTotal) * 100) : 0;
    const prev = store.examRecords[ui.exam.examObj.id] || { attempts: 0, bestObjPct: 0 };
    store.examRecords[ui.exam.examObj.id] = { attempts: prev.attempts + 1, bestObjPct: Math.max(prev.bestObjPct || 0, pct), lastSubmittedAt: Date.now() };
    saveState();
    if (ui.view === 'exams') renderExamReport();
    if (autoTimeout) showToast(`${ui.exam.examObj.title} 时间已到，已自动交卷`);
  }

  function renderExamRunner() {
    const ex = ui.exam;
    const qId = ex.queue[ex.index];
    const q = QUESTION_MAP.get(qId);
    const userVal = ex.answers[qId];
    const isFlagged = ex.flagged.includes(qId);
    const answeredCount = countExamAnswered(ex);

    subNav.classList.remove('is-hidden');
    subNavInner.innerHTML = `
      <div class="sub-bar__left">
        <button class="btn btn--ghost btn--sm" id="quitExamBtn" type="button">${ICON.arrowLeft} 退出</button>
        <span class="sub-bar__title">${MD.escapeHtml(ex.examObj.title)}</span>
        <span class="meta-label mono" id="examAnsweredCount">已答 ${answeredCount}/${ex.queue.length}</span>
      </div>
      <div class="sub-bar__controls">
        <span class="exam-timer ${ex.remainingSec < 600 ? 'is-urgent' : ''}" id="examTimerDisplay">${formatClock(ex.remainingSec)}</span>
        <button class="btn btn--secondary btn--sm" id="examSheetBtn" type="button">题号</button>
        <button class="btn btn--primary btn--sm" id="examSubmitBtn" type="button">交卷</button>
      </div>
    `;

    document.getElementById('quitExamBtn').onclick = () => {
      if (confirm('退出后本次模拟作答不会保存，确定退出吗？')) {
        if (ex.timerId) clearInterval(ex.timerId);
        ui.exam = null;
        persistActiveExam();
        renderExamLobby();
      }
    };
    document.getElementById('examSheetBtn').onclick = (e) => openQuestionSheet('exam', e.currentTarget);
    document.getElementById('examSubmitBtn').onclick = () => {
      const currentAnswered = countExamAnswered(ex);
      if (confirm(`已作答 ${currentAnswered}/${ex.queue.length} 题，确定交卷吗？`)) submitExam();
    };

    let interactionHtml = '';
    if (isObjective(q.type)) {
      const opts = q.type === '判断题' ? ['正确', '错误'] : (q.options || []);
      interactionHtml = '<div class="option-list">';
      opts.forEach((opt, idx) => {
        const key = q.type === '判断题' ? opt : normalizeOptionKey(opt, idx);
        const labelText = q.type === '判断题' ? opt : stripOptionPrefix(opt);
        const isSel = q.type === '多选题' ? (Array.isArray(userVal) && userVal.includes(key)) : (userVal === key);
        interactionHtml += `
          <button class="option-btn ${isSel ? 'is-selected' : ''}" data-exam-opt="${MD.escapeHtml(key)}" type="button">
            <span class="option-btn__key">${q.type === '判断题' ? (idx === 0 ? 'T' : 'F') : key}</span>
            <span class="option-btn__text md-content">${MD.renderInline(labelText)}</span>
          </button>
        `;
      });
      interactionHtml += '</div>';
    } else {
      interactionHtml = `<textarea class="subjective-textarea" id="examSubjInput" placeholder="填写答案或推导要点">${MD.escapeHtml(userVal || '')}</textarea>`;
    }

    const qImagesHtml = renderQuestionImages(q, '试卷配图');

    appRoot.innerHTML = `
      <div class="page-wrap page-wrap--runner">
        <div class="stack-md">
          <div class="progress-line"><div class="progress-line__fill" style="width:${Math.round(((ex.index + 1) / ex.queue.length) * 100)}%"></div></div>
          <article class="question-card">
            <div class="row-between">
              <div class="chip-group">
                <span class="badge badge--accent mono">${ex.index + 1} / ${ex.queue.length}</span>
                <span class="badge">${MD.escapeHtml(q.type)}</span>
                <span class="badge">${MD.escapeHtml(q.chapterTitle)}</span>
              </div>
              <button class="btn btn--ghost btn--sm" id="examFlagBtn" type="button">${ICON.flag} ${isFlagged ? '已标记' : '标记存疑'}</button>
            </div>
            <div class="question-stem md-content">${MD.renderMarkdown(q.stem)}</div>
            ${renderQuestionSource(q)}
            ${qImagesHtml}
            ${interactionHtml}
          </article>
          <div class="runner-footer">
            <button class="btn btn--secondary" id="examPrevBtn" type="button" ${ex.index === 0 ? 'disabled' : ''}>${ICON.arrowLeft} 上一题</button>
            <button class="btn btn--primary" id="examNextBtn" type="button">${ex.index === ex.queue.length - 1 ? '交卷' : '下一题'} ${ICON.arrowRight}</button>
          </div>
        </div>
      </div>
    `;

    bindLightboxes(appRoot);
    document.getElementById('examFlagBtn').onclick = () => {
      const i = ex.flagged.indexOf(qId);
      if (i === -1) ex.flagged.push(qId); else ex.flagged.splice(i, 1);
      persistActiveExam();
      renderExamRunner();
    };
    appRoot.querySelectorAll('[data-exam-opt]').forEach((btn) => {
      btn.onclick = () => {
        const key = btn.dataset.examOpt;
        if (q.type === '多选题') {
          const cur = Array.isArray(ex.answers[qId]) ? ex.answers[qId].slice() : [];
          const i = cur.indexOf(key);
          if (i === -1) cur.push(key); else cur.splice(i, 1);
          ex.answers[qId] = cur;
        } else ex.answers[qId] = key;
        persistActiveExam();
        renderExamRunner();
      };
    });
    const subjInput = document.getElementById('examSubjInput');
    if (subjInput) subjInput.oninput = () => {
      ex.answers[qId] = subjInput.value;
      const cntEl = document.getElementById('examAnsweredCount');
      if (cntEl) cntEl.textContent = `已答 ${countExamAnswered(ex)}/${ex.queue.length}`;
      persistActiveExam();
    };
    document.getElementById('examPrevBtn').onclick = () => { if (ex.index > 0) { ex.index--; persistActiveExam(); renderExamRunner(); window.scrollTo({ top: 0, behavior: 'smooth' }); } };
    document.getElementById('examNextBtn').onclick = () => {
      if (ex.index < ex.queue.length - 1) { ex.index++; persistActiveExam(); renderExamRunner(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      else if (confirm(`已是最后一题，已作答 ${countExamAnswered(ex)}/${ex.queue.length} 题，确定交卷吗？`)) submitExam();
    };
  }

  function renderExamReport() {
    const ex = ui.exam;
    let objTotal = 0, objRight = 0;
    const wrongExamIds = [];
    const itemsHtml = ex.queue.map((qId, idx) => {
      const q = QUESTION_MAP.get(qId);
      const userVal = ex.answers[qId];
      const obj = isObjective(q.type);
      let ok = null;
      if (obj) { objTotal++; ok = checkObjectiveAnswer(q, userVal); if (ok) objRight++; else wrongExamIds.push(qId); }
      else { ok = ex.selfGrades[qId] === undefined ? null : ex.selfGrades[qId]; if (ok === false) wrongExamIds.push(qId); }
      const userDisplay = Array.isArray(userVal)
        ? (userVal.slice().sort().join('') || '未作答')
        : (userVal && String(userVal).trim() ? String(userVal) : '未作答');
      const answerSection = obj
        ? `<div class="review-answer-inline">你的作答：<strong>${MD.escapeHtml(userDisplay)}</strong> · 标准答案：<span class="review-answer-ok">${MD.renderInline(q.answer)}</span></div>`
        : `<div class="review-draft">你的作答：<strong>${MD.escapeHtml(userDisplay)}</strong></div>
           <div class="analysis-box"><h4 class="analysis-box__title">标准答案</h4><div class="md-content">${MD.renderMarkdown(q.answer)}</div></div>`;
      return `
        <article class="review-item">
          <div class="row-between">
            <div class="chip-group">
              <span class="mono meta-label">${String(idx + 1).padStart(2, '0')}</span>
              <span class="badge">${MD.escapeHtml(q.type)}</span>
              <span class="badge">${MD.escapeHtml(q.chapterTitle)}</span>
              ${ok === true ? '<span class="badge badge--correct">正确</span>' : ok === false ? '<span class="badge badge--wrong">错误</span>' : '<span class="badge badge--warn">待自评</span>'}
            </div>
            ${!obj ? `
              <div class="row-inline">
                <button class="btn ${ok === true ? 'btn--correct' : 'btn--secondary'} btn--sm" data-exam-self-ok="${qId}" type="button">已掌握</button>
                <button class="btn ${ok === false ? 'btn--wrong' : 'btn--secondary'} btn--sm" data-exam-self-no="${qId}" type="button">加入错题</button>
              </div>
            ` : ''}
          </div>
          <div class="md-content">${MD.renderMarkdown(q.stem)}</div>
          ${renderQuestionSource(q)}
          ${renderQuestionImages(q, '试卷配图')}
          ${answerSection}
          ${window.questionTraceMarkup(q.id)}
          <div class="analysis-box"><h4 class="analysis-box__title">解析</h4><div class="md-content">${MD.renderMarkdown(q.analysis)}</div></div>
          ${renderKpLinks(q)}
        </article>
      `;
    }).join('');

    const objPct = objTotal ? Math.round((objRight / objTotal) * 100) : 0;
    subNav.classList.remove('is-hidden');
    subNavInner.innerHTML = `
      <span class="sub-bar__title">${MD.escapeHtml(ex.examObj.title)} · 阅卷报告</span>
      <div class="sub-bar__controls">
        ${wrongExamIds.length ? `<button class="btn btn--secondary btn--sm" id="drillExamWrongBtn" type="button">重练错题 (${wrongExamIds.length})</button>` : ''}
        <button class="btn btn--primary btn--sm" id="backExamLobbyBtn" type="button">返回试卷列表</button>
      </div>
    `;

    appRoot.innerHTML = `
      <div class="page-wrap page-wrap--report view-enter stack-md">
        <div class="sheet sheet--padded">
          <div class="row-between">
            <div>
              <div class="page-head__title num">客观题正确 ${objRight} / ${objTotal}（${objPct}%）</div>
              <p class="page-head__sub">客观错题已自动加入错题本，主观题可在下方逐题自评</p>
            </div>
          </div>
        </div>
        <div class="sheet sheet--flush">${itemsHtml}</div>
      </div>
    `;

    bindLightboxes(appRoot);
    appRoot.querySelectorAll('[data-open-kp]').forEach((btn) => { btn.onclick = () => openKpDrawer(btn.dataset.openKp, btn); });
    document.getElementById('backExamLobbyBtn').onclick = () => { ui.exam = null; renderExamLobby(); };
    const drillBtn = document.getElementById('drillExamWrongBtn');
    if (drillBtn) drillBtn.onclick = () => { ui.exam = null; startPracticeSession(ex.examObj.title + ' 错题重练', 'wrong', wrongExamIds); };
    appRoot.querySelectorAll('[data-exam-self-ok]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.examSelfOk;
        const wasWrong = ex.selfGrades[id] === false;
        ex.selfGrades[id] = true;
        if (wasWrong) removeWrongId(id);
        recordGlobalAnswer(id, true, ex.answers[id] || 'exam-self-ok');
        renderExamReport();
      };
    });
    appRoot.querySelectorAll('[data-exam-self-no]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.examSelfNo;
        ex.selfGrades[id] = false;
        recordGlobalAnswer(id, false, ex.answers[id] || 'exam-self-no');
        renderExamReport();
      };
    });
  }

  // ========================================================================
  // VIEW 4: Notebook
  // ========================================================================

  function renderNotebook() {
    const wrongList = store.wrongIds.filter((id) => QUESTION_MAP.has(id));
    const favList = store.favorites.filter((id) => QUESTION_MAP.has(id));

    subNav.classList.add('is-hidden');
    subNavInner.innerHTML = '';

    const headHtml = `
      <header class="page-head">
        <div>
          <h1 class="page-head__title">记录</h1>
          <p class="page-head__sub">错题整理、收藏与本地学习进度备份</p>
        </div>
        <div class="segmented" role="tablist" aria-label="记录分类">
          <button class="segmented__item ${ui.notebookTab === 'wrong' ? 'is-active' : ''}" data-nb-tab="wrong" type="button">错题 (${wrongList.length})</button>
          <button class="segmented__item ${ui.notebookTab === 'favorites' ? 'is-active' : ''}" data-nb-tab="favorites" type="button">收藏 (${favList.length})</button>
          <button class="segmented__item ${ui.notebookTab === 'data' ? 'is-active' : ''}" data-nb-tab="data" type="button">备份</button>
        </div>
      </header>
    `;

    const bindTabs = () => {
      appRoot.querySelectorAll('[data-nb-tab]').forEach((btn) => {
        btn.onclick = () => {
          ui.notebookTab = btn.dataset.nbTab;
          ui.notebookChapter = 'all';
          renderNotebook();
        };
      });
    };

    if (ui.notebookTab === 'data') {
      const s = getStats();
      const noteCount = Object.keys(store.notes || {}).length;
      appRoot.innerHTML = `
        <div class="page-wrap page-wrap--report view-enter">
          ${headHtml}
          <section class="sheet sheet--padded stack-md">
            <div>
              <h2 class="exam-card__title">本地学习记录</h2>
              <p class="page-head__sub">记录仅保存在当前浏览器 localStorage，更换设备前建议导出 JSON 备份</p>
            </div>
            <div class="backup-stats">
              <div class="backup-stat"><span class="backup-stat__val">${s.masteredKps}/${s.totalKps}</span><span class="backup-stat__label">已掌握考点</span></div>
              <div class="backup-stat"><span class="backup-stat__val">${s.answeredQs}/${s.totalQs}</span><span class="backup-stat__label">原题库已练</span></div>
              <div class="backup-stat"><span class="backup-stat__val">${s.aiAnsweredQs}/${AI_QUESTIONS.length}</span><span class="backup-stat__label">AI 题库已练</span></div>
              <div class="backup-stat"><span class="backup-stat__val">${noteCount}</span><span class="backup-stat__label">个人速记</span></div>
            </div>
            <div class="meta-label">错题：原题库 ${s.wrong} · AI ${s.aiWrong} ｜ 收藏：原题库 ${s.favorites} · AI ${s.aiFavorites}</div>
            <div class="row-inline">
              <button class="btn btn--primary btn--sm" id="exportDataBtn" type="button">导出 JSON</button>
              <label class="btn btn--secondary btn--sm">导入 JSON<input type="file" id="importDataInput" accept=".json" hidden /></label>
              <button class="btn btn--ghost btn--danger-text btn--sm" id="resetDataBtn" type="button">清空记录</button>
            </div>
          </section>
        </div>
      `;
      bindTabs();
      document.getElementById('exportDataBtn').onclick = () => {
        const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'compiler-progress.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('已导出备份');
      };
      document.getElementById('importDataInput').onchange = (e) => {
        const input = e.target;
        const file = input.files && input.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const normalized = normalizeState(JSON.parse(reader.result), true);
            Object.assign(store, normalized);
            ui.knowledgeChapterId = store.lastChapterId;
            applyTheme();
            saveState();
            restoreActiveExam();
            showToast('已导入进度');
            renderNotebook();
          } catch (_) {
            showToast('文件格式无效');
          } finally {
            input.value = '';
          }
        };
        reader.readAsText(file);
      };
      document.getElementById('resetDataBtn').onclick = () => {
        if (confirm('确定清空所有学习记录与个人速记吗？')) {
          if (ui.exam && ui.exam.timerId) clearInterval(ui.exam.timerId);
          ui.exam = null;
          ui.practice = null;
          const theme = store.theme;
          Object.assign(store, createEmptyState(), { theme });
          saveState();
          showToast('已清空记录');
          renderNotebook();
        }
      };
      return;
    }

    const rawIds = ui.notebookTab === 'wrong' ? wrongList : favList;
    const coreCount = rawIds.filter((id) => !isAiId(id)).length;
    const aiCount = rawIds.length - coreCount;
    const baseIds = rawIds.filter((id) =>
      ui.notebookSource === 'all' || (ui.notebookSource === 'ai' ? isAiId(id) : !isAiId(id))
    );
    if (ui.notebookChapter !== 'all' && !baseIds.some((id) => QUESTION_MAP.get(id)?.chapterId === ui.notebookChapter)) {
      ui.notebookChapter = 'all';
    }
    const filteredIds = baseIds.filter((id) => ui.notebookChapter === 'all' || QUESTION_MAP.get(id)?.chapterId === ui.notebookChapter);
    const emptyDesc = ui.notebookTab === 'wrong'
      ? '练习、随堂测或 AI 题库中答错的题目会自动归档到这里'
      : '练习或浏览时点击收藏的题目会归档到这里';

    const listHtml = filteredIds.length
      ? `<div class="sheet sheet--flush">${filteredIds.map((id) => {
          const q = QUESTION_MAP.get(id);
          const answerHtml = isObjective(q.type)
            ? `<div class="review-answer-inline">标准答案：<span class="review-answer-ok">${MD.renderInline(q.answer)}</span></div>`
            : `<div class="nb-answer"><div class="nb-answer__label">标准答案</div><div class="md-content">${MD.renderMarkdown(q.answer)}</div></div>`;
          return `
            <article class="review-item">
              <div class="row-between">
                <div class="chip-group">
                  <span class="badge badge--accent">${MD.escapeHtml(q.type)}</span>
                  <span class="badge">${MD.escapeHtml(q.chapterTitle)}</span>
                  ${isAiId(id) ? '<span class="badge">AI</span>' : ''}
                </div>
                <div class="row-inline">
                  <button class="btn btn--secondary btn--sm" data-nb-practice="${id}" type="button">练习</button>
                  <button class="btn btn--ghost btn--sm" data-nb-remove="${id}" type="button">移除</button>
                </div>
              </div>
              <div class="md-content">${MD.renderMarkdown(q.stem)}</div>
              ${renderQuestionSource(q)}
              ${answerHtml}
            </article>
          `;
        }).join('')}</div>`
      : `<div class="empty-state"><h3>${ui.notebookTab === 'wrong' ? '暂无错题' : '暂无收藏'}</h3><p>${emptyDesc}</p></div>`;

    appRoot.innerHTML = `
      <div class="page-wrap page-wrap--report view-enter stack-md">
        ${headHtml}
        ${rawIds.length ? `
          <div class="row-between">
            <div class="stack-sm">
              ${aiCount > 0 ? `
                <div class="chip-group">
                  <button class="chip ${ui.notebookSource === 'all' ? 'is-selected' : ''}" data-nb-src="all" type="button">全部来源 (${rawIds.length})</button>
                  <button class="chip ${ui.notebookSource === 'core' ? 'is-selected' : ''}" data-nb-src="core" type="button">原题库 (${coreCount})</button>
                  <button class="chip ${ui.notebookSource === 'ai' ? 'is-selected' : ''}" data-nb-src="ai" type="button">AI 题库 (${aiCount})</button>
                </div>
              ` : ''}
              <div class="chip-group">
                <button class="chip ${ui.notebookChapter === 'all' ? 'is-selected' : ''}" data-nb-ch="all" type="button">全部 (${baseIds.length})</button>
                ${CHAPTERS.map((c) => {
                  const cnt = baseIds.filter((id) => QUESTION_MAP.get(id)?.chapterId === c.id).length;
                  return cnt ? `<button class="chip ${ui.notebookChapter === c.id ? 'is-selected' : ''}" data-nb-ch="${c.id}" type="button">第${c.number}章 (${cnt})</button>` : '';
                }).join('')}
              </div>
            </div>
            ${filteredIds.length ? `<button class="btn btn--primary btn--sm" id="nbDrillAllBtn" type="button">全部重练 (${filteredIds.length})</button>` : ''}
          </div>
        ` : ''}
        ${listHtml}
      </div>
    `;

    bindTabs();
    appRoot.querySelectorAll('[data-nb-src]').forEach((btn) => {
      btn.onclick = () => { ui.notebookSource = btn.dataset.nbSrc; ui.notebookChapter = 'all'; renderNotebook(); };
    });
    appRoot.querySelectorAll('[data-nb-ch]').forEach((btn) => { btn.onclick = () => { ui.notebookChapter = btn.dataset.nbCh; renderNotebook(); }; });
    const drillAll = document.getElementById('nbDrillAllBtn');
    if (drillAll) drillAll.onclick = () => startPracticeSession(ui.notebookTab === 'wrong' ? '错题重练' : '收藏练习', ui.notebookTab, filteredIds);
    appRoot.querySelectorAll('[data-nb-practice]').forEach((btn) => { btn.onclick = () => startPracticeSession('单题练习', 'single', [btn.dataset.nbPractice]); });
    appRoot.querySelectorAll('[data-nb-remove]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.nbRemove;
        if (ui.notebookTab === 'wrong') store.wrongIds = store.wrongIds.filter((x) => x !== id);
        else store.favorites = store.favorites.filter((x) => x !== id);
        saveState(); renderNotebook();
      };
    });
  }

  // ========================================================================
  // Drawers, Lightbox, Global Search & Reading Progress
  // ========================================================================

  let kpDrawerTrigger = null;
  let sheetDrawerTrigger = null;
  let searchTrigger = null;
  let savedBodyOverflow = null;

  function syncOverlayLock() {
    const anyOpen = !searchModal.hidden || !kpDrawer.hidden || !sheetDrawer.hidden || !lightboxModal.hidden;
    if (anyOpen && savedBodyOverflow === null) {
      savedBodyOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    } else if (!anyOpen && savedBodyOverflow !== null) {
      document.body.style.overflow = savedBodyOverflow;
      savedBodyOverflow = null;
    }
  }

  function closeKpDrawer() {
    kpDrawer.hidden = true;
    syncOverlayLock();
    kpDrawerTrigger?.focus({ preventScroll: true });
    kpDrawerTrigger = null;
  }

  function closeSheetDrawer() {
    sheetDrawer.hidden = true;
    syncOverlayLock();
    sheetDrawerTrigger?.focus({ preventScroll: true });
    sheetDrawerTrigger = null;
  }

  function closeSearch() {
    searchModal.hidden = true;
    syncOverlayLock();
    searchTrigger?.focus({ preventScroll: true });
    searchTrigger = null;
  }

  function openKpDrawer(kpId, trigger) {
    const kp = KP_MAP.get(kpId);
    const ch = KP_CHAPTER_MAP.get(kpId);
    if (!kp) return;
    kpDrawerTrigger = trigger || document.activeElement;
    kpDrawerEyebrow.textContent = ch ? ch.title : '关联考点';
    kpDrawerTitle.textContent = kp.title;
    kpDrawerBody.innerHTML = renderKeyPointArticle(kp, true);
    bindLightboxes(kpDrawerBody);
    kpDrawer.hidden = false;
    syncOverlayLock();
    document.getElementById('closeKpDrawerBtn').focus();
  }

  function openQuestionSheet(kind, trigger) {
    const isExam = kind === 'exam';
    const session = isExam ? ui.exam : ui.practice;
    if (!session) return;
    sheetDrawerTrigger = trigger || document.activeElement;
    sheetDrawerTitle.textContent = isExam ? session.examObj.title : session.title;
    const cells = session.queue.map((qId, idx) => {
      let cls = idx === session.index ? ' is-current' : '';
      if (isExam) {
        const v = session.answers[qId];
        if (Array.isArray(v) ? v.length > 0 : Boolean(v && String(v).trim())) cls += ' is-answered';
        if (session.flagged.includes(qId)) cls += ' is-flagged';
      } else {
        const a = session.answers[qId];
        if (a && a.submitted) cls += a.isCorrect === true ? ' is-correct' : a.isCorrect === false ? ' is-wrong' : ' is-answered';
      }
      return `<button class="sheet-cell${cls}" data-jump-idx="${idx}" type="button">${idx + 1}</button>`;
    }).join('');
    sheetDrawerBody.innerHTML = `<div class="sheet-grid">${cells}</div>`;
    sheetDrawerBody.querySelectorAll('[data-jump-idx]').forEach((btn) => {
      btn.onclick = () => {
        session.index = Number(btn.dataset.jumpIdx);
        sheetDrawer.hidden = true;
        sheetDrawerTrigger = null;
        syncOverlayLock();
        if (isExam) { persistActiveExam(); renderExamRunner(); }
        else { persistPracticeSession(); renderPracticeRunner(); }
      };
    });
    sheetDrawer.hidden = false;
    syncOverlayLock();
    document.getElementById('closeSheetDrawerBtn').focus();
  }

  const imageStage = document.getElementById('lightboxStage');
  const zoomOutput = document.getElementById('lightboxZoom');
  let imageScale = 1;
  let imageX = 0;
  let imageY = 0;
  let imageDrag = null;
  let imageTrigger;

  function drawImageZoom() {
    const maxX = Math.max(0, (lightboxImg.clientWidth * imageScale - imageStage.clientWidth) / 2);
    const maxY = Math.max(0, (lightboxImg.clientHeight * imageScale - imageStage.clientHeight) / 2);
    imageX = Math.max(-maxX, Math.min(maxX, imageX));
    imageY = Math.max(-maxY, Math.min(maxY, imageY));
    lightboxImg.style.transform = `translate(${imageX}px, ${imageY}px) scale(${imageScale})`;
    lightboxImg.style.cursor = imageScale > 1 ? (imageDrag ? 'grabbing' : 'grab') : 'zoom-in';
    zoomOutput.textContent = Math.round(imageScale * 100) + '%';
    document.getElementById('zoomOutBtn').disabled = imageScale === 1;
    document.getElementById('zoomInBtn').disabled = imageScale === 8;
  }

  function resetImageZoom() {
    imageScale = 1;
    imageX = imageY = 0;
    imageDrag = null;
    drawImageZoom();
  }

  function zoomImage(factor, clientX, clientY) {
    const rect = lightboxImg.getBoundingClientRect();
    const newScale = Math.max(1, Math.min(8, imageScale * factor));
    const ratio = newScale / imageScale;
    const x = clientX == null ? 0 : clientX - (rect.left + rect.width / 2 - imageX);
    const y = clientY == null ? 0 : clientY - (rect.top + rect.height / 2 - imageY);
    imageX = x - (x - imageX) * ratio;
    imageY = y - (y - imageY) * ratio;
    imageScale = newScale;
    drawImageZoom();
  }

  function openImage(src, caption, trigger) {
    imageTrigger = trigger;
    lightboxImg.src = src;
    lightboxImg.alt = caption || '图片预览';
    lightboxCaption.textContent = caption;
    lightboxModal.hidden = false;
    syncOverlayLock();
    resetImageZoom();
    document.getElementById('closeLightboxBtn').focus();
  }

  function closeImage() {
    lightboxModal.hidden = true;
    lightboxImg.removeAttribute('src');
    syncOverlayLock();
    imageDrag = null;
    imageTrigger?.focus({ preventScroll: true });
    imageTrigger = null;
  }

  function bindLightboxes(container) {
    container.querySelectorAll('[data-lightbox]').forEach((el) => {
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', '放大查看 ' + (el.dataset.caption || '图片'));
      el.onclick = () => openImage(el.dataset.lightbox, el.dataset.caption || '', el);
      el.onkeydown = (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          el.click();
        }
      };
    });
  }

  // Course slides and images rendered in Markdown use the same viewer.
  document.addEventListener('click', (event) => {
    const img = event.target.closest('#appRoot img, #kpDrawerBody img');
    if (img && !img.closest('[data-lightbox]')) openImage(img.currentSrc || img.src, img.alt || '课件图片', img);
  });
  lightboxImg.onload = resetImageZoom;
  lightboxImg.draggable = false;
  imageStage.addEventListener('wheel', (event) => {
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? imageStage.clientHeight : 1);
    zoomImage(Math.exp(-Math.max(-200, Math.min(200, delta)) * .002), event.clientX, event.clientY);
  }, { passive: false });
  lightboxImg.onpointerdown = (event) => {
    if (imageScale === 1 || event.button !== 0) return;
    event.preventDefault();
    imageDrag = { id: event.pointerId, x: event.clientX - imageX, y: event.clientY - imageY };
    lightboxImg.setPointerCapture(event.pointerId);
    drawImageZoom();
  };
  lightboxImg.onpointermove = (event) => {
    if (!imageDrag || event.pointerId !== imageDrag.id) return;
    imageX = event.clientX - imageDrag.x;
    imageY = event.clientY - imageDrag.y;
    drawImageZoom();
  };
  lightboxImg.onlostpointercapture = () => { imageDrag = null; drawImageZoom(); };
  lightboxImg.onpointerup = (event) => {
    if (lightboxImg.hasPointerCapture(event.pointerId)) lightboxImg.releasePointerCapture(event.pointerId);
  };
  lightboxImg.ondblclick = resetImageZoom;
  document.getElementById('zoomInBtn').onclick = () => zoomImage(1.25);
  document.getElementById('zoomOutBtn').onclick = () => zoomImage(.8);
  document.getElementById('resetZoomBtn').onclick = resetImageZoom;
  window.addEventListener('resize', () => { if (!lightboxModal.hidden) drawImageZoom(); });

  function openSearch(trigger) {
    searchTrigger = trigger || document.activeElement;
    searchModal.hidden = false;
    syncOverlayLock();
    globalSearchInput.value = '';
    renderSearchResults('');
    setTimeout(() => globalSearchInput.focus(), 30);
  }

  function renderSearchResults(query) {
    const q = query.trim().toLowerCase();
    if (!q) {
      globalSearchResults.innerHTML = '<div class="search-empty">输入关键词检索考点或题目（含 AI 题库，如 LL(1)、LR(0)、NFA、回填）</div>';
      return;
    }
    const kpScored = [];
    for (const [id, kp] of KP_MAP.entries()) {
      const title = (kp.title || '').toLowerCase();
      const tags = (kp.tags || []).join(' ').toLowerCase();
      const body = (kp.contentMarkdown || '').toLowerCase();
      const score = title === q ? 4 : title.includes(q) ? 3 : tags.includes(q) ? 2 : body.includes(q) ? 1 : 0;
      if (score) kpScored.push({ score, kp, ch: KP_CHAPTER_MAP.get(id) });
    }
    kpScored.sort((a, b) => b.score - a.score);

    const qScored = [];
    for (const item of allQuestions) {
      const tags = (item.tags || []).join(' ').toLowerCase();
      const stem = (item.stem || '').toLowerCase();
      const score = tags.includes(q) ? 2 : stem.includes(q) ? 1 : 0;
      if (score) qScored.push({ score, item });
    }
    qScored.sort((a, b) => b.score - a.score || Number(isAiId(a.item.id)) - Number(isAiId(b.item.id)));

    if (!kpScored.length && !qScored.length) {
      globalSearchResults.innerHTML = '<div class="search-empty">未找到匹配结果</div>';
      return;
    }
    const kpHits = kpScored.slice(0, 10);
    const qHits = qScored.slice(0, 12);
    const truncated = kpScored.length > kpHits.length || qScored.length > qHits.length;
    let html = `<div class="search-summary">共命中 ${kpScored.length} 个考点、${qScored.length} 道题${truncated ? `（当前显示前 ${kpHits.length} 个考点、${qHits.length} 道题）` : ''}</div>`;
    for (const { kp, ch } of kpHits) {
      html += `<button class="search-hit" data-hit-kp="${kp.id}" type="button"><div class="search-hit__top"><span class="badge badge--accent">考点</span><span>${MD.escapeHtml(ch ? ch.title : '')}</span></div><div class="search-hit__title">${MD.escapeHtml(kp.title)}</div></button>`;
    }
    for (const { item } of qHits) {
      const preview = item.stem.replace(/\s+/g, ' ').slice(0, 84);
      html += `<button class="search-hit" data-hit-q="${item.id}" type="button"><div class="search-hit__top"><span class="badge">${MD.escapeHtml(item.type)}</span>${isAiId(item.id) ? '<span class="badge">AI</span>' : ''}<span>${MD.escapeHtml(item.chapterTitle)}</span></div><div class="search-hit__title">${MD.escapeHtml(preview)}${item.stem.length > 84 ? '…' : ''}</div>${renderQuestionSource(item)}</button>`;
    }
    globalSearchResults.innerHTML = html;
    globalSearchResults.querySelectorAll('[data-hit-kp]').forEach((btn) => {
      btn.onclick = () => {
        const ch = KP_CHAPTER_MAP.get(btn.dataset.hitKp);
        searchModal.hidden = true;
        searchTrigger = null;
        syncOverlayLock();
        if (ch) { ui.knowledgeChapterId = ch.id; store.lastChapterId = ch.id; saveState(); }
        ui.knowledgeFilter = 'all';
        setView('knowledge');
        setTimeout(() => { const el = document.getElementById('kp-' + btn.dataset.hitKp); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
      };
    });
    globalSearchResults.querySelectorAll('[data-hit-q]').forEach((btn) => {
      btn.onclick = () => {
        searchModal.hidden = true;
        searchTrigger = null;
        syncOverlayLock();
        startPracticeSession('搜索题目', 'search', [btn.dataset.hitQ]);
      };
    });
  }

  // Scroll Reading Progress Bar (shown only during long-form knowledge reading)
  window.addEventListener('scroll', () => {
    if (!readProgressBar) return;
    if (ui.view !== 'knowledge') { readProgressBar.style.width = '0%'; return; }
    const h = document.documentElement.scrollHeight - window.innerHeight;
    const pct = h > 0 ? Math.min(100, Math.max(0, (window.scrollY / h) * 100)) : 0;
    readProgressBar.style.width = pct.toFixed(1) + '%';
  }, { passive: true });

  // Global Bindings
  document.getElementById('brandBtn').onclick = () => setView('home');
  navTabs.forEach((btn) => {
    btn.onclick = () => {
      const view = btn.dataset.view;
      if (view === 'practice' && ui.practice) ui.practice = null;
      setView(view);
    };
  });
  document.getElementById('openSearchBtn').onclick = (e) => openSearch(e.currentTarget);
  document.getElementById('themeToggleBtn').onclick = () => {
    store.theme = store.theme === 'dark' ? 'light' : 'dark';
    saveState();
    applyTheme();
    showToast(store.theme === 'dark' ? '已切换夜间护眼模式' : '已切换日间纸感模式');
  };
  document.getElementById('closeSearchBtn').onclick = closeSearch;
  searchModal.onclick = (e) => { if (e.target === searchModal) closeSearch(); };
  globalSearchInput.oninput = (e) => renderSearchResults(e.target.value);

  document.getElementById('closeKpDrawerBtn').onclick = closeKpDrawer;
  kpDrawer.onclick = (e) => { if (e.target === kpDrawer) closeKpDrawer(); };
  document.getElementById('closeSheetDrawerBtn').onclick = closeSheetDrawer;
  sheetDrawer.onclick = (e) => { if (e.target === sheetDrawer) closeSheetDrawer(); };
  document.getElementById('closeLightboxBtn').onclick = closeImage;
  lightboxModal.onclick = (e) => { if (e.target === lightboxModal || e.target === imageStage) closeImage(); };

  window.addEventListener('beforeunload', (e) => {
    if (ui.exam && !ui.exam.submitted) {
      persistActiveExam();
      e.preventDefault();
      e.returnValue = '';
    }
  });

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (searchModal.hidden) openSearch(); else closeSearch();
      return;
    }
    if (e.key === 'Escape') {
      if (!lightboxModal.hidden) { closeImage(); return; }
      if (!searchModal.hidden) { closeSearch(); return; }
      if (!kpDrawer.hidden) { closeKpDrawer(); return; }
      if (!sheetDrawer.hidden) { closeSheetDrawer(); return; }
    }
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!searchModal.hidden || !kpDrawer.hidden || !sheetDrawer.hidden || !lightboxModal.hidden) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;

    if (['practice', 'quiz'].includes(ui.view) && ui.practice) {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft') { const b = document.getElementById('prevQBtn'); if (b && !b.disabled) b.click(); }
      else if (k === 'arrowright' || (k === 'enter' && tag !== 'BUTTON')) { const b = document.getElementById('nextQBtn'); if (b) b.click(); }
      else if (k === 's') { const b = document.getElementById('toggleStarBtn'); if (b) b.click(); }
      else {
        const curQ = QUESTION_MAP.get(ui.practice.queue[ui.practice.index]);
        const optBtns = appRoot.querySelectorAll('[data-opt-key]');
        if (optBtns.length) {
          let idx = -1;
          if (curQ?.type === '判断题' && (k === 't' || k === 'f')) idx = k === 't' ? 0 : 1;
          else if (/^[1-8]$/.test(k)) idx = Number(k) - 1;
          else if (/^[a-h]$/.test(k)) idx = k.charCodeAt(0) - 97;
          const btn = idx >= 0 ? optBtns[idx] : null;
          if (btn && !btn.disabled) btn.click();
        }
      }
    }
  });

  function openSyntaxLesson() {
    ui.knowledgeChapterId = 'ch05';
    setView('knowledge');
    document.getElementById('syntax-lesson').scrollIntoView({ block: 'start' });
  }
  restoreActiveExam();
  if (location.hash === '#syntax-lesson') openSyntaxLesson();
  else render();
})();
