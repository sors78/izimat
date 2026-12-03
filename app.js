import { calculate, solveEquation, solveLinearSystem, formatNumber } from './math-engine.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const state = { angleMode: 'rad', result: null, history: loadHistory(), template: null, activeSlot: null, fnLayout: localStorage.getItem('orange-math-fn-layout') || 'between', theme: localStorage.getItem('orange-math-theme') || 'dark', solverTarget: 'equation-input' };
const HISTORY_KEY = 'orange-math-history-v1';
let toastTimer;

function loadHistory() {
  try { const data = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); return Array.isArray(data) ? data.slice(0,20) : []; }
  catch { return []; }
}
function saveHistory() {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(state.history.slice(0,20))); } catch { /* private browsing can disable storage */ }
}
function showToast(message) {
  const node = $('#toast'); node.textContent = message; node.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove('show'), 1900);
}
function setView(name) {
  $$('.nav-tab').forEach(button => {
    const active = button.dataset.view === name;
    button.classList.toggle('active', active);
    button.setAttribute('aria-current', active ? 'page' : 'false');
  });
  $$('.view').forEach(section => section.classList.toggle('active', section.id === `view-${name}`));
  const hash = name === 'calc' ? '#calc' : `#${name}`;
  if (location.hash !== hash) history.replaceState(null, '', hash);
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (name === 'settings') renderSettings();
}
function insertAtCursor(text) {
  const input = $('#expression');
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  input.setRangeText(text, start, end, 'end'); input.focus();
}

const TEMPLATE_DEFS = {
  square: { title: 'Квадрат числа', fields: [{ key: 'base', label: 'Основание' }], build: v => `(${v.base})^2` },
  power: { title: 'Степень', fields: [{ key: 'base', label: 'Основание' }, { key: 'power', label: 'Показатель' }], build: v => `(${v.base})^(${v.power})` },
  exponent: { title: 'Показатель степени', fields: [{ key: 'power', label: 'Показатель' }], build: v => `^(${v.power})` },
  sqrt: { title: 'Квадратный корень', fields: [{ key: 'radicand', label: 'Подкоренное число' }], build: v => `sqrt(${v.radicand})` },
  root: { title: 'Корень n-й степени', fields: [{ key: 'degree', label: 'Степень корня' }, { key: 'radicand', label: 'Подкоренное число' }], build: v => `root(${v.radicand};${v.degree})` },
  lg: { title: 'Десятичный логарифм', fields: [{ key: 'argument', label: 'Аргумент' }], build: v => `log(${v.argument})` },
  ln: { title: 'Натуральный логарифм', fields: [{ key: 'argument', label: 'Аргумент' }], build: v => `ln(${v.argument})` },
  log2: { title: 'Логарифм по основанию 2', fields: [{ key: 'argument', label: 'Аргумент' }], build: v => `log2(${v.argument})` },
  log: { title: 'Логарифм по произвольному основанию', fields: [{ key: 'base', label: 'Основание' }, { key: 'argument', label: 'Аргумент' }], build: v => `logbase(${v.argument};${v.base})` }
};

