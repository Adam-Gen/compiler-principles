(() => {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Dynamic LR(0) + S-SDD semantic stack engine for q-ch06-032 / q-ch06-005
  // Grammar: (0) S'->S, (1) S->(L), (2) S->a, (3) L->L1,S, (4) L->S
  const LR_PRODS = [
    { id: 0, lhs: "S'", rhs: ['S'],          len: 1, text: "S' → S",       rule: 'print(S.num)' },
    { id: 1, lhs: 'S',  rhs: ['(', 'L', ')'], len: 3, text: 'S → ( L )',   rule: 'S.num = L.num + 1' },
    { id: 2, lhs: 'S',  rhs: ['a'],          len: 1, text: 'S → a',        rule: 'S.num = 0' },
    { id: 3, lhs: 'L',  rhs: ['L', ',', 'S'], len: 3, text: 'L → L₁ , S',  rule: 'L.num = L₁.num + S.num' },
    { id: 4, lhs: 'L',  rhs: ['S'],          len: 1, text: 'L → S',        rule: 'L.num = S.num' }
  ];

  const LR_ACTION = {
    0: { '(': 's2', a: 's3' },
    1: { '#': 'acc' },
    2: { '(': 's2', a: 's3' },
    3: { ',': 'r2', ')': 'r2', '#': 'r2' },
    4: { ')': 's6', ',': 's7' },
    5: { ',': 'r4', ')': 'r4' },
    6: { ',': 'r1', ')': 'r1', '#': 'r1' },
    7: { '(': 's2', a: 's3' },
    8: { ',': 'r3', ')': 'r3' }
  };

  const LR_GOTO = {
    0: { S: 1 },
    2: { L: 4, S: 5 },
    7: { S: 8 }
  };

  function runLrSdd(rawInput) {
    const clean = String(rawInput || '').replace(/\s+/g, '');
    const input = clean.endsWith('#') ? clean : clean + '#';
    const states = [0];
    const syms = ['#'];
    const vals = ['—'];
    let pos = 0;
    const frames = [];
    const history = [];
    let finalOutput = null;

    for (let guard = 0; guard < 120; guard++) {
      const top = states[states.length - 1];
      const look = input[pos];
      const act = LR_ACTION[top] && LR_ACTION[top][look];
      if (!act) throw new Error('输入串 ' + clean + ' 在状态 ' + top + ' 遇 ' + look + ' 无定义转移');

      const snapStates = [...states];
      const snapSyms = [...syms];
      const snapVals = [...vals];
      const rem = input.slice(pos);

      if (act === 'acc') {
        finalOutput = vals[vals.length - 1];
        const row = { step: history.length + 1, states: snapStates.join(','), syms: snapSyms.join(''), rem, vals: snapVals.join(' '), act: 'acc · 输出 ' + finalOutput };
        history.push(row);
        frames.push({
          mode: 'lr',
          title: '接受并输出 print(S.num) = ' + finalOutput,
          why: '查 ACTION[1, #] = acc，执行增广产生式 (0) S\' → S 的语义动作，打印栈顶综合属性 S.num = ' + finalOutput + '。',
          formula: 'print(S.num)  ⇒  ' + finalOutput,
          ruleIdx: 0,
          hitRow: top,
          hitCol: look,
          gotoHit: null,
          states: snapStates,
          syms: snapSyms,
          vals: snapVals,
          popCount: 0,
          pushed: false,
          input,
          pos,
          actLabel: '接受',
          output: finalOutput,
          history: history.map((h) => ({ ...h }))
        });
        break;
      }

      if (act.startsWith('s')) {
        const nextSt = Number(act.slice(1));
        const row = { step: history.length + 1, states: snapStates.join(','), syms: snapSyms.join(''), rem, vals: snapVals.join(' '), act };
        history.push(row);
        frames.push({
          mode: 'lr',
          title: '移进 ' + look + '，压入状态 ' + nextSt,
          why: '查 ACTION[' + top + ', ' + look + '] = ' + act + '。将终结符 ' + look + '、状态 ' + nextSt + ' 和占位属性 — 同步入栈，输入指针右移一格。',
          formula: 'shift(' + look + ')  ·  属性槽暂填 —',
          ruleIdx: -1,
          hitRow: top,
          hitCol: look,
          gotoHit: null,
          states: snapStates,
          syms: snapSyms,
          vals: snapVals,
          popCount: 0,
          pushed: false,
          input,
          pos,
          actLabel: act,
          output: null,
          history: history.map((h) => ({ ...h }))
        });
        states.push(nextSt);
        syms.push(look);
        vals.push('—');
        pos += 1;
      } else {
        const pid = Number(act.slice(1));
        const prod = LR_PRODS[pid];
        const sliceVals = vals.slice(vals.length - prod.len);
        let newVal = 0;
        let calc = '';
        if (pid === 2) {
          newVal = 0;
          calc = 'S.num = 0';
        } else if (pid === 4) {
          newVal = sliceVals[0];
          calc = 'L.num = S.num = ' + newVal;
        } else if (pid === 1) {
          newVal = sliceVals[1] + 1;
          calc = 'S.num = L.num + 1 = ' + sliceVals[1] + ' + 1 = ' + newVal;
        } else if (pid === 3) {
          newVal = sliceVals[0] + sliceVals[2];
          calc = 'L.num = L₁.num + S.num = ' + sliceVals[0] + ' + ' + sliceVals[2] + ' = ' + newVal;
        }
        const baseState = states[states.length - 1 - prod.len];
        const nextSt = LR_GOTO[baseState][prod.lhs];
        const row = { step: history.length + 1, states: snapStates.join(','), syms: snapSyms.join(''), rem, vals: snapVals.join(' '), act: act + ' (' + prod.lhs + '→' + prod.rhs.join('') + ') ⇒ ' + newVal };
        history.push(row);
        frames.push({
          mode: 'lr',
          title: '归约 ' + act + '：' + prod.text + '，算出 ' + prod.lhs + '.num = ' + newVal,
          why: '查 ACTION[' + top + ', ' + look + '] = ' + act + '。弹出栈顶 ' + prod.len + ' 项，按规则算出 ' + calc + '，再查 GOTO[' + baseState + ', ' + prod.lhs + '] = ' + nextSt + ' 压回新项。输入指针不动。',
          formula: calc + '   ·   GOTO[' + baseState + ', ' + prod.lhs + '] = ' + nextSt,
          ruleIdx: pid,
          hitRow: top,
          hitCol: look,
          gotoHit: [baseState, prod.lhs],
          states: snapStates,
          syms: snapSyms,
          vals: snapVals,
          popCount: prod.len,
          pushed: true,
          nextPush: { st: nextSt, sym: prod.lhs, val: newVal },
          input,
          pos,
          actLabel: act + ' ⇒ ' + newVal,
          output: null,
          history: history.map((h) => ({ ...h }))
        });
        states.splice(states.length - prod.len, prod.len, nextSt);
        syms.splice(syms.length - prod.len, prod.len, prod.lhs);
        vals.splice(vals.length - prod.len, prod.len, newVal);
      }
    }
    return { frames, finalOutput };
  }

  // Helper to construct step-by-step annotated parse tree animations
  function buildTreeFrames(spec) {
    const shownNodes = new Set();
    const shownEdges = new Set();
    const badges = {};
    const frames = [];

    if (spec.preBuildTree) {
      spec.nodes.forEach((n) => shownNodes.add(n.id));
      spec.edges.forEach(([a, b]) => shownEdges.add(a + '->' + b));
    }

    for (const st of spec.steps) {
      (st.revealNodes || []).forEach((id) => shownNodes.add(id));
      (st.revealEdges || []).forEach(([a, b]) => shownEdges.add(a + '->' + b));
      if (st.set) {
        for (const [nid, info] of Object.entries(st.set)) {
          badges[nid] = info;
        }
      }
      frames.push({
        mode: 'tree',
        phase: st.phase || '标注求值',
        phaseKind: st.phaseKind || 'syn',
        title: st.title,
        why: st.why,
        formula: st.formula || '',
        ruleIdx: typeof st.ruleIdx === 'number' ? st.ruleIdx : -1,
        focusNodes: st.focusNodes || [],
        newBadges: st.set ? Object.keys(st.set) : [],
        flows: st.flows || [],
        warn: st.warn || '',
        shownNodes: [...shownNodes],
        shownEdges: [...shownEdges],
        badges: Object.fromEntries(Object.entries(badges).map(([k, v]) => [k, { ...v }]))
      });
    }
    return frames;
  }

  // Preset definitions covering all Chapter 6 SDD calculation questions
  const PRESETS = [
    {
      id: 'q-ch06-032',
      label: 'LR 语义栈 (032/005)',
      qids: ['q-ch06-032', 'q-ch06-005'],
      kind: 'S-SDD · 自底向上',
      mode: 'lr',
      title: 'S-SDD 的 LR 扩展分析栈求值（q-ch06-032 / q-ch06-005）',
      desc: '在 LR 分析栈中增加一列综合属性域，移进时填 —，每次归约弹出右部属性并算出左部新值，最后接受时输出配对括号数。',
      inputs: ['(a,(a))', '((a))', '((a),(a))'],
      rules: LR_PRODS.map((p) => ({ num: '(' + p.id + ')', prod: p.text, action: p.rule }))
    },
    {
      id: 'q-ch06-028',
      label: '括号计数树 (028)',
      qids: ['q-ch06-028'],
      kind: 'S-SDD · 综合属性',
      mode: 'tree',
      title: '配对括号计数带标注语法树（q-ch06-028）',
      desc: '输入 (a,(a))：叶子 a 赋初值 0，遇到 S → (L) 加 1，并列列表 L → L₁,S 相加汇总，根部 print(S.h) 输出 2。',
      rules: [
        { num: '①', prod: "S' → S",     action: 'print(S.h)' },
        { num: '②', prod: 'S → a',      action: 'S.h = 0' },
        { num: '③', prod: 'S → ( L )',  action: 'S.h = L.h + 1' },
        { num: '④', prod: 'L → L₁ , S', action: 'L.h = L₁.h + S.h' },
        { num: '⑤', prod: 'L → S',      action: 'L.h = S.h' }
      ],
      defaultVariant: '(a,(a))',
      variants: {
        '(a,(a))': {
          finalAnswer: '2',
          viewBox: '0 0 640 330',
          preBuildTree: true,
          nodes: [
            { id: 'sp', label: "S'", x: 320, y: 26 },
            { id: 's0', label: 'S',  x: 320, y: 74 },
            { id: 'lp0', label: '(', x: 145, y: 126, term: true },
            { id: 'l0',  label: 'L', x: 320, y: 126 },
            { id: 'rp0', label: ')', x: 495, y: 126, term: true },
            { id: 'l1',  label: 'L₁', x: 185, y: 178 },
            { id: 'cm',  label: ',', x: 300, y: 178, term: true },
            { id: 's2',  label: 'S', x: 425, y: 178 },
            { id: 's1',  label: 'S', x: 185, y: 230 },
            { id: 'a1',  label: 'a', x: 185, y: 282, term: true },
            { id: 'lp2', label: '(', x: 335, y: 230, term: true },
            { id: 'l2',  label: 'L', x: 425, y: 230 },
            { id: 'rp2', label: ')', x: 525, y: 230, term: true },
            { id: 's3',  label: 'S', x: 425, y: 274 },
            { id: 'a2',  label: 'a', x: 425, y: 312, term: true }
          ],
          edges: [
            ['sp','s0'], ['s0','lp0'], ['s0','l0'], ['s0','rp0'],
            ['l0','l1'], ['l0','cm'], ['l0','s2'],
            ['l1','s1'], ['s1','a1'],
            ['s2','lp2'], ['s2','l2'], ['s2','rp2'], ['l2','s3'], ['s3','a2']
          ],
          steps: [
            { title: '先看完整语法树：(a,(a))', why: '整棵树按 S → (L)、L → L₁,S 展开。下面从叶子自底向上计算每个结点的综合属性 h。', focusNodes: ['s0','s2'], formula: '综合属性方向：子结点 ──▶ 父结点' },
            { title: '左侧叶子 a：S → a 得 h = 0', why: '单个终结符 a 不含任何配对括号，赋予初值 S.h = 0。', ruleIdx: 1, focusNodes: ['s1','a1'], set: { s1: { text: 'h=0', kind: 'syn' } }, flows: [{ from: 'a1', to: 's1', kind: 'syn' }], formula: 'S.h = 0' },
            { title: '左侧列表传递：L₁ → S 得 h = 0', why: '单元素列表直接把子结点 S.h 向上传递。', ruleIdx: 4, focusNodes: ['l1','s1'], set: { l1: { text: 'h=0', kind: 'syn' } }, flows: [{ from: 's1', to: 'l1', kind: 'syn' }], formula: 'L₁.h = S.h = 0' },
            { title: '内层叶子 a：S → a 得 h = 0', why: '右边内层括号里的 a 同样不含括号，S.h = 0。', ruleIdx: 1, focusNodes: ['s3','a2'], set: { s3: { text: 'h=0', kind: 'syn' } }, flows: [{ from: 'a2', to: 's3', kind: 'syn' }], formula: 'S.h = 0' },
            { title: '内层列表传递：L → S 得 h = 0', why: '内层 L 直接继承唯一子结点 S.h = 0。', ruleIdx: 4, focusNodes: ['l2','s3'], set: { l2: { text: 'h=0', kind: 'syn' } }, flows: [{ from: 's3', to: 'l2', kind: 'syn' }], formula: 'L.h = S.h = 0' },
            { title: '内层括号汇总：S → (L) 得 h = 1', why: '遇到第一对配对括号，在内部 L.h = 0 的基础上加 1！', ruleIdx: 2, focusNodes: ['s2','l2','lp2','rp2'], set: { s2: { text: 'h=1', kind: 'syn' } }, flows: [{ from: 'l2', to: 's2', kind: 'syn' }], formula: 'S.h = L.h + 1 = 0 + 1 = 1' },
            { title: '外层列表相加：L → L₁,S 得 h = 1', why: '把左边 L₁.h = 0 和右边 S.h = 1 相加，注意 L 与 L₁ 必须用下标区分。', ruleIdx: 3, focusNodes: ['l0','l1','s2'], set: { l0: { text: 'h=1', kind: 'syn' } }, flows: [{ from: 'l1', to: 'l0', kind: 'syn' }, { from: 's2', to: 'l0', kind: 'syn' }], formula: 'L.h = L₁.h + S.h = 0 + 1 = 1' },
            { title: '最外层括号：S → (L) 得 h = 2', why: '最外层再套一对括号，L.h = 1 加 1 得到 2。', ruleIdx: 2, focusNodes: ['s0','l0','lp0','rp0'], set: { s0: { text: 'h=2', kind: 'syn' } }, flows: [{ from: 'l0', to: 's0', kind: 'syn' }], formula: 'S.h = L.h + 1 = 1 + 1 = 2' },
            { title: "增广规则打印：S' → S 输出 2", why: '考场别漏顶层增广规则！在此打印最终配对括号总数 2。', ruleIdx: 0, focusNodes: ['sp','s0'], set: { sp: { text: '输出 2', kind: 'syn' } }, flows: [{ from: 's0', to: 'sp', kind: 'syn' }], formula: 'print(S.h)  ⇒  2' }
          ]
        }
      }
    },
    {
      id: 'q-ch06-029',
      label: '声明 id 计数 (029)',
      qids: ['q-ch06-029'],
      kind: 'S-SDD · proc +1 坑',
      mode: 'tree',
      title: '统计声明 id 总数（q-ch06-029）',
      desc: '样例程序 x:T ; proc f ; (y:T ; z:T) ; S：共声明 x、f、y、z 4 个 id。重点观察 proc 过程名自身也要加 1！',
      rules: [
        { num: '①', prod: 'P → D',                  action: 'printf(D.h)' },
        { num: '②', prod: 'D → D₁ ; D₂',            action: 'D.h = D₁.h + D₂.h' },
        { num: '③', prod: 'D → id : T',             action: 'D.h = 1' },
        { num: '④', prod: 'D → proc id ; D₁ ; S',   action: 'D.h = D₁.h + 1' }
      ],
      defaultVariant: 'proc样例',
      variants: {
        'proc样例': {
          finalAnswer: '4',
          viewBox: '0 0 640 285',
          preBuildTree: true,
          nodes: [
            { id: 'p',  label: 'P',  x: 310, y: 28 },
            { id: 'd0', label: 'D',  x: 310, y: 80 },
            { id: 'd1', label: 'D₁', x: 145, y: 138 },
            { id: 'sc0', label: ';', x: 265, y: 138, term: true },
            { id: 'd2', label: 'D₂', x: 425, y: 138 },
            { id: 'x',  label: 'x:T', x: 145, y: 202, term: true },
            { id: 'pf', label: 'proc f', x: 295, y: 202, term: true },
            { id: 'd3', label: 'D₃', x: 430, y: 202 },
            { id: 'st', label: 'S',  x: 550, y: 202, term: true },
            { id: 'd4', label: 'D₄ (y:T)', x: 350, y: 260 },
            { id: 'd5', label: 'D₅ (z:T)', x: 510, y: 260 }
          ],
          edges: [
            ['p','d0'], ['d0','d1'], ['d0','sc0'], ['d0','d2'],
            ['d1','x'], ['d2','pf'], ['d2','d3'], ['d2','st'],
            ['d3','d4'], ['d3','d5']
          ],
          steps: [
            { title: '目标：统计 x:T ; proc f ; y:T ; z:T ; S 中声明的 id 数', why: '肉眼先数一遍：变量 x、过程名 f、局部变量 y、z，一共 4 个。看综合属性 h 如何自底向上算出 4。', focusNodes: ['x','pf','d4','d5'], formula: '待计数 id：x, f, y, z' },
            { title: '变量声明 x:T ⇒ D₁.h = 1', why: '规则 ③：每个 id:T 声明 1 个变量，贡献 1。', ruleIdx: 2, focusNodes: ['d1','x'], set: { d1: { text: 'h=1', kind: 'syn' } }, flows: [{ from: 'x', to: 'd1', kind: 'syn' }], formula: 'D₁.h = 1' },
            { title: '过程体内 y:T 与 z:T ⇒ 各得 h = 1', why: '过程 f 内部的两个变量声明同样按规则 ③ 各自赋值为 1。', ruleIdx: 2, focusNodes: ['d4','d5'], set: { d4: { text: 'h=1', kind: 'syn' }, d5: { text: 'h=1', kind: 'syn' } }, formula: 'D₄.h = 1,  D₅.h = 1' },
            { title: '并列声明相加 ⇒ D₃.h = 2', why: '规则 ②：D₃ → D₄ ; D₅ 把两个子声明的 id 个数相加，得到过程体内的 2 个局部变量。', ruleIdx: 1, focusNodes: ['d3','d4','d5'], set: { d3: { text: 'h=2', kind: 'syn' } }, flows: [{ from: 'd4', to: 'd3', kind: 'syn' }, { from: 'd5', to: 'd3', kind: 'syn' }], formula: 'D₃.h = 1 + 1 = 2' },
            { title: '高频陷阱！proc f ; D₃ ; S ⇒ D₂.h = 2 + 1 = 3', why: '过程名 f 本身也是一个新声明的 id！所以不能只写 D.h = D₁.h，必须加 1。', ruleIdx: 3, phase: '易错点', phaseKind: 'inh', focusNodes: ['d2','pf','d3'], set: { d2: { text: 'h=3', kind: 'inh' } }, flows: [{ from: 'pf', to: 'd2', kind: 'inh' }, { from: 'd3', to: 'd2', kind: 'syn' }], formula: 'D₂.h = D₃.h + 1 = 2 + 1 = 3', warn: '考场高频丢分点：漏掉 proc 后面过程名 id 的 +1 会算成 3 而不是 4。' },
            { title: '顶层并列相加 ⇒ D.h = 1 + 3 = 4', why: '外层 x:T 的 1 加上过程声明的 3，总计 4 个 id。', ruleIdx: 1, focusNodes: ['d0','d1','d2'], set: { d0: { text: 'h=4', kind: 'syn' } }, flows: [{ from: 'd1', to: 'd0', kind: 'syn' }, { from: 'd2', to: 'd0', kind: 'syn' }], formula: 'D.h = D₁.h + D₂.h = 1 + 3 = 4' },
            { title: '根产生式打印：P → D 输出 4', why: '在程序根结点执行 printf(D.h)，输出 4。', ruleIdx: 0, focusNodes: ['p','d0'], set: { p: { text: '输出 4', kind: 'syn' } }, flows: [{ from: 'd0', to: 'p', kind: 'syn' }], formula: 'printf(D.h)  ⇒  4' }
          ]
        }
      }
    },
    {
      id: 'q-ch06-030',
      label: '两棵树 3+4-5 (030)',
      qids: ['q-ch06-030'],
      kind: '语法树 → 标注树',
      mode: 'tree',
      title: '语法分析树 vs 带标注语法分析树（q-ch06-030）',
      desc: '先演示如何按左结合搭出 3+4-5 的语法分析树，再演示如何自底向上填入 val 属性变成带标注语法树。',
      rules: [
        { num: '①', prod: 'E → E₁ + T', action: 'E.val = E₁.val + T.val' },
        { num: '②', prod: 'E → E₁ - T', action: 'E.val = E₁.val - T.val' },
        { num: '③', prod: 'E → T',      action: 'E.val = T.val' },
        { num: '④', prod: 'T → num',    action: 'T.val = num.lexval' }
      ],
      defaultVariant: '3+4-5',
      variants: {
        '3+4-5': {
          finalAnswer: '2',
          viewBox: '0 0 640 275',
          preBuildTree: false,
          nodes: [
            { id: 'e0', label: 'E', x: 320, y: 34 },
            { id: 'e1', label: 'E₁', x: 205, y: 98 },
            { id: 'opm', label: '-', x: 320, y: 98, term: true },
            { id: 't5', label: 'T', x: 445, y: 98 },
            { id: 'e2', label: 'E₂', x: 115, y: 164 },
            { id: 'opp', label: '+', x: 205, y: 164, term: true },
            { id: 't4', label: 'T', x: 295, y: 164 },
            { id: 'n5', label: '5', x: 445, y: 164, term: true },
            { id: 't3', label: 'T', x: 115, y: 214 },
            { id: 'n4', label: '4', x: 295, y: 224, term: true },
            { id: 'n3', label: '3', x: 115, y: 256, term: true }
          ],
          edges: [
            ['e0','e1'], ['e0','opm'], ['e0','t5'],
            ['e1','e2'], ['e1','opp'], ['e1','t4'],
            ['t5','n5'], ['e2','t3'], ['t4','n4'], ['t3','n3']
          ],
          steps: [
            { phase: '图 1 · 构树', phaseKind: 'build', title: '第 1 步（左结合）：根部先拆减法 E → E₁ - T', why: '加减同级且左结合，3+4-5 意思是 (3+4)-5，最后算的减号放在最顶层！', ruleIdx: 1, revealNodes: ['e0','e1','opm','t5'], revealEdges: [['e0','e1'],['e0','opm'],['e0','t5']], focusNodes: ['e0','opm'], formula: '3 + 4 - 5 = (3 + 4) - 5' },
            { phase: '图 1 · 构树', phaseKind: 'build', title: '第 2 步：左子树继续拆加法 E₁ → E₂ + T', why: '左递归文法长出的语法树必然向左倾斜。', ruleIdx: 0, revealNodes: ['e2','opp','t4'], revealEdges: [['e1','e2'],['e1','opp'],['e1','t4']], focusNodes: ['e1','opp'], formula: 'E₁ ⇒ E₂ + T' },
            { phase: '图 1 · 构树', phaseKind: 'build', title: '第 3 步：补齐叶子 3、4、5 ⇒ 语法分析树完成', why: '这就是题目要的第 1 棵图（语法分析树），此时结点上还不带任何属性值。', ruleIdx: 3, revealNodes: ['t3','n3','n4','n5'], revealEdges: [['e2','t3'],['t3','n3'],['t4','n4'],['t5','n5']], focusNodes: ['n3','n4','n5'], formula: '图 1 完成（不带属性值）' },
            { phase: '图 2 · 标注', phaseKind: 'syn', title: '第 4 步：词法值上送叶子 T.val', why: '终结符的词法值由词法分析器提供（属于综合属性），分别填入 3、4、5。', ruleIdx: 3, focusNodes: ['t3','t4','t5'], set: { t3: { text: 'val=3', kind: 'syn' }, t4: { text: 'val=4', kind: 'syn' }, t5: { text: 'val=5', kind: 'syn' } }, flows: [{ from: 'n3', to: 't3', kind: 'syn' }, { from: 'n4', to: 't4', kind: 'syn' }, { from: 'n5', to: 't5', kind: 'syn' }], formula: 'T.val = num.lexval (3, 4, 5)' },
            { phase: '图 2 · 标注', phaseKind: 'syn', title: '第 5 步：传递 E₂.val = 3', why: '按 E → T 把 3 向上传给 E₂。', ruleIdx: 2, focusNodes: ['e2','t3'], set: { e2: { text: 'val=3', kind: 'syn' } }, flows: [{ from: 't3', to: 'e2', kind: 'syn' }], formula: 'E₂.val = T.val = 3' },
            { phase: '图 2 · 标注', phaseKind: 'syn', title: '第 6 步：计算加法 E₁.val = 3 + 4 = 7', why: '先算左子树 3 + 4，得到 7。', ruleIdx: 0, focusNodes: ['e1','e2','t4'], set: { e1: { text: 'val=7', kind: 'syn' } }, flows: [{ from: 'e2', to: 'e1', kind: 'syn' }, { from: 't4', to: 'e1', kind: 'syn' }], formula: 'E₁.val = 3 + 4 = 7' },
            { phase: '图 2 · 标注', phaseKind: 'syn', title: '第 7 步：计算根结点 E.val = 7 - 5 = 2 ⇒ 标注树完成', why: '所有结点都标上属性值后，就是题目要的第 2 棵图（带标注语法分析树），结果为 2。', ruleIdx: 1, focusNodes: ['e0','e1','t5'], set: { e0: { text: 'val=2', kind: 'syn' } }, flows: [{ from: 'e1', to: 'e0', kind: 'syn' }, { from: 't5', to: 'e0', kind: 'syn' }], formula: 'E.val = 7 - 5 = 2' }
          ]
        }
      }
    },
    {
      id: 'q-ch06-031',
      label: '类型传递对比 (031)',
      qids: ['q-ch06-031'],
      kind: '综合 vs 继承',
      mode: 'tree',
      title: '纯综合属性 vs L-SDD 继承属性传类型（q-ch06-031）',
      desc: '切换下方两个样例，直观对比箭头方向：q-ch06-031 把 T 藏在底层 L→T id，绿色箭头一路向上（S-SDD）；经典 D→T L 则是琥珀色箭头先横向再向下（L-SDD）。',
      rules: [
        { num: 'S1', prod: 'D → L , id | L', action: 'D.type = L.type  [纯综合]' },
        { num: 'S2', prod: 'L → T id',       action: 'L.type = T.type  [纯综合]' },
        { num: 'S3', prod: 'T → int | real', action: 'T.type = int / real' },
        { num: 'L1', prod: 'D → T {L.in=T.type} L', action: 'L.in = T.type  [继承·左兄→右兄]' },
        { num: 'L2', prod: 'L → {L₁.in=L.in} L₁,id', action: 'L₁.in = L.in  [继承·父→子]' }
      ],
      defaultVariant: 'q-ch06-031 (纯综合)',
      variants: {
        'q-ch06-031 (纯综合)': {
          finalAnswer: 'real',
          viewBox: '0 0 640 250',
          preBuildTree: true,
          nodes: [
            { id: 'd', label: 'D', x: 320, y: 38 },
            { id: 'l', label: 'L', x: 225, y: 108 },
            { id: 'cm', label: ',', x: 325, y: 108, term: true },
            { id: 'id2', label: 'id (b)', x: 425, y: 108, term: true },
            { id: 't', label: 'T', x: 125, y: 176 },
            { id: 'id1', label: 'id (a)', x: 315, y: 176, term: true },
            { id: 'kw', label: 'real', x: 125, y: 228, term: true }
          ],
          edges: [['d','l'], ['d','cm'], ['d','id2'], ['l','t'], ['l','id1'], ['t','kw']],
          steps: [
            { title: '原题 q-ch06-031：real a, b（要求只用综合属性）', why: '注意文法把类型 T 放在最底层产生式 L → T id 中，因此类型信息可以完全自底向上汇总，不需要继承属性！', focusNodes: ['t','l','d'], formula: 'S-SDD：所有箭头都向上 ↑' },
            { title: 'T → real ⇒ T.type = real', why: '关键字 real 直接确定底层非终结符 T 的综合属性 type。', ruleIdx: 2, focusNodes: ['t','kw'], set: { t: { text: 'type=real', kind: 'syn' } }, flows: [{ from: 'kw', to: 't', kind: 'syn' }], formula: 'T.type = real' },
            { title: 'L → T id ⇒ L.type = T.type = real', why: '向上汇总到 L，归约时即可知道第一个变量 a 是 real。', ruleIdx: 1, focusNodes: ['l','t'], set: { l: { text: 'type=real', kind: 'syn' } }, flows: [{ from: 't', to: 'l', kind: 'syn' }], formula: 'L.type = T.type = real' },
            { title: 'D → L , id ⇒ D.type = L.type = real', why: '继续向上汇总到 D，整条声明的类型都通过纯综合属性拿到，属于 S-SDD。', ruleIdx: 0, focusNodes: ['d','l'], set: { d: { text: 'type=real', kind: 'syn' } }, flows: [{ from: 'l', to: 'd', kind: 'syn' }], formula: 'D.type = L.type = real' }
          ]
        },
        '对照 D→TL (继承 L-SDD)': {
          finalAnswer: 'int',
          viewBox: '0 0 640 250',
          preBuildTree: true,
          nodes: [
            { id: 'd', label: 'D', x: 320, y: 38 },
            { id: 't', label: 'T', x: 190, y: 108 },
            { id: 'l', label: 'L', x: 400, y: 108 },
            { id: 'kw', label: 'int', x: 190, y: 176, term: true },
            { id: 'l1', label: 'L₁', x: 315, y: 176 },
            { id: 'cm', label: ',', x: 400, y: 176, term: true },
            { id: 'id2', label: 'id (y)', x: 485, y: 176, term: true },
            { id: 'id1', label: 'id (x)', x: 315, y: 228, term: true }
          ],
          edges: [['d','t'], ['d','l'], ['t','kw'], ['l','l1'], ['l','cm'], ['l','id2'], ['l1','id1']],
          steps: [
            { title: '经典 L-SDD 对照：D → T L（int x, y）', why: '此时 T 和 L 是兄弟结点，L 的子树里没有 T，所以必须用继承属性 in 先横向传给 L，再向下传给 L₁！', focusNodes: ['t','l','l1'], formula: 'L-SDD：先左兄→右兄，再父→子' },
            { title: 'T → int ⇒ T.type = int（综合）', why: '先由关键字向上算出左兄弟 T 的综合属性 T.type = int。', ruleIdx: 2, focusNodes: ['t','kw'], set: { t: { text: 'type=int', kind: 'syn' } }, flows: [{ from: 'kw', to: 't', kind: 'syn' }], formula: 'T.type = int' },
            { phase: '继承 · 横传', phaseKind: 'inh', title: '左兄弟传右兄弟：L.in = T.type = int', why: 'L 只依赖左侧兄弟 T，符合 L-SDD！写成 SDT 时动作 { L.in = T.type } 必须紧靠在 L 之前。', ruleIdx: 3, focusNodes: ['t','l'], set: { l: { text: 'in=int', kind: 'inh' } }, flows: [{ from: 't', to: 'l', kind: 'inh' }], formula: 'D → T  { L.in = T.type }  L' },
            { phase: '继承 · 下传', phaseKind: 'inh', title: '父结点传子结点：L₁.in = L.in = int', why: '父结点把继承属性继续向下传给 L₁，从而 x 和 y 都登记为 int。', ruleIdx: 4, focusNodes: ['l','l1'], set: { l1: { text: 'in=int', kind: 'inh' } }, flows: [{ from: 'l', to: 'l1', kind: 'inh' }], formula: 'L → { L₁.in = L.in }  L₁ , id' }
          ]
        }
      }
    },
    {
      id: 'q-ch06-006',
      label: '伪装运算符 (006/025/026)',
      qids: ['q-ch06-006', 'q-ch06-025', 'q-ch06-026'],
      kind: '选择题高频陷阱',
      mode: 'tree',
      title: '伪装运算符优先级求值（q-ch06-006 / 025 / 026）',
      desc: '# 在更深的 T 层（离叶子更近 = 优先级更高）且语义是加法；^ 在外层 E 且语义是乘法。绝不套常规数学“先乘后加”！',
      rules: [
        { num: '①', prod: 'E → E₁ ^ T', action: 'E.val = E₁.val * T.val   [后算乘法]' },
        { num: '②', prod: 'E → T',      action: 'E.val = T.val' },
        { num: '③', prod: 'T → T₁ # n', action: 'T.val = T₁.val + n.val   [先算加法]' },
        { num: '④', prod: 'T → n',      action: 'T.val = n.val' }
      ],
      defaultVariant: '3^3#4 (006)',
      variants: {
        '3^3#4 (006)': {
          finalAnswer: '21',
          viewBox: '0 0 640 265',
          preBuildTree: true,
          nodes: [
            { id: 'e0', label: 'E', x: 320, y: 32 },
            { id: 'e1', label: 'E₁', x: 185, y: 94 },
            { id: 'op1', label: '^ (×)', x: 300, y: 94, term: true },
            { id: 't2', label: 'T', x: 435, y: 94 },
            { id: 't1', label: 'T', x: 185, y: 158 },
            { id: 't3', label: 'T₁', x: 355, y: 158 },
            { id: 'op2', label: '# (+)', x: 440, y: 158, term: true },
            { id: 'n4', label: '4', x: 525, y: 158, term: true },
            { id: 'n3a', label: '3', x: 185, y: 222, term: true },
            { id: 'n3b', label: '3', x: 355, y: 222, term: true }
          ],
          edges: [['e0','e1'],['e0','op1'],['e0','t2'],['e1','t1'],['t1','n3a'],['t2','t3'],['t2','op2'],['t2','n4'],['t3','n3b']],
          steps: [
            { title: 'q-ch06-006：看层次定括号 3 ^ (3 # 4)', why: '因为 # 写在 T 层、^ 写在 E 层，语法树把 3 # 4 绑在同一棵更深的 T 子树里，必须先算 #！', focusNodes: ['op2','t2'], formula: '3 ^ 3 # 4  =  3 * (3 + 4)', warn: '误套先乘后加会错算成 (3*3)+4 = 13。' },
            { title: '底层叶子取词法值', why: '左边 3 传给 T，右边 3 传给 T₁，4 直接作为 n.val = 4。', ruleIdx: 3, focusNodes: ['t1','t3'], set: { t1: { text: 'val=3', kind: 'syn' }, t3: { text: 'val=3', kind: 'syn' } }, flows: [{ from: 'n3a', to: 't1', kind: 'syn' }, { from: 'n3b', to: 't3', kind: 'syn' }], formula: 'T.val = 3,  T₁.val = 3' },
            { title: '先算深层 T：3 # 4 = 3 + 4 = 7', why: '按规则 ③ 把 # 替换成常规加法：3 + 4 = 7。同时左侧 E₁ → T 得 3。', ruleIdx: 2, focusNodes: ['t2','t3','n4'], set: { t2: { text: 'val=7', kind: 'syn' }, e1: { text: 'val=3', kind: 'syn' } }, flows: [{ from: 't3', to: 't2', kind: 'syn' }, { from: 'n4', to: 't2', kind: 'syn' }, { from: 't1', to: 'e1', kind: 'syn' }], formula: 'T.val = 3 + 4 = 7' },
            { title: '最后算顶层 E：3 ^ 7 = 3 * 7 = 21', why: '按规则 ① 把 ^ 替换成常规乘法：3 * 7 = 21（选 B）。', ruleIdx: 0, focusNodes: ['e0','e1','t2'], set: { e0: { text: 'val=21', kind: 'syn' } }, flows: [{ from: 'e1', to: 'e0', kind: 'syn' }, { from: 't2', to: 'e0', kind: 'syn' }], formula: 'E.val = 3 * 7 = 21' }
          ]
        },
        '1^2^3#4 (025)': {
          finalAnswer: '14',
          viewBox: '0 0 640 265',
          preBuildTree: true,
          nodes: [
            { id: 'e0', label: 'E', x: 345, y: 30 },
            { id: 'e1', label: 'E₁', x: 190, y: 92 },
            { id: 'opb', label: '^ (×)', x: 335, y: 92, term: true },
            { id: 'tr', label: 'T', x: 480, y: 92 },
            { id: 'e2', label: 'E₂', x: 80, y: 158 },
            { id: 'opa', label: '^ (×)', x: 185, y: 158, term: true },
            { id: 'tm', label: 'T', x: 275, y: 158 },
            { id: 't3', label: 'T₁', x: 390, y: 158 },
            { id: 'oph', label: '# (+)', x: 490, y: 158, term: true },
            { id: 'n4', label: '4', x: 575, y: 158, term: true },
            { id: 'n1', label: '1', x: 80, y: 222, term: true },
            { id: 'n2', label: '2', x: 275, y: 222, term: true },
            { id: 'n3', label: '3', x: 390, y: 222, term: true }
          ],
          edges: [['e0','e1'],['e0','opb'],['e0','tr'],['e1','e2'],['e1','opa'],['e1','tm'],['tr','t3'],['tr','oph'],['tr','n4'],['e2','n1'],['tm','n2'],['t3','n3']],
          steps: [
            { title: 'q-ch06-025：加括号 (1 ^ 2) ^ (3 # 4)', why: '两个 ^ 在 E 层左递归所以左结合，# 在更深的 T 层最先算。', focusNodes: ['opa','oph'], formula: '(1 * 2) * (3 + 4)', warn: '误套常规优先级会错算成 (1*2*3)+4 = 10。' },
            { title: '叶子赋值：1、2、3', why: '分别由 T → n 和 E → T 得到叶子数值。', ruleIdx: 3, focusNodes: ['e2','tm','t3'], set: { e2: { text: 'val=1', kind: 'syn' }, tm: { text: 'val=2', kind: 'syn' }, t3: { text: 'val=3', kind: 'syn' } }, formula: 'E₂=1, T=2, T₁=3' },
            { title: '左子树 1 ^ 2 = 2，右子树 3 # 4 = 7', why: '左边算乘法 1*2 = 2；右边算加法 3+4 = 7。', ruleIdx: 2, focusNodes: ['e1','tr'], set: { e1: { text: 'val=2', kind: 'syn' }, tr: { text: 'val=7', kind: 'syn' } }, flows: [{ from: 'e2', to: 'e1', kind: 'syn' }, { from: 'tm', to: 'e1', kind: 'syn' }, { from: 't3', to: 'tr', kind: 'syn' }, { from: 'n4', to: 'tr', kind: 'syn' }], formula: 'E₁ = 1*2 = 2,  T = 3+4 = 7' },
            { title: '顶层 E：2 ^ 7 = 2 * 7 = 14', why: '最终结果 14（选 C）。', ruleIdx: 0, focusNodes: ['e0','e1','tr'], set: { e0: { text: 'val=14', kind: 'syn' } }, flows: [{ from: 'e1', to: 'e0', kind: 'syn' }, { from: 'tr', to: 'e0', kind: 'syn' }], formula: 'E.val = 2 * 7 = 14' }
          ]
        },
        '2^3#4 (026)': {
          finalAnswer: '14',
          viewBox: '0 0 640 265',
          preBuildTree: true,
          nodes: [
            { id: 'e0', label: 'E', x: 320, y: 32 },
            { id: 'e1', label: 'E₁', x: 185, y: 94 },
            { id: 'op1', label: '^ (×)', x: 300, y: 94, term: true },
            { id: 't2', label: 'T', x: 435, y: 94 },
            { id: 't1', label: 'T', x: 185, y: 158 },
            { id: 't3', label: 'T₁', x: 355, y: 158 },
            { id: 'op2', label: '# (+)', x: 440, y: 158, term: true },
            { id: 'n4', label: '4', x: 525, y: 158, term: true },
            { id: 'n2', label: '2', x: 185, y: 222, term: true },
            { id: 'n3', label: '3', x: 355, y: 222, term: true }
          ],
          edges: [['e0','e1'],['e0','op1'],['e0','t2'],['e1','t1'],['t1','n2'],['t2','t3'],['t2','op2'],['t2','n4'],['t3','n3']],
          steps: [
            { title: 'q-ch06-026：看层次定括号 2 ^ (3 # 4)', why: '与 q-ch06-006 同构，# 在 T 层先算加法。', focusNodes: ['op2','t2'], formula: '2 ^ 3 # 4  =  2 * (3 + 4)', warn: '常见错选项 A（10）来自误算 (2*3)+4。' },
            { title: '底层叶子取词法值：2、3', why: '按 T → n 取词法值。', ruleIdx: 3, focusNodes: ['t1','t3'], set: { t1: { text: 'val=2', kind: 'syn' }, t3: { text: 'val=3', kind: 'syn' } }, flows: [{ from: 'n2', to: 't1', kind: 'syn' }, { from: 'n3', to: 't3', kind: 'syn' }], formula: 'T.val = 2,  T₁.val = 3' },
            { title: '先算深层 T：3 # 4 = 3 + 4 = 7', why: '右边 T = 7，左边 E₁ = 2。', ruleIdx: 2, focusNodes: ['t2','e1'], set: { t2: { text: 'val=7', kind: 'syn' }, e1: { text: 'val=2', kind: 'syn' } }, flows: [{ from: 't3', to: 't2', kind: 'syn' }, { from: 'n4', to: 't2', kind: 'syn' }, { from: 't1', to: 'e1', kind: 'syn' }], formula: 'T.val = 3 + 4 = 7' },
            { title: '顶层 E：2 ^ 7 = 2 * 7 = 14', why: '最终结果 14（选 C）。', ruleIdx: 0, focusNodes: ['e0','e1','t2'], set: { e0: { text: 'val=14', kind: 'syn' } }, flows: [{ from: 'e1', to: 'e0', kind: 'syn' }, { from: 't2', to: 'e0', kind: 'syn' }], formula: 'E.val = 2 * 7 = 14' }
          ]
        }
      }
    }
  ];

  // Map question ID -> { presetId, variant? }
  const QUESTION_PRESET_MAP = {
    'q-ch06-032': { presetId: 'q-ch06-032', variant: '(a,(a))' },
    'q-ch06-005': { presetId: 'q-ch06-032', variant: '(a,(a))' },
    'q-ch06-028': { presetId: 'q-ch06-028' },
    'q-ch06-029': { presetId: 'q-ch06-029' },
    'q-ch06-030': { presetId: 'q-ch06-030' },
    'q-ch06-031': { presetId: 'q-ch06-031', variant: 'q-ch06-031 (纯综合)' },
    'q-ch06-006': { presetId: 'q-ch06-006', variant: '3^3#4 (006)' },
    'q-ch06-025': { presetId: 'q-ch06-006', variant: '1^2^3#4 (025)' },
    'q-ch06-026': { presetId: 'q-ch06-006', variant: '2^3#4 (026)' }
  };

  function renderTreeSvg(vSpec, frame) {
    const nodeMap = new Map(vSpec.nodes.map((n) => [n.id, n]));
    const shownN = new Set(frame.shownNodes);
    const shownE = new Set(frame.shownEdges);
    const focus = new Set(frame.focusNodes);
    const freshB = new Set(frame.newBadges);

    const edgesSvg = vSpec.edges
      .filter(([a, b]) => shownE.has(a + '->' + b))
      .map(([a, b]) => {
        const na = nodeMap.get(a), nb = nodeMap.get(b);
        return '<line x1="' + na.x + '" y1="' + (na.y + 14) + '" x2="' + nb.x + '" y2="' + (nb.y - 14) + '" stroke="var(--border-strong)" stroke-width="1.6"/>';
      }).join('');

    const flowsSvg = (frame.flows || []).map((fl) => {
      const a = nodeMap.get(fl.from), b = nodeMap.get(fl.to);
      if (!a || !b) return '';
      const isInh = fl.kind === 'inh';
      const color = isInh ? 'var(--amber)' : 'var(--emerald)';
      const marker = isInh ? 'sddArrInh' : 'sddArrSyn';
      const mx = (a.x + b.x) / 2 + (Math.abs(a.y - b.y) < 12 ? 0 : (a.x <= b.x ? -18 : 18));
      const my = (a.y + b.y) / 2 + (Math.abs(a.y - b.y) < 12 ? -24 : 0);
      return '<path d="M ' + a.x + ' ' + a.y + ' Q ' + mx + ' ' + my + ' ' + b.x + ' ' + b.y + '" fill="none" stroke="' + color + '" stroke-width="2.6" class="sdd-flow-path" marker-end="url(#' + marker + ')"/>';
    }).join('');

    const nodesSvg = vSpec.nodes.filter((n) => shownN.has(n.id)).map((n) => {
      const isFoc = focus.has(n.id);
      const b = frame.badges[n.id];
      const w = Math.max(40, n.label.length * 10 + 18);
      const fill = n.term
        ? 'var(--bg-subtle)'
        : (isFoc ? 'var(--primary-soft)' : 'var(--bg-surface)');
      const stroke = isFoc ? 'var(--primary)' : (n.term ? 'var(--border-strong)' : 'var(--border-strong)');
      const sw = isFoc ? 2.4 : 1.4;
      let badgeSvg = '';
      if (b) {
        const bw = Math.max(46, b.text.length * 7.6 + 14);
        const bx = n.x + w / 2 + 4;
        const by = n.y - 11;
        const isInh = b.kind === 'inh';
        const bFill = isInh ? 'var(--amber-soft)' : 'var(--emerald-soft)';
        const bStroke = isInh ? 'var(--amber)' : 'var(--emerald)';
        const bTxt = isInh ? 'var(--amber)' : 'var(--emerald-ink)';
        const safeBx = bx + bw > 634 ? (n.x - w / 2 - bw - 4) : bx;
        badgeSvg = '<g class="' + (freshB.has(n.id) ? 'sdd-badge-pop' : '') + '">' +
          '<rect x="' + safeBx + '" y="' + by + '" width="' + bw + '" height="20" rx="5" fill="' + bFill + '" stroke="' + bStroke + '" stroke-width="1.4"/>' +
          '<text x="' + (safeBx + bw / 2) + '" y="' + (by + 14) + '" text-anchor="middle" fill="' + bTxt + '" font-size="12" font-weight="700" font-family="ui-monospace, monospace">' + esc(b.text) + '</text>' +
        '</g>';
      }
      return '<g>' +
        '<rect x="' + (n.x - w / 2) + '" y="' + (n.y - 14) + '" width="' + w + '" height="28" rx="' + (n.term ? 6 : 14) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>' +
        '<text x="' + n.x + '" y="' + (n.y + 5) + '" text-anchor="middle" fill="var(--text-primary)" font-size="13" font-weight="' + (n.term ? 600 : 700) + '" font-family="ui-monospace, monospace">' + esc(n.label) + '</text>' +
        badgeSvg +
      '</g>';
    }).join('');

    return '<svg viewBox="' + vSpec.viewBox + '" class="sdd-svg" role="img" aria-label="带标注语法分析树">' +
      '<defs>' +
        '<marker id="sddArrSyn" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1L10 5L0 9z" fill="var(--emerald)"/></marker>' +
        '<marker id="sddArrInh" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 1L10 5L0 9z" fill="var(--amber)"/></marker>' +
      '</defs>' +
      edgesSvg + flowsSvg + nodesSvg +
    '</svg>';
  }

  function renderLrStage(frame) {
    const tape = [...frame.input].map((ch, i) => {
      const cls = i === frame.pos ? 'is-cur' : (i < frame.pos ? 'is-done' : '');
      return '<span class="' + cls + '">' + esc(ch) + '</span>';
    }).join('');

    const popStart = frame.states.length - frame.popCount;
    const stackCols = frame.states.map((st, i) => {
      const isPop = frame.popCount > 0 && i >= popStart;
      const isTop = i === frame.states.length - 1;
      return '<div class="sdd-slot' + (isPop ? ' is-pop' : (isTop ? ' is-top' : '')) + '">' +
        '<span class="sdd-slot__val">' + esc(frame.vals[i]) + '</span>' +
        '<span class="sdd-slot__sym">' + esc(frame.syms[i]) + '</span>' +
        '<span class="sdd-slot__st">' + st + '</span>' +
      '</div>';
    }).join('');

    const pushPreview = frame.pushed && frame.nextPush
      ? '<span class="sdd-push-arr">⇒ 压入</span><div class="sdd-slot is-new"><span class="sdd-slot__val">' + esc(frame.nextPush.val) + '</span><span class="sdd-slot__sym">' + esc(frame.nextPush.sym) + '</span><span class="sdd-slot__st">' + frame.nextPush.st + '</span></div>'
      : '';

    const actCols = ['(', ')', 'a', ',', '#'];
    const goCols = ['S', 'L'];
    const lrTbl = '<table class="sdd-lrtbl"><thead><tr><th>状态</th>' +
      actCols.map((c) => '<th>' + esc(c) + '</th>').join('') +
      goCols.map((c) => '<th class="is-go">' + esc(c) + '</th>').join('') +
      '</tr></thead><tbody>' +
      [0,1,2,3,4,5,6,7,8].map((r) =>
        '<tr><th>' + r + '</th>' +
        actCols.map((c) => {
          const v = (LR_ACTION[r] && LR_ACTION[r][c]) || '';
          const hit = frame.hitRow === r && frame.hitCol === c;
          return '<td class="' + (hit ? 'is-hit' : '') + '">' + esc(v || '·') + '</td>';
        }).join('') +
        goCols.map((c) => {
          const v = LR_GOTO[r] && LR_GOTO[r][c];
          const hit = frame.gotoHit && frame.gotoHit[0] === r && frame.gotoHit[1] === c;
          return '<td class="is-go' + (hit ? ' is-gohit' : '') + '">' + (v !== undefined ? v : '·') + '</td>';
        }).join('') +
        '</tr>'
      ).join('') +
      '</tbody></table>';

    const histRows = frame.history.map((h, i) =>
      '<tr class="' + (i === frame.history.length - 1 ? 'is-cur' : '') + '">' +
        '<td>' + h.step + '</td><td>' + esc(h.states) + '</td><td>' + esc(h.syms) + '</td><td>' + esc(h.rem) + '</td><td>' + esc(h.vals) + '</td><td>' + esc(h.act) + '</td>' +
      '</tr>'
    ).join('');

    return '<div class="sdd-lr">' +
      '<div class="sdd-tape-row"><span class="sdd-lbl">输入带</span><div class="sdd-tape">' + tape + '</div></div>' +
      '<div class="sdd-stack-row">' +
        '<div class="sdd-slot-legend"><span>num</span><span>符号</span><span>状态</span></div>' +
        '<div class="sdd-slots">' + stackCols + pushPreview + '</div>' +
      '</div>' +
      '<div class="sdd-lr-split">' +
        '<div class="sdd-scroll">' + lrTbl + '</div>' +
        '<div class="sdd-scroll"><table class="sdd-hist"><thead><tr><th>步</th><th>状态栈</th><th>符号栈</th><th>剩余输入</th><th>属性栈 num</th><th>动作</th></tr></thead><tbody>' + histRows + '</tbody></table></div>' +
      '</div>' +
    '</div>';
  }

  class SddLab extends HTMLElement {
    connectedCallback() {
      if (this._mounted) return;
      this._mounted = true;
      this.state = {
        presetId: PRESETS[0].id,
        variant: PRESETS[0].inputs[0],
        frames: [],
        cursor: 0,
        speed: 1700,
        timer: null
      };

      this.innerHTML =
        '<div class="sdd-head">' +
          '<div>' +
            '<h2>SDD 语法制导翻译 · 动画实验室</h2>' +
            '<p>覆盖第 6 章 9 道原题：LR 扩展语义栈、带标注语法树、综合与继承属性流向、伪装运算符求值</p>' +
          '</div>' +
          '<span class="sdd-kind" data-kind></span>' +
        '</div>' +
        '<div class="sdd-presets" data-presets role="group" aria-label="SDD 题型预设"></div>' +
        '<div class="sdd-subbar">' +
          '<p class="sdd-desc" data-desc></p>' +
          '<div class="sdd-variants" data-variants></div>' +
        '</div>' +
        '<div class="sdd-controls">' +
          '<div class="sdd-row">' +
            '<button type="button" class="btn btn--ghost btn--sm" data-reset>重置</button>' +
            '<button type="button" class="btn btn--secondary btn--sm" data-prev>上一步</button>' +
            '<button type="button" class="btn btn--primary btn--sm" data-play>自动播放</button>' +
            '<button type="button" class="btn btn--secondary btn--sm" data-next>下一步</button>' +
            '<button type="button" class="btn btn--ghost btn--sm" data-end>看终局</button>' +
          '</div>' +
          '<div class="sdd-row sdd-meta">' +
            '<label class="sdd-speed">速度<select class="field-select" data-speed>' +
              '<option value="2800">慢</option>' +
              '<option value="1700" selected>中</option>' +
              '<option value="850">快</option>' +
            '</select></label>' +
            '<output class="sdd-counter mono" data-counter></output>' +
          '</div>' +
        '</div>' +
        '<input type="range" class="sdd-slider" min="0" max="0" value="0" aria-label="动画进度" data-slider />' +
        '<div class="sdd-body">' +
          '<section class="sdd-stage-card" aria-live="polite">' +
            '<div class="sdd-stage-top">' +
              '<span class="sdd-phase" data-phase></span>' +
              '<span class="sdd-formula mono" data-formula></span>' +
            '</div>' +
            '<h3 class="sdd-title" data-title></h3>' +
            '<div class="sdd-canvas" data-canvas></div>' +
            '<p class="sdd-why" data-why></p>' +
            '<div class="sdd-warn" data-warn hidden></div>' +
          '</section>' +
          '<aside class="sdd-rules-card">' +
            '<h4>产生式与语义规则</h4>' +
            '<div class="sdd-rules" data-rules></div>' +
            '<div class="sdd-legend">' +
              '<span><i class="is-syn"></i>绿色：综合属性（向上汇总）</span>' +
              '<span><i class="is-inh"></i>琥珀：继承属性 / 易错点</span>' +
            '</div>' +
          '</aside>' +
        '</div>';

      this._wire();
      this._loadPreset(PRESETS[0].id, PRESETS[0].inputs[0]);
    }

    disconnectedCallback() { this._stop(); }
    _q(s) { return this.querySelector(s); }

    selectQuestion(qid) {
      const m = QUESTION_PRESET_MAP[qid];
      if (!m) return false;
      this._loadPreset(m.presetId, m.variant);
      return true;
    }

    _stop() {
      if (this.state && this.state.timer) {
        clearInterval(this.state.timer);
        this.state.timer = null;
      }
      const btn = this._q('[data-play]');
      if (btn && this.state && this.state.frames.length) {
        btn.textContent = this.state.cursor >= this.state.frames.length - 1 ? '重新播放' : '自动播放';
      }
    }

    _loadPreset(presetId, variant) {
      this._stop();
      const p = PRESETS.find((x) => x.id === presetId) || PRESETS[0];
      this.state.presetId = p.id;
      if (p.mode === 'lr') {
        this.state.variant = (variant && p.inputs.includes(variant)) ? variant : p.inputs[0];
        this.state.frames = runLrSdd(this.state.variant).frames;
      } else {
        const keys = Object.keys(p.variants);
        this.state.variant = (variant && p.variants[variant]) ? variant : p.defaultVariant || keys[0];
        this.state.frames = buildTreeFrames(p.variants[this.state.variant]);
      }
      this.state.cursor = 0;
      const sl = this._q('[data-slider]');
      sl.max = String(Math.max(0, this.state.frames.length - 1));
      sl.value = '0';
      this._render();
    }

    _wire() {
      this._q('[data-reset]').onclick = () => { this._stop(); this.state.cursor = 0; this._render(); };
      this._q('[data-prev]').onclick = () => { this._stop(); if (this.state.cursor > 0) { this.state.cursor--; this._render(); } };
      this._q('[data-next]').onclick = () => { this._stop(); if (this.state.cursor < this.state.frames.length - 1) { this.state.cursor++; this._render(); } };
      this._q('[data-end]').onclick = () => { this._stop(); this.state.cursor = this.state.frames.length - 1; this._render(); };
      this._q('[data-play]').onclick = () => {
        if (this.state.timer) { this._stop(); return; }
        if (this.state.cursor >= this.state.frames.length - 1) { this.state.cursor = 0; this._render(); }
        this.state.timer = setInterval(() => {
          if (this.state.cursor < this.state.frames.length - 1) { this.state.cursor++; this._render(); }
          else this._stop();
        }, this.state.speed);
        this._q('[data-play]').textContent = '暂停';
      };
      this._q('[data-speed]').onchange = (e) => {
        this.state.speed = Number(e.target.value);
        if (this.state.timer) { this._stop(); this._q('[data-play]').click(); }
      };
      this._q('[data-slider]').oninput = (e) => { this._stop(); this.state.cursor = Number(e.target.value); this._render(); };
      this.addEventListener('keydown', (e) => {
        const tag = e.target && e.target.tagName;
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
        if (e.key === 'ArrowLeft') { e.preventDefault(); this._q('[data-prev]').click(); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); this._q('[data-next]').click(); }
      });
    }

    _render() {
      const p = PRESETS.find((x) => x.id === this.state.presetId);
      const f = this.state.frames[this.state.cursor];
      const total = this.state.frames.length;

      this._q('[data-kind]').textContent = p.kind;
      this._q('[data-desc]').textContent = p.desc;
      this._q('[data-counter]').textContent = (this.state.cursor + 1) + ' / ' + total;
      this._q('[data-slider]').value = String(this.state.cursor);
      this._q('[data-prev]').disabled = this.state.cursor <= 0;
      this._q('[data-next]').disabled = this.state.cursor >= total - 1;
      if (!this.state.timer) this._q('[data-play]').textContent = this.state.cursor >= total - 1 ? '重新播放' : '自动播放';

      const pb = this._q('[data-presets]');
      pb.innerHTML = PRESETS.map((it) =>
        '<button type="button" class="sdd-pill' + (it.id === p.id ? ' is-active' : '') + '" data-p="' + it.id + '">' + esc(it.label) + '</button>'
      ).join('');
      pb.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => this._loadPreset(b.dataset.p); });

      const vb = this._q('[data-variants]');
      const vList = p.mode === 'lr' ? p.inputs : Object.keys(p.variants);
      if (vList.length > 1) {
        vb.innerHTML = '<span class="sdd-lbl">切换样例</span>' + vList.map((vk) =>
          '<button type="button" class="sdd-var' + (vk === this.state.variant ? ' is-active' : '') + '" data-v="' + esc(vk) + '">' + esc(vk) + '</button>'
        ).join('');
        vb.querySelectorAll('[data-v]').forEach((b) => { b.onclick = () => this._loadPreset(p.id, b.dataset.v); });
      } else {
        vb.innerHTML = '';
      }

      const ph = this._q('[data-phase]');
      if (f.mode === 'lr') {
        ph.textContent = f.output !== null ? '接受 · 输出 ' + f.output : (f.pushed ? '归约并计算属性' : '移进');
        ph.className = 'sdd-phase ' + (f.output !== null || f.pushed ? 'is-syn' : 'is-build');
      } else {
        ph.textContent = f.phase;
        ph.className = 'sdd-phase is-' + f.phaseKind;
      }

      this._q('[data-formula]').textContent = f.formula || '';
      this._q('[data-title]').textContent = f.title;
      this._q('[data-why]').textContent = f.why;

      const warnEl = this._q('[data-warn]');
      if (f.warn) { warnEl.hidden = false; warnEl.textContent = '⚠ ' + f.warn; }
      else { warnEl.hidden = true; warnEl.textContent = ''; }

      const canvas = this._q('[data-canvas]');
      canvas.innerHTML = f.mode === 'lr' ? renderLrStage(f) : renderTreeSvg(p.variants[this.state.variant], f);

      this._q('[data-rules]').innerHTML = p.rules.map((r, i) =>
        '<div class="sdd-rule' + (f.ruleIdx === i ? ' is-hit' : '') + '">' +
          '<span class="sdd-rule__p mono"><b>' + esc(r.num) + '</b> ' + esc(r.prod) + '</span>' +
          '<span class="sdd-rule__a mono">{ ' + esc(r.action) + ' }</span>' +
        '</div>'
      ).join('');
    }
  }

  window.SddLabEngine = { PRESETS, QUESTION_PRESET_MAP, runLrSdd, buildTreeFrames };
  window.sddLabQuestionHasDemo = (qid) => Object.prototype.hasOwnProperty.call(QUESTION_PRESET_MAP, qid);
  customElements.define('sdd-lab', SddLab);
})();
