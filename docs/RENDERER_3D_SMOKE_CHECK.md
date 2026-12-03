# 3D renderer — targeted smoke check

Scope: `renderer-3d.js`, its stereometry UI integration, and the WebGL lifecycle.

## Automated coverage
- `renderer-3d.test.js` verifies the visibility contract for all seven render modes, including the distinction between **Без рёбер** (solid surface without edge overlay) and **Только рёбра** (edge overlay only).
- The renderer reports WebGL context loss through the UI callback; the viewport displays a readable error and scene-only controls/exports are disabled.
- Camera preset helpers are tested for a constant orbit radius, and camera fitting accounts for narrow portrait viewports.
- These tests cover pure rendering policies and camera math. They do not simulate a real GPU or claim to verify physical WebGL context loss/recovery.

## Manual smoke check (desktop)
1. Open **Стереометрия** and confirm that a solid is visible in the 3D viewport.
2. Drag with the primary mouse button: the camera orbits around the target.
3. Use the wheel to zoom; use the secondary mouse button to pan.
4. Select **Сверху**, **Спереди**, **Сбоку**, then **Изометрия**. Preset changes must keep the same camera-to-target distance; the top view must remain stable rather than roll or flip.
5. Resize the viewport to a narrow portrait shape and confirm the whole solid remains inside the frame.
6. Change the solid type and at least two dimensions; press **Построить** (or change a parameter) and verify that the rendered geometry changes, not only the metrics.
7. Switch through solid, wireframe, transparent, edges, vertices, and labels display modes. **Без рёбер** must retain the solid surface while hiding the edge overlay.

## Manual smoke check (mobile)
1. Open the stereometry viewport on a touch device.
2. Drag with one finger to orbit; pinch with two fingers to zoom and pan. The OrbitControls touch mapping is explicit: one finger rotates, two fingers dolly/pan.
3. Scroll the page by starting the gesture outside the viewport. The canvas captures gestures only while the pointer is over the 3D scene.

## Resource lifecycle
1. Inspect the browser's WebGL context count before and after navigating between application tabs. The app mounts the stereometry workspace once and retains that single renderer; it must not create another context on each tab visit.
2. If the mount is disposed by its owner, confirm that animation frames, resize observer, pointer/context listeners, controls, geometries, materials, textures, and WebGL context are released.
3. Repeat solid changes and verify that prior geometry/material/label textures are not retained.

## Failure handling
Use a browser/profile with WebGL disabled (or block WebGL context creation). The viewport must show a readable unavailable message, scene-only controls and exports must be disabled, and the rest of the calculator/application must remain usable.
If the context is lost after successful startup, the viewport must show a readable stopped-scene message and disable scene-only controls/exports.

This checklist contains manual device/browser checks that are not claimed as completed by automated tests.
