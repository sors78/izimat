import earcut from 'earcut';
/* IZIMAT 3.0 PRO — geometric sections. */
import { add3, sub3, scale3, dot3, cross3, norm3, normalize3, signedDistanceToPlane } from './spatial-engine.js';
import { planeLocalBasis, projectToPlaneCoordinates } from './plane-engine.js';

const unique = (points, tolerance) => points.filter((point, index) =>
  points.findIndex(candidate => norm3(sub3(point, candidate)) <= tolerance) === index
);
const polygonArea = points => {
  if (points.length < 3) return 0;
  // Translate the polygon to a local origin before summing triangle areas.
  // This avoids cancellation when a small section is far from world origin.
  const origin = points[0];
  let sum = { x: 0, y: 0, z: 0 };
  for (let i = 1; i < points.length - 1; i++) {
    sum = add3(sum, cross3(sub3(points[i], origin), sub3(points[i + 1], origin)));
  }
  return norm3(sum) / 2;
};
const perimeter = points => points.reduce(
  (sum, point, index) => sum + norm3(sub3(point, points[(index + 1) % points.length])), 0
);

function normalizedPlane(plane) {
  if (!plane?.normal || ![plane.normal.x, plane.normal.y, plane.normal.z, plane.D].every(Number.isFinite)) {
    throw new TypeError('Expected a plane with finite normal and D');
  }
  const length = norm3(plane.normal);
  if (!(length > 0)) throw new RangeError('Plane normal cannot be zero');
  return {
    ...plane,
    normal: scale3(plane.normal, 1 / length),
    D: plane.D / length
  };
}

function orderOnPlane(points, plane) {
  const basis = planeLocalBasis(plane);
  const center = scale3(points.reduce((sum, point) => add3(sum, point), { x: 0, y: 0, z: 0 }), 1 / points.length);
  return points.slice().sort((a, b) => {
    const pa = sub3(a, center), pb = sub3(b, center);
    return Math.atan2(dot3(pa, basis.v), dot3(pa, basis.u))
      - Math.atan2(dot3(pb, basis.v), dot3(pb, basis.u));
  });
}

/**
 * Intersect a convex polyhedron with a plane.
 * Distances are measured against a normalized plane; tolerance is scale-aware.
 * Degenerate point/edge contacts are returned explicitly and coplanar faces
 * retain the polygon shape while exposing relation: 'coplanar-face'.
 */
