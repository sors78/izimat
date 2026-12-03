/* IZIMAT 3.0 PRO — spatial analytic geometry. DOM-independent. */
import { orient2d, orient3d, incircle, insphere } from 'robust-predicates';
import { vec3 } from 'gl-matrix';

export const DEFAULT_TOLERANCE = 1e-9;
const finite = (n, name) => { if (!Number.isFinite(n)) throw new TypeError(name + ' must be finite'); return n; };
const point = (p, name) => {
  if (!p || typeof p !== 'object') throw new TypeError(name + ' must be a point');
  return { x: finite(p.x, name + '.x'), y: finite(p.y, name + '.y'), z: finite(p.z, name + '.z') };
};
const vector = point;
const sq = n => n * n;
export const add3 = (a,b) => ({x:a.x+b.x,y:a.y+b.y,z:a.z+b.z});
export const sub3 = (a,b) => ({x:a.x-b.x,y:a.y-b.y,z:a.z-b.z});
export const scale3 = (a,k) => ({x:a.x*k,y:a.y*k,z:a.z*k});
export const dot3 = (a,b) => a.x*b.x+a.y*b.y+a.z*b.z;
export const cross3 = (a,b) => ({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
export const normSq3 = a => dot3(a,a);
export const norm3 = a => Math.sqrt(normSq3(a));
export const distance3 = (a,b) => norm3(sub3(a,b));
export function normalize3(a, tolerance=DEFAULT_TOLERANCE) {
  const n=norm3(a); if(n<=tolerance) throw new RangeError('Cannot normalize a zero-length vector');
  return scale3(a,1/n);
}
export function angleBetween3(a,b,tolerance=DEFAULT_TOLERANCE) {
  const na=norm3(a),nb=norm3(b);
  if(na<=tolerance||nb<=tolerance) throw new RangeError('Angle requires non-zero vectors');
  return Math.acos(Math.max(-1,Math.min(1,dot3(a,b)/(na*nb))));
}
export const almostEqual3 = (a,b,tolerance=DEFAULT_TOLERANCE) => distance3(a,b)<=tolerance*Math.max(1,norm3(a),norm3(b));
export const midpoint3 = (a,b) => scale3(add3(a,b),0.5);
export function divideSegment3(a,b,ratio) {
  finite(ratio,'ratio'); if(ratio<0) throw new RangeError('ratio must be non-negative');
  return add3(a,scale3(sub3(b,a),ratio/(1+ratio)));
}
export function orientation2D(a,b,c) { return orient2d(a.x,a.y,b.x,b.y,c.x,c.y); }
export function orientation3D(a,b,c,d) { return -orient3d(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z,d.x,d.y,d.z); }
export function inCircle2D(a,b,c,p) { return incircle(a.x,a.y,b.x,b.y,c.x,c.y,p.x,p.y); }
export function inSphere3D(a,b,c,d,p) { return insphere(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z,d.x,d.y,d.z,p.x,p.y,p.z); }

export function planeFromEquation(A,B,C,D,tolerance=DEFAULT_TOLERANCE) {
  [A,B,C,D].forEach((v,i)=>finite(v,['A','B','C','D'][i]));
  const length=Math.hypot(A,B,C);
  if(length<=tolerance) throw new RangeError('Plane normal cannot be zero');
  return {normal:{x:A/length,y:B/length,z:C/length},D:D/length,source:'equation'};
}
export function planeFromPointNormal(origin,normal,tolerance=DEFAULT_TOLERANCE) {
  origin=point(origin,'origin'); normal=normalize3(vector(normal,'normal'),tolerance);
  return {normal,D:-dot3(normal,origin),source:'point-normal'};
}
export function planeFromPoints(a,b,c,tolerance=DEFAULT_TOLERANCE) {
  a=point(a,'A'); b=point(b,'B'); c=point(c,'C');
  const n=cross3(sub3(b,a),sub3(c,a));
  if(norm3(n)<=tolerance) throw new RangeError('Three points must not be collinear');
  return planeFromPointNormal(a,n,tolerance);
}
export function planeFromPointDirections(origin,u,v,tolerance=DEFAULT_TOLERANCE) {
  return planeFromPointNormal(origin,cross3(u,v),tolerance);
}
export const signedDistanceToPlane = (p,plane) => dot3(plane.normal,p)+plane.D;
export const distancePointPlane = (p,plane) => Math.abs(signedDistanceToPlane(p,plane));
export function classifyPointPlane(p,plane,tolerance=DEFAULT_TOLERANCE) {
  const distance=signedDistanceToPlane(p,plane);
  if(Math.abs(distance)<=tolerance) return {relation:'on-plane',distance:0};
  const reference=plane.normal;
  const anchor=scale3(reference,-plane.D);
  const u=Math.abs(reference.x)<0.8?{x:1,y:0,z:0}:{x:0,y:1,z:0};
  const v=normalize3(cross3(reference,u));
  const w=cross3(reference,v);
  const b=add3(anchor,v),c=add3(anchor,w);
  const robust=orientation3D(anchor,b,c,p);
  return {relation:distance>0?'positive':'negative',distance,orientation:Math.sign(robust)};
}
export function projectPointToPlane(p,plane) {
  return sub3(p,scale3(plane.normal,signedDistanceToPlane(p,plane)));
}
export function reflectPointAcrossPlane(p,plane) {
  return sub3(p,scale3(plane.normal,2*signedDistanceToPlane(p,plane)));
}
export function projectPointToLine(p,line) {
  const d=line.direction,den=normSq3(d); if(den<=DEFAULT_TOLERANCE**2) throw new RangeError('Line direction cannot be zero');
  const t=dot3(sub3(p,line.point),d)/den; return add3(line.point,scale3(d,t));
}
export function lineFromPoints(a,b,tolerance=DEFAULT_TOLERANCE) {
  a=point(a,'A');b=point(b,'B');const d=sub3(b,a);
  if(norm3(d)<=tolerance) throw new RangeError('A line requires two distinct points');
  return {point:a,direction:normalize3(d),source:'two-points'};
}
export function lineFromPointDirection(p,d,tolerance=DEFAULT_TOLERANCE) {
  return {point:point(p,'point'),direction:normalize3(vector(d,'direction'),tolerance),source:'point-direction'};
}
export function linePointAt(line,t) { finite(t,'parameter'); return add3(line.point,scale3(line.direction,t)); }
export function distancePointLine(p,line) { return distance3(p,projectPointToLine(p,line)); }
export function lineRelation(first,second,tolerance=DEFAULT_TOLERANCE) {
  const u=first.direction,v=second.direction,w=sub3(first.point,second.point);
  const a=dot3(u,u),b=dot3(u,v),c=dot3(v,v),d=dot3(u,w),e=dot3(v,w),den=a*c-b*b;
  if(den<=tolerance*tolerance*a*c) {
    const dist=norm3(cross3(w,u))/Math.sqrt(a);
    return dist<=tolerance?{relation:'coincident',distance:0}:{relation:'parallel',distance:dist};
  }
  const t=(b*e-c*d)/den,s=(a*e-b*d)/den;
  const p1=add3(first.point,scale3(u,t)),p2=add3(second.point,scale3(v,s));
  const dist=distance3(p1,p2);
  if(dist<=tolerance) return {relation:'intersecting',point:midpoint3(p1,p2),distance:0};
  return {relation:'skew',distance:dist,closestPoints:[p1,p2],parameters:[t,s]};
}
export function linePlaneIntersection(line,plane,tolerance=DEFAULT_TOLERANCE) {
  const denominator=dot3(plane.normal,line.direction),numerator=-signedDistanceToPlane(line.point,plane);
  if(Math.abs(denominator)<=tolerance) return Math.abs(numerator)<=tolerance?{relation:'contained'}:{relation:'parallel'};
  const t=numerator/denominator; return {relation:'intersecting',point:linePointAt(line,t),parameter:t};
}
export function planePlaneIntersection(p1,p2,tolerance=DEFAULT_TOLERANCE) {
  const direction=cross3(p1.normal,p2.normal),length=normSq3(direction);
  if(length<=tolerance*tolerance) {
    const alignedD=dot3(p1.normal,p2.normal)>=0?p2.D:-p2.D;
    const distance=Math.abs(p1.D-alignedD);
    return distance<=tolerance?{relation:'coincident'}:{relation:'parallel',distance};
  }
  const c1=-p1.D,c2=-p2.D;
  const point=scale3(add3(scale3(cross3(p2.normal,direction),c1),scale3(cross3(direction,p1.normal),c2)),1/length);
  return {relation:'intersecting',line:{point,direction:normalize3(direction)}};
}
export function threePlaneIntersection(p1,p2,p3,tolerance=DEFAULT_TOLERANCE) {
  const n1=p1.normal,n2=p2.normal,n3=p3.normal;
  const c23=cross3(n2,n3),c31=cross3(n3,n1),c12=cross3(n1,n2),det=dot3(n1,c23);
  if(Math.abs(det)<=tolerance) {
    const pair=planePlaneIntersection(p1,p2,tolerance);
    if(pair.relation==='coincident'&&planePlaneIntersection(p1,p3,tolerance).relation==='coincident') return {relation:'coincident'};
    return {relation:'no-unique-intersection'};
  }
  const point=scale3(add3(add3(scale3(c23,-p1.D),scale3(c31,-p2.D)),scale3(c12,-p3.D)),1/det);
  return {relation:'unique',point};
}
export function distanceParallelPlanes(p1,p2,tolerance=DEFAULT_TOLERANCE) {
  if(norm3(cross3(p1.normal,p2.normal))>tolerance) throw new RangeError('Planes are not parallel');
  return Math.abs(p1.D-(dot3(p1.normal,p2.normal)>=0?p2.D:-p2.D));
}
export function transformPoint3(p,matrix) {
  if(!matrix||matrix.length!==16) throw new TypeError('Expected a 4x4 column-major matrix');
  const out=new Float64Array(3),input=new Float64Array([p.x,p.y,p.z]);
  vec3.transformMat4(out,input,matrix);
  return {x:out[0],y:out[1],z:out[2]};
}


/* Additional robust spatial predicates and relation helpers (3.0 foundation). */
export function vectorsParallel3(a, b, tolerance = DEFAULT_TOLERANCE) {
  const na = norm3(a), nb = norm3(b);
  if (na <= tolerance || nb <= tolerance) return false;
  return norm3(cross3(a, b)) <= tolerance * na * nb;
}
export function vectorsPerpendicular3(a, b, tolerance = DEFAULT_TOLERANCE) {
  const na = norm3(a), nb = norm3(b);
  if (na <= tolerance || nb <= tolerance) return false;
  return Math.abs(dot3(a, b)) <= tolerance * na * nb;
}
export function areCollinear3(a, b, c, tolerance = DEFAULT_TOLERANCE) {
  const ab = sub3(point(b, 'B'), point(a, 'A'));
  const ac = sub3(point(c, 'C'), point(a, 'A'));
  const scale = norm3(ab) * norm3(ac);
  if (scale <= tolerance * tolerance) return true;
  return norm3(cross3(ab, ac)) <= tolerance * scale;
}
export function areCoplanar3(a, b, c, d, tolerance = DEFAULT_TOLERANCE) {
  const ab = sub3(point(b, 'B'), point(a, 'A'));
  const ac = sub3(point(c, 'C'), point(a, 'A'));
  const ad = sub3(point(d, 'D'), point(a, 'A'));
  const scale = norm3(ab) * norm3(ac) * norm3(ad);
  if (scale <= tolerance * tolerance * tolerance) return true;
  return Math.abs(dot3(ab, cross3(ac, ad))) <= tolerance * scale;
}
export function orientedVolume6(u, v, w) { return dot3(u, cross3(v, w)); }
/** Signed volume uses the usual right-handed coordinate convention; robust-predicates orient3d has the opposite sign. */
export function signedTetrahedronVolume(a, b, c, d) { return -orientation3D(a, b, c, d) / 6; }
export function pointOnLine3(p, line, tolerance = DEFAULT_TOLERANCE) {
  p = point(p, 'point');
  const direction = vector(line?.direction, 'line.direction');
  const origin = point(line?.point, 'line.point');
  const length = norm3(direction);
  if (length <= tolerance) throw new RangeError('Line direction cannot be zero');
  const distance = norm3(cross3(sub3(p, origin), direction)) / length;
  return distance <= tolerance * Math.max(1, distance3(p, origin));
}
export function pointOnPlane3(p, plane, tolerance = DEFAULT_TOLERANCE) {
  p = point(p, 'point');
  if (!plane?.normal || !Number.isFinite(plane.D)) throw new TypeError('Invalid plane');
  const n = vector(plane.normal, 'plane.normal');
  const length = norm3(n);
  if (length <= tolerance) throw new RangeError('Plane normal cannot be zero');
  const signed = (dot3(n, p) + plane.D) / length;
  return Math.abs(signed) <= tolerance * Math.max(1, norm3(p), Math.abs(plane.D) / length);
}
export function angleBetweenLines3(first, second, tolerance = DEFAULT_TOLERANCE) {
  const a = vector(first?.direction, 'first.direction');
  const b = vector(second?.direction, 'second.direction');
  const na = norm3(a), nb = norm3(b);
  if (na <= tolerance || nb <= tolerance) throw new RangeError('Line directions must be non-zero');
  const cosine = Math.abs(dot3(a, b)) / (na * nb);
  return Math.acos(Math.max(-1, Math.min(1, cosine)));
}
export function angleBetweenPlanes3(first, second, tolerance = DEFAULT_TOLERANCE) {
  const a = vector(first?.normal, 'first.normal');
  const b = vector(second?.normal, 'second.normal');
  const na = norm3(a), nb = norm3(b);
  if (na <= tolerance || nb <= tolerance) throw new RangeError('Plane normals must be non-zero');
  const cosine = Math.abs(dot3(a, b)) / (na * nb);
  return Math.acos(Math.max(-1, Math.min(1, cosine)));
}
export function planesParallel3(first, second, tolerance = DEFAULT_TOLERANCE) {
  const a = norm3(first.normal), b = norm3(second.normal);
  if (a <= tolerance || b <= tolerance) throw new RangeError('Plane normals must be non-zero');
  return norm3(cross3(first.normal, second.normal)) <= tolerance * a * b;
}
export function planesPerpendicular3(first, second, tolerance = DEFAULT_TOLERANCE) {
  return vectorsPerpendicular3(first.normal, second.normal, tolerance);
}
export function distanceBetweenLines3(first, second, tolerance = DEFAULT_TOLERANCE) {
  if (norm3(first?.direction) <= tolerance || norm3(second?.direction) <= tolerance) {
    throw new RangeError('Line directions must be non-zero');
  }
  return lineRelation(first, second, tolerance).distance;
}
function matrixRank(input, tolerance) {
  const a = input.map(row => row.slice());
  const rows = a.length, cols = a[0]?.length ?? 0;
  let rank = 0;
  for (let col = 0; col < cols && rank < rows; col++) {
    let pivot = rank;
    for (let row = rank + 1; row < rows; row++) {
      if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    }
    const columnScale = Math.max(1, ...a.map(row => Math.abs(row[col])));
    if (Math.abs(a[pivot][col]) <= tolerance * columnScale) continue;
    [a[rank], a[pivot]] = [a[pivot], a[rank]];
    const divisor = a[rank][col];
    for (let j = col; j < cols; j++) a[rank][j] /= divisor;
    for (let row = 0; row < rows; row++) {
      if (row === rank) continue;
      const factor = a[row][col];
      for (let j = col; j < cols; j++) a[row][j] -= factor * a[rank][j];
    }
    rank++;
  }
  return rank;
}
/** Classifies three plane equations: one point, infinitely many points, or no common point. */
export function solveThreePlaneSystem(first, second, third, tolerance = DEFAULT_TOLERANCE) {
  if (!Number.isFinite(tolerance) || tolerance <= 0) throw new RangeError('Tolerance must be positive and finite');
  const rows = [first, second, third].map((plane, index) => {
    const n = vector(plane?.normal, `plane${index + 1}.normal`);
    const length = norm3(n);
    if (length <= tolerance || !Number.isFinite(plane.D)) throw new TypeError('Invalid plane equation');
    return [n.x / length, n.y / length, n.z / length, -plane.D / length];
  });
  const coefficientRank = matrixRank(rows.map(row => row.slice(0, 3)), tolerance);
  const augmentedRank = matrixRank(rows, tolerance);
  if (augmentedRank > coefficientRank) return { relation: 'none', dimension: -1 };
  if (coefficientRank < 3) return { relation: 'multiple', dimension: 3 - coefficientRank };
  const a = rows.map(row => row.slice());
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let row = col + 1; row < 3; row++) {
      if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row;
    }
    if (Math.abs(a[pivot][col]) <= tolerance) return { relation: 'none', dimension: -1 };
    [a[col], a[pivot]] = [a[pivot], a[col]];
    const divisor = a[col][col];
    for (let j = col; j < 4; j++) a[col][j] /= divisor;
    for (let row = 0; row < 3; row++) {
      if (row === col) continue;
      const factor = a[row][col];
      for (let j = col; j < 4; j++) a[row][j] -= factor * a[col][j];
    }
  }
  const result = { x: a[0][3], y: a[1][3], z: a[2][3] };
  return {
    relation: 'unique', dimension: 0, point: result,
    residuals: rows.map(([x, y, z, d]) => x * result.x + y * result.y + z * result.z - d)
  };
}
