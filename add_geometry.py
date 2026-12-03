from pathlib import Path
p=Path('/mnt/data/om17/index.html'); s=p.read_text()
marker='      <section class="view" id="view-settings"'
geom='''      <section class="view" id="view-geometry" aria-labelledby="geometry-title">
        <div class="section-heading"><div><p class="eyebrow">ИНТЕРАКТИВНЫЕ ПОСТРОЕНИЯ</p><h1 id="geometry-title">Геометрия <span class="beta-pill">БЕТА</span></h1></div><span class="level-pill">2D · графики · измерения</span></div>
        <div class="geometry-layout">
          <div class="panel geometry-controls">
            <div class="geometry-tabs" role="tablist" aria-label="Инструменты геометрии">
              <button class="geometry-tab active" data-geo-mode="shapes">Фигуры</button><button class="geometry-tab" data-geo-mode="functions">Графики</button><button class="geometry-tab" data-geo-mode="points">Координаты</button>
            </div>
            <div class="geo-mode-panel active" data-geo-panel="shapes">
              <label class="field-label" for="geo-shape">Фигура</label><select id="geo-shape" class="solver-input"><option value="triangle">Треугольник</option><option value="rectangle">Прямоугольник</option><option value="square">Квадрат</option><option value="circle">Окружность</option><option value="trapezoid">Трапеция</option><option value="parallelogram">Параллелограмм</option><option value="regular">Правильный многоугольник</option></select>
              <div class="geo-params" id="geo-shape-params"></div>
              <div class="geo-metrics" id="geo-metrics" aria-live="polite"></div>
            </div>
            <div class="geo-mode-panel" data-geo-panel="functions" hidden>
              <label class="field-label" for="geo-function">Функция y = f(x)</label><input id="geo-function" class="solver-input" value="x^2 - 4" spellcheck="false"><p class="field-hint">Поддерживаются выражения калькулятора: x^2, sqrt(x), sin(x), log(x) и т. д.</p>
              <div class="geo-range-row"><label>От x <input id="geo-xmin" type="number" value="-5" step="1"></label><label>До x <input id="geo-xmax" type="number" value="5" step="1"></label></div>
              <button class="primary-btn" id="geo-plot">Построить график →</button>
              <label class="geo-slider-label">Масштаб <input id="geo-scale" type="range" min="10" max="45" value="25"></label>
            </div>
            <div class="geo-mode-panel" data-geo-panel="points" hidden>
              <p class="field-hint">Добавляйте точки на координатную плоскость и измеряйте расстояние между ними.</p>
              <div class="geo-range-row"><label>X <input id="geo-point-x" type="number" value="2" step="0.5"></label><label>Y <input id="geo-point-y" type="number" value="3" step="0.5"></label></div>
              <button class="primary-btn" id="geo-add-point">Добавить точку</button><button class="secondary-btn" id="geo-clear-points">Очистить точки</button><div id="geo-point-list" class="geo-point-list"></div><div id="geo-distance" class="geo-metrics"></div>
            </div>
          </div>
          <div class="panel geometry-stage"><div class="geometry-stage-head"><div><span class="eyebrow">ИНТЕРАКТИВНАЯ ПЛОСКОСТЬ</span><h2 id="geo-stage-title">Построение фигуры</h2></div><button class="clear-link" id="geo-reset">Сбросить</button></div><div class="geo-canvas-wrap"><svg id="geo-svg" viewBox="0 0 640 440" role="img" aria-label="Геометрическое построение"><g id="geo-grid"></g><g id="geo-drawing"></g></svg></div><p class="field-hint" id="geo-caption">Изменяйте параметры — построение и измерения обновляются автоматически.</p></div>
        </div>
        <div class="info-strip"><span class="info-icon">i</span><p><strong>Бета-версия.</strong> Построения и измерения выполняются алгоритмически. Это интерактивный учебный инструмент для плоской геометрии и графиков функций; он не заменяет систему динамической геометрии с доказательством теорем.</p></div>
      </section>
'''
s=s.replace(marker,geom+marker)
s=s.replace('<button class="nav-tab" data-view="reference"><span class="nav-icon">▤</span><span>Формулы</span></button>','<button class="nav-tab" data-view="reference"><span class="nav-icon">▤</span><span>Формулы</span></button>\n      <button class="nav-tab" data-view="geometry"><span class="nav-icon">△</span><span>Геометрия</span></button>')
s=s.replace('<span>ORANGE MATH <b>v1.6.2</b></span>','<span>ORANGE MATH <b>v1.7.0</b></span>')
p.write_text(s)

