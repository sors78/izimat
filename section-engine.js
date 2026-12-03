import earcut from 'earcut';
/* IZIMAT 3.0 PRO — geometric sections. */
import { add3, sub3, scale3, dot3, cross3, norm3, normalize3, signedDistanceToPlane } from './spatial-engine.js';
import { planeLocalBasis } from './plane-engine.js';
const unique=(points,tol)=>points.filter((p,i)=>points.findIndex(q=>norm3(sub3(p,q))<=tol)===i);
const polygonArea=(pts)=>{if(pts.length<3)return 0;let s={x:0,y:0,z:0};for(let i=0;i<pts.length;i++)s=add3(s,cross3(pts[i],pts[(i+1)%pts.length]));return norm3(s)/2;};
const perimeter=pts=>pts.reduce((s,p,i)=>s+norm3(sub3(p,pts[(i+1)%pts.length])),0);
function orderOnPlane(points,plane) {
  const basis=planeLocalBasis(plane),center=scale3(points.reduce((s,p)=>add3(s,p),{x:0,y:0,z:0}),1/points.length);
  return points.slice().sort((a,b)=>{
    const pa=sub3(a,center),pb=sub3(b,center);
    return Math.atan2(dot3(pa,basis.v),dot3(pa,basis.u))-Math.atan2(dot3(pb,basis.v),dot3(pb,basis.u));
  });
}
export function intersectPolyhedron(polyhedron,plane,tolerance=1e-8) {
  if(!polyhedron||!Array.isArray(polyhedron.vertices)||!Array.isArray(polyhedron.edges))throw new TypeError('Expected a polyhedron with vertices and edges');
  const values=polyhedron.vertices.map(p=>signedDistanceToPlane(p,plane)),points=[];
  for(let i=0;i<values.length;i++)if(Math.abs(values[i])<=tolerance)points.push(polyhedron.vertices[i]);
  for(const [a,b] of polyhedron.edges) {
    const da=values[a],db=values[b];
    if((da< -tolerance&&db>tolerance)||(da>tolerance&&db< -tolerance)) {
      const t=da/(da-db);points.push(add3(polyhedron.vertices[a],scale3(sub3(polyhedron.vertices[b],polyhedron.vertices[a]),t)));
    }
  }
  const clean=unique(points,tolerance*10);
  if(clean.length<3)return {kind:clean.length?'degenerate':'empty',vertices:clean,edges:[],area:0,perimeter:clean.length===2?norm3(sub3(clean[0],clean[1])):0};
  const ordered=orderOnPlane(clean,plane),edges=ordered.map((p,i)=>[p,ordered[(i+1)%ordered.length]]);
  return {kind:'polygon',vertices:ordered,edges,area:polygonArea(ordered),perimeter:perimeter(ordered)};
}
export function triangulateSection(section,plane) {
  if(!section||!Array.isArray(section.vertices)||section.vertices.length<3) return {vertices:[],triangles:[]};
  const basis=planeLocalBasis(plane),center=scale3(section.vertices.reduce((s,p)=>add3(s,p),{x:0,y:0,z:0}),1/section.vertices.length);
  const flat=[];
  for(const p of section.vertices){const d=sub3(p,center);flat.push(dot3(d,basis.u),dot3(d,basis.v));}
  const indices=earcut(flat);
  const triangles=[];
  for(let i=0;i<indices.length;i+=3)triangles.push([indices[i],indices[i+1],indices[i+2]]);
  return {vertices:section.vertices.map(p=>({...p})),triangles,coordinates:flat};
}
export function intersectSphere(sphere,plane,tolerance=1e-9) {
  const center=sphere.center||{x:0,y:0,z:0},radius=sphere.parameters?.r??sphere.radius;
  if(!(radius>0))throw new RangeError('Sphere radius must be positive');
  const distance=signedDistanceToPlane(center,plane);
  if(Math.abs(distance)>radius+tolerance)return {kind:'empty',vertices:[],area:0,perimeter:0};
  const r=Math.sqrt(Math.max(0,radius*radius-distance*distance));
  const basis=planeLocalBasis(plane),origin=sub3(center,scale3(plane.normal,distance));
  if(r<=tolerance)return {kind:'point',center:origin,radius:0,area:0,perimeter:0};
  return {kind:'circle',center:origin,radius:r,area:Math.PI*r*r,perimeter:2*Math.PI*r,basis};
}
export function intersectCylinder(cylinder,plane,tolerance=1e-8,samples=180) {
  const r=cylinder.parameters?.r??cylinder.radius,h=cylinder.parameters?.h??cylinder.height;
  const shift=cylinder.parameters?.shift||{x:0,y:0,z:h};
  const axis=normalize3(shift),base=cylinder.parameters?.origin||{x:0,y:0,z:0},length=norm3(shift);
  const n=plane.normal,axisDot=dot3(n,axis),signed=signedDistanceToPlane(base,plane);
  if(Math.abs(Math.abs(axisDot)-1)<=tolerance) {
    const along=-signed/axisDot;
    if(along< -tolerance||along>length+tolerance)return {kind:'empty'};
    const center=add3(base,scale3(axis,along));
    return {kind:'circle',center,radius:r,area:Math.PI*r*r,perimeter:2*Math.PI*r};
  }
  if(Math.abs(axisDot)<=tolerance) {
    const radialDistance=Math.abs(signed);
    if(radialDistance>r+tolerance)return {kind:'empty'};
    const halfWidth=Math.sqrt(Math.max(0,r*r-radialDistance*radialDistance)),width=2*halfWidth;
    const center=sub3(base,scale3(n,signed)),chord=normalize3(cross3(axis,n)),low=add3(center,scale3(chord,-halfWidth)),high=add3(center,scale3(chord,halfWidth));
    const vertices=[low,high,add3(high,shift),add3(low,shift)];
    return {kind:'rectangle',vertices,width,height:length,area:width*length,perimeter:2*(width+length),exact:true};
  }
  const seed=Math.abs(axis.x)<0.8?{x:1,y:0,z:0}:{x:0,y:1,z:0},radialU=normalize3(cross3(axis,seed)),radialV=normalize3(cross3(axis,radialU)),points=[];
  for(let i=0;i<samples;i++){
    const t=2*Math.PI*i/samples,radial=add3(scale3(radialU,r*Math.cos(t)),scale3(radialV,r*Math.sin(t)));
    const denom=axisDot,along=-(dot3(n,add3(base,radial))+plane.D)/denom;
    if(along>=-tolerance&&along<=norm3(shift)+tolerance)points.push(add3(add3(base,radial),scale3(axis,along)));
  }
  if(points.length<3)return {kind:'partial',vertices:points,exact:false};
  if(points.length<samples*.98)return {kind:'partial',vertices:points,exact:false,reason:'Плоскость пересекает боковую поверхность и одно из оснований'};
  const area=polygonArea(points),perimeterValue=perimeter(points);
  return {kind:'curve',vertices:points,area,perimeter:perimeterValue,exact:false};
}
export function intersectCone(cone,plane,tolerance=1e-8,samples=240) {
  const r=cone.parameters?.r??cone.radius,h=cone.parameters?.h??cone.height,top=cone.parameters?.topRadius??0;
  const points=[],slope=(top-r)/h,n=plane.normal;
  for(let i=0;i<samples;i++){
    const t=2*Math.PI*i/samples,denom=n.z+slope*(n.x*Math.cos(t)+n.y*Math.sin(t));
    if(Math.abs(denom)<=tolerance)continue;
    const z=-(plane.D+r*(n.x*Math.cos(t)+n.y*Math.sin(t)))/denom;
    if(z>=-tolerance&&z<=h+tolerance){const radius=r+slope*z;points.push({x:radius*Math.cos(t),y:radius*Math.sin(t),z});}
  }
  if(points.length<3)return {kind:points.length?'partial':'empty',vertices:points,exact:false};
  if(points.length<samples*.98)return {kind:'partial',vertices:points,exact:false,reason:'Секущая плоскость ограничивает боковую поверхность и основание'};
  return {kind:'curve',vertices:points,area:polygonArea(points),perimeter:perimeter(points),exact:false};
}
export function intersectCurvedSolid(solid,plane,options={}) {
  if(solid.kind==='sphere')return intersectSphere(solid,plane,options.tolerance);
  if(solid.kind==='cylinder')return intersectCylinder(solid,plane,options.tolerance,options.samples);
  if(solid.kind==='cone')return intersectCone(solid,plane,options.tolerance,options.samples);
  throw new RangeError('Curved section is not supported for this solid');
}
