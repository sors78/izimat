/* IZIMAT 3.0 PRO — Three.js renderer. Visualization only; no math is performed here. */
import * as THREE from 'three';
import earcut from 'earcut';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';

export function getRenderModeVisibility(mode) {
  const modes = {
    solid: { mesh: true, edges: true, vertices: false, labels: false, wireframe: false, transparent: false },
    wireframe: { mesh: true, edges: false, vertices: false, labels: false, wireframe: true, transparent: false },
    transparent: { mesh: true, edges: true, vertices: false, labels: false, wireframe: false, transparent: true },
    'hidden-edges': { mesh: true, edges: false, vertices: false, labels: false, wireframe: false, transparent: false },
    edges: { mesh: false, edges: true, vertices: false, labels: false, wireframe: false, transparent: false },
    vertices: { mesh: false, edges: false, vertices: true, labels: false, wireframe: false, transparent: false },
    labels: { mesh: false, edges: false, vertices: false, labels: true, wireframe: false, transparent: false }
  };
  const visibility = modes[mode];
  if (!visibility) throw new RangeError('Unsupported render mode');
  return visibility;
}

/** Return a normalized camera direction scaled to the requested target distance. */
export function getCameraPresetOffset(mode, distance) {
  if (!Number.isFinite(distance) || distance <= 0) {
    throw new RangeError('Camera distance must be positive and finite');
  }
  const directions = {
    front: [0, -1, 0],
    back: [0, 1, 0],
    top: [0, 0, 1],
    side: [1, 0, 0],
    isometric: [1, -1, 0.8]
  };
  const direction = directions[mode] || directions.isometric;
  const length = Math.hypot(...direction);
  return direction.map(component => component / length * distance);
}

/** Distance needed to fit a bounding sphere inside a perspective viewport. */
export function getCameraFitDistance(radius, fovDegrees, aspect, padding = 1.2) {
  if (![radius, fovDegrees, aspect, padding].every(Number.isFinite) ||
      radius <= 0 || fovDegrees <= 0 || fovDegrees >= 180 || aspect <= 0 || padding < 1) {
    throw new RangeError('Invalid camera fit parameters');
  }
  const halfVerticalFov = THREE.MathUtils.degToRad(fovDegrees / 2);
  const limitingHalfFov = Math.atan(Math.tan(halfVerticalFov) * Math.min(1, aspect));
  return radius / Math.sin(limitingHalfFov) * padding;
}

