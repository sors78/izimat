# PNG and PDF export

## PNG scene export

The 3D renderer exports its current WebGL canvas through `Geometry3DRenderer.exportPNG()`.
It temporarily renders at a 2× device pixel ratio, converts the preserved drawing buffer
to a PNG Blob, and restores the renderer's previous pixel ratio and dimensions in a
`finally` block. The UI disables the export button during capture and reports WebGL,
canvas, and Blob failures without affecting the active scene.

## PDF report

The report uses the already-installed `jspdf` dependency. Report pages are rendered to
canvas using the application's locally bundled Noto Sans font and then embedded as JPEG
page images in the PDF. This intentionally rasterizes text: it avoids jsPDF's built-in
standard-font limitation for Cyrillic and preserves Russian glyphs exactly as rendered by
the browser. Text is not selectable or searchable in this PDF format.

Noto Sans is supplied by the existing `@fontsource/noto-sans` package (already a project
dependency) and is distributed under the SIL Open Font License 1.1. The application
imports its 400 and 700 CSS font faces in `stereometry-ui.js`; Vite bundles the font
assets locally, so export does not depend on a remote font service. The license text is
available in the installed package's `LICENSE` file and at the SIL OFL project site.

PDF report content is drawn with Canvas `fillText` rather than interpolated into HTML.
Long reports flow to additional A4 pages. A scene image is included when the WebGL canvas
is available; otherwise the report is still generated with a clear note.