export function intersectPolyhedron(polyhedron, plane, tolerance = 1e-8) {
  if (!polyhedron || !Array.isArray(polyhedron.vertices) || !Array.isArray(polyhedron.edges)) {
    throw new TypeError('Expected a polyhedron with vertices and edges');
  }
  if (!Number.isFinite(tolerance) || tolerance <= 0) {
    throw new RangeError('Tolerance must be positive and finite');
  }
  if (polyhedron.vertices.some(point => !point || ![point.x, point.y, point.z].every(Number.isFinite))) {
    throw new TypeError('Polyhedron vertices must contain finite coordinates');
  }
  const normalized = normalizedPlane(plane);
  const bounds = polyhedron.vertices.reduce((box, point) => ({
    min: { x: Math.min(box.min.x, point.x), y: Math.min(box.min.y, point.y), z: Math.min(box.min.z, point.z) },
    max: { x: Math.max(box.max.x, point.x), y: Math.max(box.max.y, point.y), z: Math.max(box.max.z, point.z) }
  }), {
    min: { x: Infinity, y: Infinity, z: Infinity },
    max: { x: -Infinity, y: -Infinity, z: -Infinity }
  });
  const extent = norm3(sub3(bounds.max, bounds.min));
  const coordinateMagnitude = Math.max(0, ...polyhedron.vertices.map(point =>
    Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z))
  ));
  // Relative tolerance follows the body's size, not its distance from the origin.
  // The second term accounts only for floating-point resolution at large coordinates.
  const epsilon = Math.max(tolerance * extent, Number.EPSILON * coordinateMagnitude * 8);
  const distances = polyhedron.vertices.map(point => signedDistanceToPlane(point, normalized));
  const points = [];

  for (let index = 0; index < distances.length; index++) {
    if (Math.abs(distances[index]) <= epsilon) points.push(polyhedron.vertices[index]);
  }

  for (const edge of polyhedron.edges) {
    if (!Array.isArray(edge) || edge.length !== 2 ||
        !edge.every(index => Number.isInteger(index) && index >= 0 && index < distances.length)) {
      throw new TypeError('Polyhedron edges must reference two existing vertices');
    }
    const [a, b] = edge;
    const da = distances[a], db = distances[b];
    if ((da < -epsilon && db > epsilon) || (da > epsilon && db < -epsilon)) {
      const ratio = da / (da - db);
      points.push(add3(
        polyhedron.vertices[a],
        scale3(sub3(polyhedron.vertices[b], polyhedron.vertices[a]), ratio)
      ));
    }
  }

  const clean = unique(points, epsilon);
  if (clean.length === 0) {
    return { kind: 'empty', relation: 'disjoint', vertices: [], edges: [], area: 0, perimeter: 0 };
  }
  if (clean.length === 1) {
    return { kind: 'degenerate', relation: 'point-contact', vertices: clean, edges: [], area: 0, perimeter: 0 };
  }
  if (clean.length === 2) {
    const length = norm3(sub3(clean[0], clean[1]));
    return { kind: 'degenerate', relation: 'edge-contact', vertices: clean, edges: [[clean[0], clean[1]]], area: 0, perimeter: length };
  }

  const ordered = orderOnPlane(clean, normalized);
  const area = polygonArea(ordered);
  if (!(area > epsilon * epsilon) || !Number.isFinite(area)) {
    return {
      kind: 'degenerate', relation: 'collinear-contact', vertices: ordered,
      edges: [], area: 0, perimeter: perimeter(ordered)
    };
  }

  const coplanarFace = Array.isArray(polyhedron.faces) && polyhedron.faces.some(face =>
    Array.isArray(face) && face.length >= 3 &&
    face.every(index => Number.isInteger(index) && index >= 0 && index < distances.length &&
      Math.abs(distances[index]) <= epsilon)
  );
  const edges = ordered.map((point, index) => [point, ordered[(index + 1) % ordered.length]]);
  return {
    kind: 'polygon',
    relation: coplanarFace ? 'coplanar-face' : 'proper-section',
    vertices: ordered,
    edges,
    area,
    perimeter: perimeter(ordered)
  };
}

