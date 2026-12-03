/* IZIMAT 3.0 PRO — validated dependency-aware geometry construction workspace. */
import { add3,sub3,scale3,midpoint3,norm3,normalize3,cross3,planeFromPointNormal,projectPointToPlane } from './spatial-engine.js';

const clone=value=>structuredClone(value);
const EPS=1e-10;
const pointKinds=new Set(['point','derived-point']);
const lineKinds=new Set(['line','derived-line']);
const finiteVector=(value,name='Vector')=>{
  if(!value||typeof value!=='object'||!['x','y','z'].every(k=>Number.isFinite(value[k])))throw new TypeError(name+' coordinates must be finite');
  return {x:value.x,y:value.y,z:value.z};
};
const unitVector=(value,name='Direction')=>{
  const v=finiteVector(value,name),length=norm3(v);
  if(!Number.isFinite(length)||length<EPS)throw new RangeError(name+' must have a non-zero length');
  return scale3(v,1/length);
};
const perpendicular=(direction,hint)=>{
  let result=cross3(direction,hint);
  if(norm3(result)<EPS){
    const axes=[{x:1,y:0,z:0},{x:0,y:1,z:0},{x:0,y:0,z:1}];
    axes.sort((a,b)=>Math.abs(direction.x*a.x+direction.y*a.y+direction.z*a.z)-Math.abs(direction.x*b.x+direction.y*b.y+direction.z*b.z));
    result=cross3(direction,axes[0]);
  }
  return unitVector(result,'Perpendicular direction');
};

