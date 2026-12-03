import test from 'node:test';
import assert from 'node:assert/strict';
import { getRenderModeVisibility, getCameraPresetOffset, getCameraFitDistance } from './renderer-3d.js';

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





test('camera presets preserve distance across front, top, side and isometric views', () => {
  for (const mode of ['front', 'back', 'top', 'side', 'isometric']) {
    const offset = getCameraPresetOffset(mode, 7.5);
    assert.equal(offset.length, 3);
    assert.ok(Math.abs(Math.hypot(...offset) - 7.5) < 1e-10, mode + ' changed orbit radius');
  }
});

test('camera fit accounts for narrow portrait viewports', () => {
  const wide = getCameraFitDistance(3, 42, 1.6);
  const square = getCameraFitDistance(3, 42, 1);
  const portrait = getCameraFitDistance(3, 42, 0.55);
  assert.ok(Math.abs(wide - square) < 1e-10, 'wide view should remain limited by vertical FOV');
  assert.ok(portrait > square);
  assert.throws(() => getCameraFitDistance(1, 42, 0), /Invalid camera fit/);
});

test('camera preset falls back to isometric for unknown preset names', () => {
  assert.deepEqual(getCameraPresetOffset('unknown', 4), getCameraPresetOffset('isometric', 4));
});