export function intersectSphere(sphere,plane,tolerance=1e-9) {
  const center=sphere.center||{x:0,y:0,z:0},radius=sphere.parameters?.r??sphere.radius;
  if(!(radius>0))throw new RangeError('Sphere radius must be positive');
  if(!Number.isFinite(tolerance)||tolerance<=0)throw new RangeError('Tolerance must be positive and finite');
  plane=normalizedPlane(plane);
  const distance=signedDistanceToPlane(center,plane);
  if(Math.abs(distance)>radius+tolerance)return {kind:'empty',vertices:[],area:0,perimeter:0};
  const r=Math.sqrt(Math.max(0,radius*radius-distance*distance));
  const basis=planeLocalBasis(plane),origin=sub3(center,scale3(plane.normal,distance));
  if(r<=tolerance)return {kind:'point',center:origin,radius:0,area:0,perimeter:0};
  return {kind:'circle',center:origin,radius:r,area:Math.PI*r*r,perimeter:2*Math.PI*r,basis};
}
function circleChordInPlane(center,radius,plane,axis,tolerance=1e-8) {
  const n=plane.normal,radial=sub3(n,scale3(axis,dot3(n,axis))),radialLength=norm3(radial);
  if(radialLength<=tolerance)return null;
  const offset=signedDistanceToPlane(center,plane)/radialLength;
  if(Math.abs(offset)>radius+tolerance)return [];
  const half=Math.sqrt(Math.max(0,radius*radius-offset*offset)),radialUnit=scale3(radial,1/radialLength),tangent=normalize3(cross3(axis,radialUnit));
  const foot=sub3(center,scale3(radialUnit,offset));
  if(half<=tolerance)return [foot];
  return [sub3(foot,scale3(tangent,half)),add3(foot,scale3(tangent,half))];
}
function horizontalCircleChord(z,radius,plane,tolerance=1e-8) {
  const n=plane.normal,normXY=Math.hypot(n.x,n.y),signed=n.z*z+plane.D;
  if(normXY<=tolerance)return Math.abs(signed)<=tolerance?null:[];
  const offset=signed/normXY;
  if(Math.abs(offset)>radius+tolerance)return [];
  const half=Math.sqrt(Math.max(0,radius*radius-offset*offset)),normal={x:n.x/normXY,y:n.y/normXY,z:0},tangent={x:-normal.y,y:normal.x,z:0};
  const foot={x:-normal.x*offset,y:-normal.y*offset,z};
  if(half<=tolerance)return [foot];
  return [sub3(foot,scale3(tangent,half)),add3(foot,scale3(tangent,half))];
}
function curveResult(points,plane,reason='') {
  const clean=unique(points,1e-7);
  if(clean.length<3)return {kind:clean.length?'partial':'empty',vertices:clean,exact:false,reason};
  const ordered=orderOnPlane(clean,plane);
  return {kind:'curve',vertices:ordered,area:polygonArea(ordered),perimeter:perimeter(ordered),exact:false,approximation:'sampled-boundary'};
}
export function intersectCylinder(cylinder,plane,tolerance=1e-8,samples=360) {
  if(!Number.isFinite(tolerance)||tolerance<=0)throw new RangeError('Tolerance must be positive and finite');
  if(!Number.isInteger(samples)||samples<12)throw new RangeError('Samples must be an integer of at least 12');
  plane=normalizedPlane(plane);
  const r=cylinder.parameters?.r??cylinder.radius,h=cylinder.parameters?.h??cylinder.height;
  if(!(r>0))throw new RangeError('Cylinder radius must be positive');
  const shift=cylinder.parameters?.shift||{x:0,y:0,z:h},length=norm3(shift);
  if(!(length>0))throw new RangeError('Cylinder axis length must be positive');
  const axis=normalize3(shift),base=cylinder.parameters?.origin||{x:0,y:0,z:0},n=plane.normal,axisDot=dot3(n,axis),signed=signedDistanceToPlane(base,plane);
  if(Math.abs(Math.abs(axisDot)-1)<=tolerance) {
    const along=-signed/axisDot;
    if(along< -tolerance||along>length+tolerance)return {kind:'empty',vertices:[],area:0,perimeter:0};
    const center=add3(base,scale3(axis,along));
    return {kind:'circle',center,radius:r,area:Math.PI*r*r,perimeter:2*Math.PI*r,basis:planeLocalBasis(plane),exact:true};
  }
  if(Math.abs(axisDot)<=tolerance) {
    const radialDistance=Math.abs(signed);
    if(radialDistance>r+tolerance)return {kind:'empty',vertices:[],area:0,perimeter:0};
    const halfWidth=Math.sqrt(Math.max(0,r*r-radialDistance*radialDistance)),width=2*halfWidth;
    const radial=normalize3(sub3(n,scale3(axis,axisDot))),tangent=normalize3(cross3(axis,radial)),center=sub3(base,scale3(radial,signed));
    const low=add3(center,scale3(tangent,-halfWidth)),high=add3(center,scale3(tangent,halfWidth)),vertices=[low,high,add3(high,shift),add3(low,shift)];
    return {kind:'rectangle',vertices,width,height:length,area:width*length,perimeter:2*(width+length),exact:true};
  }
  const seed=Math.abs(axis.x)<0.8?{x:1,y:0,z:0}:{x:0,y:1,z:0},radialU=normalize3(cross3(axis,seed)),radialV=normalize3(cross3(axis,radialU)),points=[];
  for(let i=0;i<samples;i++){
    const t=2*Math.PI*i/samples,radial=add3(scale3(radialU,r*Math.cos(t)),scale3(radialV,r*Math.sin(t)));
    const along=-(dot3(n,add3(base,radial))+plane.D)/axisDot;
    if(along>=-tolerance&&along<=length+tolerance)points.push(add3(add3(base,radial),scale3(axis,along)));
  }
  for(const center of [base,add3(base,shift)])points.push(...(circleChordInPlane(center,r,plane,axis,tolerance)||[]));
  return curveResult(points,plane,'Сечение аппроксимировано по боковой поверхности и хордам оснований');
}
export function intersectCone(cone,plane,tolerance=1e-8,samples=360) {
  if(!Number.isFinite(tolerance)||tolerance<=0)throw new RangeError('Tolerance must be positive and finite');
  if(!Number.isInteger(samples)||samples<12)throw new RangeError('Samples must be an integer of at least 12');
  plane=normalizedPlane(plane);
  const r=cone.parameters?.r??cone.radius,h=cone.parameters?.h??cone.height,top=cone.parameters?.topRadius??0;
  if(!(r>0)||!(h>0)||top<0||top>=r)throw new RangeError('Invalid cone dimensions');
  const n=plane.normal,nxy=Math.hypot(n.x,n.y),slope=(top-r)/h;
  if(nxy<=tolerance) {
    const z=-plane.D/n.z;
    if(z< -tolerance||z>h+tolerance)return {kind:'empty',vertices:[],area:0,perimeter:0};
    const radius=r+slope*z;
    if(radius<=tolerance)return {kind:'point',center:{x:0,y:0,z},radius:0,area:0,perimeter:0};
    return {kind:'circle',center:{x:0,y:0,z},radius,area:Math.PI*radius*radius,perimeter:2*Math.PI*radius,basis:planeLocalBasis(plane),exact:true};
  }
  const offset=plane.D/nxy;
  if(Math.abs(n.z)<=tolerance) {
    const distance=Math.abs(offset);
    if(distance>r+tolerance)return {kind:'empty',vertices:[],area:0,perimeter:0};
    const ex={x:n.x/nxy,y:n.y/nxy,z:0},ey={x:-ex.y,y:ex.x,z:0},foot=scale3(ex,-offset);
    const baseHalf=Math.sqrt(Math.max(0,r*r-distance*distance)),baseA=add3(foot,scale3(ey,-baseHalf)),baseB=add3(foot,scale3(ey,baseHalf));
    let vertices,topDistance=distance;
    if(top>0&&distance<=top+tolerance) {
      const topHalf=Math.sqrt(Math.max(0,top*top-distance*distance)),topA={x:foot.x-ey.x*topHalf,y:foot.y-ey.y*topHalf,z:h},topB={x:foot.x+ey.x*topHalf,y:foot.y+ey.y*topHalf,z:h};
      vertices=[baseA,baseB,topB,topA];
    } else {
      const z=top===0?h:Math.min(h,Math.max(0,(r-distance)/(-slope)));
      const apex={x:foot.x,y:foot.y,z};
      vertices=[baseA,baseB,apex];
    }
    const ordered=vertices;
    return {kind:'polygon',vertices:ordered,area:polygonArea(ordered),perimeter:perimeter(ordered),exact:true};
  }
  const points=[];
  for(let i=0;i<samples;i++){
    const t=2*Math.PI*i/samples,radial=n.x*Math.cos(t)+n.y*Math.sin(t),denom=n.z+slope*radial;
    if(Math.abs(denom)<=tolerance)continue;
    const z=-(plane.D+r*radial)/denom;
    if(z>=-tolerance&&z<=h+tolerance){const radius=r+slope*z;points.push({x:radius*Math.cos(t),y:radius*Math.sin(t),z});}
  }
  points.push(...(horizontalCircleChord(0,r,plane,tolerance)||[]));
  points.push(...(horizontalCircleChord(h,top,plane,tolerance)||[]));
  return curveResult(points,plane,'Сечение аппроксимировано по образующим и хордам оснований');
}
export function intersectCurvedSolid(solid,plane,options={}) {
  if(solid.kind==='sphere')return intersectSphere(solid,plane,options.tolerance);
  if(solid.kind==='cylinder')return intersectCylinder(solid,plane,options.tolerance,options.samples);
  if(solid.kind==='cone')return intersectCone(solid,plane,options.tolerance,options.samples);
  throw new RangeError('Curved section is not supported for this solid');
}


/** Triangulate an ordered planar section into index triples for the 3D renderer. */
export function triangulateSection(section, plane) {
  if (!section || !Array.isArray(section.vertices) || section.vertices.length < 3) {
    throw new TypeError('A polygon section with at least three vertices is required');
  }
  if (!plane?.normal || !Number.isFinite(plane.D)) {
    throw new TypeError('A valid section plane is required');
  }
  const coordinates = section.vertices.map(point => projectToPlaneCoordinates(point, plane));
  const flat = coordinates.flatMap(point => [point.x, point.y]);
  const indices = earcut(flat);
  if (indices.length !== (section.vertices.length - 2) * 3) {
    throw new Error('Section triangulation did not produce a complete polygon mesh');
  }
  const triangles = [];
  for (let i = 0; i < indices.length; i += 3) {
    triangles.push([indices[i], indices[i + 1], indices[i + 2]]);
  }
  return { vertices: section.vertices, triangles };
}
