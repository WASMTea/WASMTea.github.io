# WASMTea

A browser-based graph editing and analysis framework built with Rust and WebAssembly.

Live at: **[wasmtea.github.io](https://wasmtea.github.io)**

Source code: [github.com/rostam/WASMTea](https://github.com/rostam/WASMTea)

---

## Pages

### [Home](index.html)
Landing page describing the project and linking to both tools.

### [Graph Editor](graph.html)
Interactive graph editor powered by a Rust/WASM engine.

**Drawing**
- Add vertices and edges with the mouse; dedicated Move and Delete tools
- Keyboard shortcuts: `V` vertex · `E` edge · `M` move · `D` delete · `F` fit to view ·
  `A` analyze · `Esc` cancel · `Ctrl+Z` / `Ctrl+Shift+Z` undo/redo
- Pan with middle-drag or `Space`+drag, zoom with the scroll wheel
- Undo/redo history, and the working graph is autosaved to `localStorage`
- Drag a graph file onto the canvas to load it

**Generators**
30+ presets across Classic, Trees, Bipartite & Multipartite, Grids, Random, and
Named graphs (Petersen, Frucht, Grötzsch, Heawood, Pappus, Zachary, …).

**Analysis**
Over 50 invariants: connectivity, bipartiteness, Eulerian paths, diameter/radius,
degree and distance indices (Zagreb, Randić, Wiener, Szeged, Mostar, …),
eccentricity indices, spectral quantities, matching, and the NP-hard trio
(independent set, vertex cover, clique) plus Hamiltonicity.

**Witness highlighting** — click any highlightable result and the structure that
proves it is painted onto the drawing: the actual maximum clique, the greedy
colouring, the Hamiltonian cycle, a diametral path, the bipartition, the maximum
matching, the shortest cycle, or the connected components.

**Renderers** — a labelled 2D canvas below 200 vertices / 600 edges, switching
automatically to a force-directed WebGL renderer (VivaGraph) above it, with live
physics controls. You can also switch manually with the badge in the header.

### [Conjecture Checker](conjecture.html)
Batch graph analysis for exploring and testing graph-theoretic conjectures.

**Graph sources**
- Upload a `.g6` file (McKay Graph6 format) — each line is one graph
- Generator sweep — choose a graph type and give each parameter a min, max and
  step; the tool enumerates every combination (Cartesian product)

**Metrics**
Over 40 metrics in collapsible groups: Basic, Properties, Connectivity, Degree
Indices, Distance Indices, Spectral, and NP-Hard.

**Conjecture expression**
Any JavaScript expression over the metric names, e.g. `wiener <= n*(n-1)/2`.
Syntax is validated as you type, and metrics referenced by the expression are
added to the results table automatically.

**Results**
- Filter chips jump straight to counterexamples; a run that finds failures
  switches to them automatically
- Every column sorts
- Click a row to preview that graph
- Cancel a long run at any time; progress shows a real denominator
- Download the current view as CSV

---

## Development

```bash
npm install
npm test          # vitest — unit tests for the JS modules
```

Serve the directory over HTTP (ES modules and WASM won't load from `file://`):

```bash
python3 -m http.server 8000
```

### Layout

```
css/app.css        design tokens + shared components
js/generators.js   graph generators
js/reports.js      extended metric computation
js/conjecture.js   batch analysis, sweeps, expression evaluation
js/witness.js      witness-returning algorithms (clique, colouring, cycles, …)
js/history.js      undo/redo stack + localStorage autosave
js/io.js           import/export: JSON, GraphML, GML, DOT, CSV, Graph6
js/ui.js           toasts, accessible menus, theme, shared nav
graph/pkg/         Rust/WASM graph engine (wasm-bindgen output)
test/              vitest suites
```

---

## Tech stack

- **Rust + wasm-bindgen** — graph engine and algorithms for the canvas editor
- **VivaGraph** — force-directed WebGL rendering for large graphs
- **HTML5 Canvas** — 2D rendering
- **Vanilla ES modules** — no build step, no framework
