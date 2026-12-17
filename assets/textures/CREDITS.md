# Meadow material textures

Local 1024×1024 source maps from Poly Haven (downloaded 2026-12-17), licensed CC0. No runtime requests to the texture provider.

- [Leafy Grass](https://polyhaven.com/a/leafy_grass), Charlotte Baglioni: `grass-ground-color.jpg`, `grass-ground-normal.jpg` (OpenGL tangent normal), `grass-ground-rough.jpg`.
- [Grass Path 2](https://polyhaven.com/a/grass_path_2), Rob Tuytel: `trail-color.jpg`, `trail-normal.jpg` (OpenGL tangent normal), `trail-rough.jpg`.
- [Poly Haven asset license](https://polyhaven.com/license).

Original download URLs, byte counts and SHA-256 checksums are in `sources.json`. Sources are copied unchanged; the renderer tints the grass material to fit the meadow. Fur, bark, stone, cloth and foliage detail maps are small deterministic procedural maps generated locally by game-materials.js. They are independent code-generated materials, not modifications to the source photographs.
