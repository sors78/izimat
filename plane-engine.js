/* IZIMAT 3.0 PRO — plane construction and relations. */
import { planeFromEquation, planeFromPoints, planeFromPointNormal, planeFromPointDirections, planePlaneIntersection, linePlaneIntersection, distancePointPlane, solveThreePlaneSystem, angleBetween3, dot3, cross3, norm3, normalize3 } from './spatial-engine.js';
export const createPlaneByEquation=(A,B,C,D)=>planeFromEquation(A,B,C,D);
export const createPlaneByPoints=(A,B,C)=>planeFromPoints(A,B,C);
export const createPlaneByPointNormal=(point,normal)=>planeFromPointNormal(point,normal);
export const createPlaneByPointDirections=(point,u,v)=>planeFromPointDirections(point,u,v);
export function comparePlanes(first,second,tolerance=1e-9) {
  const relation=planePlaneIntersection(first,second,tolerance);
  const angle=Math.acos(Math.max(-1,Math.min(1,Math.abs(dot3(first.normal,second.normal)))));
  return {...relation,angle,distance:relation.relation==='parallel'?Math.abs(first.D-(dot3(first.normal,second.normal)>=0?second.D:-second.D)):0};
}
export function compareLinePlane(line,plane,tolerance=1e-9) {
  const intersection=linePlaneIntersection(line,plane,tolerance);
  const angle=Math.asin(Math.max(-1,Math.min(1,Math.abs(dot3(plane.normal,line.direction)))));
  return {...intersection,angle,distance:intersection.relation==='parallel'?distancePointPlane(line.point,plane):0};
}
export function planeLocalBasis(plane) {
  const n=normalize3(plane.normal),axis=Math.abs(n.x)<0.8?{x:1,y:0,z:0}:{x:0,y:1,z:0};
  const u=normalize3(cross3(n,axis)),v=normalize3(cross3(n,u));
  const origin={x:-plane.D*n.x,y:-plane.D*n.y,z:-plane.D*n.z};
  return {origin,u,v,n};
}
export function projectToPlaneCoordinates(point,plane) {
  const b=planeLocalBasis(plane),d={x:point.x-b.origin.x,y:point.y-b.origin.y,z:point.z-b.origin.z};
  return {x:d.x*b.u.x+d.y*b.u.y+d.z*b.u.z,y:d.x*b.v.x+d.y*b.v.y+d.z*b.v.z};
}

/** Full three-plane classification with rank-aware handling of dependent equations. */
export function solveThreePlanes(first, second, third, tolerance = 1e-9) {
  return solveThreePlaneSystem(first, second, third, tolerance);
}
