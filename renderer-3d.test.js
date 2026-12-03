import test from 'node:test';
import assert from 'node:assert/strict';
import { Geometry3DRenderer, getRenderModeVisibility, getCameraPresetOffset, getCameraFitDistance } from './renderer-3d.js';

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


test('PNG export captures a non-empty image and restores renderer pixel ratio', async () => {
  let pixelRatio=1, renderCount=0, sizeCalls=0;
  const canvas={isConnected:true,width:640,height:440,toBlob(callback,type){assert.equal(type,'image/png');callback(new Blob(['png'],{type:'image/png'}));}};
  const renderer={domElement:canvas,getContext:()=>({isContextLost:()=>false}),getPixelRatio:()=>pixelRatio,setPixelRatio:value=>{pixelRatio=value;},setSize:()=>{sizeCalls++;}};
  const instance={disposed:false,renderer,host:{clientWidth:320,clientHeight:220},render(){renderCount++;}};
  const blob=await Geometry3DRenderer.prototype.exportPNG.call(instance,{scale:2});
  assert.equal(blob.type,'image/png');
  assert.equal(blob.size,3);
  assert.equal(pixelRatio,1);
  assert.equal(sizeCalls,2);
  assert.equal(renderCount,2);
});

test('PNG export rejects missing canvas support and invalid scale', async () => {
  const renderer={domElement:{isConnected:true},getContext:()=>({isContextLost:()=>false}),getPixelRatio:()=>1};
  const instance={disposed:false,renderer,host:{clientWidth:10,clientHeight:10}};
  await assert.rejects(Geometry3DRenderer.prototype.exportPNG.call(instance),/не поддерживает экспорт canvas/);
  renderer.domElement.toBlob=()=>{};
  await assert.rejects(Geometry3DRenderer.prototype.exportPNG.call(instance,{scale:NaN}),/положительным числом/);
});

test('WebGL context loss disables interaction and restoration safely re-enables it', () => {
  const calls = [];
  const instance = {
    disposed: false,
    contextLost: false,
    controls: { enabled: true },
    transform: { enabled: true },
    onError: error => calls.push(['error', error.message]),
    onRestore: () => calls.push(['restore']),
    resize: () => calls.push(['resize'])
  };
  let prevented = false;
  Geometry3DRenderer.prototype._handleContextLost.call(instance, { preventDefault(){ prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(instance.contextLost, true);
  assert.equal(instance.controls.enabled, false);
  assert.equal(instance.transform.enabled, false);
  assert.equal(calls.length, 1);

  Geometry3DRenderer.prototype._handleContextRestored.call(instance);
  assert.equal(instance.contextLost, false);
  assert.equal(instance.controls.enabled, true);
  assert.equal(instance.transform.enabled, true);
  assert.deepEqual(calls.slice(1), [['resize'], ['restore']]);
});

test('WebGL restoration does not revive a disposed renderer', () => {
  const calls = [];
  const instance = {
    disposed: true,
    contextLost: true,
    controls: { enabled: false },
    transform: { enabled: false },
    resize: () => calls.push('resize'),
    onRestore: () => calls.push('restore')
  };
  Geometry3DRenderer.prototype._handleContextRestored.call(instance);
  assert.equal(instance.contextLost, true);
  assert.equal(instance.controls.enabled, false);
  assert.equal(instance.transform.enabled, false);
  assert.deepEqual(calls, []);
});
