import './pwa-register.js';
import { calculate, solveEquation, solveLinearSystem, formatNumber, formatMathNotation, differentiate, integrateDefinite, evaluateDerivative, stringifyAst } from './math-engine.js';
import { triangle as solveTriangleGeometry, coordinateGeometry, vectorGeometry, solidGeometry } from './geometry-engine.js';

const advancedMath = { differentiate, integrateDefinite, evaluateDerivative };
const advancedGeometry = { solveTriangleGeometry, coordinateGeometry, vectorGeometry, solidGeometry };
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const HISTORY_KEY = 'orange-math-history-v1';
const state = { angleMode: 'rad', result: null, history: loadHistory(), template: null, activeSlot: null, fnLayout: localStorage.getItem('orange-math-fn-layout') || 'between', theme: localStorage.getItem('orange-math-theme') || 'dark', solverTarget: 'equation-input' };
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
let stereometryMountPromise = null;
let spatialToolsMountPromise = null;
function setView(name, { syncHash = true, scroll = true } = {}) {
  const target = $$('.view').find(section => section.id === `view-${name}`);
  const targetTab = $$('.nav-tab').find(button => button.dataset.view === name);
  if (!target || !targetTab) return false;
  $$('.nav-tab').forEach(button => {
    const active = button === targetTab;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  $$('.view').forEach(section => section.classList.toggle('active', section === target));
  const hash = name === 'calc' ? '#calc' : `#${name}`;
  if (syncHash && location.hash !== hash) history.replaceState(null, '', hash);
  if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  if (name === 'settings') renderSettings();
  if (name === 'spatial' && !spatialToolsMountPromise) {
    spatialToolsMountPromise = import('./spatial-tools-ui.js').then(({ mountSpatialTools }) => {
      mountSpatialTools($('#spatial-tools-root'));
    }).catch(error => { spatialToolsMountPromise = null; showToast('Не удалось загрузить инструменты прямых и плоскостей: ' + error.message); });
  }
  if (name === 'stereometry' && !stereometryMountPromise) {
    stereometryMountPromise = import('./stereometry-ui.js').then(({ mountStereometry }) => {
      mountStereometry($('#stereometry-root'));
    }).catch(error => { stereometryMountPromise = null; showToast('Не удалось загрузить 3D-модуль: ' + error.message); });
  }
  return true;
}
function insertAtCursor(text) {
  const input = $('#expression');
  const start = input.selectionStart ?? input.value.length;
  const end = input.selectionEnd ?? input.value.length;
  input.setRangeText(text, start, end, 'end'); input.focus();
}

const toSuperscript = value => String(value).replace(/[0-9-]/g, c => ({'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','-':'⁻'}[c]));
const TEMPLATE_DEFS = {
  square: { title: 'Квадрат числа', fields: [{ key: 'base', label: 'Основание' }], build: v => `(${v.base})²` },
  power: { title: 'Степень', fields: [{ key: 'base', label: 'Основание' }, { key: 'power', label: 'Показатель' }], build: v => `(${v.base})${toSuperscript(v.power)}` },
  powerExpression: { title: 'Степень с выражением', fields: [{ key: 'base', label: 'Основание (число или x)' }, { key: 'power', label: 'Показатель (можно использовать логарифмы и действия)' }], build: v => `(${v.base})^(${v.power})` },
  exponent: { title: 'Показатель степени', fields: [{ key: 'power', label: 'Показатель' }], build: v => toSuperscript(v.power) },
  sqrt: { title: 'Квадратный корень', fields: [{ key: 'radicand', label: 'Подкоренное число' }], build: v => `√(${v.radicand})` },
  root: { title: 'Корень n-й степени', fields: [{ key: 'degree', label: 'Степень корня' }, { key: 'radicand', label: 'Подкоренное число' }], build: v => `${String(v.degree).replace(/0/g,"₀").replace(/1/g,"₁").replace(/2/g,"₂").replace(/3/g,"₃").replace(/4/g,"₄").replace(/5/g,"₅").replace(/6/g,"₆").replace(/7/g,"₇").replace(/8/g,"₈").replace(/9/g,"₉")}√(${v.radicand})` },
  lg: { title: 'Десятичный логарифм', fields: [{ key: 'argument', label: 'Аргумент' }], build: v => `log(${v.argument})` },
  ln: { title: 'Натуральный логарифм', fields: [{ key: 'argument', label: 'Аргумент' }], build: v => `ln(${v.argument})` },
  log2: { title: 'Логарифм по основанию 2', fields: [{ key: 'argument', label: 'Аргумент' }], build: v => `log2(${v.argument})` },
  log: { title: 'Логарифм по произвольному основанию', fields: [{ key: 'base', label: 'Основание' }, { key: 'argument', label: 'Аргумент' }], build: v => `log${String(v.base).replace(/0/g,"₀").replace(/1/g,"₁").replace(/2/g,"₂").replace(/3/g,"₃").replace(/4/g,"₄").replace(/5/g,"₅").replace(/6/g,"₆").replace(/7/g,"₇").replace(/8/g,"₈").replace(/9/g,"₉")}(${v.argument})` }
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
    slot.textContent = formatMathNotation(value || '□');
    slot.classList.toggle('active', state.activeSlot === field.key);
    slot.classList.toggle('filled', Boolean(value));
    slot.setAttribute('aria-label', `${field.label}: ${value || 'пусто'}. Нажмите для ввода`);
    slot.addEventListener('click', () => { state.activeSlot = field.key; renderTemplateBuilder(); });
    wrapper.append(caption, slot); slots.append(wrapper);
  });
  if (state.template.type === 'powerExpression') {
    const snippets = document.createElement('div'); snippets.className = 'template-actions';
    const choices = state.activeSlot === 'power'
      ? [['log₂(', 'log₂'], ['log₁₀(', 'log₁₀'], ['log_', 'logₐ'], ['ln(', 'ln'], ['√(', '√']]
      : state.activeSlot === 'base' ? [['x', 'x'], ['e', 'e'], ['pi', 'π']] : [];
    choices.forEach(([token,label]) => {
      const chip = document.createElement('button'); chip.type='button'; chip.className='template-cancel'; chip.textContent=label;
      chip.addEventListener('click', () => { state.template.values[state.activeSlot] += token; renderTemplateBuilder(); }); snippets.append(chip);
    });
    if (choices.length) host.append(snippets);
  }
  const help = document.createElement('p'); help.className = 'template-help';
  help.textContent = state.activeSlot ? 'Выбрано поле. Для логарифма с любым основанием нажмите logₐ, введите основание, затем (аргумент). Например: log_5(25). Закрывайте все скобки.' : 'Нажмите на квадрат, чтобы выбрать поле для ввода.';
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
  else if (['log₂(','log₁₀(','lg(','ln(','√(','sin(','cos(','tan(',';'].includes(key)) state.template.values[state.activeSlot] = current + key;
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
    const expression = document.createElement('span'); expression.className = 'history-expression'; expression.textContent = formatMathNotation(item.expression);
    const result = document.createElement('span'); result.className = 'history-value'; result.textContent = `= ${item.result}`;
    button.append(expression, result);
    button.addEventListener('click', () => { $('#expression').value = item.expression; $('#expression').focus(); calculateCurrent(); window.scrollTo({ top:0, behavior:'smooth' }); });
    list.append(button);
  }
}
function setSteps(target, steps) {
  target.replaceChildren();
  for (const step of steps || []) { const li=document.createElement('li'); li.textContent=formatMathNotation(step); target.append(li); }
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
const solverKeys=[
  ['AC','AC','utility'],['(','(','utility'],[')',')','utility'],['÷','/','operator'],
  ['7','7'],['8','8'],['9','9'],['×','*','operator'],
  ['4','4'],['5','5'],['6','6'],['−','-','operator'],
  ['1','1'],['2','2'],['3','3'],['+','+','operator'],
  ['0','0'],['.','.'],['x','x','utility'],['xʸ','POWER','operator'],['=','=','equals']
];
const solverFunctions=[
  ['x','x'],['xʸ','POWER'],['x²','^2'],['x³','^3'],
  ['√x','sqrt('],['∛x','cbrt('],['|x|','abs('],['ⁿ√x','root('],
  ['logₐ','log_'],['log₂','log2('],['lg','log('],['ln','ln('],
  ['sin','sin('],['cos','cos('],['tg','tan('],['ctg','cot('],
  ['arcsin','asin('],['arccos','acos('],['arctg','atan('],['exp','exp('],
  ['π','pi'],['e','e'],['n!','!'],[';',';']
];
function getKeyboardTarget(host){
  const targets=(host.dataset.target||'').split(',').filter(Boolean);
  if(host.dataset.scope==='geometry'){
    const active=document.getElementById(state.solverTarget);
    return active&&active.closest('#view-geometry')?active:$('#geo-function');
  }
  if(targets.includes(state.solverTarget))return document.getElementById(state.solverTarget);
  return targets.length?document.getElementById(targets[0]):null;
}
function notifyInput(input){
  input.dispatchEvent(new Event('input',{bubbles:true}));
}
function editKeyboardTarget(input,key){
  if(!input)return;
  input.focus();
  const isNumber=input instanceof HTMLInputElement&&input.type==='number';
  const isText=input instanceof HTMLTextAreaElement||(input instanceof HTMLInputElement&&['text','search','url','tel','password'].includes(input.type));
  if(!isNumber&&!isText){showToast('Выберите текстовое или числовое поле');return;}
  if(key==='AC'){input.value='';notifyInput(input);return;}
  if(key==='BACKSPACE'){
    if(isNumber){input.value=input.value.slice(0,-1);}
    else{
      const start=input.selectionStart??input.value.length,end=input.selectionEnd??input.value.length;
      if(start!==end)input.setRangeText('',start,end,'end');
      else if(start>0)input.setRangeText('',start-1,start,'end');
    }
    notifyInput(input);return;
  }
  if(key==='POWER'&&!isNumber){const start=input.selectionStart??input.value.length,end=input.selectionEnd??input.value.length;input.setRangeText('^()',start,end,'end');input.setSelectionRange(start+2,start+2);notifyInput(input);return;}
  const value=key==='÷'?'/':key==='×'?'*':key==='−'?'-':key;
  if(isNumber){
    if(!/^[0-9.]$/.test(value)&&value!=='-')return;
    if(value==='.'&&input.value.includes('.'))return;
    input.value+=value;
  }else{
    const start=input.selectionStart??input.value.length,end=input.selectionEnd??input.value.length;
    input.setRangeText(value,start,end,'end');
  }
  notifyInput(input);
}
function runKeyboardAction(input){
  if(!input)return;
  const id=input.id;
  if(id==='equation-input')solveEquationCurrent();
  else if(id==='system-equation-1'||id==='system-equation-2')solveSystemCurrent();
  else if(id==='derivative-expression'||id==='derivative-at')calculateDerivativeCurrent();
  else if(id==='integral-expression'||id==='integral-from'||id==='integral-to')calculateIntegralCurrent();
  else if(id==='geo-function')plotFunction();
  else if(id==='geo-point-x'||id==='geo-point-y')$('#geo-add-point').click();
  else if(id.startsWith('geo-known-'))solveGeoProblem();
  else if(id.startsWith('geo-'))drawShape();
}
function renderSolverKeypads(){
  $$('.solver-keypad').forEach(host=>{
    host.replaceChildren();
    const wrap=document.createElement('div');wrap.className='solver-keyboard';
    const head=document.createElement('div');head.className='solver-keypad-head';
    const caption=document.createElement('span');caption.textContent='КЛАВИАТУРА';
    const actions=document.createElement('div');
    const del=document.createElement('button');del.type='button';del.className='clear-link';del.textContent='⌫';del.setAttribute('aria-label','Удалить символ');
    del.addEventListener('click',()=>editKeyboardTarget(getKeyboardTarget(host),'BACKSPACE'));
    const fn=document.createElement('button');fn.type='button';fn.className='solver-fn-toggle';fn.textContent='Fn';fn.setAttribute('aria-expanded','false');
    actions.append(del,fn);head.append(caption,actions);
    const grid=document.createElement('div');grid.className='solver-key-grid';
    solverKeys.forEach(([label,value,kind])=>{
      const b=document.createElement('button');b.type='button';b.className='key'+(kind?' '+kind:'');b.textContent=label;
      b.addEventListener('click',()=>{
        const input=getKeyboardTarget(host);if(!input)return;
        if(value==='='){runKeyboardAction(input);return;}
        editKeyboardTarget(input,value==='AC'?'AC':value);
      });
      grid.append(b);
    });
    const drawer=document.createElement('div');drawer.className='solver-fn-drawer';drawer.hidden=true;
    solverFunctions.forEach(([label,value])=>{
      const b=document.createElement('button');b.type='button';b.textContent=label;
      b.addEventListener('click',()=>{
        const input=getKeyboardTarget(host);if(!input)return;
        if(input instanceof HTMLInputElement&&input.type==='number'){showToast('Функции доступны в текстовых полях');return;}
        editKeyboardTarget(input,value);
      });
      drawer.append(b);
    });
    fn.addEventListener('click',()=>{
      drawer.hidden=!drawer.hidden;fn.setAttribute('aria-expanded',String(!drawer.hidden));fn.classList.toggle('active',!drawer.hidden);
    });
    wrap.append(head,grid,drawer);host.append(wrap);
  });
}
document.addEventListener('focusin',event=>{
  const input=event.target;
  if((input instanceof HTMLInputElement||input instanceof HTMLTextAreaElement)&&input.id)state.solverTarget=input.id;
});
renderSolverKeypads();
applyPreferences();

// Main navigation
$$$('.nav-tab').forEach(button=>button.addEventListener('click',()=>setView(button.dataset.view)));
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
  if(key==='^') { insertAtCursor('^()'); const input=$('#expression'); const p=input.selectionStart??input.value.length; input.setSelectionRange(Math.max(0,p-1),Math.max(0,p-1)); return; }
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
// Calculus tools: symbolic differentiation and adaptive Simpson integration.
function showCalculusError(target,message){$(target).textContent=message;}
function calculateDerivativeCurrent(){
  showCalculusError('#derivative-error','');
  try{
    const source=$('#derivative-expression').value.trim(),atText=$('#derivative-at').value.trim();
    if(!source)throw Error('Введите функцию для дифференцирования');
    if(!atText)throw Error('Укажите точку, в которой нужно вычислить производную');
    const at=Number(atText);if(!Number.isFinite(at))throw Error('Точка должна быть конечным числом');
    const derivative=stringifyAst(differentiate(source,'x',{angleMode:state.angleMode}));
    const value=evaluateDerivative(source,at,{angleMode:state.angleMode});
    $('#derivative-formula').textContent='f′(x) = '+formatMathNotation(derivative);
    $('#derivative-value').textContent=`f′(${formatNumber(at,8)}) = ${formatNumber(value,12)}`;
    $('#derivative-result').hidden=false;
  }catch(err){$('#derivative-result').hidden=true;showCalculusError('#derivative-error',err instanceof Error?err.message:'Не удалось вычислить производную');}
}
function calculateIntegralCurrent(){
  showCalculusError('#integral-error','');
  try{
    const source=$('#integral-expression').value.trim(),fromText=$('#integral-from').value.trim(),toText=$('#integral-to').value.trim();
    if(!source)throw Error('Введите подынтегральную функцию');
    if(!fromText||!toText)throw Error('Укажите оба предела интегрирования');
    const from=Number(fromText),to=Number(toText);if(!Number.isFinite(from)||!Number.isFinite(to))throw Error('Пределы должны быть конечными числами');
    const value=integrateDefinite(source,from,to,{angleMode:state.angleMode});
    $('#integral-value').textContent=`∫[${formatNumber(from,8)}; ${formatNumber(to,8)}] ${formatMathNotation(source)} dx ≈ ${formatNumber(value,12)}`;
    $('#integral-result').hidden=false;
  }catch(err){$('#integral-result').hidden=true;showCalculusError('#integral-error',err instanceof Error?err.message:'Не удалось вычислить интеграл');}
}
$('#calculate-derivative').addEventListener('click',calculateDerivativeCurrent);
$('#derivative-expression').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();calculateDerivativeCurrent();}});
$('#derivative-at').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();calculateDerivativeCurrent();}});
$('#calculate-integral').addEventListener('click',calculateIntegralCurrent);
$('#integral-expression').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();calculateIntegralCurrent();}});
$$('[data-derivative-example]').forEach(button=>button.addEventListener('click',()=>{$('#derivative-expression').value=button.dataset.derivativeExample;calculateDerivativeCurrent();}));
$$('[data-integral-example]').forEach(button=>button.addEventListener('click',()=>{$('#integral-expression').value=button.dataset.integralExample;if(button.dataset.integralFrom!==undefined)$('#integral-from').value=button.dataset.integralFrom;if(button.dataset.integralTo!==undefined)$('#integral-to').value=button.dataset.integralTo;calculateIntegralCurrent();}));
// Geometry workspace: validated 2D constructions, measurements and function plots.
const geoState={mode:'shapes',points:[],scale:25};
const geoSvg=$('#geo-svg'), geoGrid=$('#geo-grid'), geoDrawing=$('#geo-drawing');
function svgEl(tag,attrs={},parent=geoDrawing){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,String(v)));parent.append(n);return n;}
function geoText(x,y,text,parent=geoDrawing){const n=svgEl('text',{x,y,fill:'currentColor','font-size':13,'text-anchor':'middle'},parent);n.textContent=text;return n;}
function drawGrid(){geoGrid.replaceChildren();const ox=320,oy=220,unit=32;for(let x=0;x<=640;x+=unit)svgEl('line',{x1:x,y1:0,x2:x,y2:440,stroke:'currentColor','stroke-opacity':x===ox?.42:.10,'stroke-width':x===ox?2:1},geoGrid);for(let y=0;y<=440;y+=unit)svgEl('line',{x1:0,y1:y,x2:640,y2:y,stroke:'currentColor','stroke-opacity':y===oy?.42:.10,'stroke-width':y===oy?2:1},geoGrid);svgEl('path',{d:`M ${ox} 8 V 432 M 8 ${oy} H 632`,stroke:'currentColor','stroke-width':2,fill:'none'},geoGrid);svgEl('path',{d:`M ${ox-5} 17 L ${ox} 8 L ${ox+5} 17 M 623 ${oy-5} L 632 ${oy} L 623 ${oy+5}`,stroke:'currentColor','stroke-width':2,fill:'none'},geoGrid);for(let i=-9;i<=9;i++){if(i===0)continue;const x=ox+i*unit,y=oy-i*unit;svgEl('line',{x1:x,y1:oy-4,x2:x,y2:oy+4,stroke:'currentColor','stroke-width':1.4},geoGrid);svgEl('line',{x1:ox-4,y1:y,x2:ox+4,y2:y,stroke:'currentColor','stroke-width':1.4},geoGrid);geoText(x,oy+16,String(i),geoGrid);geoText(ox-13,y+4,String(i),geoGrid);}geoText(ox-10,oy+16,'0',geoGrid);geoText(625,oy-12,'X',geoGrid);geoText(ox+14,17,'Y',geoGrid);}
function metric(label,value){const d=document.createElement('div');d.className='geo-metric';const a=document.createElement('span');a.textContent=label;const b=document.createElement('strong');b.textContent=value;d.append(a,b);return d;}
function shapeFields(){const type=$('#geo-shape').value,host=$('#geo-shape-params');host.replaceChildren();const defs=type==='circle'?[['r','Радиус',4]]:type==='square'?[['a','Сторона',5]]:type==='triangle'?[['a','Сторона a',5],['b','Сторона b',6],['c','Сторона c',7]]:type==='trapezoid'?[['a','Основание a',8],['b','Основание b',4],['h','Высота',3]]:type==='regular'?[['n','Количество сторон',6],['a','Сторона',3]]:[['a','Ширина / сторона',6],['b','Высота',4]];defs.forEach(([id,label,val])=>{const l=document.createElement('label');l.className='geo-param';l.textContent=label;const input=document.createElement('input');input.type='number';input.id='geo-'+id;input.min=id==='n'?3:.1;input.max=id==='n'?20:id==='angle'?179:100;input.step=id==='n'?1:.1;input.value=val;input.addEventListener('input',drawShape);l.append(input);host.append(l);});drawShape();}
function gv(id,def){const n=$('#geo-'+id);return n?Number(n.value):def;}
function drawShape(){geoDrawing.replaceChildren();const type=$('#geo-shape').value,m=$('#geo-metrics');m.replaceChildren();$('#geo-stage-title').textContent='Построение: '+$('#geo-shape').selectedOptions[0].text;let pts=[],area=0,per=0,extra='';
 const poly=(p)=>{svgEl('polygon',{points:p.map(q=>q.join(',')).join(' '),fill:'#ff8a28','fill-opacity':.18,stroke:'#ff8a28','stroke-width':3,'stroke-linejoin':'round'});p.forEach((q,i)=>geoText(q[0],q[1]-10,String.fromCharCode(65+i)));};
 if(type==='circle'){const rawR=gv('r',4);if(!(rawR>0)){m.append(metric('Ошибка','Радиус должен быть положительным'));return;}const r=rawR,rr=r*22;svgEl('circle',{cx:320,cy:220,r:rr,fill:'#ff8a28','fill-opacity':.16,stroke:'#ff8a28','stroke-width':3});svgEl('line',{x1:320,y1:220,x2:320+rr,y2:220,stroke:'#ff8a28','stroke-width':2});geoText(320+rr/2,208,'r');area=Math.PI*r*r;per=2*Math.PI*r;}
 else if(type==='triangle'){const a=gv('a',5),b=gv('b',6),c=gv('c',7);if(!(a>0&&b>0&&c>0)){m.append(metric('Ошибка','Стороны должны быть положительными'));return;}if(a+b<=c||a+c<=b||b+c<=a){m.append(metric('Ошибка','Такие стороны не образуют треугольник'));return;}const x=(b*b+c*c-a*a)/(2*c),y=Math.sqrt(Math.max(0,b*b-x*x)),k=34;pts=[[320-x*k/2,220+y*k/2],[320+(c-x)*k/2,220+y*k/2],[320-x*k/2,220-y*k/2]];poly(pts);const s=(a+b+c)/2;area=Math.sqrt(s*(s-a)*(s-b)*(s-c));per=a+b+c;extra='Формула Герона';}
 else if(type==='trapezoid'){const a=gv('a',8),b=gv('b',4),h=gv('h',3),k=27,x=320;if(!(a>0&&b>0&&h>0)){m.append(metric('Ошибка','Все размеры должны быть положительными'));return;}pts=[[x-a*k/2,220+h*k/2],[x+a*k/2,220+h*k/2],[x+b*k/2,220-h*k/2],[x-b*k/2,220-h*k/2]];poly(pts);area=(a+b)*h/2;per=a+b+2*Math.hypot((a-b)/2,h);extra='Равнобедренная трапеция (боковые стороны равны)';}
 else if(type==='parallelogram'){const a=gv('a',6),b=gv('b',5),angle=gv('angle',60);if(!(a>0&&b>0&&angle>0&&angle<180)){m.append(metric('Ошибка','Стороны должны быть положительными, угол — от 0° до 180°'));return;}const rad=angle*Math.PI/180,height=b*Math.sin(rad),shift=b*Math.cos(rad),k=30,x=320,y=220;pts=[[x-a*k/2-shift*k/2,y+height*k/2],[x+a*k/2-shift*k/2,y+height*k/2],[x+a*k/2+shift*k/2,y-height*k/2],[x-a*k/2+shift*k/2,y-height*k/2]];poly(pts);area=a*height;per=2*(a+b);extra=`Высота h = b·sin(${angle}°)`;}
 else if(type==='regular'){const rawN=gv('n',6),a=gv('a',3);if(!Number.isInteger(rawN)||rawN<3||rawN>20||!(a>0)){m.append(metric('Ошибка','Число сторон должно быть целым от 3 до 20, сторона — положительной'));return;}const n=rawN,R=a/(2*Math.sin(Math.PI/n)),k=Math.min(34,150/R);pts=Array.from({length:n},(_,i)=>[320+R*k*Math.cos(2*Math.PI*i/n-Math.PI/2),220+R*k*Math.sin(2*Math.PI*i/n-Math.PI/2)]);poly(pts);area=n*a*a/(4*Math.tan(Math.PI/n));per=n*a;}
 else {const a=gv('a',6),b=type==='square'?a:gv('b',4),k=30;if(!(a>0&&b>0)){m.append(metric('Ошибка','Все размеры должны быть положительными'));return;}pts=[[320-a*k/2,220+b*k/2],[320+a*k/2,220+b*k/2],[320+a*k/2,220-b*k/2],[320-a*k/2,220-b*k/2]];poly(pts);area=a*b;per=2*(a+b);}
 m.append(metric('Площадь',area.toFixed(3)),metric('Периметр',per.toFixed(3)));if(extra)m.append(metric('Метод',extra));$('#geo-caption').textContent='Параметры можно менять — фигура и вычисления обновляются автоматически.';}