function renderTemplateBuilder() {
  const host = $('#template-builder');
  host.replaceChildren();
  if (!state.template) { host.hidden = true; return; }
  host.hidden = false;
  const def = TEMPLATE_DEFS[state.template.type];
  const title = document.createElement('p'); title.className = 'template-title'; title.textContent = def.title;
  const slots = document.createElement('div'); slots.className = 'template-slots';
  def.fields.forEach(field => {
    const wrapper = document.createElement('label'); wrapper.className = 'template-field';
    const caption = document.createElement('span'); caption.textContent = field.label;
    const slot = document.createElement('button'); slot.type = 'button'; slot.className = 'template-slot';
    const value = state.template.values[field.key];
    slot.textContent = value || '□';
    slot.classList.toggle('active', state.activeSlot === field.key);
    slot.classList.toggle('filled', Boolean(value));
    slot.setAttribute('aria-label', `${field.label}: ${value || 'пусто'}. Нажмите для ввода`);
    slot.addEventListener('click', () => { state.activeSlot = field.key; renderTemplateBuilder(); });
    wrapper.append(caption, slot); slots.append(wrapper);
  });
  const help = document.createElement('p'); help.className = 'template-help';
  help.textContent = state.activeSlot ? 'Выбрано поле. Вводите число или выражение цифровой клавиатурой.' : 'Нажмите на квадрат, чтобы выбрать поле для ввода.';
  const actions = document.createElement('div'); actions.className = 'template-actions';
  const insert = document.createElement('button'); insert.type = 'button'; insert.className = 'template-insert'; insert.textContent = 'Вставить в выражение';
  const complete = def.fields.every(field => String(state.template.values[field.key] || '').trim().length > 0);
  insert.disabled = !complete;
  insert.addEventListener('click', () => {
    if (!def.fields.every(field => String(state.template.values[field.key] || '').trim())) return;
    insertAtCursor(def.build(state.template.values));
    state.template = null; state.activeSlot = null; renderTemplateBuilder();
    $('#calc-error').textContent = ''; $('#calc-result').textContent = '—'; state.result = null;
    showToast('Функция добавлена в выражение');
  });
  const cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'template-cancel'; cancel.textContent = 'Отмена';
  cancel.addEventListener('click', () => { state.template = null; state.activeSlot = null; renderTemplateBuilder(); });
  actions.append(insert, cancel); host.append(title, slots, help, actions);
}
function startTemplate(type) {
  const def = TEMPLATE_DEFS[type];
  if (!def) return;
  state.template = { type, values: Object.fromEntries(def.fields.map(field => [field.key, ''])) };
  state.activeSlot = def.fields[0].key;
  renderTemplateBuilder();
  if ($('#fn-panel').hidden) setFnPanel(true);
}
function typeIntoActiveSlot(key) {
  if (!state.template || !state.activeSlot) return false;
  const current = state.template.values[state.activeSlot] || '';
  if (key === 'AC') state.template.values[state.activeSlot] = '';
  else if (key === 'BACKSPACE') state.template.values[state.activeSlot] = current.slice(0, -1);
  else if (/^[0-9.+*/^()%\-]$/.test(key)) state.template.values[state.activeSlot] = current + key;
  else return false;
  renderTemplateBuilder();
  return true;
}
function setFnPanel(open) {
  const panel = $('#fn-panel'); const button = $('#fn-toggle');
  panel.hidden = !open;
  button.setAttribute('aria-expanded', String(open));
  button.classList.toggle('active', open);
  $('#calc-control-stack').classList.toggle('fn-open', open);
}
function calculateCurrent() {
  const input = $('#expression');
  const expression = input.value.trim();
  const error = $('#calc-error');
  error.textContent = '';
  if (!expression) { $('#calc-result').textContent = '—'; state.result = null; return; }
  try {
    const value = calculate(expression, { angleMode: state.angleMode });
    const formatted = formatNumber(value, 12);
    $('#calc-result').textContent = formatted;
    state.result = formatted;
    const existing = state.history[0];
    if (!existing || existing.expression !== expression || existing.result !== formatted) {
      state.history.unshift({ expression, result: formatted, time: Date.now() });
      state.history = state.history.slice(0,20); saveHistory(); renderHistory();
    }
  } catch (err) {
    $('#calc-result').textContent = '—'; state.result = null;
    error.textContent = err instanceof Error ? err.message : 'Не удалось вычислить выражение';
  }
}
function renderHistory() {
  const list = $('#history-list'); list.replaceChildren();
  if (!state.history.length) {
    const empty = document.createElement('div'); empty.className = 'empty-state'; empty.textContent = 'Здесь появятся ваши вычисления'; list.append(empty); return;
  }
  for (const item of state.history) {
    const button = document.createElement('button'); button.className = 'history-item'; button.type = 'button';
    const expression = document.createElement('span'); expression.className = 'history-expression'; expression.textContent = item.expression;
    const result = document.createElement('span'); result.className = 'history-value'; result.textContent = `= ${item.result}`;
    button.append(expression, result);
    button.addEventListener('click', () => { $('#expression').value = item.expression; $('#expression').focus(); calculateCurrent(); window.scrollTo({ top:0, behavior:'smooth' }); });
    list.append(button);
  }
}
function setSteps(target, steps) {
  target.replaceChildren();
  for (const step of steps || []) { const li=document.createElement('li'); li.textContent=step; target.append(li); }
}
function setTag(target, text, kind='') {
  target.textContent = text; target.className = `result-tag${kind ? ` ${kind}` : ''}`;
}
function renderEquationResult(result) {
  const answer = $('#equation-answer'); answer.replaceChildren();
  if (result.kind === 'all') {
    const title=document.createElement('strong'); title.className='placeholder-mark'; title.textContent=result.approximate?'x ∈ ОДЗ':'x ∈ ℝ';
    const p=document.createElement('p'); p.textContent='Подходят все значения, при которых обе части уравнения определены (ОДЗ).'; answer.append(title,p); setTag($('#equation-kind'),'БЕСКОНЕЧНО МНОГО','good');
  } else if (result.kind === 'none') {
    const title=document.createElement('strong'); title.className='placeholder-mark'; title.textContent='∅';
    const p=document.createElement('p');
    const boundedSearch = result.approximate && result.degree === undefined;
    p.textContent = boundedSearch ? 'На диапазоне поиска [−100; 100] корни не обнаружены. Это не доказывает, что решений нет за его пределами.' : 'Действительных корней не найдено.';
    answer.append(title,p); setTag($('#equation-kind'),boundedSearch?'НЕ НАЙДЕНО':'НЕТ КОРНЕЙ','warn');
  } else {
    const wrap=document.createElement('div'); wrap.className='root-values';
    result.roots.forEach((root,index)=>{
      const chip=document.createElement('div'); chip.className='root-chip';
      const small=document.createElement('small'); small.textContent=result.roots.length===1?'Корень':'Корень '+(index+1);
      const strong=document.createElement('strong'); strong.textContent=`${result.approximate?'≈ ':''}${formatNumber(root,11)}`;
      chip.append(small,strong); wrap.append(chip);
    });
    answer.append(wrap);
    const p=document.createElement('p'); p.textContent=result.approximate?'Приближённые значения. Проверьте подстановкой в исходное уравнение.':'Действительные корни уравнения.'; answer.append(p);
    setTag($('#equation-kind'),result.approximate?'ПРИБЛИЖЁННО':'РЕШЕНО',result.approximate?'warn':'good');
  }
  setSteps($('#equation-steps'),result.steps);
}
function solveEquationCurrent() {
  $('#equation-error').textContent='';
  try {
    const result=solveEquation($('#equation-input').value,{angleMode:state.angleMode});
    renderEquationResult(result);
  } catch(err) {
    $('#equation-error').textContent=err instanceof Error?err.message:'Не удалось решить уравнение';
    setTag($('#equation-kind'),'ОШИБКА','warn');
  }
}
function renderSystemResult(result) {
  const answer=$('#system-answer'); answer.replaceChildren();
  if(result.kind==='none'||result.kind==='infinite') {
    const strong=document.createElement('strong'); strong.className='placeholder-mark'; strong.textContent=result.kind==='none'?'∅':'∞';
    const p=document.createElement('p'); p.textContent=result.kind==='none'?'Система несовместна: решений нет.':'Система зависимая: бесконечно много решений.';
    answer.append(strong,p); setTag($('#system-kind'),result.kind==='none'?'НЕТ РЕШЕНИЙ':'БЕСКОНЕЧНО','warn');
  } else {
    const wrap=document.createElement('div'); wrap.className='root-values';
    for(const [name,value] of [['x',result.x],['y',result.y]]) {
      const chip=document.createElement('div');chip.className='root-chip';
      const small=document.createElement('small');small.textContent=name;
      const strong=document.createElement('strong');strong.textContent=formatNumber(value,11);
      chip.append(small,strong);wrap.append(chip);
    }
    answer.append(wrap);const p=document.createElement('p');p.textContent='Единственное решение системы.';answer.append(p);setTag($('#system-kind'),'РЕШЕНО','good');
  }
  setSteps($('#system-steps'),result.steps);
}
function solveSystemCurrent() {
  $('#system-error').textContent='';
  try { renderSystemResult(solveLinearSystem($('#system-equation-1').value,$('#system-equation-2').value)); }
  catch(err) { $('#system-error').textContent=err instanceof Error?err.message:'Не удалось решить систему';setTag($('#system-kind'),'ОШИБКА','warn'); }
}

