import test from 'node:test';
import assert from 'node:assert/strict';
import {ConstructionWorkspace} from './construction-workspace.js';

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,String(actual)+' != '+String(expected));

test('dependent midpoint and all downstream geometry recompute after a source edit',()=>{
  const w=new ConstructionWorkspace(),a=w.addPoint(0,0,0),b=w.addPoint(2,0,0);
  const mid=w.addMidpoint(a.id,b.id),line=w.addLine(a.id,b.id),onLine=w.addPointOnLine(line.id,2);
  const parallel=w.addParallelLine(mid.id,line.id),vector=w.addVector(a.id,b.id);
  w.updatePoint(b.id,{x:4,y:2,z:0});
  close(w.get(mid.id).position.x,2);close(w.get(mid.id).position.y,1);
  close(w.get(onLine.id).position.x,4/Math.sqrt(5));close(w.get(onLine.id).position.y,2/Math.sqrt(5));
  close(w.get(parallel.id).direction.x,2/Math.sqrt(5));
  close(w.get(vector.id).components.x,4);close(w.get(vector.id).components.y,2);
});

test('dependent line chains are recomputed in topological order',()=>{
  const w=new ConstructionWorkspace(),a=w.addPoint(0,0,0),b=w.addPoint(2,0,0),line=w.addLine(a.id,b.id);
  const point=w.addPoint(0,2,0),parallel=w.addParallelLine(point.id,line.id),onParallel=w.addPointOnLine(parallel.id,3);
  w.updatePoint(b.id,{x:0,y:4,z:0});
  close(w.get(parallel.id).direction.x,0);close(w.get(parallel.id).direction.y,1);
  close(w.get(onParallel.id).position.x,0);close(w.get(onParallel.id).position.y,5);
});

test('planes and projections recompute when their anchor or source point changes',()=>{
  const w=new ConstructionWorkspace(),anchor=w.addPoint(0,0,0),source=w.addPoint(1,2,5);
  const plane=w.addPlane(anchor.id,{x:0,y:0,z:1}),projection=w.addProjection(source.id,plane.id);
  close(w.get(projection.id).position.z,0);
  w.updatePoint(anchor.id,{x:0,y:0,z:2});
  close(w.get(projection.id).position.z,2);
  w.updatePoint(source.id,{x:3,y:4,z:9});
  close(w.get(projection.id).position.x,3);close(w.get(projection.id).position.y,4);
});

test('plane normal can be changed through the validated API',()=>{
  const w=new ConstructionWorkspace(),anchor=w.addPoint(0,0,0),source=w.addPoint(1,0,2);
  const plane=w.addPlane(anchor.id,{x:0,y:0,z:1}),projection=w.addProjection(source.id,plane.id);
  w.updatePlane(plane.id,{x:1,y:0,z:0});
  close(w.get(projection.id).position.x,0);
  assert.throws(()=>w.updatePlane(plane.id,{x:0,y:0,z:0}),/non-zero/i);
  close(w.get(projection.id).position.x,0);
});

test('segments, circles and perpendicular lines follow edited source points',()=>{
  const w=new ConstructionWorkspace(),a=w.addPoint(0,0,0),b=w.addPoint(2,0,0),center=w.addPoint(0,2,0);
  const segment=w.addSegment(a.id,b.id),line=w.addLine(a.id,b.id),perp=w.addPerpendicularLine(center.id,line.id),circle=w.addCircle(center.id,2);
  w.updatePoint(b.id,{x:0,y:4,z:0});
  close(w.get(segment.id).length,4);
  close(w.get(perp.id).direction.x,1);close(w.get(perp.id).direction.y,0);
  w.updatePoint(center.id,{x:3,y:3,z:1});
  assert.deepEqual(w.get(circle.id).center,{x:3,y:3,z:1});
});

test('a source edit that degenerates a dependent line is rolled back atomically',()=>{
  const w=new ConstructionWorkspace(),a=w.addPoint(0,0,0),b=w.addPoint(1,0,0),line=w.addLine(a.id,b.id);
  const before=w.serialize(),history=w.undoStack.length;
  assert.throws(()=>w.updatePoint(b.id,{x:0,y:0,z:0}),/zero-length|non-zero/i);
  assert.deepEqual(w.serialize(),before);
  assert.equal(w.undoStack.length,history);
  assert.ok(w.get(line.id));
});

test('invalid creation and edits do not add history or mutate existing state',()=>{
  const w=new ConstructionWorkspace(),a=w.addPoint(0,0,0),b=w.addPoint(1,0,0),before=w.serialize(),undoCount=w.undoStack.length;
  assert.throws(()=>w.addPoint(NaN,0,0),/finite/i);
  assert.throws(()=>w.addSegment(a.id,a.id),/positive/i);
  assert.throws(()=>w.addCircle(a.id,0),/positive/i);
  assert.throws(()=>w.addCircle(a.id,1,{x:0,y:0,z:0}),/non-zero/i);
  assert.throws(()=>w.addPlane(a.id,{x:0,y:0,z:0}),/non-zero/i);
  assert.throws(()=>w.updatePoint(b.id,{x:Infinity,y:0,z:0}),/finite/i);
  assert.equal(w.undoStack.length,undoCount);
  assert.deepEqual(w.serialize(),before);
});

