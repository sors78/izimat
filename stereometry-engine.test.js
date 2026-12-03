import test from 'node:test';
import assert from 'node:assert/strict';
import {createSolid,createCustomPrism,createCustomPyramid,SOLID_CATALOG} from './stereometry-engine.js';
const near=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<=t*Math.max(1,Math.abs(b)),String(a)+' != '+String(b));
test('cube and cuboid topology and properties',()=>{const c=createSolid('cube',{a:3});assert.equal(c.type,'cube');assert.equal(c.vertices.length,8);assert.equal(c.edges.length,12);assert.equal(c.faces.length,6);near(c.properties.volume,27);near(c.properties.surface,54);const b=createSolid('cuboid',{a:2,b:3,c:4});assert.equal(b.type,'cuboid');near(b.properties.volume,24);near(b.properties.surface,52);});
test('regular prisms and pyramids have correct volume and topology',()=>{const p=createSolid('prism-hexagon',{a:2,h:4});const area=6*4/(4*Math.tan(Math.PI/6));near(p.properties.volume,area*4);assert.equal(p.faces.length,8);const q=createSolid('pyramid-square',{a:2,h:3});near(q.properties.volume,4);assert.equal(q.vertices.length,5);assert.equal(q.faces.length,5);});
test('regular tetrahedron, octahedron, icosahedron and dodecahedron',()=>{for(const entry of [['tetrahedron',4,6,4],['octahedron',6,12,8],['icosahedron',12,30,20],['dodecahedron',20,30,12]]){const m=createSolid(entry[0],{a:1});assert.equal(m.vertices.length,entry[1],entry[0]+' vertices');assert.equal(m.edges.length,entry[2],entry[0]+' edges');assert.equal(m.faces.length,entry[3],entry[0]+' faces');assert.ok(m.properties.volume>0,entry[0]+' volume');}});
test('oblique prism uses perpendicular height',()=>{const base=[{x:-1,y:-1,z:0},{x:1,y:-1,z:0},{x:1,y:1,z:0},{x:-1,y:1,z:0}],m=createCustomPrism(base,{x:1,y:0,z:3});near(m.properties.height,3);near(m.properties.volume,12);near(m.properties.lateral,12+4*Math.sqrt(10));});
test('pyramid volume is based on perpendicular height',()=>{const base=[{x:-1,y:-1,z:0},{x:1,y:-1,z:0},{x:1,y:1,z:0},{x:-1,y:1,z:0}],m=createCustomPyramid(base,{x:0,y:0,z:3});near(m.properties.volume,4);});
test('cylinder, cone, truncated cone and sphere analytic metrics',()=>{near(createSolid('cylinder',{r:2,h:5}).properties.volume,20*Math.PI);near(createSolid('cylinder',{r:2,h:5}).properties.lateral,20*Math.PI);near(createSolid('cone',{r:3,h:4}).properties.volume,12*Math.PI);near(createSolid('cone',{r:3,h:4}).properties.lateral,15*Math.PI);near(createSolid('sphere',{r:3}).properties.surface,36*Math.PI);assert.equal(SOLID_CATALOG.length,21);});

test('arbitrary custom prism and pyramid are built from validated base vertices',()=>{const base=[{x:-1,y:-1,z:0},{x:1,y:-1,z:0},{x:1,y:1,z:0},{x:-1,y:1,z:0}],prism=createSolid('custom-prism',{base,translation:{x:.5,y:0,z:3}}),pyramid=createSolid('custom-pyramid',{base,apex:{x:0,y:0,z:3}});near(prism.properties.volume,12);near(pyramid.properties.volume,4);assert.throws(()=>createSolid('custom-prism',{base,translation:{x:1,y:0,z:0}}),/parallel to its base/);});


test('regular pyramid circumsphere uses the exact circumcenter position',()=>{
  const m=createSolid('pyramid-square',{a:2,h:6});
  // For a square base, R_base^2=2 and h=6. The circumcenter is
  // 17/6 from the base plane, giving R_circ=19/6 (not hypot(sqrt(2), 3)).
  near(m.properties.circumradius,19/6);
  near(m.properties.spaceDiagonal,Math.sqrt(38));
  const triangle=createSolid('pyramid-triangle',{a:2,h:4});
  const baseRadius=2/Math.sqrt(3);
  near(triangle.properties.circumradius,Math.hypot(baseRadius,2-baseRadius*baseRadius/8));
});

