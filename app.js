/* ==========================================================================
   Compiler Principles — Knowledge-First Study Workspace Controller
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

  // Uniform 16px / 1.5px stroke icons
  const ICON = {
    check: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>',
    book: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    bookmark: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    bookmarkFilled: '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>',
    flag: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
    arrowLeft: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>',
    arrowRight: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>'
  };

  // Indexes
  const CHAPTERS = DATA.knowledge.chapters || [];
  const QUESTIONS = DATA.questions.questions || [];
  const EXAMS = DATA.exams.exams || [];
  const QUESTION_TYPES = ['单选题', '多选题', '判断题', '填空题', '简答题', '计算与构造题'];

  const CHAPTER_MAP = new Map(CHAPTERS.map((c) => [c.id, c]));
  const QUESTION_MAP = new Map(QUESTIONS.map((q) => [q.id, q]));
  const KP_MAP = new Map();
  const KP_CHAPTER_MAP = new Map();
  const KP_INDEX_MAP = new Map();
  const KP_QUESTION_IDS = new Map();

  for (const ch of CHAPTERS) {
    (ch.keyPoints || []).forEach((kp, idx) => {
      KP_MAP.set(kp.id, kp);
      KP_CHAPTER_MAP.set(kp.id, ch);
      KP_INDEX_MAP.set(kp.id, String(ch.number).padStart(2, '0') + '.' + (idx + 1));
      KP_QUESTION_IDS.set(kp.id, []);
    });
  }
  for (const q of QUESTIONS) {
    for (const kpId of q.keyPointIds || []) {
      if (KP_QUESTION_IDS.has(kpId)) {
        KP_QUESTION_IDS.get(kpId).push(q.id);
      }
    }
  }

  // Persistent State
  function loadState() {
    const fallback = {
      history: {},
      wrongIds: [],
      favorites: [],
      masteredKps: [],
      lastPractice: null,
      examRecords: {},
      lastChapterId: CHAPTERS[0] ? CHAPTERS[0].id : 'ch01'
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const p = JSON.parse(raw);
      return {
        history: p.history || {},
        wrongIds: Array.isArray(p.wrongIds) ? p.wrongIds : [],
        favorites: Array.isArray(p.favorites) ? p.favorites : [],
        masteredKps: Array.isArray(p.masteredKps) ? p.masteredKps : [],
        lastPractice: p.lastPractice || null,
        examRecords: p.examRecords || {},
        lastChapterId: CHAPTER_MAP.has(p.lastChapterId) ? p.lastChapterId : fallback.lastChapterId
      };
    } catch (_) {
      return fallback;
    }
  }

  const store = loadState();
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (_) {}
  }

  // Runtime UI State (Knowledge-first default)
  const ui = {
    view: 'knowledge',
    knowledgeChapterId: store.lastChapterId,
    knowledgeFilter: 'all', // all | core | unmastered

    practice: null,
    customBuilder: {
      chapters: CHAPTERS.map((c) => c.id),
      types: [...QUESTION_TYPES],
      count: 25,
      shuffle: true,
      onlyUnanswered: false
    },

    exam: null,
    notebookTab: 'wrong',
    notebookChapter: 'all'
  };

  // DOM Refs
  const appRoot = document.getElementById('appRoot');
  const subNav = document.getElementById('subNav');
  const subNavInner = document.getElementById('subNavInner');
  const navTabs = Array.from(document.querySelectorAll('.nav-tab'));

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
    if (q.type === '单选题') {
      return String(userVal || '').trim().toUpperCase() === String(q.answer || '').trim().toUpperCase();
    }
    if (q.type === '多选题') {
      const a = Array.isArray(userVal) ? userVal.slice().sort().join('') : String(userVal || '').toUpperCase().split('').sort().join('');
      const b = String(q.answer || '').trim().toUpperCase().replace(/[^A-H]/g, '').split('').sort().join('');
      return a.length > 0 && a === b;
    }
    if (q.type === '判断题') {
      return String(userVal || '').trim() === String(q.answer || '').trim();
    }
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
    store.lastPractice = {
      title: ui.practice.title,
      mode: ui.practice.mode,
      queue: ui.practice.queue,
      index: ui.practice.index,
      answers: ui.practice.answers,
      studyMode: ui.practice.studyMode
    };
    saveState();
  }

  function getStats() {
    const answeredIds = Object.keys(store.history).filter((id) => QUESTION_MAP.has(id));
    const masteredKps = store.masteredKps.filter((id) => KP_MAP.has(id)).length;
    return {
      totalQs: QUESTIONS.length,
      answeredQs: answeredIds.length,
      wrong: store.wrongIds.filter((id) => QUESTION_MAP.has(id)).length,
      favorites: store.favorites.filter((id) => QUESTION_MAP.has(id)).length,
      masteredKps,
      totalKps: KP_MAP.size,
      kpPct: KP_MAP.size ? Math.round((masteredKps / KP_MAP.size) * 100) : 0
    };
  }

  function setView(viewName) {
    if (ui.exam && ui.exam.timerId && viewName !== 'exams') {
      clearInterval(ui.exam.timerId);
      ui.exam.timerId = null;
    }
    ui.view = viewName;
    navTabs.forEach((btn) => btn.classList.toggle('is-active', btn.dataset.view === viewName));
    render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function render() {
    if (ui.view === 'knowledge') renderKnowledge();
    else if (ui.view === 'practice') renderPractice();
    else if (ui.view === 'exams') renderExams();
    else if (ui.view === 'notebook') renderNotebook();
  }

  // ========================================================================
  // PRIMARY VIEW: Knowledge Study Workspace
  // ========================================================================

  function renderKnowledge() {
    const s = getStats();
    const chIndex = Math.max(0, CHAPTERS.findIndex((c) => c.id === ui.knowledgeChapterId));
    const ch = CHAPTERS[chIndex] || CHAPTERS[0];
    const allKps = ch ? ch.keyPoints || [] : [];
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
        <div class="study-layout">
          <aside class="study-sidebar" aria-label="课程目录">
            <div class="sidebar-summary">
              <div class="sidebar-summary__row">
                <span class="sidebar-summary__label">知识点掌握</span>
                <span class="sidebar-summary__val">${s.masteredKps} / ${s.totalKps}</span>
              </div>
              <div class="progress-line"><div class="progress-line__fill" style="width:${s.kpPct}%"></div></div>
              <div class="sidebar-summary__row" style="margin-top:2px;">
                <span class="sidebar-summary__label">已练题目</span>
                <span class="sidebar-summary__val">${s.answeredQs} / ${s.totalQs}</span>
              </div>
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
            <section class="chapter-header" data-module="${MD.escapeHtml(ch.module || '')}">
              <div class="chapter-header__top">
                <div>
                  <h1 class="chapter-header__title">${MD.escapeHtml(ch.title)}</h1>
                  <p class="chapter-header__summary">${MD.escapeHtml(ch.summary || '')}</p>
                </div>
                <button class="btn btn--secondary btn--sm" id="drillChapterBtn" type="button">
                  练本章题目 (${chQs.length})
                </button>
              </div>
              <div class="chapter-header__bar">
                <div class="segmented" role="tablist">
                  <button class="segmented__item ${ui.knowledgeFilter === 'all' ? 'is-active' : ''}" data-kp-filter="all" type="button">全部 (${allKps.length})</button>
                  <button class="segmented__item ${ui.knowledgeFilter === 'core' ? 'is-active' : ''}" data-kp-filter="core" type="button">核心必考</button>
                  <button class="segmented__item ${ui.knowledgeFilter === 'unmastered' ? 'is-active' : ''}" data-kp-filter="unmastered" type="button">未掌握</button>
                </div>
                <span class="meta-label">考频：${MD.escapeHtml(ch.examWeight || '高')} · ${MD.escapeHtml(ch.module || '')}</span>
              </div>
            </section>

            ${filteredKps.length
              ? filteredKps.map((kp) => renderKeyPointArticle(kp)).join('')
              : '<div class="empty-state"><h3>当前筛选下暂无知识点</h3><p>切换上方筛选条件查看本章全部内容</p></div>'}

            <nav class="chapter-pager" aria-label="章节翻页">
              ${prevCh
                ? `<button class="btn btn--secondary" data-select-ch="${prevCh.id}" type="button">${ICON.arrowLeft} ${MD.escapeHtml(prevCh.title)}</button>`
                : '<span></span>'}
              ${nextCh
                ? `<button class="btn btn--secondary" data-select-ch="${nextCh.id}" type="button">${MD.escapeHtml(nextCh.title)} ${ICON.arrowRight}</button>`
                : '<span></span>'}
            </nav>
          </div>
        </div>
      </div>
    `;

    const resumeBtn = document.getElementById('sidebarResumeBtn');
    if (resumeBtn) resumeBtn.onclick = () => resumeLastPractice();

    document.getElementById('drillChapterBtn').onclick = () => {
      startPracticeSession(ch.title + ' 巩固练习', 'chapter', chQs.map((q) => q.id));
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
      btn.onclick = () => {
        ui.knowledgeFilter = btn.dataset.kpFilter;
        renderKnowledge();
      };
    });

    bindKnowledgeActions(appRoot);
  }

  function renderKeyPointArticle(kp, compact) {
    const mastered = store.masteredKps.includes(kp.id);
    const linkedIds = KP_QUESTION_IDS.get(kp.id) || [];
    const idxCode = KP_INDEX_MAP.get(kp.id) || '';

    const stepsHtml = (kp.algorithmSteps && kp.algorithmSteps.length)
      ? `<div class="kp-section">
           <h4 class="kp-section__label">解题与算法步骤</h4>
           <ol class="step-list">
             ${kp.algorithmSteps.map((st, idx) => `<li><span class="step-list__num">${String(idx + 1).padStart(2, '0')}</span><div class="md-content">${MD.renderInline(st)}</div></li>`).join('')}
           </ol>
         </div>`
      : '';

    const pitfallsHtml = (kp.pitfalls && kp.pitfalls.length)
      ? `<div class="kp-section">
           <h4 class="kp-section__label">易错点</h4>
           <div class="note-block note-block--pitfall"><ul>${kp.pitfalls.map((p) => '<li>' + MD.renderInline(p) + '</li>').join('')}</ul></div>
         </div>`
      : '';

    const examplesHtml = (kp.examples && kp.examples.length)
      ? `<div class="kp-section">
           <h4 class="kp-section__label">典型例题</h4>
           <div class="note-block"><ul>${kp.examples.map((ex) => '<li>' + MD.renderInline(ex) + '</li>').join('')}</ul></div>
         </div>`
      : '';

    const imgsHtml = (kp.images && kp.images.length)
      ? `<div class="kp-section">
           <h4 class="kp-section__label">课件图解（点击放大）</h4>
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
              <button class="btn ${mastered ? 'btn--correct' : 'btn--secondary'} btn--sm" data-toggle-master="${kp.id}" type="button">
                ${mastered ? ICON.check + ' 已掌握' : '标记掌握'}
              </button>
              ${linkedIds.length ? `<button class="btn btn--ghost btn--sm" data-drill-kp="${kp.id}" type="button">关联题 (${linkedIds.length})</button>` : ''}
            </div>
          `}
        </div>
        <div class="md-content">${MD.renderMarkdown(kp.contentMarkdown)}</div>
        ${stepsHtml}
        ${pitfallsHtml}
        ${examplesHtml}
        ${imgsHtml}
        ${sourcesHtml}
      </article>
    `;
  }

  function bindKnowledgeActions(container) {
    container.querySelectorAll('[data-toggle-master]').forEach((btn) => {
      btn.onclick = () => {
        toggleMasteredKp(btn.dataset.toggleMaster);
        renderKnowledge();
      };
    });
    container.querySelectorAll('[data-drill-kp]').forEach((btn) => {
      btn.onclick = () => {
        const kp = KP_MAP.get(btn.dataset.drillKp);
        const ids = KP_QUESTION_IDS.get(btn.dataset.drillKp) || [];
        startPracticeSession((kp ? kp.title : '') + ' 巩固练习', 'kp', ids);
      };
    });
    bindLightboxes(container);
  }

  // ========================================================================
  // VIEW 2: Practice Studio (Supporting Verification)
  // ========================================================================

  function startPracticeSession(title, mode, questionIds, studyMode) {
    const validIds = questionIds.filter((id) => QUESTION_MAP.has(id));
    if (!validIds.length) {
      showToast('当前条件下暂无题目');
      return;
    }
    ui.practice = { title, mode, queue: validIds, index: 0, answers: {}, studyMode: !!studyMode };
    persistPracticeSession();
    setView('practice');
  }

  function resumeLastPractice() {
    if (!store.lastPractice || !store.lastPractice.queue || !store.lastPractice.queue.length) return;
    const lp = store.lastPractice;
    const validQueue = lp.queue.filter((id) => QUESTION_MAP.has(id));
    if (!validQueue.length) return;
    ui.practice = {
      title: lp.title || '继续练习',
      mode: lp.mode || 'resume',
      queue: validQueue,
      index: Math.min(lp.index || 0, validQueue.length - 1),
      answers: lp.answers || {},
      studyMode: !!lp.studyMode
    };
    setView('practice');
  }

  function renderPractice() {
    if (!ui.practice) renderPracticeLauncher();
    else renderPracticeRunner();
  }

  function renderPracticeLauncher() {
    const s = getStats();
    const unansweredIds = QUESTIONS.filter((q) => !store.history[q.id]).map((q) => q.id);
    const hasResume = store.lastPractice && store.lastPractice.queue && store.lastPractice.queue.length > 0;

    subNav.classList.remove('is-hidden');
    subNavInner.innerHTML = `
      <h2 class="sub-bar__title">巩固练习</h2>
      <div class="sub-bar__controls">
        <span class="meta-label">已练 ${s.answeredQs}/${s.totalQs} 题</span>
        ${hasResume ? `<button class="btn btn--primary btn--sm" id="launcherResumeBtn" type="button">继续上次 (${store.lastPractice.index + 1}/${store.lastPractice.queue.length})</button>` : ''}
      </div>
    `;
    const rBtn = document.getElementById('launcherResumeBtn');
    if (rBtn) rBtn.onclick = () => resumeLastPractice();

    const cb = ui.customBuilder;
    const matchedCustom = QUESTIONS.filter((q) => {
      if (!cb.chapters.includes(q.chapterId)) return false;
      if (!cb.types.includes(q.type)) return false;
      if (cb.onlyUnanswered && store.history[q.id]) return false;
      return true;
    });

    appRoot.innerHTML = `
      <div class="page-wrap view-enter">
        <div class="mode-grid">
          <button class="mode-card" id="modeSeqBtn" type="button">
            <h3 class="mode-card__title">按章节顺序</h3>
            <p class="mode-card__desc">按第 1 章至第 9 章顺序练习全部题目</p>
            <span class="mode-card__count">${QUESTIONS.length} 题</span>
          </button>
          <button class="mode-card" id="modeRandBtn" type="button">
            <h3 class="mode-card__title">随机抽题</h3>
            <p class="mode-card__desc">跨章节随机抽取 25 题进行自测</p>
            <span class="mode-card__count">25 题</span>
          </button>
          <button class="mode-card" id="modeUnansBtn" type="button">
            <h3 class="mode-card__title">未做题目</h3>
            <p class="mode-card__desc">仅练习尚未作答的题目</p>
            <span class="mode-card__count">${unansweredIds.length} 题</span>
          </button>
          <button class="mode-card" id="modeWrongBtn" type="button">
            <h3 class="mode-card__title">错题重练</h3>
            <p class="mode-card__desc">集中复习答错与未掌握的题目</p>
            <span class="mode-card__count">${s.wrong} 题</span>
          </button>
          <button class="mode-card" id="modeBigBtn" type="button">
            <h3 class="mode-card__title">计算与构造题</h3>
            <p class="mode-card__desc">自动机转换、LL(1)、LR 分析表与中间代码推导</p>
            <span class="mode-card__count">${DATA.stats.questionsByType['计算与构造题'] || 0} 题</span>
          </button>
          <button class="mode-card" id="modeStudyBtn" type="button">
            <h3 class="mode-card__title">背题浏览</h3>
            <p class="mode-card__desc">直接展开标准答案与解析，方便快速核对思路</p>
            <span class="mode-card__count">${QUESTIONS.length} 题</span>
          </button>
        </div>

        <section class="card" style="display:flex;flex-direction:column;gap:16px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <h3 style="font-size:16px;font-weight:500;margin:0;">自定义组合练习</h3>
            <span class="meta-label">已命中 ${matchedCustom.length} 题</span>
          </div>

          <div>
            <div style="font-size:13px;color:var(--text-secondary);margin-bottom:8px;display:flex;align-items:center;gap:8px;">
              <span>章节</span>
              <button class="btn btn--ghost btn--sm" id="cbAllChBtn" type="button">全选</button>
              <button class="btn btn--ghost btn--sm" id="cbNoneChBtn" type="button">清空</button>
            </div>
            <div class="chip-group">
              ${CHAPTERS.map((c) => `
                <button class="chip ${cb.chapters.includes(c.id) ? 'is-selected' : ''}" data-cb-ch="${c.id}" type="button">
                  <span class="mono">${String(c.number).padStart(2, '0')}</span> ${MD.escapeHtml(c.title.replace(/^第\d+章\s*/, ''))}
                </button>
              `).join('')}
            </div>
          </div>

          <div>
            <div style="font-size:13px;color:var(--text-secondary);margin-bottom:8px;">题型</div>
            <div class="chip-group">
              ${QUESTION_TYPES.map((t) => `
                <button class="chip ${cb.types.includes(t) ? 'is-selected' : ''}" data-cb-type="${t}" type="button">
                  ${t} <span class="mono">${DATA.stats.questionsByType[t] || 0}</span>
                </button>
              `).join('')}
            </div>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding-top:12px;border-top:1px solid var(--border-subtle);">
            <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;font-size:13px;color:var(--text-secondary);">
              <label style="display:inline-flex;align-items:center;gap:6px;">
                题量
                <select id="cbCountSel" style="height:30px;padding:0 8px;border-radius:6px;border:1px solid var(--border-default);background:#fff;">
                  <option value="10" ${cb.count === 10 ? 'selected' : ''}>10</option>
                  <option value="25" ${cb.count === 25 ? 'selected' : ''}>25</option>
                  <option value="50" ${cb.count === 50 ? 'selected' : ''}>50</option>
                  <option value="999" ${cb.count === 999 ? 'selected' : ''}>全部</option>
                </select>
              </label>
              <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
                <input type="checkbox" id="cbShuffleChk" ${cb.shuffle ? 'checked' : ''} /> 随机排序
              </label>
              <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
                <input type="checkbox" id="cbUnansChk" ${cb.onlyUnanswered ? 'checked' : ''} /> 仅未做题
              </label>
            </div>
            <button class="btn btn--primary" id="cbLaunchBtn" type="button" ${matchedCustom.length ? '' : 'disabled'}>开始练习</button>
          </div>
        </section>
      </div>
    `;

    document.getElementById('modeSeqBtn').onclick = () => startPracticeSession('按章节顺序练习', 'sequential', QUESTIONS.map((q) => q.id));
    document.getElementById('modeRandBtn').onclick = () => startPracticeSession('随机 25 题', 'random', shuffleArray(QUESTIONS.map((q) => q.id)).slice(0, 25));
    document.getElementById('modeUnansBtn').onclick = () => startPracticeSession('未做题目', 'unanswered', unansweredIds);
    document.getElementById('modeWrongBtn').onclick = () => startPracticeSession('错题重练', 'wrong', store.wrongIds.filter((id) => QUESTION_MAP.has(id)));
    document.getElementById('modeBigBtn').onclick = () => startPracticeSession('计算与构造题', 'type', QUESTIONS.filter((q) => q.type === '计算与构造题').map((q) => q.id));
    document.getElementById('modeStudyBtn').onclick = () => startPracticeSession('背题浏览', 'study', QUESTIONS.map((q) => q.id), true);

    document.getElementById('cbAllChBtn').onclick = () => { cb.chapters = CHAPTERS.map((c) => c.id); renderPracticeLauncher(); };
    document.getElementById('cbNoneChBtn').onclick = () => { cb.chapters = []; renderPracticeLauncher(); };
    appRoot.querySelectorAll('[data-cb-ch]').forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.cbCh;
        cb.chapters = cb.chapters.includes(id) ? cb.chapters.filter((x) => x !== id) : [...cb.chapters, id];
        renderPracticeLauncher();
      };
    });
    appRoot.querySelectorAll('[data-cb-type]').forEach((btn) => {
      btn.onclick = () => {
        const t = btn.dataset.cbType;
        cb.types = cb.types.includes(t) ? cb.types.filter((x) => x !== t) : [...cb.types, t];
        renderPracticeLauncher();
      };
    });
    document.getElementById('cbCountSel').onchange = (e) => { cb.count = Number(e.target.value); };
    document.getElementById('cbShuffleChk').onchange = (e) => { cb.shuffle = e.target.checked; };
    document.getElementById('cbUnansChk').onchange = (e) => { cb.onlyUnanswered = e.target.checked; renderPracticeLauncher(); };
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
    if (!q) { ui.practice = null; renderPracticeLauncher(); return; }

    const ans = p.answers[qId] || { selected: q.type === '多选题' ? [] : '', submitted: false, isCorrect: null, draft: '' };
    const isStarred = store.favorites.includes(qId);
    const pct = Math.round(((p.index + 1) / p.queue.length) * 100);

    subNav.classList.remove('is-hidden');
    subNavInner.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
        <button class="btn btn--ghost btn--sm" id="exitPracticeBtn" type="button">${ICON.arrowLeft} 返回</button>
        <span class="sub-bar__title">${MD.escapeHtml(p.title)}</span>
        <span class="meta-label mono">${p.index + 1} / ${p.queue.length}</span>
      </div>
      <div class="sub-bar__controls">
        <div class="segmented">
          <button class="segmented__item ${!p.studyMode ? 'is-active' : ''}" id="modePracticeSeg" type="button">作答</button>
          <button class="segmented__item ${p.studyMode ? 'is-active' : ''}" id="modeStudySeg" type="button">背题</button>
        </div>
        <button class="btn btn--secondary btn--sm" id="openSheetBtn" type="button">题号导航</button>
      </div>
    `;

    document.getElementById('exitPracticeBtn').onclick = () => { ui.practice = null; renderPracticeLauncher(); };
    document.getElementById('modePracticeSeg').onclick = () => { p.studyMode = false; persistPracticeSession(); renderPracticeRunner(); };
    document.getElementById('modeStudySeg').onclick = () => { p.studyMode = true; persistPracticeSession(); renderPracticeRunner(); };
    document.getElementById('openSheetBtn').onclick = () => openQuestionSheet('practice');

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
          <button class="option-btn ${stateCls}" data-opt-key="${MD.escapeHtml(key)}" type="button" ${ans.submitted && !p.studyMode ? 'disabled' : ''}>
            <span class="option-btn__key">${q.type === '判断题' ? (idx === 0 ? 'T' : 'F') : key}</span>
            <span class="md-content" style="flex:1;">${MD.renderInline(labelText)}</span>
          </button>
        `;
      });
      bodyHtml += '</div>';
      if (q.type === '多选题' && !showAnalysis) {
        bodyHtml += `<div style="display:flex;justify-content:flex-end;"><button class="btn btn--primary" id="submitMultiBtn" type="button" ${(ans.selected && ans.selected.length) ? '' : 'disabled'}>提交多选</button></div>`;
      }
    } else {
      bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:12px;">
          <textarea class="subjective-textarea" id="subjDraftInput" placeholder="记录推导步骤或答案">${MD.escapeHtml(ans.draft || '')}</textarea>
          ${!showAnalysis ? `<div style="display:flex;justify-content:flex-end;"><button class="btn btn--primary" id="revealSubjBtn" type="button">查看答案与解析</button></div>` : ''}
        </div>
      `;
    }

    const qImagesHtml = (q.images && q.images.length)
      ? `<div class="img-grid">${q.images.map((im, idx) => `<div class="img-thumb" data-lightbox="${MD.escapeHtml(imgSrc(im))}" data-caption="配图 ${idx + 1}"><img src="${MD.escapeHtml(imgSrc(im))}" alt="题目配图" loading="lazy" /><div class="img-thumb__cap">图 ${idx + 1}</div></div>`).join('')}</div>`
      : '';

    let analysisHtml = '';
    if (showAnalysis) {
      let verdictHtml = '';
      if (!p.studyMode && ans.submitted) {
        if (ans.isCorrect === true) {
          verdictHtml = `<div class="verdict-row verdict-row--correct"><span>回答正确</span><span>标准答案：${MD.renderInline(q.answer)}</span></div>`;
        } else if (ans.isCorrect === false) {
          verdictHtml = `<div class="verdict-row verdict-row--wrong"><span>回答有误，已加入错题本</span><span>标准答案：${MD.renderInline(q.answer)}</span></div>`;
        } else {
          verdictHtml = `
            <div class="verdict-row verdict-row--neutral">
              <span>对照解析自评</span>
              <div style="display:flex;gap:8px;">
                <button class="btn btn--correct btn--sm" id="selfCorrectBtn" type="button">已掌握</button>
                <button class="btn btn--wrong btn--sm" id="selfWrongBtn" type="button">加入错题</button>
              </div>
            </div>
          `;
        }
      } else {
        verdictHtml = `<div class="verdict-row verdict-row--neutral"><span>标准答案</span><span class="md-content">${MD.renderInline(q.answer)}</span></div>`;
      }

      const kpLinks = (q.keyPointIds || [])
        .map((id) => KP_MAP.get(id))
        .filter(Boolean)
        .map((kp) => `<button class="kp-link-btn" data-open-kp="${kp.id}" type="button">${ICON.book} ${MD.escapeHtml(kp.title)}</button>`)
        .join('');

      analysisHtml = `
        <div class="analysis-panel">
          ${verdictHtml}
          ${!isObjective(q.type) ? `<div class="analysis-box"><h4 class="analysis-box__title">标准答案</h4><div class="md-content">${MD.renderMarkdown(q.answer)}</div></div>` : ''}
          <div class="analysis-box"><h4 class="analysis-box__title">解析</h4><div class="md-content">${MD.renderMarkdown(q.analysis)}</div></div>
          ${kpLinks ? `<div><div class="analysis-box__title">关联知识点</div><div class="chip-group">${kpLinks}</div></div>` : ''}
          <div class="kp-source">来源：${MD.escapeHtml(q.source || '')}</div>
        </div>
      `;
    }

    appRoot.innerHTML = `
      <div class="page-wrap">
        <div class="runner-wrap">
          <div class="progress-line"><div class="progress-line__fill" style="width:${pct}%"></div></div>
          <article class="question-card">
            <div class="question-card__meta">
              <div class="chip-group">
                <span class="badge badge--accent">${MD.escapeHtml(q.type)}</span>
                <span class="badge">${MD.escapeHtml(q.chapterTitle)}</span>
                ${q.examSet ? `<span class="badge badge--warn">${MD.escapeHtml(q.examSet.toUpperCase())}</span>` : ''}
              </div>
              <button class="btn btn--ghost btn--sm" id="toggleStarBtn" type="button">
                ${isStarred ? ICON.bookmarkFilled + ' 已收藏' : ICON.bookmark + ' 收藏'}
              </button>
            </div>
            <div class="question-stem md-content">${MD.renderMarkdown(q.stem)}</div>
            ${qImagesHtml}
            ${bodyHtml}
            ${analysisHtml}
          </article>

          <div class="runner-footer">
            <button class="btn btn--secondary" id="prevQBtn" type="button" ${p.index === 0 ? 'disabled' : ''}>${ICON.arrowLeft} 上一题</button>
            <span class="meta-label">A–D 选择 · Enter 下一题 · S 收藏</span>
            <button class="btn btn--primary" id="nextQBtn" type="button">${p.index === p.queue.length - 1 ? '完成本组' : '下一题'} ${ICON.arrowRight}</button>
          </div>
        </div>
      </div>
    `;

    bindLightboxes(appRoot);
    document.getElementById('toggleStarBtn').onclick = () => { toggleFavorite(qId); renderPracticeRunner(); };
    appRoot.querySelectorAll('[data-open-kp]').forEach((btn) => { btn.onclick = () => openKpDrawer(btn.dataset.openKp); });

    appRoot.querySelectorAll('[data-opt-key]').forEach((btn) => {
      btn.onclick = () => {
        if (ans.submitted && !p.studyMode) return;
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
    if (draftInput) draftInput.oninput = () => { p.answers[qId] = { ...ans, draft: draftInput.value }; persistPracticeSession(); };
    const revealBtn = document.getElementById('revealSubjBtn');
    if (revealBtn) revealBtn.onclick = () => {
      p.answers[qId] = { ...ans, submitted: true, isCorrect: null, draft: draftInput ? draftInput.value : ans.draft };
      persistPracticeSession();
      renderPracticeRunner();
    };
    const selfOk = document.getElementById('selfCorrectBtn');
    if (selfOk) selfOk.onclick = () => { p.answers[qId] = { ...ans, submitted: true, isCorrect: true }; recordGlobalAnswer(qId, true, ans.draft || 'self-ok'); persistPracticeSession(); renderPracticeRunner(); };
    const selfNo = document.getElementById('selfWrongBtn');
    if (selfNo) selfNo.onclick = () => { p.answers[qId] = { ...ans, submitted: true, isCorrect: false }; recordGlobalAnswer(qId, false, ans.draft || 'self-no'); persistPracticeSession(); renderPracticeRunner(); };

    document.getElementById('prevQBtn').onclick = () => { if (p.index > 0) { p.index--; persistPracticeSession(); renderPracticeRunner(); window.scrollTo({ top: 0, behavior: 'smooth' }); } };
    document.getElementById('nextQBtn').onclick = () => {
      if (p.index < p.queue.length - 1) { p.index++; persistPracticeSession(); renderPracticeRunner(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      else { showToast('已完成本组练习'); ui.practice = null; renderPracticeLauncher(); }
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
    subNav.classList.remove('is-hidden');
    subNavInner.innerHTML = `<h2 class="sub-bar__title">真题模拟</h2><span class="meta-label">试卷 A–D · 每套 26 题 · 120 分钟</span>`;

    appRoot.innerHTML = `
      <div class="page-wrap view-enter">
        <div class="exam-grid">
          ${EXAMS.map((ex) => {
            const rec = store.examRecords[ex.id];
            return `
              <article class="card" style="display:flex;flex-direction:column;gap:12px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <span class="badge badge--accent">${MD.escapeHtml(ex.id.toUpperCase())}</span>
                  <span class="meta-label">${ex.durationMinutes || 120} 分钟 · 满分 ${ex.totalScore || 100}</span>
                </div>
                <h3 style="font-size:18px;font-weight:600;margin:0;">${MD.escapeHtml(ex.title)}</h3>
                <p style="font-size:13.5px;color:var(--text-secondary);margin:0;line-height:1.6;">${MD.escapeHtml(ex.description || '')}</p>
                <div class="meta-label">${(ex.questionIds || []).length} 题 · ${rec ? `已交卷 ${rec.attempts} 次 · 客观题最高 ${rec.bestObjPct}%` : '未作答'}</div>
                <div style="display:flex;gap:8px;margin-top:auto;padding-top:8px;">
                  <button class="btn btn--primary btn--sm" data-start-exam="${ex.id}" type="button">限时模拟</button>
                  <button class="btn btn--secondary btn--sm" data-study-exam="${ex.id}" type="button">普通练习</button>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      </div>
    `;

    appRoot.querySelectorAll('[data-start-exam]').forEach((btn) => { btn.onclick = () => startExam(btn.dataset.startExam); });
    appRoot.querySelectorAll('[data-study-exam]').forEach((btn) => {
      btn.onclick = () => {
        const ex = EXAMS.find((e) => e.id === btn.dataset.studyExam);
        if (ex) startPracticeSession(ex.title, 'exam-practice', ex.questionIds || []);
      };
    });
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
      remainingSec: (ex.durationMinutes || 120) * 60,
      submitted: false,
      selfGrades: {},
      timerId: null
    };
    ui.exam.timerId = setInterval(() => {
      if (!ui.exam || ui.exam.submitted) return;
      ui.exam.remainingSec = Math.max(0, ui.exam.remainingSec - 1);
      const t = document.getElementById('examTimerDisplay');
      if (t) { t.textContent = formatClock(ui.exam.remainingSec); t.classList.toggle('is-urgent', ui.exam.remainingSec < 600); }
      if (ui.exam.remainingSec === 0) submitExam();
    }, 1000);
    renderExamRunner();
  }

  function formatClock(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return (h > 0 ? pad(h) + ':' : '') + pad(m) + ':' + pad(s);
  }

  function submitExam() {
    if (!ui.exam) return;
    if (ui.exam.timerId) { clearInterval(ui.exam.timerId); ui.exam.timerId = null; }
    ui.exam.submitted = true;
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
    renderExamReport();
  }

  function renderExamRunner() {
    const ex = ui.exam;
    const qId = ex.queue[ex.index];
    const q = QUESTION_MAP.get(qId);
    const userVal = ex.answers[qId];
    const isFlagged = ex.flagged.includes(qId);
    const answeredCount = ex.queue.filter((id) => { const v = ex.answers[id]; return Array.isArray(v) ? v.length > 0 : Boolean(v && String(v).trim()); }).length;

    subNav.classList.remove('is-hidden');
    subNavInner.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
        <button class="btn btn--ghost btn--sm" id="quitExamBtn" type="button">${ICON.arrowLeft} 退出</button>
        <span class="sub-bar__title">${MD.escapeHtml(ex.examObj.title)}</span>
        <span class="meta-label mono">已答 ${answeredCount}/${ex.queue.length}</span>
      </div>
      <div class="sub-bar__controls">
        <span class="exam-timer ${ex.remainingSec < 600 ? 'is-urgent' : ''}" id="examTimerDisplay">${formatClock(ex.remainingSec)}</span>
        <button class="btn btn--secondary btn--sm" id="examSheetBtn" type="button">题号导航</button>
        <button class="btn btn--primary btn--sm" id="examSubmitBtn" type="button">交卷</button>
      </div>
    `;

    document.getElementById('quitExamBtn').onclick = () => { if (confirm('退出后本次模拟作答不会保存，确定退出吗？')) { if (ex.timerId) clearInterval(ex.timerId); ui.exam = null; renderExamLobby(); } };
    document.getElementById('examSheetBtn').onclick = () => openQuestionSheet('exam');
    document.getElementById('examSubmitBtn').onclick = () => { if (confirm(`已作答 ${answeredCount}/${ex.queue.length} 题，确定交卷吗？`)) submitExam(); };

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
            <span class="md-content" style="flex:1;">${MD.renderInline(labelText)}</span>
          </button>
        `;
      });
      interactionHtml += '</div>';
    } else {
      interactionHtml = `<textarea class="subjective-textarea" id="examSubjInput" placeholder="填写答案或推导要点">${MD.escapeHtml(userVal || '')}</textarea>`;
    }

    const qImagesHtml = (q.images && q.images.length)
      ? `<div class="img-grid">${q.images.map((im, idx) => `<div class="img-thumb" data-lightbox="${MD.escapeHtml(imgSrc(im))}" data-caption="试卷配图 ${idx + 1}"><img src="${MD.escapeHtml(imgSrc(im))}" alt="试卷配图" loading="lazy" /><div class="img-thumb__cap">图 ${idx + 1}</div></div>`).join('')}</div>`
      : '';

    appRoot.innerHTML = `
      <div class="page-wrap">
        <div class="runner-wrap">
          <div class="progress-line"><div class="progress-line__fill" style="width:${Math.round(((ex.index + 1) / ex.queue.length) * 100)}%"></div></div>
          <article class="question-card">
            <div class="question-card__meta">
              <div class="chip-group">
                <span class="badge badge--accent mono">${ex.index + 1} / ${ex.queue.length}</span>
                <span class="badge">${MD.escapeHtml(q.type)}</span>
                <span class="badge">${MD.escapeHtml(q.chapterTitle)}</span>
              </div>
              <button class="btn btn--ghost btn--sm" id="examFlagBtn" type="button">${ICON.flag} ${isFlagged ? '已标记' : '标记存疑'}</button>
            </div>
            <div class="question-stem md-content">${MD.renderMarkdown(q.stem)}</div>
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
    document.getElementById('examFlagBtn').onclick = () => { const i = ex.flagged.indexOf(qId); if (i === -1) ex.flagged.push(qId); else ex.flagged.splice(i, 1); renderExamRunner(); };
    appRoot.querySelectorAll('[data-exam-opt]').forEach((btn) => {
      btn.onclick = () => {
        const key = btn.dataset.examOpt;
        if (q.type === '多选题') {
          const cur = Array.isArray(ex.answers[qId]) ? ex.answers[qId].slice() : [];
          const i = cur.indexOf(key);
          if (i === -1) cur.push(key); else cur.splice(i, 1);
          ex.answers[qId] = cur;
        } else ex.answers[qId] = key;
        renderExamRunner();
      };
    });
    const subjInput = document.getElementById('examSubjInput');
    if (subjInput) subjInput.oninput = () => { ex.answers[qId] = subjInput.value; };
    document.getElementById('examPrevBtn').onclick = () => { if (ex.index > 0) { ex.index--; renderExamRunner(); window.scrollTo({ top: 0, behavior: 'smooth' }); } };
    document.getElementById('examNextBtn').onclick = () => {
      if (ex.index < ex.queue.length - 1) { ex.index++; renderExamRunner(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      else if (confirm('已是最后一题，确定交卷吗？')) submitExam();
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
      const userDisplay = Array.isArray(userVal) ? (userVal.join('') || '未作答') : (userVal || '未作答');
      return `
        <article class="card" style="display:flex;flex-direction:column;gap:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div class="chip-group">
              <span class="mono" style="font-size:13px;font-weight:500;">${String(idx + 1).padStart(2, '0')}</span>
              <span class="badge">${MD.escapeHtml(q.type)}</span>
              <span class="badge">${MD.escapeHtml(q.chapterTitle)}</span>
              ${ok === true ? '<span class="badge badge--correct">正确</span>' : ok === false ? '<span class="badge badge--wrong">错误</span>' : '<span class="badge badge--warn">待自评</span>'}
            </div>
            ${!obj ? `
              <div style="display:flex;gap:6px;">
                <button class="btn ${ok === true ? 'btn--correct' : 'btn--secondary'} btn--sm" data-exam-self-ok="${qId}" type="button">已掌握</button>
                <button class="btn ${ok === false ? 'btn--wrong' : 'btn--secondary'} btn--sm" data-exam-self-no="${qId}" type="button">加入错题</button>
              </div>
            ` : ''}
          </div>
          <div class="md-content">${MD.renderMarkdown(q.stem)}</div>
          <div style="font-size:13.5px;color:var(--text-secondary);">你的作答：<strong>${MD.escapeHtml(userDisplay)}</strong> · 标准答案：<strong style="color:var(--correct);">${MD.renderInline(q.answer)}</strong></div>
          <div class="analysis-box"><h4 class="analysis-box__title">解析</h4><div class="md-content">${MD.renderMarkdown(q.analysis)}</div></div>
        </article>
      `;
    }).join('');

    const objPct = objTotal ? Math.round((objRight / objTotal) * 100) : 0;
    subNav.classList.remove('is-hidden');
    subNavInner.innerHTML = `
      <h2 class="sub-bar__title">${MD.escapeHtml(ex.examObj.title)} · 阅卷结果</h2>
      <div class="sub-bar__controls">
        ${wrongExamIds.length ? `<button class="btn btn--secondary btn--sm" id="drillExamWrongBtn" type="button">重练错题 (${wrongExamIds.length})</button>` : ''}
        <button class="btn btn--primary btn--sm" id="backExamLobbyBtn" type="button">返回试卷列表</button>
      </div>
    `;

    appRoot.innerHTML = `
      <div class="page-wrap view-enter" style="display:flex;flex-direction:column;gap:16px;">
        <div class="card">
          <div style="font-size:20px;font-weight:600;margin-bottom:4px;" class="num">客观题正确 ${objRight} / ${objTotal}（${objPct}%）</div>
          <div style="font-size:13.5px;color:var(--text-secondary);">客观错题已自动加入错题本，主观题可在下方逐题自评</div>
        </div>
        ${itemsHtml}
      </div>
    `;

    document.getElementById('backExamLobbyBtn').onclick = () => { ui.exam = null; renderExamLobby(); };
    const drillBtn = document.getElementById('drillExamWrongBtn');
    if (drillBtn) drillBtn.onclick = () => { ui.exam = null; startPracticeSession(ex.examObj.title + ' 错题重练', 'wrong', wrongExamIds); };
    appRoot.querySelectorAll('[data-exam-self-ok]').forEach((btn) => { btn.onclick = () => { ex.selfGrades[btn.dataset.examSelfOk] = true; recordGlobalAnswer(btn.dataset.examSelfOk, true, 'exam-self-ok'); renderExamReport(); }; });
    appRoot.querySelectorAll('[data-exam-self-no]').forEach((btn) => { btn.onclick = () => { ex.selfGrades[btn.dataset.examSelfNo] = false; recordGlobalAnswer(btn.dataset.examSelfNo, false, 'exam-self-no'); renderExamReport(); }; });
  }

  // ========================================================================
  // VIEW 4: Notebook (Wrong Book, Favorites & Data)
  // ========================================================================

  function renderNotebook() {
    const wrongList = store.wrongIds.filter((id) => QUESTION_MAP.has(id));
    const favList = store.favorites.filter((id) => QUESTION_MAP.has(id));

    subNav.classList.remove('is-hidden');
    subNavInner.innerHTML = `
      <h2 class="sub-bar__title">错题与收藏</h2>
      <div class="sub-bar__controls">
        <div class="segmented">
          <button class="segmented__item ${ui.notebookTab === 'wrong' ? 'is-active' : ''}" data-nb-tab="wrong" type="button">错题 (${wrongList.length})</button>
          <button class="segmented__item ${ui.notebookTab === 'favorites' ? 'is-active' : ''}" data-nb-tab="favorites" type="button">收藏 (${favList.length})</button>
          <button class="segmented__item ${ui.notebookTab === 'data' ? 'is-active' : ''}" data-nb-tab="data" type="button">进度备份</button>
        </div>
      </div>
    `;
    subNavInner.querySelectorAll('[data-nb-tab]').forEach((btn) => { btn.onclick = () => { ui.notebookTab = btn.dataset.nbTab; renderNotebook(); }; });

    if (ui.notebookTab === 'data') {
      const s = getStats();
      appRoot.innerHTML = `
        <div class="page-wrap view-enter" style="max-width:720px;">
          <div class="card" style="display:flex;flex-direction:column;gap:16px;">
            <div>
              <h3 style="font-size:17px;font-weight:600;margin:0 0 6px;">本地学习记录</h3>
              <p style="font-size:14px;color:var(--text-secondary);margin:0;">已掌握 ${s.masteredKps} 个考点、已练 ${s.answeredQs} 题、错题 ${s.wrong} 题、收藏 ${s.favorites} 题</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <button class="btn btn--primary btn--sm" id="exportDataBtn" type="button">导出 JSON</button>
              <label class="btn btn--secondary btn--sm" style="cursor:pointer;">导入 JSON<input type="file" id="importDataInput" accept=".json" hidden /></label>
              <button class="btn btn--ghost btn--sm" id="resetDataBtn" type="button" style="color:var(--wrong);">清空记录</button>
            </div>
          </div>
        </div>
      `;
      document.getElementById('exportDataBtn').onclick = () => {
        const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'compiler-progress.json'; a.click();
        showToast('已导出备份');
      };
      document.getElementById('importDataInput').onchange = (e) => {
        const file = e.target.files[0]; if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(reader.result);
            Object.assign(store, {
              history: parsed.history || {}, wrongIds: parsed.wrongIds || [], favorites: parsed.favorites || [],
              masteredKps: parsed.masteredKps || [], lastPractice: parsed.lastPractice || null, examRecords: parsed.examRecords || {}
            });
            saveState(); showToast('已导入进度'); renderNotebook();
          } catch (_) { showToast('文件格式无效'); }
        };
        reader.readAsText(file);
      };
      document.getElementById('resetDataBtn').onclick = () => {
        if (confirm('确定清空所有学习记录吗？')) {
          store.history = {}; store.wrongIds = []; store.favorites = []; store.masteredKps = []; store.lastPractice = null; store.examRecords = {};
          saveState(); showToast('已清空记录'); renderNotebook();
        }
      };
      return;
    }

    const baseIds = ui.notebookTab === 'wrong' ? wrongList : favList;
    const filteredIds = baseIds.filter((id) => ui.notebookChapter === 'all' || QUESTION_MAP.get(id)?.chapterId === ui.notebookChapter);

    appRoot.innerHTML = `
      <div class="page-wrap view-enter" style="display:flex;flex-direction:column;gap:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div class="chip-group">
            <button class="chip ${ui.notebookChapter === 'all' ? 'is-selected' : ''}" data-nb-ch="all" type="button">全部 (${baseIds.length})</button>
            ${CHAPTERS.map((c) => {
              const cnt = baseIds.filter((id) => QUESTION_MAP.get(id)?.chapterId === c.id).length;
              return cnt ? `<button class="chip ${ui.notebookChapter === c.id ? 'is-selected' : ''}" data-nb-ch="${c.id}" type="button">第${c.number}章 (${cnt})</button>` : '';
            }).join('')}
          </div>
          ${filteredIds.length ? `<button class="btn btn--primary btn--sm" id="nbDrillAllBtn" type="button">全部重练 (${filteredIds.length})</button>` : ''}
        </div>

        ${filteredIds.length
          ? filteredIds.map((id) => {
              const q = QUESTION_MAP.get(id);
              return `
                <article class="card" style="display:flex;flex-direction:column;gap:10px;">
                  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                    <div class="chip-group">
                      <span class="badge badge--accent">${MD.escapeHtml(q.type)}</span>
                      <span class="badge">${MD.escapeHtml(q.chapterTitle)}</span>
                    </div>
                    <div style="display:flex;gap:6px;">
                      <button class="btn btn--secondary btn--sm" data-nb-practice="${id}" type="button">练习</button>
                      <button class="btn btn--ghost btn--sm" data-nb-remove="${id}" type="button">移除</button>
                    </div>
                  </div>
                  <div class="md-content">${MD.renderMarkdown(q.stem)}</div>
                  <div style="font-size:13.5px;color:var(--correct);">答案：${MD.renderInline(q.answer)}</div>
                </article>
              `;
            }).join('')
          : `<div class="empty-state"><h3>${ui.notebookTab === 'wrong' ? '暂无错题' : '暂无收藏'}</h3><p>练习中答错的题目会自动归档到这里</p></div>`}
      </div>
    `;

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
  // Drawers, Lightbox & Global Search
  // ========================================================================

  function openKpDrawer(kpId) {
    const kp = KP_MAP.get(kpId);
    const ch = KP_CHAPTER_MAP.get(kpId);
    if (!kp) return;
    kpDrawerEyebrow.textContent = ch ? ch.title : '关联考点';
    kpDrawerTitle.textContent = kp.title;
    kpDrawerBody.innerHTML = renderKeyPointArticle(kp, true);
    bindLightboxes(kpDrawerBody);
    kpDrawer.hidden = false;
  }

  function openQuestionSheet(kind) {
    const isExam = kind === 'exam';
    const session = isExam ? ui.exam : ui.practice;
    if (!session) return;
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
        if (isExam) renderExamRunner();
        else { persistPracticeSession(); renderPracticeRunner(); }
      };
    });
    sheetDrawer.hidden = false;
  }

  function bindLightboxes(container) {
    container.querySelectorAll('[data-lightbox]').forEach((el) => {
      el.onclick = () => {
        lightboxImg.src = el.dataset.lightbox;
        lightboxCaption.textContent = el.dataset.caption || '';
        lightboxModal.hidden = false;
      };
    });
  }

  function openSearch() {
    searchModal.hidden = false;
    globalSearchInput.value = '';
    renderSearchResults('');
    setTimeout(() => globalSearchInput.focus(), 30);
  }

  function renderSearchResults(query) {
    const q = query.trim().toLowerCase();
    if (!q) {
      globalSearchResults.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-muted);font-size:13.5px;">输入关键词检索考点或题目（如 LL(1)、LR(0)、NFA、句柄、回填）</div>';
      return;
    }
    const kpHits = [];
    for (const [id, kp] of KP_MAP.entries()) {
      if ((kp.title + ' ' + (kp.tags || []).join(' ') + ' ' + (kp.contentMarkdown || '')).toLowerCase().includes(q)) {
        kpHits.push({ kp, ch: KP_CHAPTER_MAP.get(id) });
      }
      if (kpHits.length >= 10) break;
    }
    const qHits = [];
    for (const item of QUESTIONS) {
      if ((item.stem + ' ' + (item.tags || []).join(' ')).toLowerCase().includes(q)) qHits.push(item);
      if (qHits.length >= 8) break;
    }
    if (!kpHits.length && !qHits.length) {
      globalSearchResults.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-muted);font-size:13.5px;">未找到匹配结果</div>';
      return;
    }
    let html = '';
    for (const { kp, ch } of kpHits) {
      html += `<button class="search-hit" data-hit-kp="${kp.id}" type="button"><div class="search-hit__top"><span class="badge badge--accent">考点</span><span>${MD.escapeHtml(ch ? ch.title : '')}</span></div><div class="search-hit__title">${MD.escapeHtml(kp.title)}</div></button>`;
    }
    for (const item of qHits) {
      const preview = item.stem.replace(/\s+/g, ' ').slice(0, 84);
      html += `<button class="search-hit" data-hit-q="${item.id}" type="button"><div class="search-hit__top"><span class="badge">${MD.escapeHtml(item.type)}</span><span>${MD.escapeHtml(item.chapterTitle)}</span></div><div class="search-hit__title">${MD.escapeHtml(preview)}${item.stem.length > 84 ? '…' : ''}</div></button>`;
    }
    globalSearchResults.innerHTML = html;
    globalSearchResults.querySelectorAll('[data-hit-kp]').forEach((btn) => {
      btn.onclick = () => {
        const ch = KP_CHAPTER_MAP.get(btn.dataset.hitKp);
        searchModal.hidden = true;
        if (ch) { ui.knowledgeChapterId = ch.id; store.lastChapterId = ch.id; saveState(); }
        ui.knowledgeFilter = 'all';
        setView('knowledge');
        setTimeout(() => { const el = document.getElementById('kp-' + btn.dataset.hitKp); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
      };
    });
    globalSearchResults.querySelectorAll('[data-hit-q]').forEach((btn) => {
      btn.onclick = () => { searchModal.hidden = true; startPracticeSession('搜索题目', 'search', [btn.dataset.hitQ]); };
    });
  }

  // Global Bindings
  document.getElementById('brandBtn').onclick = () => setView('knowledge');
  navTabs.forEach((btn) => { btn.onclick = () => setView(btn.dataset.view); });
  document.getElementById('openSearchBtn').onclick = openSearch;
  document.getElementById('closeSearchBtn').onclick = () => { searchModal.hidden = true; };
  searchModal.onclick = (e) => { if (e.target === searchModal) searchModal.hidden = true; };
  globalSearchInput.oninput = (e) => renderSearchResults(e.target.value);

  document.getElementById('closeKpDrawerBtn').onclick = () => { kpDrawer.hidden = true; };
  kpDrawer.onclick = (e) => { if (e.target === kpDrawer) kpDrawer.hidden = true; };
  document.getElementById('closeSheetDrawerBtn').onclick = () => { sheetDrawer.hidden = true; };
  sheetDrawer.onclick = (e) => { if (e.target === sheetDrawer) sheetDrawer.hidden = true; };
  document.getElementById('closeLightboxBtn').onclick = () => { lightboxModal.hidden = true; };
  lightboxModal.onclick = (e) => { if (e.target === lightboxModal) lightboxModal.hidden = true; };

  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (searchModal.hidden) openSearch(); else searchModal.hidden = true;
      return;
    }
    if (e.key === 'Escape') {
      if (!lightboxModal.hidden) { lightboxModal.hidden = true; return; }
      if (!searchModal.hidden) { searchModal.hidden = true; return; }
      if (!kpDrawer.hidden) { kpDrawer.hidden = true; return; }
      if (!sheetDrawer.hidden) { sheetDrawer.hidden = true; return; }
    }
    const tag = document.activeElement && document.activeElement.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!searchModal.hidden || !kpDrawer.hidden || !sheetDrawer.hidden || !lightboxModal.hidden) return;

    if (ui.view === 'practice' && ui.practice) {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft') { const b = document.getElementById('prevQBtn'); if (b && !b.disabled) b.click(); }
      else if (k === 'arrowright' || k === 'enter') { const b = document.getElementById('nextQBtn'); if (b) b.click(); }
      else if (k === 's') { const b = document.getElementById('toggleStarBtn'); if (b) b.click(); }
      else if (['a', 'b', 'c', 'd', '1', '2', '3', '4'].includes(k)) {
        const map = { '1': 'A', '2': 'B', '3': 'C', '4': 'D', a: 'A', b: 'B', c: 'C', d: 'D' };
        const btn = appRoot.querySelector(`[data-opt-key="${map[k]}"]`);
        if (btn && !btn.disabled) btn.click();
      }
    }
  });

  render();
  window.addEventListener('load', () => { if (window.katex) render(); });
})();
