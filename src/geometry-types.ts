/** Typed contracts shared by the IZIMAT 3.0 geometry engines. */
export interface Point3D { x: number; y: number; z: number }
export interface Vector3D { x: number; y: number; z: number }
export interface Plane3D { normal: Vector3D; D: number; source?: string }
export interface Line3D { point: Point3D; direction: Vector3D }
export interface Polyhedron3D {
  type: string;
  kind: 'polyhedron';
  vertices: Point3D[];
  edges: [number, number][];
  faces: number[][];
  parameters: Record<string, number>;
  properties: Record<string, number | number[]>;
}
export type PlaneRelation =
  | { relation: 'coincident' }
  | { relation: 'parallel'; distance: number }
  | { relation: 'intersecting'; line: Line3D };
export interface SectionResult {
  kind: 'empty' | 'point' | 'degenerate' | 'polygon' | 'circle' | 'curve' | 'rectangle' | 'partial';
  vertices?: Point3D[];
  area?: number;
  perimeter?: number;
}
