import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateVectorMetrics } from './spatial-tools-ui.js';

test('vector UI metrics expose every requested operation for ordinary vectors', () => {
  const result = calculateVectorMetrics({x:1,y:2,z:3},{x:2,y:1,z:0});
  assert.equal(result.lengthA, Math.sqrt(14));
  assert.equal(result.lengthB, Math.sqrt(5));
  assert.deepEqual(result.sum,{x:3,y:3,z:3});
  assert.deepEqual(result.difference,{x:-1,y:1,z:3});
  assert.equal(result.dot,4);
  assert.deepEqual(result.cross,{x:-3,y:6,z:-3});
  assert.ok(Math.abs(result.angle - Math.acos(4/Math.sqrt(70))) < 1e-12);
  assert.equal(result.parallel,false);
  assert.equal(result.perpendicular,false);
});

test('zero vector does not suppress valid sum, difference and products', () => {
  const result = calculateVectorMetrics({x:0,y:0,z:0},{x:1,y:2,z:3});
  assert.equal(result.angle,null);
  assert.deepEqual(result.sum,{x:1,y:2,z:3});
  assert.deepEqual(result.difference,{x:-1,y:-2,z:-3});
  assert.equal(result.dot,0);
  assert.deepEqual(result.cross,{x:0,y:0,z:0});
  assert.equal(result.parallel,false);
  assert.equal(result.perpendicular,false);
});
