/* IZIMAT 3.0 PRO — formula-backed geometry task solver. */
import { createSolid, SOLID_CATALOG } from './stereometry-engine.js';
import { comparePlanes, compareLinePlane } from './plane-engine.js';

export const FORMULA_REGISTRY=Object.freeze({
  cube:{volume:'V = a^{3}',surface:'S = 6a^{2}',diagonal:'d = a\\sqrt{3}',spaceDiagonal:'d = a\\sqrt{3}'},
  cuboid:{volume:'V = abc',surface:'S = 2(ab + ac + bc)',diagonal:'d = \\sqrt{a^{2} + b^{2} + c^{2}}',spaceDiagonal:'d = \\sqrt{a^{2} + b^{2} + c^{2}}'},
  'prism-triangle':{volume:'V = S_{\\text{осн}} \\cdot h',surface:'S = 2S_{\\text{осн}} + P_{\\text{осн}} \\cdot h'},
  'prism-square':{volume:'V = S_{\\text{осн}} \\cdot h',surface:'S = 2S_{\\text{осн}} + P_{\\text{осн}} \\cdot h'},
  'prism-hexagon':{volume:'V = S_{\\text{осн}} \\cdot h',surface:'S = 2S_{\\text{осн}} + P_{\\text{осн}} \\cdot h'},
  prism:{volume:'V = S_{\\text{осн}} \\cdot h',surface:'S = 2S_{\\text{осн}} + P_{\\text{осн}} \\cdot h'},
  'pyramid-triangle':{volume:'V = \\frac{S_{\\text{осн}} h}{3}'},
  'pyramid-square':{volume:'V = \\frac{S_{\\text{осн}} h}{3}'},
  pyramid:{volume:'V = \\frac{S_{\\text{осн}} h}{3}'},
  'pyramid-frustum':{volume:'V = \\frac{h(S_{1}+S_{2}+\\sqrt{S_{1}S_{2}})}{3}'},
  cylinder:{volume:'V = \\pi r^{2}h',lateral:'S_{\\text{бок}} = 2\\pi rh',surface:'S = 2\\pi r(r+h)'},
  'oblique-cylinder':{volume:'V = \\pi r^{2}|shiftZ|'},
  cone:{volume:'V = \\frac{\\pi r^{2}h}{3}',lateral:'S_{\\text{бок}} = \\pi rl',surface:'S = \\pi r(r+l)'},
  'truncated-cone':{volume:'V = \\frac{\\pi h(R^{2}+Rr+r^{2})}{3}',lateral:'S_{\\text{бок}} = \\pi(R+r)l'},
  sphere:{volume:'V = \\frac{4\\pi r^{3}}{3}',surface:'S = 4\\pi r^{2}'},
  tetrahedron:{volume:'V = \\frac{a^{3}}{6\\sqrt{2}}',surface:'S = \\sqrt{3}a^{2}'},
  octahedron:{volume:'V = \\frac{\\sqrt{2}a^{3}}{3}',surface:'S = 2\\sqrt{3}a^{2}'},
  icosahedron:{volume:'V = \\frac{5(3+\\sqrt{5})a^{3}}{12}',surface:'S = 5\\sqrt{3}a^{2}'},
  dodecahedron:{volume:'V = \\frac{(15+7\\sqrt{5})a^{3}}{4}',surface:'S = 3\\sqrt{25+10\\sqrt{5}}a^{2}'}
});
export const QUANTITY_DIMENSIONS=Object.freeze({
  volume:'L³',surface:'L²',lateral:'L²',baseArea:'L²',topArea:'L²',
  area:'L²',diagonal:'L',spaceDiagonal:'L',height:'L',radius:'L',
  slantHeight:'L',perimeter:'L'
});
export const LENGTH_UNITS=Object.freeze({
  unit:{length:'ед.',area:'ед.²',volume:'ед.³'},
  mm:{length:'мм',area:'мм²',volume:'мм³'},
  cm:{length:'см',area:'см²',volume:'см³'},
  m:{length:'м',area:'м²',volume:'м³'}
});
export class GeometrySolveError extends Error {
  constructor(code,message){super(message);this.name='GeometrySolveError';this.code=code;}
}
const fail=(code,message)=>{throw new GeometrySolveError(code,message);};
const positive=(v,name)=>{if(!Number.isFinite(v)||v<=0)fail('invalid-data',name+' должно быть конечным положительным числом');return v;};
const root=(v,n)=>{positive(v,'Подкоренное выражение');return Math.pow(v,1/n);};
const unitInfo=unit=>{const info=LENGTH_UNITS[unit||'unit'];if(!info)fail('invalid-data','Неизвестная единица измерения. Выберите мм, см, м или единицы модели.');return info;};
const near=(a,b)=>Math.abs(a-b)<=1e-8*Math.max(Number.MIN_VALUE,Math.abs(a),Math.abs(b));
const unitFor=(quantity,unit)=>{const u=unitInfo(unit);return quantity==='volume'?u.volume:(QUANTITY_DIMENSIONS[quantity]||'').includes('²')?u.area:u.length;};
const quantityValue=(model,quantity)=>{
  if(quantity==='diagonal'&&Number.isFinite(model.properties.spaceDiagonal))return model.properties.spaceDiagonal;
  if(quantity==='spaceDiagonal'&&Number.isFinite(model.properties.diagonal))return model.properties.diagonal;
  return model.properties[quantity];
};
const validKnown=(type,known)=>{
  if(!known||typeof known!=='object'||Array.isArray(known))fail('invalid-data','Известные параметры должны быть объектом.');
  const catalogEntry=SOLID_CATALOG.find(item=>item.id===type);
  if(!catalogEntry)fail('unsupported','Выбранный тип геометрического тела не поддерживается.');
  const allowed=new Set(catalogEntry.fields);
  if(['prism','prism-triangle','prism-square','prism-hexagon','pyramid','pyramid-triangle','pyramid-square'].includes(type))allowed.add('baseArea');
  const normalized={};
  for(const [key,value] of Object.entries(known)){
    if(value==null||value==='')continue;
    if(!allowed.has(key))fail('invalid-data','Параметр '+key+' не относится к выбранному телу.');
    const numeric=Number(value);
    if(!Number.isFinite(numeric)||numeric<=0)fail('invalid-data','Параметр '+key+' должен быть конечным положительным числом.');
    if(key==='n'&&(!Number.isInteger(numeric)||numeric<3||numeric>64))fail('invalid-data','Число сторон n должно быть целым числом от 3 до 64.');
    normalized[key]=numeric;
  }
  return normalized;
};
const formatNumber=value=>Number(value.toPrecision(10)).toString();
const solved=(parameter,value,formula,known,substitution,unit)=>{
  positive(value,'Найденное значение');
  const u=unitInfo(unit);const knownLines=Object.entries(known).filter(([,v])=>v!=null&&v!=='').map(([k,v])=>k+' = '+v+(k==='n'?'':k==='baseArea'?' '+u.area:' '+u.length));
  return {status:'solved',parameter,value,formula,dimension:'L',unit:unitInfo(unit).length,known:knownLines,
    steps:[
      'Формула: '+formula+'.',
      'Подстановка: '+substitution+'.',
      'Вычисление: '+parameter+' = '+formatNumber(value)+'.',
      'Ответ: '+parameter+' = '+formatNumber(value)+' '+unitInfo(unit).length+'.'
    ]};
};
const regularBaseArea=(n,a)=>n*a*a/(4*Math.tan(Math.PI/n));
const regularBaseSideFromArea=(n,area)=>Math.sqrt(area*4*Math.tan(Math.PI/n)/n);
const platonicVolumeFactor={
  tetrahedron:1/(6*Math.sqrt(2)),
  octahedron:Math.sqrt(2)/3,
  icosahedron:5*(3+Math.sqrt(5))/12,
  dodecahedron:(15+7*Math.sqrt(5))/4
};
const platonicSurfaceFactor={
  tetrahedron:Math.sqrt(3),
  octahedron:2*Math.sqrt(3),
  icosahedron:5*Math.sqrt(3),
  dodecahedron:3*Math.sqrt(25+10*Math.sqrt(5))
};

