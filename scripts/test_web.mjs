#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const WEB = ROOT;
const DATA_DIR = path.join(ROOT, 'data');

const elements = {};
const sandbox = {
  window: null,
  globalThis: null,
  console,
  HTMLElement: class {},
  customElements: { define(name, cls) { elements[name] = cls; } },
  Object, Array, String, Number, Boolean, Map, Set, RegExp, Math, JSON, Error,
  setInterval, clearInterval
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

for (const rel of [
  'assets/katex/katex.min.js',
  'markdown.js',
  'data/bundle.js',
  'assets/lesson/exam-paper-focus.js',
  'assets/lesson/study-guides.js',
  'assets/lesson/sdd-lab.js',
  'assets/lesson/first-follow-lab.js',
  'assets/lesson/lesson.js',
  'assets/lesson/question-trace.js'
]) {
  vm.runInContext(fs.readFileSync(path.join(WEB, rel), 'utf8'), sandbox, { filename: rel });
}

const MD = sandbox.CompilerMarkdown;
const DATA = sandbox.COMPILER_REVIEW_DATA;
const questions = DATA.questions.questions;
const chapters = DATA.knowledge.chapters;

// 1. Data sync with canonical data/*.json (serialize to avoid cross-realm vm prototype mismatch)
for (const name of ['knowledge', 'questions', 'exams']) {
  const disk = JSON.parse(fs.readFileSync(path.join(DATA_DIR, `${name}.json`), 'utf8'));
  assert.equal(JSON.stringify(DATA[name]), JSON.stringify(disk), `bundle.js out of sync with data/${name}.json`);
}

assert.equal(DATA.exams.exams.length, 0, 'expected 0 mock exams');
assert.ok(questions.every((q) => !q.examSet), 'expected no examSet questions');

// 2. Markdown + KaTeX regression checks
const bqHtml = MD.renderMarkdown('> first line\n> second line');
assert.equal(bqHtml, '<blockquote>first line<br/>second line</blockquote>');

const escInline = MD.renderMarkdown('给出 $(a,a)\\$$ 的分析，以及 $aaabd\\$$ 所属文法 $G[S]$。');
assert.ok(!escInline.includes('katex-error'), 'escaped $ inside inline math produced katex-error');
assert.ok(escInline.includes('的分析，以及'), 'escaped $ swallowed prose into math mode');
assert.ok(escInline.includes('所属文法'), 'two \\$$ sequences triggered display math block');

const backSlashBeforeMath = MD.renderInline('\\\\$x$');
assert.ok(backSlashBeforeMath.includes('katex'), 'math after escaped backslash failed');

// 3. Full corpus KaTeX render check (0 errors allowed)
let katexErrorCount = 0;
const checkField = (loc, raw, inline = false) => {
  if (!raw) return;
  const html = inline ? MD.renderInline(String(raw)) : MD.renderMarkdown(String(raw));
  if (html.includes('katex-error')) {
    katexErrorCount++;
    console.error(`KaTeX error in ${loc}`);
  }
  assert.ok(!html.includes('&lt;br/&gt;') || String(raw).includes('<br/>'), `escaped <br/> in ${loc}`);
};

for (const ch of chapters) {
  for (const kp of ch.keyPoints) {
    checkField(`${kp.id}.content`, kp.contentMarkdown);
    for (const field of ['algorithmSteps', 'pitfalls', 'examples']) {
      (kp[field] || []).forEach((item, idx) => checkField(`${kp.id}.${field}[${idx}]`, item, true));
    }
    checkField(`${kp.id}.recap`, kp.recap, true);
  }
}
for (const q of questions) {
  checkField(`${q.id}.stem`, q.stem);
  (q.options || []).forEach((opt, idx) => checkField(`${q.id}.opt[${idx}]`, opt, true));
  checkField(`${q.id}.answer`, q.answer);
  checkField(`${q.id}.analysis`, q.analysis);
}
assert.equal(katexErrorCount, 0, `expected 0 KaTeX errors, got ${katexErrorCount}`);

// 4. Duplicate & dangling relative-reference checks
const norm = (v) => String(v).normalize('NFKC').replace(/\s+/gu, '');
const sigs = new Map();
for (const q of questions) {
  const sig = JSON.stringify([q.type, norm(q.stem), (q.options || []).map(norm), q.images || []]);
  assert.ok(!sigs.has(sig), `duplicate question signature: ${sigs.get(sig)} and ${q.id}`);
  sigs.set(sig, q.id);
  for (const field of ['stem', 'answer', 'analysis']) {
    assert.ok(!/上一题|下一题|前[一\d]+题|同上[题]?/.test(q[field]), `dangling relative ref in ${q.id}.${field}`);
  }
}

// 5. lesson.js slide assets check
const lessonDir = path.join(WEB, 'assets', 'lesson');
const lessonJs = fs.readFileSync(path.join(lessonDir, 'lesson.js'), 'utf8');
const refSlides = new Set([...lessonJs.matchAll(/add\(\d+\s*,\s*(\d+)/g)].map((m) => `slide-${m[1]}.png`));
refSlides.add('slide-16.png'); // ternary i ? 17 : 16
refSlides.add('slide-17.png');
const diskSlides = new Set(fs.readdirSync(lessonDir).filter((f) => f.endsWith('.png')));
assert.deepEqual([...refSlides].sort(), [...diskSlides].sort(), 'lesson slide PNGs mismatch');

// 6. question-trace.js all cases terminate cleanly and resolve in bundle
const qMap = new Map(questions.map((q) => [q.id, q]));
const qtCode = fs.readFileSync(path.join(lessonDir, 'question-trace.js'), 'utf8');
const traceIds = [...qtCode.matchAll(/'(q-[^']+)'/g)].map((m) => m[1]);
const QTrace = elements['question-trace'];
for (const id of traceIds) {
  assert.ok(qMap.has(id), `question-trace references missing id: ${id}`);
  const mk = () => ({ textContent: '', innerHTML: '', disabled: false, open: true, value: '' });
  const els = { '[data-play]': mk(), '[data-back]': mk(), '[data-next]': mk(), output: mk(), '.qt-frame': mk(), details: mk(), select: mk() };
  const inst = new QTrace();
  inst.dataset = { id };
  inst.querySelector = (sel) => els[sel];
  inst.connectedCallback();
  assert.match(els.output.textContent, /^1 \/ \d+$/, `bad trace output for ${id}`);
  if (els.select.onchange) {
    const match = inst.innerHTML.match(/<option>([^<]+)<\/option><option>([^<]+)<\/option>/);
    els.select.onchange({ target: { value: match[2] } });
    assert.match(els.output.textContent, /^1 \/ \d+$/, `bad secondary trace output for ${id}`);
  }
}

// 6b. first-follow-lab.js derivation engine checks
const FFL = sandbox.FirstFollowLabEngine;
assert.ok(FFL && elements['first-follow-lab'], 'first-follow-lab custom element or engine missing');
const fflExpected = {
  'ch05-025': { nullable: ['H', 'K', 'M', 'S'], followL: ['#', 'a', 'b', 'd', 'e', 'o'], isLL1: true },
  'ch05-030': { nullable: ['M'], followM: ['b', 'd'], isLL1: true },
  'ch05-026': { nullable: ["S'", 'T'], followT: ['#', '*'], isLL1: true },
  'chain': { nullable: ['A', 'B', 'C', 'K'], firstS: ['a', 'b', 'c', 'd'], isLL1: true },
  'expr': { nullable: ["E'", "T'"], followF: ['#', ')', '*', '+'], isLL1: true },
  'slide517': { nullable: ['A'], followA: ['b', 'c', 'd'], isLL1: true },
  'conflict': { nullable: ['A'], followA: ['a'], isLL1: false }
};
const sortJson = (arr) => JSON.stringify([...arr].sort());
for (const preset of FFL.PRESETS) {
  const g = FFL.parseGrammar(preset.grammar);
  const d = FFL.buildDerivation(g, '#');
  const exp = fflExpected[preset.id];
  assert.ok(exp, `unexpected preset ${preset.id}`);
  assert.equal(sortJson(d.finalNullable), sortJson(exp.nullable), `${preset.id} nullable mismatch`);
  assert.equal(d.isLL1, exp.isLL1, `${preset.id} isLL1 mismatch`);
  assert.ok(d.invariants.epsOk && d.invariants.endOk, `${preset.id} invariant failed`);
  if (exp.followL) assert.equal(sortJson(d.finalFollow.L), sortJson(exp.followL));
  if (exp.followM) assert.equal(sortJson(d.finalFollow.M), sortJson(exp.followM));
  if (exp.followT) assert.equal(sortJson(d.finalFollow.T), sortJson(exp.followT));
  if (exp.followF) assert.equal(sortJson(d.finalFollow.F), sortJson(exp.followF));
  if (exp.followA) assert.equal(sortJson(d.finalFollow.A), sortJson(exp.followA));
  if (exp.firstS) assert.equal(sortJson(d.finalFirst.S), sortJson(exp.firstS));
  g.prods.forEach((_, idx) => {
    for (const sym of d.finalSelect[idx]) {
      assert.ok(FFL.traceProvenance(d, { kind: 'select', prodIdx: idx, sym }).length >= 1, `${preset.id} missing select provenance`);
    }
  });
}
assert.throws(() => FFL.parseGrammar(''), /至少输入/);
assert.throws(() => FFL.parseGrammar('S a b'), /缺少箭头/);

// 6c. q-ch05-025 offline animation page checks
const demoHtml = fs.readFileSync(path.join(lessonDir, 'q-ch05-025-demo.html'), 'utf8');
assert.ok(!/https?:\/\//.test(demoHtml), 'q-ch05-025-demo.html must stay 100% offline with zero external URLs');
const demoScript = demoHtml.match(/<script>([\s\S]*?)<\/script>/)[1];
new Function(demoScript);
const demoSb = { Object, Array, String, Number, Boolean, Map, Set, Math, JSON };
vm.runInNewContext(demoScript.slice(0, demoScript.indexOf('// UI State & Renderers')) + '; this._out = { PRODS, SELECT_INFO, PROVENANCE, FRAMES };', demoSb);
const { PRODS: dProds, SELECT_INFO: dSel, PROVENANCE: dProv, FRAMES: dFrames } = demoSb._out;
assert.equal(dFrames.length, 29, 'expected 29 frames in q-ch05-025-demo.html');
const dRef = FFL.buildDerivation(FFL.parseGrammar(FFL.PRESETS.find((p) => p.id === 'ch05-025').grammar), '#');
const dLast = dFrames.at(-1).snap;
assert.equal(sortJson(dLast.nullable), sortJson(dRef.finalNullable));
let demoCells = 0;
for (const nt of ['S', 'M', 'H', 'L', 'K']) {
  assert.equal(sortJson(dLast.first[nt]), sortJson(dRef.finalFirst[nt]));
  assert.equal(sortJson(dLast.follow[nt]), sortJson(dRef.finalFollow[nt]));
  for (const sym of dLast.first[nt]) assert.ok(dProv[`first:${nt}:${sym}`], `missing demo prov first:${nt}:${sym}`);
  for (const sym of dLast.follow[nt]) assert.ok(dProv[`follow:${nt}:${sym}`], `missing demo prov follow:${nt}:${sym}`);
}
dProds.forEach((_, i) => {
  assert.equal(sortJson(dSel[i].res), sortJson(dRef.finalSelect[i]));
  demoCells += dSel[i].res.length;
});
assert.equal(demoCells, 20, 'expected 20 filled cells in q-ch05-025-demo.html');

// 6d. study-guides.js KaTeX + question ID reference checks
const GUIDES = sandbox.STUDY_GUIDES;
assert.ok(GUIDES && GUIDES.ch05 && GUIDES.ch06, 'missing ch05/ch06 study guides');
for (const [chId, g] of Object.entries(GUIDES)) {
  assert.ok(g.sections.length >= 5, `${chId} guide too short`);
  for (const sec of g.sections) {
    checkField(`guide.${chId}.${sec.key}`, sec.md);
    for (const qid of sec.questionIds || []) {
      assert.ok(qMap.has(qid), `guide.${chId}.${sec.key} references missing question: ${qid}`);
    }
    for (const lk of sec.links || []) {
      if (lk.href) assert.ok(fs.existsSync(path.join(WEB, lk.href)), `missing guide link: ${lk.href}`);
    }
  }
}
assert.equal(katexErrorCount, 0, `expected 0 KaTeX errors including study guides, got ${katexErrorCount}`);

// 6e. sdd-lab.js animation engine checks
const SDD = sandbox.SddLabEngine;
assert.ok(SDD && elements['sdd-lab'], 'sdd-lab custom element or engine missing');
assert.equal(SDD.runLrSdd('(a,(a))').finalOutput, 2);
assert.equal(SDD.runLrSdd('((a))').finalOutput, 2);
assert.equal(SDD.runLrSdd('((a),(a))').finalOutput, 3);
assert.equal(SDD.runLrSdd('(a,(a))').frames.length, 15);
for (const [qid, ref] of Object.entries(SDD.QUESTION_PRESET_MAP)) {
  assert.ok(qMap.has(qid), `sdd-lab maps missing question: ${qid}`);
  assert.ok(SDD.PRESETS.some((p) => p.id === ref.presetId), `sdd-lab missing preset: ${ref.presetId}`);
}
for (const p of SDD.PRESETS) {
  if (p.mode !== 'tree') continue;
  for (const [vk, vSpec] of Object.entries(p.variants)) {
    const nodeIds = new Set(vSpec.nodes.map((n) => n.id));
    for (const [a, b] of vSpec.edges) {
      assert.ok(nodeIds.has(a) && nodeIds.has(b), `bad edge ${a}->${b} in ${p.id}/${vk}`);
    }
    const frames = SDD.buildTreeFrames(vSpec);
    assert.ok(frames.length >= 4, `too few frames in ${p.id}/${vk}`);
    for (const f of frames) {
      for (const fl of f.flows) {
        assert.ok(nodeIds.has(fl.from) && nodeIds.has(fl.to), `bad flow in ${p.id}/${vk}`);
      }
    }
  }
}

// 6f. exam-paper-focus.js offline engine & reference checks
const epfSrc = fs.readFileSync(path.join(lessonDir, 'exam-paper-focus.js'), 'utf8');
assert.ok(!/https?:\/\//.test(epfSrc), 'exam-paper-focus.js must stay 100% offline with zero external URLs');
const EPF = sandbox.ExamPaperFocusEngine;
assert.ok(EPF && elements['exam-paper-focus'], 'exam-paper-focus custom element or engine missing');
assert.equal(EPF.SLR_MODEL.states.length, 12, 'expected 12 SLR(1) states');
assert.equal(EPF.SLR_MODEL.conflicts.length, 0, 'expected 0 SLR(1) conflicts');
const r1 = EPF.runSlrEval('3*5+4');
assert.equal(r1.finalVal, 19);
assert.equal(r1.frames.length, 14);
assert.equal(EPF.runSlrEval('3+5*4').finalVal, 23);
assert.equal(EPF.runSlrEval('(3+5)*4').finalVal, 32);
assert.equal(EPF.runSlrEval('2*(4+6)*3').finalVal, 60);
const urlRe = /^([AB]([AB01_]*[AB01])*\.)*[AB]([AB01_]*[AB01])*$/;
for (const sample of ['', 'A', 'B0', 'A_1.B0', 'A__B', 'A.B.A0', 'A_', '0A', '_A', '.A', 'A.', 'A..B', 'A_.B', 'A.0B', 'A.B_']) {
  assert.equal(EPF.testUrlString(sample).accepted, urlRe.test(sample), `URL DFA mismatch on ${sample}`);
}
for (const qid of EPF.ALL_RELATED_QIDS) assert.ok(qMap.has(qid), `exam-paper-focus missing related qid: ${qid}`);
for (const it of EPF.OBJECTIVE_ITEMS) {
  if (it.qid) assert.ok(qMap.has(it.qid), `exam-paper-focus objective missing qid: ${it.qid}`);
  if (it.sddQ) assert.ok(qMap.has(it.sddQ), `exam-paper-focus objective missing sddQ: ${it.sddQ}`);
}
assert.ok(fs.existsSync(path.join(WEB, 'assets/images/b483905eff919186-page-032.png')), 'missing q-ch03-012 textbook diagram');

// 7. Exam-focus exclusions & unit coverage sanity check against app.js
const appSrc = fs.readFileSync(path.join(WEB, 'app.js'), 'utf8');
const excludedIds = [...appSrc.match(/const FOCUS_EXCLUDED = new Map\(\[([\s\S]*?)\]\);/)[1].matchAll(/'(q-[^']+)'/g)].map((m) => m[1]);
assert.equal(excludedIds.length, 7, 'expected 7 excluded syllabus questions');
for (const id of excludedIds) assert.ok(qMap.has(id), `excluded id missing: ${id}`);

// 8. Check WCAG AA contrast (>= 4.5) for --danger tokens in styles.css
const css = fs.readFileSync(path.join(WEB, 'styles.css'), 'utf8');
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const dangerMatches = [...css.matchAll(/--danger:\s*(#[0-9a-fA-F]{6})/g)].map((m) => m[1]);
assert.equal(dangerMatches.length, 2, 'expected light and dark --danger hex tokens');
assert.ok(contrast(dangerMatches[0], '#fffeff') >= 4.5, `light --danger contrast too low: ${dangerMatches[0]}`);
assert.ok(contrast(dangerMatches[0], '#f9e9e9') >= 4.5, `light --danger on soft bg too low: ${dangerMatches[0]}`);
assert.ok(contrast(dangerMatches[1], '#27212e') >= 4.5, `dark --danger contrast too low: ${dangerMatches[1]}`);
assert.ok(contrast(dangerMatches[1], '#4a2f38') >= 4.5, `dark --danger on soft bg too low: ${dangerMatches[1]}`);
assert.ok(css.includes('color-scheme: dark;'), 'missing color-scheme: dark in dark theme');

console.log(`PASS: ${chapters.length} chapters, ${questions.length} questions, 0 KaTeX errors, ${traceIds.length} traces, ${excludedIds.length} excluded focus items, contrast OK.`);
