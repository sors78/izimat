/* IZIMAT 3.0 PRO — formula registry, forward and reverse geometry solving. */
import { createSolid, SOLID_CATALOG } from './stereometry-engine.js';
import { comparePlanes, compareLinePlane } from './plane-engine.js';

export const FORMULA_REGISTRY=Object.freeze({
  cube:{volume:'V = a³',surface:'S = 6a²',diagonal:'d = a√3'},
  cuboid:{volume:'V = abc',surface:'S = 2(ab + ac + bc)',diagonal:'d = √(a² + b² + c²)'},
  'prism-triangle':{volume:'V = Sосн · h',surface:'S = 2Sосн + Pосн · h'},
  'prism-square':{volume:'V = Sосн · h',surface:'S = 2Sосн + Pосн · h'},
  'prism-hexagon':{volume:'V = Sосн · h',surface:'S = 2Sосн + Pосн · h'},
  prism:{volume:'V = Sосн · h',surface:'S = 2Sосн + Pосн · h'},
  'pyramid-triangle':{volume:'V = Sосн · h / 3'},
  'pyramid-square':{volume:'V = Sосн · h / 3'},
  pyramid:{volume:'V = Sосн · h / 3'},
  'pyramid-frustum':{volume:'V = h(S₁ + S₂ + √(S₁S₂))/3'},
  cylinder:{volume:'V = πr²h',lateral:'Sбок = 2πrh',surface:'S = 2πr(r + h)'},
  'oblique-cylinder':{volume:'V = Sосн · hперп',surface:'S = 2πr² + Sбок'},
  cone:{volume:'V = πr²h / 3',lateral:'Sбок = πrl',surface:'S = πr(r + l)'},
  'truncated-cone':{volume:'V = πh(R² + Rr + r²)/3',lateral:'Sбок = π(R + r)l'},
  sphere:{volume:'V = 4πr³ / 3',surface:'S = 4πr²'},
  tetrahedron:{volume:'V = a³/(6√2)',surface:'S = √3a²'},
  octahedron:{volume:'V = √2a³/3',surface:'S = 2√3a²'},
  icosahedron:{volume:'V = 5(3 + √5)a³/12',surface:'S = 5√3a²'},
  dodecahedron:{volume:'V = (15 + 7√5)a³/4',surface:'S = 3√(25 + 10√5)a²'}
});
export const QUANTITY_DIMENSIONS=Object.freeze({
  volume:'L³',surface:'L²',lateral:'L²',baseArea:'L²',topArea:'L²',
  area:'L²',diagonal:'L',spaceDiagonal:'L',height:'L',radius:'L',
  slantHeight:'L',perimeter:'L'
});
const positive=(v,name)=>{if(!Number.isFinite(v)||v<=0)throw new RangeError(name+' должно быть положительным числом');return v;};
const root=(v,n)=>Math.pow(positive(v,'Значение под корнем'),1/n);
const solved=(parameter,value,formula,known)=>({parameter,value,formula,dimension:'L',known:Object.entries(known).map(([k,v])=>k+' = '+v),steps:['Проверяем положительность известных величин.','Выражаем '+parameter+' из формулы '+formula+'.','Подставляем известные значения.','Получаем '+parameter+' = '+Number(value.toPrecision(10))+'.']});

export function solveSolidTask(type,parameters,quantity='volume') {
  const model=createSolid(type,parameters),value=model.properties[quantity];
  if(!Number.isFinite(value))throw new Error('Для этой фигуры величина «'+quantity+'» не определена или формула ещё не зарегистрирована');
  const formula=FORMULA_REGISTRY[type]?.[quantity]||('Величина: '+quantity);
  const substitutions=Object.entries(parameters).filter(([,v])=>Number.isFinite(Number(v))).map(([k,v])=>k+' = '+v);
  return {type,quantity,value,dimension:QUANTITY_DIMENSIONS[quantity]||'—',unit:quantity==='volume'?'куб. ед.':(QUANTITY_DIMENSIONS[quantity]||'').includes('²')?'кв. ед.':'ед.',formula,known:substitutions,steps:['Проверяем допустимость параметров фигуры.','Выбираем геометрическую формулу для заданного типа тела.','Подставляем известные значения: '+substitutions.join('; ')+'.','Вычисляем результат и проверяем размерность '+(QUANTITY_DIMENSIONS[quantity]||'величины')+'.'],model};
}