p=Path('/mnt/data/om17/app.js'); s=p.read_text()
s=s.replace("if(['equations','systems','reference','settings'].includes(initialView))", "if(['equations','systems','reference','geometry','settings'].includes(initialView))")
# add geometry logic before About modal
needle='// About modal\n'
js=r'''// Geometry Beta: algorithmic 2D constructions, measurements and function plots.
const geoState={mode:'shapes',points:[],scale:25};
const geoSvg=$('#geo-svg'), geoGrid=$('#geo-grid'), geoDrawing=$('#geo-drawing');
function svgEl(tag,attrs={},parent=geoDrawing){const n=document.createElementNS('http://www.w3.org/2000/svg',tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,String(v)));parent.append(n);return n;}
function geoText(x,y,text,parent=geoDrawing){const n=svgEl('text',{x,y,fill:'currentColor','font-size':13,'text-anchor':'middle'},parent);n.textContent=text;return n;}
function drawGrid(){geoGrid.replaceChildren();for(let x=0;x<=640;x+=32)svgEl('line',{x1:x,y1:0,x2:x,y2:440,stroke:'currentColor','stroke-opacity':x===320?.35:.09,'stroke-width':x===320?1.8:1},geoGrid);for(let y=0;y<=440;y+=32)svgEl('line',{x1:0,y1:y,x2:640,y2:y,stroke:'currentColor','stroke-opacity':y===220?.35:.09,'stroke-width':y===220?1.8:1},geoGrid);geoText(625,211,'x',geoGrid);geoText(333,16,'y',geoGrid);}
function metric(label,value){const d=document.createElement('div');d.className='geo-metric';const a=document.createElement('span');a.textContent=label;const b=document.createElement('strong');b.textContent=value;d.append(a,b);return d;}
function shapeFields(){const type=$('#geo-shape').value,host=$('#geo-shape-params');host.replaceChildren();const defs=type==='circle'?[['r','Радиус',4]]:type==='triangle'?[['a','Сторона a',5],['b','Сторона b',6],['c','Сторона c',7]]:type==='trapezoid'?[['a','Основание a',8],['b','Основание b',4],['h','Высота',3]]:type==='regular'?[['n','Количество сторон',6],['a','Сторона',3]]:[['a','Ширина / сторона',6],['b','Высота',4]];defs.forEach(([id,label,val])=>{const l=document.createElement('label');l.className='geo-param';l.textContent=label;const input=document.createElement('input');input.type='number';input.id='geo-'+id;input.min=id==='n'?3:.1;input.max=id==='n'?20:100;input.step=id==='n'?1:.1;input.value=val;input.addEventListener('input',drawShape);l.append(input);host.append(l);});drawShape();}
function gv(id,def){const n=$('#geo-'+id);return n?Number(n.value):def;}
function drawShape(){geoDrawing.replaceChildren();const type=$('#geo-shape').value,m=$('#geo-metrics');m.replaceChildren();$('#geo-stage-title').textContent='Построение: '+$('#geo-shape').selectedOptions[0].text;let pts=[],area=0,per=0,extra='';
 const poly=(p)=>{svgEl('polygon',{points:p.map(q=>q.join(',')).join(' '),fill:'#ff8a28','fill-opacity':.18,stroke:'#ff8a28','stroke-width':3,'stroke-linejoin':'round'});p.forEach((q,i)=>geoText(q[0],q[1]-10,String.fromCharCode(65+i)));};
 if(type==='circle'){const r=Math.max(.1,gv('r',4)),rr=r*22;svgEl('circle',{cx:320,cy:220,r:rr,fill:'#ff8a28','fill-opacity':.16,stroke:'#ff8a28','stroke-width':3});svgEl('line',{x1:320,y1:220,x2:320+rr,y2:220,stroke:'#ff8a28','stroke-width':2});geoText(320+rr/2,208,'r');area=Math.PI*r*r;per=2*Math.PI*r;}
 else if(type==='triangle'){const a=gv('a',5),b=gv('b',6),c=gv('c',7);if(a+b<=c||a+c<=b||b+c<=a){m.append(metric('Ошибка','Такие стороны не образуют треугольник'));return;}const x=(b*b+c*c-a*a)/(2*c),y=Math.sqrt(Math.max(0,b*b-x*x)),k=34;pts=[[320-x*k/2,220+y*k/2],[320+(c-x)*k/2,220+y*k/2],[320-x*k/2,220-y*k/2]];poly(pts);const s=(a+b+c)/2;area=Math.sqrt(s*(s-a)*(s-b)*(s-c));per=a+b+c;extra='Формула Герона';}
 else if(type==='trapezoid'){const a=gv('a',8),b=gv('b',4),h=gv('h',3),k=27,x=320;pts=[[x-a*k/2,220+h*k/2],[x+a*k/2,220+h*k/2],[x+b*k/2,220-h*k/2],[x-b*k/2,220-h*k/2]];poly(pts);area=(a+b)*h/2;per=a+b+2*Math.hypot((a-b)/2,h);}
 else if(type==='regular'){const n=Math.round(gv('n',6)),a=gv('a',3),R=a/(2*Math.sin(Math.PI/n)),k=Math.min(34,150/R);pts=Array.from({length:n},(_,i)=>[320+R*k*Math.cos(2*Math.PI*i/n-Math.PI/2),220+R*k*Math.sin(2*Math.PI*i/n-Math.PI/2)]);poly(pts);area=n*a*a/(4*Math.tan(Math.PI/n));per=n*a;}
 else {const a=gv('a',6),b=gv('b',4),k=30;pts=type==='square'?[[320-a*k/2,220+b*k/2],[320+a*k/2,220+b*k/2],[320+a*k/2,220-b*k/2],[320-a*k/2,220-b*k/2]]:[[320-a*k/2,220+b*k/2],[320+a*k/2,220+b*k/2],[320+a*k/2,220-b*k/2],[320-a*k/2,220-b*k/2]];poly(pts);area=a*b;per=2*(a+b);}
 m.append(metric('Площадь',area.toFixed(3)),metric('Периметр',per.toFixed(3)));if(extra)m.append(metric('Метод',extra));$('#geo-caption').textContent='Параметры можно менять — фигура и вычисления обновляются автоматически.';}
function plotFunction(){geoDrawing.replaceChildren();const expr=$('#geo-function').value.trim(),xmin=Number($('#geo-xmin').value),xmax=Number($('#geo-xmax').value),scale=Number($('#geo-scale').value);if(!expr||!Number.isFinite(xmin)||!Number.isFinite(xmax)||xmax<=xmin){showToast('Проверьте функцию и диапазон x');return;}let d='',started=false;for(let i=0;i<=500;i++){const x=xmin+(xmax-xmin)*i/500;let y;try{y=calculate(expr.replace(/\bx\b/g,`(${x})`),{angleMode:state.angleMode});}catch{started=false;continue;}if(!Number.isFinite(y)||Math.abs(y)>1000){started=false;continue;}const px=320+(x-(xmin+xmax)/2)*scale,py=220-y*scale;if(py< -500||py>940){started=false;continue;}d+=(started?'L':'M')+px.toFixed(2)+' '+py.toFixed(2)+' ';started=true;}svgEl('path',{d,fill:'none',stroke:'#ff8a28','stroke-width':3,'stroke-linecap':'round','stroke-linejoin':'round'});$('#geo-stage-title').textContent='График y = '+expr;$('#geo-caption').textContent=`Диапазон x: [${xmin}; ${xmax}]. Масштаб можно менять ползунком.`;}
function renderPoints(){geoDrawing.replaceChildren();geoState.points.forEach((p,i)=>{const x=320+p.x*25,y=220-p.y*25;svgEl('circle',{cx:x,cy:y,r:6,fill:'#ff8a28',stroke:'currentColor','stroke-width':1.5});geoText(x,y-12,`${p.name}(${p.x}; ${p.y})`);});const list=$('#geo-point-list');list.replaceChildren();geoState.points.forEach(p=>{const span=document.createElement('span');span.textContent=`${p.name}(${p.x}; ${p.y})`;list.append(span);});const dist=$('#geo-distance');dist.replaceChildren();if(geoState.points.length>=2){const [a,b]=geoState.points.slice(-2),v=Math.hypot(b.x-a.x,b.y-a.y);dist.append(metric('Расстояние между последними точками',v.toFixed(3)));}}
$$('[data-geo-mode]').forEach(b=>b.addEventListener('click',()=>{geoState.mode=b.dataset.geoMode;$$('[data-geo-mode]').forEach(x=>x.classList.toggle('active',x===b));$$('[data-geo-panel]').forEach(p=>{p.hidden=p.dataset.geoPanel!==geoState.mode;p.classList.toggle('active',!p.hidden);});$('#geo-stage-title').textContent=geoState.mode==='shapes'?'Построение фигуры':geoState.mode==='functions'?'График функции':'Координатная плоскость';if(geoState.mode==='shapes')drawShape();if(geoState.mode==='functions')plotFunction();if(geoState.mode==='points')renderPoints();}));
$('#geo-shape').addEventListener('change',shapeFields);$('#geo-plot').addEventListener('click',plotFunction);$('#geo-function').addEventListener('keydown',e=>{if(e.key==='Enter')plotFunction();});$('#geo-scale').addEventListener('input',plotFunction);$('#geo-xmin').addEventListener('change',plotFunction);$('#geo-xmax').addEventListener('change',plotFunction);
$('#geo-add-point').addEventListener('click',()=>{geoState.points.push({x:Number($('#geo-point-x').value),y:Number($('#geo-point-y').value),name:String.fromCharCode(65+geoState.points.length%26)});renderPoints();});$('#geo-clear-points').addEventListener('click',()=>{geoState.points=[];renderPoints();});$('#geo-reset').addEventListener('click',()=>{geoState.points=[];if(geoState.mode==='shapes')shapeFields();else if(geoState.mode==='functions')plotFunction();else renderPoints();});
drawGrid();shapeFields();
'''
s=s.replace(needle,js+'\n'+needle)
p.write_text(s)
