/* IZIMAT 3.0 PRO — dependency-aware geometry construction workspace. */
import { add3,sub3,scale3,midpoint3,norm3,normalize3,cross3,dot3,planeFromPointNormal,projectPointToPlane } from './spatial-engine.js';
const clone=value=>structuredClone(value);
export class ConstructionWorkspace {
  constructor(){this.objects=[];this.undoStack=[];this.redoStack=[];this.nextId=1;}
  _checkpoint(){this.undoStack.push(clone({objects:this.objects,nextId:this.nextId}));if(this.undoStack.length>100)this.undoStack.shift();this.redoStack=[];}
  _add(object){this._checkpoint();const item={id:this.nextId++,...object};this.objects.push(item);return clone(item);}
  get(id){const item=this.objects.find(o=>o.id===id);return item?clone(item):null;}
  addPoint(x,y,z){[x,y,z].forEach((v)=>{if(!Number.isFinite(v))throw new TypeError('Point coordinates must be finite');});return this._add({kind:'point',position:{x,y,z}});}
  addSegment(a,b){const A=this.get(a),B=this.get(b);if(!['point','derived-point'].includes(A?.kind)||!['point','derived-point'].includes(B?.kind))throw new Error('Segment endpoints must be points');if(norm3(sub3(A.position,B.position))<1e-10)throw new Error('Segment length must be positive');return this._add({kind:'segment',parents:[a,b],length:norm3(sub3(A.position,B.position))});}
  addLine(a,b){const A=this.get(a),B=this.get(b);if(A?.kind!=='point'&&A?.kind!=='derived-point'||B?.kind!=='point'&&B?.kind!=='derived-point')throw new Error('Line points must exist');const direction=sub3(B.position,A.position);if(norm3(direction)<1e-10)throw new Error('Line points must be distinct');return this._add({kind:'line',parents:[a,b],point:A.position,direction:normalize3(direction)});}
  addPointOnLine(lineId,t){const line=this.get(lineId);if(!line||!['line','derived-line'].includes(line.kind))throw new Error('Select a line');if(!Number.isFinite(t))throw new TypeError('Parameter must be finite');return this._add({kind:'derived-point',operation:'line-point',parents:[lineId],parameter:t,position:add3(line.point,scale3(line.direction,t))});}
  addParallelLine(pointId,lineId){const point=this.get(pointId),line=this.get(lineId);if(!point||!['point','derived-point'].includes(point.kind)||!line||!['line','derived-line'].includes(line.kind))throw new Error('Parallel construction requires a point and a line');return this._add({kind:'derived-line',operation:'parallel',parents:[pointId,lineId],point:point.position,direction:line.direction});}
  addPerpendicularLine(pointId,lineId,normalHint={x:0,y:0,z:1}){const point=this.get(pointId),line=this.get(lineId);if(!point||!['point','derived-point'].includes(point.kind)||!line||!['line','derived-line'].includes(line.kind))throw new Error('Perpendicular construction requires a point and a line');let direction=cross3(line.direction,normalHint);if(norm3(direction)<1e-10)direction=cross3(line.direction,{x:0,y:1,z:0});return this._add({kind:'derived-line',operation:'perpendicular',parents:[pointId,lineId],normalHint:{...normalHint},point:point.position,direction:normalize3(direction)});}
  addCircle(centerId,radius,normal={x:0,y:0,z:1}){const center=this.get(centerId);if(!center||!['point','derived-point'].includes(center.kind))throw new Error('Circle center must be a point');if(!Number.isFinite(radius)||radius<=0)throw new RangeError('Circle radius must be positive');return this._add({kind:'circle',parents:[centerId],center:center.position,radius,normal:normalize3(normal)});}
  addVector(a,b){const A=this.get(a),B=this.get(b);if(!['point','derived-point'].includes(A?.kind)||!['point','derived-point'].includes(B?.kind))throw new Error('Vector endpoints must exist');return this._add({kind:'vector',parents:[a,b],origin:A.position,components:sub3(B.position,A.position)});}
  addMidpoint(a,b){const A=this.get(a),B=this.get(b);if(!['point','derived-point'].includes(A?.kind)||!['point','derived-point'].includes(B?.kind))throw new Error('Midpoint parents must be points');return this._add({kind:'derived-point',operation:'midpoint',parents:[a,b],position:midpoint3(A.position,B.position)});}
  addPlane(pointId,normal){const p=this.get(pointId);if(p?.kind!=='point'&&p?.kind!=='derived-point')throw new Error('Plane anchor must be a point');return this._add({kind:'plane',parents:[pointId],normal:{...normal},plane:planeFromPointNormal(p.position,normal)});}
  addProjection(pointId,planeId){const p=this.get(pointId),pl=this.get(planeId);if(!['point','derived-point'].includes(p?.kind)||pl?.kind!=='plane')throw new Error('Projection requires a point and a plane');return this._add({kind:'derived-point',operation:'projection',parents:[pointId,planeId],position:projectPointToPlane(p.position,pl.plane)});}
  updatePoint(id,position){const p=this.objects.find(o=>o.id===id);if(!p||p.kind!=='point')throw new Error('Only source points can be edited');this._checkpoint();const next={x:Number(position.x),y:Number(position.y),z:Number(position.z)};if(![next.x,next.y,next.z].every(Number.isFinite))throw new TypeError('Point coordinates must be finite');p.position=next;this.recompute();return this.get(id);}
  recompute(){
    for(const obj of this.objects){if(obj.kind!=='derived-point')continue;const parents=obj.parents.map(id=>this.objects.find(o=>o.id===id));
      if(obj.operation==='midpoint'&&parents.every(p=>p&&['point','derived-point'].includes(p.kind)))obj.position=midpoint3(parents[0].position,parents[1].position);
      if(obj.operation==='projection'&&(parents[0]?.kind==='point'||parents[0]?.kind==='derived-point')&&parents[1]?.kind==='plane')obj.position=projectPointToPlane(parents[0].position,parents[1].plane);
      if(obj.operation==='line-point'&&['line','derived-line'].includes(parents[0]?.kind))obj.position=add3(parents[0].point,scale3(parents[0].direction,obj.parameter));
    }
    for(const obj of this.objects){if(obj.kind==='segment'){const a=this.objects.find(p=>p.id===obj.parents[0]),b=this.objects.find(p=>p.id===obj.parents[1]);obj.length=norm3(sub3(a.position,b.position));}
      if(obj.kind==='line'){const a=this.objects.find(p=>p.id===obj.parents[0]),b=this.objects.find(p=>p.id===obj.parents[1]);obj.point=a.position;obj.direction=normalize3(sub3(b.position,a.position));}
      if(obj.kind==='vector'){const a=this.objects.find(p=>p.id===obj.parents[0]),b=this.objects.find(p=>p.id===obj.parents[1]);obj.origin=a.position;obj.components=sub3(b.position,a.position);}
      if(obj.kind==='plane'){const a=this.objects.find(p=>p.id===obj.parents[0]);obj.plane=planeFromPointNormal(a.position,obj.normal);}
      if(obj.kind==='derived-line'){const p=this.objects.find(o=>o.id===obj.parents[0]),line=this.objects.find(o=>o.id===obj.parents[1]);obj.point=p.position;let direction=line.direction;if(obj.operation==='perpendicular'){direction=cross3(line.direction,obj.normalHint);if(norm3(direction)<1e-10)direction=cross3(line.direction,{x:0,y:1,z:0});}obj.direction=normalize3(direction);}
      if(obj.kind==='circle'){const center=this.objects.find(o=>o.id===obj.parents[0]);obj.center=center.position;}
    }
  }
  remove(id){if(!this.objects.some(o=>o.id===id))return false;this._checkpoint();const remove=new Set([id]);let changed=true;while(changed){changed=false;for(const o of this.objects)if(o.parents?.some(p=>remove.has(p))&&!remove.has(o.id)){remove.add(o.id);changed=true;}}this.objects=this.objects.filter(o=>!remove.has(o.id));return true;}
  undo(){if(!this.undoStack.length)return false;this.redoStack.push(clone({objects:this.objects,nextId:this.nextId}));const s=this.undoStack.pop();this.objects=s.objects;this.nextId=s.nextId;return true;}
  redo(){if(!this.redoStack.length)return false;this.undoStack.push(clone({objects:this.objects,nextId:this.nextId}));const s=this.redoStack.pop();this.objects=s.objects;this.nextId=s.nextId;return true;}
  clear(){this._checkpoint();this.objects=[];this.nextId=1;}
  serialize(){return {schemaVersion:1,nextId:this.nextId,objects:clone(this.objects)};}
  restore(state){if(state?.schemaVersion!==1||!Array.isArray(state.objects))throw new Error('Unsupported workspace data');this._checkpoint();this.objects=clone(state.objects);this.nextId=state.nextId||1;this.recompute();}
}
