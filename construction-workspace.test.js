import test from 'node:test';
import assert from 'node:assert/strict';
import {ConstructionWorkspace} from './construction-workspace.js';
test('dependent midpoint recomputes when a source point changes',()=>{const w=new ConstructionWorkspace(),a=w.addPoint(0,0,0),b=w.addPoint(2,0,0),m=w.addMidpoint(a.id,b.id);w.updatePoint(b.id,{x:4,y:2,z:0});const moved=w.get(m.id);assert.equal(moved.position.x,2);assert.equal(moved.position.y,1);});
test('undo, redo and dependency-aware deletion',()=>{const w=new ConstructionWorkspace(),a=w.addPoint(0,0,0),b=w.addPoint(1,0,0),seg=w.addSegment(a.id,b.id);w.undo();assert.equal(w.objects.some(o=>o.id===seg.id),false);w.redo();assert.equal(w.objects.some(o=>o.id===seg.id),true);w.remove(a.id);assert.equal(w.objects.some(o=>o.id===seg.id),false);});
