/* IZIMAT 3.0 PRO — integrated stereometry workspace. */
import katex from 'katex';
import '@fontsource/noto-sans/400.css';
import '@fontsource/noto-sans/700.css';
import 'katex/dist/katex.min.css';
import { SOLID_CATALOG, createSolid } from './stereometry-engine.js';
import { Geometry3DRenderer } from './renderer-3d.js';
import { createPlaneByEquation, comparePlanes } from './plane-engine.js';
import { threePlaneIntersection } from './spatial-engine.js';
import { intersectPolyhedron, intersectCurvedSolid, triangulateSection } from './section-engine.js';
import { dot3, cross3, norm3, angleBetween3 } from './spatial-engine.js';
import { saveProject, listProjects, loadProject, duplicateProject, deleteProject, renameProject, addProjectHistory, getProjectHistory, saveSetting, getSetting, exportProject, importProject, projectStorageError } from './project-storage.js';
import { solveSolidTask, solveGeometryProblem } from './geometry-solver.js';
import { ConstructionWorkspace } from './construction-workspace.js';

const defaults={a:2,b:1.5,c:1.25,h:3,r:1.5,topRadius:.7,n:5,shiftX:.5,shiftY:.35,shiftZ:3,base:'[{"x":-1,"y":-1,"z":0},{"x":1,"y":-1,"z":0},{"x":1,"y":1,"z":0},{"x":-1,"y":1,"z":0}]',translation:'{"x":0,"y":0,"z":3}',apex:'{"x":0,"y":0,"z":3}'};
const labels={a:'Ребро / сторона a',b:'Верхняя сторона b',c:'Высота c',h:'Высота h',r:'Радиус r',topRadius:'Верхний радиус',n:'Число сторон n',shiftX:'Смещение X',shiftY:'Смещение Y',shiftZ:'Смещение Z',base:'Вершины основания (JSON)',translation:'Вектор сдвига (JSON)',apex:'Координаты вершины (JSON)'};
const metricLabels={volume:'Объём',surface:'Полная площадь',lateral:'Боковая площадь',baseArea:'Площадь основания',height:'Высота',radius:'Радиус',slantHeight:'Образующая'};
const number=id=>Number(document.getElementById(id).value);
const format=n=>Number.isFinite(n)?Number(n.toFixed(6)).toString():'—';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const safeFilename=(value,fallback='izimat-export')=>{
  const clean=String(value||'').normalize('NFKC').replace(/[\\\\/:*?"<>|\\u0000-\\u001f]/g,'-').replace(/\\s+/g,'-').replace(/-+/g,'-').replace(/^[-.]+|[-.]+$/g,'').slice(0,64);
  return clean||fallback;
};
const download=(name,blob)=>{
  if(!(blob instanceof Blob)||!blob.size)throw new Error('Файл экспорта пуст или не был создан.');
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=safeFilename(name,'izimat-export');a.style.display='none';
  document.body.append(a);
  try{a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
};

export function mountStereometry(host) {
  if(!host||host.dataset.mounted==='true')return;
  host.dataset.mounted='true';
  host.innerHTML=[
  '<div class="stereo-workspace">',
  '<div class="stereo-topline"><div><span class="eyebrow">IZIMAT PRO · 3D GEOMETRY</span><h2>Пространственная геометрия</h2><p>Модель, вычисления и геометрические операции связаны между собой</p></div><div class="stereo-project-actions"><button type="button" class="stereo-btn" id="stereo-save">Сохранить</button><button type="button" class="stereo-btn" id="stereo-export-json">Экспорт проекта</button><button type="button" class="stereo-btn" id="stereo-import-json">Импорт</button><input id="stereo-import-file" type="file" accept="application/json,.json" hidden></div></div>',
  '<div class="stereo-tabs" role="tablist" aria-label="Инструменты стереометрии"><button type="button" id="stereo-tab-bodies" role="tab" aria-controls="stereo-panel-bodies" aria-selected="true" tabindex="0" class="active" data-stereo-tab="bodies">Тела</button><button type="button" id="stereo-tab-sections" role="tab" aria-controls="stereo-panel-sections" aria-selected="false" tabindex="-1" data-stereo-tab="sections">Сечения</button><button type="button" id="stereo-tab-planes" role="tab" aria-controls="stereo-panel-planes" aria-selected="false" tabindex="-1" data-stereo-tab="planes">Плоскости</button><button type="button" id="stereo-tab-vectors" role="tab" aria-controls="stereo-panel-vectors" aria-selected="false" tabindex="-1" data-stereo-tab="vectors">Векторы 3D</button><button type="button" id="stereo-tab-tasks" role="tab" aria-controls="stereo-panel-tasks" aria-selected="false" tabindex="-1" data-stereo-tab="tasks">Решение задач</button><button type="button" id="stereo-tab-construction" role="tab" aria-controls="stereo-panel-construction" aria-selected="false" tabindex="-1" data-stereo-tab="construction">Построения</button></div>',
  '<div class="stereo-layout"><aside class="stereo-controls">',
  '<section id="stereo-panel-bodies" role="tabpanel" aria-labelledby="stereo-tab-bodies" tabindex="0" class="stereo-tool-panel active" data-stereo-panel="bodies"><h3>Каталог тел</h3><label class="stereo-field">Геометрическое тело<select id="stereo-solid"></select></label><div class="stereo-params" id="stereo-params"></div><button type="button" class="stereo-primary" id="stereo-build">Построить / пересчитать</button><p class="stereo-help">Параметры модели проверяются математическим ядром. Изменение размеров перестраивает 3D-геометрию.</p></section>',
  '<section id="stereo-panel-sections" role="tabpanel" aria-labelledby="stereo-tab-sections" tabindex="0" class="stereo-tool-panel" data-stereo-panel="sections" hidden><h3>Секущая плоскость</h3><p class="stereo-help">Уравнение Ax + By + Cz + D = 0. Для многогранников вычисляется топологическая граница; для тел вращения — криволинейное сечение.</p><div class="stereo-input-grid"><label>A<input id="section-A" type="number" step="any" value="0"></label><label>B<input id="section-B" type="number" step="any" value="0"></label><label>C<input id="section-C" type="number" step="any" value="1"></label><label>D<input id="section-D" type="number" step="any" value="-0.4"></label></div><button type="button" class="stereo-primary" id="stereo-section">Построить сечение</button><button type="button" class="stereo-btn" id="stereo-clear-section">Убрать плоскость</button><div class="stereo-result-block" id="section-result">Выберите тело и постройте сечение.</div></section>',
  '<section id="stereo-panel-planes" role="tabpanel" aria-labelledby="stereo-tab-planes" tabindex="0" class="stereo-tool-panel" data-stereo-panel="planes" hidden><h3>Сравнение плоскостей</h3><p class="stereo-help">Задайте до трёх плоскостей общими уравнениями Ax + By + Cz + D = 0. На сцене показываются все введённые плоскости и линии / точка пересечения.</p><div class="stereo-plane-group"><b>Плоскость 1</b><div class="stereo-input-grid"><label>A<input id="plane1-A" type="number" step="any" value="1"></label><label>B<input id="plane1-B" type="number" step="any" value="0"></label><label>C<input id="plane1-C" type="number" step="any" value="0"></label><label>D<input id="plane1-D" type="number" step="any" value="0"></label></div></div><div class="stereo-plane-group"><b>Плоскость 2</b><div class="stereo-input-grid"><label>A<input id="plane2-A" type="number" step="any" value="0"></label><label>B<input id="plane2-B" type="number" step="any" value="1"></label><label>C<input id="plane2-C" type="number" step="any" value="0"></label><label>D<input id="plane2-D" type="number" step="any" value="0"></label></div></div><div class="stereo-plane-group"><b>Плоскость 3</b><div class="stereo-input-grid"><label>A<input id="plane3-A" type="number" step="any" value="0"></label><label>B<input id="plane3-B" type="number" step="any" value="0"></label><label>C<input id="plane3-C" type="number" step="any" value="1"></label><label>D<input id="plane3-D" type="number" step="any" value="0"></label></div></div><button type="button" class="stereo-primary" id="stereo-show-plane">Построить и сравнить</button><div class="stereo-result-block" id="plane-result">Плоскости не заданы.</div></section>',
  '<section id="stereo-panel-vectors" role="tabpanel" aria-labelledby="stereo-tab-vectors" tabindex="0" class="stereo-tool-panel" data-stereo-panel="vectors" hidden><h3>Пространственные векторы</h3><div class="stereo-input-grid stereo-vector-grid"><label>uₓ<input id="vec-ux" type="number" step="any" value="1"></label><label>uᵧ<input id="vec-uy" type="number" step="any" value="2"></label><label>uᶻ<input id="vec-uz" type="number" step="any" value="0"></label><label>vₓ<input id="vec-vx" type="number" step="any" value="0"></label><label>vᵧ<input id="vec-vy" type="number" step="any" value="1"></label><label>vᶻ<input id="vec-vz" type="number" step="any" value="3"></label><label>wₓ<input id="vec-wx" type="number" step="any" value="0"></label><label>wᵧ<input id="vec-wy" type="number" step="any" value="0"></label><label>wᶻ<input id="vec-wz" type="number" step="any" value="1"></label></div><button type="button" class="stereo-primary" id="stereo-vectors">Вычислить</button><div class="stereo-result-block" id="vector-result"></div></section>',
  '<section id="stereo-panel-tasks" role="tabpanel" aria-labelledby="stereo-tab-tasks" tabindex="0" class="stereo-tool-panel" data-stereo-panel="tasks" hidden><h3>Пошаговое решение</h3><label class="stereo-field">Искомая величина<select id="stereo-quantity"><option value="volume">Объём</option><option value="surface">Полная площадь</option><option value="lateral">Боковая площадь</option><option value="baseArea">Площадь основания</option><option value="diagonal">Диагональ</option><option value="spaceDiagonal">Пространственная диагональ</option></select></label><label class="stereo-field">Единица всех линейных размеров<select id="stereo-task-unit"><option value="unit">Единицы модели</option><option value="mm">Миллиметры (мм)</option><option value="cm">Сантиметры (см)</option><option value="m">Метры (м)</option></select></label><p class="stereo-help">Все размеры модели трактуются в одной выбранной единице. Площадь и объём автоматически отображаются в квадратных и кубических единицах этой же системы.</p><button type="button" class="stereo-primary" id="stereo-solve">Решить по текущей модели</button><div class="stereo-result-block" id="task-result"></div><div class="stereo-subheading">Обратное вычисление</div><p class="stereo-help">Укажите известное значение величины и один неизвестный размер. Решатель проверит достаточность и согласованность исходных данных.</p><label class="stereo-field">Какой параметр неизвестен<select id="stereo-unknown"></select></label><label class="stereo-field" id="stereo-target-label">Заданное значение величины<input id="stereo-target" type="number" step="any" min="0.000001" value="27"></label><button type="button" class="stereo-primary" id="stereo-reverse-solve">Найти неизвестный параметр</button><div class="stereo-result-block" id="stereo-reverse-result">Выберите тело, неизвестный параметр и известное значение.</div></section>',
  '<section id="stereo-panel-construction" role="tabpanel" aria-labelledby="stereo-tab-construction" tabindex="0" class="stereo-tool-panel" data-stereo-panel="construction" hidden><h3>Геометрические построения</h3><p class="stereo-help">Создавайте точки и зависимые конструкции. При изменении исходных точек зависимости пересчитываются.</p><div class="stereo-input-grid"><label>x<input id="construction-x" type="number" step="any" value="0"></label><label>y<input id="construction-y" type="number" step="any" value="0"></label><label>z<input id="construction-z" type="number" step="any" value="0"></label></div><button type="button" class="stereo-btn" id="construction-point">Добавить точку</button><div class="stereo-input-grid"><label>Точка A<select id="construction-a"></select></label><label>Точка B<select id="construction-b"></select></label></div><div class="stereo-input-grid"><label>Радиус окружности<input id="construction-radius" type="number" step="any" min="0.000001" value="2"></label></div><div class="stereo-construction-actions"><button type="button" class="stereo-btn" id="construction-segment">Отрезок AB</button><button type="button" class="stereo-btn" id="construction-midpoint">Середина AB</button><button type="button" class="stereo-btn" id="construction-line">Прямая AB</button><button type="button" class="stereo-btn" id="construction-parallel">Параллельная прямая</button><button type="button" class="stereo-btn" id="construction-perpendicular">Перпендикулярная прямая</button><button type="button" class="stereo-btn" id="construction-circle">Окружность</button></div><div class="stereo-construction-actions"><button type="button" class="stereo-btn" id="construction-undo">Undo</button><button type="button" class="stereo-btn" id="construction-redo">Redo</button><button type="button" class="stereo-btn" id="construction-clear">Очистить</button></div><div class="stereo-result-block" id="construction-list">Точек пока нет.</div></section>',
  '</aside><section class="stereo-viewport-panel"><div class="stereo-viewport-toolbar"><span>3D-СЦЕНА</span><div><button type="button" data-camera="front">Спереди</button><button type="button" data-camera="top">Сверху</button><button type="button" data-camera="side">Сбоку</button><button type="button" data-camera="isometric">Изометрия</button><button type="button" data-render-mode="solid">Сплошная</button><button type="button" data-render-mode="wireframe">Каркас</button><button type="button" data-render-mode="transparent">Прозрачная</button><button type="button" data-render-mode="hidden-edges">Без рёбер</button><button type="button" data-render-mode="edges">Только рёбра</button><button type="button" data-render-mode="vertices">Вершины</button><button type="button" data-render-mode="labels">Подписи</button><button type="button" id="stereo-export-png">PNG</button><button type="button" id="stereo-export-pdf">PDF</button></div></div><div class="stereo-canvas" id="stereo-canvas"><div class="stereo-loading">Создание 3D-сцены…</div></div><div class="stereo-selection" id="stereo-selection">Выберите грань модели, чтобы получить информацию об элементе.</div><div class="stereo-viewport-hint">Вращение — перетаскивание · Масштаб — прокрутка / жест двумя пальцами</div></section>',
  '<aside class="stereo-properties"><h3>Свойства модели</h3><div id="stereo-metrics" class="stereo-metrics"></div><div class="stereo-subheading">Топология</div><div id="stereo-topology" class="stereo-topology">—</div><div class="stereo-subheading">Последние проекты</div><div id="stereo-recent-projects" class="stereo-recent-projects"></div><div class="stereo-subheading">История проекта</div><div id="stereo-history" class="stereo-recent-projects"></div></aside></div><div class="stereo-status" id="stereo-status" role="status">Математическое ядро готово.</div></div>'
  ].join('');
  const $=selector=>host.querySelector(selector),$$=selector=>[...host.querySelectorAll(selector)];
  let renderer=null,model=null,currentPlane=null,currentSection=null,currentProjectId=null,lastTask=null;
  const workspace=new ConstructionWorkspace();
  const status=message=>{$('#stereo-status').textContent=message;};
  const addMetric=(label,value)=>{const row=el('div','stereo-metric');row.append(el('span','',label),el('strong','',value));$('#stereo-metrics').append(row);};
  function renderProperties(){
    $('#stereo-metrics').replaceChildren();if(!model)return;
    for(const [key,value] of Object.entries(model.properties||{}))if(typeof value==='number')addMetric(metricLabels[key]||key,format(value));
    $('#stereo-topology').textContent=model.kind==='polyhedron'?'Вершины: '+model.vertices.length+' · Рёбра: '+model.edges.length+' · Грани: '+model.faces.length:'Поверхность вращения · Параметрическая модель';
  }
  function getParams(){const p={};for(const input of $('#stereo-params').querySelectorAll('input')){const key=input.id.replace('param-','');p[key]=input.dataset.json==='true'?JSON.parse(input.value):Number(input.value);}return p;}
  function renderUnknownChoices(){const select=$('#stereo-unknown');if(!select||!model)return;const previous=select.value;select.replaceChildren();const supported={cube:['a'],cuboid:['a','b','c'],'prism':['a','h'],'prism-triangle':['a','h'],'prism-square':['a','h'],'prism-hexagon':['a','h'],pyramid:['a','h'],'pyramid-triangle':['a','h'],'pyramid-square':['a','h'],cylinder:['r','h'],cone:['r','h'],sphere:['r'],tetrahedron:['a'],octahedron:['a'],icosahedron:['a'],dodecahedron:['a']};const candidates=supported[model.type]||[];candidates.filter(key=>Object.prototype.hasOwnProperty.call(model.parameters||{},key)).forEach(key=>{const option=el('option','',labels[key]||key);option.value=key;select.append(option);});select.disabled=!select.options.length;if([...select.options].some(o=>o.value===previous))select.value=previous;updateTaskUnitLabels();}
  function buildModel(){
    try{model=createSolid($('#stereo-solid').value,getParams());renderer?.setSolid(model);renderProperties();renderUnknownChoices();$('#stereo-selection').textContent='Модель построена. Нажмите на грань или поверните сцену.';if(currentPlane)renderSection();status('Модель и численные свойства синхронизированы.');}
    catch(error){status(error.message);$('#stereo-metrics').replaceChildren();addMetric('Ошибка',error.message);}
  }
  function renderParams(){
    const item=SOLID_CATALOG.find(x=>x.id===$('#stereo-solid').value),container=$('#stereo-params');container.replaceChildren();
    for(const field of item.fields){const label=el('label','stereo-field',labels[field]||field),input=el('input');if(['base','translation','apex'].includes(field)){input.type='text';input.dataset.json='true';input.value=defaults[field];input.autocomplete='off';}else{input.type='number';input.step=field==='n'?'1':'any';input.min=field==='n'?'3':'0.000001';input.value=defaults[field]??1;}input.id='param-'+field;label.append(input);container.append(label);}
    buildModel();
  }
  function readPlane(prefix){return createPlaneByEquation(number(prefix+'-A'),number(prefix+'-B'),number(prefix+'-C'),number(prefix+'-D'));}
  function renderSection(){
    try{
      if(!model)buildModel();currentPlane=readPlane('section');renderer.setPlane(currentPlane);
      currentSection=model.kind==='polyhedron'?intersectPolyhedron(model,currentPlane):intersectCurvedSolid(model,currentPlane);
      if(currentSection.kind==='polygon')currentSection.triangles=triangulateSection(currentSection,currentPlane).triangles;
      renderer.setSection(currentSection);const result=$('#section-result');result.replaceChildren();
      const names={polygon:'Многоугольное сечение',circle:'Круговое сечение',curve:'Криволинейное сечение',rectangle:'Прямоугольное сечение',point:'Касание в одной точке',degenerate:'Вырожденное сечение',empty:'Пересечения нет',partial:'Частичное сечение'};
      result.append(el('strong','',names[currentSection.kind]||currentSection.kind||'Результат'));
      if(Number.isFinite(currentSection.area))result.append(el('p','', 'Площадь: '+format(currentSection.area)));
      if(Number.isFinite(currentSection.perimeter))result.append(el('p','', 'Периметр: '+format(currentSection.perimeter)));
      if(currentSection.vertices)result.append(el('p','', 'Точек границы: '+currentSection.vertices.length));
      status('Сечение пересчитано по текущей геометрии.');
    }catch(error){$('#section-result').textContent=error.message;status(error.message);}
  }
  function renderWorkspace(){
    const points=workspace.objects.filter(o=>o.kind==='point'||o.kind==='derived-point');
    for(const id of ['construction-a','construction-b']){const select=$('#'+id),old=select.value;select.replaceChildren();points.forEach(p=>{const option=el('option','', 'P'+p.id+' ('+format(p.position.x)+', '+format(p.position.y)+', '+format(p.position.z)+')');option.value=p.id;select.append(option);});if(points.some(p=>String(p.id)===old))select.value=old;}
    const list=$('#construction-list');list.replaceChildren();
    workspace.objects.forEach(o=>{
      const row=el('div','stereo-object-row'),description='#'+o.id+' · '+o.kind+(o.position?' · ('+[format(o.position.x),format(o.position.y),format(o.position.z)].join('; ')+')':'');
      row.append(el('span','',description));
      if(o.parents?.length)row.append(el('small','stereo-help','Зависит от: '+o.parents.map(id=>'#'+id).join(', ')));
      const remove=el('button','stereo-btn','Удалить');remove.type='button';remove.addEventListener('click',()=>{try{workspace.remove(o.id);renderWorkspace();status('Объект и все зависимые построения удалены.');}catch(error){status(error.message);}});
      row.append(remove);list.append(row);
    });
    if(!workspace.objects.length)list.textContent='Построений пока нет.';
    $('#construction-undo').disabled=!workspace.canUndo;$('#construction-redo').disabled=!workspace.canRedo;
    renderer?.setConstructionObjects(workspace.objects);
  }
  function renderVectors(){
    const u={x:number('vec-ux'),y:number('vec-uy'),z:number('vec-uz')},v={x:number('vec-vx'),y:number('vec-vy'),z:number('vec-vz')},w={x:number('vec-wx'),y:number('vec-wy'),z:number('vec-wz')},result=$('#vector-result');result.replaceChildren();
    const dot=dot3(u,v),cross=cross3(u,v),triple=dot3(cross,w),nu=norm3(u),nv=norm3(v),nw=norm3(w);
    result.append(el('p','', 'u + v = ('+[u.x+v.x,u.y+v.y,u.z+v.z].map(format).join('; ')+')'),el('p','', 'u − v = ('+[u.x-v.x,u.y-v.y,u.z-v.z].map(format).join('; ')+')'),el('p','', 'u · v = '+format(dot)),el('p','', 'u × v = ('+[cross.x,cross.y,cross.z].map(format).join('; ')+')'),el('p','', '|u| = '+format(nu)+' · |v| = '+format(nv)+' · |w| = '+format(nw)),el('p','', 'Смешанное произведение (u × v) · w = '+format(triple)),el('p','', 'u и v: '+(norm3(cross)<1e-9?'коллинеарны':Math.abs(dot)<1e-9?'перпендикулярны':'не ортогональны')) ,el('p','', 'u, v, w: '+(Math.abs(triple)<1e-9?'компланарны':'не компланарны')));
    if(nu>1e-12&&nv>1e-12)result.append(el('p','', 'Угол между u и v: '+format(angleBetween3(u,v)*180/Math.PI)+'°'));
  }
  function renderTask(){
    const result=$('#task-result');result.replaceChildren();
    try{if(!model)buildModel();const task=solveSolidTask(model.type,model.parameters,$('#stereo-quantity').value,{unit:$('#stereo-task-unit').value});lastTask={...task,title:'Прямой расчёт: '+($('#stereo-solid').selectedOptions[0]?.text||model.type)};const formula=el('div','stereo-formula',task.formula);result.append(formula);try{katex.render(task.formula,formula,{throwOnError:false,trust:false});}catch{}task.known.forEach(v=>result.append(el('p','',v)));task.steps.forEach((step,i)=>result.append(el('p','',String(i+1)+'. '+step)));result.append(el('strong','stereo-answer','Ответ: '+format(task.value)+' '+task.unit));}
    catch(error){result.textContent=error.message;}
  }
  async function renderProjects(){
    const projects=await listProjects(),recent=$('#stereo-recent-projects');recent.replaceChildren();
    projects.forEach(p=>{
      const row=el('div','stereo-project-row'),open=el('button','stereo-project-link',p.name),
        rename=el('button','stereo-btn','Переим.'),copy=el('button','stereo-btn','Копия'),remove=el('button','stereo-btn','×');
      open.type=rename.type=copy.type=remove.type='button';
      open.setAttribute('aria-label','Открыть проект '+p.name);rename.setAttribute('aria-label','Переименовать проект '+p.name);copy.setAttribute('aria-label','Создать копию проекта '+p.name);remove.setAttribute('aria-label','Удалить проект '+p.name);remove.title='Удалить проект';
      open.addEventListener('click',()=>openProject(p.id).catch(error=>status(projectStorageError(error))));
      rename.addEventListener('click',async()=>{
        const next=prompt('Новое название проекта',p.name);
        if(next===null)return;
        try{await renameProject(p.id,next);await renderProjects();status('Название проекта обновлено.');}
        catch(error){status(projectStorageError(error));}
      });
      copy.addEventListener('click',async()=>{try{await duplicateProject(p.id);await renderProjects();status('Проект продублирован.');}catch(error){status(projectStorageError(error));}});
      remove.addEventListener('click',async()=>{
        if(confirm('Удалить проект «'+p.name+'»?')){
          try{await deleteProject(p.id);if(currentProjectId===p.id)currentProjectId=null;await renderProjects();status('Проект удалён.');}
          catch(error){status(projectStorageError(error));}
        }
      });
      row.append(open,rename,copy,remove);recent.append(row);
    });
    if(!projects.length)recent.textContent='Сохранённых проектов пока нет. Нажмите «Сохранить», чтобы создать первый проект.';
    const history=$('#stereo-history');history.replaceChildren();
    if(currentProjectId){const entries=await getProjectHistory(currentProjectId);entries.slice(-5).reverse().forEach(item=>history.append(el('p','',item.kind+' · '+new Date(item.createdAt).toLocaleString('ru-RU'))));}
    else history.textContent='Сохраните проект, чтобы записать историю.';
  }
  function collectProject(name){
    if(!model)buildModel();
    return {id:currentProjectId||undefined,name,type:'stereometry',
      solid:{type:model.type,parameters:model.parameters},
      plane:currentPlane?{A:number('section-A'),B:number('section-B'),C:number('section-C'),D:number('section-D')}:null,
      workspace:workspace.serialize(),camera:renderer?.getState().camera||null,
      display:{renderMode:renderer?.renderMode||'solid'}};
  }
  async function saveCurrent(){
    const existing=currentProjectId?await loadProject(currentProjectId):null;
    const name=existing?.name||prompt('Название проекта','Моя стереометрия');
    if(name===null)return;
    currentProjectId=await saveProject(collectProject(name||'Моя стереометрия'));
    await addProjectHistory(currentProjectId,'Сохранение',{solid:model.type,workspace:workspace.serialize()});
    status('Проект сохранён в локальной базе данных.');await renderProjects();
  }
  async function openProject(id){
    const p=await loadProject(id);
    if(!p)throw new Error('Проект не найден.');
    if(!p.solid||typeof p.solid.type!=='string'||!p.solid.parameters)throw new Error('Запись проекта повреждена: отсутствуют параметры модели.');
    const restored=new ConstructionWorkspace();
    if(p.workspace)restored.restore(p.workspace);
    const option=SOLID_CATALOG.find(item=>item.id===p.solid.type);
    if(!option)throw new Error('Тип геометрического тела в проекте больше не поддерживается.');
    $('#stereo-solid').value=p.solid.type;renderParams();
    for(const [k,v] of Object.entries(p.solid.parameters)){const input=$('#param-'+k);if(input)input.value=input.dataset.json==='true'?JSON.stringify(v):v;}
    buildModel();
    workspace.restore(restored.serialize());
    currentProjectId=id;renderWorkspace();
    if(p.camera||p.display)renderer?.setState({...p.camera?{camera:p.camera}:{},...p.display||{}});
    if(p.plane){for(const [k,v] of Object.entries(p.plane)){const input=$('#section-'+k);if(input)input.value=v;}renderSection();}
    status('Проект открыт. Параметры и построения восстановлены.');
  }
  async function exportPdf(){
    if(!model)throw new Error('Сначала постройте геометрическую модель.');
    if(!document.fonts)throw new Error('Браузер не поддерживает загрузку шрифтов для PDF.');
    await Promise.all([document.fonts.load('400 30px "Noto Sans"'),document.fonts.load('700 48px "Noto Sans"')]);
    if(!document.fonts.check('400 30px "Noto Sans"'))throw new Error('Шрифт Noto Sans не загрузился. Проверьте подключение ресурсов приложения и повторите экспорт.');
    const {jsPDF}=await import('jspdf');
    const pageWidth=1240,pageHeight=1754,margin=76,bottom=1660,lineHeight=43;
    const doc=new jsPDF({orientation:'portrait',unit:'mm',format:'a4',compress:true});
    let page=null,ctx=null,y=0,pageNumber=0;
    const newPage=()=>{
      if(page)doc.addImage(page.toDataURL('image/jpeg',.94),'JPEG',0,0,210,297,undefined,'FAST');
      page=document.createElement('canvas');page.width=pageWidth;page.height=pageHeight;ctx=page.getContext('2d');
      if(!ctx)throw new Error('Не удалось создать страницу PDF.');
      pageNumber++;ctx.fillStyle='#111318';ctx.fillRect(0,0,pageWidth,pageHeight);
      ctx.fillStyle='#f28a3a';ctx.fillRect(margin,58,8,48);
      ctx.fillStyle='#ffffff';ctx.font='700 25px "Noto Sans"';ctx.fillText('IZIMAT 3.0 PRO',margin+28,91);
      ctx.fillStyle='#aeb5c0';ctx.font='400 20px "Noto Sans"';ctx.fillText('Отчёт по пространственной геометрии',margin,1700);
      ctx.textAlign='right';ctx.fillText('Страница '+pageNumber, pageWidth-margin,1700);ctx.textAlign='left';
      y=160;
    };
    const ensure=height=>{if(y+height>bottom)newPage();};
    const heading=text=>{
      ensure(75);ctx.fillStyle='#f28a3a';ctx.font='700 34px "Noto Sans"';ctx.fillText(String(text),margin,y);y+=58;
    };
    const paragraph=(value,{bold=false,indent=0,gap=0}={})=>{
      const text=String(value??'');if(!text)return;
      ctx.font=(bold?'700 ':'400 ')+'27px "Noto Sans"';ctx.fillStyle=bold?'#ffffff':'#e1e5eb';
      const maxWidth=pageWidth-margin*2-indent,words=text.split(/\\s+/);let line='';
      for(const word of words){
        const candidate=line?line+' '+word:word;
        if(line&&ctx.measureText(candidate).width>maxWidth){
          ensure(lineHeight);ctx.fillText(line,margin+indent,y);y+=lineHeight;line=word;
        }else line=candidate;
      }
      if(line){ensure(lineHeight);ctx.fillText(line,margin+indent,y);y+=lineHeight;}
      y+=gap;
    };
    newPage();
    ctx.fillStyle='#ffffff';ctx.font='700 48px "Noto Sans"';ctx.fillText('Отчёт по модели',margin,y);y+=70;
    paragraph('Геометрическое тело: '+($('#stereo-solid').selectedOptions[0]?.text||model.type),{bold:true});
    paragraph('Дата формирования: '+new Date().toLocaleString('ru-RU'));
    heading('Трёхмерная сцена');
    if(renderer?.renderer?.domElement?.isConnected){
      try{
        renderer.render();
        const canvas=renderer.renderer.domElement;
        const maxW=pageWidth-margin*2,maxH=590,ratio=Math.min(maxW/canvas.width,maxH/canvas.height);
        const w=canvas.width*ratio,h=canvas.height*ratio;
        ensure(h+42);ctx.fillStyle='#ffffff';ctx.fillRect(margin-2,y-2,w+4,h+4);
        ctx.drawImage(canvas,margin,y,w,h);y+=h+36;
      }catch(error){paragraph('Снимок сцены недоступен: '+error.message);}
    }else paragraph('Изображение сцены недоступно; отчёт сформирован без него.');
    heading('Исходные данные');
    for(const [key,value] of Object.entries(model.parameters||{})){
      const rendered=value&&typeof value==='object'?JSON.stringify(value):String(value);
      paragraph((labels[key]||key)+': '+rendered,{indent:12});
    }
    heading('Расчётные характеристики');
    for(const [key,value] of Object.entries(model.properties||{}))if(typeof value==='number'&&Number.isFinite(value))
      paragraph((metricLabels[key]||key)+': '+format(value),{indent:12});
    if(currentSection){
      heading('Секущая плоскость');
      paragraph('Тип сечения: '+(currentSection.kind||'не определён'));
      if(Number.isFinite(currentSection.area))paragraph('Площадь сечения: '+format(currentSection.area));
    }
    if(lastTask){
      heading('Решение задачи');
      paragraph(lastTask.title||'Геометрическая задача',{bold:true});
      if(lastTask.formula)paragraph('Формула: '+lastTask.formula);
      if(lastTask.known?.length){paragraph('Известные данные:',{bold:true});lastTask.known.forEach(item=>paragraph(item,{indent:12}));}
      if(lastTask.steps?.length){paragraph('Ход решения:',{bold:true});lastTask.steps.forEach((step,index)=>paragraph((index+1)+'. '+step,{indent:12}));}
      if(Number.isFinite(lastTask.value))paragraph('Ответ: '+format(lastTask.value)+' '+(lastTask.unit||''),{bold:true,gap:12});
      else if(Number.isFinite(lastTask.value)===false&&lastTask.parameter)paragraph('Ответ: '+lastTask.parameter+' = '+format(lastTask.value)+' '+(lastTask.unit||''),{bold:true});
    }else paragraph('Пошаговое решение ещё не сформировано. Для включения решения выполните расчёт во вкладке «Решение задач».');
    doc.addImage(page.toDataURL('image/jpeg',.94),'JPEG',0,0,210,297,undefined,'FAST');
    const body=safeFilename($('#stereo-solid').selectedOptions[0]?.text||model.type,'model');
    doc.save('izimat-'+body+'-report.pdf');
  }
  function renderReverseTask(){
    const result=$('#stereo-reverse-result');result.replaceChildren();
    const type=model?.type||$('#stereo-solid').value,unknown=$('#stereo-unknown').value;
    if(!unknown){result.textContent='Для выбранного тела нет поддерживаемого обратного расчёта.';return;}
    const reverseKeys={cube:['a'],cuboid:['a','b','c'],cylinder:['r','h'],cone:['r','h'],sphere:['r'],tetrahedron:['a'],octahedron:['a'],icosahedron:['a'],dodecahedron:['a'],prism:['n','a','h'],'prism-triangle':['a','h'],'prism-square':['a','h'],'prism-hexagon':['a','h'],pyramid:['n','a','h'],'pyramid-triangle':['a','h'],'pyramid-square':['a','h']}[type]||[];const known=Object.fromEntries(reverseKeys.filter(key=>key!==unknown&&model?.parameters?.[key]!=null).map(key=>[key,model.parameters[key]]));
    if(unknown!=='a'&&model?.properties?.baseArea!=null&&['prism','prism-triangle','prism-square','prism-hexagon','pyramid','pyramid-triangle','pyramid-square'].includes(type))known.baseArea=model.properties.baseArea;
    const solved=solveGeometryProblem({type,quantity:$('#stereo-quantity').value,target:number('stereo-target'),known,options:{unit:$('#stereo-task-unit').value}});
    if(solved.status==='insufficient-data'||solved.status==='contradictory-data'||solved.status==='invalid-data'||solved.status==='unsupported'){
      const labels={'insufficient-data':'Недостаточно данных','contradictory-data':'Противоречивые данные','invalid-data':'Недопустимые данные','unsupported':'Не поддерживается'};
      result.append(el('strong','stereo-answer',labels[solved.status]),el('p','',solved.message));status(labels[solved.status]+': '+solved.message);return;
    }
    if(solved.status==='consistent'){result.append(el('strong','stereo-answer','Данные согласованы'),...solved.steps.map(step=>el('p','',step)));status('Проверка исходных данных пройдена.');return;}
    lastTask={...solved,title:'Обратная задача: '+($('#stereo-solid').selectedOptions[0]?.text||type),unit:solved.unit};
    result.append(el('div','stereo-formula',solved.formula),el('p','', 'Известные данные: '+solved.known.join('; ')),...solved.steps.map((step,i)=>el('p','',String(i+1)+'. '+step)),el('strong','stereo-answer',solved.parameter+' = '+format(solved.value)+' '+solved.unit));
    const input=$('#param-'+solved.parameter);if(input){input.value=format(solved.value);buildModel();status('Неизвестный параметр найден и подставлен в модель.');}else status('Решение найдено.');
  }
  function updateTaskUnitLabels(){const quantity=$('#stereo-quantity')?.value||'volume',unit=$('#stereo-task-unit')?.value||'unit';const suffix=unit==='unit'?'ед.':unit;const targetUnit=quantity==='volume'?suffix+'³':['surface','lateral','baseArea'].includes(quantity)?suffix+'²':suffix;const label=$('#stereo-target-label');if(label){const input=$('#stereo-target');label.firstChild.textContent='Заданное значение величины ('+targetUnit+')';label.append(input);}}
  function setTab(name){
    $$('[data-stereo-tab]').forEach(b=>{
      const active=b.dataset.stereoTab===name;
      b.classList.toggle('active',active);
      b.setAttribute('aria-selected',String(active));
      b.tabIndex=active?0:-1;
    });
    $$('[data-stereo-panel]').forEach(p=>{
      p.hidden=p.dataset.stereoPanel!==name;
      p.classList.toggle('active',!p.hidden);
    });
  }
  try{
    renderer=new Geometry3DRenderer($('#stereo-canvas'),{onSelect:item=>$('#stereo-selection').textContent='Выбран элемент: '+item.kind+(item.constructionId?' #'+item.constructionId:item.faceIndex===null?'':' №'+(item.faceIndex+1))+' · ('+[item.point.x,item.point.y,item.point.z].map(format).join('; ')+')',onMoveEnd:(id,position)=>{try{workspace.updatePoint(id,position);renderWorkspace();status('Точка и зависимые построения обновлены.');}catch(error){renderWorkspace();status('Изменение отменено: '+error.message);}},onError:error=>{const canvas=$('#stereo-canvas');canvas.replaceChildren(el('div','stereo-webgl-error','3D-сцена остановлена. '+error.message+' Остальные инструменты IZIMAT продолжают работать.'));canvas.setAttribute('role','status');$$('[data-camera],[data-render-mode],#stereo-export-png,#stereo-export-pdf').forEach(button=>{button.disabled=true;});status('Потерян графический контекст WebGL. Перезапустите раздел 3D-сцены.');}});
  }catch(error){
    const canvas=$('#stereo-canvas');
    canvas.replaceChildren(el('div','stereo-webgl-error','3D-сцена недоступна. '+error.message+' Остальные инструменты IZIMAT продолжают работать.'));
    canvas.setAttribute('role','status');
    $$('[data-camera],[data-render-mode],#stereo-export-png,#stereo-export-pdf').forEach(button=>{button.disabled=true;});
    status('Не удалось запустить 3D-сцену. Проверьте поддержку WebGL в браузере.');
  }
  SOLID_CATALOG.forEach(item=>{const option=el('option','',item.name);option.value=item.id;$('#stereo-solid').append(option);});
  $('#stereo-solid').addEventListener('change',renderParams);$('#stereo-build').addEventListener('click',buildModel);$('#stereo-params').addEventListener('change',buildModel);
  const stereoTabs=$$('[data-stereo-tab]');
  stereoTabs.forEach((b,index)=>{
    b.addEventListener('click',()=>setTab(b.dataset.stereoTab));
    b.addEventListener('keydown',event=>{
      let nextIndex=null;
      if(event.key==='ArrowRight')nextIndex=(index+1)%stereoTabs.length;
      else if(event.key==='ArrowLeft')nextIndex=(index-1+stereoTabs.length)%stereoTabs.length;
      else if(event.key==='Home')nextIndex=0;
      else if(event.key==='End')nextIndex=stereoTabs.length-1;
      if(nextIndex!==null){
        event.preventDefault();
        stereoTabs[nextIndex].focus();
        setTab(stereoTabs[nextIndex].dataset.stereoTab);
      }
    });
  });
  setTab('bodies');
  $$('[data-camera]').forEach(b=>b.addEventListener('click',()=>renderer?.setCamera(b.dataset.camera)));
  $$('[data-render-mode]').forEach(b=>b.addEventListener('click',()=>{renderer?.setRenderMode(b.dataset.renderMode);$$('[data-render-mode]').forEach(x=>x.classList.toggle('active',x===b));}));
  $('#stereo-section').addEventListener('click',renderSection);$('#stereo-clear-section').addEventListener('click',()=>{renderer?.clearPlane();currentPlane=null;currentSection=null;$('#section-result').textContent='Плоскость и сечение удалены.';});
  $('#stereo-show-plane').addEventListener('click',()=>{try{
    const planes=[readPlane('plane1'),readPlane('plane2'),readPlane('plane3')];
    renderer.clearPlaneIntersection();
    const colors=[0x5d9ee8,0xc17be8,0x24b58a];
    planes.forEach((p,i)=>renderer.setPlane(p,{id:'plane-'+(i+1),color:colors[i],opacity:.16}));
    const result=$('#plane-result');result.replaceChildren();
    for(let i=0;i<2;i++){const rel=comparePlanes(planes[i],planes[i+1]);const title=el('strong','', 'Плоскости '+(i+1)+' и '+(i+2)+': '+rel.relation);result.append(title,el('p','', 'Угол: '+format(rel.angle*180/Math.PI)+'°'+(rel.relation==='parallel'?' · Расстояние: '+format(rel.distance):'')));if(i===0&&rel.relation==='intersecting')renderer.setPlaneIntersection(rel);}
    const triple=threePlaneIntersection(planes[0],planes[1],planes[2]);result.append(el('strong','', 'Пересечение трёх плоскостей: '+triple.relation));
    if(triple.relation==='unique'){result.append(el('p','', 'Точка: ('+[triple.point.x,triple.point.y,triple.point.z].map(format).join('; ')+')'));renderer.setPlaneIntersection(triple);}
    status('Три плоскости построены, взаимное положение рассчитано.');
  }catch(error){$('#plane-result').textContent=error.message;status(error.message);}});
  $('#stereo-vectors').addEventListener('click',renderVectors);$('#stereo-solve').addEventListener('click',renderTask);$('#stereo-reverse-solve').addEventListener('click',renderReverseTask);
  $('#stereo-quantity').addEventListener('change',updateTaskUnitLabels);$('#stereo-task-unit').addEventListener('change',updateTaskUnitLabels);updateTaskUnitLabels();
  $('#construction-point').addEventListener('click',()=>{try{workspace.addPoint(number('construction-x'),number('construction-y'),number('construction-z'));renderWorkspace();status('Точка добавлена.');}catch(error){status(error.message);}});
  const selectedIds=()=>[Number($('#construction-a').value),Number($('#construction-b').value)];
  $('#construction-segment').addEventListener('click',()=>{try{workspace.addSegment(...selectedIds());renderWorkspace();}catch(e){status(e.message);}});
  $('#construction-midpoint').addEventListener('click',()=>{try{workspace.addMidpoint(...selectedIds());renderWorkspace();}catch(e){status(e.message);}});
  $('#construction-line').addEventListener('click',()=>{try{workspace.addLine(...selectedIds());renderWorkspace();}catch(e){status(e.message);}});
  $('#construction-parallel').addEventListener('click',()=>{try{const line=workspace.objects.find(o=>o.kind==='line'||o.kind==='derived-line');if(!line)throw new Error('Сначала создайте прямую AB');workspace.addParallelLine(Number($('#construction-a').value),line.id);renderWorkspace();}catch(e){status(e.message);}});
  $('#construction-perpendicular').addEventListener('click',()=>{try{const line=workspace.objects.find(o=>o.kind==='line'||o.kind==='derived-line');if(!line)throw new Error('Сначала создайте прямую AB');workspace.addPerpendicularLine(Number($('#construction-a').value),line.id);renderWorkspace();}catch(e){status(e.message);}});
  $('#construction-circle').addEventListener('click',()=>{try{workspace.addCircle(Number($('#construction-a').value),number('construction-radius'));renderWorkspace();}catch(e){status(e.message);}});

  $('#construction-undo').addEventListener('click',()=>{workspace.undo();renderWorkspace();});$('#construction-redo').addEventListener('click',()=>{workspace.redo();renderWorkspace();});$('#construction-clear').addEventListener('click',()=>{workspace.clear();renderWorkspace();});
  $('#stereo-save').addEventListener('click',()=>saveCurrent().catch(e=>status(e.message)));
  $('#stereo-export-json').addEventListener('click',async()=>{try{const existing=currentProjectId?await loadProject(currentProjectId):null;const id=await saveProject(collectProject(existing?.name||'Экспорт'));download('izimat-project.json',new Blob([await exportProject(id)],{type:'application/json'}));status('JSON-файл проекта экспортирован.');}catch(e){status(projectStorageError(e));}});
  $('#stereo-import-json').addEventListener('click',()=>$('#stereo-import-file').click());
  $('#stereo-import-file').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{if(file.size>5*1024*1024)throw new Error('Файл проекта превышает допустимый размер 5 МБ.');const id=await importProject(await file.text());await openProject(id);await renderProjects();status('Проект импортирован и сохранён локально.');}catch(error){status(projectStorageError(error));}finally{e.target.value='';}});
  $('#stereo-export-png').addEventListener('click',async event=>{
    const button=event.currentTarget;button.disabled=true;
    try{
      if(!renderer)throw new Error('3D-сцена недоступна.');
      const blob=await renderer.exportPNG({scale:2});
      const body=safeFilename($('#stereo-solid').selectedOptions[0]?.text||model?.type,'model');
      download('izimat-'+body+'.png',blob);status('PNG сцены экспортирован в разрешении 2×.');
    }catch(error){status('Экспорт PNG не выполнен: '+error.message);}
    finally{button.disabled=false;}
  });
  $('#stereo-export-pdf').addEventListener('click',async event=>{
    const button=event.currentTarget;button.disabled=true;
    try{await exportPdf();status('PDF-отчёт сформирован и передан браузеру для скачивания.');}
    catch(error){status('Экспорт PDF не выполнен: '+error.message);}
    finally{button.disabled=false;}
  });
  renderParams();renderWorkspace();renderProjects().catch(e=>status(e.message));renderVectors();
  getSetting('stereo.view',null).then(state=>{if(state)renderer?.setState(state);}).catch(e=>status(e.message));
  host.addEventListener('focusout',()=>{if(renderer)saveSetting('stereo.view',renderer.getState()).catch(()=>{});});
  return {dispose:()=>renderer?.dispose(),workspace};
}
