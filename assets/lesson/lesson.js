(() => {
  const rules = ['Z → dAZ', 'Z → bAc', 'A → aA', 'A → e', 'A → ε'];
  const select = ['d', 'b', 'a', 'e', 'bcd'];
  const input = 'bac#';
  const grid = (heads, rows, active = []) => '<div class="lesson-scroll"><table><thead><tr>' +
    heads.map(h => '<th scope="col">' + h + '</th>').join('') + '</tr></thead><tbody>' +
    rows.map((row, r) => '<tr>' + row.map((v, c) =>
      '<td' + (active[0] === r && active[1] === c ? ' class="hit"' : '') + '>' + (v || '—') + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
  const frames = [];
  const add = (chapter, slide, title, why, body) => frames.push({chapter, slide, title, why, body});
  const methods = ['推导与语法树', '递归子程序', 'LL(1) 预测分析', 'SLR(1) 移进归约', '优先分析法'];
  const leaf = s => '<li><span>' + s + '</span></li>';
  const branch = (s, children) => '<li><span>' + s + '</span><ul>' + children + '</ul></li>';
  const forms = ['Z', 'bAc', 'baAc', 'bac'];
  const reasons = ['从开始符号 Z 出发，目标是得到终结符串 bac。# 只标记输入结束。', '使用②展开 Z，得到 b、A、c 三个孩子。', '使用③展开最左边的 A，产生终结符 a 和新的 A。', '使用⑤把内层 A 展开为 ε。叶子从左到右读作 bac，故该串是文法的句子。'];
  forms.forEach((form, i) => {
    const inner = i === 3 ? branch('A', leaf('ε')) : leaf('A');
    const a = i >= 2 ? branch('A', leaf('a') + inner) : leaf('A');
    const tree = i ? branch('Z', leaf('b') + a + leaf('c')) : leaf('Z');
    add(0, i ? 17 : 16, '最左推导 · ' + form, reasons[i], '<p class="lesson-form">' + forms.slice(0,i+1).join(' ⇒ ') + '</p><ul class="lesson-tree">' + tree + '</ul>' +
      (i === 3 ? '<p>三棵非终结符子树的叶串分别是 bac、a、ε。内层 A 一步产生 ε，因此这里的简单短语和句柄都是 ε。</p>' : ''));
  });
  const selection = grid(['编号','产生式','SELECT'], rules.map((v,i) => [i+1,v,'{ '+[...select[i]].join(', ')+' }']));
  add(1,18,'先确定各分支的入口','Z 的两个候选分别以 d、b 开头。A 可推出 ε，因此⑤使用 FOLLOW(A)：在 dAZ 中后继 Z 可以 b 或 d 开头，在 bAc 中后继是 c。同一左部的选择集合两两不交。',selection);
  const calls = [
    ['主程序 → Z',0,'调用 Z','看到 b，按②执行：匹配 b、调用 A、匹配 c。'],
    ['主程序 → Z',1,'匹配 b，NEXT','读头移到 a，进入外层 A。'],
    ['主程序 → Z → A',1,'选择③ A → aA','匹配 a 后，还要递归调用一次 A。'],
    ['主程序 → Z → A → A',2,'选择⑤ A → ε','当前是 c，属于 FOLLOW(A)。内层 A 直接返回，读头停在 c。'],
    ['主程序 → Z → A',2,'外层 A 返回','③的右部已执行完，控制返回 Z。'],
    ['主程序 → Z',2,'匹配 c，NEXT','②的最后一个终结符匹配成功，Z 返回。'],
    ['主程序',3,'检查 #，接受','所有子程序均已返回，输入也已读完。']
  ];
  function tape(pos) {
    return '<div class="lesson-tape" aria-label="输入带">' + [...input].map((c,i) => '<span class="'+(pos===i?'hit':'')+'">'+c+'</span>').join('')+'</div>';
  }
  calls.forEach(([stack,pos,title,why]) => add(1,20,title,why,tape(pos)+'<p>调用栈（栈顶在右）</p><strong>'+stack+'</strong>'));
  const cols = [...'abcde#'];
  const predictive = ['Z','A'].map(lhs => [lhs,...cols.map(c => {
    const n = rules.findIndex((r,i) => r[0] === lhs && select[i].includes(c));
    return n < 0 ? '' : String(n+1);
  })]);
  add(2,21,'用 SELECT 填预测分析表','每条产生式按左部选行，按 SELECT 的元素选列，填入产生式编号。空格表示出错。',selection+grid(['栈顶 / w',...cols],predictive));
  function history(head, rows) {
    return grid(head, rows, [rows.length-1,rows[0].length-1]);
  }
  let stack = ['#','Z'], pos = 0;
  const log = [];
  while (true) {
    const top = stack.at(-1), w=input[pos], row='ZA'.indexOf(top), col=cols.indexOf(w)+1;
    const n=row<0 ? 0 : Number(predictive[row][col]);
    const action=n ? rules[n-1] : top==='#' ? '接受' : '匹配 '+w;
    const rhs=n ? rules[n-1].split(' → ')[1] : '';
    log.push([stack.join(' '),w,input.slice(pos+1)||'空',action]);
    add(2,22,action,n ? '查 M['+top+', '+w+'] 得到第 '+n+' 条产生式。弹出 '+top+ (rhs==='ε'?'，ε 不入栈，读头保持。':'，逆序压入 '+[...rhs].reverse().join('、')+'，读头保持。') :
      top==='#'?'栈底和输入结束标记相遇，接受。':'栈顶与当前符号相同，弹栈并向右读一个符号。',
      tape(pos)+grid(['栈顶 / w',...cols],predictive,[row,col])+history(['操作前的栈（右端为顶）','w','w 后剩余串','本步操作'],log));
    if(top==='#') break;
    stack.pop();
    if(n) { if(rhs!=='ε') stack.push(...[...rhs].reverse()); }
    else pos++;
  }
  const lr = [
    {d:'s2',b:'s5',Z:1},{'#':'OK'},{a:'s8',e:'s10',A:3},{d:'s2',b:'s5',Z:4},
    {'#':'r1'},{a:'s8',e:'s10',A:6},{c:'s7'},{'#':'r2'},{a:'s8',e:'s10',A:9},{},{}
  ];
  for(const i of [2,5,8,9,10]) for(const c of 'bcd') lr[i][c] = i===9?'r3':i===10?'r4':'r5';
  const lrCols=[...cols,'Z','A'];
  const lrRows=lr.map((r,i)=>[String(i),...lrCols.map(c=>r[c])]);
  const lrGrid=(r,c)=>grid(['状态',...lrCols],lrRows,[r,lrCols.indexOf(c)+1]);
  add(3,23,'增广文法与 SLR(1) 分析表','加入 Z′ → Z。s 表示移进，r 表示按编号归约，Z、A 两列是 GOTO。沿用课件的状态编号，归约格按 FOLLOW 填写。',lrGrid());
  stack=[{sym:'#',state:0}]; pos=0;
  const lrLog=[];
  while(true) {
    const state=stack.at(-1).state,w=input[pos],act=lr[state][w];
    const before=stack.map(x=>x.sym+x.state).join(' ');
    let why='',title='',jump='';
    if(act==='OK') {title='接受';why='状态 1 的增广项目已完成，当前为 #。';}
    else if(act.startsWith('s')) {
      title='移进 '+w; why='查 ACTION['+state+', '+w+'] = '+act+'。把符号和目标状态压栈，读头前进一格。';
      stack.push({sym:w,state:Number(act.slice(1))});
    } else {
      const [lhs,rhs]=rules[Number(act.slice(1))-1].split(' → ');
      const count=rhs==='ε'?0:rhs.length;
      stack.splice(stack.length-count,count);
      const base=stack.at(-1).state, dest=lr[base][lhs];
      title='归约 '+lhs+' → '+rhs;
      jump='GOTO['+base+', '+lhs+'] = '+dest;
      why='查 ACTION['+state+', '+w+'] = '+act+'。弹出 '+count+' 对符号和状态，再按 '+jump+' 压入 '+lhs+dest+'。读头保持。';
      stack.push({sym:lhs,state:dest});
    }
    lrLog.push([before,w,input.slice(pos+1)||'空',title]);
    add(3,24,title,why,tape(pos)+lrGrid(state,w)+history(['操作前的符号状态栈','w','w 后剩余串','本步操作'],lrLog));
    if(act==='OK') break;
    if(act.startsWith('s')) pos++;
  }
  add(4,25,'先消除 ε 产生式','A 可空，所以在原右部含 A 的位置各补上省略 A 的候选，再删除 A → ε。',grid(['左部','变换后的右部'],[['Z','dAZ ｜ dZ ｜ bAc ｜ bc'],['A','aA ｜ a ｜ e']]));
  add(4,25,'检验优先关系，结束分析','bAc 中 A 与 c 相邻，给出 A ≐ c。又因 A ⇒ aA，A 可以出现在从 A 推出的串尾，故同一对 A、c 还有 A ⋗ c。关系冲突，简单优先表无法唯一决定动作。', '<p>算符优先法也有前提：产生式右部不能有相邻非终结符。dAZ 中的 A、Z 相邻，因此这道题不能用算符优先法分析。</p>');
  class SyntaxLesson extends HTMLElement {
    connectedCallback() {
      this.index=0;
      this.innerHTML='<h2>语法分析全过程</h2><p>《第五章 语法分析 5》例 5.17 · 分析 bac#</p><p class="lesson-grammar">① Z → dAZ　② Z → bAc　③ A → aA　④ A → e　⑤ A → ε</p><label>教学环节 <select>'+methods.map((m,i)=>'<option value="'+i+'">'+m+'</option>').join('')+'</select></label><div class="trace-controls"><button class="btn btn--secondary" data-back>上一步</button><button class="btn btn--primary" data-play>自动播放</button><button class="btn btn--secondary" data-forward>下一步</button><output></output></div><article></article><details><summary>对照原幻灯片</summary><img loading="lazy"></details>';
      this.querySelector('select').onchange=e=>this.go(frames.findIndex(f=>f.chapter===Number(e.target.value)));
      this.querySelector('[data-back]').onclick=()=>this.go(this.index-1);
      this.querySelector('[data-forward]').onclick=()=>this.go(this.index+1);
      this.querySelector('[data-play]').onclick=()=>{
        if(this.timer) this.stop();
        else {
          if(this.index===frames.length-1)this.index=0;
          this.timer=setInterval(()=>{this.index++;this.draw();},3200);
        }
        this.draw();
      };
      this.draw();
    }
    stop(){clearInterval(this.timer);this.timer=null;}
    disconnectedCallback(){this.stop();}
    go(i){this.stop();this.index=i;this.draw();}
    draw(){
      const f=frames[this.index], last=this.index===frames.length-1;
      if(last)this.stop();
      this.querySelector('select').value=f.chapter;
      this.querySelector('[data-back]').disabled=this.index===0;
      this.querySelector('[data-forward]').disabled=last;
      this.querySelector('[data-play]').textContent=this.timer?'暂停':last?'重新播放':'自动播放';
      this.querySelector('output').textContent=(this.index+1)+' / '+frames.length;
      this.querySelector('article').innerHTML='<h3>'+f.title+'</h3><p>'+f.why+'</p>'+f.body;
      const img=this.querySelector('img');
      img.src='assets/lesson/slide-'+f.slide+'.png';
      img.alt='第五章 语法分析 5，第 '+f.slide+' 页';
      this.querySelector('summary').textContent='对照原幻灯片 · 第 '+f.slide+' 页';
    }
  }
  customElements.define('syntax-lesson',SyntaxLesson);
})();