export class ConstructionWorkspace {
  constructor(){this.objects=[];this.undoStack=[];this.redoStack=[];this.nextId=1;}
  get canUndo(){return this.undoStack.length>0;}
  get canRedo(){return this.redoStack.length>0;}
  _snapshot(){return clone({objects:this.objects,nextId:this.nextId});}
  _commit(change){
    const before=this._snapshot();
    try{
      const result=change();
      this.recompute();
      this.undoStack.push(before);
      if(this.undoStack.length>100)this.undoStack.shift();
      this.redoStack=[];
      return result==null?result:clone(result);
    }catch(error){
      this.objects=before.objects;
      this.nextId=before.nextId;
      throw error;
    }
  }
  _add(object){
    return this._commit(()=>{
      const item={id:this.nextId++,...clone(object)};
      this.objects.push(item);
      return item;
    });
  }
  get(id){const item=this.objects.find(o=>o.id===id);return item?clone(item):null;}
  addPoint(x,y,z){
    const position=finiteVector({x,y,z},'Point');
    return this._add({kind:'point',position});
  }
  addSegment(a,b){
    const A=this.get(a),B=this.get(b);
    if(!pointKinds.has(A?.kind)||!pointKinds.has(B?.kind))throw new Error('Segment endpoints must be existing points');
    if(norm3(sub3(A.position,B.position))<EPS)throw new Error('Segment length must be positive');
    return this._add({kind:'segment',parents:[a,b],length:norm3(sub3(A.position,B.position))});
  }
  addLine(a,b){
    const A=this.get(a),B=this.get(b);
    if(!pointKinds.has(A?.kind)||!pointKinds.has(B?.kind))throw new Error('Line points must be existing points');
    const direction=sub3(B.position,A.position);
    if(norm3(direction)<EPS)throw new Error('Line points must be distinct');
    return this._add({kind:'line',parents:[a,b],point:A.position,direction:unitVector(direction)});
  }
  addPointOnLine(lineId,t){
    const line=this.get(lineId);
    if(!lineKinds.has(line?.kind))throw new Error('Select an existing line');
    if(!Number.isFinite(t))throw new TypeError('Line parameter must be finite');
    return this._add({kind:'derived-point',operation:'line-point',parents:[lineId],parameter:t,position:add3(line.point,scale3(line.direction,t))});
  }
  addParallelLine(pointId,lineId){
    const point=this.get(pointId),line=this.get(lineId);
    if(!pointKinds.has(point?.kind)||!lineKinds.has(line?.kind))throw new Error('Parallel construction requires an existing point and line');
    return this._add({kind:'derived-line',operation:'parallel',parents:[pointId,lineId],point:point.position,direction:unitVector(line.direction)});
  }
  addPerpendicularLine(pointId,lineId,normalHint={x:0,y:0,z:1}){
    const point=this.get(pointId),line=this.get(lineId),hint=unitVector(normalHint,'Normal hint');
    if(!pointKinds.has(point?.kind)||!lineKinds.has(line?.kind))throw new Error('Perpendicular construction requires an existing point and line');
    return this._add({kind:'derived-line',operation:'perpendicular',parents:[pointId,lineId],normalHint:hint,point:point.position,direction:perpendicular(line.direction,hint)});
  }
  addCircle(centerId,radius,normal={x:0,y:0,z:1}){
    const center=this.get(centerId),axis=unitVector(normal,'Circle normal');
    if(!pointKinds.has(center?.kind))throw new Error('Circle center must be an existing point');
    if(!Number.isFinite(radius)||radius<=0)throw new RangeError('Circle radius must be finite and positive');
    return this._add({kind:'circle',parents:[centerId],center:center.position,radius,normal:axis});
  }
  addVector(a,b){
    const A=this.get(a),B=this.get(b);
    if(!pointKinds.has(A?.kind)||!pointKinds.has(B?.kind))throw new Error('Vector endpoints must be existing points');
    return this._add({kind:'vector',parents:[a,b],origin:A.position,components:sub3(B.position,A.position)});
  }
  addMidpoint(a,b){
    const A=this.get(a),B=this.get(b);
    if(!pointKinds.has(A?.kind)||!pointKinds.has(B?.kind))throw new Error('Midpoint parents must be existing points');
    return this._add({kind:'derived-point',operation:'midpoint',parents:[a,b],position:midpoint3(A.position,B.position)});
  }
  addPlane(pointId,normal){
    const p=this.get(pointId),axis=unitVector(normal,'Plane normal');
    if(!pointKinds.has(p?.kind))throw new Error('Plane anchor must be an existing point');
    return this._add({kind:'plane',parents:[pointId],normal:axis,plane:planeFromPointNormal(p.position,axis)});
  }
  addProjection(pointId,planeId){
    const p=this.get(pointId),pl=this.get(planeId);
    if(!pointKinds.has(p?.kind)||pl?.kind!=='plane')throw new Error('Projection requires an existing point and plane');
    return this._add({kind:'derived-point',operation:'projection',parents:[pointId,planeId],position:projectPointToPlane(p.position,pl.plane)});
  }
  updatePoint(id,position){
    const next=finiteVector(position,'Point');
    const p=this.objects.find(o=>o.id===id);
    if(!p||p.kind!=='point')throw new Error('Only source points can be edited');
    return this._commit(()=>{p.position=next;return p;});
  }
  updatePlane(id,normal){
    const axis=unitVector(normal,'Plane normal'),plane=this.objects.find(o=>o.id===id);
    if(!plane||plane.kind!=='plane')throw new Error('Only existing planes can be edited');
    return this._commit(()=>{plane.normal=axis;return plane;});
  }
  _orderedObjects(){
    const byId=new Map();
    for(const object of this.objects){
      if(!Number.isInteger(object.id)||object.id<1||byId.has(object.id))throw new Error('Workspace contains an invalid or duplicate object ID');
      byId.set(object.id,object);
    }
    const state=new Map(),ordered=[];
    const visit=object=>{
      const mark=state.get(object.id)||0;
      if(mark===1)throw new Error('Cyclic construction dependency detected at object #'+object.id);
      if(mark===2)return;
      state.set(object.id,1);
      if(object.parents!==undefined&&!Array.isArray(object.parents))throw new Error('Invalid dependency list for object #'+object.id);
      for(const parentId of object.parents||[]){
        const parent=byId.get(parentId);
        if(!parent)throw new Error('Missing dependency #'+parentId+' for object #'+object.id);
        visit(parent);
      }
      state.set(object.id,2);
      ordered.push(object);
    };
    this.objects.forEach(visit);
    return {ordered,byId};
  }
  recompute(){
    const {ordered,byId}=this._orderedObjects();
    for(const object of ordered){
      const parents=(object.parents||[]).map(id=>byId.get(id));
      if(object.kind==='point'){object.position=finiteVector(object.position,'Point');continue;}
      if(object.kind==='derived-point'){
        if(object.operation==='midpoint'&&parents.length===2&&parents.every(p=>pointKinds.has(p.kind)))object.position=midpoint3(parents[0].position,parents[1].position);
        else if(object.operation==='projection'&&parents.length===2&&pointKinds.has(parents[0].kind)&&parents[1].kind==='plane')object.position=projectPointToPlane(parents[0].position,parents[1].plane);
        else if(object.operation==='line-point'&&parents.length===1&&lineKinds.has(parents[0].kind)&&Number.isFinite(object.parameter))object.position=add3(parents[0].point,scale3(parents[0].direction,object.parameter));
        else throw new Error('Unsupported or invalid derived-point operation on object #'+object.id);
        object.position=finiteVector(object.position,'Derived point');
      }else if(object.kind==='segment'){
        if(parents.length!==2||!parents.every(p=>pointKinds.has(p.kind)))throw new Error('Invalid segment dependencies on object #'+object.id);
        object.length=norm3(sub3(parents[0].position,parents[1].position));
        if(!Number.isFinite(object.length)||object.length<EPS)throw new Error('Segment endpoints must remain distinct');
      }else if(object.kind==='line'){
        if(parents.length!==2||!parents.every(p=>pointKinds.has(p.kind)))throw new Error('Invalid line dependencies on object #'+object.id);
        object.point=parents[0].position;object.direction=unitVector(sub3(parents[1].position,parents[0].position),'Line direction');
      }else if(object.kind==='vector'){
        if(parents.length!==2||!parents.every(p=>pointKinds.has(p.kind)))throw new Error('Invalid vector dependencies on object #'+object.id);
        object.origin=parents[0].position;object.components=sub3(parents[1].position,parents[0].position);
      }else if(object.kind==='plane'){
        if(parents.length!==1||!pointKinds.has(parents[0].kind))throw new Error('Invalid plane dependency on object #'+object.id);
        object.normal=unitVector(object.normal,'Plane normal');object.plane=planeFromPointNormal(parents[0].position,object.normal);
      }else if(object.kind==='derived-line'){
        if(parents.length!==2||!pointKinds.has(parents[0].kind)||!lineKinds.has(parents[1].kind))throw new Error('Invalid derived-line dependencies on object #'+object.id);
        object.point=parents[0].position;
        object.direction=object.operation==='parallel'?unitVector(parents[1].direction):object.operation==='perpendicular'?perpendicular(parents[1].direction,object.normalHint):null;
        if(!object.direction)throw new Error('Unsupported derived-line operation on object #'+object.id);
      }else if(object.kind==='circle'){
        if(parents.length!==1||!pointKinds.has(parents[0].kind))throw new Error('Invalid circle dependency on object #'+object.id);
        if(!Number.isFinite(object.radius)||object.radius<=0)throw new Error('Circle radius must be finite and positive');
        object.center=parents[0].position;object.normal=unitVector(object.normal,'Circle normal');
      }else throw new Error('Unsupported construction object kind: '+object.kind);
    }
    return this.objects.map(clone);
  }
  remove(id){
    if(!this.objects.some(o=>o.id===id))return false;
    return this._commit(()=>{
      const removed=new Set([id]);let changed=true;
      while(changed){changed=false;for(const object of this.objects)if(object.parents?.some(parent=>removed.has(parent))&&!removed.has(object.id)){removed.add(object.id);changed=true;}}
      this.objects=this.objects.filter(object=>!removed.has(object.id));
      return true;
    });
  }
  undo(){
    if(!this.undoStack.length)return false;
    const current=this._snapshot(),previous=this.undoStack[this.undoStack.length-1];
    this.objects=clone(previous.objects);this.nextId=previous.nextId;
    try{this.recompute();}
    catch(error){this.objects=current.objects;this.nextId=current.nextId;throw error;}
    this.undoStack.pop();this.redoStack.push(current);
    return true;
  }
  redo(){
    if(!this.redoStack.length)return false;
    const current=this._snapshot(),next=this.redoStack[this.redoStack.length-1];
    this.objects=clone(next.objects);this.nextId=next.nextId;
    try{this.recompute();}
    catch(error){this.objects=current.objects;this.nextId=current.nextId;throw error;}
    this.redoStack.pop();this.undoStack.push(current);
    if(this.undoStack.length>100)this.undoStack.shift();
    return true;
  }
  clear(){
    if(!this.objects.length)return false;
    return this._commit(()=>{this.objects=[];this.nextId=1;return true;});
  }
  serialize(){return {schemaVersion:1,nextId:this.nextId,objects:this._snapshot().objects};}
  restore(state){
    if(state?.schemaVersion!==1||!Array.isArray(state.objects)||!Number.isInteger(state.nextId)||state.nextId<1)throw new Error('Unsupported workspace data');
    const before=this._snapshot();
    try{
      this.objects=clone(state.objects);this.nextId=state.nextId;this.recompute();
      const maxId=this.objects.reduce((max,o)=>Math.max(max,o.id),0);
      if(this.nextId<=maxId)throw new Error('Workspace nextId must be greater than every object ID');
      this.undoStack.push(before);if(this.undoStack.length>100)this.undoStack.shift();this.redoStack=[];
    }catch(error){this.objects=before.objects;this.nextId=before.nextId;throw error;}
    return true;
  }
}
