import test from 'node:test';
import assert from 'node:assert/strict';
import { solveSolidTask, solveMissingSolidParameter, QUANTITY_DIMENSIONS } from './geometry-solver.js';
const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),String(a)+' != '+String(b));
test('forward solver returns formula, substitutions and dimensions',()=>{const result=solveSolidTask('cube',{a:3},'volume');near(result.value,27);assert.equal(result.dimension,'L³');assert.equal(result.formula,'V = a^{3}');assert.ok(result.steps.length>=3);});
test('reverse cube parameter from volume, surface and diagonal',()=>{near(solveMissingSolidParameter('cube','volume',27).value,3);near(solveMissingSolidParameter('cube','surface',54).value,3);near(solveMissingSolidParameter('cube','diagonal',3*Math.sqrt(3)).value,3);});
test('reverse cuboid dimension from volume and surface',()=>{near(solveMissingSolidParameter('cuboid','volume',24,{b:3,c:4}).value,2);near(solveMissingSolidParameter('cuboid','surface',52,{b:3,c:4}).value,2);});
test('reverse cylinder and sphere dimensions',()=>{near(solveMissingSolidParameter('cylinder','volume',20*Math.PI,{h:5}).value,2);near(solveMissingSolidParameter('cylinder','surface',28*Math.PI,{r:2}).value,5);near(solveMissingSolidParameter('sphere','volume',36*Math.PI).value,3);});
test('reverse solve rejects impossible or underdetermined data',()=>{assert.throws(()=>solveMissingSolidParameter('cube','volume',-2),/положительным/);assert.throws(()=>solveMissingSolidParameter('cuboid','volume',24,{b:3}),/нельзя однозначно/);assert.equal(QUANTITY_DIMENSIONS.volume,'L³');});
