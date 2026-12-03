/* IZIMAT 3.0 PRO — user-facing tools for vectors, lines and planes. */
import {
  add3, sub3, dot3, cross3, norm3, angleBetween3,
  vectorsParallel3, vectorsPerpendicular3,
  lineFromPoints, lineFromPointDirection, lineRelation,
  angleBetweenLines3, distanceBetweenLines3
} from './spatial-engine.js';
import {
  createPlaneByEquation, createPlaneByPoints, createPlaneByPointNormal, createPlaneByPointDirections,
  comparePlanes, compareLinePlane, solveThreePlanes
} from './plane-engine.js';

const h = (tag, attrs = {}, children = []) => {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([key, value]) => {
    if (key === 'className') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value !== undefined && value !== null) node.setAttribute(key, String(value));
  });
  children.forEach(child => node.append(child));
  return node;
};
const field = (key, label, value = '0') => `<label class="spatial-field"><span>${label}</span><input type="text" inputmode="decimal" autocomplete="off" spellcheck="false" data-field="${key}" value="${value}" aria-label="${label}"><small class="spatial-field-error" data-error-for="${key}" aria-live="polite"></small></label>`;
const xyz = (prefix, title, values = ['0','0','0']) => `<fieldset class="spatial-fieldset"><legend>${title}</legend><div class="spatial-fields">${field(prefix+'x','x',values[0])}${field(prefix+'y','y',values[1])}${field(prefix+'z','z',values[2])}</div></fieldset>`;
const equation = (prefix, title, values = ['1','1','1','-1']) => `<fieldset class="spatial-fieldset"><legend>${title} · Ax + By + Cz + D = 0</legend><div class="spatial-fields spatial-fields-four">${field(prefix+'A','A',values[0])}${field(prefix+'B','B',values[1])}${field(prefix+'C','C',values[2])}${field(prefix+'D','D',values[3])}</div></fieldset>`;
const point = (prefix, title, values) => xyz(prefix, title, values);
const vector = (prefix, title, values) => xyz(prefix, title, values);
const output = (id) => `<div class="spatial-result" id="${id}" role="status" aria-live="polite"><span>Результат появится здесь.</span></div>`;
const card = (eyebrow, title, description, body) => `<section class="panel spatial-card"><div class="spatial-card-heading"><div><span class="eyebrow">${eyebrow}</span><h2>${title}</h2></div></div><p class="field-hint">${description}</p>${body}</section>`;
const form = (id, body, button) => `<form class="spatial-form" id="${id}" novalidate>${body}<button class="primary-btn" type="submit">${button} <span>→</span></button>${output("spatial-result-"+id.replace("spatial-",""))}</form>`;
const fmt = value => {
  if (!Number.isFinite(value)) return 'не определено';
  if (Math.abs(value) < 1e-10) return '0';
  return Number(value.toPrecision(9)).toString();
};