test('invalid solid parameters are rejected instead of leaking NaN or Infinity',()=>{
  assert.throws(()=>createSolid('truncated-cone',{r:2,topRadius:NaN,h:3}),/Top radius/);
  assert.throws(()=>createSolid('oblique-cylinder',{r:2,shift:{x:NaN,y:0,z:3}}),/finite/);
  assert.throws(()=>createSolid('oblique-cylinder',{r:2,shift:{x:1,y:0,z:0}}),/separate its parallel bases/);
  assert.throws(()=>createSolid('pyramid-frustum',{n:2,a:3,b:1,h:4}),/side count/);
});

test('custom solids reject degenerate and self-intersecting base polygons',()=>{
  const collinear=[{x:0,y:0,z:0},{x:1,y:0,z:0},{x:2,y:0,z:0},{x:3,y:0,z:0}];
  const bowTie=[{x:0,y:0,z:0},{x:2,y:2,z:0},{x:0,y:2,z:0},{x:2,y:0,z:0}];
  assert.throws(()=>createCustomPrism(collinear,{x:0,y:0,z:2}),/non-zero area/);
  assert.throws(()=>createCustomPyramid(collinear,{x:0,y:0,z:2}),/non-zero area/);
  assert.throws(()=>createCustomPrism(bowTie,{x:0,y:0,z:2}),/self-intersect/);
});

test('Platonic solid surface and volume match independent closed-form values',()=>{
  const root=Math.sqrt;
  const expected={
    tetrahedron:{surface:root(3),volume:root(2)/12},
    octahedron:{surface:2*root(3),volume:root(2)/3},
    icosahedron:{surface:5*root(3),volume:5*(3+root(5))/12},
    dodecahedron:{surface:3*root(25+10*root(5)),volume:(15+7*root(5))/4}
  };
  for(const [type,values] of Object.entries(expected)){
    const model=createSolid(type,{a:1});
    near(model.properties.surface,values.surface,1e-6);
    near(model.properties.volume,values.volume,1e-6);
  }
});


test('regular polyhedra have equal edge lengths matching the input edge',()=>{
  for(const type of ['tetrahedron','octahedron','icosahedron','dodecahedron']){
    const model=createSolid(type,{a:2.5});
    assert.ok(model.properties.edgeLengths.length>0,type+' edges');
    for(const length of model.properties.edgeLengths)near(length,2.5,1e-6);
  }
});

test('invalid dimensions are rejected across the supported solid families',()=>{
  for(const [type,params] of [
    ['cube',{a:0}],['cuboid',{a:-1,b:2,c:3}],['prism',{n:3.5,a:1,h:2}],
    ['pyramid',{n:5,a:1,h:NaN}],['pyramid-frustum',{n:4,a:2,b:1,h:0}],
    ['cylinder',{r:Infinity,h:2}],['cone',{r:-1,h:2}],
    ['truncated-cone',{r:2,topRadius:2,h:3}],['sphere',{r:NaN}]
  ]) assert.throws(()=>createSolid(type,params),undefined,type);
});

test('regular pyramid formula contracts remain finite for short and tall pyramids',()=>{
  for(const h of [0.25,1,10,100]){
    const model=createSolid('pyramid-square',{a:2,h});
    assert.ok(Number.isFinite(model.properties.circumradius));
    assert.ok(model.properties.circumradius>0);
    near(model.properties.volume,4*h/3);
  }
});


test('oblique cylinder insphere accounts for the slanted side wall and has no circumsphere metric',()=>{
  const r=2,shift={x:3,y:0,z:4},axisLength=5;
  const model=createSolid('oblique-cylinder',{r,h:4,shift});
  near(model.properties.inradius,Math.min(2,2*4/5));
  assert.equal(Object.hasOwn(model.properties,'circumradius'),false);
  const right=createSolid('cylinder',{r,h:4});
  near(right.properties.inradius,2);
  near(right.properties.circumradius,Math.sqrt(8));
});

test('custom prism and pyramid validation scales with model dimensions',()=>{
  for(const side of [1e-6,1,1e6]){
    const base=[{x:0,y:0,z:0},{x:side,y:0,z:0},{x:side,y:side,z:0},{x:0,y:side,z:0}];
    const prism=createCustomPrism(base,{x:0,y:0,z:side});
    const pyramid=createCustomPyramid(base,{x:side/2,y:side/2,z:side});
    const expectedPrism=side**3,expectedPyramid=side**3/3;
    assert.ok(Math.abs(prism.properties.volume/expectedPrism-1)<1e-8);
    assert.ok(Math.abs(pyramid.properties.volume/expectedPyramid-1)<1e-8);
  }
  assert.throws(()=>createCustomPrism([{x:0,y:0,z:0},{x:1,y:0,z:0},{x:2,y:0,z:0}],{x:0,y:0,z:1}),/non-zero area/);
});
