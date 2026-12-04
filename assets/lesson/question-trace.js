(() => {
  // Each row is [left side, space-separated right side, SELECT terminals].
  const listRules = (item, tail, atom) => [
    ['S','( '+item+' )','('], ['S','a','a'], ...(atom ? [['S',atom,atom]] : []),
    [item,'S '+tail, '( a'+(atom ? ' '+atom : '')], [tail,', S '+tail,','], [tail,'',')']
  ];
  const cases = {
    'q-examA-026': {input:'accb#',rules:[['S','a A b','a'],['A','c A','c'],['A','','b']]},
    'q-ch05-026': {input:'a*a*a+a#',rules:[['S',"a T S′",'a'],['S′','* a T S′','*'],['S′','','#'],['T','+ a T','+'],['T','','* #']]},
    'q-ch05-027': {input:'(a,a)$',rules:listRules('L','L′')},
    'q-ch05-030': {input:'aaabd$',rules:[['S','a H','a'],['H','a M d','a'],['H','d','d'],['M','A b','a e'],['M','','b d'],['A','a M','a'],['A','e','e']]},
    'q-ch05-033': {input:'(a,(a,a))#',second:'(((a,a),∩,(a)),a)#',rules:listRules('T','T′','∩')},
    'q-ch05-041': {input:'((a,∧),a)#',rules:listRules('T','T′','∧')},
    'q-ppt-focus-sdd-03': {input:'id+(id+)$',rules:[['E','T R','id ('],['R','+ T R','+'],['R','',') $'],['T','id','id'],['T','( E )','(']]},
    'q-examB-026': {input:'ba#',lr:'SLR(1)',rules:[['S','A a'],['S','b'],['A','b']],
      states:[{S:1,A:2,b:'s3'},{'#':'OK'},{a:'s4'},{a:'r3','#':'r2'},{'#':'r1'}]},
    'q-ch05-028': {input:'ab#',lr:'SLR(1)',rules:[['A','a A d'],['A','a A b'],['A','']],
      states:[{A:1,a:'s2',b:'r3',d:'r3','#':'r3'},{'#':'OK'},{A:3,a:'s2',b:'r3',d:'r3','#':'r3'},{d:'s4',b:'s5'},{b:'r1',d:'r1','#':'r1'},{b:'r2',d:'r2','#':'r2'}]}
  };
  function blockGrammar(id,input,outer,block,first,last) {
    const shifts = {[first]:'s4',[last]:'s5'};
    const reduce = n => ({[first]:'r'+n,[last]:'r'+n,'#':'r'+n});
    cases[id]={input,lr:'LR(1)',rules:[['S',outer],[outer,block+' '+outer],[outer,''],[block,first+' '+block],[block,last]],
      states:[{...shifts,S:1,[outer]:2,[block]:3,'#':'r3'},{'#':'OK'},{'#':'r1'},
        {...shifts,[outer]:6,[block]:3,'#':'r3'},{...shifts,[block]:7},reduce(5),{'#':'r2'},reduce(4)]};
  }
  blockGrammar('q-ch05-024','etet#','E','T','e','t');
  blockGrammar('q-ch05-032','abab#','A','B','a','b');
  const rhsTokens = rhs => rhs ? rhs.split(' ') : [];
  function build(spec,input) {
    const stream=input.match(/id|./gu), end=stream.at(-1), stack=[end], states=[0];
    const frames=[];
    const label=([lhs,rhs])=>lhs+' → '+(rhs||'ε');
    if (!spec.lr) stack.push(spec.rules[0][0]);
    let pos=0;
    while(true) {
      const w=stream[pos], top=stack.at(-1), state=states.at(-1);
      const frame={stack:stack.join(' '),states:spec.lr?states.join(' '):'',pos,stream};
      frames.push(frame);
      if(spec.lr) {
        const action=spec.states[state][w];
        frame.lookup='ACTION['+state+', '+w+'] = '+action;
        if(action==='OK'){frame.action='接受：开始符号已归约，读头到达结束标记。';break;}
        if(action.startsWith('s')){
          const target=Number(action.slice(1));
          frame.action='移进 '+w+'，压入状态 '+target+'，读头向右移动一格。';
          stack.push(w);states.push(target);pos++;
        } else {
          const rule=spec.rules[Number(action.slice(1))-1], size=rhsTokens(rule[1]).length;
          stack.splice(stack.length-size,size);states.splice(states.length-size,size);
          const base=states.at(-1), target=spec.states[base][rule[0]];
          frame.action='按 '+label(rule)+' 归约，弹出 '+size+' 对符号和状态。GOTO['+base+', '+rule[0]+'] = '+target+'，压入 '+rule[0]+' 和状态 '+target+'；读头保持。';
          stack.push(rule[0]);states.push(target);
        }
      } else if(top===w){
        frame.lookup='栈顶 '+top+' 与当前符号相同';
        if(w===end){frame.action='接受：分析栈和输入同时到达结束标记。';break;}
        frame.action='匹配 '+w+'，弹出栈顶，读头前进一格。';stack.pop();pos++;
      } else {
        const rule=spec.rules.find(([lhs,,sel])=>lhs===top && sel.split(' ').includes(w));
        frame.lookup='M['+top+', '+w+']';
        if(!rule){frame.action='空表项，分析停止。'+top+' 的候选式只能从 '+spec.rules.filter(r=>r[0]===top).map(r=>r[2]).join('、')+' 开始，此处不能读 '+w+'。';break;}
        frame.lookup+=' = '+label(rule);
        const push=rhsTokens(rule[1]).reverse();
        frame.action='弹出 '+top+'，'+(push.length?'依次压入 '+push.join('、'):'ε 不入栈')+'，读头保持。';
        stack.pop();stack.push(...push);
      }
    }
    return frames;
  }
  class QuestionTrace extends HTMLElement {
    connectedCallback(){
      const spec=cases[this.dataset.id];
      if(!spec)return;
      this.innerHTML='<details><summary>本题逐步推演 · '+(spec.lr||'LL(1)')+'</summary><div class="qt-body"><p>'+spec.rules.map(([l,r])=>l+' → '+(r||'ε')).join('　｜　')+'</p>'+
        (spec.second?'<label>题设输入 <select><option>'+spec.input+'</option><option>'+spec.second+'</option></select></label>':'')+
        '<div class="trace-controls"><button type="button" class="btn btn--secondary" data-back>上一步</button><button type="button" class="btn btn--primary" data-play>自动播放</button><button type="button" class="btn btn--secondary" data-next>下一步</button><output></output></div><div class="qt-frame" aria-live="polite"></div></div></details>';
      const get=s=>this.querySelector(s), play=get('[data-play]');
      let i=0, frames=build(spec,spec.input);
      const draw=()=>{
        const f=frames[i], last=i===frames.length-1;
        if(last)this.stop();
        get('[data-back]').disabled=!i;get('[data-next]').disabled=last;
        play.textContent=this.timer?'暂停':last?'重新播放':'自动播放';
        get('output').textContent=(i+1)+' / '+frames.length;
        get('.qt-frame').innerHTML='<div>输入带　'+f.stream.map((t,n)=>n===f.pos?'<mark>'+t+'</mark>':t).join(' ')+'</div><div>符号栈　<code>'+f.stack+'</code>（栈顶在右）</div>'+
          (f.states?'<div>状态栈　<code>'+f.states+'</code></div>':'')+'<strong>'+f.lookup+'</strong><p>'+f.action+'</p>';
      };
      const step=d=>{this.stop();i+=d;draw();};
      get('[data-back]').onclick=()=>step(-1);get('[data-next]').onclick=()=>step(1);
      play.onclick=()=>{if(this.timer)this.stop();else{if(i===frames.length-1)i=0;this.timer=setInterval(()=>{i++;draw();},2400);}draw();};
      get('details').ontoggle=()=>{if(!get('details').open){this.stop();draw();}};
      if(spec.second)get('select').onchange=e=>{this.stop();frames=build(spec,e.target.value);i=0;draw();};
      draw();
    }
    stop(){clearInterval(this.timer);this.timer=null;}
    disconnectedCallback(){this.stop();}
  }
  customElements.define('question-trace',QuestionTrace);
  window.questionTraceMarkup=id=>Object.hasOwn(cases,id)?'<question-trace data-id="'+id+'"></question-trace>':'';
})();