export function solveSolidTask(type,parameters,quantity='volume',options={}) {
  unitInfo(options.unit);
  let model;
  try{model=createSolid(type,parameters);}
  catch(error){fail('invalid-data',error.message);}
  const value=quantityValue(model,quantity);
  if(!Number.isFinite(value))fail('unsupported','Для этой фигуры величина «'+quantity+'» не определена или формула не поддерживается.');
  const formula=FORMULA_REGISTRY[type]?.[quantity]||FORMULA_REGISTRY[type]?.[quantity==='diagonal'?'spaceDiagonal':quantity]||('Величина: '+quantity);
  const u=unitInfo(options.unit);const substitutions=Object.entries(parameters||{}).filter(([,v])=>v!==undefined&&v!==null&&typeof v!=='object').map(([k,v])=>k+' = '+v+(k==='n'?'':k==='baseArea'?' '+u.area:' '+u.length));
  const resultUnit=unitFor(quantity,options.unit);
  const inputSummary=substitutions.join('; ')||'параметры модели';
  const p=parameters||{},props=model.properties||{};
  let substitution=null;
  if(type==='cube'&&quantity==='volume')substitution='V = '+p.a+'³ = '+formatNumber(value);
  else if(type==='cube'&&quantity==='surface')substitution='S = 6 · '+p.a+'² = '+formatNumber(value);
  else if(type==='cuboid'&&quantity==='volume')substitution='V = '+p.a+' · '+p.b+' · '+p.c+' = '+formatNumber(value);
  else if(type==='cuboid'&&quantity==='surface')substitution='S = 2('+p.a+'·'+p.b+' + '+p.a+'·'+p.c+' + '+p.b+'·'+p.c+') = '+formatNumber(value);
  else if(type==='cuboid'&&['diagonal','spaceDiagonal'].includes(quantity))substitution='d = √('+p.a+'² + '+p.b+'² + '+p.c+'²) = '+formatNumber(value);
  else if(type==='cylinder'&&quantity==='volume')substitution='V = π · '+p.r+'² · '+props.height+' = '+formatNumber(value);
  else if(type==='cylinder'&&quantity==='lateral')substitution='Sбок = 2π · '+p.r+' · '+props.height+' = '+formatNumber(value);
  else if(type==='cylinder'&&quantity==='surface')substitution='S = 2π · '+p.r+' · ('+p.r+' + '+props.height+') = '+formatNumber(value);
  else if(type==='cone'&&quantity==='volume')substitution='V = π · '+p.r+'² · '+props.height+' / 3 = '+formatNumber(value);
  else if(type==='sphere'&&quantity==='volume')substitution='V = 4π · '+p.r+'³ / 3 = '+formatNumber(value);
  else if(type==='sphere'&&quantity==='surface')substitution='S = 4π · '+p.r+'² = '+formatNumber(value);
  else if(['prism','prism-triangle','prism-square','prism-hexagon'].includes(type)&&quantity==='volume')substitution='V = Sосн · h = '+formatNumber(props.baseArea)+' · '+props.height+' = '+formatNumber(value);
  else if(['pyramid','pyramid-triangle','pyramid-square'].includes(type)&&quantity==='volume')substitution='V = Sосн · h / 3 = '+formatNumber(props.baseArea)+' · '+props.height+' / 3 = '+formatNumber(value);
  const steps=[
    'Исходные данные: '+inputSummary+'.',
    'Формула: '+formula+'.',
    substitution?'Подстановка: '+substitution+'.':'Параметры переданы в геометрический движок; значение получено из свойств построенной модели.',
    'Ответ: '+formatNumber(value)+' '+resultUnit+'.'
  ];
  return {status:'solved',type,quantity,value,dimension:QUANTITY_DIMENSIONS[quantity]||'—',unit:resultUnit,formula,known:substitutions,steps,model};
}

