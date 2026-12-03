import test from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { distance3, norm3, planeFromEquation, projectPointToPlane, signedDistanceToPlane } from './spatial-engine.js';
import { createSolid } from './stereometry-engine.js';
import { polygon } from './geometry-engine.js';
const scalar=fc.double({min:-10000,max:10000,noNaN:true,noDefaultInfinity:true});
test('property: 3D distance is symmetric',()=>fc.assert(fc.property(scalar,scalar,scalar,scalar,scalar,scalar,(ax,ay,az,bx,by,bz)=>{
  const a={x:ax,y:ay,z:az},b={x:bx,y:by,z:bz};
  assert.equal(distance3(a,b),distance3(b,a));
})));
test('property: vector length is non-negative',()=>fc.assert(fc.property(scalar,scalar,scalar,(x,y,z)=>assert.ok(norm3({x,y,z})>=0))));
test('property: projection onto z=d lies on the plane',()=>fc.assert(fc.property(scalar,scalar,scalar,scalar,(x,y,z,d)=>{
  const plane=planeFromEquation(0,0,1,-d),projected=projectPointToPlane({x,y,z},plane);
  assert.ok(Math.abs(signedDistanceToPlane(projected,plane))<1e-8);
})));
test('property: cube volume stays positive for all positive edge lengths',()=>fc.assert(fc.property(fc.double({min:0.001,max:500,noNaN:true,noDefaultInfinity:true}),a=>{
  assert.ok(createSolid('cube',{a}).properties.volume>0);
})));
test('property: polygon area is invariant under cyclic vertex shifts',()=>fc.assert(fc.property(fc.double({min:.01,max:100,noNaN:true,noDefaultInfinity:true}),fc.double({min:.01,max:100,noNaN:true,noDefaultInfinity:true}),fc.integer({min:0,max:3}),(w,h,shift)=>{
  const points=[[0,0],[w,0],[w,h],[0,h]],rotated=points.slice(shift).concat(points.slice(0,shift));
  const area1=polygon({vertices:points}).area,area2=polygon({vertices:rotated}).area;
  assert.ok(Math.abs(area1-area2)<1e-7*Math.max(1,area1));
})));
