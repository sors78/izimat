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
if(['equations','systems','reference','settings'].includes(initialView))setView(initialView);
renderSettings();