export class Geometry3DRenderer {
  constructor(host,{onSelect=()=>{},onMoveEnd=()=>{},onError=()=>{},onRestore=()=>{}}={}) {
    if(!host)throw new TypeError('3D host element is required');
    this.host=host;this.onSelect=onSelect;this.onMoveEnd=onMoveEnd;this.onError=onError;this.onRestore=onRestore;this.disposed=false;this.frameId=null;this.activeConstructionId=null;this.constructionMeshes=new Map();this.objects=[];this.solidRoot=new THREE.Group();this.scene=new THREE.Scene();
    this.scene.background=null;this.camera=new THREE.PerspectiveCamera(42,1,0.01,1000);this.camera.up.set(0,0,1);this.camera.position.set(6,-8,6);
    try {
      this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
    } catch(error) {
      const unavailable=new Error('WebGL недоступен или не удалось создать графический контекст. Проверьте поддержку аппаратного ускорения и обновите браузер.');
      unavailable.cause=error;
      throw unavailable;
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));this.renderer.setSize(Math.max(1,host.clientWidth),Math.max(1,host.clientHeight));
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;this.renderer.domElement.setAttribute('aria-label','Интерактивная трёхмерная модель');
    this.renderer.domElement.style.width='100%';this.renderer.domElement.style.height='100%';this.renderer.domElement.style.display='block';
    host.replaceChildren(this.renderer.domElement);
    this.controls=new OrbitControls(this.camera,this.renderer.domElement);
    this.controls.enableDamping=true;this.controls.dampingFactor=.08;this.controls.enablePan=true;
    this.controls.screenSpacePanning=false;this.controls.minDistance=.01;this.controls.maxDistance=1000;
    this.controls.rotateSpeed=.72;this.controls.zoomSpeed=.9;this.controls.panSpeed=.8;this.controls.target.set(0,0,0);
    this.controls.mouseButtons={LEFT:THREE.MOUSE.ROTATE,MIDDLE:THREE.MOUSE.DOLLY,RIGHT:THREE.MOUSE.PAN};
    this.controls.touches={ONE:THREE.TOUCH.ROTATE,TWO:THREE.TOUCH.DOLLY_PAN};
    this.controls.addEventListener('change',()=>this._scheduleRender());
    this.scene.add(new THREE.HemisphereLight(0xffffff,0x444455,2.1));
    const key=new THREE.DirectionalLight(0xffffff,2.3);key.position.set(5,-6,9);this.scene.add(key);
    const fill=new THREE.DirectionalLight(0xffffff,0.85);fill.position.set(-5,4,3);this.scene.add(fill);
    const grid=new THREE.GridHelper(12,24,0x8c929d,0x555b65);grid.rotation.x=Math.PI/2;grid.position.z=-0.015;grid.material.transparent=true;grid.material.opacity=.35;this.scene.add(grid);
    const axes=new THREE.AxesHelper(3);axes.rotation.x=Math.PI/2;this.scene.add(axes);
    this.scene.add(this.solidRoot);this.renderMode='solid';this.selectedOverlay=null;this.constructionRoot=new THREE.Group();this.scene.add(this.constructionRoot);this.planeObjects=new Map();this.raycaster=new THREE.Raycaster();this.raycaster.params.Line.threshold=.12;this.raycaster.params.Points.threshold=.12;this.pointer=new THREE.Vector2();
    this.transform=new TransformControls(this.camera,this.renderer.domElement);this.scene.add(this.transform.getHelper());
    this.transform.addEventListener('dragging-changed',e=>{this.controls.enabled=!e.value;});
    this.transform.addEventListener('mouseUp',()=>{const object=this.transform.object;if(object?.userData?.constructionId){const p=object.position;this.onMoveEnd(object.userData.constructionId,{x:p.x,y:p.y,z:p.z});this.activeConstructionId=null;}});
    this.pointerUpHandler=e=>this._pick(e);
    this.renderer.domElement.addEventListener('pointerup',this.pointerUpHandler);
    this.contextLostHandler=event=>this._handleContextLost(event);
    this.contextRestoredHandler=()=>this._handleContextRestored();
    this.renderer.domElement.addEventListener('webglcontextlost',this.contextLostHandler,false);
    this.renderer.domElement.addEventListener('webglcontextrestored',this.contextRestoredHandler,false);
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(host);this.render();
  }
  _handleContextLost(event){
    event?.preventDefault?.();
    if(this.disposed||this.contextLost)return;
    this.contextLost=true;
    this.controls.enabled=false;
    this.transform.enabled=false;
    this.onError(new Error('WebGL-контекст временно потерян. Ожидается восстановление графической сцены.'));
  }
  _handleContextRestored(){
    if(this.disposed)return;
    this.contextLost=false;
    this.controls.enabled=true;
    this.transform.enabled=true;
    this.resize();
    this.onRestore();
  }
  _scheduleRender(){
    if(this.disposed||this.frameId!==null)return;
    this.frameId=requestAnimationFrame(()=>this._animate());
  }
  _animate(){
    this.frameId=null;if(this.disposed)return;
    const moving=this.controls.update();this.render();
    if(moving)this._scheduleRender();
  }
  _disposeMaterial(material){
    if(!material)return;
    for(const value of Object.values(material))if(value?.isTexture)value.dispose();
    material.dispose?.();
  }
  _remove(node){
    if(!node)return;
    node.traverse?.(object=>{
      object.geometry?.dispose?.();
      if(Array.isArray(object.material))object.material.forEach(material=>this._disposeMaterial(material));
      else this._disposeMaterial(object.material);
    });
    this.scene.remove(node);
  }
  clearSolid(){if(this.selectedOverlay)this._remove(this.selectedOverlay);this.selectedOverlay=null;this.transform.detach();this.solidMesh=null;this.solidEdges=null;this.solidVertices=null;this.solidLabels=null;for(const child of [...this.solidRoot.children])this._remove(child);this.solidRoot.clear();this.objects=[];}
  _meshFromPolyhedron(model){
    const positions=[];for(const face of model.faces||[]){
      if(face.length===3){for(const id of face){const p=model.vertices[id];positions.push(p.x,p.y,p.z);}continue;}
      const origin=new THREE.Vector3(model.vertices[face[0]].x,model.vertices[face[0]].y,model.vertices[face[0]].z);
      const p1=new THREE.Vector3(model.vertices[face[1]].x,model.vertices[face[1]].y,model.vertices[face[1]].z),p2=new THREE.Vector3(model.vertices[face[2]].x,model.vertices[face[2]].y,model.vertices[face[2]].z);
      const normal=new THREE.Vector3().crossVectors(p1.clone().sub(origin),p2.clone().sub(origin)).normalize(),axis=Math.abs(normal.x)<.8?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0),u=new THREE.Vector3().crossVectors(normal,axis).normalize(),v=new THREE.Vector3().crossVectors(normal,u).normalize(),flat=[];
      for(const id of face){const delta=new THREE.Vector3(model.vertices[id].x,model.vertices[id].y,model.vertices[id].z).sub(origin);flat.push(delta.dot(u),delta.dot(v));}
      const triangles=earcut(flat);for(const id of triangles){const p=model.vertices[face[id]];positions.push(p.x,p.y,p.z);}
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.computeVertexNormals();
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0xf28a3a,metalness:.08,roughness:.48,side:THREE.DoubleSide}));
    const edgePositions=[];for(const [a,b] of model.edges){const p=model.vertices[a],q=model.vertices[b];edgePositions.push(p.x,p.y,p.z,q.x,q.y,q.z);}const edgeGeometry=new THREE.BufferGeometry();edgeGeometry.setAttribute('position',new THREE.Float32BufferAttribute(edgePositions,3));const edges=new THREE.LineSegments(edgeGeometry,new THREE.LineBasicMaterial({color:0x282b31,linewidth:1}));edges.userData={kind:'edge'};
    const group=new THREE.Group();group.add(mesh,edges);
    const vertexPositions=(model.vertices||[]).flatMap(p=>[p.x,p.y,p.z]),vg=new THREE.BufferGeometry();vg.setAttribute('position',new THREE.Float32BufferAttribute(vertexPositions,3));
    const vertices=new THREE.Points(vg,new THREE.PointsMaterial({color:0x22252b,size:.09,sizeAttenuation:true}));vertices.userData={kind:'vertex',model};group.add(vertices);;
    mesh.userData={selectable:true,kind:'face',model};this.objects=[mesh,edges,vertices];const labels=new THREE.Group();(model.vertices||[]).forEach((p,i)=>{const canvas=document.createElement('canvas');canvas.width=96;canvas.height=48;const ctx=canvas.getContext('2d');ctx.clearRect(0,0,96,48);ctx.fillStyle='#252a31';ctx.font='bold 30px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('V'+(i+1),48,24);const texture=new THREE.CanvasTexture(canvas),sprite=new THREE.Sprite(new THREE.SpriteMaterial({map:texture,transparent:true,depthTest:false}));sprite.position.set(p.x,p.y,p.z+.12);sprite.scale.set(.32,.16,1);labels.add(sprite);});group.add(labels);
    this.solidMesh=mesh;this.solidEdges=edges;this.solidVertices=vertices;this.solidLabels=labels;this._applyRenderMode();return group;
  }
  _meshFromCurved(model){
    const p=model.parameters||{};let geometry;
    if(model.kind==='sphere')geometry=new THREE.SphereGeometry(p.r||1,48,32);
    else if(model.kind==='cylinder')geometry=new THREE.CylinderGeometry(p.r||1,p.r||1,p.h||2,48,1,false);
    else geometry=new THREE.CylinderGeometry(p.topRadius||0,p.r||1,p.h||2,48,1,false);
    geometry.rotateX(Math.PI/2);if(model.kind!=='sphere'){const shift=p.shift||{x:0,y:0,z:p.h||2},length=Math.hypot(shift.x,shift.y,shift.z)||1;geometry.scale(1,1,length/(p.h||2));geometry.translate(0,0,length/2);geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(shift.x,shift.y,shift.z).normalize()));}
    const mesh=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({color:0xf28a3a,roughness:.5,metalness:.05,side:THREE.DoubleSide}));
    const edges=new THREE.LineSegments(new THREE.EdgesGeometry(geometry),new THREE.LineBasicMaterial({color:0x33363d}));
    edges.userData={kind:'edge'};mesh.userData={selectable:true,kind:'surface',model};this.objects=[mesh,edges];this.solidMesh=mesh;this.solidEdges=edges;this.solidVertices=null;this.solidLabels=null;this._applyRenderMode();const g=new THREE.Group();g.add(mesh,edges);return g;
  }
  _applyRenderMode(){
    const mesh=this.solidMesh,edges=this.solidEdges,vertices=this.solidVertices;
    if(!mesh)return;
    const visibility=getRenderModeVisibility(this.renderMode);
    mesh.visible=visibility.mesh;
    mesh.material.wireframe=visibility.wireframe;
    mesh.material.transparent=visibility.transparent;
    mesh.material.opacity=visibility.transparent?.2:1;
    mesh.material.needsUpdate=true;
    if(edges)edges.visible=visibility.edges;
    if(vertices)vertices.visible=visibility.vertices;
    if(this.solidLabels)this.solidLabels.visible=visibility.labels;
    this.render();
  }
  setRenderMode(mode){getRenderModeVisibility(mode);this.renderMode=mode;this._applyRenderMode();}
  setSolid(model){
    this.clearSolid();this.model=model;
    const group=model.kind==='polyhedron'?this._meshFromPolyhedron(model):this._meshFromCurved(model);
    this.solidRoot.add(group);this.fitCamera();this.render();
  }
  setConstructionObjects(objects=[]) {
    this.transform.detach();for(const child of [...this.constructionRoot.children])this._remove(child);this.constructionRoot.clear();this.constructionMeshes.clear();
    const byId=new Map(objects.map(o=>[o.id,o]));
    const pointMesh=(p,id)=>{const mesh=new THREE.Mesh(new THREE.SphereGeometry(.075,16,10),new THREE.MeshStandardMaterial({color:0xff9a4a,emissive:0x321500}));mesh.position.set(p.x,p.y,p.z);mesh.userData={constructionId:id,kind:'construction-point'};this.constructionMeshes.set(id,mesh);return mesh;};
    for(const object of objects){
      if(object.kind==='point'||object.kind==='derived-point'){this.constructionRoot.add(pointMesh(object.position,object.id));continue;}
      if(object.kind==='segment'||object.kind==='line'||object.kind==='derived-line'||object.kind==='vector'){
        const a=object.kind==='vector'?object.origin:object.kind==='segment'?byId.get(object.parents[0])?.position:object.point;
        const b=object.kind==='vector'?{x:a.x+object.components.x,y:a.y+object.components.y,z:a.z+object.components.z}:object.kind==='segment'?byId.get(object.parents[1])?.position:null;
        if(!a)continue;const direction=object.kind==='segment'||object.kind==='vector'?new THREE.Vector3(b.x-a.x,b.y-a.y,b.z-a.z):new THREE.Vector3(object.direction?.x??0,object.direction?.y??0,object.direction?.z??0);
        const start=new THREE.Vector3(a.x,a.y,a.z),end=object.kind==='segment'||object.kind==='vector'?new THREE.Vector3(b.x,b.y,b.z):start.clone().add(direction.clone().normalize().multiplyScalar(5));
        const points=object.kind==='segment'||object.kind==='vector'?[start,end]:[start.clone().addScaledVector(direction.clone().normalize(),-5),end];
        this.constructionRoot.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:object.kind==='vector'?0x24b58a:0xe5a34c})));continue;
      }
      if(object.kind==='circle'){const points=[];for(let i=0;i<64;i++){const t=2*Math.PI*i/64;points.push(new THREE.Vector3(object.radius*Math.cos(t),object.radius*Math.sin(t),0));}const mesh=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0x24b58a}));mesh.position.set(object.center.x,object.center.y,object.center.z);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(object.normal.x,object.normal.y,object.normal.z));this.constructionRoot.add(mesh);}
    }
    this.render();
  }
  setPlane(plane,{id='default',size=8,opacity=.19,color=0x5d9ee8}={}){
    if(this.planeObjects.has(id)){this._remove(this.planeObjects.get(id));this.planeObjects.delete(id);}const n=new THREE.Vector3(plane.normal.x,plane.normal.y,plane.normal.z);
    const geometry=new THREE.PlaneGeometry(size,size),material=new THREE.MeshBasicMaterial({color,transparent:true,opacity,side:THREE.DoubleSide,depthWrite:false});
    const mesh=new THREE.Mesh(geometry,material);mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),n);
    mesh.position.set(-plane.D*plane.normal.x,-plane.D*plane.normal.y,-plane.D*plane.normal.z);mesh.userData={kind:'plane'};
    this.planeObjects.set(id,mesh);if(id==='default')this.planeObject=mesh;this.scene.add(mesh);this.render();
  }
  clearPlane(id){if(id!==undefined){const node=this.planeObjects.get(id);if(node)this._remove(node);this.planeObjects.delete(id);if(id==='default')this.planeObject=null;}else{for(const node of this.planeObjects.values())this._remove(node);this.planeObjects.clear();this.planeObject=null;this.clearPlaneIntersection();}this.clearSection();this.render();}
  setPlaneIntersection(result){this.clearPlaneIntersection();if(result?.relation==='intersecting'&&result.line){const p=result.line.point,d=result.line.direction,verts=[new THREE.Vector3(p.x-d.x*12,p.y-d.y*12,p.z-d.z*12),new THREE.Vector3(p.x+d.x*12,p.y+d.y*12,p.z+d.z*12)];this.planeIntersectionObject=new THREE.Line(new THREE.BufferGeometry().setFromPoints(verts),new THREE.LineBasicMaterial({color:0x24b58a,linewidth:3}));this.scene.add(this.planeIntersectionObject);}else if(result?.relation==='unique'&&result.point){const g=new THREE.SphereGeometry(.09,18,12),m=new THREE.MeshBasicMaterial({color:0x24b58a});this.planeIntersectionObject=new THREE.Mesh(g,m);this.planeIntersectionObject.position.set(result.point.x,result.point.y,result.point.z);this.scene.add(this.planeIntersectionObject);}this.render();}
  clearPlaneIntersection(){if(this.planeIntersectionObject){this._remove(this.planeIntersectionObject);this.planeIntersectionObject=null;}}
  setSection(section){
    this.clearSection();if(!section)return;
    const points=section.vertices||[];
    if(section.kind==='circle'&&section.center){
      const curve=[],u=section.basis?.u||{x:1,y:0,z:0},v=section.basis?.v||{x:0,y:1,z:0};for(let i=0;i<=128;i++){const t=2*Math.PI*i/128;curve.push(new THREE.Vector3(section.center.x+section.radius*(u.x*Math.cos(t)+v.x*Math.sin(t)),section.center.y+section.radius*(u.y*Math.cos(t)+v.y*Math.sin(t)),section.center.z+section.radius*(u.z*Math.cos(t)+v.z*Math.sin(t))));}
      const g=new THREE.BufferGeometry().setFromPoints(curve);this.sectionObject=new THREE.Line(g,new THREE.LineBasicMaterial({color:0x24b58a,linewidth:3}));
    }else if(points.length>=2){
      const vectors=points.map(p=>new THREE.Vector3(p.x,p.y,p.z));
      if(points.length>=3&&section.kind!=='partial'){
        const pos=[],triangles=section.triangles?.length?section.triangles:Array.from({length:points.length-2},(_,i)=>[0,i+1,i+2]);for(const tri of triangles)for(const id of tri){const p=points[id];pos.push(p.x,p.y,p.z);}
        const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.computeVertexNormals();
        const face=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0x24b58a,transparent:true,opacity:.35,side:THREE.DoubleSide,depthWrite:false}));
        const line=new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(vectors),new THREE.LineBasicMaterial({color:0x159d78,linewidth:3}));
        this.sectionObject=new THREE.Group();this.sectionObject.add(face,line);
      }else this.sectionObject=new THREE.Line(new THREE.BufferGeometry().setFromPoints(vectors),new THREE.LineBasicMaterial({color:0x159d78,linewidth:3}));
    }
    if(this.sectionObject)this.scene.add(this.sectionObject);this.render();
  }
  clearSection(){if(this.sectionObject){this._remove(this.sectionObject);this.sectionObject=null;}}
  setCamera(mode){
    const distance=Math.max(.04,this.camera.position.distanceTo(this.controls.target));
    const offset=getCameraPresetOffset(mode,distance);
    this.camera.position.copy(this.controls.target).add(new THREE.Vector3(...offset));
    this.camera.up.set(0,0,1);
    if(mode==='top')this.camera.up.set(0,1,0);
    this.camera.lookAt(this.controls.target);this.controls.update();this.render();
  }
  fitCamera(){
    if(!this.model)return;
    const bounds=new THREE.Box3().setFromObject(this.solidRoot);
    if(bounds.isEmpty())return;
    const sphere=bounds.getBoundingSphere(new THREE.Sphere());
    const radius=Math.max(sphere.radius,.000001);
    const aspect=Math.max(.01,this.host.clientWidth/Math.max(1,this.host.clientHeight));
    const distance=getCameraFitDistance(radius,this.camera.fov,aspect,1.2);
    const direction=new THREE.Vector3(1,-1,.8).normalize();
    this.controls.target.copy(sphere.center);
    this.camera.position.copy(sphere.center).addScaledVector(direction,distance);
    this.camera.near=Math.max(.000001,radius/1000);this.camera.far=Math.max(100,distance+radius*12);
    this.controls.minDistance=Math.max(.000001,radius*.01);
    this.controls.maxDistance=Math.max(1000,distance*8);
    this.camera.updateProjectionMatrix();this.camera.up.set(0,0,1);this.camera.lookAt(sphere.center);
    this.controls.update();this.render();
  }
  getState(){return {camera:{position:this.camera.position.toArray(),up:this.camera.up.toArray(),target:this.controls.target.toArray(),zoom:this.camera.zoom},renderMode:this.renderMode};}
  setState(state={}){if(state.camera){const c=state.camera;if(Array.isArray(c.position)&&c.position.length===3)this.camera.position.fromArray(c.position);if(Array.isArray(c.up)&&c.up.length===3)this.camera.up.fromArray(c.up);if(Array.isArray(c.target)&&c.target.length===3)this.controls.target.fromArray(c.target);if(Number.isFinite(c.zoom)){this.camera.zoom=c.zoom;this.camera.updateProjectionMatrix();}this.controls.update();}if(state.renderMode)this.setRenderMode(state.renderMode);this.render();}
  attachTransform(object){this.transform.attach(object);}
  detachTransform(){this.transform.detach();}
  _pick(event){
    const rect=this.renderer.domElement.getBoundingClientRect();this.pointer.x=((event.clientX-rect.left)/rect.width)*2-1;this.pointer.y=-((event.clientY-rect.top)/rect.height)*2+1;
    this.raycaster.setFromCamera(this.pointer,this.camera);const constructionHits=this.raycaster.intersectObjects([...this.constructionMeshes.values()],false);
    if(constructionHits.length){const hit=constructionHits[0];this.activeConstructionId=hit.object.userData.constructionId;this.transform.attach(hit.object);this.onSelect({kind:'construction-point',constructionId:this.activeConstructionId,point:{x:hit.point.x,y:hit.point.y,z:hit.point.z}});return;}
    const hits=this.raycaster.intersectObjects(this.objects,false);
    if(hits.length){const hit=hits[0],kind=hit.object.userData.kind||'object';
      if(kind==='face'&&hit.face){this.clearSelection();const position=hit.object.geometry.attributes.position,coords=[hit.face.a,hit.face.b,hit.face.c].flatMap(id=>[position.getX(id),position.getY(id),position.getZ(id)]),g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));g.computeVertexNormals();this.selectedOverlay=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:0x24b58a,transparent:true,opacity:.5,side:THREE.DoubleSide,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));this.scene.add(this.selectedOverlay);}
      this.onSelect({kind,faceIndex:hit.faceIndex??null,point:{x:hit.point.x,y:hit.point.y,z:hit.point.z}});}
  }
  clearSelection(){if(this.selectedOverlay){this._remove(this.selectedOverlay);this.selectedOverlay=null;}}
  async exportPNG({scale=2}={}){
    const canvas=this.renderer?.domElement;
    if(this.disposed||!this.renderer||!canvas?.isConnected)throw new Error('3D-сцена недоступна для экспорта.');
    if(typeof canvas.toBlob!=='function')throw new Error('Этот браузер не поддерживает экспорт canvas в PNG.');
    const context=this.renderer.getContext();
    if(!context||context.isContextLost())throw new Error('WebGL-контекст потерян. Перезапустите 3D-сцену и повторите экспорт.');
    const width=Math.max(1,Math.floor(this.host.clientWidth)),height=Math.max(1,Math.floor(this.host.clientHeight));
    const pixelRatio=this.renderer.getPixelRatio();
    const requestedScale=Number(scale);
    if(!Number.isFinite(requestedScale)||requestedScale<=0)throw new RangeError('Масштаб PNG должен быть положительным числом.');
    const factor=Math.min(3,Math.max(1,requestedScale));
    try{
      this.renderer.setPixelRatio(factor);
      this.renderer.setSize(width,height,false);
      this.render();
      if(!canvas.width||!canvas.height)throw new Error('Размер изображения сцены равен нулю.');
      const blob=await new Promise((resolve,reject)=>{
        try{canvas.toBlob(value=>value&&value.type==='image/png'?resolve(value):reject(new Error('Браузер не смог сформировать PNG-изображение.')), 'image/png');}
        catch(error){reject(error);}
      });
      if(!blob.size)throw new Error('Получено пустое PNG-изображение.');
      return blob;
    }finally{
      if(!this.disposed&&this.renderer){
        this.renderer.setPixelRatio(pixelRatio);
        this.renderer.setSize(width,height,false);
        if(!this.renderer.getContext().isContextLost())this.render();
      }
    }
  }
  resize(){if(this.disposed||!this.host.isConnected)return;const w=Math.max(1,this.host.clientWidth),h=Math.max(1,this.host.clientHeight);this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h,false);this.render();}
  render(){if(!this.renderer||this.disposed)return;this.renderer.render(this.scene,this.camera);}
  dispose(){
    if(this.disposed)return;
    this.disposed=true;
    if(this.frameId!==null)cancelAnimationFrame(this.frameId);
    this.frameId=null;this.resizeObserver?.disconnect();
    this.renderer?.domElement.removeEventListener('pointerup',this.pointerUpHandler);
    this.renderer?.domElement.removeEventListener('webglcontextlost',this.contextLostHandler,false);
    this.renderer?.domElement.removeEventListener('webglcontextrestored',this.contextRestoredHandler,false);
    this.transform?.detach();this.transform?.dispose?.();this.controls?.dispose();
    this.clearSolid();this.clearPlane();this.clearPlaneIntersection();this.clearSection();
    for(const child of [...this.constructionRoot.children])this._remove(child);
    this.constructionRoot.clear();this.constructionMeshes.clear();
    const geometries=new Set(),materials=new Set();
    this.scene.traverse(object=>{
      if(object.geometry)geometries.add(object.geometry);
      if(Array.isArray(object.material))object.material.forEach(material=>materials.add(material));
      else if(object.material)materials.add(object.material);
    });
    geometries.forEach(geometry=>geometry.dispose());
    materials.forEach(material=>this._disposeMaterial(material));
    this.renderer?.dispose();this.renderer?.forceContextLoss?.();
    this.renderer?.domElement.remove();
    this.host.replaceChildren();
    this.renderer=null;
  }
}