// Settings and reusable solver keyboards
function applyPreferences(){
  document.body.dataset.theme=state.theme;
  const shell=document.querySelector('.app-shell');
  shell.classList.toggle('fn-layout-side',state.fnLayout==='side');
  shell.classList.toggle('fn-layout-between',state.fnLayout==='between');
  // Keep the Fn panel as a direct grid item of the calculator view. This makes
  // both layouts real layout changes instead of an absolutely-positioned overlay.
  const panel=$('#fn-panel');
  const view=$('#view-calc');
  if(panel && view){
    const history=view.querySelector('.history-section');
    if(panel.parentElement!==view) view.insertBefore(panel,history);
    panel.dataset.layout=state.fnLayout;
  }
  const toggle=$('#fn-toggle');
  if(toggle) toggle.setAttribute('aria-controls','fn-panel');
  const meta=document.querySelector('meta[name="theme-color"]'); if(meta)meta.content=state.theme==='light'?'#f3f5f8':'#101114';
}
function renderSettings(){
  $$('[data-theme-choice]').forEach(b=>b.classList.toggle('selected',b.dataset.themeChoice===state.theme));
  $$('[name="fn-layout"]').forEach(r=>r.checked=r.value===state.fnLayout);
}
$$('[data-theme-choice]').forEach(b=>b.addEventListener('click',()=>{state.theme=b.dataset.themeChoice;localStorage.setItem('orange-math-theme',state.theme);applyPreferences();renderSettings();}));
$$('[name="fn-layout"]').forEach(r=>r.addEventListener('change',()=>{state.fnLayout=r.value;localStorage.setItem('orange-math-fn-layout',state.fnLayout);applyPreferences();}));
applyPreferences();
$('#settings-btn').addEventListener('click',()=>setView('settings'));
const solverKeys=['7','8','9','(',')','⌫','4','5','6','x','y','÷','1','2','3','+','−','×','0','.','=','^','√','AC','π','log(','ln(','sin(','cos(',';'];
function renderSolverKeypads(){
  $$('.solver-keypad').forEach(host=>{host.replaceChildren();const targets=host.dataset.target.split(',');
    solverKeys.forEach(key=>{const b=document.createElement('button');b.type='button';b.textContent=key;if(['⌫','AC','=','√','log(','ln(','sin(','cos('].includes(key))b.classList.add('action');b.addEventListener('click',()=>{
      let target=targets.length===1?targets[0]:state.solverTarget;
      if(!targets.includes(target))target=targets[0];
      const input=$('#'+target);if(!input)return;input.focus();
      if(key==='='){target==='equation-input'?solveEquationCurrent():solveSystemCurrent();return;}
      if(key==='AC'){input.value='';return;}
      const start=input.selectionStart??input.value.length,end=input.selectionEnd??input.value.length;
      if(key==='⌫'){if(start!==end)input.setRangeText('',start,end,'end');else if(start>0)input.setRangeText('',start-1,start,'end');}
      else {const val=key==='√'?'sqrt(':key==='÷'?'/':key==='×'?'*':key==='−'?'-':key;input.setRangeText(val,start,end,'end');}
    });host.append(b);});
  });
}
$$(['#system-equation-1','#system-equation-2'].join(',')).forEach(input=>input.addEventListener('focus',()=>{state.solverTarget=input.id;}));
renderSolverKeypads();applyPreferences();

