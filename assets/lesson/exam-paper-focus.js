(() => {
  'use strict';

  const esc = (s) => String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  // ---------------------------------------------------------------------------
  // 1. Deterministic Engines (exported for scripts/test_web.mjs verification)
  // ---------------------------------------------------------------------------

  const URL_DFA_MIN = {
    start: '1',
    accept: ['2'],
    states: {
      '1': { label: '1', desc: '初态 / 刚读过 .，必须读字母 A 或 B 开启新段', x: 112, y: 102 },
      '2': { label: '2', desc: '终态（合并 D2, D3），末字符为字母或数字，可合法结束', x: 292, y: 102 },
      '4': { label: '4', desc: '段内刚读过 _，后面必须再跟字母或数字', x: 472, y: 102 }
    },
    step(st, ch) {
      const isL = ch === 'A' || ch === 'B';
      const isD = ch === '0' || ch === '1';
      if (st === '1') return isL ? '2' : null;
      if (st === '2') {
        if (isL || isD) return '2';
        if (ch === '_') return '4';
        if (ch === '.') return '1';
        return null;
      }
      if (st === '4') {
        if (isL || isD) return '2';
        if (ch === '_') return '4';
        return null;
      }
      return null;
    }
  };

  function testUrlString(raw) {
    const input = String(raw || '').trim();
    if (!input) {
      return { input, accepted: false, finalState: '1', steps: [], reason: '空串 ε 不合法：URL 至少需要 1 个以字母开头的 label。' };
    }
    const allowed = /^[AB01_.]+$/;
    if (!allowed.test(input)) {
      return { input, accepted: false, finalState: null, steps: [], reason: '仅允许字母表 {A, B, 0, 1, _, .} 中的字符（A/B 代表字母，0/1 代表数字）。' };
    }
    let st = URL_DFA_MIN.start;
    const steps = [];
    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      const nxt = URL_DFA_MIN.step(st, ch);
      steps.push({ idx: i, ch, from: st, to: nxt });
      if (!nxt) {
        let why = `状态 ${st} 上无 '${ch}' 转移，进入死状态拒绝。`;
        if (st === '1' && (ch === '0' || ch === '1')) why = '每个 label 必须以字母 A/B 开头，不能以数字开头。';
        else if (st === '1' && ch === '_') why = '每个 label 不能以下划线 _ 开头。';
        else if (st === '1' && ch === '.') why = '不能以 . 开头或出现连续空段 ..。';
        else if (st === '4' && ch === '.') why = 'label 不能以下划线 _ 结尾（_ 后不能紧跟 .）。';
        return { input, accepted: false, finalState: null, failIdx: i, steps, reason: why };
      }
      st = nxt;
    }
    const accepted = URL_DFA_MIN.accept.includes(st);
    const reason = accepted
      ? '全部字符读完并停在终态 2（{D2, D3}），合法 URL。'
      : st === '4'
        ? '串尾停在非终态 4：label 不能以下划线 _ 结尾。'
        : '串尾停在非终态 1：URL 不能以点号 . 结尾。';
    return { input, accepted, finalState: st, steps, reason };
  }

  // Q2: Arithmetic S-SDD + canonical 12-state SLR(1) automaton & table
  const SLR_PRODS = [
    { lhs: "E'", rhs: ['E'], rule: "E'.val = E.val" },
    { lhs: 'E', rhs: ['E', '+', 'T'], rule: 'E.val = E₁.val + T.val' },
    { lhs: 'E', rhs: ['T'], rule: 'E.val = T.val' },
    { lhs: 'T', rhs: ['T', '*', 'F'], rule: 'T.val = T₁.val × F.val' },
    { lhs: 'T', rhs: ['F'], rule: 'T.val = F.val' },
    { lhs: 'F', rhs: ['(', 'E', ')'], rule: 'F.val = E.val' },
    { lhs: 'F', rhs: ['digit'], rule: 'F.val = digit.lexval' }
  ];

  const SLR_TERMS = ['digit', '+', '*', '(', ')', '$'];
  const SLR_NTS = ['E', 'T', 'F'];
  const SLR_FOLLOW = {
    "E'": ['$'],
    E: ['+', ')', '$'],
    T: ['+', '*', ')', '$'],
    F: ['+', '*', ')', '$']
  };

  function buildSlrModel() {
    const ntSet = new Set(["E'", 'E', 'T', 'F']);
    const symOrder = ['E', 'T', 'F', '(', 'digit', '+', '*', ')'];
    const keyOf = (arr) => arr.map((x) => `${x[0]}:${x[1]}`).sort().join('|');
    const closure = (seed) => {
      const map = new Map(seed.map((x) => [`${x[0]}:${x[1]}`, x]));
      let changed = true;
      while (changed) {
        changed = false;
        for (const [p, dot] of [...map.values()]) {
          const rhs = SLR_PRODS[p].rhs;
          if (dot < rhs.length && ntSet.has(rhs[dot])) {
            const B = rhs[dot];
            SLR_PRODS.forEach((pr, idx) => {
              const k = `${idx}:0`;
              if (pr.lhs === B && !map.has(k)) {
                map.set(k, [idx, 0]);
                changed = true;
              }
            });
          }
        }
      }
      return [...map.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    };
    const gotoItems = (items, sym) => {
      const moved = items
        .filter(([p, dot]) => dot < SLR_PRODS[p].rhs.length && SLR_PRODS[p].rhs[dot] === sym)
        .map(([p, dot]) => [p, dot + 1]);
      return moved.length ? closure(moved) : [];
    };

    const i0 = closure([[0, 0]]);
    const states = [i0];
    const idMap = new Map([[keyOf(i0), 0]]);
    const edges = [];
    const gotoMap = {};
    for (let s = 0; s < states.length; s++) {
      for (const sym of symOrder) {
        const nxt = gotoItems(states[s], sym);
        if (!nxt.length) continue;
        const k = keyOf(nxt);
        let t = idMap.get(k);
        if (t === undefined) {
          t = states.length;
          idMap.set(k, t);
          states.push(nxt);
        }
        edges.push({ from: s, sym, to: t });
        gotoMap[`${s}:${sym}`] = t;
      }
    }

    const action = Array.from({ length: states.length }, () => ({}));
    const go = Array.from({ length: states.length }, () => ({}));
    const conflicts = [];
    states.forEach((items, s) => {
      for (const t of SLR_TERMS) {
        const to = gotoMap[`${s}:${t}`];
        if (to !== undefined) action[s][t] = `s${to}`;
      }
      for (const nt of SLR_NTS) {
        const to = gotoMap[`${s}:${nt}`];
        if (to !== undefined) go[s][nt] = to;
      }
      for (const [p, dot] of items) {
        const pr = SLR_PRODS[p];
        if (dot !== pr.rhs.length) continue;
        if (p === 0) {
          action[s].$ = 'acc';
        } else {
          for (const a of SLR_FOLLOW[pr.lhs]) {
            const val = `r${p}`;
            if (action[s][a] && action[s][a] !== val) conflicts.push({ s, a, prev: action[s][a], next: val });
            action[s][a] = val;
          }
        }
      }
    });

    const formatItem = ([p, dot]) => {
      const pr = SLR_PRODS[p];
      const parts = [...pr.rhs];
      parts.splice(dot, 0, '·');
      return `${pr.lhs} → ${parts.join(' ')}`;
    };

    return { states, edges, action, go, conflicts, formatItem };
  }

  const SLR_MODEL = buildSlrModel();

  function tokenizeExpr(expr) {
    const s = String(expr || '').replace(/\s+/g, '');
    if (!s) throw new Error('请输入算术表达式，例如 3*5+4');
    const tokens = [];
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\d/.test(ch)) {
        let j = i;
        while (j < s.length && /\d/.test(s[j])) j++;
        const raw = s.slice(i, j);
        tokens.push({ tok: 'digit', val: Number(raw), disp: raw });
        i = j;
      } else if (ch === '+' || ch === '*' || ch === '(' || ch === ')') {
        tokens.push({ tok: ch, val: null, disp: ch });
        i++;
      } else {
        throw new Error(`不支持的字符 '${ch}'，仅支持整数与 + * ( )`);
      }
    }
    if (tokens.length > 25) throw new Error('表达式过长，请控制在 25 个符号以内');
    tokens.push({ tok: '$', val: null, disp: '$' });
    return tokens;
  }

  function runSlrEval(expr) {
    const tokens = tokenizeExpr(expr);
    const st = [0];
    const sym = ['$'];
    const val = ['—'];
    let ip = 0;
    const frames = [];
    const guard = 120;

    for (let step = 1; step <= guard; step++) {
      const curState = st[st.length - 1];
      const cur = tokens[ip];
      const act = SLR_MODEL.action[curState][cur.tok];
      const snap = {
        step,
        st: [...st],
        sym: [...sym],
        val: [...val],
        ip,
        curState,
        lookahead: cur.tok,
        lookaheadDisp: cur.disp,
        rem: tokens.slice(ip).map((t) => t.disp).join(''),
        act: act || 'err',
        kind: 'err',
        prodIdx: null,
        goFrom: null,
        goNt: null,
        goTo: null,
        popCount: 0,
        pushed: null,
        formula: '',
        note: ''
      };

      if (!act) {
        snap.note = `SLR 分析表 ACTION[${curState}, ${cur.tok}] 为空，语法错误。`;
        frames.push(snap);
        return { tokens, frames, finalVal: null, error: snap.note };
      }
      if (act === 'acc') {
        snap.kind = 'acc';
        snap.prodIdx = 0;
        snap.formula = `E'.val = E.val = ${val[val.length - 1]}`;
        snap.note = `查表 ACTION[${curState}, $] = acc，接受输入！最终求值结果 E.val = ${val[val.length - 1]}。`;
        frames.push(snap);
        return { tokens, frames, finalVal: val[val.length - 1], error: null };
      }
      if (act.startsWith('s')) {
        const nxt = Number(act.slice(1));
        const pushVal = cur.tok === 'digit' ? cur.val : '—';
        snap.kind = 'shift';
        snap.pushed = { st: nxt, sym: cur.tok, val: pushVal };
        snap.formula = cur.tok === 'digit' ? `digit.lexval = ${cur.val}` : `移进终结符 '${cur.disp}'`;
        snap.note = `查表 ACTION[${curState}, ${cur.tok}] = s${nxt}：将符号 ${cur.tok}、语义值 ${pushVal} 与状态 ${nxt} 压栈，读头右移。`;
        frames.push(snap);
        st.push(nxt);
        sym.push(cur.tok);
        val.push(pushVal);
        ip++;
      } else {
        const p = Number(act.slice(1));
        const pr = SLR_PRODS[p];
        const k = pr.rhs.length;
        const pv = val.slice(val.length - k);
        let nv;
        let calc;
        if (p === 1) { nv = pv[0] + pv[2]; calc = `E.val = ${pv[0]} + ${pv[2]} = ${nv}`; }
        else if (p === 2) { nv = pv[0]; calc = `E.val = T.val = ${nv}`; }
        else if (p === 3) { nv = pv[0] * pv[2]; calc = `T.val = ${pv[0]} × ${pv[2]} = ${nv}`; }
        else if (p === 4) { nv = pv[0]; calc = `T.val = F.val = ${nv}`; }
        else if (p === 5) { nv = pv[1]; calc = `F.val = E.val = ${nv}`; }
        else { nv = pv[0]; calc = `F.val = digit.lexval = ${nv}`; }
        const expose = st[st.length - k - 1];
        const gt = SLR_MODEL.go[expose][pr.lhs];
        snap.kind = 'reduce';
        snap.prodIdx = p;
        snap.popCount = k;
        snap.goFrom = expose;
        snap.goNt = pr.lhs;
        snap.goTo = gt;
        snap.pushed = { st: gt, sym: pr.lhs, val: nv };
        snap.formula = calc;
        snap.note = `查表 ACTION[${curState}, ${cur.tok}] = r${p}，按 (${p}) ${pr.lhs} → ${pr.rhs.join(' ')} 弹出 ${k} 项，计算 ${calc}；再查 GOTO[${expose}, ${pr.lhs}] = ${gt} 压栈。`;
        frames.push(snap);
        st.splice(st.length - k);
        sym.splice(sym.length - k);
        val.splice(val.length - k);
        st.push(gt);
        sym.push(pr.lhs);
        val.push(nv);
      }
    }
    throw new Error('步数超限');
  }

  // ---------------------------------------------------------------------------
  // 2. Concise Exam Paper Data (40 pts Objective + 60 pts Comprehensive)
  // ---------------------------------------------------------------------------

  const OVERVIEW_ROWS = [
    { ch: '第 1、4 章', chId: 'ch01', topic: '编译/解释方式、词法与语法任务', where: '填空 1,2 · 选择 3', pts: '7.5 分', qids: ['q-ch01-020', 'q-ch01-024'] },
    { ch: '第 2 章', chId: 'ch02', topic: '文法四元组核心、递归规则、二义性不可判定', where: '填空 4 · 判断 7,10', pts: '3.5 分', qids: ['q-ch02-013'] },
    { ch: '第 3 章', chId: 'ch03', topic: '正规式↔文法、FA 等价、URL 自动机最小化', where: '选择 1,2 · 综合题 1', pts: '21 分', hot: true, qids: ['q-ch03-002', 'q-ch03-012'] },
    { ch: '第 5 章', chId: 'ch05', topic: 'LL(1)、FIRST/FOLLOW、移进归约冲突、SLR(1)', where: '填空 3,6 · 选择 4 · 判断 8 · 综合题 2', pts: '28.5 分', hot: true, qids: ['q-ch05-002', 'q-ch05-026', 'q-ai-ch05-04'] },
    { ch: '第 6 章', chId: 'ch06', topic: 'S-SDD 自底向上语义栈求值', where: '选择 7 · 判断 6 · 综合题 2', pts: '2.5 分 + 综合', hot: true, qids: ['q-ch06-005', 'q-ch06-032', 'q-ch06-033'] },
    { ch: '第 7 章', chId: 'ch07', topic: '中间代码目的、四元式、布尔短路与控制流翻译', where: '选择 5 · 判断 3,4,5,9 · 综合题 3(1)', pts: '11.5 分', hot: true, qids: ['q-ch07-013', 'q-ch07-018', 'q-ch07-019', 'q-ch07-023', 'q-ch07-030'] },
    { ch: '第 8 章', chId: 'ch08', topic: '存储分配、优化、数据流、基本块流图与 DAG', where: '填空 5 · 选择 6,8,9 · 判断 2 · 综合题 3(2)(3)', pts: '20.5 分', hot: true, qids: ['q-ch08-001', 'q-ch08-003', 'q-ch09-002', 'q-ch09-009', 'q-ch09-010', 'q-ch09-019', 'q-ch09-020'] },
    { ch: '第 9 章', chId: 'ch09', topic: '代码生成器质量、数组变址目标代码生成', where: '判断 1 · 综合题 3(4)', pts: '5 分', qids: ['q-ch09-025', 'q-ai-ch09-01', 'q-ai-ch09-02', 'q-ai-ch09-03'] }
  ];

  const ALL_RELATED_QIDS = [...new Set(OVERVIEW_ROWS.flatMap((r) => r.qids))];

  const PAPER_WARNINGS = [
    {
      tag: '填空 3 · 写法建议',
      text: '卷面手写“LR分析、LALR分析”存在包含关系。考试建议直接写出两个并列具体方法名，例如 LR(0)、SLR(1)、LR(1)、LALR(1) 中任选两个。'
    },
    {
      tag: '填空 5 · 遗漏堆分配',
      text: 'C++ 不止静态与栈式分配，还通过 new / delete 支持堆式动态分配。标准答案应写“静态与动态”（或“静态、栈式与堆式混合”），与选择题第 6 题 B 项互证。'
    },
    {
      tag: '大题 1 · 两个 ε 跳过边坑',
      text: '手写草图漏标点号 . 边；另注意 11 状态 NFA 中跳过 0 次重复的 ε 边必须是 2→5 和 8→11，不能画成 3→5 和 9→11，否则会经 4→3→5 误接受 A_。'
    },
    {
      tag: '大题 3(3) · 符号与活跃性',
      text: '重组后的三地址码应写 c = c - t2，不要把 DAG 叶节点初值记号 c0 直接写进程序变量；且“删除 d=t2”严格依赖题目“假设只有 c 出口活跃”前提（真实循环中 d 在 B8 仍被引用）。'
    },
    {
      tag: '卷面原题排版勘误',
      text: '填空题共 6 题（第 2 题 4 空按 2 空计，合计 10/11 空）；综合题标题误印为“三、综合题（5 小题，共 60 分）”，实际为 3 道大题 18+20+22 = 60 分；URL 文法 letgit_ 为 legit_ 笔误。'
    }
  ];

  const OBJECTIVE_ITEMS = [
    // 填空 6 题
    { kind: 'fill', no: '填 1', stem: '词法分析的任务是从 ____ 中识别出一个个 ____。', ans: '源程序；单词符号（Token）', tip: '第 1/4 章基础：输入字符流，输出单词符号二元组 (种别码, 属性值)。' },
    { kind: 'fill', no: '填 2', stem: '高级语言源程序的翻译有 ____ 和 ____ 两种方式，对应 ____ 型语言和 ____ 型语言。（四空按两空计）', ans: '编译；解释；编译；解释', tip: '编译生成目标程序后运行；解释边翻译边执行（如 Java/Python 结合两种方式）。', qid: 'q-ch01-024' },
    { kind: 'fill', no: '填 3', stem: '需要考虑移进-归约冲突的语法分析方法有 ____、____（至少两种）。', ans: 'SLR(1)、LR(1)（或 LR(0)、LALR(1)）', tip: '自底向上移进-归约族都可能遇到冲突；避免只写“LR”和“LALR”造成包含歧义。', warn: true },
    { kind: 'fill', no: '填 4', stem: '文法能用有穷多规则描述无穷语言，是因为存在 ____ 定义的规则。', ans: '递归', tip: '如 A → aA | ε 或 E → E+T | T，允许推导无限展开。' },
    { kind: 'fill', no: '填 5', stem: '运行时存储分配策略包括 ____ 策略和 ____ 分配策略；C++ 采用 ____ 策略。', ans: '静态；动态；静态与动态（静态 + 栈式 + 堆式）', tip: '动态分栈式（过程调用/局部变量）与堆式（new/delete），手写漏掉堆式易扣分。', warn: true, qid: 'q-ch08-001' },
    { kind: 'fill', no: '填 6', stem: '文法 G 的预测分析表 M 不含多重定义条目，则 G 是 ____ 文法。', ans: 'LL(1)', tip: '等价充要条件：同左部各产生式 SELECT 集两两不相交。' },
    // 选择 9 题（第 4 题 2 空）
    { kind: 'choice', no: '选 1', stem: '正则表达式 (a|b)(a|b|0|1)* 对应的文法为（ ）。', ans: 'C：S→aA|bA，A→aA|bA|0A|1A|ε', tip: '排错：A 漏了 aA|bA；B 缺 ε 无法终止；D 的 S→A 允许 ε 与数字开头。' },
    { kind: 'choice', no: '选 2', stem: '两有穷自动机 M 与 M\' 满足 L(M) = L(M\')，则 M 与 M\'（ ）。', ans: 'A：等价', tip: '等价只看识别的语言集合相同，与状态数是否相等无关（如 NFA 与最简 DFA）。', qid: 'q-ch03-002' },
    { kind: 'choice', no: '选 3', stem: '编译过程中，语法分析器的任务是（ ）。①单词构成 ②单词串→语句 ③语句→程序 ④程序结构', ans: 'B：②③④', tip: '①“分析单词怎样构成”属于词法分析器任务，排除含 ① 的选项。', qid: 'q-ch01-020' },
    { kind: 'choice', no: '选 4', stem: '经典表达式文法 G[E]（E→TE\', E\'→+TE\'|ε, T→FT\', T\'→*FT\'|ε, F→(E)|id）：FIRST(T\') 与 FOLLOW(F) 分别为（ ）、（ ）。', ans: 'B：{*, ε}；C：{*, +, ), $}', tip: 'T\' 可空，故 FOLLOW(F) 先拿 * 再继承 FOLLOW(T) = {+, ), $}。', route: '#first-follow-lab' },
    { kind: 'choice', no: '选 5', stem: '编译程序中安排中间代码生成的目的是（ ）。', ans: 'B：利于目标代码优化和编译程序的移植', tip: '前后端解耦：m 种源语言 × n 种目标机，只需 m 个前端 + n 个后端。' },
    { kind: 'choice', no: '选 6', stem: '关于存储分配说法正确的是（ ）。', ans: 'D：两临时变量作用域不相交，可分配在同一单元', tip: '排错：A FORTRAN77 为静态分配；B C 含静态+栈+堆；C 把动态误说成编译阶段静态分配。', qid: 'q-ch08-003' },
    { kind: 'choice', no: '选 7', stem: 'S→(L){S.num=L.num+1}, S→a{S.num=0}, L→L₁,S{sum}, L→S{copy}，输入 (a,(a)) 输出为（ ）。', ans: 'A：2', tip: '语义本质是统计括号对数：(a,(a)) 含 2 对括号 → 输出 2。可直接看动画。', qid: 'q-ch06-005', sddQ: 'q-ch06-032' },
    { kind: 'choice', no: '选 8', stem: '优化可生成（ ）的目标代码。', ans: 'D：运行时间短且占用存储空间小', tip: '时间与空间效率兼顾，且必须保持等价变换（不改变程序语义）。', qid: 'q-ch09-002' },
    { kind: 'choice', no: '选 9', stem: '数据流分析的主要应用不包括（ ）。', ans: 'B：自然循环分析', tip: '自然循环靠控制流分析（支配节点 + 回边）；三大经典数据流是到达定值、可用表达式、活跃变量。', qid: 'q-ch09-010' },
    // 判断 10 题
    { kind: 'tf', no: '判 1', stem: '代码生成器的设计要着重考虑目标代码的质量问题。', ans: '√（正确）', tip: '衡量指标：指令数、运行速度、寄存器利用率与内存占用。', qid: 'q-ch09-025' },
    { kind: 'tf', no: '判 2', stem: '优化工作只能在中间代码这一层次上进行。', ans: '×（错误）', tip: '源程序、中间代码（机器无关）、目标代码（机器相关，如窥孔优化）均可优化。', qid: 'q-ch09-009' },
    { kind: 'tf', no: '判 3', stem: '四元式（三地址代码）之间的联系是通过临时变量实现的。', ans: '√（正确）', tip: '对比：三元式靠指令序号位置 (i) 联系，移动代码不便；四元式靠临时变量名，便于优化。', qid: 'q-ch07-023' },
    { kind: 'tf', no: '判 4', stem: '在分支和循环语句中会用到条件式，用作条件式的通常是布尔表达式。', ans: '√（正确）', tip: '如 if B then S1 else S2、while B do S。', qid: 'q-ch07-018' },
    { kind: 'tf', no: '判 5', stem: '控制流语句的翻译中，布尔表达式 B 被翻译成由跳转指令构成的跳转代码。', ans: '√（正确）', tip: '短路求值用 truelist / falselist 控制跳转，不一定要算出 0/1 数值。', qid: 'q-ch07-019' },
    { kind: 'tf', no: '判 6', stem: '如果一个 S-SDD 的基本文法可使用 LR 分析技术，其 SDT 可在 LR 语法分析过程中实现。', ans: '√（正确）', tip: '在 LR 分析栈旁同步维护语义栈，归约时按产生式语义规则计算综合属性。' },
    { kind: 'tf', no: '判 7', stem: '文法的四元组中，核心是终结符集合和非终结符集合。', ans: '×（错误）', tip: '四元组 G=(V_T, V_N, P, S) 的核心是产生式集合 P（定义语言构造规则）。' },
    { kind: 'tf', no: '判 8', stem: '若文法 G 的 LR(1) 分析表中含有多重定义的条目，则称它是 LR(1) 文法。', ans: '×（错误）', tip: '必须不含任何多重定义（冲突）条目才是 LR(1) 文法。' },
    { kind: 'tf', no: '判 9', stem: '设计数组引用的 SDT 的关键问题是如何将地址计算公式和数组引用的文法关联起来。', ans: '√（正确）', tip: '教材原话：通过数组文法与语义动作递推计算变址偏移地址。', qid: 'q-ch07-013' },
    { kind: 'tf', no: '判 10', stem: '对任意 CFG 不存在算法判定无二义性，但能给出一组充分条件。', ans: '√（正确）', tip: '二义性不可判定；LL(1)/LR(0)/SLR(1)/LR(1)/LALR(1) 都是无二义性的充分非必要条件。' }
  ];

  // Q3 Data: TAC + Leaders + DAG steps + Target code steps
  const Q3_TAC = [
    { ln: 1, code: 'if a < b goto 3', blk: 'B1', leader: 'R1 首句 · R2(9,11跳入)', src: 'while a<b', target: 3, role: '外循环条件1（真→判 c>d）' },
    { ln: 2, code: 'goto 17', blk: 'B2', leader: 'R3 紧跟跳转后', src: 'while a<b', target: 17, role: 'a<b 为假，短路跳出外循环' },
    { ln: 3, code: 'if c > d goto 5', blk: 'B3', leader: 'R2(1跳入) · R3', src: 'and c>d', target: 5, role: '外循环条件2（真→进 if）' },
    { ln: 4, code: 'goto 17', blk: 'B4', leader: 'R3 紧跟跳转后', src: 'and c>d', target: 17, role: 'c>d 为假，跳出外循环' },
    { ln: 5, code: 'if a = 1 goto 7', blk: 'B5', leader: 'R2(3跳入) · R3', src: 'if a=1', target: 7, role: '分支条件（真→then 块）' },
    { ln: 6, code: 'goto 10', blk: 'B6', leader: 'R3 紧跟跳转后', src: 'else', target: 10, role: 'a≠1，跳入 else 内循环' },
    { ln: 7, code: 't1 = c + 1', blk: 'B7', leader: 'R2(5跳入) · R3', src: 'then c=c+1', target: null, role: 'then 分支计算' },
    { ln: 8, code: 'c = t1', blk: 'B7', leader: '', src: 'then c=c+1', target: null, role: '写回 c' },
    { ln: 9, code: 'goto 1', blk: 'B7', leader: '', src: 'then c=c+1', target: 1, role: '跳过 else，回外循环首部 1' },
    { ln: 10, code: 'if a <= d goto 12', blk: 'B8', leader: 'R2(6,16跳入) · R3', src: 'while a<=d', target: 12, role: '内循环条件（真→进循环体）' },
    { ln: 11, code: 'goto 1', blk: 'B9', leader: 'R3 紧跟跳转后', src: 'while a<=d', target: 1, role: '内循环结束即 else 结束→回 1' },
    { ln: 12, code: 't2 = d * 2', blk: 'B10', leader: 'R2(10跳入) · R3', src: 'd=d*2', target: null, role: '内循环体（DAG 重点块）' },
    { ln: 13, code: 'd = t2', blk: 'B10', leader: '', src: 'd=d*2', target: null, role: '更新 d' },
    { ln: 14, code: 't3 = c - d', blk: 'B10', leader: '', src: 'c=c-d', target: null, role: '引用新 d 与入口 c' },
    { ln: 15, code: 'c = t3', blk: 'B10', leader: '', src: 'c=c-d', target: null, role: '更新 c' },
    { ln: 16, code: 'goto 10', blk: 'B10', leader: '', src: 'end while', target: 10, role: '回边：跳回内循环首部 10' },
    { ln: 17, code: '(EXIT / 后续语句)', blk: 'EXIT', leader: 'R2(2,4跳入) · R3', src: 'exit', target: null, role: '外循环假出口回填目标' }
  ];

  const Q3_DAG_STEPS = [
    {
      title: '初始叶节点（入口初值）',
      stmt: '入口：d₀, c₀, 常量 2',
      showMul: false, showSub: false,
      lblD0: 'd', lblC0: 'c', lblMul: [], lblSub: [], pruned: false,
      why: '扫描 B10 前，变量 d、c 分别绑定到入口初值叶节点 d₀、c₀；常量 2 为叶节点。'
    },
    {
      title: '第 12 句：t2 = d * 2',
      stmt: '12: t2 = d * 2',
      showMul: true, showSub: false,
      lblD0: 'd', lblC0: 'c', lblMul: ['t2'], lblSub: [], pruned: false,
      why: '查找 d 绑定 d₀、常量 2，新建内部节点 (*)，左子 d₀、右子 2，附加标记 t2。'
    },
    {
      title: '第 13 句：d = t2（复制传播）',
      stmt: '13: d = t2',
      showMul: true, showSub: false,
      lblD0: '', lblC0: 'c', lblMul: ['t2', 'd'], lblSub: [], pruned: false,
      why: '不新建节点！直接把变量 d 从叶节点 d₀ 摘除，改挂到 t2 所在的 (*) 节点上。'
    },
    {
      title: '第 14 句：t3 = c - d',
      stmt: '14: t3 = c - d',
      showMul: true, showSub: true,
      lblD0: '', lblC0: 'c', lblMul: ['t2', 'd'], lblSub: ['t3'], pruned: false,
      why: 'c 仍在 c₀，d 已指向 (*)，新建内部节点 (-)，左子 c₀、右子 (*)，附加标记 t3。'
    },
    {
      title: '第 15 句：c = t3（复制传播）',
      stmt: '15: c = t3',
      showMul: true, showSub: true,
      lblD0: '', lblC0: '', lblMul: ['t2', 'd'], lblSub: ['t3', 'c'], pruned: false,
      why: '将 c 从 c₀ 摘除，改挂到 (-) 节点。此时 (*) 挂 [t2, d]，(-) 挂 [t3, c]。'
    },
    {
      title: '出口活跃裁剪（仅 c 活跃）与重组',
      stmt: '重组：t2 = d * 2;  c = c - t2;  goto 10',
      showMul: true, showSub: true,
      lblD0: '', lblC0: '', lblMul: ['t2', '~d'], lblSub: ['~t3', 'c'], pruned: true,
      why: '题设仅 c 出口活跃：(-) 保留主名 c（删死临时 t3）；(*) 非出口活跃，仅需为 (-) 提供中间值，保留 1 个名字 t2（删死赋值 d = t2）。4 条赋值压为 2 条！'
    }
  ];

  const Q3_ASM_STEPS = [
    { ir: 'x = a[m]', asm: 'LD  R1, m', reg: 'R1: m', addr: 'm: m, R1', note: '取下标 m 装入变址寄存器 R1（三地址码中 m 默认为偏移量）。' },
    { ir: 'x = a[m]', asm: 'LD  R2, a(R1)', reg: 'R1: m | R2: x', addr: 'x: R2', note: '变址寻址读入 a[m] 到 R2，此时 x 最新值在 R2。' },
    { ir: 'y = b[n]', asm: 'LD  R3, n', reg: 'R1: m | R2: x | R3: n', addr: 'n: n, R3', note: '取下标 n 装入变址寄存器 R3。' },
    { ir: 'y = b[n]', asm: 'LD  R4, b(R3)', reg: 'R1: m | R2: x | R3: n | R4: y', addr: 'y: R4', note: '变址寻址读入 b[n] 到 R4，两元素均已读出，后续交换不怕别名覆盖。' },
    { ir: 'a[m] = y', asm: 'ST  a(R1), R4', reg: 'R1: m | R2: x | R3: n | R4: y', addr: 'a[m]: 内存已更新', note: '约定 ST dst, src：将 R4 中的 y 写入 a[m]。' },
    { ir: 'b[n] = x', asm: 'ST  b(R3), R2', reg: 'R1: m | R2: x | R3: n | R4: y', addr: 'b[n]: 内存已更新', note: '将 R2 中的 x 写入 b[n]（即使 a==b 且 m==n 也安全）。' },
    { ir: '块出口写回', asm: 'ST  x, R2', reg: 'R1..R4 释放前', addr: 'x: x, R2', note: '非临时变量默认块出口活跃，把 x 写回内存（若 x 不活跃可省）。', optional: true },
    { ir: '块出口写回', asm: 'ST  y, R4', reg: '出口全部释放', addr: 'y: y, R4', note: '非临时变量默认块出口活跃，把 y 写回内存（若 y 不活跃可省）。', optional: true }
  ];

  // ---------------------------------------------------------------------------
  // 3. SVG Renderers (100% offline, theme-token driven)
  // ---------------------------------------------------------------------------

  function renderUrlNfaSvg() {
    const xs = [0, 56, 130, 194, 310, 414, 482, 548, 622, 686, 802, 910];
    const y = 108;
    const circles = xs.slice(1).map((x, idx) => {
      const n = idx + 1;
      const isAcc = n === 11;
      const isKey = n === 2 || n === 5 || n === 8 || n === 11;
      const stroke = isAcc ? 'var(--emerald)' : isKey ? 'var(--amber)' : 'var(--primary)';
      const fill = isAcc ? 'var(--emerald-soft)' : 'var(--bg-surface)';
      return `
        <g>
          ${isAcc ? `<circle cx="${x}" cy="${y}" r="19" fill="none" stroke="${stroke}" stroke-width="1.6"/>` : ''}
          <circle cx="${x}" cy="${y}" r="14.5" fill="${fill}" stroke="${stroke}" stroke-width="1.7"/>
          <text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--text-primary)">${n}</text>
        </g>`;
    }).join('');
    const straight = [
      [1, 2, 'A,B'], [2, 3, 'ε'], [3, 4, 'A,B,0,1,_'], [4, 5, 'A,B,0,1'], [5, 6, '.'],
      [6, 7, 'ε'], [7, 8, 'A,B'], [8, 9, 'ε'], [9, 10, 'A,B,0,1,_'], [10, 11, 'A,B,0,1']
    ].map(([a, b, lbl]) => {
      const x1 = xs[a] + 15;
      const x2 = xs[b] - (b === 11 ? 20 : 16);
      const mx = (x1 + x2) / 2;
      return `
        <line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="var(--text-secondary)" stroke-width="1.4" marker-end="url(#epfArr)"/>
        <text x="${mx}" y="${y - 6}" text-anchor="middle" font-size="10.5" font-family="var(--font-mono)" fill="var(--text-primary)">${esc(lbl)}</text>`;
    }).join('');

    return `
      <svg class="epf-svg epf-svg--wide" viewBox="0 0 960 206" role="img" aria-label="11状态URL NFA状态转换图">
        <defs>
          <marker id="epfArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--text-secondary)"/>
          </marker>
          <marker id="epfArrAmb" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--amber)"/>
          </marker>
        </defs>
        <line x1="12" y1="${y}" x2="39" y2="${y}" stroke="var(--primary)" stroke-width="1.8" marker-end="url(#epfArr)"/>
        <text x="24" y="${y - 8}" text-anchor="middle" font-size="10" fill="var(--primary)" font-weight="600">开始</text>
        ${straight}
        <!-- Top epsilon skips -->
        <path d="M 58 93 C 96 14, 444 14, 480 93" fill="none" stroke="var(--text-muted)" stroke-width="1.25" stroke-dasharray="4 3" marker-end="url(#epfArr)"/>
        <text x="269" y="25" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">ε（跳过前导段）</text>
        <path d="M 134 93 C 170 40, 376 40, 410 93" fill="none" stroke="var(--amber)" stroke-width="1.7" marker-end="url(#epfArrAmb)"/>
        <text x="272" y="50" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--amber)">ε（2→5 关键！）</text>
        <path d="M 199 95 Q 252 67 305 95" fill="none" stroke="var(--text-muted)" stroke-width="1.2" stroke-dasharray="3 3" marker-end="url(#epfArr)"/>
        <text x="252" y="77" text-anchor="middle" font-size="10" fill="var(--text-muted)">ε</text>

        <path d="M 626 93 C 664 38, 868 38, 902 89" fill="none" stroke="var(--amber)" stroke-width="1.7" marker-end="url(#epfArrAmb)"/>
        <text x="764" y="48" text-anchor="middle" font-size="10.5" font-weight="600" fill="var(--amber)">ε（8→11 关键！）</text>
        <path d="M 691 95 Q 744 67 797 95" fill="none" stroke="var(--text-muted)" stroke-width="1.2" stroke-dasharray="3 3" marker-end="url(#epfArr)"/>
        <text x="744" y="77" text-anchor="middle" font-size="10" fill="var(--text-muted)">ε</text>

        <!-- Bottom epsilon loops -->
        <path d="M 305 121 Q 252 148 199 121" fill="none" stroke="var(--text-muted)" stroke-width="1.2" stroke-dasharray="3 3" marker-end="url(#epfArr)"/>
        <text x="252" y="146" text-anchor="middle" font-size="10" fill="var(--text-muted)">ε</text>
        <path d="M 409 123 C 374 168, 226 168, 196 124" fill="none" stroke="var(--text-muted)" stroke-width="1.2" stroke-dasharray="4 3" marker-end="url(#epfArr)"/>
        <text x="303" y="167" text-anchor="middle" font-size="10" fill="var(--text-muted)">ε</text>
        <path d="M 479 123 C 436 196, 98 196, 59 124" fill="none" stroke="var(--text-muted)" stroke-width="1.25" stroke-dasharray="4 3" marker-end="url(#epfArr)"/>
        <text x="269" y="191" text-anchor="middle" font-size="10" fill="var(--text-muted)">ε（重复 label.）</text>

        <path d="M 797 121 Q 744 148 691 121" fill="none" stroke="var(--text-muted)" stroke-width="1.2" stroke-dasharray="3 3" marker-end="url(#epfArr)"/>
        <text x="744" y="146" text-anchor="middle" font-size="10" fill="var(--text-muted)">ε</text>
        <path d="M 902 127 C 864 172, 720 172, 688 124" fill="none" stroke="var(--text-muted)" stroke-width="1.2" stroke-dasharray="4 3" marker-end="url(#epfArr)"/>
        <text x="795" y="170" text-anchor="middle" font-size="10" fill="var(--text-muted)">ε</text>

        ${circles}
      </svg>`;
  }

  function renderUrlMinDfaSvg(activeState, activeEdge, status) {
    const edgeColor = (id) => (activeEdge === id ? (status === 'accept' ? 'var(--emerald)' : 'var(--primary)') : 'var(--text-secondary)');
    const edgeMark = (id) => (activeEdge === id ? (status === 'accept' ? 'url(#epfDfaArrOk)' : 'url(#epfDfaArrPri)') : 'url(#epfDfaArr)');
    const edgeW = (id) => (activeEdge === id ? '2.6' : '1.5');
    const stFill = (id) => {
      if (activeState !== id) return id === '2' ? 'var(--emerald-soft)' : 'var(--bg-surface)';
      if (status === 'accept') return 'var(--emerald)';
      if (status === 'reject') return 'var(--danger-soft)';
      return 'var(--primary)';
    };
    const stInk = (id) => (activeState === id && status !== 'reject' ? 'var(--primary-on)' : 'var(--text-primary)');
    const stStroke = (id) => {
      if (activeState === id && status === 'reject') return 'var(--danger)';
      if (id === '2') return 'var(--emerald)';
      return activeState === id ? 'var(--primary)' : 'var(--border-strong)';
    };
    return `
      <svg class="epf-svg" viewBox="0 0 580 186" role="img" aria-label="最小化3状态URL DFA图">
        <defs>
          <marker id="epfDfaArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--text-secondary)"/>
          </marker>
          <marker id="epfDfaArrPri" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--primary)"/>
          </marker>
          <marker id="epfDfaArrOk" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--emerald)"/>
          </marker>
        </defs>
        <line x1="28" y1="102" x2="84" y2="102" stroke="var(--primary)" stroke-width="2" marker-end="url(#epfDfaArrPri)"/>
        <text x="52" y="92" text-anchor="middle" font-size="11" font-weight="600" fill="var(--primary)">开始</text>

        <!-- 1 -> 2 (A,B) -->
        <path d="M 134 90 Q 202 52 264 88" fill="none" stroke="${edgeColor('1-2')}" stroke-width="${edgeW('1-2')}" marker-end="${edgeMark('1-2')}"/>
        <text x="200" y="64" text-anchor="middle" font-size="12" font-family="var(--font-mono)" font-weight="600" fill="${edgeColor('1-2')}">A, B</text>

        <!-- 2 -> 1 (.) -->
        <path d="M 264 116 Q 202 152 134 114" fill="none" stroke="${edgeColor('2-1')}" stroke-width="${edgeW('2-1')}" marker-end="${edgeMark('2-1')}"/>
        <text x="200" y="148" text-anchor="middle" font-size="13" font-family="var(--font-mono)" font-weight="700" fill="${edgeColor('2-1')}">.</text>

        <!-- 2 -> 2 (A,B,0,1) -->
        <path d="M 276 76 C 258 22, 326 22, 308 76" fill="none" stroke="${edgeColor('2-2')}" stroke-width="${edgeW('2-2')}" marker-end="${edgeMark('2-2')}"/>
        <text x="292" y="29" text-anchor="middle" font-size="11.5" font-family="var(--font-mono)" font-weight="600" fill="${edgeColor('2-2')}">A, B, 0, 1</text>

        <!-- 2 -> 4 (_) -->
        <path d="M 320 90 Q 384 52 448 90" fill="none" stroke="${edgeColor('2-4')}" stroke-width="${edgeW('2-4')}" marker-end="${edgeMark('2-4')}"/>
        <text x="384" y="64" text-anchor="middle" font-size="13" font-family="var(--font-mono)" font-weight="700" fill="${edgeColor('2-4')}">_</text>

        <!-- 4 -> 2 (A,B,0,1) -->
        <path d="M 448 114 Q 384 152 320 116" fill="none" stroke="${edgeColor('4-2')}" stroke-width="${edgeW('4-2')}" marker-end="${edgeMark('4-2')}"/>
        <text x="384" y="148" text-anchor="middle" font-size="11.5" font-family="var(--font-mono)" font-weight="600" fill="${edgeColor('4-2')}">A, B, 0, 1</text>

        <!-- 4 -> 4 (_) -->
        <path d="M 458 80 C 440 28, 504 28, 486 80" fill="none" stroke="${edgeColor('4-4')}" stroke-width="${edgeW('4-4')}" marker-end="${edgeMark('4-4')}"/>
        <text x="472" y="34" text-anchor="middle" font-size="13" font-family="var(--font-mono)" font-weight="700" fill="${edgeColor('4-4')}">_</text>

        <!-- States -->
        <g>
          <circle cx="112" cy="102" r="24" fill="${stFill('1')}" stroke="${stStroke('1')}" stroke-width="2"/>
          <text x="112" y="106" text-anchor="middle" font-size="15" font-weight="700" fill="${stInk('1')}">1</text>
          <text x="112" y="172" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">段首（待 A/B）</text>
        </g>
        <g>
          <circle cx="292" cy="102" r="29" fill="none" stroke="${stStroke('2')}" stroke-width="1.8"/>
          <circle cx="292" cy="102" r="23" fill="${stFill('2')}" stroke="${stStroke('2')}" stroke-width="2"/>
          <text x="292" y="106" text-anchor="middle" font-size="15" font-weight="700" fill="${stInk('2')}">2</text>
          <text x="292" y="172" text-anchor="middle" font-size="10.5" fill="var(--emerald-ink)">终态 {D2, D3}</text>
        </g>
        <g>
          <circle cx="472" cy="102" r="24" fill="${stFill('4')}" stroke="${stStroke('4')}" stroke-width="2"/>
          <text x="472" y="106" text-anchor="middle" font-size="15" font-weight="700" fill="${stInk('4')}">4</text>
          <text x="472" y="172" text-anchor="middle" font-size="10.5" fill="var(--text-muted)">刚读 _（非终态）</text>
        </g>
      </svg>`;
  }

  function renderCfgSvg() {
    const box = (x, y, w, h, id, lines, cls) => {
      const fill = cls === 'exit' ? 'var(--emerald-soft)' : cls === 'hot' ? 'var(--amber-soft)' : cls === 'hdr' ? 'var(--primary-soft)' : 'var(--bg-surface)';
      const stroke = cls === 'exit' ? 'var(--emerald)' : cls === 'hot' ? 'var(--amber)' : cls === 'hdr' ? 'var(--primary)' : 'var(--border-strong)';
      const txt = lines.map((l, i) => `<text x="${x + w / 2}" y="${y + 27 + i * 13}" text-anchor="middle" font-size="10" font-family="var(--font-mono)" fill="var(--text-primary)">${esc(l)}</text>`).join('');
      return `
        <g>
          <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>
          <text x="${x + 7}" y="${y + 13}" font-size="10" font-weight="700" fill="${stroke === 'var(--border-strong)' ? 'var(--primary)' : stroke}">${esc(id)}</text>
          ${txt}
        </g>`;
    };
    return `
      <svg class="epf-svg epf-svg--wide" viewBox="0 0 680 412" role="img" aria-label="综合题3程序流图 B1 到 B10 与 EXIT">
        <defs>
          <marker id="cfgArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--text-secondary)"/>
          </marker>
          <marker id="cfgBack" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--amber)"/>
          </marker>
        </defs>
        <!-- Forward edges -->
        <path d="M 260 56 L 130 88" fill="none" stroke="var(--text-secondary)" stroke-width="1.4" marker-end="url(#cfgArr)"/>
        <text x="182" y="68" font-size="9.5" fill="var(--text-muted)">F</text>
        <path d="M 332 56 L 395 88" fill="none" stroke="var(--text-secondary)" stroke-width="1.4" marker-end="url(#cfgArr)"/>
        <text x="372" y="68" font-size="9.5" fill="var(--emerald-ink)">T</text>

        <path d="M 118 128 L 118 242" fill="none" stroke="var(--text-secondary)" stroke-width="1.4" marker-end="url(#cfgArr)"/>
        <path d="M 366 128 L 260 162" fill="none" stroke="var(--text-secondary)" stroke-width="1.4" marker-end="url(#cfgArr)"/>
        <text x="302" y="142" font-size="9.5" fill="var(--text-muted)">F</text>
        <path d="M 426 128 L 444 162" fill="none" stroke="var(--text-secondary)" stroke-width="1.4" marker-end="url(#cfgArr)"/>
        <text x="444" y="147" font-size="9.5" fill="var(--emerald-ink)">T</text>

        <path d="M 228 202 L 154 242" fill="none" stroke="var(--text-secondary)" stroke-width="1.4" marker-end="url(#cfgArr)"/>
        <path d="M 416 202 L 372 242" fill="none" stroke="var(--text-secondary)" stroke-width="1.4" marker-end="url(#cfgArr)"/>
        <text x="383" y="220" font-size="9.5" fill="var(--text-muted)">F</text>
        <path d="M 480 202 L 542 238" fill="none" stroke="var(--text-secondary)" stroke-width="1.4" marker-end="url(#cfgArr)"/>
        <text x="520" y="216" font-size="9.5" fill="var(--emerald-ink)">T</text>

        <path d="M 358 282 L 358 318" fill="none" stroke="var(--text-secondary)" stroke-width="1.4" marker-end="url(#cfgArr)"/>
        <path d="M 294 342 L 246 342" fill="none" stroke="var(--text-secondary)" stroke-width="1.4" marker-end="url(#cfgArr)"/>
        <text x="270" y="335" text-anchor="middle" font-size="9.5" fill="var(--text-muted)">F</text>
        <path d="M 424 342 L 468 342" fill="none" stroke="var(--text-secondary)" stroke-width="1.4" marker-end="url(#cfgArr)"/>
        <text x="446" y="335" text-anchor="middle" font-size="9.5" fill="var(--emerald-ink)">T</text>

        <!-- Back edges (amber dashed) -->
        <path d="M 622 266 L 656 266 L 656 36 L 372 36" fill="none" stroke="var(--amber)" stroke-width="1.6" stroke-dasharray="5 3" marker-end="url(#cfgBack)"/>
        <text x="649" y="152" text-anchor="end" font-size="9.5" font-weight="600" fill="var(--amber)">回边 B7→B1</text>

        <path d="M 148 342 L 28 342 L 28 36 L 230 36" fill="none" stroke="var(--amber)" stroke-width="1.6" stroke-dasharray="5 3" marker-end="url(#cfgBack)"/>
        <text x="35" y="196" font-size="9.5" font-weight="600" fill="var(--amber)">回边 B9→B1</text>

        <path d="M 544 378 Q 450 404 358 364" fill="none" stroke="var(--amber)" stroke-width="1.7" stroke-dasharray="5 3" marker-end="url(#cfgBack)"/>
        <text x="456" y="399" text-anchor="middle" font-size="9.5" font-weight="600" fill="var(--amber)">回边 B10→B8（内循环 {B8, B10}）</text>

        <!-- Blocks -->
        ${box(232, 16, 138, 40, 'B1（外循环头）', ['1: if a<b goto 3'], 'hdr')}
        ${box(68, 88, 100, 40, 'B2', ['2: goto 17'], '')}
        ${box(330, 88, 132, 40, 'B3', ['3: if c>d goto 5'], '')}
        ${box(194, 162, 100, 40, 'B4', ['4: goto 17'], '')}
        ${box(384, 162, 132, 40, 'B5', ['5: if a=1 goto 7'], '')}
        ${box(68, 244, 104, 40, 'EXIT (B11)', ['17: 后续语句'], 'exit')}
        ${box(306, 244, 104, 38, 'B6', ['6: goto 10'], '')}
        ${box(502, 238, 120, 56, 'B7', ['7: t1=c+1', '8: c=t1', '9: goto 1'], '')}
        ${box(148, 322, 96, 40, 'B9', ['11: goto 1'], '')}
        ${box(294, 320, 130, 42, 'B8（内循环头）', ['10: if a<=d goto 12'], 'hdr')}
        ${box(470, 310, 150, 68, 'B10（DAG 题块）', ['12: t2=d*2  13: d=t2', '14: t3=c-d  15: c=t3', '16: goto 10'], 'hot')}
      </svg>`;
  }

  function renderDagSvg(step) {
    const labelChips = (x, y, items) => items.map((it, idx) => {
      const dead = it.startsWith('~');
      const txt = dead ? it.slice(1) : it;
      const cx = x + idx * 34;
      return `
        <g>
          <rect x="${cx}" y="${y - 10}" width="28" height="20" rx="4"
            fill="${dead ? 'var(--danger-soft)' : 'var(--emerald-soft)'}"
            stroke="${dead ? 'var(--danger)' : 'var(--emerald)'}" stroke-width="1.2"/>
          <text x="${cx + 14}" y="${y + 4}" text-anchor="middle" font-size="11" font-family="var(--font-mono)" font-weight="700"
            ${dead ? 'text-decoration="line-through"' : ''}
            fill="${dead ? 'var(--danger)' : 'var(--emerald-ink)'}">${esc(txt)}</text>
        </g>`;
    }).join('');

    return `
      <svg class="epf-svg epf-svg--dag" viewBox="0 0 430 218" role="img" aria-label="基本块B10 DAG构造图">
        <defs>
          <marker id="dagArr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="var(--text-secondary)"/>
          </marker>
        </defs>
        ${step.showSub ? `
          <line x1="158" y1="58" x2="104" y2="96" stroke="var(--text-secondary)" stroke-width="1.6" marker-end="url(#dagArr)"/>
          <line x1="184" y1="58" x2="232" y2="96" stroke="var(--text-secondary)" stroke-width="1.6" marker-end="url(#dagArr)"/>
          <text x="120" y="72" font-size="9.5" fill="var(--text-muted)">左</text>
          <text x="216" y="72" font-size="9.5" fill="var(--text-muted)">右</text>
        ` : ''}
        ${step.showMul ? `
          <line x1="236" y1="126" x2="188" y2="164" stroke="var(--text-secondary)" stroke-width="1.6" marker-end="url(#dagArr)"/>
          <line x1="262" y1="126" x2="310" y2="164" stroke="var(--text-secondary)" stroke-width="1.6" marker-end="url(#dagArr)"/>
          <text x="202" y="140" font-size="9.5" fill="var(--text-muted)">左</text>
          <text x="294" y="140" font-size="9.5" fill="var(--text-muted)">右</text>
        ` : ''}

        <!-- Leaves -->
        <g>
          <circle cx="92" cy="110" r="19" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.7"/>
          <text x="92" y="114" text-anchor="middle" font-size="13" font-family="var(--font-mono)" font-weight="600" fill="var(--text-primary)">c₀</text>
          ${step.lblC0 ? labelChips(40, 110, [step.lblC0]) : ''}
        </g>
        <g>
          <circle cx="176" cy="178" r="19" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.7"/>
          <text x="176" y="182" text-anchor="middle" font-size="13" font-family="var(--font-mono)" font-weight="600" fill="var(--text-primary)">d₀</text>
          ${step.lblD0 ? labelChips(124, 178, [step.lblD0]) : ''}
        </g>
        <g>
          <circle cx="322" cy="178" r="19" fill="var(--bg-surface)" stroke="var(--border-strong)" stroke-width="1.7"/>
          <text x="322" y="182" text-anchor="middle" font-size="13" font-family="var(--font-mono)" font-weight="600" fill="var(--text-primary)">2</text>
        </g>

        ${step.showMul ? `
          <g class="epf-pop">
            <circle cx="249" cy="110" r="20" fill="var(--primary-soft)" stroke="var(--primary)" stroke-width="2"/>
            <text x="249" y="116" text-anchor="middle" font-size="17" font-family="var(--font-mono)" font-weight="700" fill="var(--primary)">*</text>
            ${labelChips(278, 110, step.lblMul)}
          </g>
        ` : ''}
        ${step.showSub ? `
          <g class="epf-pop">
            <circle cx="171" cy="44" r="20" fill="${step.pruned ? 'var(--emerald-soft)' : 'var(--amber-soft)'}" stroke="${step.pruned ? 'var(--emerald)' : 'var(--amber)'}" stroke-width="2"/>
            <text x="171" y="49" text-anchor="middle" font-size="17" font-family="var(--font-mono)" font-weight="700" fill="${step.pruned ? 'var(--emerald-ink)' : 'var(--amber)'}">−</text>
            ${labelChips(200, 44, step.lblSub)}
          </g>
        ` : ''}
      </svg>`;
  }

  // ---------------------------------------------------------------------------
  // 4. Custom Element <exam-paper-focus>
  // ---------------------------------------------------------------------------

  class ExamPaperFocus extends HTMLElement {
    constructor() {
      super();
      this.state = {
        tab: 'overview',
        objFilter: 'all',
        maskAns: false,
        revealed: new Set(),
        q1Stage: 'nfa',
        q1Input: 'A_1.B0',
        q1StepIdx: null,
        q2Expr: '3*5+4',
        q2Frame: 0,
        q2SelState: null,
        q2Speed: 1200,
        q2Playing: false,
        q2Timer: null,
        q2Run: runSlrEval('3*5+4'),
        q2Err: '',
        q3Sub: 'tac',
        q3HoverLn: null,
        q3DagIdx: 5,
        q3AsmIdx: 7,
        q3DeadXY: false
      };
    }

    connectedCallback() {
      this.render();
    }

    disconnectedCallback() {
      this.stopPlay();
    }

    selectTab(tab) {
      const valid = ['overview', 'obj', 'q1', 'q2', 'q3'];
      if (!valid.includes(tab)) return;
      this.stopPlay();
      this.state.tab = tab;
      this.render();
    }

    stopPlay() {
      if (this.state.q2Timer) {
        clearInterval(this.state.q2Timer);
        this.state.q2Timer = null;
      }
      this.state.q2Playing = false;
    }

    startPlay() {
      this.stopPlay();
      const total = this.state.q2Run.frames.length;
      if (this.state.q2Frame >= total - 1) this.state.q2Frame = 0;
      this.state.q2Playing = true;
      this.state.q2Timer = setInterval(() => {
        if (this.state.q2Frame >= this.state.q2Run.frames.length - 1) {
          this.stopPlay();
          this.render();
          return;
        }
        this.state.q2Frame++;
        this.render();
      }, this.state.q2Speed);
      this.render();
    }

    render() {
      const s = this.state;
      const tabs = [
        ['overview', '总览与体检'],
        ['obj', '客观题 · 40分'],
        ['q1', '大题1 · URL自动机 18分'],
        ['q2', '大题2 · SLR求值 20分'],
        ['q3', '大题3 · 后端四连 22分']
      ];
      let body = '';
      if (s.tab === 'overview') body = this.renderOverview();
      else if (s.tab === 'obj') body = this.renderObjective();
      else if (s.tab === 'q1') body = this.renderQ1();
      else if (s.tab === 'q2') body = this.renderQ2();
      else body = this.renderQ3();

      this.innerHTML = `
        <header class="epf-head">
          <div>
            <span class="guide-card__eyebrow">期末真题卷精讲 · 100 分重点模块</span>
            <h2>整卷考点精炼与三道综合大题推演</h2>
            <p>逐题核对手写答案并程序验算：前 40 分支持遮罩自测，后 60 分三大综合题提供交互式图解与逐步动画。</p>
          </div>
          <div class="epf-head__actions">
            <button type="button" class="btn btn--primary btn--sm" data-epf-drill="${esc(ALL_RELATED_QIDS.join(','))}" data-epf-title="本卷关联原题专练">刷本卷关联原题 (${ALL_RELATED_QIDS.length})</button>
          </div>
        </header>

        <div class="epf-scorebar" aria-label="卷面分值构成">
          <button type="button" class="epf-seg epf-seg--obj" style="flex:40" data-epf-tab="obj">客观与填空 40分</button>
          <button type="button" class="epf-seg epf-seg--q1" style="flex:18" data-epf-tab="q1">大题1 18分</button>
          <button type="button" class="epf-seg epf-seg--q2" style="flex:20" data-epf-tab="q2">大题2 20分</button>
          <button type="button" class="epf-seg epf-seg--q3" style="flex:22" data-epf-tab="q3">大题3 22分</button>
        </div>

        <nav class="epf-tabs" role="tablist" aria-label="试卷重点模块标签">
          ${tabs.map(([k, lbl]) => `<button type="button" role="tab" aria-selected="${s.tab === k}" class="epf-tab ${s.tab === k ? 'is-active' : ''}" data-epf-tab="${k}">${esc(lbl)}</button>`).join('')}
        </nav>

        <div class="epf-panel">${body}</div>
      `;
      this.bindEvents();
    }

    renderOverview() {
      const rows = OVERVIEW_ROWS.map((r) => `
        <tr class="${r.hot ? 'is-hot' : ''}">
          <td><button type="button" class="epf-link-btn" data-epf-ch="${r.chId}">${esc(r.ch)}</button></td>
          <td>${esc(r.topic)}</td>
          <td class="mono">${esc(r.where)}</td>
          <td class="mono"><strong>${esc(r.pts)}</strong></td>
          <td>
            <div class="epf-chip-row">
              ${r.qids.map((id) => `<button type="button" class="guide-qchip" data-epf-q="${id}">${esc(id.replace(/^q-/, ''))}</button>`).join('')}
            </div>
          </td>
        </tr>`).join('');

      const warns = PAPER_WARNINGS.map((w) => `
        <div class="epf-warn-item">
          <span class="epf-warn-tag">${esc(w.tag)}</span>
          <p>${esc(w.text)}</p>
        </div>`).join('');

      return `
        <div class="epf-grid-3">
          <button type="button" class="epf-bigcard" data-epf-tab="q1">
            <span class="epf-bigcard__meta">综合题 1 · 18 分 · 第 3 章</span>
            <h3>URL 正规文法 → 最简 DFA</h3>
            <p>11 状态 NFA（关键跳过边 2→5 / 8→11）→ 子集法 4 状态 DFA → 合并 {D2, D3} 得 3 状态最简 DFA，附在线串测验。</p>
          </button>
          <button type="button" class="epf-bigcard" data-epf-tab="q2">
            <span class="epf-bigcard__meta">综合题 2 · 20 分 · 第 5/6 章</span>
            <h3>SLR(1) 自动机 + 3*5+4 求值</h3>
            <p>12 个项目集 I₀–I₁₁、零冲突 SLR(1) 分析表，及 14 步语义栈求值动画（输出 19），支持自定义表达式。</p>
          </button>
          <button type="button" class="epf-bigcard" data-epf-tab="q3">
            <span class="epf-bigcard__meta">综合题 3 · 22 分 · 第 7/8/9 章</span>
            <h3>三地址码 · 流图 · DAG · 目标码</h3>
            <p>17 行短路回填三地址码、10 基本块流图与回边、B10 的 6 步 DAG 裁剪动画、数组交换 8/6 条目标指令。</p>
          </button>
        </div>

        <section class="epf-block">
          <div class="epf-block__head">
            <h3>手写卷面核对与 5 个易失分提醒</h3>
            <span class="meta-label">客观 10 道判断、9 道选择手写全对；以下 5 处务必注意</span>
          </div>
          <div class="epf-warn-list">${warns}</div>
        </section>

        <section class="epf-block">
          <div class="epf-block__head">
            <h3>全卷章节分值分布与关联题库</h3>
            <div class="row-inline">
              <button type="button" class="btn btn--ghost btn--sm" data-epf-route="#first-follow-lab">打开 FIRST/FOLLOW 实验室</button>
              <button type="button" class="btn btn--ghost btn--sm" data-epf-sdd="q-ch06-032">打开 SDD 动画 (选7原题)</button>
            </div>
          </div>
          <div class="epf-scroll">
            <table class="epf-tbl">
              <thead><tr><th>章节</th><th>核心考点</th><th>对应题号</th><th>分值</th><th>题库原题速查</th></tr></thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        </section>
      `;
    }

    renderObjective() {
      const s = this.state;
      const list = OBJECTIVE_ITEMS.filter((it) => s.objFilter === 'all' || it.kind === s.objFilter);
      const counts = {
        all: OBJECTIVE_ITEMS.length,
        fill: OBJECTIVE_ITEMS.filter((x) => x.kind === 'fill').length,
        choice: OBJECTIVE_ITEMS.filter((x) => x.kind === 'choice').length,
        tf: OBJECTIVE_ITEMS.filter((x) => x.kind === 'tf').length
      };
      const rows = list.map((it) => {
        const key = it.no;
        const hidden = s.maskAns && !s.revealed.has(key);
        const extras = [
          it.qid ? `<button type="button" class="guide-qchip" data-epf-q="${it.qid}">${esc(it.qid.replace(/^q-/, ''))}</button>` : '',
          it.sddQ ? `<button type="button" class="guide-qchip is-accent" data-epf-sdd="${it.sddQ}">看动画</button>` : '',
          it.route ? `<button type="button" class="guide-qchip is-accent" data-epf-route="${it.route}">去推导</button>` : ''
        ].filter(Boolean).join('');
        return `
          <article class="epf-obj-row ${it.warn ? 'is-warn' : ''}">
            <div class="epf-obj-row__top">
              <span class="epf-badge epf-badge--${it.kind}">${esc(it.no)}</span>
              <div class="epf-obj-row__stem">${esc(it.stem)}</div>
            </div>
            <div class="epf-obj-row__ans ${hidden ? 'is-masked' : ''}" data-epf-reveal="${esc(key)}">
              ${hidden
                ? '<span class="epf-mask-hint">点击显示标准答案与解析</span>'
                : `<div class="epf-ans-line"><strong>答案：</strong>${esc(it.ans)}</div>
                   <p class="epf-tip-line">${esc(it.tip)}</p>
                   ${extras ? `<div class="epf-chip-row">${extras}</div>` : ''}`}
            </div>
          </article>`;
      }).join('');

      return `
        <div class="epf-toolbar">
          <div class="row-inline">
            ${[['all', `全部 (${counts.all})`], ['fill', `填空 (${counts.fill})`], ['choice', `选择 (${counts.choice})`], ['tf', `判断 (${counts.tf})`]].map(([k, l]) =>
              `<button type="button" class="epf-pill ${s.objFilter === k ? 'is-active' : ''}" data-obj-filter="${k}">${l}</button>`
            ).join('')}
          </div>
          <button type="button" class="btn ${s.maskAns ? 'btn--primary' : 'btn--secondary'} btn--sm" data-toggle-mask>
            ${s.maskAns ? '显示全部答案' : '遮罩答案自测'}
          </button>
        </div>
        <div class="epf-obj-list">${rows}</div>
      `;
    }

    renderQ1() {
      const s = this.state;
      const stages = [
        ['intuition', '1. 拆解语言直觉'],
        ['nfa', '2. 11 状态 NFA'],
        ['dfa', '3. 子集法确定化'],
        ['min', '4. 分割法最小化 + 串测验']
      ];
      const res = testUrlString(s.q1Input);
      const stepIdx = s.q1StepIdx === null ? res.steps.length : Math.min(s.q1StepIdx, res.steps.length);
      let activeSt = '1';
      let activeEdge = '';
      let stStatus = 'mid';
      if (stepIdx > 0 && res.steps[stepIdx - 1]) {
        const last = res.steps[stepIdx - 1];
        if (last.to) {
          activeSt = last.to;
          activeEdge = `${last.from}-${last.to}`;
        } else {
          activeSt = last.from;
          stStatus = 'reject';
        }
      }
      if (stepIdx === res.steps.length && res.input) {
        stStatus = res.accepted ? 'accept' : 'reject';
      }

      let stageHtml = '';
      if (s.q1Stage === 'intuition') {
        stageHtml = `
          <div class="epf-callout">
            <strong>题目给定正规式：</strong>
            <code class="epf-code-inline">((A|B)((A|B|0|1|_)*(A|B|0|1))*.)*(A|B)((A|B|0|1|_)*(A|B|0|1))*</code>
          </div>
          <div class="epf-steps-grid">
            <div class="epf-mini">
              <h4>① 看懂内层 ((L|D|_)*(L|D))*</h4>
              <p>令 L={A,B}、D={0,1}。每一小块都以 L|D 结尾，重复 0 次得 ε。等价于“空串，或任意以字母/数字结尾的 {L,D,_} 串”。</p>
            </div>
            <div class="epf-mini">
              <h4>② 看懂单段 label</h4>
              <p>label = L ((L|D|_)*(L|D))* ：必须以<strong>字母 A/B 开头</strong>，以<strong>字母或数字结尾</strong>，下划线 _ 只能夹在中间（允许连续如 A__B）。</p>
            </div>
            <div class="epf-mini">
              <h4>③ 看懂整串 URL</h4>
              <p>&lt;URL&gt; = (label .)* label ：至少 1 个 label，段与段之间用单个点号 . 分隔；不能以 . 开头、结尾或出现 ..。</p>
            </div>
            <div class="epf-mini">
              <h4>④ 预判最简状态数</h4>
              <p>只需 3 个有效状态：<strong>1</strong> 等段首字母、<strong>2</strong> 合法结尾（终态）、<strong>4</strong> 刚读 _ 待补字母/数字（加死态共 4 个）。</p>
            </div>
          </div>`;
      } else if (s.q1Stage === 'nfa') {
        stageHtml = `
          <p class="epf-lead">对应题库原题 <strong>q-ch03-012</strong>（教材图 2-43）的 11 状态 NFA：前半 1–6 识别 <code>(label.)*</code>，后半 7–11 识别末尾 <code>label</code>，终态为 11。</p>
          <div class="epf-canvas">${renderUrlNfaSvg()}</div>
          <div class="epf-warn-item">
            <span class="epf-warn-tag">高频失分点（已用 21845 个串程序验证）</span>
            <p>橙色跳过边必须是 <strong>2→5</strong> 与 <strong>8→11</strong>！若误画成 3→5 与 9→11，读入 <code>A_</code> 到达 4 后会沿 <code>4→3→5</code>（及 <code>10→9→11</code>）空转移到终态 11，错误接受非法串 <code>A_</code>。</p>
          </div>`;
      } else if (s.q1Stage === 'dfa') {
        stageHtml = `
          <p class="epf-lead">从初态 ε-closure({1}) = {1, 6, 7} 出发，按字母表 {A, B, 0, 1, _, .} 逐行求 <code>ε-closure(move(T, a))</code>，共生成 4 个 DFA 状态：</p>
          <div class="epf-scroll">
            <table class="epf-tbl mono">
              <thead>
                <tr><th>DFA 状态</th><th>NFA 状态子集</th><th>终态？</th><th>A, B（字母）</th><th>0, 1（数字）</th><th>_（下划线）</th><th>.（点号）</th></tr>
              </thead>
              <tbody>
                <tr><td><strong>D1（初态）</strong></td><td>{1, 6, 7}</td><td>否</td><td>D2: {2,3,4,5,8,9,10,11}</td><td>∅</td><td>∅</td><td>∅</td></tr>
                <tr class="is-ok"><td><strong>D2</strong></td><td>{2, 3, 4, 5, 8, 9, 10, 11}</td><td>是（含 11）</td><td>D3: {3,4,5,9,10,11}</td><td>D3</td><td>D4: {3,4,9,10}</td><td>D1: {1,6,7}</td></tr>
                <tr class="is-ok"><td><strong>D3</strong></td><td>{3, 4, 5, 9, 10, 11}</td><td>是（含 11）</td><td>D3</td><td>D3</td><td>D4</td><td>D1</td></tr>
                <tr><td><strong>D4</strong></td><td>{3, 4, 9, 10}</td><td>否</td><td>D3</td><td>D3</td><td>D4</td><td>∅</td></tr>
              </tbody>
            </table>
          </div>
          <p class="epf-note">速查细节：D2 读 <code>A/B/0/1</code> 时 <code>move={4,5,10,11}</code>，不再包含 2 和 8，所以得到新子集 D3；D2/D3 读 <code>_</code> 时 <code>move={4,10}</code>，因跳过边起点在 2 和 8，闭包不含 5 和 11，故 D4 非终态。</p>`;
      } else {
        const samples = ['A_1.B0', 'A__B', 'A', 'A_', '0A', 'A.B_', 'A..B', 'A.'];
        stageHtml = `
          <div class="epf-scroll">
            <table class="epf-tbl mono">
              <thead><tr><th>划分轮次</th><th>等价类划分</th><th>检验依据与结论</th></tr></thead>
              <tbody>
                <tr><td>Π₀（初分）</td><td>{ D1, D4 } ， { D2, D3 }</td><td>按非终态与终态分成两组。</td></tr>
                <tr><td>Π₁（按 0/1）</td><td>{ D1 } ， { D4 } ， { D2, D3 }</td><td>D1 读 0→∅，D4 读 0→D3，可区分！拆开 {D1, D4}。</td></tr>
                <tr class="is-ok"><td>Π₂（复检）</td><td>{ D1 } ， { D4 } ， { D2, D3 }</td><td>D2 与 D3 在全部 6 个输入符上转移完全相同（D3/D3/D4/D1），不可再分 → 合并为终态 <strong>2</strong>。</td></tr>
              </tbody>
            </table>
          </div>
          <div class="epf-tester">
            <div class="epf-tester__bar">
              <label>在线跑最简 DFA：<input type="text" class="epf-input mono" data-q1-input value="${esc(s.q1Input)}" placeholder="如 A_1.B0" autocomplete="off" spellcheck="false"/></label>
              <div class="epf-chip-row">
                ${samples.map((sm) => `<button type="button" class="guide-qchip ${s.q1Input === sm ? 'is-accent' : ''}" data-q1-sample="${esc(sm)}">${esc(sm)}</button>`).join('')}
              </div>
            </div>
            <div class="epf-canvas">${renderUrlMinDfaSvg(activeSt, activeEdge, stStatus)}</div>
            <div class="epf-tester__res ${res.accepted ? 'is-ok' : 'is-err'}">
              <strong>${res.accepted ? '✓ 接受' : '✗ 拒绝'}</strong> · ${esc(res.reason)}
            </div>
            ${res.steps.length ? `
              <div class="epf-trace-pills">
                <button type="button" class="guide-qchip ${stepIdx === 0 ? 'is-accent' : ''}" data-q1-step="0">起点 1</button>
                ${res.steps.map((st, idx) => `
                  <button type="button" class="guide-qchip ${stepIdx === idx + 1 ? 'is-accent' : ''}" data-q1-step="${idx + 1}">
                    ${st.from} —${esc(st.ch)}→ ${st.to || '死态'}
                  </button>`).join('')}
              </div>` : ''}
          </div>`;
      }

      return `
        <div class="epf-block">
          <div class="epf-block__head">
            <h3>综合题 1（18 分）：URL 正规文法 → NFA → DFA → 最简 DFA</h3>
            <div class="row-inline">
              <button type="button" class="btn btn--ghost btn--sm" data-epf-img="assets/images/b483905eff919186-page-032.png" data-epf-cap="q-ch03-012 教材原图答案（图 2-43）">看教材原图答案</button>
              <button type="button" class="btn btn--ghost btn--sm" data-epf-q="q-ch03-012">原题 q-ch03-012</button>
            </div>
          </div>
          <div class="guide-flow">
            ${stages.map(([k, l], i) => `<button type="button" class="epf-pill ${s.q1Stage === k ? 'is-active' : ''}" data-q1-stage="${k}">${l}</button>${i < stages.length - 1 ? '<span class="guide-flow__arr">→</span>' : ''}`).join('')}
          </div>
          ${stageHtml}
        </div>`;
    }

    renderQ2() {
      const s = this.state;
      const run = s.q2Run;
      const f = run.frames[Math.min(s.q2Frame, run.frames.length - 1)];
      const hlState = s.q2SelState !== null ? s.q2SelState : f.curState;
      const presets = ['3*5+4', '3+5*4', '(3+5)*4', '2*(4+6)*3'];

      const stateCards = SLR_MODEL.states.map((items, sid) => {
        const outs = SLR_MODEL.edges.filter((e) => e.from === sid).map((e) => `${e.sym}→I${e.to}`).join(' · ');
        const isConflictWatch = sid === 2 || sid === 9;
        return `
          <button type="button" class="epf-stcard ${hlState === sid ? 'is-active' : ''} ${isConflictWatch ? 'is-watch' : ''}" data-q2-st="${sid}">
            <div class="epf-stcard__top"><strong>I${sid}</strong>${isConflictWatch ? '<span>SLR 消冲突</span>' : ''}</div>
            <div class="epf-stcard__items mono">${items.map((it) => `<div>${esc(SLR_MODEL.formatItem(it))}</div>`).join('')}</div>
            ${outs ? `<div class="epf-stcard__out mono">${esc(outs)}</div>` : '<div class="epf-stcard__out">仅归约</div>'}
          </button>`;
      }).join('');

      const tblRows = SLR_MODEL.states.map((_, sid) => {
        const tCells = SLR_TERMS.map((t) => {
          const v = SLR_MODEL.action[sid][t] || '';
          const hit = f.curState === sid && f.lookahead === t;
          return `<td class="${hit ? 'is-hit' : ''}">${esc(v)}</td>`;
        }).join('');
        const gCells = SLR_NTS.map((nt) => {
          const v = SLR_MODEL.go[sid][nt];
          const hit = f.kind === 'reduce' && f.goFrom === sid && f.goNt === nt;
          return `<td class="${hit ? 'is-gohit' : ''}">${v === undefined ? '' : v}</td>`;
        }).join('');
        return `<tr class="${hlState === sid ? 'is-row' : ''}"><th>${sid}</th>${tCells}${gCells}</tr>`;
      }).join('');

      const slots = f.st.map((stNum, idx) => {
        const isPop = f.kind === 'reduce' && idx >= f.st.length - f.popCount;
        const isTop = idx === f.st.length - 1;
        return `
          <div class="epf-slot ${isPop ? 'is-pop' : isTop ? 'is-top' : ''}">
            <span class="epf-slot__val">${esc(f.val[idx])}</span>
            <span class="epf-slot__sym">${esc(f.sym[idx])}</span>
            <span class="epf-slot__st">${stNum}</span>
          </div>`;
      }).join('');

      const pushedHtml = f.pushed
        ? `<span class="epf-push-arr">⇒ 压入</span>
           <div class="epf-slot is-new">
             <span class="epf-slot__val">${esc(f.pushed.val)}</span>
             <span class="epf-slot__sym">${esc(f.pushed.sym)}</span>
             <span class="epf-slot__st">${f.pushed.st}</span>
           </div>`
        : '';

      const rulesHtml = SLR_PRODS.map((p, idx) => `
        <div class="epf-rule ${f.prodIdx === idx ? 'is-hit' : ''}">
          <span class="mono">(${idx}) ${esc(p.lhs)} → ${esc(p.rhs.join(' '))}</span>
          <span class="epf-rule__a mono">${esc(p.rule)}</span>
        </div>`).join('');

      const histRows = run.frames.map((fr, idx) => `
        <tr class="${idx === s.q2Frame ? 'is-cur' : ''}" data-q2-jump="${idx}">
          <td>${fr.step}</td>
          <td class="mono">${esc(fr.st.join(' '))}</td>
          <td class="mono">${esc(fr.sym.join(' '))}</td>
          <td class="mono">${esc(fr.val.join(' '))}</td>
          <td class="mono">${esc(fr.rem)}</td>
          <td class="mono">${esc(fr.act)}${fr.goTo !== null ? ` / g${fr.goTo}` : ''}</td>
          <td class="mono">${esc(fr.formula)}</td>
        </tr>`).join('');

      return `
        <section class="epf-block">
          <div class="epf-block__head">
            <h3>(3) 交互式 SLR(1) + 语义栈求值动画（默认卷面 3*5+4 → 19）</h3>
            <div class="epf-chip-row">
              ${presets.map((pr) => `<button type="button" class="epf-pill ${s.q2Expr === pr ? 'is-active' : ''}" data-q2-preset="${esc(pr)}">${esc(pr)}</button>`).join('')}
            </div>
          </div>

          <div class="epf-expr-row">
            <input type="text" class="epf-input mono" data-q2-input value="${esc(s.q2Expr)}" placeholder="输入如 3*5+4" autocomplete="off" spellcheck="false" aria-label="SLR求值表达式"/>
            <button type="button" class="btn btn--secondary btn--sm" data-q2-run>运行</button>
            ${s.q2Err ? `<span class="epf-err-txt">${esc(s.q2Err)}</span>` : `<span class="meta-label">共 ${run.frames.length} 步 · 结果 ${run.finalVal ?? '错误'}</span>`}
          </div>

          <div class="epf-controls">
            <div class="row-inline">
              <button type="button" class="btn btn--secondary btn--sm" data-q2-prev ${s.q2Frame === 0 ? 'disabled' : ''}>上一步</button>
              <button type="button" class="btn btn--primary btn--sm" data-q2-play>${s.q2Playing ? '暂停' : s.q2Frame === run.frames.length - 1 ? '重播' : '自动播放'}</button>
              <button type="button" class="btn btn--secondary btn--sm" data-q2-next ${s.q2Frame >= run.frames.length - 1 ? 'disabled' : ''}>下一步</button>
            </div>
            <div class="row-inline">
              <span class="meta-label mono">第 ${s.q2Frame + 1} / ${run.frames.length} 步</span>
              <select class="field-select" data-q2-speed aria-label="播放速度">
                <option value="1800" ${s.q2Speed === 1800 ? 'selected' : ''}>慢速</option>
                <option value="1200" ${s.q2Speed === 1200 ? 'selected' : ''}>标准</option>
                <option value="650" ${s.q2Speed === 650 ? 'selected' : ''}>快速</option>
              </select>
            </div>
          </div>
          <input type="range" class="epf-slider" min="0" max="${Math.max(0, run.frames.length - 1)}" value="${s.q2Frame}" data-q2-slider aria-label="步骤进度条"/>

          <div class="epf-q2-split">
            <div class="epf-stage">
              <div class="epf-stage__top">
                <span class="epf-phase is-${f.kind}">${f.kind === 'shift' ? '移进 Shift' : f.kind === 'reduce' ? '归约 Reduce' : f.kind === 'acc' ? '接受 Accept' : '错误'}</span>
                <code class="epf-code-inline">${esc(f.formula || f.act)}</code>
              </div>
              <div class="epf-tape-row">
                <span class="meta-label">输入带：</span>
                <div class="epf-tape">
                  ${run.tokens.map((tk, i) => `<span class="${i === f.ip ? 'is-cur' : i < f.ip ? 'is-done' : ''}">${esc(tk.disp)}</span>`).join('')}
                </div>
              </div>
              <div class="epf-stack-row">
                <div class="epf-slot-lbl"><span>val</span><span>sym</span><span>state</span></div>
                <div class="epf-slots">${slots}${pushedHtml}</div>
              </div>
              <p class="epf-why">${esc(f.note)}</p>
            </div>
            <aside class="epf-rules-box">
              <h4>属性文法与语义规则（S-SDD）</h4>
              <div class="epf-rules">${rulesHtml}</div>
              <div class="epf-follow-note mono">
                FOLLOW(E) = { +, ), $ }<br/>
                FOLLOW(T) = { +, *, ), $ }<br/>
                FOLLOW(F) = { +, *, ), $ }
              </div>
            </aside>
          </div>
        </section>

        <section class="epf-block">
          <div class="epf-block__head">
            <h3>(2) SLR(1) 分析表（12 状态 · 0 冲突 · 与动画同步高亮）</h3>
            <span class="meta-label">I₂ / I₉ 中 * ∉ FOLLOW(E)，故读 * 移进 s7，读 +, ), $ 归约 r2 / r1</span>
          </div>
          <div class="epf-scroll">
            <table class="epf-lrtbl mono">
              <thead>
                <tr><th rowspan="2">状态</th><th colspan="6">ACTION</th><th colspan="3">GOTO</th></tr>
                <tr><th>digit</th><th>+</th><th>*</th><th>(</th><th>)</th><th>$</th><th>E</th><th>T</th><th>F</th></tr>
              </thead>
              <tbody>${tblRows}</tbody>
            </table>
          </div>
        </section>

        <section class="epf-block">
          <div class="epf-block__head">
            <h3>完整分析与求值步骤表（点击任意行跳转）</h3>
          </div>
          <div class="epf-scroll">
            <table class="epf-tbl epf-hist">
              <thead><tr><th>步</th><th>状态栈</th><th>符号栈</th><th>语义栈 val</th><th>剩余输入</th><th>动作</th><th>语义计算</th></tr></thead>
              <tbody>${histRows}</tbody>
            </table>
          </div>
        </section>

        <details class="epf-details">
          <summary>(1) 展开查看 12 个 LR(0) 项目集规范族 I₀ – I₁₁（点击卡片联动高亮上表）</summary>
          <div class="epf-stgrid">${stateCards}</div>
        </details>
      `;
    }

    renderQ3() {
      const s = this.state;
      const subs = [
        ['tac', '(1) 三地址码 · 6分'],
        ['cfg', '(2) 基本块与流图 · 6分'],
        ['dag', '(3) DAG 优化 · 6分'],
        ['asm', '(4) 目标代码 · 4分']
      ];
      let content = '';
      if (s.q3Sub === 'tac') {
        const hov = Q3_TAC.find((r) => r.ln === s.q3HoverLn);
        const targetLn = hov ? hov.target : null;
        content = `
          <div class="epf-callout mono">
            while a&lt;b and c&gt;d do<br/>
            &nbsp;&nbsp;if a=1 then c=c+1 else<br/>
            &nbsp;&nbsp;&nbsp;&nbsp;while a&lt;=d do begin d=d*2; c=c-d end;
          </div>
          <p class="epf-lead">采用教材标准短路拉链/回填格式 <code>if x relop y goto L; goto L'</code>（与卷面红笔手写 17 行一致，<strong>完全正确</strong>）。点击任意跳转行可高亮目标标号：</p>
          <div class="epf-scroll">
            <table class="epf-tbl">
              <thead><tr><th>标号</th><th>三地址代码</th><th>基本块</th><th>对应源语句</th><th>回填/跳转说明</th></tr></thead>
              <tbody>
                ${Q3_TAC.map((r) => `
                  <tr class="${s.q3HoverLn === r.ln ? 'is-cur' : targetLn === r.ln ? 'is-target' : ''}" data-q3-ln="${r.ln}">
                    <td class="mono"><strong>${r.ln}</strong></td>
                    <td class="mono">${esc(r.code)}</td>
                    <td class="mono">${esc(r.blk)}</td>
                    <td class="mono">${esc(r.src)}</td>
                    <td>${esc(r.role)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
          <p class="epf-note">关键易错点：<strong>第 11 行是 goto 1</strong>（不是 goto 17！），因为内层 <code>while a&lt;=d</code> 退出后意味着 <code>else</code> 分支结束，必须回到外层 <code>while</code> 首部第 1 行重新判断。若教材允许 <code>ifFalse</code> 紧凑写法，可将偶数行无条件跳转合并。</p>`;
      } else if (s.q3Sub === 'cfg') {
        const leaders = Q3_TAC.filter((r) => r.leader);
        content = `
          <p class="epf-lead"><strong>首指令（Leader）三条规则：</strong>R1 程序第一句（1）；R2 任意跳转目标（1, 3, 5, 7, 10, 12, 17）；R3 紧跟跳转后的第一句（2, 3, 4, 5, 6, 7, 10, 11, 12, 17）。共得 <strong>10 个基本块 B1–B10 + 出口块 EXIT</strong>。</p>
          <div class="epf-canvas">${renderCfgSvg()}</div>
          <div class="epf-steps-grid">
            <div class="epf-mini">
              <h4>回边与自然循环</h4>
              <p><strong>B10→B8</strong>（内循环）：{B8, B10}。<br/><strong>B7→B1</strong> 与 <strong>B9→B1</strong> 共享首节点 B1，合并得外循环 {B1, B3, B5, B6, B7, B8, B9, B10}（不含 B2, B4）。</p>
            </div>
            <div class="epf-mini">
              <h4>首指令速查（${leaders.length} 处）</h4>
              <p class="mono">${leaders.map((r) => `${r.blk}:${r.ln}`).join(' · ')}</p>
            </div>
          </div>`;
      } else if (s.q3Sub === 'dag') {
        const step = Q3_DAG_STEPS[s.q3DagIdx];
        content = `
          <div class="epf-controls">
            <div class="row-inline">
              <button type="button" class="btn btn--secondary btn--sm" data-dag-prev ${s.q3DagIdx === 0 ? 'disabled' : ''}>上一步</button>
              <button type="button" class="btn btn--secondary btn--sm" data-dag-next ${s.q3DagIdx >= Q3_DAG_STEPS.length - 1 ? 'disabled' : ''}>下一步</button>
            </div>
            <div class="epf-chip-row">
              ${Q3_DAG_STEPS.map((_, i) => `<button type="button" class="guide-qchip ${s.q3DagIdx === i ? 'is-accent' : ''}" data-dag-set="${i}">${i + 1}</button>`).join('')}
            </div>
          </div>
          <div class="epf-q2-split">
            <div class="epf-stage">
              <div class="epf-stage__top">
                <span class="epf-phase is-${step.pruned ? 'acc' : 'shift'}">步骤 ${s.q3DagIdx + 1} / ${Q3_DAG_STEPS.length}</span>
                <code class="epf-code-inline">${esc(step.stmt)}</code>
              </div>
              <h4 class="epf-dag-title">${esc(step.title)}</h4>
              <div class="epf-canvas">${renderDagSvg(step)}</div>
              <p class="epf-why">${esc(step.why)}</p>
            </div>
            <aside class="epf-rules-box">
              <h4>优化前后对照（基本块 B10）</h4>
              <div class="epf-codebox mono">
                <div class="meta-label">优化前（5 条）</div>
                12: t2 = d * 2<br/>
                13: d = t2<br/>
                14: t3 = c - d<br/>
                15: c = t3<br/>
                16: goto 10
              </div>
              <div class="epf-codebox is-ok mono">
                <div class="meta-label">优化后（3 条，仅 c 活跃）</div>
                t2 = d * 2<br/>
                c = c - t2<br/>
                goto 10
              </div>
              <div class="epf-warn-item">
                <span class="epf-warn-tag">两点必看</span>
                <p>① 重组写 <code>c = c - t2</code>，别把叶节点记号 <code>c0</code> 当变量写进去。<br/>② 真实程序中 <code>d</code> 在 B8 仍被引用，本题能删 <code>d=t2</code> 全靠题干明确假设“只有 c 在出口处活跃”。</p>
              </div>
            </aside>
          </div>`;
      } else {
        const shown = Q3_ASM_STEPS.filter((r) => !(s.q3DeadXY && r.optional));
        const curIdx = Math.min(s.q3AsmIdx, shown.length - 1);
        content = `
          <div class="epf-toolbar">
            <span class="epf-lead">基本块：<code>x = a[m];  y = b[n];  a[m] = y;  b[n] = x</code>（指令约定 <code>ST dst, src</code>，即把寄存器写入内存）</span>
            <label class="epf-check"><input type="checkbox" data-q3-deadxy ${s.q3DeadXY ? 'checked' : ''}/> 假设 x, y 出口不活跃（省 2 条 ST）</label>
          </div>
          <div class="epf-scroll">
            <table class="epf-tbl">
              <thead><tr><th>#</th><th>对应三地址码</th><th>目标指令</th><th>寄存器描述符</th><th>地址描述符变化</th><th>说明</th></tr></thead>
              <tbody>
                ${shown.map((r, i) => `
                  <tr class="${i === curIdx ? 'is-cur' : ''} ${r.optional ? 'is-opt' : ''}" data-asm-row="${i}">
                    <td class="mono">${i + 1}</td>
                    <td class="mono">${esc(r.ir)}</td>
                    <td class="mono"><strong>${esc(r.asm)}</strong></td>
                    <td class="mono">${esc(r.reg)}</td>
                    <td class="mono">${esc(r.addr)}</td>
                    <td>${esc(r.note)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div class="epf-steps-grid">
            <div class="epf-mini">
              <h4>为什么先读完再写回？</h4>
              <p>先将 a[m]→R2、b[n]→R4 全部读出后再执行两条 ST，即使存在数组别名（a 与 b 指向同一数组且 m=n）也能正确交换，不会提前覆盖。</p>
            </div>
            <div class="epf-mini">
              <h4>下标是否需要乘元素宽度？</h4>
              <p>三地址码 <code>a[m]</code> 通常约定 m 已是字节偏移量，直接 <code>LD R2, a(R1)</code>。若题目改写为“元素占 4 字节且 m 为逻辑下标”，在取数前补 <code>MUL R1, R1, #4</code> 与 <code>MUL R3, R3, #4</code> 即可。</p>
            </div>
          </div>`;
      }

      return `
        <section class="epf-block">
          <div class="epf-block__head">
            <h3>综合题 3（22 分）：中间代码 · 基本块流图 · DAG 优化 · 目标代码</h3>
            <div class="row-inline">
              <button type="button" class="btn btn--ghost btn--sm" data-epf-q="q-ch07-030">同类控制流题</button>
              <button type="button" class="btn btn--ghost btn--sm" data-epf-q="q-ch09-020">同类 DAG 题</button>
            </div>
          </div>
          <div class="epf-subtabs">
            ${subs.map(([k, l]) => `<button type="button" class="epf-pill ${s.q3Sub === k ? 'is-active' : ''}" data-q3-sub="${k}">${l}</button>`).join('')}
          </div>
          ${content}
        </section>`;
    }

    bindEvents() {
      this.querySelectorAll('[data-epf-tab]').forEach((b) => {
        b.onclick = () => this.selectTab(b.dataset.epfTab);
      });
      this.querySelectorAll('[data-obj-filter]').forEach((b) => {
        b.onclick = () => { this.state.objFilter = b.dataset.objFilter; this.render(); };
      });
      const maskBtn = this.querySelector('[data-toggle-mask]');
      if (maskBtn) {
        maskBtn.onclick = () => {
          this.state.maskAns = !this.state.maskAns;
          this.state.revealed.clear();
          this.render();
        };
      }
      this.querySelectorAll('[data-epf-reveal]').forEach((el) => {
        el.onclick = () => {
          if (!this.state.maskAns) return;
          const k = el.dataset.epfReveal;
          if (this.state.revealed.has(k)) this.state.revealed.delete(k);
          else this.state.revealed.add(k);
          this.render();
        };
      });
      this.querySelectorAll('[data-q1-stage]').forEach((b) => {
        b.onclick = () => { this.state.q1Stage = b.dataset.q1Stage; this.render(); };
      });
      const q1In = this.querySelector('[data-q1-input]');
      if (q1In) {
        q1In.oninput = () => {
          const pos = q1In.selectionStart;
          this.state.q1Input = q1In.value;
          this.state.q1StepIdx = null;
          this.render();
          const re = this.querySelector('[data-q1-input]');
          if (re) { re.focus(); re.setSelectionRange(pos, pos); }
        };
      }
      this.querySelectorAll('[data-q1-sample]').forEach((b) => {
        b.onclick = () => { this.state.q1Input = b.dataset.q1Sample; this.state.q1StepIdx = null; this.render(); };
      });
      this.querySelectorAll('[data-q1-step]').forEach((b) => {
        b.onclick = () => { this.state.q1StepIdx = Number(b.dataset.q1Step); this.render(); };
      });

      const runExpr = (expr) => {
        this.stopPlay();
        this.state.q2Expr = expr;
        try {
          this.state.q2Run = runSlrEval(expr);
          this.state.q2Frame = 0;
          this.state.q2SelState = null;
          this.state.q2Err = this.state.q2Run.error || '';
        } catch (err) {
          this.state.q2Err = err.message;
        }
        this.render();
      };
      this.querySelectorAll('[data-q2-preset]').forEach((b) => {
        b.onclick = () => runExpr(b.dataset.q2Preset);
      });
      const q2RunBtn = this.querySelector('[data-q2-run]');
      const q2In = this.querySelector('[data-q2-input]');
      if (q2RunBtn && q2In) {
        q2RunBtn.onclick = () => runExpr(q2In.value);
        q2In.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); runExpr(q2In.value); } };
      }
      const prev = this.querySelector('[data-q2-prev]');
      const next = this.querySelector('[data-q2-next]');
      const play = this.querySelector('[data-q2-play]');
      const slider = this.querySelector('[data-q2-slider]');
      const speed = this.querySelector('[data-q2-speed]');
      if (prev) prev.onclick = () => { this.stopPlay(); if (this.state.q2Frame > 0) { this.state.q2Frame--; this.state.q2SelState = null; this.render(); } };
      if (next) next.onclick = () => { this.stopPlay(); if (this.state.q2Frame < this.state.q2Run.frames.length - 1) { this.state.q2Frame++; this.state.q2SelState = null; this.render(); } };
      if (play) play.onclick = () => { if (this.state.q2Playing) { this.stopPlay(); this.render(); } else this.startPlay(); };
      if (slider) slider.oninput = () => { this.stopPlay(); this.state.q2Frame = Number(slider.value); this.state.q2SelState = null; this.render(); };
      if (speed) speed.onchange = () => { this.state.q2Speed = Number(speed.value); if (this.state.q2Playing) this.startPlay(); };
      this.querySelectorAll('[data-q2-jump]').forEach((tr) => {
        tr.onclick = () => { this.stopPlay(); this.state.q2Frame = Number(tr.dataset.q2Jump); this.state.q2SelState = null; this.render(); };
      });
      this.querySelectorAll('[data-q2-st]').forEach((b) => {
        b.onclick = () => {
          const sid = Number(b.dataset.q2St);
          this.state.q2SelState = this.state.q2SelState === sid ? null : sid;
          this.render();
        };
      });

      this.querySelectorAll('[data-q3-sub]').forEach((b) => {
        b.onclick = () => { this.state.q3Sub = b.dataset.q3Sub; this.render(); };
      });
      this.querySelectorAll('[data-q3-ln]').forEach((tr) => {
        tr.onclick = () => {
          const ln = Number(tr.dataset.q3Ln);
          this.state.q3HoverLn = this.state.q3HoverLn === ln ? null : ln;
          this.render();
        };
      });
      const dagPrev = this.querySelector('[data-dag-prev]');
      const dagNext = this.querySelector('[data-dag-next]');
      if (dagPrev) dagPrev.onclick = () => { if (this.state.q3DagIdx > 0) { this.state.q3DagIdx--; this.render(); } };
      if (dagNext) dagNext.onclick = () => { if (this.state.q3DagIdx < Q3_DAG_STEPS.length - 1) { this.state.q3DagIdx++; this.render(); } };
      this.querySelectorAll('[data-dag-set]').forEach((b) => {
        b.onclick = () => { this.state.q3DagIdx = Number(b.dataset.dagSet); this.render(); };
      });
      const deadCb = this.querySelector('[data-q3-deadxy]');
      if (deadCb) deadCb.onchange = () => { this.state.q3DeadXY = deadCb.checked; this.render(); };
      this.querySelectorAll('[data-asm-row]').forEach((tr) => {
        tr.onclick = () => { this.state.q3AsmIdx = Number(tr.dataset.asmRow); this.render(); };
      });
    }
  }

  if (typeof customElements !== 'undefined' && (!customElements.get || !customElements.get('exam-paper-focus'))) {
    customElements.define('exam-paper-focus', ExamPaperFocus);
  }

  window.ExamPaperFocusEngine = {
    URL_DFA_MIN,
    testUrlString,
    SLR_PRODS,
    SLR_FOLLOW,
    SLR_MODEL,
    runSlrEval,
    OVERVIEW_ROWS,
    ALL_RELATED_QIDS,
    OBJECTIVE_ITEMS,
    Q3_TAC,
    Q3_DAG_STEPS,
    Q3_ASM_STEPS
  };
})();
