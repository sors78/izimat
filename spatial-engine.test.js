import test from 'node:test';
import assert from 'node:assert/strict';
import {add3,cross3,dot3,norm3,distance3,planeFromEquation,planeFromPoints,classifyPointPlane,projectPointToPlane,reflectPointAcrossPlane,lineFromPoints,lineRelation,linePlaneIntersection,planePlaneIntersection,threePlaneIntersection,distanceParallelPlanes,transformPoint3,vectorsParallel3,vectorsPerpendicular3,areCollinear3,areCoplanar3,orientedVolume6,signedTetrahedronVolume,pointOnLine3,pointOnPlane3,angleBetweenLines3,angleBetweenPlanes3,planesParallel3,planesPerpendicular3,distanceBetweenLines3,solveThreePlaneSystem,divideSegment3} from './spatial-engine.js';
const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<=t, String(a)+' != '+String(b));
test('vector operations and metric identities',()=>{const u={x:1,y:0,z:0},v={x:0,y:1,z:0};assert.deepEqual(cross3(u,v),{x:0,y:0,z:1});assert.equal(dot3(u,v),0);near(norm3(add3(u,v)),Math.sqrt(2));near(distance3(u,v),Math.sqrt(2));});
test('plane construction, classification, projection and reflection',()=>{const p=planeFromPoints({x:0,y:0,z:2},{x:1,y:0,z:2},{x:0,y:1,z:2});assert.equal(classifyPointPlane({x:1,y:1,z:2},p).relation,'on-plane');near(projectPointToPlane({x:2,y:3,z:8},p).z,2);near(reflectPointAcrossPlane({x:2,y:3,z:8},p).z,-4);});
test('plane equation scale normalization and parallel orientation',()=>{const p=planeFromEquation(2,0,0,-2),q=planeFromEquation(-1,0,0,1);assert.equal(planePlaneIntersection(p,q).relation,'coincident');const r=planeFromEquation(1,0,0,-4);assert.equal(planePlaneIntersection(p,r).relation,'parallel');near(distanceParallelPlanes(p,r),3);});
test('line relations distinguish intersection, parallelism and skew lines',()=>{const x=lineFromPoints({x:0,y:0,z:0},{x:1,y:0,z:0}),y=lineFromPoints({x:0,y:-1,z:0},{x:0,y:1,z:0}),z=lineFromPoints({x:0,y:0,z:1},{x:1,y:0,z:1});assert.equal(lineRelation(x,y).relation,'intersecting');assert.equal(lineRelation(x,z).relation,'parallel');const skew=lineFromPoints({x:0,y:1,z:1},{x:0,y:2,z:1});assert.equal(lineRelation(x,skew).relation,'skew');near(lineRelation(x,skew).distance,1);});
test('line-plane and three-plane intersections',()=>{const x=planeFromEquation(1,0,0,-1),y=planeFromEquation(0,1,0,-2),z=planeFromEquation(0,0,1,-3);const hit=threePlaneIntersection(x,y,z);assert.equal(hit.relation,'unique');near(hit.point.x,1);near(hit.point.y,2);near(hit.point.z,3);const l=lineFromPoints({x:0,y:2,z:3},{x:2,y:2,z:3});const result=linePlaneIntersection(l,x);assert.equal(result.relation,'intersecting');near(result.point.x,1);});
test('matrix transform via gl-matrix',()=>{const m=[2,0,0,0,0,2,0,0,0,0,2,0,3,4,5,1];const p=transformPoint3({x:1,y:1,z:1},m);assert.deepEqual(p,{x:5,y:6,z:7});});

test('vector relations, collinearity, coplanarity and oriented volume', () => {
  const x = {x:1,y:0,z:0}, y = {x:0,y:1,z:0}, z = {x:0,y:0,z:1};
  assert.equal(vectorsParallel3(x,{x:2,y:0,z:0}),true);
  assert.equal(vectorsPerpendicular3(x,y),true);
  assert.equal(vectorsPerpendicular3({x:0,y:0,z:0},y),false);
  assert.equal(areCollinear3({x:0,y:0,z:0},{x:1,y:1,z:1},{x:2,y:2,z:2}),true);
  assert.equal(areCollinear3({x:0,y:0,z:0},x,y),false);
  assert.equal(areCoplanar3({x:0,y:0,z:0},x,y,{x:2,y:3,z:0}),true);
  assert.equal(areCoplanar3({x:0,y:0,z:0},x,y,z),false);
  near(orientedVolume6(x,y,z),1);
  near(signedTetrahedronVolume({x:0,y:0,z:0},x,y,z),1/6);
});
test('line membership, acute angle and shortest distance', () => {
  const x = lineFromPoints({x:0,y:0,z:0},{x:2,y:0,z:0});
  const y = lineFromPoints({x:0,y:1,z:1},{x:0,y:2,z:1});
  assert.equal(pointOnLine3({x:4,y:0,z:0},x),true);
  assert.equal(pointOnLine3({x:4,y:0.01,z:0},x),false);
  near(angleBetweenLines3(x,y),Math.PI/2);
  near(distanceBetweenLines3(x,y),1);
});
test('plane membership, angles and relations', () => {
  const xy = planeFromEquation(0,0,2,-4);
  const xz = planeFromEquation(0,2,0,0);
  const parallel = planeFromEquation(0,0,-1,3);
  assert.equal(pointOnPlane3({x:10,y:-2,z:2},xy),true);
  assert.equal(pointOnPlane3({x:0,y:0,z:3},xy),false);
  near(angleBetweenPlanes3(xy,xz),Math.PI/2);
  assert.equal(planesParallel3(xy,parallel),true);
  assert.equal(planesPerpendicular3(xy,xz),true);
});
test('three-plane system distinguishes unique, multiple and inconsistent solutions', () => {
  const px = planeFromEquation(1,0,0,-1);
  const py = planeFromEquation(0,1,0,-2);
  const pz = planeFromEquation(0,0,1,-3);
  const unique = solveThreePlaneSystem(px,py,pz);
  assert.equal(unique.relation,'unique');
  near(unique.point.x,1); near(unique.point.y,2); near(unique.point.z,3);
  const line = solveThreePlaneSystem(px,py,planeFromEquation(1,1,0,-3));
  assert.equal(line.relation,'multiple'); assert.equal(line.dimension,1);
  const none = solveThreePlaneSystem(px,planeFromEquation(1,0,0,-2),pz);
  assert.equal(none.relation,'none');
});
test('segment division ratio and degenerate input checks', () => {
  assert.deepEqual(divideSegment3({x:0,y:0,z:0},{x:4,y:2,z:0},1),{x:2,y:1,z:0});
  assert.deepEqual(divideSegment3({x:0,y:0,z:0},{x:4,y:0,z:0},3),{x:3,y:0,z:0});
  assert.throws(()=>divideSegment3({x:0,y:0,z:0},{x:1,y:0,z:0},-1),RangeError);
});