// Main navigation
$$('.nav-tab').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.view)));
// Angle selection
$$('[data-angle]').forEach(button=>button.addEventListener('click',()=>{
  state.angleMode=button.dataset.angle;
  $$('[data-angle]').forEach(b=>{const active=b===button;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  showToast(state.angleMode==='rad'?'Углы: радианы':'Углы: градусы');
  if($('#expression').value.trim()) calculateCurrent();
}));
// Fn menu and math templates
$('#fn-toggle').addEventListener('click', () => setFnPanel($('#fn-panel').hidden));
$('#close-fn').addEventListener('click', () => setFnPanel(false));
$$('[data-template]').forEach(button => button.addEventListener('click', () => startTemplate(button.dataset.template)));
$$('[data-insert]').forEach(button => button.addEventListener('click', () => { insertAtCursor(button.dataset.insert); $('#calc-result').textContent = '—'; state.result = null; }));
// Keypad
$$('[data-key]').forEach(button=>button.addEventListener('click',()=>{
  const key=button.dataset.key;
  if(key==='AC') {
    if(state.template && state.activeSlot) { typeIntoActiveSlot('AC'); return; }
    $('#expression').value=''; $('#calc-result').textContent='—'; $('#calc-error').textContent=''; state.result=null;
    state.template=null; state.activeSlot=null; renderTemplateBuilder();
    $('#expression').focus(); return;
  }
  if(key==='=') { if(state.template) { showToast('Сначала вставьте заполненную функцию'); return; } calculateCurrent(); return; }
  if(typeIntoActiveSlot(key)) return;
  if(key==='^') { startTemplate('exponent'); return; }
  insertAtCursor(key); $('#calc-result').textContent='—'; state.result=null;
}));
$('#backspace').addEventListener('click',()=>{
  if(typeIntoActiveSlot('BACKSPACE')) return;
  const input=$('#expression');const start=input.selectionStart??input.value.length;const end=input.selectionEnd??input.value.length;
  if(start!==end) input.setRangeText('',start,end,'end'); else if(start>0) input.setRangeText('',start-1,start,'end');
  input.focus();
});
$('#clear-expression').addEventListener('click',()=>{ $('#expression').value='';$('#calc-result').textContent='—';$('#calc-error').textContent='';state.result=null;state.template=null;state.activeSlot=null;renderTemplateBuilder();$('#expression').focus(); });
$('#expression').addEventListener('input',()=>{ state.result=null; $('#calc-result').textContent='—'; $('#calc-error').textContent=''; });
$('#expression').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();calculateCurrent();}});
$('#copy-result').addEventListener('click',async()=>{
  if(state.result===null){showToast('Сначала выполните вычисление');return;}
  try { await navigator.clipboard.writeText(state.result);showToast('Результат скопирован'); }
  catch { const t=document.createElement('textarea');t.value=state.result;document.body.append(t);t.select();try{document.execCommand('copy');showToast('Результат скопирован');}catch{showToast('Не удалось скопировать');}t.remove(); }
});
$('#clear-history').addEventListener('click',()=>{state.history=[];saveHistory();renderHistory();showToast('История очищена');});
// Equation solver and examples
$('#solve-equation').addEventListener('click',solveEquationCurrent);
$('#equation-input').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();solveEquationCurrent();}});
$$('[data-equation]').forEach(button=>button.addEventListener('click',()=>{$('#equation-input').value=button.dataset.equation;solveEquationCurrent();}));
$('#solve-system').addEventListener('click',solveSystemCurrent);
$('#system-equation-1').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();solveSystemCurrent();}});
$('#system-equation-2').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();solveSystemCurrent();}});
$$('[data-system-a]').forEach(button=>button.addEventListener('click',()=>{$('#system-equation-1').value=button.dataset.systemA;$('#system-equation-2').value=button.dataset.systemB;solveSystemCurrent();}));
// Geometry Beta: algorithmic 2D constructions, measurements and function plots.
const geoState={mode:'shapes',points:[],scale:25};
const geoSvg=$('#geo-svg'), geoGrid=$('#geo-grid'), geoDrawing=$('#geo-drawing');
function svgEl(tag,attrs={},parent=geoDrawing){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,String(v)));parent.append(n);return n;}
function geoText(x,y,text,parent=geoDrawing){const n=svgEl('text',{x,y,fill:'currentColor','font-size':13,'text-anchor':'middle'},parent);n.textContent=text;return n;}
function drawGrid(){geoGrid.replaceChildren();const ox=320,oy=220,unit=32;for(let x=0;x<=640;x+=unit)svgEl('line',{x1:x,y1:0,x2:x,y2:440,stroke:'currentColor','stroke-opacity':x===ox?.42:.10,'stroke-width':x===ox?2:1},geoGrid);for(let y=0;y<=440;y+=unit)svgEl('line',{x1:0,y1:y,x2:640,y2:y,stroke:'currentColor','stroke-opacity':y===oy?.42:.10,'stroke-width':y===oy?2:1},geoGrid);svgEl('path',{d:`M ${ox} 8 V 432 M 8 ${oy} H 632`,stroke:'currentColor','stroke-width':2,fill:'none'},geoGrid);svgEl('path',{d:`M ${ox-5} 17 L ${ox} 8 L ${ox+5} 17 M 623 ${oy-5} L 632 ${oy} L 623 ${oy+5}`,stroke:'currentColor','stroke-width':2,fill:'none'},geoGrid);for(let i=-9;i<=9;i++){if(i===0)continue;const x=ox+i*unit,y=oy-i*unit;svgEl('line',{x1:x,y1:oy-4,x2:x,y2:oy+4,stroke:'currentColor','stroke-width':1.4},geoGrid);svgEl('line',{x1:ox-4,y1:y,x2:ox+4,y2:y,stroke:'currentColor','stroke-width':1.4},geoGrid);geoText(x,oy+16,String(i),geoGrid);geoText(ox-13,y+4,String(i),geoGrid);}geoText(ox-10,oy+16,'0',geoGrid);geoText(625,oy-12,'X',geoGrid);geoText(ox+14,17,'Y',geoGrid);}
function metric(label,value){const d=document.createElement('div');d.className='geo-metric';const a=document.createElement('span');a.textContent=label;const b=document.createElement('strong');b.textContent=value;d.append(a,b);return d;}
function shapeFields(){const type=$('#geo-shape').value,host=$('#geo-shape-params');host.replaceChildren();const defs=type==='circle'?[['r','Радиус',4]]:type==='square'?[['a','Сторона',5]]:type==='triangle'?[['a','Сторона a',5],['b','Сторона b',6],['c','Сторона c',7]]:type==='trapezoid'?[['a','Основание a',8],['b','Основание b',4],['h','Высота',3]]:type==='regular'?[['n','Количество сторон',6],['a','Сторона',3]]:[['a','Ширина / сторона',6],['b','Высота',4]];defs.forEach(([id,label,val])=>{const l=document.createElement('label');l.className='geo-param';l.textContent=label;const input=document.createElement('input');input.type='number';input.id='geo-'+id;input.min=id==='n'?3:.1;input.max=id==='n'?20:100;input.step=id==='n'?1:.1;input.value=val;input.addEventListener('input',drawShape);l.append(input);host.append(l);});drawShape();}
function gv(id,def){const n=$('#geo-'+id);return n?Number(n.value):def;}
function drawShape(){geoDrawing.replaceChildren();const type=$('#geo-shape').value,m=$('#geo-metrics');m.replaceChildren();$('#geo-stage-title').textContent='Построение: '+$('#geo-shape').selectedOptions[0].text;let pts=[],area=0,per=0,extra='';
 const poly=(p)=>{svgEl('polygon',{points:p.map(q=>q.join(',')).join(' '),fill:'#ff8a28','fill-opacity':.18,stroke:'#ff8a28','stroke-width':3,'stroke-linejoin':'round'});p.forEach((q,i)=>geoText(q[0],q[1]-10,String.fromCharCode(65+i)));};
 if(type==='circle'){const r=Math.max(.1,gv('r',4)),rr=r*22;svgEl('circle',{cx:320,cy:220,r:rr,fill:'#ff8a28','fill-opacity':.16,stroke:'#ff8a28','stroke-width':3});svgEl('line',{x1:320,y1:220,x2:320+rr,y2:220,stroke:'#ff8a28','stroke-width':2});geoText(320+rr/2,208,'r');area=Math.PI*r*r;per=2*Math.PI*r;}
 else if(type==='triangle'){const a=gv('a',5),b=gv('b',6),c=gv('c',7);if(a+b<=c||a+c<=b||b+c<=a){m.append(metric('Ошибка','Такие стороны не образуют треугольник'));return;}const x=(b*b+c*c-a*a)/(2*c),y=Math.sqrt(Math.max(0,b*b-x*x)),k=34;pts=[[320-x*k/2,220+y*k/2],[320+(c-x)*k/2,220+y*k/2],[320-x*k/2,220-y*k/2]];poly(pts);const s=(a+b+c)/2;area=Math.sqrt(s*(s-a)*(s-b)*(s-c));per=a+b+c;extra='Формула Герона';}
 else if(type==='trapezoid'){const a=gv('a',8),b=gv('b',4),h=gv('h',3),k=27,x=320;pts=[[x-a*k/2,220+h*k/2],[x+a*k/2,220+h*k/2],[x+b*k/2,220-h*k/2],[x-b*k/2,220-h*k/2]];poly(pts);area=(a+b)*h/2;per=a+b+2*Math.hypot((a-b)/2,h);}
 else if(type==='regular'){const n=Math.round(gv('n',6)),a=gv('a',3),R=a/(2*Math.sin(Math.PI/n)),k=Math.min(34,150/R);pts=Array.from({length:n},(_,i)=>[320+R*k*Math.cos(2*Math.PI*i/n-Math.PI/2),220+R*k*Math.sin(2*Math.PI*i/n-Math.PI/2)]);poly(pts);area=n*a*a/(4*Math.tan(Math.PI/n));per=n*a;}
 else {const a=gv('a',6),b=type==='square'?a:gv('b',4),k=30,skew=type==='parallelogram'?Math.min(70,b*k*.35):0;pts=[[320-a*k/2+skew,220+b*k/2],[320+a*k/2+skew,220+b*k/2],[320+a*k/2-skew,220-b*k/2],[320-a*k/2-skew,220-b*k/2]];poly(pts);area=a*b;per=2*(a+b);}
 m.append(metric('Площадь',area.toFixed(3)),metric('Периметр',per.toFixed(3)));if(extra)m.append(metric('Метод',extra));$('#geo-caption').textContent='Параметры можно менять — фигура и вычисления обновляются автоматически.';}
