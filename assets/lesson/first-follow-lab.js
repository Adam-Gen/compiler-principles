(() => {
  'use strict';

  const EPS = 'ε';
  const CIRCLED = ['①','②','③','④','⑤','⑥','⑦','⑧','⑨','⑩','⑪','⑫','⑬','⑭','⑮','⑯','⑰','⑱','⑲','⑳'];
  const PHASE_META = [
    { id: 'nullable', num: '1', name: '可空集', sub: '谁能变 ε' },
    { id: 'first',    num: '2', name: 'FIRST 集', sub: '开头是谁' },
    { id: 'follow',   num: '3', name: 'FOLLOW 集', sub: '后面跟谁' },
    { id: 'select',   num: '4', name: 'SELECT 集', sub: '填表入口' }
  ];

  const PRESETS = [
    {
      id: 'ch05-025',
      label: '作业 q-ch05-025',
      desc: '出自往年作业第 30 页：M 与 S 间接可空、FOLLOW(L) 穿透 S 拿 o，被 o 挡住不拿 f。',
      demoHref: 'assets/lesson/q-ch05-025-demo.html',
      grammar: 'S -> M H | a\nH -> L S o | ε\nK -> d M L | ε\nL -> e H f\nM -> K | b L M'
    },
    {
      id: 'ch05-030',
      label: '习题课 q-ch05-030',
      desc: '出自 ch01-ch9习题课.pdf：展示 FOLLOW(M) 如何同时从右边终结符 d 和左部 A 的末尾继承 b。',
      grammar: 'S -> a H\nH -> a M d | d\nM -> A b | ε\nA -> a M | e'
    },
    {
      id: 'ch05-026',
      label: '作业 q-ch05-026',
      desc: "出自往年作业题（已消左递归）：展示 T 后面的 S' 可空时，FOLLOW(T) 同时拿走 * 并继承 #。",
      grammar: "S -> a T S'\nS' -> * a T S' | ε\nT -> + a T | ε"
    },
    {
      id: 'chain',
      label: '传递可空链',
      desc: '高频易错坑：A 经由 A → K → ε 间接可空；FIRST 与 FOLLOW 会连续穿透 A、B、C。',
      grammar: 'S -> A B C d\nA -> K | a\nK -> ε\nB -> b | ε\nC -> c | ε'
    },
    {
      id: 'expr',
      label: '经典表达式 G(E)',
      desc: "教材核心文法：包含括号、加乘优先级与 E' / T' 两个可空尾部，完整串联四步推导。",
      grammar: "E -> T E'\nE' -> + T E' | ε\nT -> F T'\nT' -> * F T' | ε\nF -> ( E ) | i"
    },
    {
      id: 'slide517',
      label: '课件例 5.17',
      desc: '对应下方《语法分析全过程》例题：在 Z → dAZ 中 Z 不可空，因此 # 不会进入 FOLLOW(A)。',
      grammar: 'Z -> d A Z | b A c\nA -> a A | e | ε'
    },
    {
      id: 'conflict',
      label: '非 LL(1) 冲突',
      desc: '无左递归、无左公因子却仍不是 LL(1)：A → ε 借来 FOLLOW(A)={a}，与 A → a 在列 a 冲突。',
      grammar: 'S -> A a | b\nA -> a | c | ε'
    }
  ];

  function ruleNum(idx) {
    return idx < CIRCLED.length ? CIRCLED[idx] : '(' + (idx + 1) + ')';
  }

  function esc(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatProd(p) {
    return p.lhs + ' → ' + (p.rhs.length ? p.rhs.join(' ') : EPS);
  }

  function parseGrammar(text) {
    const rawLines = String(text || '')
      .split(/\r?\n/)
      .map((line) => line.replace(/\/\/.*$/, '').trim())
      .filter(Boolean);
    if (!rawLines.length) {
      throw new Error('请至少输入一条产生式，例如 S -> a S | ε');
    }

    const entries = [];
    const ntOrder = [];
    const ntSet = new Set();

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i].replace(/′/g, "'");
      const m = line.match(/^(.+?)(?:->|→|::=)(.*)$/);
      if (!m) throw new Error('第 ' + (i + 1) + ' 行缺少箭头 -> 或 →：' + line);
      const lhs = m[1].trim();
      const rhsRaw = m[2].trim();
      if (!lhs) throw new Error('第 ' + (i + 1) + ' 行左部为空。');
      if (/\s/.test(lhs)) throw new Error('第 ' + (i + 1) + ' 行左部只能是一个非终结符：' + lhs);
      if (!ntSet.has(lhs)) {
        ntSet.add(lhs);
        ntOrder.push(lhs);
      }
      entries.push({ lhs, alts: rhsRaw.split('|').map((s) => s.trim()) });
    }

    const sortedNTs = [...ntOrder].sort((a, b) => b.length - a.length);
    const epsWords = new Set(['', 'ε', 'eps', 'epsilon', 'λ', "''", '""']);

    function tokenizeAlt(alt) {
      if (epsWords.has(alt)) return [];
      if (/\s/.test(alt)) {
        return alt.split(/\s+/).filter((p) => p && !epsWords.has(p));
      }
      if (alt === 'id' && !ntSet.has('i') && !ntSet.has('d')) return ['id'];
      const tokens = [];
      let pos = 0;
      while (pos < alt.length) {
        let matched = null;
        for (const nt of sortedNTs) {
          if (alt.startsWith(nt, pos)) { matched = nt; break; }
        }
        if (matched) {
          tokens.push(matched);
          pos += matched.length;
        } else {
          const ch = alt[pos++];
          if (ch !== 'ε' && ch !== 'λ') tokens.push(ch);
        }
      }
      return tokens;
    }

    const prods = [];
    const termOrder = [];
    const termSet = new Set();
    for (const entry of entries) {
      for (const alt of entry.alts) {
        const rhs = tokenizeAlt(alt);
        prods.push({ id: prods.length, lhs: entry.lhs, rhs });
        for (const sym of rhs) {
          if (!ntSet.has(sym) && sym !== EPS && !termSet.has(sym)) {
            termSet.add(sym);
            termOrder.push(sym);
          }
        }
      }
    }

    if (!prods.length) throw new Error('没有解析到有效的产生式。');
    return { start: ntOrder[0], nonterminals: ntOrder, ntSet, terminals: termOrder, termSet, prods };
  }

  function cloneState(nullable, first, follow, selectMap, selectDone) {
    const snapFirst = {};
    const snapFollow = {};
    for (const k of Object.keys(first)) snapFirst[k] = [...first[k]];
    for (const k of Object.keys(follow)) snapFollow[k] = [...follow[k]];
    return {
      nullable: [...nullable],
      first: snapFirst,
      follow: snapFollow,
      select: selectMap.map((arr) => [...arr]),
      selectDone: [...selectDone]
    };
  }

  function addUnique(arr, val) {
    if (arr.includes(val)) return false;
    arr.push(val);
    return true;
  }

  function buildDerivation(g, endSym) {
    const nullable = new Set();
    const first = {};
    const follow = {};
    for (const nt of g.nonterminals) {
      first[nt] = [];
      follow[nt] = [];
    }
    const selectMap = g.prods.map(() => []);
    const selectDone = g.prods.map(() => false);
    const selectMeta = g.prods.map(() => null);
    const prov = { nullable: {}, first: {}, follow: {}, select: {} };
    const steps = [];
    const pushStep = (spec) => steps.push({ ...spec, snap: cloneState(nullable, first, follow, selectMap, selectDone) });

    // 1. NULLABLE
    let round = 0;
    let changed = true;
    while (changed) {
      round += 1;
      changed = false;
      for (const p of g.prods) {
        const already = nullable.has(p.lhs);
        const tokenStates = p.rhs.map((sym) => !g.ntSet.has(sym) ? 'solid-term' : (nullable.has(sym) ? 'nullable' : 'unknown-nt'));
        const allNullable = p.rhs.length === 0 || p.rhs.every((sym) => g.ntSet.has(sym) && nullable.has(sym));

        if (allNullable && !already) {
          nullable.add(p.lhs);
          changed = true;
          const deps = p.rhs.filter((sym) => g.ntSet.has(sym));
          prov.nullable[p.lhs] = {
            prodIdx: p.id,
            deps,
            text: p.rhs.length === 0
              ? '产生式 ' + ruleNum(p.id) + ' ' + formatProd(p) + ' 直接推出空串 ' + EPS + '。'
              : '产生式 ' + ruleNum(p.id) + ' ' + formatProd(p) + ' 的右部符号 ' + deps.join('、') + ' 全都可空，所以 ' + p.lhs + ' 间接变空。'
          };
          pushStep({
            phase: 'nullable',
            round,
            changed: true,
            prodIdx: p.id,
            title: p.lhs + ' 标记为可空（能推出 ' + EPS + '）',
            why: p.rhs.length === 0
              ? '右部直接是 ' + EPS + '，' + p.lhs + ' 像一块可以变透明的玻璃，推导时能直接消失。'
              : '右部每个符号（' + deps.join('、') + '）都已可空。它们一起消失后，' + p.lhs + ' 也推出了 ' + EPS + '。',
            rule: p.rhs.length === 0 ? '可空规则 1：若 A → ε，则 A 可空。' : '可空规则 2：若 A → Y₁Y₂…Yₖ 且每个 Yᵢ 都可空，则 A 可空。',
            added: [{ kind: 'nullable', nt: p.lhs, sym: EPS }],
            visual: { type: 'nullable', prodIdx: p.id, tokenStates, allNullable: true, newlyMarked: true }
          });
        } else {
          let why = '';
          if (already) {
            why = p.lhs + ' 之前已确定可空，跳过这条产生式。';
          } else {
            const bi = tokenStates.findIndex((s) => s !== 'nullable');
            const blocker = p.rhs[bi];
            why = tokenStates[bi] === 'solid-term'
              ? '右部含终结符 ' + blocker + '，终结符不能消失，该产生式不能让 ' + p.lhs + ' 变空。'
              : '右部非终结符 ' + blocker + ' 目前尚不可空，若后续轮次它变空再回来重判。';
          }
          pushStep({
            phase: 'nullable',
            round,
            changed: false,
            prodIdx: p.id,
            title: '检查 ' + ruleNum(p.id) + ' ' + formatProd(p) + '（无新增）',
            why,
            rule: '反复扫描所有产生式，直到整整一轮没有新的非终结符变空。',
            added: [],
            visual: { type: 'nullable', prodIdx: p.id, tokenStates, allNullable, newlyMarked: false }
          });
        }
      }
      if (!changed) {
        pushStep({
          phase: 'nullable',
          round,
          changed: true,
          isSummary: true,
          prodIdx: null,
          title: '可空集收敛完成（共 ' + round + ' 轮）',
          why: nullable.size
            ? '第 ' + round + ' 轮无新增。最终可空非终结符：' + [...nullable].join('、') + '。求 FIRST 与 FOLLOW 时遇到它们可穿透继续看。'
            : '第 ' + round + ' 轮未发现可空非终结符，后续不会发生穿透。',
          rule: '不动点结束条件：连续一整轮扫描无新增元素。',
          added: [],
          visual: { type: 'summary', items: [...nullable] }
        });
      }
    }

    // 2. FIRST
    round = 0;
    changed = true;
    while (changed) {
      round += 1;
      changed = false;
      for (const p of g.prods) {
        const addedHere = [];
        const scanned = [];
        let stoppedAt = -1;
        const throughNTs = [];

        if (p.rhs.length === 0) {
          if (addUnique(first[p.lhs], EPS)) {
            changed = true;
            addedHere.push({ kind: 'first', nt: p.lhs, sym: EPS });
            prov.first[p.lhs + '::' + EPS] = {
              prodIdx: p.id,
              fromKind: 'eps',
              fromNt: null,
              text: '产生式 ' + ruleNum(p.id) + ' ' + formatProd(p) + ' 直接推出 ' + EPS + '，放入 FIRST(' + p.lhs + ')。'
            };
          }
        } else {
          let allPass = true;
          for (let i = 0; i < p.rhs.length; i++) {
            const sym = p.rhs[i];
            const symAdded = [];
            if (!g.ntSet.has(sym)) {
              if (addUnique(first[p.lhs], sym)) {
                changed = true;
                symAdded.push(sym);
                addedHere.push({ kind: 'first', nt: p.lhs, sym });
                prov.first[p.lhs + '::' + sym] = {
                  prodIdx: p.id,
                  fromKind: 'terminal',
                  fromNt: null,
                  text: throughNTs.length
                    ? '在 ' + ruleNum(p.id) + ' ' + formatProd(p) + ' 中，穿透可空的 ' + throughNTs.join('、') + ' 后遇到终结符 ' + sym + '。'
                    : '在 ' + ruleNum(p.id) + ' ' + formatProd(p) + ' 中，最左符号就是终结符 ' + sym + '。'
                };
              }
              scanned.push({ idx: i, sym, pass: false, added: symAdded });
              stoppedAt = i;
              allPass = false;
              break;
            }
            for (const t of first[sym]) {
              if (t === EPS) continue;
              if (addUnique(first[p.lhs], t)) {
                changed = true;
                symAdded.push(t);
                addedHere.push({ kind: 'first', nt: p.lhs, sym: t });
                prov.first[p.lhs + '::' + t] = {
                  prodIdx: p.id,
                  fromKind: 'first',
                  fromNt: sym,
                  text: throughNTs.length
                    ? '在 ' + ruleNum(p.id) + ' ' + formatProd(p) + ' 中，穿透可空的 ' + throughNTs.join('、') + ' 后，从 FIRST(' + sym + ') 引入 ' + t + '。'
                    : '在 ' + ruleNum(p.id) + ' ' + formatProd(p) + ' 中，从最左非终结符 FIRST(' + sym + ') 引入 ' + t + '。'
                };
              }
            }
            const canPass = nullable.has(sym);
            scanned.push({ idx: i, sym, pass: canPass, added: symAdded });
            if (canPass) {
              throughNTs.push(sym);
            } else {
              stoppedAt = i;
              allPass = false;
              break;
            }
          }
          if (allPass && addUnique(first[p.lhs], EPS)) {
            changed = true;
            addedHere.push({ kind: 'first', nt: p.lhs, sym: EPS });
            prov.first[p.lhs + '::' + EPS] = {
              prodIdx: p.id,
              fromKind: 'all-nullable',
              fromNt: null,
              text: '在 ' + ruleNum(p.id) + ' ' + formatProd(p) + ' 中，右部符号 ' + throughNTs.join('、') + ' 全都可空，把 ' + EPS + ' 加入 FIRST(' + p.lhs + ')。'
            };
          }
        }

        const hasChange = addedHere.length > 0;
        const addedSyms = addedHere.map((a) => a.sym);
        let why = '';
        if (p.rhs.length === 0) {
          why = hasChange
            ? '产生式直接推出 ' + EPS + '，放入 FIRST(' + p.lhs + ')。注意 ' + EPS + ' 只允许出现在 FIRST 中。'
            : EPS + ' 已在 FIRST(' + p.lhs + ') 中，无需重复加入。';
        } else if (stoppedAt >= 0) {
          const stopper = p.rhs[stoppedAt];
          const passed = scanned.filter((s) => s.pass).map((s) => s.sym);
          const prefix = passed.length ? '前面 ' + passed.join('、') + ' 可空，视线透明穿过它们，' : '从最左符号开始看，';
          const stopMsg = g.ntSet.has(stopper) ? '到 ' + stopper + ' 被挡住（不可空），停止右看。' : '到终结符 ' + stopper + ' 被挡住，立刻停下。';
          const suffix = hasChange ? '将 { ' + addedSyms.join(', ') + ' } 加入 FIRST(' + p.lhs + ')。' : '本步无新符号可加入。';
          why = prefix + stopMsg + suffix;
        } else {
          why = '右部 ' + p.rhs.join('、') + ' 全都可空，视线一路穿到底。' +
            (hasChange ? '新增 { ' + addedSyms.join(', ') + ' } 到 FIRST(' + p.lhs + ')。' : '所需符号已全部在 FIRST(' + p.lhs + ') 中。');
        }

        pushStep({
          phase: 'first',
          round,
          changed: hasChange,
          prodIdx: p.id,
          title: hasChange ? 'FIRST(' + p.lhs + ') 新增 ' + addedSyms.join('、') : '扫描 ' + ruleNum(p.id) + ' ' + formatProd(p) + '（无新增）',
          why,
          rule: p.rhs.length === 0
            ? 'FIRST 规则 2：若 X → ε，则 ε ∈ FIRST(X)。'
            : 'FIRST 规则 3：依次并入 FIRST(Yᵢ) − {ε}；若 Yᵢ 可空继续看 Yᵢ₊₁，全可空则加入 ε。',
          added: addedHere,
          visual: { type: 'first', prodIdx: p.id, scanned, stoppedAt, allPass: p.rhs.length === 0 || stoppedAt === -1 }
        });
      }
      if (!changed) {
        pushStep({
          phase: 'first',
          round,
          changed: true,
          isSummary: true,
          prodIdx: null,
          title: 'FIRST 集全部收敛（共 ' + round + ' 轮）',
          why: '第 ' + round + ' 轮无新首符加入。不变式核对：结束符 ' + endSym + ' 未进入任何 FIRST 集。',
          rule: '下一步进入 FOLLOW 阶段，利用 FIRST 集查看每个非终结符右边紧跟什么符号。',
          added: [],
          visual: { type: 'summary', items: g.nonterminals.map((nt) => 'FIRST(' + nt + ') = { ' + first[nt].join(', ') + ' }') }
        });
      }
    }

    // 3. FOLLOW
    addUnique(follow[g.start], endSym);
    prov.follow[g.start + '::' + endSym] = {
      prodIdx: null,
      fromKind: 'start',
      fromNt: null,
      text: g.start + ' 是开始符号，句子末尾紧跟结束符 ' + endSym + '，所以 ' + endSym + ' ∈ FOLLOW(' + g.start + ')。'
    };
    pushStep({
      phase: 'follow',
      round: 0,
      changed: true,
      prodIdx: null,
      title: '初始化：FOLLOW(' + g.start + ') 加入 ' + endSym,
      why: '开始符号 ' + g.start + ' 代表整句话，读完后紧跟输入结束符 ' + endSym + '。这是 FOLLOW 推导的第一个种子。',
      rule: 'FOLLOW 规则 1：将结束符 ' + endSym + ' 放入开始符号 FOLLOW(' + g.start + ')。',
      added: [{ kind: 'follow', nt: g.start, sym: endSym }],
      visual: { type: 'follow-init', start: g.start, endSym }
    });

    round = 0;
    changed = true;
    while (changed) {
      round += 1;
      changed = false;
      for (const p of g.prods) {
        for (let pos = 0; pos < p.rhs.length; pos++) {
          const B = p.rhs[pos];
          if (!g.ntSet.has(B)) continue;

          const addedHere = [];
          const betaScan = [];
          const throughNTs = [];
          let betaAllNullable = true;
          let stoppedAt = -1;

          for (let j = pos + 1; j < p.rhs.length; j++) {
            const sym = p.rhs[j];
            const symAdded = [];
            if (!g.ntSet.has(sym)) {
              if (addUnique(follow[B], sym)) {
                changed = true;
                symAdded.push(sym);
                addedHere.push({ kind: 'follow', nt: B, sym });
                prov.follow[B + '::' + sym] = {
                  prodIdx: p.id,
                  fromKind: 'terminal',
                  fromNt: null,
                  text: throughNTs.length
                    ? '在 ' + ruleNum(p.id) + ' ' + formatProd(p) + ' 中，' + B + ' 后面的 ' + throughNTs.join('、') + ' 可空消失，直接碰到终结符 ' + sym + '。'
                    : '在 ' + ruleNum(p.id) + ' ' + formatProd(p) + ' 中，终结符 ' + sym + ' 紧跟在 ' + B + ' 后面。'
                };
              }
              betaScan.push({ idx: j, sym, pass: false, added: symAdded });
              betaAllNullable = false;
              stoppedAt = j;
              break;
            }
            for (const t of first[sym]) {
              if (t === EPS) continue;
              if (addUnique(follow[B], t)) {
                changed = true;
                symAdded.push(t);
                addedHere.push({ kind: 'follow', nt: B, sym: t });
                prov.follow[B + '::' + t] = {
                  prodIdx: p.id,
                  fromKind: 'first',
                  fromNt: sym,
                  text: throughNTs.length
                    ? '在 ' + ruleNum(p.id) + ' ' + formatProd(p) + ' 中，穿透 ' + B + ' 后可空的 ' + throughNTs.join('、') + '，把 FIRST(' + sym + ') 的 ' + t + ' 加入 FOLLOW(' + B + ')。'
                    : '在 ' + ruleNum(p.id) + ' ' + formatProd(p) + ' 中，' + sym + ' 紧跟 ' + B + '，把 FIRST(' + sym + ') − {ε} 的 ' + t + ' 加入 FOLLOW(' + B + ')。'
                };
              }
            }
            const canPass = nullable.has(sym);
            betaScan.push({ idx: j, sym, pass: canPass, added: symAdded });
            if (canPass) {
              throughNTs.push(sym);
            } else {
              betaAllNullable = false;
              stoppedAt = j;
              break;
            }
          }

          const inheritedAdded = [];
          if (betaAllNullable && p.lhs !== B) {
            for (const t of follow[p.lhs]) {
              if (addUnique(follow[B], t)) {
                changed = true;
                inheritedAdded.push(t);
                addedHere.push({ kind: 'follow', nt: B, sym: t });
                prov.follow[B + '::' + t] = {
                  prodIdx: p.id,
                  fromKind: 'follow',
                  fromNt: p.lhs,
                  text: pos === p.rhs.length - 1
                    ? '在 ' + ruleNum(p.id) + ' ' + formatProd(p) + ' 中，' + B + ' 位于最右端，继承 FOLLOW(' + p.lhs + ') 中的 ' + t + '。'
                    : '在 ' + ruleNum(p.id) + ' ' + formatProd(p) + ' 中，' + B + ' 后面的 ' + throughNTs.join('、') + ' 全可空，' + B + ' 暴露在末尾，继承 FOLLOW(' + p.lhs + ') 中的 ' + t + '。'
                };
              }
            }
          }

          const hasChange = addedHere.length > 0;
          const addedSyms = addedHere.map((a) => a.sym);
          const betaLen = p.rhs.length - 1 - pos;
          let why = '';
          let ruleLabel = '';
          if (betaLen === 0) {
            why = p.lhs === B
              ? B + ' 在自己产生式最右端，无需自己继承自己。'
              : B + ' 位于 ' + p.lhs + ' 最右端，后面没有邻居，能跟在 ' + p.lhs + ' 后的符号都能跟在 ' + B + ' 后。' +
                (hasChange ? '从 FOLLOW(' + p.lhs + ') 继承 { ' + addedSyms.join(', ') + ' }。' : '目前 FOLLOW(' + p.lhs + ') 中没有新符号。');
            ruleLabel = 'FOLLOW 规则 3：若 A → αB，则把 FOLLOW(A) 加入 FOLLOW(B)。';
          } else if (betaAllNullable) {
            const betaStr = p.rhs.slice(pos + 1).join(' ');
            why = B + ' 右边的 ' + betaStr + ' 先贡献 FIRST − {ε}，且它们全都能变空消失' +
              (p.lhs === B ? '（左部就是 ' + B + ' 本身，无需自继承）' : '，因此还要继承 FOLLOW(' + p.lhs + ')') + '。' +
              (hasChange ? '本步新增 { ' + addedSyms.join(', ') + ' }。' : '相关符号已在 FOLLOW(' + B + ') 中。');
            ruleLabel = 'FOLLOW 规则 2 + 3：先并入 FIRST(β) − {ε}；因 β ⇒* ε，再并入 FOLLOW(A)。';
          } else {
            why = B + ' 右边到 ' + p.rhs[stoppedAt] + ' 被挡住（不可空），不会暴露到 ' + p.lhs + ' 末尾，绝不并入 FOLLOW(' + p.lhs + ')。' +
              (hasChange ? '只把 { ' + addedSyms.join(', ') + ' } 加入 FOLLOW(' + B + ')。' : '右边开头符已在 FOLLOW(' + B + ') 中。');
            ruleLabel = 'FOLLOW 规则 2：若 A → αBβ 且 β 不可空，只把 FIRST(β) − {ε} 加入 FOLLOW(B)。';
          }

          pushStep({
            phase: 'follow',
            round,
            changed: hasChange,
            prodIdx: p.id,
            title: hasChange
              ? 'FOLLOW(' + B + ') 新增 ' + addedSyms.join('、') + '（在 ' + ruleNum(p.id) + ' 中）'
              : '查看 ' + ruleNum(p.id) + ' 中 ' + B + ' 的右边（无新增）',
            why,
            rule: ruleLabel,
            added: addedHere,
            visual: {
              type: 'follow',
              prodIdx: p.id,
              posB: pos,
              betaScan,
              betaAllNullable,
              stoppedAt,
              inheritedAdded,
              selfInherit: p.lhs === B
            }
          });
        }
      }
      if (!changed) {
        pushStep({
          phase: 'follow',
          round,
          changed: true,
          isSummary: true,
          prodIdx: null,
          title: 'FOLLOW 集全部收敛（共 ' + round + ' 轮）',
          why: '第 ' + round + ' 轮扫完所有右部非终结符均无新增。不变式核对：空串 ' + EPS + ' 未进入任何 FOLLOW 集。',
          rule: '最后一步：将 FIRST 与 FOLLOW 组合成每条产生式的 SELECT 集，并填入 LL(1) 分析表。',
          added: [],
          visual: { type: 'summary', items: g.nonterminals.map((nt) => 'FOLLOW(' + nt + ') = { ' + follow[nt].join(', ') + ' }') }
        });
      }
    }

    // 4. SELECT
    for (const p of g.prods) {
      const rhsFirstNonEps = [];
      let rhsNullable = true;
      const throughNTs = [];

      for (let i = 0; i < p.rhs.length; i++) {
        const sym = p.rhs[i];
        if (!g.ntSet.has(sym)) {
          if (addUnique(rhsFirstNonEps, sym)) {
            prov.select[p.id + '::' + sym] = {
              prodIdx: p.id,
              fromKind: 'terminal',
              fromNt: null,
              text: throughNTs.length
                ? '右部穿透可空的 ' + throughNTs.join('、') + ' 后以终结符 ' + sym + ' 开头。'
                : '右部直接以终结符 ' + sym + ' 开头。'
            };
          }
          rhsNullable = false;
          break;
        }
        for (const t of first[sym]) {
          if (t === EPS) continue;
          if (addUnique(rhsFirstNonEps, t)) {
            prov.select[p.id + '::' + t] = {
              prodIdx: p.id,
              fromKind: 'first',
              fromNt: sym,
              text: '来自右部符号 ' + sym + ' 的 FIRST(' + sym + ') − {ε}。'
            };
          }
        }
        if (nullable.has(sym)) throughNTs.push(sym);
        else { rhsNullable = false; break; }
      }

      const merged = [...rhsFirstNonEps];
      if (rhsNullable) {
        for (const t of follow[p.lhs]) {
          if (addUnique(merged, t)) {
            prov.select[p.id + '::' + t] = {
              prodIdx: p.id,
              fromKind: 'follow',
              fromNt: p.lhs,
              text: p.rhs.length === 0
                ? '右部直接是 ' + EPS + '，选用它后 ' + p.lhs + ' 会消失，所以看 FOLLOW(' + p.lhs + ')。'
                : '右部 ' + p.rhs.join(' ') + ' 全都可空，可能整体消失，所以并入 FOLLOW(' + p.lhs + ')。'
            };
          }
        }
      }

      selectMap[p.id] = merged;
      selectDone[p.id] = true;
      selectMeta[p.id] = { rhsFirstNonEps, rhsNullable, followLhs: [...follow[p.lhs]] };

      const siblingConflicts = [];
      for (let k = 0; k < p.id; k++) {
        if (g.prods[k].lhs !== p.lhs) continue;
        const overlap = merged.filter((sym) => selectMap[k].includes(sym));
        if (overlap.length) siblingConflicts.push({ otherId: k, overlap });
      }

      const rhsLabel = p.rhs.length ? p.rhs.join(' ') : EPS;
      let why = '';
      if (p.rhs.length === 0) {
        why = '空产生式没有开头符，直接取 FOLLOW(' + p.lhs + ') = { ' + follow[p.lhs].join(', ') + ' }，看到这些后继符时消掉 ' + p.lhs + '。';
      } else if (rhsNullable) {
        why = '右部 ' + rhsLabel + ' 虽不是 ε，但全都可空，除 FIRST(' + rhsLabel + ') − {ε} = { ' + (rhsFirstNonEps.join(', ') || '∅') + ' } 外，还要并入 FOLLOW(' + p.lhs + ') = { ' + follow[p.lhs].join(', ') + ' }。';
      } else {
        why = '右部 ' + rhsLabel + ' 不能推出 ε，不会凭空消失，SELECT 就是 FIRST(' + rhsLabel + ') = { ' + rhsFirstNonEps.join(', ') + ' }，不要并入 FOLLOW(' + p.lhs + ')。';
      }
      if (siblingConflicts.length) {
        why += ' 发现冲突：' + siblingConflicts.map((c) => '与 ' + ruleNum(c.otherId) + ' 在 { ' + c.overlap.join(', ') + ' } 重叠').join('；') + '，该文法不是 LL(1)。';
      }

      pushStep({
        phase: 'select',
        round: 1,
        changed: true,
        prodIdx: p.id,
        title: 'SELECT(' + ruleNum(p.id) + ' ' + formatProd(p) + ') = { ' + (merged.join(', ') || '∅') + ' }',
        why,
        rule: rhsNullable
          ? 'SELECT 公式（可空分支）：SELECT(A→α) = (FIRST(α) − {ε}) ∪ FOLLOW(A)。'
          : 'SELECT 公式（不可空分支）：SELECT(A→α) = FIRST(α)。',
        added: merged.map((sym) => ({ kind: 'select', prodIdx: p.id, sym })),
        visual: { type: 'select', prodIdx: p.id, rhsFirstNonEps, rhsNullable, followLhs: [...follow[p.lhs]], merged, siblingConflicts }
      });
    }

    const conflictsByProd = g.prods.map(() => []);
    const conflictPairs = [];
    for (let i = 0; i < g.prods.length; i++) {
      for (let j = i + 1; j < g.prods.length; j++) {
        if (g.prods[i].lhs !== g.prods[j].lhs) continue;
        const overlap = selectMap[i].filter((s) => selectMap[j].includes(s));
        if (overlap.length) {
          conflictPairs.push({ a: i, b: j, lhs: g.prods[i].lhs, overlap });
          for (const s of overlap) {
            addUnique(conflictsByProd[i], s);
            addUnique(conflictsByProd[j], s);
          }
        }
      }
    }

    const epsOk = g.nonterminals.every((nt) => !follow[nt].includes(EPS)) && selectMap.every((s) => !s.includes(EPS));
    const endOk = g.nonterminals.every((nt) => !first[nt].includes(endSym));

    return {
      grammar: g,
      endSym,
      steps,
      prov,
      selectMeta,
      finalNullable: [...nullable],
      finalFirst: first,
      finalFollow: follow,
      finalSelect: selectMap,
      conflictsByProd,
      conflictPairs,
      isLL1: conflictPairs.length === 0,
      invariants: { epsOk, endOk }
    };
  }

  function traceProvenance(deriv, ref) {
    const chain = [];
    const visited = new Set();
    let cur = ref;

    while (cur) {
      const key = cur.kind + '::' + (cur.kind === 'select' ? cur.prodIdx : cur.nt) + '::' + cur.sym;
      if (visited.has(key)) break;
      visited.add(key);

      if (cur.kind === 'nullable') {
        const rec = deriv.prov.nullable[cur.nt];
        if (!rec) break;
        chain.push({ label: cur.nt + ' ⇒* ' + EPS, text: rec.text });
        cur = rec.deps.length ? { kind: 'nullable', nt: rec.deps[0], sym: EPS } : null;
      } else if (cur.kind === 'first') {
        const rec = deriv.prov.first[cur.nt + '::' + cur.sym];
        if (!rec) break;
        chain.push({ label: cur.sym + ' ∈ FIRST(' + cur.nt + ')', text: rec.text });
        cur = (rec.fromKind === 'first' && rec.fromNt) ? { kind: 'first', nt: rec.fromNt, sym: cur.sym } : null;
      } else if (cur.kind === 'follow') {
        const rec = deriv.prov.follow[cur.nt + '::' + cur.sym];
        if (!rec) break;
        chain.push({ label: cur.sym + ' ∈ FOLLOW(' + cur.nt + ')', text: rec.text });
        cur = ((rec.fromKind === 'first' || rec.fromKind === 'follow') && rec.fromNt)
          ? { kind: rec.fromKind, nt: rec.fromNt, sym: cur.sym }
          : null;
      } else if (cur.kind === 'select') {
        const rec = deriv.prov.select[cur.prodIdx + '::' + cur.sym];
        if (!rec) break;
        chain.push({ label: cur.sym + ' ∈ SELECT(' + ruleNum(cur.prodIdx) + ')', text: rec.text });
        cur = ((rec.fromKind === 'first' || rec.fromKind === 'follow') && rec.fromNt)
          ? { kind: rec.fromKind, nt: rec.fromNt, sym: cur.sym }
          : null;
      } else {
        break;
      }
    }
    return chain.reverse();
  }

  function tokBox(sym, label, cls, labelCls) {
    return '<div class="ffl-tok">' +
      '<span class="ffl-tok__sym ' + cls + '">' + esc(sym) + '</span>' +
      (label ? '<span class="ffl-tok__lbl ' + (labelCls || '') + '">' + esc(label) + '</span>' : '') +
    '</div>';
  }

  class FirstFollowLab extends HTMLElement {
    connectedCallback() {
      if (this._mounted) return;
      this._mounted = true;
      this.state = {
        presetId: PRESETS[0].id,
        grammarText: PRESETS[0].grammar,
        endSym: '#',
        onlyChanges: true,
        speedMs: 1300,
        deriv: null,
        visible: [],
        cursor: 0,
        timer: null,
        selectedProv: null,
        hoverProd: null
      };

      this.innerHTML =
        '<div class="ffl-head">' +
          '<div class="ffl-head__title">' +
            '<h2>FIRST · FOLLOW · SELECT 推导实验室</h2>' +
            '<p>四步直觉：谁能消失（可空集）→ 开头是谁（FIRST）→ 后面跟谁（FOLLOW）→ 选哪条规则（SELECT）</p>' +
          '</div>' +
          '<div class="ffl-head__tools">' +
            '<div class="segmented" role="group" aria-label="结束符记号">' +
              '<button type="button" class="segmented__item is-active" data-end="#">#</button>' +
              '<button type="button" class="segmented__item" data-end="$">$</button>' +
            '</div>' +
            '<button type="button" class="btn btn--secondary btn--sm" data-toggle-editor>自定义文法</button>' +
          '</div>' +
        '</div>' +

        '<div class="ffl-presets" data-presets role="group" aria-label="课程预设文法"></div>' +
        '<p class="ffl-desc" data-desc></p>' +

        '<div class="ffl-editor" data-editor hidden>' +
          '<div class="ffl-editor__head">' +
            '<span>输入产生式（每行一条左部，首行为开始符号）</span>' +
            '<span class="ffl-muted">支持 → 或 -&gt;，候选式用 |，空串用 ε 或 eps，多字符符号请用空格隔开</span>' +
          '</div>' +
          '<textarea class="ffl-textarea" rows="5" spellcheck="false" aria-label="自定义文法产生式" data-input></textarea>' +
          '<div class="ffl-editor__foot">' +
            '<span class="ffl-error" data-error role="alert"></span>' +
            '<div class="ffl-row">' +
              '<button type="button" class="btn btn--ghost btn--sm" data-cancel-editor>收起</button>' +
              '<button type="button" class="btn btn--primary btn--sm" data-apply-editor>应用并重新推导</button>' +
            '</div>' +
          '</div>' +
        '</div>' +

        '<div class="ffl-stages" data-stages></div>' +

        '<div class="ffl-controls">' +
          '<div class="ffl-row">' +
            '<button type="button" class="btn btn--ghost btn--sm" data-reset>重置</button>' +
            '<button type="button" class="btn btn--secondary btn--sm" data-prev>上一步</button>' +
            '<button type="button" class="btn btn--primary btn--sm" data-play>自动播放</button>' +
            '<button type="button" class="btn btn--secondary btn--sm" data-next>下一步</button>' +
            '<button type="button" class="btn btn--ghost btn--sm" data-to-end>看终局</button>' +
          '</div>' +
          '<div class="ffl-controls__meta">' +
            '<label class="ffl-check"><input type="checkbox" checked data-only-changes />只看关键变化步</label>' +
            '<label class="ffl-speed">速度<select class="field-select" data-speed>' +
              '<option value="2200">慢</option>' +
              '<option value="1300" selected>中</option>' +
              '<option value="650">快</option>' +
            '</select></label>' +
            '<output class="ffl-counter" data-counter></output>' +
          '</div>' +
        '</div>' +
        '<input type="range" class="ffl-slider" min="0" max="0" value="0" aria-label="推导步骤进度" data-slider />' +

        '<section class="ffl-spot" aria-live="polite">' +
          '<div class="ffl-spot__meta">' +
            '<div class="ffl-row">' +
              '<span class="ffl-badge" data-phase-badge></span>' +
              '<span class="ffl-muted mono" data-round-badge></span>' +
            '</div>' +
            '<div class="ffl-row" data-delta-badge></div>' +
          '</div>' +
          '<h3 class="ffl-spot__title" data-spot-title></h3>' +
          '<div class="ffl-stage-box" data-visual></div>' +
          '<div class="ffl-explain">' +
            '<p data-why></p>' +
            '<p class="ffl-rule" data-rule></p>' +
          '</div>' +
        '</section>' +

        '<div class="ffl-grid">' +
          '<section class="ffl-panel">' +
            '<div class="ffl-panel__head">' +
              '<h4>当前集合状态</h4>' +
              '<span class="ffl-muted">点击符号芯片查看来历链</span>' +
            '</div>' +
            '<div class="ffl-scroll">' +
              '<table class="ffl-table">' +
                '<thead><tr><th scope="col">非终结符</th><th scope="col">可空</th><th scope="col">FIRST</th><th scope="col">FOLLOW</th></tr></thead>' +
                '<tbody data-sets></tbody>' +
              '</table>' +
            '</div>' +
            '<div class="ffl-invariants" data-invariants></div>' +
          '</section>' +

          '<div class="ffl-stack">' +
            '<section class="ffl-panel">' +
              '<div class="ffl-panel__head">' +
                '<h4>符号来历追踪</h4>' +
                '<span class="ffl-muted mono" data-prov-target></span>' +
              '</div>' +
              '<div class="ffl-prov" data-prov-body></div>' +
            '</section>' +
            '<section class="ffl-panel">' +
              '<div class="ffl-panel__head">' +
                '<h4>全部产生式</h4>' +
                '<span class="ffl-muted mono" data-gmeta></span>' +
              '</div>' +
              '<div class="ffl-prods" data-prods></div>' +
            '</section>' +
          '</div>' +
        '</div>' +

        '<section class="ffl-panel ffl-bottom">' +
          '<div class="ffl-panel__head ffl-panel__head--wrap">' +
            '<div><h4>SELECT 选择集与 LL(1) 预测分析表</h4><span class="ffl-muted">悬停产生式行可高亮对应表项</span></div>' +
            '<span class="ffl-badge" data-verdict></span>' +
          '</div>' +
          '<div class="ffl-bottom__grid">' +
            '<div class="ffl-scroll">' +
              '<table class="ffl-table">' +
                '<thead><tr><th scope="col">产生式</th><th scope="col">右部可空</th><th scope="col">SELECT</th><th scope="col">同左部</th></tr></thead>' +
                '<tbody data-select-body></tbody>' +
              '</table>' +
            '</div>' +
            '<div class="ffl-scroll"><table class="ffl-table ffl-table--ll1" data-ll1></table></div>' +
          '</div>' +
        '</section>' +

        '<details class="ffl-cheat">' +
          '<summary>四步口诀速查（永远按顺序做）</summary>' +
          '<ol>' +
            '<li>先找可空：直接出 ε 或右部全能出 ε，像一块能变透明的玻璃。</li>' +
            '<li>FIRST 往左看：从右部最左开始看开头符；遇透明玻璃穿透继续看，遇实心符号立刻停。</li>' +
            '<li>FOLLOW 往右看：去所有右部里找目标 B；先拿紧挨右边的 FIRST 并去掉 ε，若右边空了或全透明，就继承左部的 FOLLOW。</li>' +
            '<li>SELECT 判入口：先放右部的 FIRST 并去掉 ε；只有右部整体可空时，才并入左部的 FOLLOW。</li>' +
          '</ol>' +
        '</details>';

      this._wireEvents();
      this._rebuild(false);
    }

    disconnectedCallback() {
      this._stop();
    }

    _q(sel) { return this.querySelector(sel); }

    _stop() {
      if (this.state && this.state.timer) {
        clearInterval(this.state.timer);
        this.state.timer = null;
      }
      const btn = this._q && this._q('[data-play]');
      if (btn && this.state && this.state.visible.length) {
        const atEnd = this.state.cursor >= this.state.visible.length - 1;
        btn.textContent = atEnd ? '重新播放' : '自动播放';
      }
    }

    _recomputeVisible(keepRawIdx) {
      const steps = this.state.deriv.steps;
      const vis = [];
      steps.forEach((s, idx) => {
        if (!this.state.onlyChanges || s.changed) vis.push(idx);
      });
      this.state.visible = vis.length ? vis : steps.map((_, i) => i);
      if (typeof keepRawIdx === 'number') {
        let best = 0;
        for (let i = 0; i < this.state.visible.length; i++) {
          if (this.state.visible[i] <= keepRawIdx) best = i;
        }
        this.state.cursor = best;
      } else {
        this.state.cursor = 0;
      }
      const slider = this._q('[data-slider]');
      slider.max = String(Math.max(0, this.state.visible.length - 1));
      slider.value = String(this.state.cursor);
    }

    _rebuild(goEnd) {
      this._stop();
      const g = parseGrammar(this.state.grammarText);
      this.state.deriv = buildDerivation(g, this.state.endSym);
      this.state.selectedProv = null;
      this.state.hoverProd = null;
      this._recomputeVisible();
      if (goEnd) this.state.cursor = this.state.visible.length - 1;
      this._q('[data-input]').value = this.state.grammarText;
      this._renderAll();
    }

    _step() {
      return this.state.deriv.steps[this.state.visible[this.state.cursor]];
    }

    _wireEvents() {
      this._q('[data-prev]').onclick = () => { this._stop(); if (this.state.cursor > 0) { this.state.cursor--; this._renderAll(); } };
      this._q('[data-next]').onclick = () => { this._stop(); if (this.state.cursor < this.state.visible.length - 1) { this.state.cursor++; this._renderAll(); } };
      this._q('[data-reset]').onclick = () => { this._stop(); this.state.cursor = 0; this._renderAll(); };
      this._q('[data-to-end]').onclick = () => { this._stop(); this.state.cursor = this.state.visible.length - 1; this._renderAll(); };
      this._q('[data-play]').onclick = () => {
        if (this.state.timer) { this._stop(); return; }
        if (this.state.cursor >= this.state.visible.length - 1) {
          this.state.cursor = 0;
          this._renderAll();
        }
        this.state.timer = setInterval(() => {
          if (this.state.cursor < this.state.visible.length - 1) {
            this.state.cursor++;
            this._renderAll();
          } else {
            this._stop();
          }
        }, this.state.speedMs);
        this._q('[data-play]').textContent = '暂停';
      };
      this._q('[data-slider]').oninput = (e) => {
        this._stop();
        this.state.cursor = Number(e.target.value);
        this._renderAll();
      };
      this._q('[data-only-changes]').onchange = (e) => {
        this._stop();
        const raw = this.state.visible[this.state.cursor];
        this.state.onlyChanges = e.target.checked;
        this._recomputeVisible(raw);
        this._renderAll();
      };
      this._q('[data-speed]').onchange = (e) => {
        this.state.speedMs = Number(e.target.value);
        if (this.state.timer) { this._stop(); this._q('[data-play]').click(); }
      };
      this.querySelectorAll('[data-end]').forEach((btn) => {
        btn.onclick = () => {
          const next = btn.dataset.end;
          if (this.state.endSym === next) return;
          const keep = this.state.visible[this.state.cursor];
          this.state.endSym = next;
          this.state.deriv = buildDerivation(parseGrammar(this.state.grammarText), next);
          this.state.selectedProv = null;
          this._recomputeVisible(keep);
          this._renderAll();
        };
      });
      this._q('[data-toggle-editor]').onclick = () => {
        const ed = this._q('[data-editor]');
        ed.hidden = !ed.hidden;
        if (!ed.hidden) {
          const inp = this._q('[data-input]');
          inp.value = this.state.grammarText;
          inp.focus();
        }
      };
      this._q('[data-cancel-editor]').onclick = () => {
        this._q('[data-editor]').hidden = true;
        this._q('[data-error]').textContent = '';
      };
      this._q('[data-apply-editor]').onclick = () => {
        const txt = this._q('[data-input]').value;
        try {
          parseGrammar(txt);
          this._q('[data-error]').textContent = '';
          this.state.grammarText = txt;
          this.state.presetId = 'custom';
          this._q('[data-editor]').hidden = true;
          this._rebuild(false);
        } catch (err) {
          this._q('[data-error]').textContent = err.message;
        }
      };
      this.addEventListener('keydown', (e) => {
        const tag = e.target && e.target.tagName;
        if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
        if (e.key === 'ArrowLeft') { e.preventDefault(); this._q('[data-prev]').click(); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); this._q('[data-next]').click(); }
      });
    }

    _setHoverProd(pid) {
      this.state.hoverProd = pid;
      this.querySelectorAll('[data-cell-prods]').forEach((td) => {
        if (pid === null) td.classList.remove('is-hi');
        else td.classList.toggle('is-hi', td.dataset.cellProds.split(',').map(Number).includes(pid));
      });
    }

    _isAdded(step, kind, nt, sym) {
      return (step.added || []).some((a) => a.kind === kind && a.nt === nt && a.sym === sym);
    }

    _isSelected(kind, key, sym) {
      const sp = this.state.selectedProv;
      if (!sp || sp.kind !== kind || sp.sym !== sym) return false;
      return kind === 'select' ? sp.prodIdx === key : sp.nt === key;
    }

    _renderAll() {
      const st = this._step();
      const s = this.state;
      this._q('[data-counter]').textContent = (s.cursor + 1) + ' / ' + s.visible.length;
      this._q('[data-slider]').value = String(s.cursor);
      this._q('[data-prev]').disabled = s.cursor <= 0;
      this._q('[data-next]').disabled = s.cursor >= s.visible.length - 1;
      if (!s.timer) {
        this._q('[data-play]').textContent = s.cursor >= s.visible.length - 1 ? '重新播放' : '自动播放';
      }
      this.querySelectorAll('[data-end]').forEach((b) => b.classList.toggle('is-active', b.dataset.end === s.endSym));

      this._renderPresets();
      this._renderStages(st);
      this._renderSpotlight(st);
      this._renderSets(st);
      this._renderProds(st);
      this._renderProv();
      this._renderSelectAndTable(st);
    }

    _renderPresets() {
      const box = this._q('[data-presets]');
      box.innerHTML = PRESETS.map((p) =>
        '<button type="button" class="ffl-pill ' + (this.state.presetId === p.id ? 'is-active' : '') + '" data-preset="' + p.id + '">' + esc(p.label) + '</button>'
      ).join('');
      const found = PRESETS.find((p) => p.id === this.state.presetId);
      const descEl = this._q('[data-desc]');
      if (found && found.demoHref) {
        descEl.innerHTML = esc(found.desc) + ' <a class="ffl-demo-link" href="' + esc(found.demoHref) + '" target="_blank" rel="noopener">打开 29 帧专属动画 →</a>';
      } else {
        descEl.textContent = found ? found.desc : '当前正在使用自定义文法进行推导。';
      }
      box.querySelectorAll('[data-preset]').forEach((btn) => {
        btn.onclick = () => {
          const p = PRESETS.find((x) => x.id === btn.dataset.preset);
          if (!p) return;
          this.state.presetId = p.id;
          this.state.grammarText = p.grammar;
          this._q('[data-error]').textContent = '';
          this._rebuild(false);
        };
      });
    }

    _renderStages(step) {
      const curIdx = PHASE_META.findIndex((m) => m.id === step.phase);
      const bar = this._q('[data-stages]');
      bar.innerHTML = PHASE_META.map((m, idx) => {
        const list = [];
        this.state.visible.forEach((rawIdx, vIdx) => {
          if (this.state.deriv.steps[rawIdx].phase === m.id) list.push(vIdx);
        });
        const firstV = list.length ? list[0] : 0;
        const cls = idx === curIdx ? 'is-current' : (idx < curIdx ? 'is-done' : '');
        return '<button type="button" class="ffl-stage-btn ' + cls + '" data-jump="' + firstV + '">' +
          '<span class="ffl-stage-btn__num">' + (idx < curIdx ? '✓' : m.num) + '</span>' +
          '<span class="ffl-stage-btn__text"><strong>' + m.name + '</strong><span>' + m.sub + ' · ' + list.length + ' 步</span></span>' +
        '</button>';
      }).join('');
      bar.querySelectorAll('[data-jump]').forEach((btn) => {
        btn.onclick = () => { this._stop(); this.state.cursor = Number(btn.dataset.jump); this._renderAll(); };
      });
    }

    _renderSpotlight(step) {
      const map = {
        nullable: ['阶段 1 · 可空集', 'ffl-badge--ok'],
        first:    ['阶段 2 · FIRST', 'ffl-badge--primary'],
        follow:   ['阶段 3 · FOLLOW', 'ffl-badge--warn'],
        select:   ['阶段 4 · SELECT', 'ffl-badge--ok']
      };
      const [lbl, cls] = map[step.phase];
      const pb = this._q('[data-phase-badge]');
      pb.textContent = lbl;
      pb.className = 'ffl-badge ' + cls;
      this._q('[data-round-badge]').textContent = step.round > 0 ? ('第 ' + step.round + ' 轮扫描') : '初始种子';

      const delta = this._q('[data-delta-badge]');
      if (step.added && step.added.length) {
        const uniq = [...new Set(step.added.map((a) => a.sym))];
        delta.innerHTML = uniq.map((s) => '<span class="ffl-badge ffl-badge--ok mono">+' + esc(s) + '</span>').join('');
      } else if (step.isSummary) {
        delta.innerHTML = '<span class="ffl-badge ffl-badge--ok">已收敛</span>';
      } else {
        delta.innerHTML = '<span class="ffl-badge ffl-badge--muted">无新增</span>';
      }

      this._q('[data-spot-title]').textContent = step.title;
      this._q('[data-why]').textContent = step.why;
      this._q('[data-rule]').textContent = step.rule;

      const stage = this._q('[data-visual]');
      const g = this.state.deriv.grammar;
      const v = step.visual;

      if (v.type === 'summary') {
        const html = v.items.length
          ? v.items.map((it) => '<span class="ffl-summary-item mono">' + esc(it) + '</span>').join('')
          : '<span class="ffl-muted">∅（无任何可空非终结符）</span>';
        stage.innerHTML = '<div class="ffl-summary-title">本阶段不动点已完成</div><div class="ffl-summary-list">' + html + '</div>';
        return;
      }

      if (v.type === 'follow-init') {
        stage.innerHTML =
          '<div class="ffl-tok-row">' +
            tokBox(v.start, '开始符号', 'is-primary is-focus') +
            '<span class="ffl-arrow">→ 紧跟 →</span>' +
            tokBox(v.endSym, '输入结束符', 'is-ok is-new', 'is-ok-txt') +
          '</div>';
        return;
      }

      const p = g.prods[v.prodIdx];

      if (v.type === 'nullable') {
        const lhsCls = v.newlyMarked
          ? 'is-ok is-dashed is-focus'
          : (step.snap.nullable.includes(p.lhs) ? 'is-ok is-dashed' : 'is-neutral');
        const rhsHtml = p.rhs.length === 0
          ? tokBox(EPS, '直接为空', 'is-ok is-dashed', 'is-ok-txt')
          : p.rhs.map((sym, i) => {
              const st = v.tokenStates[i];
              if (st === 'nullable') return tokBox(sym, '可空 ↷', 'is-ok is-dashed', 'is-ok-txt');
              if (st === 'solid-term') return tokBox(sym, '终结符 ✕', 'is-warn', 'is-warn-txt');
              return tokBox(sym, '暂不可空', 'is-neutral');
            }).join('');
        stage.innerHTML =
          '<div class="ffl-tok-row">' +
            '<span class="ffl-rnum">' + ruleNum(p.id) + '</span>' +
            tokBox(p.lhs, v.newlyMarked ? '新标可空 ✓' : (step.snap.nullable.includes(p.lhs) ? '已可空' : '待判定'), lhsCls, v.newlyMarked ? 'is-ok-txt' : '') +
            '<span class="ffl-arrow">→</span>' +
            rhsHtml +
          '</div>';
        return;
      }

      if (v.type === 'first') {
        const sm = new Map(v.scanned.map((x) => [x.idx, x]));
        const rhsHtml = p.rhs.length === 0
          ? tokBox(EPS, '加入 ε', 'is-ok is-dashed is-focus', 'is-ok-txt')
          : p.rhs.map((sym, i) => {
              const sc = sm.get(i);
              if (!sc) return tokBox(sym, '未看', 'is-dim');
              if (sc.pass) {
                const l = sc.added.length ? '穿透 +' + sc.added.join(',') : '透明穿透 ↷';
                return tokBox(sym, l, 'is-ok is-dashed', sc.added.length ? 'is-ok-txt' : '') +
                  (i < p.rhs.length - 1 ? '<span class="ffl-pass">↷</span>' : '');
              }
              const l = sc.added.length ? '挡板 +' + sc.added.join(',') : '挡板 · 停';
              return tokBox(sym, l, 'is-primary is-focus', sc.added.length ? 'is-ok-txt' : 'is-primary-txt');
            }).join('');
        const banner = (p.rhs.length > 0 && v.allPass)
          ? '<div class="ffl-banner is-ok">全部符号可空穿透 → 将 ' + EPS + ' 加入 FIRST(' + esc(p.lhs) + ')</div>'
          : '';
        stage.innerHTML =
          '<div class="ffl-tok-row">' +
            '<span class="ffl-rnum">' + ruleNum(p.id) + '</span>' +
            tokBox(p.lhs, '目标左部', 'is-neutral') +
            '<span class="ffl-arrow">→</span>' +
            rhsHtml +
          '</div>' + banner;
        return;
      }

      if (v.type === 'follow') {
        const bm = new Map(v.betaScan.map((x) => [x.idx, x]));
        const inherit = v.betaAllNullable && !v.selfInherit;
        const rhsHtml = p.rhs.map((sym, i) => {
          if (i < v.posB) return tokBox(sym, '左侧忽略', 'is-dim');
          if (i === v.posB) return tokBox(sym, '求 FOLLOW', 'is-primary is-focus', 'is-primary-txt');
          const sc = bm.get(i);
          if (!sc) return tokBox(sym, '未看', 'is-dim');
          if (sc.pass) {
            return tokBox(sym, sc.added.length ? '穿透 +' + sc.added.join(',') : '可空穿透 ↷', 'is-ok is-dashed', sc.added.length ? 'is-ok-txt' : '');
          }
          return tokBox(sym, sc.added.length ? '挡板 +' + sc.added.join(',') : '挡板 · 停', 'is-ok', sc.added.length ? 'is-ok-txt' : '');
        }).join('');
        let banner = '';
        if (inherit) {
          const fl = step.snap.follow[p.lhs];
          banner = '<div class="ffl-banner is-warn">↩ 右边为空或全可空，继承左部 <span class="mono">FOLLOW(' + esc(p.lhs) + ') = { ' + esc(fl.join(', ') || '∅') + ' }</span>' +
            (v.inheritedAdded.length ? ' <strong class="mono">（新增 ' + esc(v.inheritedAdded.join(', ')) + '）</strong>' : '') + '</div>';
        } else if (v.betaAllNullable && v.selfInherit) {
          banner = '<div class="ffl-banner is-muted">左部就是 ' + esc(p.lhs) + ' 本身，无需自己继承自己。</div>';
        } else {
          banner = '<div class="ffl-banner is-muted">✕ 右边存在不可空符号 <span class="mono">' + esc(p.rhs[v.stoppedAt]) + '</span>，不继承 FOLLOW(' + esc(p.lhs) + ')。</div>';
        }
        stage.innerHTML =
          '<div class="ffl-tok-row">' +
            '<span class="ffl-rnum">' + ruleNum(p.id) + '</span>' +
            tokBox(p.lhs, inherit ? '提供 FOLLOW' : '左部', inherit ? 'is-warn' : 'is-neutral', inherit ? 'is-warn-txt' : '') +
            '<span class="ffl-arrow">→</span>' +
            rhsHtml +
          '</div>' + banner;
        return;
      }

      if (v.type === 'select') {
        const conflictSyms = new Set(v.siblingConflicts.flatMap((c) => c.overlap));
        const renderStatic = (arr, cls) => arr.length
          ? arr.map((x) => '<span class="ffl-chip ffl-chip--static ' + cls + '">' + esc(x) + '</span>').join('')
          : '<span class="ffl-muted mono">∅</span>';
        const resHtml = v.merged.length
          ? v.merged.map((x) => '<span class="ffl-chip ffl-chip--static ' + (conflictSyms.has(x) ? 'is-danger' : 'is-ok') + '">' + esc(x) + (conflictSyms.has(x) ? ' !' : '') + '</span>').join('')
          : '<span class="ffl-muted mono">∅</span>';
        const rhsLabel = p.rhs.length ? p.rhs.join(' ') : EPS;
        stage.innerHTML =
          '<div class="ffl-sel-rule mono">' + ruleNum(p.id) + ' ' + esc(formatProd(p)) + '</div>' +
          '<div class="ffl-sel-eq">' +
            '<div class="ffl-sel-box is-primary"><div class="ffl-sel-box__hd mono">FIRST(' + esc(rhsLabel) + ') − {ε}</div><div class="ffl-chips">' + renderStatic(v.rhsFirstNonEps, 'is-primary') + '</div></div>' +
            '<div class="ffl-sel-box ' + (v.rhsNullable ? 'is-warn' : 'is-dim') + '"><div class="ffl-sel-box__hd">' + (v.rhsNullable ? '∪ FOLLOW(' + esc(p.lhs) + ')（可空）' : '✕ 不并入 FOLLOW(' + esc(p.lhs) + ')') + '</div><div class="ffl-chips">' + renderStatic(v.followLhs, v.rhsNullable ? 'is-warn' : 'is-strike') + '</div></div>' +
            '<div class="ffl-sel-box ' + (conflictSyms.size ? 'is-danger' : 'is-ok') + '"><div class="ffl-sel-box__hd">= SELECT(' + ruleNum(p.id) + ')</div><div class="ffl-chips">' + resHtml + '</div></div>' +
          '</div>';
      }
    }

    _renderSets(step) {
      const g = this.state.deriv.grammar;
      const tbody = this._q('[data-sets]');
      tbody.innerHTML = g.nonterminals.map((nt) => {
        const isNull = step.snap.nullable.includes(nt);
        const nullBtn = isNull
          ? '<button type="button" class="ffl-chip is-ok is-dashed' + (this._isAdded(step, 'nullable', nt, EPS) ? ' is-new' : '') + (this._isSelected('nullable', nt, EPS) ? ' is-selected' : '') + '" data-prov="nullable" data-nt="' + esc(nt) + '" data-sym="' + EPS + '">是</button>'
          : '<span class="ffl-muted">否</span>';

        const mkList = (arr, kind) => arr.length
          ? arr.map((sym) => {
              const tone = kind === 'first'
                ? (sym === EPS ? 'is-ok is-dashed' : 'is-primary')
                : (sym === this.state.endSym ? 'is-warn' : 'is-neutral');
              return '<button type="button" class="ffl-chip ' + tone + (this._isAdded(step, kind, nt, sym) ? ' is-new' : '') + (this._isSelected(kind, nt, sym) ? ' is-selected' : '') + '" data-prov="' + kind + '" data-nt="' + esc(nt) + '" data-sym="' + esc(sym) + '">' + esc(sym) + '</button>';
            }).join('')
          : '<span class="ffl-muted mono">∅</span>';

        return '<tr>' +
          '<th scope="row" class="mono ffl-nt">' + esc(nt) + (nt === g.start ? '<span class="ffl-start">起</span>' : '') + '</th>' +
          '<td>' + nullBtn + '</td>' +
          '<td><div class="ffl-chips">' + mkList(step.snap.first[nt], 'first') + '</div></td>' +
          '<td><div class="ffl-chips">' + mkList(step.snap.follow[nt], 'follow') + '</div></td>' +
        '</tr>';
      }).join('');

      tbody.querySelectorAll('[data-prov]').forEach((btn) => {
        btn.onclick = () => {
          this.state.selectedProv = { kind: btn.dataset.prov, nt: btn.dataset.nt, sym: btn.dataset.sym };
          const cur = this._step();
          this._renderSets(cur);
          this._renderSelectAndTable(cur);
          this._renderProv();
        };
      });

      const inv = this.state.deriv.invariants;
      this._q('[data-invariants]').innerHTML =
        '<span class="ffl-badge ' + (inv.epsOk ? 'ffl-badge--ok' : 'ffl-badge--danger') + '">' + (inv.epsOk ? '✓' : '✕') + ' ε 仅进 FIRST，不进 FOLLOW / SELECT</span>' +
        '<span class="ffl-badge ' + (inv.endOk ? 'ffl-badge--ok' : 'ffl-badge--danger') + '">' + (inv.endOk ? '✓' : '✕') + ' ' + esc(this.state.endSym) + ' 绝不进 FIRST</span>';
    }

    _renderProds(step) {
      const g = this.state.deriv.grammar;
      this._q('[data-gmeta]').textContent = g.nonterminals.length + ' VN · ' + g.terminals.length + ' VT · ' + g.prods.length + ' 条';
      const box = this._q('[data-prods]');
      box.innerHTML = g.prods.map((p) => {
        const active = step.prodIdx === p.id;
        const done = step.snap.selectDone[p.id];
        const bad = done && this.state.deriv.conflictsByProd[p.id].length > 0;
        return '<button type="button" class="ffl-prod-btn' + (active ? ' is-active' : (bad ? ' is-danger' : '')) + '" data-prod="' + p.id + '" title="跳到该产生式的 SELECT 步骤">' +
          '<span class="mono"><span class="ffl-muted">' + ruleNum(p.id) + '</span> ' + esc(formatProd(p)) + '</span>' +
          (done ? '<span class="' + (bad ? 'is-danger-txt' : 'is-ok-txt') + '">' + (bad ? '冲突' : '✓') + '</span>' : '') +
        '</button>';
      }).join('');
      box.querySelectorAll('[data-prod]').forEach((btn) => {
        const pid = Number(btn.dataset.prod);
        btn.onclick = () => {
          this._stop();
          const idx = this.state.visible.findIndex((r) => {
            const st = this.state.deriv.steps[r];
            return st.phase === 'select' && st.prodIdx === pid;
          });
          if (idx >= 0) { this.state.cursor = idx; this._renderAll(); }
        };
        btn.onmouseenter = () => this._setHoverProd(pid);
        btn.onmouseleave = () => this._setHoverProd(null);
      });
    }

    _renderProv() {
      const sp = this.state.selectedProv;
      const target = this._q('[data-prov-target]');
      const body = this._q('[data-prov-body]');
      if (!sp) {
        target.textContent = '';
        body.innerHTML = '<p class="ffl-muted">点击左侧集合表或下方 SELECT 集中的任意符号，查看它从源头传过来的完整推导链。</p>';
        return;
      }
      target.textContent = sp.kind === 'nullable'
        ? sp.nt + ' ⇒* ' + EPS
        : sp.kind === 'select'
          ? sp.sym + ' ∈ SELECT(' + ruleNum(sp.prodIdx) + ')'
          : sp.sym + ' ∈ ' + sp.kind.toUpperCase() + '(' + sp.nt + ')';
      const chain = traceProvenance(this.state.deriv, sp);
      if (!chain.length) {
        body.innerHTML = '<p class="ffl-muted">当前步骤暂无该符号记录。</p>';
        return;
      }
      body.innerHTML = '<ol class="ffl-chain">' + chain.map((node, i) =>
        '<li class="' + (i === chain.length - 1 ? 'is-last' : '') + '">' +
          '<span class="ffl-chain__num">' + (i + 1) + '</span>' +
          '<div><div class="mono ffl-chain__lbl">' + esc(node.label) + '</div><div class="ffl-chain__txt">' + esc(node.text) + '</div></div>' +
        '</li>'
      ).join('') + '</ol>';
    }

    _renderSelectAndTable(step) {
      const g = this.state.deriv.grammar;
      const liveTable = {};
      for (const nt of g.nonterminals) liveTable[nt] = {};
      let conflict = false;
      let doneCount = 0;

      g.prods.forEach((p, idx) => {
        if (!step.snap.selectDone[idx]) return;
        doneCount++;
        for (const sym of step.snap.select[idx]) {
          if (!liveTable[p.lhs][sym]) liveTable[p.lhs][sym] = [];
          liveTable[p.lhs][sym].push(idx);
          if (liveTable[p.lhs][sym].length > 1) conflict = true;
        }
      });

      const verdict = this._q('[data-verdict]');
      if (!doneCount) {
        verdict.className = 'ffl-badge ffl-badge--muted';
        verdict.textContent = '等待进入阶段 4（SELECT）';
      } else if (conflict) {
        verdict.className = 'ffl-badge ffl-badge--danger';
        verdict.textContent = '✕ 非 LL(1) 文法（存在表项冲突）';
      } else if (doneCount === g.prods.length) {
        verdict.className = 'ffl-badge ffl-badge--ok';
        verdict.textContent = '✓ 是 LL(1) 文法（SELECT 两两不交）';
      } else {
        verdict.className = 'ffl-badge ffl-badge--primary';
        verdict.textContent = '已算 ' + doneCount + ' / ' + g.prods.length + ' 条';
      }

      const tbody = this._q('[data-select-body]');
      tbody.innerHTML = g.prods.map((p, idx) => {
        const done = step.snap.selectDone[idx];
        const meta = this.state.deriv.selectMeta[idx];
        const active = step.phase === 'select' && step.prodIdx === idx;
        const badSyms = done ? step.snap.select[idx].filter((s) => (liveTable[p.lhs][s] || []).length > 1) : [];
        const chips = done
          ? (step.snap.select[idx].length
              ? step.snap.select[idx].map((sym) =>
                  '<button type="button" class="ffl-chip ' + (badSyms.includes(sym) ? 'is-danger' : 'is-ok') + (this._isSelected('select', idx, sym) ? ' is-selected' : '') + '" data-sel-prod="' + idx + '" data-sel-sym="' + esc(sym) + '">' + esc(sym) + '</button>'
                ).join('')
              : '<span class="ffl-muted mono">∅</span>')
          : '<span class="ffl-muted">待计算</span>';
        const status = !done
          ? '<span class="ffl-muted">—</span>'
          : (badSyms.length ? '<span class="is-danger-txt">冲突: ' + esc(badSyms.join(',')) + '</span>' : '<span class="is-ok-txt">不交 ✓</span>');

        return '<tr data-sel-row="' + idx + '"' + (active ? ' class="is-active"' : '') + '>' +
          '<td class="mono ffl-nowrap"><span class="ffl-muted">' + ruleNum(idx) + '</span> ' + esc(formatProd(p)) + '</td>' +
          '<td class="ffl-nowrap">' + (done ? (meta.rhsNullable ? '<span class="is-warn-txt">是 (+FOLLOW)</span>' : '<span class="ffl-muted">否</span>') : '<span class="ffl-muted">—</span>') + '</td>' +
          '<td><div class="ffl-chips">' + chips + '</div></td>' +
          '<td class="ffl-nowrap">' + status + '</td>' +
        '</tr>';
      }).join('');

      tbody.querySelectorAll('[data-sel-row]').forEach((tr) => {
        const pid = Number(tr.dataset.selRow);
        tr.onmouseenter = () => this._setHoverProd(pid);
        tr.onmouseleave = () => this._setHoverProd(null);
      });
      tbody.querySelectorAll('[data-sel-prod]').forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          this.state.selectedProv = { kind: 'select', prodIdx: Number(btn.dataset.selProd), sym: btn.dataset.selSym };
          const cur = this._step();
          this._renderSets(cur);
          this._renderSelectAndTable(cur);
          this._renderProv();
        };
      });

      const cols = [...g.terminals, this.state.endSym];
      this._q('[data-ll1]').innerHTML =
        '<thead><tr><th scope="col" class="mono">M[A, a]</th>' +
        cols.map((c) => '<th scope="col" class="mono">' + esc(c) + '</th>').join('') +
        '</tr></thead><tbody>' +
        g.nonterminals.map((nt) =>
          '<tr><th scope="row" class="mono">' + esc(nt) + '</th>' +
          cols.map((c) => {
            const ids = liveTable[nt][c] || [];
            if (!ids.length) return '<td class="ffl-empty">·</td>';
            const bad = ids.length > 1;
            const fresh = step.phase === 'select' && ids.includes(step.prodIdx);
            const cls = bad ? 'is-danger' : (fresh ? 'is-primary' : 'is-ok');
            const body = ids.map((id) => {
              const pr = g.prods[id];
              return '<div>' + ruleNum(id) + ' ' + esc(pr.rhs.length ? pr.rhs.join(' ') : EPS) + '</div>';
            }).join('');
            return '<td class="mono ' + cls + '" data-cell-prods="' + ids.join(',') + '">' + body + '</td>';
          }).join('') +
          '</tr>'
        ).join('') +
        '</tbody>';

      if (this.state.hoverProd !== null) this._setHoverProd(this.state.hoverProd);
    }
  }

  window.FirstFollowLabEngine = { PRESETS, parseGrammar, buildDerivation, traceProvenance };
  customElements.define('first-follow-lab', FirstFollowLab);
})();
