import test from 'node:test';
import assert from 'node:assert/strict';
import { getRenderModeVisibility } from './renderer-3d.js';

test('render modes expose only the expected scene layers', () => {
  assert.deepEqual(getRenderModeVisibility('solid'), {mesh:true,edges:true,vertices:false,labels:false,wireframe:false,transparent:false});
  assert.deepEqual(getRenderModeVisibility('wireframe'), {mesh:true,edges:false,vertices:false,labels:false,wireframe:true,transparent:false});
  assert.deepEqual(getRenderModeVisibility('transparent'), {mesh:true,edges:true,vertices:false,labels:false,wireframe:false,transparent:true});
  assert.deepEqual(getRenderModeVisibility('hidden-edges'), {mesh:true,edges:false,vertices:false,labels:false,wireframe:false,transparent:false});
  assert.deepEqual(getRenderModeVisibility('edges'), {mesh:false,edges:true,vertices:false,labels:false,wireframe:false,transparent:false});
  assert.deepEqual(getRenderModeVisibility('vertices'), {mesh:false,edges:false,vertices:true,labels:false,wireframe:false,transparent:false});
  assert.deepEqual(getRenderModeVisibility('labels'), {mesh:false,edges:false,vertices:false,labels:true,wireframe:false,transparent:false});
});

test('unsupported render modes are rejected', () => {
  assert.throws(() => getRenderModeVisibility('unknown'), /Unsupported render mode/);
});