/** Keep vector arithmetic available even when an angle is undefined for a zero vector. */
export function calculateVectorMetrics(a, b) {
  const lengthA = norm3(a), lengthB = norm3(b);
  return {
    lengthA,
    lengthB,
    sum: add3(a, b),
    difference: sub3(a, b),
    dot: dot3(a, b),
    cross: cross3(a, b),
    angle: lengthA === 0 || lengthB === 0 ? null : angleBetween3(a, b),
    parallel: vectorsParallel3(a, b),
    perpendicular: vectorsPerpendicular3(a, b)
  };
}
const pointText = p => `(${fmt(p.x)}; ${fmt(p.y)}; ${fmt(p.z)})`;
const vectorText = pointText;
const degrees = radians => `${fmt(radians * 180 / Math.PI)}° (${fmt(radians)} рад)`;
const equationText = plane => {
  const terms = [['x',plane.normal.x],['y',plane.normal.y],['z',plane.normal.z]]
    .map(([name,value]) => `${fmt(value)}${name}`).join(' + ');
  return `${terms} + ${fmt(plane.D)} = 0`;
};
function setResult(root, id, lines, kind = 'good') {
  const target = root.querySelector('#' + id);
  target.replaceChildren();
  target.className = 'spatial-result ' + kind;
  lines.forEach((line, index) => {
    const row = h(index === 0 ? 'strong' : 'p', { text: line });
    target.append(row);
  });
}
function readValues(formNode, keys) {
  let invalid = false;
  const values = {};
  formNode.querySelectorAll('[data-field]').forEach(input => {
    const key = input.dataset.field;
    const error = formNode.querySelector(`[data-error-for="${key}"]`);
    input.removeAttribute('aria-invalid');
    if (error) error.textContent = '';
  });
  keys.forEach(key => {
    const input = formNode.querySelector(`[data-field="${key}"]`);
    if (!input) return;
    const raw = input.value.trim().replace(',', '.');
    const value = raw === '' ? NaN : Number(raw);
    if (!Number.isFinite(value)) {
      invalid = true;
      input.setAttribute('aria-invalid', 'true');
      const error = formNode.querySelector(`[data-error-for="${key}"]`);
      if (error) error.textContent = raw === '' ? 'Заполните поле.' : 'Введите конечное число.';
    } else values[key] = value;
  });
  if (invalid) throw new TypeError('Проверьте отмеченные поля: нужны конечные числа.');
  return values;
}
function readPoint(v, prefix) { return {x:v[prefix+'x'],y:v[prefix+'y'],z:v[prefix+'z']}; }
function readEquation(v, prefix) { return createPlaneByEquation(v[prefix+'A'],v[prefix+'B'],v[prefix+'C'],v[prefix+'D']); }
function constructLine(formNode, prefix) {
  const mode = formNode.querySelector(`[data-line-mode="${prefix}"]`).value;
  const keys = mode === 'points'
    ? [prefix+'ax',prefix+'ay',prefix+'az',prefix+'bx',prefix+'by',prefix+'bz']
    : [prefix+'px',prefix+'py',prefix+'pz',prefix+'dx',prefix+'dy',prefix+'dz'];
  const v = readValues(formNode, keys);
  return mode === 'points'
    ? lineFromPoints(readPoint(v,prefix+'a'),readPoint(v,prefix+'b'))
    : lineFromPointDirection(readPoint(v,prefix+'p'),readPoint(v,prefix+'d'));
}
function lineFields(prefix, title, mode = 'direction') {
  return `<fieldset class="spatial-fieldset"><legend>${title}</legend><label class="spatial-field"><span>Способ задания</span><select data-line-mode="${prefix}"><option value="direction" ${mode==='direction'?'selected':''}>Точка и направляющий вектор</option><option value="points" ${mode==='points'?'selected':''}>Две точки</option></select></label><div data-line-group="${prefix}" data-mode="direction">${point(prefix+'p','Точка P')}${vector(prefix+'d','Направляющий вектор d',['1','0','0'])}</div><div data-line-group="${prefix}" data-mode="points" hidden>${point(prefix+'a','Точка A')}${point(prefix+'b','Точка B',['1','1','1'])}</div></fieldset>`;
}
function planeModeFields() {
  return `<label class="spatial-field"><span>Способ задания плоскости</span><select id="spatial-plane-mode"><option value="normal">Точка и нормаль</option><option value="directions">Точка и два направления</option><option value="points">Три точки</option><option value="equation">Уравнение</option></select></label>
  <div data-plane-group="normal">${point('cp','Точка P')}${vector('cn','Нормаль n',['0','0','1'])}</div>
  <div data-plane-group="directions" hidden>${point('dp','Точка P')}${vector('du','Направление u',['1','0','0'])}${vector('dv','Направление v',['0','1','0'])}</div>
  <div data-plane-group="points" hidden>${point('cax','Точка A')}${point('cbx','Точка B',['1','0','0'])}${point('ccx','Точка C',['0','1','0'])}</div>
  <div data-plane-group="equation" hidden>${equation('c','Коэффициенты плоскости')}</div>`;
}
export function mountSpatialTools(root) {
  if (!root || root.dataset.mounted === 'true') return;
  root.dataset.mounted = 'true';
  root.innerHTML = `
    <div class="section-heading spatial-page-heading"><div><p class="eyebrow">IZIMAT PRO · АНАЛИТИЧЕСКАЯ ГЕОМЕТРИЯ</p><h1>Прямые и плоскости</h1></div><label class="spatial-unit-control">Единицы координат<select id="spatial-unit"><option value="ед.">ед.</option><option value="мм">мм</option><option value="см">см</option><option value="м">м</option></select></label></div>
    <p class="spatial-intro">Инструменты используют пространственное ядро IZIMAT. Длины и расстояния выводятся в выбранных единицах; углы — в градусах и радианах. Коэффициенты уравнений плоскостей задаются безразмерно.</p>
    <div class="spatial-grid">
      ${card('ВЕКТОРЫ','Операции с векторами','Длина, сумма и разность, скалярное и векторное произведения, угол и взаимная перпендикулярность.',form('spatial-vectors',
        `${vector('va','Вектор a',['1','2','3'])}${vector('vb','Вектор b',['2','1','0'])}`,
        'Вычислить'))}
      ${card('ПРЯМЫЕ','Взаимное положение прямых','Задайте каждую прямую двумя точками либо точкой и направляющим вектором.',form('spatial-lines',
        `${lineFields('l1','Прямая l₁')}${lineFields('l2','Прямая l₂','points')}`,
        'Сравнить прямые'))}
      ${card('ПОСТРОЕНИЕ','Уравнение плоскости','Плоскость можно задать точкой и нормалью, тремя точками или общим уравнением.',form('spatial-plane-build',planeModeFields(),'Построить плоскость'))}
      ${card('ПЕРЕСЕЧЕНИЕ','Прямая и плоскость','Определяются пересечение, параллельность или принадлежность прямой плоскости.',form('spatial-line-plane',
        `${lineFields('lp','Прямая')}${equation('lp','Плоскость',['0','0','1','-2'])}`,
        'Найти положение'))}
      ${card('ПЛОСКОСТИ','Взаимное положение двух плоскостей','Показывает угол, расстояние для параллельных плоскостей или линию пересечения.',form('spatial-planes',
        `${equation('p1','Плоскость π₁',['0','0','1','0'])}${equation('p2','Плоскость π₂',['0','0','1','-3'])}`,
        'Сравнить плоскости'))}
      ${card('СИСТЕМА 3 × 3','Три плоскости','Классификация системы: единственная точка, нет общих точек или бесконечно много решений.',form('spatial-three-planes',
        `${equation('t1','Уравнение 1',['1','0','0','-1'])}${equation('t2','Уравнение 2',['0','1','0','-2'])}${equation('t3','Уравнение 3',['0','0','1','-3'])}`,
        'Решить систему'))}
    </div>
    <p class="info-strip spatial-note"><span class="info-icon">i</span><span><strong>Точность.</strong> Вычисления выполняются с исходной точностью чисел JavaScript; округление применяется только при отображении. Выбранная единица относится ко всем координатам и линейным величинам. Нулевые направляющие векторы и вырожденные плоскости отклоняются с пояснением.</span></p>`;

  root.querySelectorAll('[data-line-mode]').forEach(select => {
    const update = () => root.querySelectorAll(`[data-line-group="${select.dataset.lineMode}"]`).forEach(group => { group.hidden = group.dataset.mode !== select.value; });
    select.addEventListener('change', update); update();
  });
  const planeMode = root.querySelector('#spatial-plane-mode');
  planeMode.addEventListener('change', () => root.querySelectorAll('[data-plane-group]').forEach(group => { group.hidden = group.dataset.planeGroup !== planeMode.value; }));

  const on = (id, handler) => root.querySelector('#'+id).addEventListener('submit', event => {
    event.preventDefault();
    const formNode = event.currentTarget;
    try { handler(formNode); }
    catch (error) { const resultId = id.replace('spatial-','spatial-result-'); const target = root.querySelector('#'+resultId); if (target) setResult(root,resultId,[error.message || 'Не удалось выполнить вычисление.'],'warn'); }
  });
  on('spatial-vectors', formNode => {
    const v = readValues(formNode,['vax','vay','vaz','vbx','vby','vbz']);
    const a=readPoint(v,'va'),b=readPoint(v,'vb');
    const metrics=calculateVectorMetrics(a,b);
    const unit=root.querySelector('#spatial-unit').value;
    setResult(root,'spatial-result-vectors',[
      `|a| = ${fmt(metrics.lengthA)} ${unit}; |b| = ${fmt(metrics.lengthB)} ${unit}`,
      `a + b = ${vectorText(metrics.sum)}`,
      `a − b = ${vectorText(metrics.difference)}`,
      `a · b = ${fmt(metrics.dot)}`,
      `a × b = ${vectorText(metrics.cross)}`,
      `Угол: ${metrics.angle===null?'не определён для нулевого вектора':degrees(metrics.angle)}`,
      `Параллельны: ${metrics.parallel?'да':'нет'}; перпендикулярны: ${metrics.perpendicular?'да':'нет'}`
    ]);
  });
  on('spatial-lines', formNode => {
    const first=constructLine(formNode,'l1'),second=constructLine(formNode,'l2');
    const relation=lineRelation(first,second);
    const labels={coincident:'совпадают',parallel:'параллельны',intersecting:'пересекаются',skew:'скрещиваются'};
    const lines=[`Прямые ${labels[relation.relation] || relation.relation}.`,`Угол: ${degrees(angleBetweenLines3(first,second))}`,`Расстояние: ${fmt(distanceBetweenLines3(first,second))} ${root.querySelector('#spatial-unit').value}`];
    if(relation.point) lines.push(`Точка пересечения: ${pointText(relation.point)}`);
    if(relation.closestPoints) lines.push(`Ближайшие точки: ${pointText(relation.closestPoints[0])} и ${pointText(relation.closestPoints[1])}`);
    setResult(root,'spatial-result-lines',lines);
  });
  on('spatial-plane-build', formNode => {
    let plane;
    if(planeMode.value==='normal') { const v=readValues(formNode,['cpx','cpy','cpz','cnx','cny','cnz']); plane=createPlaneByPointNormal(readPoint(v,'cp'),readPoint(v,'cn')); }
    else if(planeMode.value==='directions') { const v=readValues(formNode,['dpx','dpy','dpz','dux','duy','duz','dvx','dvy','dvz']); plane=createPlaneByPointDirections(readPoint(v,'dp'),readPoint(v,'du'),readPoint(v,'dv')); }
    else if(planeMode.value==='points') { const v=readValues(formNode,['caxx','caxy','caxz','cbxx','cbxy','cbxz','ccxx','ccxy','ccxz']); plane=createPlaneByPoints(readPoint(v,'cax'),readPoint(v,'cbx'),readPoint(v,'ccx')); }
    else { const v=readValues(formNode,['cA','cB','cC','cD']); plane=readEquation(v,'c'); }
    const unit=root.querySelector('#spatial-unit').value;
    setResult(root,'spatial-result-plane-build',[`Уравнение: ${equationText(plane)}`,`Нормаль: ${vectorText(plane.normal)}`,`D = ${fmt(plane.D)} ${unit}`]);
  });
  on('spatial-line-plane', formNode => {
    const line=constructLine(formNode,'lp');
    const v=readValues(formNode,['lpA','lpB','lpC','lpD']);
    const plane=readEquation(v,'lp');
    const result=compareLinePlane(line,plane);
    const labels={contained:'прямая лежит в плоскости',parallel:'прямая параллельна плоскости',intersecting:'прямая пересекает плоскость'};
    const lines=[labels[result.relation] || result.relation,`Угол между прямой и плоскостью: ${degrees(result.angle)}`];
    if(result.point) lines.push(`Точка пересечения: ${pointText(result.point)}`);
    if(result.relation==='parallel') lines.push(`Расстояние: ${fmt(result.distance)} ${root.querySelector('#spatial-unit').value}`);
    setResult(root,'spatial-result-line-plane',lines);
  });
  on('spatial-planes', formNode => {
    const v=readValues(formNode,['p1A','p1B','p1C','p1D','p2A','p2B','p2C','p2D']);
    const result=comparePlanes(readEquation(v,'p1'),readEquation(v,'p2'));
    const labels={coincident:'плоскости совпадают',parallel:'плоскости параллельны',intersecting:'плоскости пересекаются по прямой'};
    const lines=[labels[result.relation] || result.relation,`Угол: ${degrees(result.angle)}`];
    if(result.relation==='parallel') lines.push(`Расстояние: ${fmt(result.distance)} ${root.querySelector('#spatial-unit').value}`);
    if(result.line) lines.push(`Точка на линии: ${pointText(result.line.point)}; направление: ${vectorText(result.line.direction)}`);
    setResult(root,'spatial-result-planes',lines);
  });
  on('spatial-three-planes', formNode => {
    const v=readValues(formNode,['t1A','t1B','t1C','t1D','t2A','t2B','t2C','t2D','t3A','t3B','t3C','t3D']);
    const result=solveThreePlanes(readEquation(v,'t1'),readEquation(v,'t2'),readEquation(v,'t3'));
    if(result.relation==='unique') setResult(root,'spatial-result-three-planes',[`Единственное решение: ${pointText(result.point)}`,`Остатки уравнений: ${result.residuals.map(fmt).join('; ')}`]);
    else if(result.relation==='none') setResult(root,'spatial-result-three-planes',['Общих решений нет. Система несовместна.'],'warn');
    else setResult(root,'spatial-result-three-planes',[`Бесконечно много решений. Размерность множества: ${result.dimension}.`],'warn');
  });
  root.querySelectorAll('.spatial-form').forEach(formNode => {
    const result = root.querySelector('#spatial-result-'+formNode.id.replace('spatial-',''));
    if (result) formNode.append(result);
  });
}