test('undo and redo restore independent snapshots without reference mutation',()=>{
  const w=new ConstructionWorkspace(),a=w.addPoint(0,0,0),b=w.addPoint(2,0,0),mid=w.addMidpoint(a.id,b.id);
  const returned=w.get(mid.id);returned.position.x=999;
  w.updatePoint(b.id,{x:4,y:0,z:0});
  close(w.get(mid.id).position.x,2);
  assert.equal(w.undo(),true);close(w.get(mid.id).position.x,1);
  assert.equal(w.redo(),true);close(w.get(mid.id).position.x,2);
  assert.equal(w.canUndo,true);assert.equal(w.canRedo,false);
});

test('deleting a source cascades through every transitive dependent',()=>{
  const w=new ConstructionWorkspace(),a=w.addPoint(0,0,0),b=w.addPoint(2,0,0),mid=w.addMidpoint(a.id,b.id);
  const line=w.addLine(mid.id,b.id),onLine=w.addPointOnLine(line.id,1),vector=w.addVector(a.id,b.id);
  assert.equal(w.remove(a.id),true);
  for(const id of [a.id,mid.id,line.id,onLine.id,vector.id])assert.equal(w.get(id),null);
  assert.ok(w.get(b.id));
});

test('cyclic and missing dependencies are rejected during restore without damaging workspace',()=>{
  const w=new ConstructionWorkspace(),existing=w.addPoint(5,0,0),before=w.serialize();
  assert.throws(()=>w.restore({schemaVersion:1,nextId:3,objects:[
    {id:1,kind:'derived-point',operation:'midpoint',parents:[2,2],position:{x:0,y:0,z:0}},
    {id:2,kind:'derived-point',operation:'midpoint',parents:[1,1],position:{x:0,y:0,z:0}}
  ]}),/cyclic/i);
  assert.throws(()=>w.restore({schemaVersion:1,nextId:2,objects:[
    {id:1,kind:'derived-point',operation:'midpoint',parents:[9,9],position:{x:0,y:0,z:0}}
  ]}),/missing dependency/i);
  assert.deepEqual(w.serialize(),before);assert.ok(w.get(existing.id));
});

test('restore validates ID sequence and preserves undo/redo behavior',()=>{
  const source=new ConstructionWorkspace();source.addPoint(1,2,3);source.addPoint(4,5,6);
  const w=new ConstructionWorkspace();w.addPoint(9,9,9);
  assert.throws(()=>w.restore({...source.serialize(),nextId:1}),/nextId/i);
  assert.equal(w.restore(source.serialize()),true);
  assert.equal(w.objects.length,2);
  assert.equal(w.undo(),true);assert.equal(w.objects.length,1);
  assert.equal(w.redo(),true);assert.equal(w.objects.length,2);
});

test('remove and clear are undoable and no-op clear does not create history',()=>{
  const w=new ConstructionWorkspace(),p=w.addPoint(0,0,0);
  assert.equal(w.clear(),true);assert.equal(w.objects.length,0);
  assert.equal(w.undo(),true);assert.ok(w.get(p.id));
  const size=w.undoStack.length;assert.equal(w.clear(),true);
  assert.equal(w.clear(),false);assert.equal(w.undoStack.length,size+1);
});


test('undo and redo of cascade deletion restore the complete dependency graph',()=>{
  const w=new ConstructionWorkspace(),a=w.addPoint(0,0,0),b=w.addPoint(2,0,0),mid=w.addMidpoint(a.id,b.id);
  const line=w.addLine(mid.id,b.id),onLine=w.addPointOnLine(line.id,2);
  assert.equal(w.remove(a.id),true);
  assert.equal(w.objects.length,1);
  assert.equal(w.undo(),true);
  assert.deepEqual(w.objects.map(o=>o.id).sort((x,y)=>x-y),[a.id,b.id,mid.id,line.id,onLine.id].sort((x,y)=>x-y));
  close(w.get(onLine.id).position.x,3);
  assert.equal(w.redo(),true);
  assert.equal(w.objects.length,1);
  assert.ok(w.get(b.id));
});

test('a new edit after undo clears redo history and preserves independent snapshots',()=>{
  const w=new ConstructionWorkspace(),a=w.addPoint(0,0,0),b=w.addPoint(2,0,0);
  w.updatePoint(b.id,{x:4,y:0,z:0});
  assert.equal(w.undo(),true);
  assert.equal(w.canRedo,true);
  w.addPoint(8,0,0);
  assert.equal(w.canRedo,false);
  assert.equal(w.redo(),false);
  close(w.get(b.id).position.x,2);
});

test('failed undo or redo validation leaves current state and history stacks untouched',()=>{
  const w=new ConstructionWorkspace(),p=w.addPoint(1,2,3),before=w.serialize();
  w.undoStack.push({objects:[{id:2,kind:'derived-point',operation:'midpoint',parents:[99,99]}],nextId:3});
  const undoLength=w.undoStack.length,redoLength=w.redoStack.length;
  assert.throws(()=>w.undo(),/missing dependency/i);
  assert.deepEqual(w.serialize(),before);
  assert.equal(w.undoStack.length,undoLength);
  assert.equal(w.redoStack.length,redoLength);
  w.undoStack.pop();
  assert.equal(w.undo(),true);
  const afterUndo=w.serialize();
  w.redoStack.push({objects:[{id:2,kind:'derived-point',operation:'midpoint',parents:[99,99]}],nextId:3});
  const undoAfter=w.undoStack.length,redoAfter=w.redoStack.length;
  assert.throws(()=>w.redo(),/missing dependency/i);
  assert.deepEqual(w.serialize(),afterUndo);
  assert.equal(w.undoStack.length,undoAfter);
  assert.equal(w.redoStack.length,redoAfter);
});
