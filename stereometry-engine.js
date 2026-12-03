/* IZIMAT 3.0 PRO — parametric solids and polyhedral topology. */
import { add3, sub3, scale3, cross3, dot3, norm3, normalize3, orientation2D } from './spatial-engine.js';
const positive=(v,n)=>{if(!Number.isFinite(v)||v<=0)throw new RangeError(n+' must be positive');return v;};
const validPoint=(p,name)=>{if(!p||![p.x,p.y,p.z].every(Number.isFinite))throw new TypeError(name+' must contain finite x, y, z coordinates');return {x:p.x,y:p.y,z:p.z};};
const dist=(a,b)=>norm3(sub3(a,b));
const uniqueEdges=faces=>{const m=new Map();faces.forEach(f=>{for(let i=0;i<f.length;i++){const a=f[i],b=f[(i+1)%f.length],k=a<b?a+':'+b:b+':'+a;m.set(k,a<b?[a,b]:[b,a]);}});return [...m.values()];};
const polygonArea3=(vertices,ids)=>{const o=vertices[ids[0]];let sum={x:0,y:0,z:0};for(let i=1;i<ids.length-1;i++)sum=add3(sum,cross3(sub3(vertices[ids[i]],o),sub3(vertices[ids[i+1]],o)));return norm3(sum)/2;};
function pointScale(points) {
  const origin=points[0];
  return Math.max(...points.map(point=>dist(point,origin)));
}
function basePlaneNormal(points,scale=pointScale(points)) {
  const origin=points[0],areaTolerance=scale*scale*1e-12;
  if(!Number.isFinite(scale)||scale<=0)throw new RangeError('Base polygon must have non-zero area');
  for(let i=1;i<points.length-1;i++)for(let j=i+1;j<points.length;j++){
    const candidate=cross3(sub3(points[i],origin),sub3(points[j],origin));
    const length=norm3(candidate);
    if(length>areaTolerance)return scale3(candidate,1/length);
  }
  throw new RangeError('Base polygon must have non-zero area');
}
function assertSimplePlanarPolygon(points,normal,scale=pointScale(points)) {
  const tolerance=scale*1e-10;
  const axis=Math.abs(normal.x)<0.8?{x:1,y:0,z:0}:{x:0,y:1,z:0},u=normalize3(cross3(normal,axis)),v=cross3(normal,u),origin=points[0];
  const flat=points.map(p=>{const d=sub3(p,origin);return {x:dot3(d,u),y:dot3(d,v)};});
  const orient=(a,b,c)=>orientation2D(a,b,c),on=(a,b,p)=>Math.min(a.x,b.x)-tolerance<=p.x&&p.x<=Math.max(a.x,b.x)+tolerance&&Math.min(a.y,b.y)-tolerance<=p.y&&p.y<=Math.max(a.y,b.y)+tolerance;
  for(let i=0;i<flat.length;i++)for(let j=i+1;j<flat.length;j++){
    const adjacent=j===i+1||(i===0&&j===flat.length-1);if(adjacent)continue;
    const a=flat[i],b=flat[(i+1)%flat.length],c=flat[j],d=flat[(j+1)%flat.length],o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b);
    if((o1===0&&on(a,b,c))||(o2===0&&on(a,b,d))||(o3===0&&on(c,d,a))||(o4===0&&on(c,d,b))||(Math.sign(o1)!==Math.sign(o2)&&Math.sign(o3)!==Math.sign(o4)))throw new RangeError('Base polygon must not self-intersect');
  }
}
function orderedFace(vertices,ids,normal) {
  const center=scale3(ids.reduce((s,i)=>add3(s,vertices[i]),{x:0,y:0,z:0}),1/ids.length);
  const axis=Math.abs(normal.x)<0.8?{x:1,y:0,z:0}:{x:0,y:1,z:0};
  const u=normalize3(cross3(normal,axis)),v=cross3(normal,u);
  return [...ids].sort((a,b)=>{
    const pa=sub3(vertices[a],center),pb=sub3(vertices[b],center);
    return Math.atan2(dot3(pa,v),dot3(pa,u))-Math.atan2(dot3(pb,v),dot3(pb,u));
  });
}
function convexHullFaces(vertices,tol=1e-8) {
  const planes=new Map(),n=vertices.length,center=scale3(vertices.reduce((s,p)=>add3(s,p),{x:0,y:0,z:0}),1/n);
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)for(let k=j+1;k<n;k++){
    let normal=cross3(sub3(vertices[j],vertices[i]),sub3(vertices[k],vertices[i]));
    const length=norm3(normal);if(length<=tol)continue;normal=scale3(normal,1/length);
    const signed=vertices.map(p=>dot3(normal,sub3(p,vertices[i])));
    const pos=signed.some(x=>x>tol),neg=signed.some(x=>x< -tol);
    if(pos&&neg)continue;
    if(dot3(normal,sub3(center,vertices[i]))>0)normal=scale3(normal,-1);
    const ids=[];for(let q=0;q<n;q++)if(Math.abs(signed[q])<=tol*Math.max(1,length))ids.push(q);
    if(ids.length<3)continue;
    const key=ids.slice().sort((a,b)=>a-b).join(',');
    if(!planes.has(key))planes.set(key,orderedFace(vertices,ids,normal));
  }
  return [...planes.values()];
}
function metrics(vertices,faces) {
  let surface=0,volume=0;
  for(const face of faces){
    surface+=polygonArea3(vertices,face);
    const a=vertices[face[0]];
    for(let i=1;i<face.length-1;i++) volume+=dot3(a,cross3(vertices[face[i]],vertices[face[i+1]]))/6;
  }
  return {surface:Math.abs(surface),volume:Math.abs(volume)};
}
function polyhedron(type,vertices,faces,parameters={}) {
  const edges=uniqueEdges(faces),m=metrics(vertices,faces);
  return {type,kind:'polyhedron',vertices,faces,edges,parameters,properties:{...m,edgeLengths:edges.map(([a,b])=>dist(vertices[a],vertices[b]))}};
}
function regularPolygon(n,side,z=0,cx=0,cy=0) {
  if(!Number.isInteger(n)||n<3||n>64)throw new RangeError('Polygon side count must be an integer from 3 to 64');
  positive(side,'Side length');const radius=side/(2*Math.sin(Math.PI/n));
  return Array.from({length:n},(_,i)=>({x:cx+radius*Math.cos(2*Math.PI*i/n-Math.PI/2),y:cy+radius*Math.sin(2*Math.PI*i/n-Math.PI/2),z}));
}
export function createCustomPrism(base,translation) {
  if(!Array.isArray(base)||base.length<3)throw new RangeError('A prism base needs at least three points');
  base=base.map((p,i)=>validPoint(p,'Base point '+i));
  const shift=validPoint(translation,'Prism translation');if(norm3(shift)<=1e-10)throw new RangeError('Prism translation cannot be zero');
  const bottom=base.map(p=>({...p})),top=base.map(p=>add3(p,shift)),n=base.length,vertices=[...bottom,...top];
  const faces=[Array.from({length:n},(_,i)=>n-1-i),Array.from({length:n},(_,i)=>n+i)];
  for(let i=0;i<n;i++)faces.push([i,(i+1)%n,(i+1)%n+n,i+n]);
  const scale=pointScale(base),linearTolerance=scale*1e-12;
  for(let i=0;i<base.length;i++)if(dist(base[i],base[(i+1)%base.length])<=linearTolerance)throw new RangeError('Base polygon cannot contain duplicate adjacent vertices');
  const baseNormal=basePlaneNormal(base,scale);
  for(const p of base)if(Math.abs(dot3(sub3(p,base[0]),baseNormal))>scale*1e-10)throw new RangeError('Prism base vertices must be coplanar');
  assertSimplePlanarPolygon(base,baseNormal,scale);
  const height=Math.abs(dot3(shift,baseNormal));if(height<=linearTolerance)throw new RangeError('Prism translation must not be parallel to its base');
  const model=polyhedron('custom-prism',vertices,faces,{translation:shift});
  const baseArea=polygonArea3(vertices,faces[0]);
  const lateral=faces.slice(2).reduce((s,f)=>s+polygonArea3(vertices,f),0);
  model.properties={...model.properties,baseArea,height,lateral,volume:baseArea*height};
  return model;
}
export function createCustomPyramid(base,apex) {
  if(!Array.isArray(base)||base.length<3)throw new RangeError('A pyramid base needs at least three points');
  base=base.map((p,i)=>validPoint(p,'Base point '+i));apex=validPoint(apex,'Pyramid apex');
  const scale=pointScale(base),linearTolerance=scale*1e-12;
  for(let i=0;i<base.length;i++)if(dist(base[i],base[(i+1)%base.length])<=linearTolerance)throw new RangeError('Base polygon cannot contain duplicate adjacent vertices');
  const baseNormal=basePlaneNormal(base,scale);
  for(const p of base)if(Math.abs(dot3(sub3(p,base[0]),baseNormal))>scale*1e-10)throw new RangeError('Pyramid base vertices must be coplanar');
  assertSimplePlanarPolygon(base,baseNormal,scale);
  const vertices=[...base.map(p=>({...p})),{...apex}],n=base.length,faces=[Array.from({length:n},(_,i)=>n-1-i)];
  for(let i=0;i<n;i++)faces.push([i,(i+1)%n,n]);
  const model=polyhedron('custom-pyramid',vertices,faces,{base:base.map(p=>({...p})),apex:{...apex}});
  const normal=baseNormal,height=Math.abs(dot3(sub3(apex,base[0]),normal));if(height<=Math.max(scale,dist(apex,base[0]))*1e-12)throw new RangeError('Pyramid apex must not lie in its base plane');
  const baseArea=polygonArea3(vertices,faces[0]),lateral=model.properties.surface-baseArea;
  model.properties={...model.properties,baseArea,height,lateral,volume:baseArea*height/3};
  return model;
}
function regularPrism(n,a,h) {
  positive(h,'Height');const base=regularPolygon(n,a,-h/2),top=base.map(p=>({...p,z:p.z+h})),vertices=[...base,...top],faces=[Array.from({length:n},(_,i)=>n-1-i),Array.from({length:n},(_,i)=>n+i)];
  for(let i=0;i<n;i++)faces.push([i,(i+1)%n,(i+1)%n+n,i+n]);
  const model=polyhedron('regular-prism',vertices,faces,{n,a,h}),baseArea=n*a*a/(4*Math.tan(Math.PI/n)),lateral=n*a*h;
  model.properties={...model.properties,baseArea,height:h,lateral,surface:2*baseArea+lateral,baseDiagonal:2*(a/(2*Math.sin(Math.PI/n)))*Math.sin(Math.floor(n/2)*Math.PI/n),spaceDiagonal:Math.hypot(2*(a/(2*Math.sin(Math.PI/n)))*Math.sin(Math.floor(n/2)*Math.PI/n),h)};return model;
}
function regularPyramid(n,a,h) {
  positive(h,'Height');const base=regularPolygon(n,a,-h/3),apex={x:0,y:0,z:2*h/3},vertices=[...base,apex],faces=[Array.from({length:n},(_,i)=>n-1-i)];
  for(let i=0;i<n;i++)faces.push([i,(i+1)%n,n]);
  const model=polyhedron('regular-pyramid',vertices,faces,{n,a,h}),baseArea=n*a*a/(4*Math.tan(Math.PI/n)),baseApothem=a/(2*Math.tan(Math.PI/n)),apothem=Math.hypot(h,baseApothem),lateral=n*a*apothem/2;
  const baseRadius=a/(2*Math.sin(Math.PI/n)),inradius=3*model.properties.volume/(baseArea+lateral);
  // For a right regular pyramid, the circumcenter lies on the axis but is
  // generally not halfway between apex and base plane. Its distance from the
  // base plane is h/2 - R_base^2/(2h), where R_base is the base circumradius.
  const centerToBase=Math.abs(h/2-(baseRadius*baseRadius)/(2*h));
  const circumradius=Math.hypot(baseRadius,centerToBase);
  model.properties={...model.properties,baseArea,height:h,apothem,lateral,surface:baseArea+lateral,inradius,circumradius,spaceDiagonal:Math.hypot(baseRadius,h)};return model;
}
function frustumPyramid(n,a,b,h) {
  if(!Number.isInteger(n)||n<3||n>64)throw new RangeError('Polygon side count must be an integer from 3 to 64');
  positive(h,'Height');positive(a,'Base side');positive(b,'Top side');if(b>=a)throw new RangeError('Top side must be smaller than base side');
  const low=regularPolygon(n,a,-h/2),high=regularPolygon(n,b,h/2),vertices=[...low,...high],faces=[Array.from({length:n},(_,i)=>n-1-i),Array.from({length:n},(_,i)=>n+i)];
  for(let i=0;i<n;i++)faces.push([i,(i+1)%n,(i+1)%n+n,i+n]);
  const model=polyhedron('pyramid-frustum',vertices,faces,{n,a,b,h});
  const area=(x)=>n*x*x/(4*Math.tan(Math.PI/n)),baseArea=area(a),topArea=area(b),volume=h*(baseArea+topArea+Math.sqrt(baseArea*topArea))/3,slant=Math.hypot(h,(a-b)/(2*Math.tan(Math.PI/n))),perimeter=n*a,topPerimeter=n*b,lateral=(perimeter+topPerimeter)*slant/2;
  model.properties={...model.properties,baseArea,topArea,height:h,slantHeight:slant,lateral,surface:baseArea+topArea+lateral,volume};
  return model;
}
function regularPolyhedron(type,a) {
  positive(a,'Edge length');const phi=(1+Math.sqrt(5))/2;let v=[];
  if(type==='tetrahedron')v=[[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]].map(p=>({x:p[0]*a/(2*Math.sqrt(2)),y:p[1]*a/(2*Math.sqrt(2)),z:p[2]*a/(2*Math.sqrt(2))}));
  if(type==='octahedron')v=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].map(p=>({x:p[0]*a/Math.sqrt(2),y:p[1]*a/Math.sqrt(2),z:p[2]*a/Math.sqrt(2)}));
  if(type==='icosahedron')v=[[0,1,phi],[0,-1,phi],[0,1,-phi],[0,-1,-phi],[1,phi,0],[-1,phi,0],[1,-phi,0],[-1,-phi,0],[phi,0,1],[phi,0,-1],[-phi,0,1],[-phi,0,-1]].map(p=>({x:p[0]*a/2,y:p[1]*a/2,z:p[2]*a/2}));
  if(type==='dodecahedron')v=[[1,1,1],[1,1,-1],[1,-1,1],[1,-1,-1],[-1,1,1],[-1,1,-1],[-1,-1,1],[-1,-1,-1],[0,1/phi,phi],[0,1/phi,-phi],[0,-1/phi,phi],[0,-1/phi,-phi],[1/phi,phi,0],[1/phi,-phi,0],[-1/phi,phi,0],[-1/phi,-phi,0],[phi,0,1/phi],[phi,0,-1/phi],[-phi,0,1/phi],[-phi,0,-1/phi]].map(p=>({x:p[0]*a*phi/2,y:p[1]*a*phi/2,z:p[2]*a*phi/2}));
  const faces=convexHullFaces(v),model=polyhedron(type,v,faces,{a});
  model.properties={...model.properties,circumradius:norm3(v[0]),inradius:3*model.properties.volume/model.properties.surface};return model;
}
export function createSolid(type,params={}) {
  const p=params;
  if(type==='custom-prism'){const model=createCustomPrism(p.base,p.translation);model.type=type;model.parameters={base:p.base.map(v=>({...v})),translation:{...p.translation}};return model;}
  if(type==='custom-pyramid'){const model=createCustomPyramid(p.base,p.apex);model.type=type;model.parameters={base:p.base.map(v=>({...v})),apex:{...p.apex}};return model;}
  if(type==='cube') {const a=positive(p.a??1,'Edge'),m=createCustomPrism([{x:-a/2,y:-a/2,z:-a/2},{x:a/2,y:-a/2,z:-a/2},{x:a/2,y:a/2,z:-a/2},{x:-a/2,y:a/2,z:-a/2}],{x:0,y:0,z:a});m.type='cube';m.parameters={a};m.properties={...m.properties,spaceDiagonal:a*Math.sqrt(3),circumradius:a*Math.sqrt(3)/2,inradius:a/2};return m;}
  if(type==='cuboid') {const a=positive(p.a??2,'Length'),b=positive(p.b??1.5,'Width'),c=positive(p.c??1,'Height'),m=createCustomPrism([{x:-a/2,y:-b/2,z:-c/2},{x:a/2,y:-b/2,z:-c/2},{x:a/2,y:b/2,z:-c/2},{x:-a/2,y:b/2,z:-c/2}],{x:0,y:0,z:c});m.type='cuboid';m.parameters={a,b,c};m.properties={...m.properties,spaceDiagonal:Math.hypot(a,b,c),circumradius:Math.hypot(a,b,c)/2,inradius:Math.min(a,b,c)/2};return m;}
  if(type==='prism-triangle'){const m=regularPrism(3,p.a??1,p.h??2);m.type=type;return m;}
  if(type==='prism-square'){const m=regularPrism(4,p.a??1,p.h??2);m.type=type;return m;}
  if(type==='prism-hexagon'){const m=regularPrism(6,p.a??1,p.h??2);m.type=type;return m;}
  if(type==='prism'){const m=regularPrism(p.n??5,p.a??1,p.h??2);m.type=type;return m;}
  if(type==='pyramid-triangle'){const m=regularPyramid(3,p.a??1,p.h??2);m.type=type;return m;}
  if(type==='pyramid-square'){const m=regularPyramid(4,p.a??1,p.h??2);m.type=type;return m;}
  if(type==='pyramid'){const m=regularPyramid(p.n??5,p.a??1,p.h??2);m.type=type;return m;}
  if(type==='pyramid-frustum')return frustumPyramid(p.n??4,p.a??2,p.b??1,p.h??2);
  if(['tetrahedron','octahedron','icosahedron','dodecahedron'].includes(type))return regularPolyhedron(type,p.a??1);
  if(['cylinder','oblique-cylinder','cone','truncated-cone','sphere'].includes(type)) {
    const r=positive(p.r??1,'Radius'),h=p.h==null?2:positive(p.h,'Height');
    if(type==='sphere')return {type,kind:'sphere',parameters:{r},vertices:[],edges:[],faces:[],properties:{volume:4*Math.PI*r**3/3,surface:4*Math.PI*r*r,radius:r,circumradius:r,inradius:r}};
    if(type==='cylinder'||type==='oblique-cylinder') {
      const shift=validPoint(p.shift||{x:p.shiftX??0,y:p.shiftY??0,z:p.shiftZ??h},'Cylinder translation');const slant=norm3(shift);if(slant<=1e-10||Math.abs(shift.z)<=1e-10)throw new RangeError('Cylinder translation must separate its parallel bases');const volume=Math.PI*r*r*Math.abs(shift.z);let lateral=0;const samples=2048;for(let i=0;i<samples;i++){const t=2*Math.PI*(i+.5)/samples,projection=-shift.x*Math.sin(t)+shift.y*Math.cos(t);lateral+=r*Math.sqrt(Math.max(0,slant*slant-projection*projection))*2*Math.PI/samples;}
      const verticalHeight=Math.abs(shift.z),inradius=Math.min(verticalHeight/2,r*verticalHeight/slant);
      const properties={volume,surface:2*Math.PI*r*r+lateral,lateral,radius:r,height:verticalHeight,axisLength:slant,baseArea:Math.PI*r*r,inradius};
      // An oblique cylinder with horizontally displaced parallel bases has no circumsphere:
      // a sphere cannot intersect both base planes in circles with different centers.
      if(type==='cylinder')properties.circumradius=Math.hypot(r,slant/2);
      return {type,kind:'cylinder',parameters:{r,h,shift,shiftX:shift.x,shiftY:shift.y,shiftZ:shift.z},vertices:[],edges:[],faces:[],properties};
    }
    const top=type==='truncated-cone'?(p.topRadius??r/2):0;
    if(!Number.isFinite(top)||top<0||top>=r)throw new RangeError('Top radius must be non-negative and smaller than base radius');
    const slant=Math.hypot(h,r-top),volume=Math.PI*h*(r*r+r*top+top*top)/3,lateral=Math.PI*(r+top)*slant;
    return {type,kind:'cone',parameters:{r,topRadius:top,h},vertices:[],edges:[],faces:[],properties:{volume,surface:lateral+Math.PI*(r*r+top*top),lateral,slantHeight:slant,radius:r,height:h,topRadius:top,baseArea:Math.PI*r*r,topArea:Math.PI*top*top}};
  }
  throw new RangeError('Unsupported solid type: '+type);
}
export const SOLID_CATALOG = Object.freeze([
  {id:'cube',name:'Куб',fields:['a']},{id:'cuboid',name:'Прямоугольный параллелепипед',fields:['a','b','c']},
  {id:'prism-triangle',name:'Треугольная призма',fields:['a','h']},{id:'prism-square',name:'Правильная четырёхугольная призма',fields:['a','h']},
  {id:'prism-hexagon',name:'Правильная шестиугольная призма',fields:['a','h']},{id:'prism',name:'Правильная n-угольная призма',fields:['n','a','h']},
  {id:'pyramid-triangle',name:'Треугольная пирамида',fields:['a','h']},{id:'pyramid-square',name:'Четырёхугольная пирамида',fields:['a','h']},
  {id:'pyramid',name:'Правильная n-угольная пирамида',fields:['n','a','h']},{id:'pyramid-frustum',name:'Усечённая правильная пирамида',fields:['n','a','b','h']},
  {id:'custom-prism',name:'Произвольная призма (по вершинам)',fields:['base','translation']},{id:'custom-pyramid',name:'Произвольная пирамида (по вершинам)',fields:['base','apex']},
  {id:'tetrahedron',name:'Правильный тетраэдр',fields:['a']},{id:'octahedron',name:'Октаэдр',fields:['a']},{id:'icosahedron',name:'Икосаэдр',fields:['a']},{id:'dodecahedron',name:'Додекаэдр',fields:['a']},
  {id:'cylinder',name:'Цилиндр',fields:['r','h']},{id:'oblique-cylinder',name:'Наклонный цилиндр',fields:['r','shiftX','shiftY','shiftZ']},
  {id:'cone',name:'Конус',fields:['r','h']},{id:'truncated-cone',name:'Усечённый конус',fields:['r','topRadius','h']},{id:'sphere',name:'Шар / сфера',fields:['r']}
]);