/** Solve one missing length parameter from one known positive geometric quantity. */
export function solveMissingSolidParameter(type,quantity,target,known={}) {
  positive(target,'Искомое значение');
  const p={...known};
  const missing=(key,formula,expression)=>{if(Object.prototype.hasOwnProperty.call(p,key)&&p[key]!=null&&p[key]!=='')throw new Error('Параметр '+key+' уже задан');const value=positive(expression(),'Найденное значение');return solved(key,value,formula,p);};
  const ready=(...keys)=>keys.every(k=>p[k]!=null&&Number.isFinite(Number(p[k]))&&Number(p[k])>0);
  if(type==='cube'&&quantity==='volume')return missing('a','V = a³',()=>root(target,3));
  if(type==='cube'&&quantity==='surface')return missing('a','S = 6a²',()=>Math.sqrt(target/6));
  if(type==='cube'&&['diagonal','spaceDiagonal'].includes(quantity))return missing('a','d = a√3',()=>target/Math.sqrt(3));
  if(type==='cuboid'){
    for(const key of ['a','b','c'])if(p[key]==null){
      const other=['a','b','c'].filter(k=>k!==key);if(!ready(...other))continue;
      if(quantity==='volume')return missing(key,'V = abc',()=>target/(p[other[0]]*p[other[1]]));
      if(quantity==='diagonal'||quantity==='spaceDiagonal')return missing(key,'d² = a² + b² + c²',()=>Math.sqrt(target*target-p[other[0]]**2-p[other[1]]**2));
      if(quantity==='surface')return missing(key,'S = 2(ab + ac + bc)',()=>{const [u,v]=other;return (target/2-p[u]*p[v])/(p[u]+p[v]);});
    }
  }
  if(['cylinder','oblique-cylinder'].includes(type)){
    if(p.r==null){
      if(quantity==='volume'&&ready('h'))return missing('r','V = πr²h',()=>Math.sqrt(target/(Math.PI*p.h)));
      if(quantity==='lateral'&&ready('h'))return missing('r','Sбок = 2πrh',()=>target/(2*Math.PI*p.h));
    }
    if(p.h==null){
      if(quantity==='volume'&&ready('r'))return missing('h','V = πr²h',()=>target/(Math.PI*p.r*p.r));
      if(quantity==='lateral'&&ready('r'))return missing('h','Sбок = 2πrh',()=>target/(2*Math.PI*p.r));
      if(quantity==='surface'&&ready('r'))return missing('h','S = 2πr(r + h)',()=>target/(2*Math.PI*p.r)-p.r);
    }
  }
  if(type==='cone'){
    if(p.r==null&&quantity==='volume'&&ready('h'))return missing('r','V = πr²h/3',()=>Math.sqrt(3*target/(Math.PI*p.h)));
    if(p.h==null&&quantity==='volume'&&ready('r'))return missing('h','V = πr²h/3',()=>3*target/(Math.PI*p.r*p.r));
  }
  if(type==='sphere'&&p.r==null){
    if(quantity==='volume')return missing('r','V = 4πr³/3',()=>root(3*target/(4*Math.PI),3));
    if(quantity==='surface')return missing('r','S = 4πr²',()=>Math.sqrt(target/(4*Math.PI)));
  }
  if(['prism','prism-triangle','prism-square','prism-hexagon'].includes(type)){
    if(p.h==null&&p.baseArea>0&&quantity==='volume')return missing('h','V = Sосн · h',()=>target/p.baseArea);
    if(p.baseArea==null&&p.h>0&&quantity==='volume')return missing('baseArea','V = Sосн · h',()=>target/p.h);
  }
  if(['pyramid','pyramid-triangle','pyramid-square'].includes(type)){
    if(p.h==null&&p.baseArea>0&&quantity==='volume')return missing('h','V = Sосн · h / 3',()=>3*target/p.baseArea);
    if(p.baseArea==null&&p.h>0&&quantity==='volume')return missing('baseArea','V = Sосн · h / 3',()=>3*target/p.h);
  }
  throw new Error('Для выбранной фигуры, величины и набора известных параметров нельзя однозначно выразить один параметр. Проверьте, что неизвестная величина действительно одна.');
}
export function solvePlaneRelation(first,second){return comparePlanes(first,second);}
export function solveLinePlaneRelation(line,plane){return compareLinePlane(line,plane);}
export function getGeometryTaskCatalog(){return SOLID_CATALOG.map(s=>({id:s.id,name:s.name,quantities:Object.keys(FORMULA_REGISTRY[s.id]||{volume:1})}));}