function plotFunction(){geoDrawing.replaceChildren();const expr=$('#geo-function').value.trim(),xmin=Number($('#geo-xmin').value),xmax=Number($('#geo-xmax').value),scale=Number($('#geo-scale').value);if(!expr||!Number.isFinite(xmin)||!Number.isFinite(xmax)||xmax<=xmin){showToast('Проверьте функцию и диапазон x');return;}let d='',started=false;for(let i=0;i<=500;i++){const x=xmin+(xmax-xmin)*i/500;let y;try{y=calculate(expr.replace(/\bx\b/g,`(${x})`),{angleMode:state.angleMode});}catch{started=false;continue;}if(!Number.isFinite(y)||Math.abs(y)>1000){started=false;continue;}const px=320+(x-(xmin+xmax)/2)*scale,py=220-y*scale;if(py< -500||py>940){started=false;continue;}d+=(started?'L':'M')+px.toFixed(2)+' '+py.toFixed(2)+' ';started=true;}svgEl('path',{d,fill:'none',stroke:'#ff8a28','stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round'});$('#geo-stage-title').textContent='График y = '+expr;$('#geo-caption').textContent=`Диапазон x: [${xmin}; ${xmax}]. Масштаб можно менять ползунком.`;}
function renderPoints(){geoDrawing.replaceChildren();geoState.points.forEach((p,i)=>{const x=320+p.x*32,y=220-p.y*32;svgEl('circle',{cx:x,cy:y,r:6,fill:'#ff8a28',stroke:'currentColor','stroke-width':1.5});geoText(x,y-12,`${p.name}(${p.x}; ${p.y})`);});const list=$('#geo-point-list');list.replaceChildren();geoState.points.forEach(p=>{const span=document.createElement('span');span.textContent=`${p.name}(${p.x}; ${p.y})`;list.append(span);});const dist=$('#geo-distance');dist.replaceChildren();if(geoState.points.length>=2){const [a,b]=geoState.points.slice(-2),v=Math.hypot(b.x-a.x,b.y-a.y);dist.append(metric('Расстояние между последними точками',v.toFixed(3)));}}
$$('[data-geo-mode]').forEach(b=>b.addEventListener('click',()=>{geoState.mode=b.dataset.geoMode;$$('[data-geo-mode]').forEach(x=>x.classList.toggle('active',x===b));$$('[data-geo-panel]').forEach(p=>{p.hidden=p.dataset.geoPanel!==geoState.mode;p.classList.toggle('active',!p.hidden);});$('#geo-stage-title').textContent=geoState.mode==='shapes'?'Построение фигуры':geoState.mode==='functions'?'График функции':geoState.mode==='points'?'Координатная плоскость':'Решение геометрической задачи';if(geoState.mode==='shapes')drawShape();if(geoState.mode==='functions')plotFunction();if(geoState.mode==='points')renderPoints();if(geoState.mode==='solver')drawGrid();}));
$('#geo-shape').addEventListener('change',shapeFields);$('#geo-plot').addEventListener('click',plotFunction);$('#geo-function').addEventListener('keydown',e=>{if(e.key==='Enter')plotFunction();});$('#geo-scale').addEventListener('input',plotFunction);$('#geo-xmin').addEventListener('change',plotFunction);$('#geo-xmax').addEventListener('change',plotFunction);
$('#geo-add-point').addEventListener('click',()=>{geoState.points.push({x:Number($('#geo-point-x').value),y:Number($('#geo-point-y').value),name:String.fromCharCode(65+geoState.points.length%26)});renderPoints();});$('#geo-clear-points').addEventListener('click',()=>{geoState.points=[];renderPoints();});$('#geo-reset').addEventListener('click',()=>{geoState.points=[];if(geoState.mode==='shapes')shapeFields();else if(geoState.mode==='functions')plotFunction();else renderPoints();});
// Geometry word-problem solver: formula-first, with explicit domain checks.
const geoProblemDefs={
 'right-triangle':{targets:{c:'Гипотенуза c',a:'Катет a',b:'Катет b',area:'Площадь',perimeter:'Периметр'},fields:{c:[['a','Катет a',3],['b','Катет b',5]],a:[['b','Катет b',4],['c','Гипотенуза c',5]],b:[['a','Катет a',3],['c','Гипотенуза c',5]],area:[['a','Катет a',3],['b','Катет b',5]],perimeter:[['a','Катет a',3],['b','Катет b',5]]}},
 triangle:{targets:{area:'Площадь',perimeter:'Периметр'},fields:{area:[['a','Сторона a',3],['b','Сторона b',4],['c','Сторона c',5]],perimeter:[['a','Сторона a',3],['b','Сторона b',4],['c','Сторона c',5]]}},
 rectangle:{targets:{area:'Площадь',perimeter:'Периметр',diagonal:'Диагональ'},fields:{area:[['a','Длина a',6],['b','Ширина b',4]],perimeter:[['a','Длина a',6],['b','Ширина b',4]],diagonal:[['a','Длина a',6],['b','Ширина b',4]]}},
 square:{targets:{area:'Площадь',perimeter:'Периметр',diagonal:'Диагональ'},fields:{area:[['a','Сторона a',5]],perimeter:[['a','Сторона a',5]],diagonal:[['a','Сторона a',5]]}},
 circle:{targets:{area:'Площадь круга',circumference:'Длина окружности',diameter:'Диаметр'},fields:{area:[['r','Радиус r',4]],circumference:[['r','Радиус r',4]],diameter:[['r','Радиус r',4]]}}
};
function geoProblemFields(){const type=$('#geo-problem-shape').value,def=geoProblemDefs[type],target=$('#geo-problem-find'),old=target.value;target.replaceChildren();Object.entries(def.targets).forEach(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;target.append(o);});if(def.targets[old])target.value=old;renderGeoProblemInputs();$('#geo-problem-result').replaceChildren();}
function renderGeoProblemInputs(){const type=$('#geo-problem-shape').value,key=$('#geo-problem-find').value,host=$('#geo-problem-inputs');host.replaceChildren();(geoProblemDefs[type].fields[key]||[]).forEach(([id,label,value])=>{const l=document.createElement('label');l.className='geo-param';l.textContent=label;const input=document.createElement('input');input.type='number';input.id='geo-known-'+id;input.step='any';input.min='0.0000001';input.value=value;l.append(input);host.append(l);});}
function solveGeoProblem(){const type=$('#geo-problem-shape').value,key=$('#geo-problem-find').value,inputs={};(geoProblemDefs[type].fields[key]||[]).forEach(([id])=>inputs[id]=Number($('#geo-known-'+id).value));if(Object.values(inputs).some(v=>!Number.isFinite(v)||v<=0)){showToast('Введите положительные известные величины');return;}let answer,formula,substitution,steps=[];const f=(n)=>Number(n.toFixed(6));
 if(type==='right-triangle'){const {a,b,c}=inputs;if(key==='c'){answer=Math.hypot(a,b);formula='c = √(a² + b²)';substitution=`c = √(${a}² + ${b}²) = √(${a*a+b*b})`;steps=['По теореме Пифагора квадрат гипотенузы равен сумме квадратов катетов.','Подставляем известные катеты.'];}else if(key==='a'||key==='b'){const leg=key==='a'?'b':'a';if(c<=inputs[leg]){showToast('Гипотенуза должна быть больше катета');return;}answer=Math.sqrt(c*c-inputs[leg]**2);formula=`${key} = √(c² − ${leg}²)`;substitution=`${key} = √(${c}² − ${inputs[leg]}²) = √(${f(c*c-inputs[leg]**2)})`;steps=['Выражаем неизвестный катет из теоремы Пифагора.','Вычитаем квадрат известного катета из квадрата гипотенузы.'];}else if(key==='area'){answer=a*b/2;formula='S = ab / 2';substitution=`S = ${a} · ${b} / 2` ;steps=['Площадь прямоугольного треугольника равна половине произведения катетов.'];}else{answer=a+b+Math.hypot(a,b);formula='P = a + b + c, где c = √(a²+b²)';substitution=`P = ${a} + ${b} + √(${a}²+${b}²)`;steps=['Сначала находим гипотенузу по теореме Пифагора.','Складываем три стороны.'];}}
 else if(type==='triangle'){const {a,b,c}=inputs;if(a+b<=c||a+c<=b||b+c<=a){showToast('Эти стороны не образуют треугольник');return;}if(key==='perimeter'){answer=a+b+c;formula='P = a + b + c';substitution=`P = ${a} + ${b} + ${c}`;steps=['Периметр — сумма длин всех сторон.'];}else{const p=(a+b+c)/2;answer=Math.sqrt(p*(p-a)*(p-b)*(p-c));formula='S = √(p(p−a)(p−b)(p−c)), p=(a+b+c)/2';substitution=`p = (${a}+${b}+${c})/2 = ${p}; S = √(${p}·${f(p-a)}·${f(p-b)}·${f(p-c)})`;steps=['Находим полупериметр.','Применяем формулу Герона.'];}}
 else if(type==='rectangle'){const {a,b}=inputs;if(key==='area'){answer=a*b;formula='S = ab';substitution=`S = ${a} · ${b}`;steps=['Площадь прямоугольника — произведение длины и ширины.'];}else if(key==='perimeter'){answer=2*(a+b);formula='P = 2(a+b)';substitution=`P = 2(${a}+${b})`;steps=['Складываем длину и ширину и умножаем на два.'];}else{answer=Math.hypot(a,b);formula='d = √(a²+b²)';substitution=`d = √(${a}²+${b}²)`;steps=['Диагональ — гипотенуза прямоугольного треугольника со сторонами a и b.'];}}
 else if(type==='square'){const a=inputs.a;if(key==='area'){answer=a*a;formula='S = a²';substitution=`S = ${a}²`;steps=['Площадь квадрата равна квадрату стороны.'];}else if(key==='perimeter'){answer=4*a;formula='P = 4a';substitution=`P = 4 · ${a}`;steps=['У квадрата четыре равные стороны.'];}else{answer=a*Math.SQRT2;formula='d = a√2';substitution=`d = ${a}√2`;steps=['Применяем теорему Пифагора к диагонали квадрата.'];}}
 else{const r=inputs.r;if(key==='area'){answer=Math.PI*r*r;formula='S = πr²';substitution=`S = π · ${r}²`;steps=['Площадь круга равна π, умноженному на квадрат радиуса.'];}else if(key==='circumference'){answer=2*Math.PI*r;formula='C = 2πr';substitution=`C = 2π · ${r}`;steps=['Длина окружности равна удвоенному произведению π и радиуса.'];}else{answer=2*r;formula='d = 2r';substitution=`d = 2 · ${r}`;steps=['Диаметр равен двум радиусам.'];}}
 const result=$('#geo-problem-result');result.replaceChildren();const heading=document.createElement('h3');heading.textContent='Решение';result.append(heading);steps.forEach((t,i)=>{const p=document.createElement('p');p.textContent=`${i+1}. ${t}`;result.append(p);});const fm=document.createElement('div');fm.className='geo-solution-formula';fm.textContent='Формула: '+formula;result.append(fm);const sub=document.createElement('p');sub.textContent='Подстановка: '+substitution;result.append(sub);const ans=document.createElement('strong');ans.className='geo-solution-answer';ans.textContent=`Ответ: ${f(answer)}${type==='circle'&&key==='area'?' кв. ед.':type==='circle'&&key==='circumference'?' ед.':' ед.'}`;result.append(ans);}
$('#geo-problem-shape').addEventListener('change',geoProblemFields);$('#geo-problem-find').addEventListener('change',renderGeoProblemInputs);$('#geo-problem-solve').addEventListener('click',solveGeoProblem);geoProblemFields();

drawGrid();shapeFields();

// About modal
const modal=$('#about-modal');
$('#about-btn').addEventListener('click',()=>{modal.hidden=false;$('#close-about').focus();});
$('#close-about').addEventListener('click',()=>{modal.hidden=true;});
modal.addEventListener('click',event=>{if(event.target===modal)modal.hidden=true;});
document.addEventListener('keydown',event=>{if(event.key==='Escape')modal.hidden=true;});
// Install the offline worker. It is intentionally same-origin and dependency-free.
if('serviceWorker' in navigator && (location.protocol==='https:' || location.hostname==='localhost')) {
  window.addEventListener('load',()=>navigator.serviceWorker.register('./service-worker.js').catch(()=>{}));
}

renderHistory();
try { calculateCurrent(); } catch {}
const initialView=location.hash.replace('#','');
if(['equations','systems','reference','geometry','settings'].includes(initialView))setView(initialView);
renderSettings();
