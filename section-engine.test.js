import test from 'node:test';
import assert from 'node:assert/strict';
import { createSolid } from './stereometry-engine.js';
import { createPlaneByEquation } from './plane-engine.js';
import { intersectPolyhedron, intersectSphere, intersectCylinder, intersectCone } from './section-engine.js';

const near = (actual, expected, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    String(actual) + ' != ' + String(expected));
const assertUnique = vertices => {
  for (let i = 0; i < vertices.length; i++) {
    for (let j = i + 1; j < vertices.length; j++) {
      const distance = Math.hypot(vertices[i].x - vertices[j].x,
        vertices[i].y - vertices[j].y, vertices[i].z - vertices[j].z);
      assert.ok(distance > 1e-7, 'section contains duplicate vertices');
    }
  }
};

test('cube: ordinary plane section is a correctly ordered square', () => {
  const cube = createSolid('cube', { a: 3 });
  const section = intersectPolyhedron(cube, createPlaneByEquation(0, 0, 1, -0.4));
  assert.equal(section.kind, 'polygon');
  assert.equal(section.relation, 'proper-section');
  assert.equal(section.vertices.length, 4);
  near(section.area, 9);
  near(section.perimeter, 12);
  assertUnique(section.vertices);
});

test('cube: plane through a vertex returns a point contact, not a fake polygon', () => {
  const cube = createSolid('cube', { a: 3 });
  const section = intersectPolyhedron(cube, createPlaneByEquation(1, 1, 1, -4.5));
  assert.equal(section.kind, 'degenerate');
  assert.equal(section.relation, 'point-contact');
  assert.equal(section.vertices.length, 1);
  near(section.area, 0);
});

test('cube: plane through an edge returns a segment contact', () => {
  const cube = createSolid('cube', { a: 3 });
  const section = intersectPolyhedron(cube, createPlaneByEquation(1, 1, 0, -3));
  assert.equal(section.kind, 'degenerate');
  assert.equal(section.relation, 'edge-contact');
  assert.equal(section.vertices.length, 2);
  near(section.perimeter, 3);
  near(section.area, 0);
});

test('cube: plane coincident with a face is reported explicitly', () => {
  const cube = createSolid('cube', { a: 3 });
  const section = intersectPolyhedron(cube, createPlaneByEquation(0, 0, 1, -1.5));
  assert.equal(section.kind, 'polygon');
  assert.equal(section.relation, 'coplanar-face');
  assert.equal(section.vertices.length, 4);
  near(section.area, 9);
});

test('tetrahedron: central plane produces a four-vertex section with reference area', () => {
  const tetrahedron = createSolid('tetrahedron', { a: 2 });
  const section = intersectPolyhedron(tetrahedron, createPlaneByEquation(0, 0, 1, 0));
  assert.equal(section.kind, 'polygon');
  assert.equal(section.vertices.length, 4);
  near(section.area, 1);
  near(section.perimeter, 4);
  assertUnique(section.vertices);
});

test('tetrahedron: plane containing an edge is classified as degenerate', () => {
  const tetrahedron = createSolid('tetrahedron', { a: 2 });
  const section = intersectPolyhedron(tetrahedron, createPlaneByEquation(2, 1, -1, -1.4142135623730951));
  assert.equal(section.kind, 'degenerate');
  assert.equal(section.relation, 'edge-contact');
  assert.equal(section.vertices.length, 2);
  near(section.area, 0);
});

test('polyhedron section rejects invalid tolerances and malformed edges', () => {
  const cube = createSolid('cube', { a: 2 });
  const plane = createPlaneByEquation(0, 0, 1, 0);
  assert.throws(() => intersectPolyhedron(cube, plane, 0), /Tolerance/);
  assert.throws(() => intersectPolyhedron({ ...cube, edges: [[0, 999]] }, plane), /edges/);
});

test('sphere sections are exact circles or empty/tangent', () => {
  const sphere = createSolid('sphere', { r: 5 });
  const cut = intersectSphere(sphere, createPlaneByEquation(0, 0, 1, -3));
  near(cut.radius, 4);
  near(cut.area, 16 * Math.PI);
  assert.equal(intersectSphere(sphere, createPlaneByEquation(0, 0, 1, -5)).kind, 'point');
  assert.equal(intersectSphere(sphere, createPlaneByEquation(0, 0, 1, -6)).kind, 'empty');
});

test('cylinder perpendicular and parallel cuts', () => {
  const cylinder = createSolid('cylinder', { r: 2, h: 5 });
  const horizontal = intersectCylinder(cylinder, createPlaneByEquation(0, 0, 1, -2));
  near(horizontal.radius, 2);
  const vertical = intersectCylinder(cylinder, createPlaneByEquation(1, 0, 0, 0));
  assert.equal(vertical.kind, 'rectangle');
  near(vertical.area, 20);
  near(vertical.perimeter, 18);
});

test('cone circular cross-section follows linearly varying radius', () => {
  const cone = createSolid('cone', { r: 2, h: 4 });
  const cut = intersectCone(cone, createPlaneByEquation(0, 0, 1, -1), 1e-8, 720);
  assert.equal(cut.kind, 'circle');
  near(cut.radius, 1.5);
  near(cut.area, Math.PI * 2.25, 2e-4);
});


test('polyhedron section tolerance and area are stable after large world translation',()=>{
  const cube=createSolid('cube',{a:3});
  const offset={x:1e9,y:-1e9,z:1e9};
  const translated={...cube,vertices:cube.vertices.map(point=>({x:point.x+offset.x,y:point.y+offset.y,z:point.z+offset.z}))};
  const section=intersectPolyhedron(translated,createPlaneByEquation(0,0,1,-(offset.z+0.4)));
  assert.equal(section.kind,'polygon');
  assert.equal(section.relation,'proper-section');
  assert.equal(section.vertices.length,4);
  near(section.area,9,1e-5);
  near(section.perimeter,12,1e-5);
  assertUnique(section.vertices);
});

test('sphere section normalizes arbitrary plane coefficient scale',()=>{
  const sphere=createSolid('sphere',{r:5});
  const section=intersectSphere(sphere,{normal:{x:0,y:0,z:2},D:-6});
  assert.equal(section.kind,'circle');
  near(section.radius,4);
  near(section.area,16*Math.PI);
});

test('curved section sampling options reject invalid counts and tolerances',()=>{
  const cylinder=createSolid('cylinder',{r:2,h:5});
  const cone=createSolid('cone',{r:2,h:5});
  const plane=createPlaneByEquation(1,1,1,0);
  assert.throws(()=>intersectCylinder(cylinder,plane,0),/Tolerance/);
  assert.throws(()=>intersectCylinder(cylinder,plane,1e-8,3),/Samples/);
  assert.throws(()=>intersectCone(cone,plane,1e-8,NaN),/Samples/);
});
