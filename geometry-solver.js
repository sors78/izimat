/* IZIMAT 3.0 PRO — formula registry and transparent geometry solutions. */
import { createSolid, SOLID_CATALOG } from './stereometry-engine.js';
import { comparePlanes, compareLinePlane } from './plane-engine.js';
export const FORMULA_REGISTRY=Object.freeze({
  cube:{volume:'V = a³',surface:'S = 6a²',diagonal:'d = a√3'},
  cuboid:{volume:'V = abc',surface:'S = 2(ab + ac + bc)',diagonal:'d = √(a² + b² + c²)'},
  cylinder:{volume:'V = πr²h',lateral:'Sбок = 2πrh',surface:'S = 2πr(r + h)'},
  cone:{volume:'V = πr²h / 3',lateral:'Sбок = πrl',surface:'S = πr(r + l)'},
  sphere:{volume:'V = 4πr³ / 3',surface:'S = 4πr²'}
});
export function solveSolidTask(type,parameters,quantity='volume') {
  const model=createSolid(type,parameters),value=model.properties[quantity];
  if(!Number.isFinite(value))throw new Error('Для этой фигуры величина «'+quantity+'» не определена или формула ещё не зарегистрирована');
  const formula=FORMULA_REGISTRY[type]?.[quantity]||('Величина: '+quantity);
  const substitutions=Object.entries(parameters).filter(([,v])=>Number.isFinite(Number(v))).map(([k,v])=>k+' = '+v);
  return {type,quantity,value,unit:quantity==='volume'?'куб. ед.':quantity.toLowerCase().includes('area')||quantity==='surface'||quantity==='lateral'?'кв. ед.':'ед.',formula,known:substitutions,steps:['Проверяем допустимость параметров фигуры.','Выбираем формулу для заданного типа тела.','Подставляем известные значения: '+substitutions.join('; ')+'.','Вычисляем результат.'],model};
}
export function solvePlaneRelation(first,second){return comparePlanes(first,second);}
export function solveLinePlaneRelation(line,plane){return compareLinePlane(line,plane);}
export function getGeometryTaskCatalog(){return SOLID_CATALOG.map(s=>({id:s.id,name:s.name,quantities:Object.keys(FORMULA_REGISTRY[s.id]||{volume:1,surface:1})}));}
