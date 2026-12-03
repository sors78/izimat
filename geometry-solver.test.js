import test from 'node:test';
import assert from 'node:assert/strict';
import {
  solveSolidTask, solveMissingSolidParameter, solveGeometryProblem,
  QUANTITY_DIMENSIONS, LENGTH_UNITS
} from './geometry-solver.js';

const near=(actual,expected,tolerance=1e-8)=>assert.ok(
  Math.abs(actual-expected)<=tolerance*Math.max(1,Math.abs(expected)),
  String(actual)+' != '+String(expected)
);

test('forward solver delegates to the solid engine and reports dimensional units',()=>{
  const cube=solveSolidTask('cube',{a:3},'volume',{unit:'cm'});
  near(cube.value,27);
  assert.equal(cube.dimension,'L³');
  assert.equal(cube.unit,'см³');
  assert.equal(cube.formula,'V = a^{3}');
  assert.ok(cube.steps.some(step=>step.startsWith('Подстановка:')&&step.includes('3')));
  assert.ok(cube.known.some(line=>line==='a = 3 см'));
  const sphere=solveSolidTask('sphere',{r:2},'surface',{unit:'m'});
  near(sphere.value,16*Math.PI);
  assert.equal(sphere.unit,'м²');
});

test('diagonal aliases resolve to the engine space diagonal',()=>{
  near(solveSolidTask('cube',{a:2},'diagonal').value,2*Math.sqrt(3));
  near(solveSolidTask('cuboid',{a:2,b:3,c:6},'diagonal').value,7);
});

test('reverse cube parameter from volume, surface and diagonal',()=>{
  near(solveMissingSolidParameter('cube','volume',27).value,3);
  near(solveMissingSolidParameter('cube','surface',54).value,3);
  near(solveMissingSolidParameter('cube','diagonal',3*Math.sqrt(3)).value,3);
});

test('reverse cuboid dimension from volume and surface',()=>{
  near(solveMissingSolidParameter('cuboid','volume',24,{b:3,c:4}).value,2);
  near(solveMissingSolidParameter('cuboid','surface',52,{b:3,c:4}).value,2);
});

test('reverse cylinder, cone and sphere parameters',()=>{
  near(solveMissingSolidParameter('cylinder','volume',20*Math.PI,{h:5}).value,2);
  near(solveMissingSolidParameter('cylinder','surface',28*Math.PI,{r:2}).value,5);
  near(solveMissingSolidParameter('cone','volume',4*Math.PI,{r:1}).value,12);
  near(solveMissingSolidParameter('sphere','volume',36*Math.PI).value,3);
});

test('reverse regular prism and pyramid side using actual regular-polygon area',()=>{
  near(solveMissingSolidParameter('prism-square','volume',12,{h:3}).value,2);
  near(solveMissingSolidParameter('pyramid-square','volume',4,{h:3}).value,2);
  near(solveMissingSolidParameter('prism-triangle','volume',Math.sqrt(3)*3,{h:3}).value,2);
});

test('reverse Platonic solid edge from volume and surface',()=>{
  const a=2;
  const tetraV=a**3/(6*Math.sqrt(2));
  near(solveMissingSolidParameter('tetrahedron','volume',tetraV).value,a);
  near(solveMissingSolidParameter('tetrahedron','surface',Math.sqrt(3)*a*a).value,a);
});

test('reverse result contains formula, actual substitution and final answer',()=>{
  const result=solveMissingSolidParameter('cuboid','volume',24,{b:3,c:4},{unit:'cm'});
  assert.equal(result.status,'solved');
  assert.equal(result.unit,'см');
  assert.ok(result.steps.some(step=>step.startsWith('Формула:')));
  assert.ok(result.steps.some(step=>step.startsWith('Подстановка:')&&step.includes('3')&&step.includes('4')));
  assert.ok(result.steps.some(step=>step.startsWith('Ответ:')&&step.includes('см')));
});

test('task status distinguishes insufficient, contradictory and invalid input',()=>{
  assert.equal(solveGeometryProblem({type:'cuboid',quantity:'volume',target:24,known:{b:3}}).status,'insufficient-data');
  assert.equal(solveGeometryProblem({type:'cube',quantity:'volume',target:30,known:{a:3}}).status,'contradictory-data');
  assert.equal(solveGeometryProblem({type:'cube',quantity:'volume',target:-2}).status,'invalid-data');
  assert.equal(solveGeometryProblem({type:'cuboid',quantity:'diagonal',target:2,known:{b:2,c:2}}).status,'contradictory-data');
  assert.equal(solveGeometryProblem({type:'cuboid',quantity:'lateral',target:10,known:{a:2,b:3,c:4}}).status,'unsupported');
});

test('overdetermined consistent data is confirmed rather than solved again',()=>{
  const result=solveMissingSolidParameter('cuboid','volume',24,{a:2,b:3,c:4});
  assert.equal(result.status,'consistent');
  assert.equal(solveGeometryProblem({type:'cuboid',quantity:'volume',target:25,known:{a:2,b:3,c:4}}).status,'contradictory-data');
});

test('reverse calculations do not accept mixed or unknown unit labels',()=>{
  assert.equal(LENGTH_UNITS.cm.volume,'см³');
  assert.throws(()=>solveSolidTask('cube',{a:2},'volume',{unit:'inch'}),/единица измерения/i);
  assert.equal(QUANTITY_DIMENSIONS.volume,'L³');
});

test('unknown parameter names are rejected instead of being silently ignored', () => {
  const result = solveGeometryProblem({type:'cube',quantity:'volume',target:27,known:{a:3,side:3}});
  assert.equal(result.status,'invalid-data');
  assert.match(result.message,/не относится к выбранному телу/i);
});

test('consistency checks remain scale-relative for very small solids', () => {
  const result = solveGeometryProblem({type:'cube',quantity:'volume',target:1.1e-18,known:{a:1e-6}});
  assert.equal(result.status,'contradictory-data');
});

test('forward steps show real numeric substitutions for common solids', () => {
  const cube = solveSolidTask('cube',{a:2},'volume');
  assert.ok(cube.steps.some(step=>step.includes('V = 2³ = 8')));
  const cuboid = solveSolidTask('cuboid',{a:2,b:3,c:4},'surface');
  assert.ok(cuboid.steps.some(step=>step.includes('S = 2(2·3 + 2·4 + 3·4) = 52')));
});