/** Reverse-solve one supported parameter from a known geometric quantity. All lengths use the same selected unit. */
export function solveMissingSolidParameter(type,quantity,target,known={},options={}) {
  unitInfo(options.unit);
  if(!FORMULA_REGISTRY[type]?.[quantity])fail('unsupported','Обратное вычисление величины «'+quantity+'» для выбранного тела не поддерживается.');
  positive(target,'Заданное значение величины');
  const p=validKnown(type,known);
  const missing=(key,formula,expression,substitution)=>{
    if(p[key]!=null&&p[key]!=='')fail('contradictory-data','Параметр '+key+' уже указан среди известных данных; выберите другой неизвестный параметр.');
    let value;
    try{value=expression();}catch(error){if(error instanceof GeometrySolveError)throw error;fail('invalid-data',error.message);}
    if(!Number.isFinite(value)||value<=0)fail('contradictory-data','Получается недопустимое значение '+key+'. Проверьте, согласуются ли исходные данные с формулой.');
    return solved(key,value,formula,p,substitution,options.unit);
  };
  const ready=(...keys)=>keys.every(k=>p[k]!=null&&Number.isFinite(Number(p[k]))&&Number(p[k])>0);
  if(type==='cube'&&p.a==null&&quantity==='volume')return missing('a','V = a³',()=>root(target,3),'a = ∛'+formatNumber(target));
  if(type==='cube'&&p.a==null&&quantity==='surface')return missing('a','S = 6a²',()=>Math.sqrt(target/6),'a = √('+formatNumber(target)+'/6)');
  if(type==='cube'&&p.a==null&&['diagonal','spaceDiagonal'].includes(quantity))return missing('a','d = a√3',()=>target/Math.sqrt(3),'a = '+formatNumber(target)+'/√3');
  if(type==='cuboid'){
    for(const key of ['a','b','c'])if(p[key]==null){
      const other=['a','b','c'].filter(k=>k!==key);if(!ready(...other))continue;
      if(quantity==='volume')return missing(key,'V = abc',()=>target/(p[other[0]]*p[other[1]]),key+' = '+formatNumber(target)+' / ('+other.map(k=>k+'='+p[k]).join(' · ')+')');
      if(quantity==='diagonal'||quantity==='spaceDiagonal')return missing(key,'d² = a² + b² + c²',()=>Math.sqrt(target*target-p[other[0]]**2-p[other[1]]**2),key+' = √('+formatNumber(target)+'² − '+other.map(k=>p[k]+'²').join(' − ')+')');
      if(quantity==='surface')return missing(key,'S = 2(ab + ac + bc)',()=>{const [u,v]=other;return (target/2-p[u]*p[v])/(p[u]+p[v]);},key+' = ('+formatNumber(target)+'/2 − '+p[other[0]]+'·'+p[other[1]]+') / ('+p[other[0]]+' + '+p[other[1]]+')');
    }
    if(ready('a','b','c')){
      let actual;try{actual=quantityValue(createSolid('cuboid',p),quantity);}catch(error){fail('invalid-data',error.message);}
      if(Number.isFinite(actual)&&near(actual,target))return {status:'consistent',parameter:null,value:null,formula:FORMULA_REGISTRY.cuboid[quantity],known:Object.entries(p).map(([k,v])=>k+' = '+v),steps:['Все три размера уже заданы.','Проверка по формуле даёт '+formatNumber(actual)+', что совпадает с заданным значением.']};
      fail('contradictory-data','Все размеры параллелепипеда уже заданы, но они не согласуются с указанным значением величины.');
    }
  }
  if(type==='cylinder'){
    if(p.r==null){
      if(quantity==='volume'&&ready('h'))return missing('r','V = πr²h',()=>Math.sqrt(target/(Math.PI*p.h)),'r = √('+formatNumber(target)+' / (π · '+p.h+'))');
      if(quantity==='lateral'&&ready('h'))return missing('r','Sбок = 2πrh',()=>target/(2*Math.PI*p.h),'r = '+formatNumber(target)+' / (2π · '+p.h+')');
    }
    if(p.h==null){
      if(quantity==='volume'&&ready('r'))return missing('h','V = πr²h',()=>target/(Math.PI*p.r*p.r),'h = '+formatNumber(target)+' / (π · '+p.r+'²)');
      if(quantity==='lateral'&&ready('r'))return missing('h','Sбок = 2πrh',()=>target/(2*Math.PI*p.r),'h = '+formatNumber(target)+' / (2π · '+p.r+')');
      if(quantity==='surface'&&ready('r'))return missing('h','S = 2πr(r + h)',()=>target/(2*Math.PI*p.r)-p.r,'h = '+formatNumber(target)+' / (2π · '+p.r+') − '+p.r);
    }
  }
  if(type==='cone'){
    if(p.r==null&&quantity==='volume'&&ready('h'))return missing('r','V = πr²h/3',()=>Math.sqrt(3*target/(Math.PI*p.h)),'r = √(3 · '+formatNumber(target)+' / (π · '+p.h+'))');
    if(p.h==null&&quantity==='volume'&&ready('r'))return missing('h','V = πr²h/3',()=>3*target/(Math.PI*p.r*p.r),'h = 3 · '+formatNumber(target)+' / (π · '+p.r+'²)');
  }
  if(type==='sphere'&&p.r==null){
    if(quantity==='volume')return missing('r','V = 4πr³/3',()=>root(3*target/(4*Math.PI),3),'r = ∛(3 · '+formatNumber(target)+' / (4π))');
    if(quantity==='surface')return missing('r','S = 4πr²',()=>Math.sqrt(target/(4*Math.PI)),'r = √('+formatNumber(target)+' / (4π))');
  }
  if(['prism','prism-triangle','prism-square','prism-hexagon'].includes(type)&&quantity==='volume'){
    const n=type==='prism-triangle'?3:type==='prism-square'?4:type==='prism-hexagon'?6:p.n;
    if(p.h==null&&p.baseArea>0)return missing('h','V = Sосн · h',()=>target/p.baseArea,'h = '+formatNumber(target)+' / '+p.baseArea);
    if(p.a==null&&Number.isInteger(n)&&n>=3&&ready('h'))return missing('a','V = (n a² / (4 tan(π/n))) · h',()=>regularBaseSideFromArea(n,target/p.h),'a = √(('+formatNumber(target)+' / '+p.h+') · 4 tan(π/'+n+') / '+n+')');
  }
  if(['pyramid','pyramid-triangle','pyramid-square'].includes(type)&&quantity==='volume'){
    const n=type==='pyramid-triangle'?3:type==='pyramid-square'?4:p.n;
    if(p.h==null&&p.baseArea>0)return missing('h','V = Sосн · h / 3',()=>3*target/p.baseArea,'h = 3 · '+formatNumber(target)+' / '+p.baseArea);
    if(p.a==null&&Number.isInteger(n)&&n>=3&&ready('h'))return missing('a','V = (n a² / (4 tan(π/n))) · h / 3',()=>regularBaseSideFromArea(n,3*target/p.h),'a = √((3 · '+formatNumber(target)+' / '+p.h+') · 4 tan(π/'+n+') / '+n+')');
  }
  if(['tetrahedron','octahedron','icosahedron','dodecahedron'].includes(type)&&p.a==null){
    if(quantity==='volume')return missing('a','V = k · a³',()=>root(target/platonicVolumeFactor[type],3),'a = ∛('+formatNumber(target)+' / '+formatNumber(platonicVolumeFactor[type])+')');
    if(quantity==='surface')return missing('a','S = k · a²',()=>Math.sqrt(target/platonicSurfaceFactor[type]),'a = √('+formatNumber(target)+' / '+formatNumber(platonicSurfaceFactor[type])+')');
  }
  const required={cube:['a'],sphere:['r'],cylinder:['r','h'],cone:['r','h'],cuboid:['a','b','c'],tetrahedron:['a'],octahedron:['a'],icosahedron:['a'],dodecahedron:['a'], 'prism-triangle':['a','h'],'prism-square':['a','h'],'prism-hexagon':['a','h'],prism:['a','h'], 'pyramid-triangle':['a','h'],'pyramid-square':['a','h'],pyramid:['a','h']};
  const allKeys=required[type]||[];
  if(allKeys.length&&ready(...allKeys)){
    let actual;
    try{actual=quantityValue(createSolid(type,p),quantity);}catch(error){fail('invalid-data',error.message);}
    if(Number.isFinite(actual)&&near(actual,target))return {status:'consistent',parameter:null,value:null,formula:FORMULA_REGISTRY[type]?.[quantity]||'Проверка по свойствам геометрической модели',known:Object.entries(p).map(([k,v])=>k+' = '+v),steps:['Все параметры, необходимые для этой формулы, уже заданы.','Повторный расчёт по геометрическому движку даёт '+formatNumber(actual)+', значение совпадает с заданным.']};
    fail('contradictory-data','Все необходимые параметры уже заданы, но результат геометрического расчёта не совпадает с указанным значением.');
  }
  fail('insufficient-data','Недостаточно данных или выбранная комбинация не поддерживается. Для обратного расчёта нужен один неизвестный размер и все остальные параметры, входящие в формулу.');
}
export function solveGeometryProblem({type,quantity='volume',target,known={},options={}}={}) {
  try{return solveMissingSolidParameter(type,quantity,target,known,options);}
  catch(error){
    const status=['insufficient-data','contradictory-data','invalid-data','unsupported'].includes(error.code)?error.code:'invalid-data';
    return {status,message:error.message,errorCode:error.code||'invalid-data'};
  }
}
export function solvePlaneRelation(first,second){return comparePlanes(first,second);}
export function solveLinePlaneRelation(line,plane){return compareLinePlane(line,plane);}
export function getGeometryTaskCatalog(){return SOLID_CATALOG.map(s=>({id:s.id,name:s.name,quantities:Object.keys(FORMULA_REGISTRY[s.id]||{volume:1})}));}