function plotFunction(){geoDrawing.replaceChildren();const expr=$('#geo-function').value.trim(),xmin=Number($('#geo-xmin').value),xmax=Number($('#geo-xmax').value),scale=Number($('#geo-scale').value);if(!expr||!Number.isFinite(xmin)||!Number.isFinite(xmax)||xmax<=xmin){showToast('Проверьте функцию и диапазон x');return;}let d='',started=false;for(let i=0;i<=500;i++){const x=xmin+(xmax-xmin)*i/500;let y;try{y=calculate(expr.replace(/\bx\b/g,`(${x})`),{angleMode:state.angleMode});}catch{started=false;continue;}if(!Number.isFinite(y)||Math.abs(y)>1000){started=false;continue;}const px=320+(x-(xmin+xmax)/2)*scale,py=220-y*scale;if(py< -500||py>940){started=false;continue;}d+=(started?'L':'M')+px.toFixed(2)+' '+py.toFixed(2)+' ';started=true;}svgEl('path',{d,fill:'none',stroke:'#ff8a28','stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round'});$('#geo-stage-title').textContent='График y = '+expr;$('#geo-caption').textContent=`Диапазон x: [${xmin}; ${xmax}]. Масштаб можно менять ползунком.`;}
function renderPoints(){geoDrawing.replaceChildren();geoState.points.forEach((p,i)=>{const x=320+p.x*32,y=220-p.y*32;svgEl('circle',{cx:x,cy:y,r:6,fill:'#ff8a28',stroke:'currentColor','stroke-width':1.5});geoText(x,y-12,`${p.name}(${p.x}; ${p.y})`);});const list=$('#geo-point-list');list.replaceChildren();geoState.points.forEach(p=>{const span=document.createElement('span');span.textContent=`${p.name}(${p.x}; ${p.y})`;list.append(span);});const dist=$('#geo-distance');dist.replaceChildren();if(geoState.points.length>=2){const [a,b]=geoState.points.slice(-2),v=Math.hypot(b.x-a.x,b.y-a.y);dist.append(metric('Расстояние между последними точками',v.toFixed(3)));}}
$$('[data-geo-mode]').forEach(b=>b.addEventListener('click',()=>{geoState.mode=b.dataset.geoMode;$$('[data-geo-mode]').forEach(x=>x.classList.toggle('active',x===b));$$('[data-geo-panel]').forEach(p=>{p.hidden=p.dataset.geoPanel!==geoState.mode;p.classList.toggle('active',!p.hidden);});$('#geo-stage-title').textContent=geoState.mode==='shapes'?'Построение фигуры':geoState.mode==='functions'?'График функции':geoState.mode==='points'?'Координатная плоскость':'Решение геометрической задачи';if(geoState.mode==='shapes')drawShape();if(geoState.mode==='functions')plotFunction();if(geoState.mode==='points')renderPoints();if(geoState.mode==='solver')drawGrid();}));
$('#geo-shape').addEventListener('change',shapeFields);$('#geo-plot').addEventListener('click',plotFunction);$('#geo-function').addEventListener('keydown',e=>{if(e.key==='Enter')plotFunction();});$('#geo-scale').addEventListener('input',plotFunction);$('#geo-xmin').addEventListener('change',plotFunction);$('#geo-xmax').addEventListener('change',plotFunction);
$('#geo-add-point').addEventListener('click',()=>{const xText=$('#geo-point-x').value.trim(),yText=$('#geo-point-y').value.trim(),x=Number(xText),y=Number(yText);if(!xText||!yText||!Number.isFinite(x)||!Number.isFinite(y)){showToast('Введите конечные координаты X и Y');return;}if(Math.abs(x)>9||Math.abs(y)>6){showToast('Для отображения используйте X от −9 до 9 и Y от −6 до 6');return;}geoState.points.push({x,y,name:String.fromCharCode(65+geoState.points.length%26)});renderPoints();});$('#geo-clear-points').addEventListener('click',()=>{geoState.points=[];renderPoints();});$('#geo-reset').addEventListener('click',()=>{geoState.points=[];if(geoState.mode==='shapes')shapeFields();else if(geoState.mode==='functions')plotFunction();else renderPoints();});
// Geometry word-problem solver: formula-first, with explicit domain checks.
const geoProblemDefs={
 'right-triangle':{targets:{c:'Гипотенуза c',a:'Катет a',b:'Катет b',area:'Площадь',perimeter:'Периметр'},fields:{c:[['a','Катет a',3],['b','Катет b',5]],a:[['b','Катет b',4],['c','Гипотенуза c',5]],b:[['a','Катет a',3],['c','Гипотенуза c',5]],area:[['a','Катет a',3],['b','Катет b',5]],perimeter:[['a','Катет a',3],['b','Катет b',5]]}},
 triangle:{targets:{area:'Площадь',perimeter:'Периметр',height:'Высота к стороне a'},fields:{area:[['a','Сторона a',3],['b','Сторона b',4],['c','Сторона c',5]],perimeter:[['a','Сторона a',3],['b','Сторона b',4],['c','Сторона c',5]],height:[['a','Основание a',6],['area','Площадь',12]]}},
 rectangle:{targets:{area:'Площадь',perimeter:'Периметр',diagonal:'Диагональ'},fields:{area:[['a','Длина a',6],['b','Ширина b',4]],perimeter:[['a','Длина a',6],['b','Ширина b',4]],diagonal:[['a','Длина a',6],['b','Ширина b',4]]}},
 square:{targets:{area:'Площадь',perimeter:'Периметр',diagonal:'Диагональ'},fields:{area:[['a','Сторона a',5]],perimeter:[['a','Сторона a',5]],diagonal:[['a','Сторона a',5]]}},
 circle:{targets:{area:'Площадь круга',circumference:'Длина окружности',diameter:'Диаметр'},fields:{area:[['r','Радиус r',4]],circumference:[['r','Радиус r',4]],diameter:[['r','Радиус r',4]]}},
 equilateral:{targets:{area:'Площадь',perimeter:'Периметр',height:'Высота'},fields:{area:[['a','Сторона a',6]],perimeter:[['a','Сторона a',6]],height:[['a','Сторона a',6]]}},
 isosceles:{targets:{area:'Площадь',perimeter:'Периметр',height:'Высота к основанию'},fields:{area:[['a','Боковая сторона a',5],['b','Основание b',6]],perimeter:[['a','Боковая сторона a',5],['b','Основание b',6]],height:[['a','Боковая сторона a',5],['b','Основание b',6]]}},
 parallelogram:{targets:{area:'Площадь',perimeter:'Периметр'},fields:{area:[['a','Основание a',8],['h','Высота h',4]],perimeter:[['a','Сторона a',8],['b','Сторона b',5]]}},
 rhombus:{targets:{area:'Площадь',perimeter:'Периметр',height:'Высота',diagonal:'Вторая диагональ'},fields:{area:[['d1','Диагональ d₁',6],['d2','Диагональ d₂',8]],perimeter:[['a','Сторона a',5]],height:[['a','Сторона a',5],['area','Площадь',20]],diagonal:[['a','Сторона a',5],['d1','Диагональ d₁',6]]}},
 trapezoid:{targets:{area:'Площадь',perimeter:'Периметр'},fields:{area:[['a','Основание a',8],['b','Основание b',4],['h','Высота h',3]],perimeter:[['a','Основание a',8],['b','Основание b',4],['c','Боковая сторона c',3],['d','Боковая сторона d',3]]}},
 'regular-polygon':{targets:{perimeter:'Периметр',area:'Площадь'},fields:{perimeter:[['n','Число сторон n',6],['a','Сторона a',4]],area:[['n','Число сторон n',6],['a','Сторона a',4]]}},
 ellipse:{targets:{area:'Площадь',approxPerimeter:'Приближённый периметр'},fields:{area:[['a','Полуось a',5],['b','Полуось b',3]],approxPerimeter:[['a','Полуось a',5],['b','Полуось b',3]]}},
 sector:{targets:{area:'Площадь сектора',arc:'Длина дуги'},fields:{area:[['r','Радиус r',4],['angle','Угол в градусах',90]],arc:[['r','Радиус r',4],['angle','Угол в градусах',90]]}},
 cube:{targets:{volume:'Объём',area:'Площадь поверхности',diagonal:'Диагональ'},fields:{volume:[['a','Ребро a',3]],area:[['a','Ребро a',3]],diagonal:[['a','Ребро a',3]]}},
 cuboid:{targets:{volume:'Объём',area:'Площадь поверхности',diagonal:'Диагональ'},fields:{volume:[['a','Длина a',4],['b','Ширина b',3],['c','Высота c',2]],area:[['a','Длина a',4],['b','Ширина b',3],['c','Высота c',2]],diagonal:[['a','Длина a',4],['b','Ширина b',3],['c','Высота c',2]]}},
 cylinder:{targets:{volume:'Объём',area:'Полная площадь поверхности',lateral:'Боковая площадь'},fields:{volume:[['r','Радиус r',3],['h','Высота h',5]],area:[['r','Радиус r',3],['h','Высота h',5]],lateral:[['r','Радиус r',3],['h','Высота h',5]]}},
 cone:{targets:{volume:'Объём',area:'Полная площадь поверхности',lateral:'Боковая площадь'},fields:{volume:[['r','Радиус r',3],['h','Высота h',4]],area:[['r','Радиус r',3],['l','Образующая l',5]],lateral:[['r','Радиус r',3],['l','Образующая l',5]]}},
 sphere:{targets:{volume:'Объём шара',area:'Площадь сферы'},fields:{volume:[['r','Радиус r',3]],area:[['r','Радиус r',3]]}},
 prism:{targets:{volume:'Объём прямой призмы',lateral:'Боковая поверхность',area:'Полная поверхность'},fields:{volume:[['base','Площадь основания',12],['h','Высота призмы',5]],lateral:[['perimeter','Периметр основания',14],['h','Высота призмы',5]],area:[['base','Площадь основания',12],['perimeter','Периметр основания',14],['h','Высота призмы',5]]}},
 pyramid:{targets:{volume:'Объём правильной пирамиды',lateral:'Боковая поверхность',area:'Полная поверхность'},fields:{volume:[['base','Площадь основания',12],['h','Высота пирамиды',5]],lateral:[['perimeter','Периметр основания',14],['l','Апофема боковой грани',5]],area:[['base','Площадь основания',12],['perimeter','Периметр основания',14],['l','Апофема боковой грани',5]]}}
};
function geoProblemFields(){const type=$('#geo-problem-shape').value,def=geoProblemDefs[type],target=$('#geo-problem-find'),old=target.value;target.replaceChildren();Object.entries(def.targets).forEach(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;target.append(o);});if(def.targets[old])target.value=old;renderGeoProblemInputs();$('#geo-problem-result').replaceChildren();}
function renderGeoProblemInputs(){const type=$('#geo-problem-shape').value,key=$('#geo-problem-find').value,host=$('#geo-problem-inputs');host.replaceChildren();(geoProblemDefs[type].fields[key]||[]).forEach(([id,label,value])=>{const l=document.createElement('label');l.className='geo-param';l.textContent=label;const input=document.createElement('input');input.type='number';input.id='geo-known-'+id;input.step='any';input.value=value;l.append(input);host.append(l);});}
function solveGeoProblem(){const type=$('#geo-problem-shape').value,key=$('#geo-problem-find').value,inputs={};(geoProblemDefs[type].fields[key]||[]).forEach(([id])=>inputs[id]=Number($('#geo-known-'+id).value));if(Object.values(inputs).some(v=>!Number.isFinite(v)||v<=0)){showToast('Введите корректные положительные значения');return;}let answer,formula,substitution,steps=[];const f=n=>Number(n.toFixed(6));const {a,b,c,d,h,r,l,n,angle,base,d1,d2,area,perimeter}=inputs;
const set=(v,fo,s,st)=>{answer=v;formula=fo;substitution=s;steps=st;};
if(type==='right-triangle'){if(key==='c'){set(Math.hypot(a,b),'c = √(a² + b²)',`c = √(${a}² + ${b}²)`,['Применяем теорему Пифагора.']);}else if(key==='a'||key==='b'){const leg=key==='a'?'b':'a';if(c<=inputs[leg])return showToast('Гипотенуза должна быть больше катета');set(Math.sqrt(c*c-inputs[leg]**2),`${key} = √(c² − ${leg}²)`,`${key} = √(${c}² − ${inputs[leg]}²)`,['Выражаем катет из теоремы Пифагора.']);}else if(key==='area')set(a*b/2,'S = ab / 2',`S = ${a} · ${b} / 2`,['Площадь равна половине произведения катетов.']);else set(a+b+Math.hypot(a,b),'P = a + b + √(a²+b²)',`P = ${a} + ${b} + √(${a}²+${b}²)`,['Находим гипотенузу.','Складываем стороны.']);}
else if(type==='triangle'){if(key==='height')set(2*area/a,'hₐ = 2S/a',`hₐ = 2·${area}/${a}`,['Используем формулу площади треугольника.']);else if(key==='perimeter')set(a+b+c,'P = a+b+c',`P = ${a}+${b}+${c}`,['Периметр — сумма сторон.']);else{if(a+b<=c||a+c<=b||b+c<=a)return showToast('Нарушено неравенство треугольника');const q=(a+b+c)/2;set(solveTriangleGeometry({a,b,c}).area,'S = √(p(p−a)(p−b)(p−c))',`p=(${a}+${b}+${c})/2=${f(q)}; S=√(${f(q*(q-a)*(q-b)*(q-c))})`,['Находим полупериметр.','Применяем формулу Герона.']);}}
else if(type==='rectangle'){if(key==='area')set(a*b,'S = ab',`S=${a}·${b}`,['Площадь — произведение сторон.']);else if(key==='perimeter')set(2*(a+b),'P=2(a+b)',`P=2(${a}+${b})`,['Сумму смежных сторон умножаем на два.']);else set(Math.hypot(a,b),'d=√(a²+b²)',`d=√(${a}²+${b}²)`,['Теорема Пифагора.']);}
else if(type==='square'){if(key==='area')set(a*a,'S=a²',`S=${a}²`,['Возводим сторону в квадрат.']);else if(key==='perimeter')set(4*a,'P=4a',`P=4·${a}`,['У квадрата четыре равные стороны.']);else set(a*Math.sqrt(2),'d=a√2',`d=${a}√2`,['Теорема Пифагора.']);}
else if(type==='circle'){if(key==='area')set(Math.PI*r*r,'S=πr²',`S=π·${r}²`,['Площадь круга.']);else if(key==='circumference')set(2*Math.PI*r,'C=2πr',`C=2π·${r}`,['Длина окружности.']);else set(2*r,'d=2r',`d=2·${r}`,['Диаметр равен двум радиусам.']);}
else if(type==='equilateral'){if(key==='area')set(Math.sqrt(3)*a*a/4,'S=a²√3/4',`S=${a}²√3/4`,['Формула площади равностороннего треугольника.']);else if(key==='perimeter')set(3*a,'P=3a',`P=3·${a}`,['Три равные стороны.']);else set(a*Math.sqrt(3)/2,'h=a√3/2',`h=${a}√3/2`,['Высота делит треугольник на два прямоугольных.']);}
else if(type==='isosceles'){if(key==='perimeter')set(2*a+b,'P=2a+b',`P=2·${a}+${b}`,['Складываем боковые стороны и основание.']);else{const hh=Math.sqrt(a*a-b*b/4);if(hh<=0)return showToast('Боковая сторона должна быть больше половины основания');if(key==='height')set(hh,'h=√(a²−b²/4)',`h=√(${a}²−${b}²/4)`,['Высота делит основание пополам.','Применяем теорему Пифагора.']);else set(b*hh/2,'S=bh/2',`S=${b}·${f(hh)}/2`,['Находим высоту через теорему Пифагора.','Вычисляем площадь.']);}}
else if(type==='parallelogram'){if(key==='area')set(a*h,'S=ah',`S=${a}·${h}`,['Площадь параллелограмма — основание на высоту.']);else set(2*(a+b),'P=2(a+b)',`P=2(${a}+${b})`,['Сумму двух соседних сторон умножаем на два.']);}
else if(type==='rhombus'){if(key==='area')set(d1*d2/2,'S=d₁d₂/2',`S=${d1}·${d2}/2`,['Площадь ромба — половина произведения диагоналей.']);else if(key==='perimeter')set(4*a,'P=4a',`P=4·${a}`,['Все стороны ромба равны.']);else if(key==='height')set(area/a,'h=S/a',`h=${area}/${a}`,['Высота равна площади, делённой на сторону.']);else{if(d1>=2*a)return showToast('Диагональ должна быть меньше удвоенной стороны');set(Math.sqrt(4*a*a-d1*d1),'d₂=√(4a²−d₁²)',`d₂=√(4·${a}²−${d1}²)`,['Диагонали ромба перпендикулярны и делятся пополам.']);}}
else if(type==='trapezoid'){if(key==='area')set((a+b)*h/2,'S=(a+b)h/2',`S=(${a}+${b})·${h}/2`,['Среднюю линию трапеции умножаем на высоту.']);else set(a+b+c+d,'P=a+b+c+d',`P=${a}+${b}+${c}+${d}`,['Периметр — сумма четырёх сторон.']);}
else if(type==='regular-polygon'){if(!Number.isInteger(n)||n<3)return showToast('Число сторон должно быть целым и не меньше 3');if(key==='perimeter')set(n*a,'P=na',`P=${n}·${a}`,['Умножаем сторону на число сторон.']);else set(n*a*a/(4*Math.tan(Math.PI/n)),'S=na²/(4tg(π/n))',`S=${n}·${a}²/(4tg(π/${n}))`,['Используем формулу площади правильного n-угольника.']);}
else if(type==='ellipse'){if(key==='area')set(Math.PI*a*b,'S=πab',`S=π·${a}·${b}`,['Площадь эллипса через полуоси.']);else set(Math.PI*(3*(a+b)-Math.sqrt((3*a+b)*(a+3*b))),'P≈π[3(a+b)−√((3a+b)(a+3b))]',`Подставляем a=${a}, b=${b}`,['Используем приближение Рамануджана для периметра эллипса.']);}
else if(type==='sector'){if(angle<0||angle>360)return showToast('Угол сектора должен быть от 0° до 360°');if(key==='area')set(Math.PI*r*r*angle/360,'S=πr²·α/360°',`S=π·${r}²·${angle}/360`,['Доля площади круга пропорциональна центральному углу.']);else set(2*Math.PI*r*angle/360,'l=2πr·α/360°',`l=2π·${r}·${angle}/360`,['Доля длины окружности пропорциональна центральному углу.']);}
else if(type==='cube'){if(key==='volume')set(a**3,'V=a³',`V=${a}³`,['Объём — произведение трёх рёбер.']);else if(key==='area')set(6*a*a,'S=6a²',`S=6·${a}²`,['Шесть одинаковых квадратных граней.']);else set(a*Math.sqrt(3),'d=a√3',`d=${a}√3`,['Пространственная диагональ куба.']);}
else if(type==='cuboid'){if(key==='volume')set(a*b*c,'V=abc',`V=${a}·${b}·${c}`,['Перемножаем длину, ширину и высоту.']);else if(key==='area')set(2*(a*b+b*c+a*c),'S=2(ab+bc+ac)',`S=2(${a}·${b}+${b}·${c}+${a}·${c})`,['Суммируем площади трёх пар равных граней.']);else set(Math.hypot(a,b,c),'d=√(a²+b²+c²)',`d=√(${a}²+${b}²+${c}²)`,['Применяем пространственную теорему Пифагора.']);}
else if(type==='cylinder'){if(key==='volume')set(Math.PI*r*r*h,'V=πr²h',`V=π·${r}²·${h}`,['Площадь основания умножаем на высоту.']);else if(key==='lateral')set(2*Math.PI*r*h,'Sбок=2πrh',`Sбок=2π·${r}·${h}`,['Длина окружности основания на высоту.']);else set(2*Math.PI*r*(r+h),'S=2πr(r+h)',`S=2π·${r}·(${r}+${h})`,['Складываем площади двух оснований и боковой поверхности.']);}
else if(type==='cone'){if(key==='volume')set(Math.PI*r*r*h/3,'V=πr²h/3',`V=π·${r}²·${h}/3`,['Объём конуса — треть произведения площади основания на высоту.']);else if(key==='lateral')set(Math.PI*r*l,'Sбок=πrl',`Sбок=π·${r}·${l}`,['Площадь боковой поверхности конуса.']);else set(Math.PI*r*(r+l),'S=πr(r+l)',`S=π·${r}·(${r}+${l})`,['Складываем площадь основания и боковую поверхность.']);}
else if(type==='sphere'){if(key==='volume')set(4*Math.PI*r**3/3,'V=4πr³/3',`V=4π·${r}³/3`,['Формула объёма шара.']);else set(4*Math.PI*r*r,'S=4πr²',`S=4π·${r}²`,['Площадь сферы.']);}
else if(type==='prism'){if(key==='volume')set(base*h,'V=Sосн·h',`V=${base}·${h}`,['Объём прямой призмы равен площади основания, умноженной на высоту.']);else if(key==='lateral')set(perimeter*h,'Sбок=Pосн·h',`Sбок=${perimeter}·${h}`,['Для прямой призмы боковая поверхность равна периметру основания, умноженному на высоту.']);else set(2*base+perimeter*h,'Sполн=2Sосн+Pосн·h',`Sполн=2·${base}+${perimeter}·${h}`,['К боковой поверхности прибавляем площади двух оснований.']);}
else if(type==='pyramid'){if(key==='volume')set(base*h/3,'V=Sосн·h/3',`V=${base}·${h}/3`,['Объём пирамиды — треть произведения площади основания на высоту.']);else if(key==='lateral')set(perimeter*l/2,'Sбок=Pосн·l/2',`Sбок=${perimeter}·${l}/2`,['Для правильной пирамиды боковая поверхность равна половине произведения периметра основания на апофему.']);else set(base+perimeter*l/2,'Sполн=Sосн+Pосн·l/2',`Sполн=${base}+${perimeter}·${l}/2`,['Складываем площадь основания и боковую поверхность правильной пирамиды.']);}
if(!Number.isFinite(answer))return showToast('Не удалось получить корректный результат');const result=$('#geo-problem-result');result.replaceChildren();const heading=document.createElement('h3');heading.textContent='Решение';result.append(heading);steps.forEach((t,i)=>{const p=document.createElement('p');p.textContent=formatMathNotation(`${i+1}. ${t}`);result.append(p);});const fm=document.createElement('div');fm.className='geo-solution-formula';fm.textContent='Формула: '+formatMathNotation(formula);result.append(fm);const sub=document.createElement('p');sub.textContent='Подстановка: '+formatMathNotation(substitution);result.append(sub);const ans=document.createElement('strong');ans.className='geo-solution-answer';ans.textContent=`Ответ: ${f(answer)}${['volume'].includes(key)?' куб. ед.':key==='area'?' кв. ед.':' ед.'}`;result.append(ans);}
$('#geo-problem-shape').addEventListener('change',geoProblemFields);$('#geo-problem-find').addEventListener('change',renderGeoProblemInputs);$('#geo-problem-solve').addEventListener('click',solveGeoProblem);geoProblemFields();

drawGrid();shapeFields();

// About modal
const modal=$('#about-modal');
$('#about-btn').addEventListener('click',()=>{modal.hidden=false;$('#close-about').focus();});
$('#close-about').addEventListener('click',()=>{modal.hidden=true;});
modal.addEventListener('click',event=>{if(event.target===modal)modal.hidden=true;});
document.addEventListener('keydown',event=>{if(event.key==='Escape')modal.hidden=true;});
// Service Worker registration is injected by vite-plugin-pwa during production build.

renderHistory();
try { calculateCurrent(); } catch {}
const initialView=location.hash.replace('#','');
const knownViews=$$('.nav-tab').map(button=>button.dataset.view);
setView(knownViews.includes(initialView)?initialView:'calc',{syncHash:true,scroll:false});
renderSettings();
