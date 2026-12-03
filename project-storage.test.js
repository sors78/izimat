import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeImportedProject } from './project-storage.js';

const project = { name: 'Пирамида', type: 'stereometry', solid: { type: 'pyramid', parameters: { a: 2, h: 3 } }, workspace: { schemaVersion: 1, nextId: 2, objects: [{ id: 1, kind: 'point', position: { x: 1, y: 2, z: 3 } }] } };
const envelope = (value = project, version = 2) => ({ format: 'izimat-project', schemaVersion: version, project: value });

test('valid v2 project normalizes without writing to IndexedDB', () => {
  const result = normalizeImportedProject(JSON.stringify(envelope()));
  assert.equal(result.name, 'Пирамида'); assert.equal(result.schemaVersion, 2); assert.equal(result.id, undefined);
  assert.equal(result.workspace.objects[0].position.z, 3); assert.ok(Number.isFinite(Date.parse(result.updatedAt)));
});
test('legacy v1 project migrates to current schema', () => {
  const result = normalizeImportedProject(envelope(project, 1));
  assert.equal(result.schemaVersion, 2); assert.equal(result.migratedFrom, 1);
});
test('unsupported format and schema versions are rejected', () => {
  assert.throws(() => normalizeImportedProject({ ...envelope(), format: 'other' }), /Формат или версия/);
  assert.throws(() => normalizeImportedProject(envelope(project, 99)), /Формат или версия/);
});
test('incomplete and non-finite solid parameters are rejected', () => {
  assert.throws(() => normalizeImportedProject(envelope({ ...project, solid: null })), /неполная или повреждена/);
  assert.throws(() => normalizeImportedProject(envelope({ ...project, solid: { ...project.solid, parameters: { a: Infinity } } })), /Некорректное числовое значение/);
});
test('missing references and dependency cycles are rejected before persistence', () => {
  const missing = { ...project, workspace: { schemaVersion: 1, nextId: 3, objects: [{ id: 1, kind: 'point', position: { x: 0, y: 0, z: 0 } }, { id: 2, kind: 'segment', parents: [1, 7] }] } };
  assert.throws(() => normalizeImportedProject(envelope(missing)), /отсутствует зависимый/);
  const cycle = { ...project, workspace: { schemaVersion: 1, nextId: 3, objects: [{ id: 1, kind: 'derived-point', operation: 'midpoint', parents: [2, 2], position: { x: 0, y: 0, z: 0 } }, { id: 2, kind: 'derived-point', operation: 'midpoint', parents: [1, 1], position: { x: 0, y: 0, z: 0 } }] } };
  assert.throws(() => normalizeImportedProject(envelope(cycle)), /цикл зависимостей/);
});
test('invalid construction coordinates and nextId are rejected', () => {
  const badPoint = { ...project, workspace: { schemaVersion: 1, nextId: 2, objects: [{ id: 1, kind: 'point', position: { x: 0, y: NaN, z: 0 } }] } };
  assert.throws(() => normalizeImportedProject(envelope(badPoint)));
  const badNextId = { ...project, workspace: { schemaVersion: 1, nextId: 1, objects: [{ id: 1, kind: 'point', position: { x: 0, y: 0, z: 0 } }] } };
  assert.throws(() => normalizeImportedProject(envelope(badNextId)), /nextId/);
});


test('legacy records normalize timestamps and preserve their original creation date', () => {
  const result = normalizeImportedProject(envelope({ ...project, createdAt: '2024-01-02T03:04:05.000Z', updatedAt: '2024-02-03T04:05:06.000Z' }, 1));
  assert.equal(result.createdAt, '2024-01-02T03:04:05.000Z');
  assert.equal(result.updatedAt, '2024-02-03T04:05:06.000Z');
  assert.equal(result.migratedFrom, 1);
});

test('invalid optional plane and malformed construction records are rejected', () => {
  assert.throws(() => normalizeImportedProject(envelope({ ...project, plane: { A: 1, B: 0, C: NaN, D: 0 } })), /секущая плоскость/);
  assert.throws(() => normalizeImportedProject(envelope({ ...project, workspace: { schemaVersion: 1, nextId: 2, objects: [{ id: 1, kind: 'unknown' }] } })));
});

test('database identifiers are not part of portable imported project data', () => {
  const result = normalizeImportedProject(envelope({ ...project, id: 987 }));
  assert.equal(result.id, undefined);
});
