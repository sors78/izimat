import test from 'node:test';
import assert from 'node:assert/strict';
import {triangle,rightTriangle,polygon,coordinateGeometry,vectorGeometry,circleGeometry,solidGeometry,circleLineIntersection} from './geometry-engine.js';
const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);
test('triangle: Heron, radii, heights and angle sum',()=>{const r=triangle({a:3,b:4,c:5});near(r.area,6);near(r.inradius,1);near(r.circumradius,2.5);near(r.angles.reduce((a,b)=>a+b,0),180);});
test('triangle domain validation',()=>assert.throws(()=>triangle({a:1,b:2,c:4}),/неравенство/));
test('right triangle and missing hypotenuse',()=>{const r=rightTriangle({a:3,b:4});near(r.c,5);near(r.area,6);near(rightTriangle({a:3,b:4,c:5}).area,6);assert.throws(()=>rightTriangle({a:3,b:4,c:6}),/теореме Пифагора/);assert.throws(()=>rightTriangle({a:null,b:4,c:4}),/меньше гипотенузы/);});
test('polygon shoelace and centroid',()=>{const r=polygon({vertices:[{x:0,y:0},{x:4,y:0},{x:4,y:3},{x:0,y:3}]});near(r.area,12);near(r.perimeter,14);near(r.centroid.x,2);near(r.centroid.y,1.5);});
test('coordinate and vector geometry',()=>{const r=coordinateGeometry({a:{x:0,y:0},b:{x:3,y:4}});near(r.distance,5);near(r.midpoint.x,1.5);const v=vectorGeometry({u:{x:1,y:0},v:{x:0,y:1}});near(v.dot,0);near(v.angle,90);});
test('circle and solids',()=>{near(circleGeometry({r:2}).area,Math.PI*4);near(solidGeometry('cube',{a:3}).volume,27);near(solidGeometry('cylinder',{r:2,h:5}).volume,20*Math.PI);near(solidGeometry('sphere',{r:3}).surface,36*Math.PI);});
test('line-circle intersection',()=>{const r=circleLineIntersection({x0:0,y0:0,r:5,A:0,B:1,C:0});assert.equal(r.count,2);near(Math.abs(r.points[0].x),5);});

test('coordinate and vector inputs reject invalid or degenerate points',()=>{
  assert.throws(()=>coordinateGeometry({a:{x:1,y:1},b:{x:1,y:1}}),/различные точки/);
  assert.throws(()=>coordinateGeometry({a:{x:NaN,y:1},b:{x:2,y:3}}),/конечным/);
  assert.throws(()=>vectorGeometry({u:{x:0,y:0},v:{x:1,y:0}}),/больше нуля/);
  assert.throws(()=>vectorGeometry({u:{x:1,y:0},v:{x:Infinity,y:0}}),/конечным/);
});
test('polygon rejects self-intersection and zero-length edges',()=>{
  assert.throws(()=>polygon({vertices:[{x:0,y:0},{x:2,y:2},{x:0,y:2},{x:2,y:0}]}),/самопересекается/);
  assert.throws(()=>polygon({vertices:[{x:0,y:0},{x:0,y:0},{x:1,y:1}]}),/совпадать/);
});
test('cone consistency and regular pyramid derived height and volume',()=>{
  assert.throws(()=>solidGeometry('cone',{r:3,h:4,l:4}),/Образующая/);
  const p=solidGeometry('regular-pyramid',{S:12,P:12,l:3});
  near(p.height,Math.sqrt(5)); near(p.volume,4*Math.sqrt(5)); near(p.lateral,18); near(p.surface,30);
  assert.throws(()=>solidGeometry('regular-pyramid',{S:12,P:12,l:1}),/Апофема/);
});
