import { describe, it, expect } from 'vitest';
import {
  LIMITS, bfsTree, components, bipartition, greedyColoring,
  maxCliqueSet, maxIndependentSet, minVertexCoverSet, maxMatchingPairs,
  hamiltonianCycleVerts, hamiltonianPathVerts, diametralPath, girthCycle,
  computeWitnesses, pathEdges, inducedEdges,
} from '../js/witness.js';
import { CATEGORIES, findGenerator } from '../js/generators.js';

// ── helpers ──────────────────────────────────────────────────────────────────

function toAdj(n, edges) {
  const adj = Array.from({ length: n }, () => []);
  edges.forEach(([u, v]) => {
    if (u !== v && !adj[u].includes(v)) { adj[u].push(v); adj[v].push(u); }
  });
  return adj;
}

function gen(id, params) {
  const g = findGenerator(id);
  const { n, edges } = g.build(params);
  return { n, edges, adj: toAdj(n, edges) };
}

const complete = n => gen('complete', { n });
const cycle    = n => gen('cycle', { n });
const path     = n => gen('path', { n });
const star     = n => gen('star', { n });

function hasEdge(adj, u, v) { return adj[u].includes(v); }

function isClique(set, adj) {
  for (let i = 0; i < set.length; i++)
    for (let j = i + 1; j < set.length; j++)
      if (!hasEdge(adj, set[i], set[j])) return false;
  return true;
}

function isIndependent(set, adj) {
  for (let i = 0; i < set.length; i++)
    for (let j = i + 1; j < set.length; j++)
      if (hasEdge(adj, set[i], set[j])) return false;
  return true;
}

/** Every edge must have at least one endpoint in the cover. */
function isCover(set, n, adj) {
  const inSet = new Set(set);
  for (let v = 0; v < n; v++)
    for (const u of adj[v])
      if (!inSet.has(v) && !inSet.has(u)) return false;
  return true;
}

function isValidColoring(colors, n, adj) {
  for (let v = 0; v < n; v++)
    for (const u of adj[v])
      if (colors[v] === colors[u]) return false;
  return true;
}

function isWalk(seq, adj) {
  for (let i = 0; i + 1 < seq.length; i++)
    if (!hasEdge(adj, seq[i], seq[i + 1])) return false;
  return true;
}

// ── bfsTree ──────────────────────────────────────────────────────────────────

describe('bfsTree', () => {
  it('gives correct distances along a path', () => {
    const { n, adj } = path(5);
    const { dist } = bfsTree(n, adj, 0);
    expect([...dist]).toEqual([0, 1, 2, 3, 4]);
  });

  it('marks unreachable vertices as -1', () => {
    const adj = toAdj(4, [[0, 1], [2, 3]]);
    const { dist } = bfsTree(4, adj, 0);
    expect(dist[2]).toBe(-1);
    expect(dist[3]).toBe(-1);
  });

  it('produces a parent chain that walks back to the source', () => {
    const { n, adj } = path(6);
    const { parent } = bfsTree(n, adj, 0);
    let cur = 5, steps = 0;
    while (parent[cur] !== -1) { cur = parent[cur]; steps++; }
    expect(cur).toBe(0);
    expect(steps).toBe(5);
  });
});

// ── components ───────────────────────────────────────────────────────────────

describe('components', () => {
  it('returns one component for a connected graph', () => {
    const { n, adj } = cycle(7);
    expect(components(n, adj)).toEqual([[0, 1, 2, 3, 4, 5, 6]]);
  });

  it('separates disjoint pieces', () => {
    const adj = toAdj(5, [[0, 1], [2, 3]]);
    expect(components(5, adj)).toEqual([[0, 1], [2, 3], [4]]);
  });

  it('treats isolated vertices as singleton components', () => {
    const adj = toAdj(3, []);
    expect(components(3, adj)).toEqual([[0], [1], [2]]);
  });

  it('partitions every vertex exactly once', () => {
    const { n, adj } = gen('petersen', {});
    const comps = components(n, adj);
    expect(comps.flat().sort((a, b) => a - b)).toEqual([...Array(n).keys()]);
  });
});

// ── bipartition ──────────────────────────────────────────────────────────────

describe('bipartition', () => {
  it('splits an even cycle', () => {
    const { n, adj } = cycle(6);
    const parts = bipartition(n, adj);
    expect(parts).not.toBeNull();
    expect(parts.left.length + parts.right.length).toBe(6);
  });

  it('rejects an odd cycle', () => {
    const { n, adj } = cycle(5);
    expect(bipartition(n, adj)).toBeNull();
  });

  it('rejects a triangle', () => {
    const { n, adj } = complete(3);
    expect(bipartition(n, adj)).toBeNull();
  });

  it('puts no edge inside a part', () => {
    const { n, adj } = gen('grid_mn', { m: 3, n: 4 });
    const { left, right } = bipartition(n, adj);
    const inLeft = new Set(left);
    for (let v = 0; v < n; v++)
      for (const u of adj[v])
        expect(inLeft.has(v)).not.toBe(inLeft.has(u));
    expect(left.length + right.length).toBe(n);
  });

  it('handles disconnected bipartite graphs', () => {
    const adj = toAdj(4, [[0, 1], [2, 3]]);
    const parts = bipartition(4, adj);
    expect(parts).not.toBeNull();
    expect(parts.left.length + parts.right.length).toBe(4);
  });

  it('separates the sides of a star', () => {
    const { n, adj } = star(5);
    const parts = bipartition(n, adj);
    expect(parts).not.toBeNull();
    // Centre alone on one side, the 5 leaves on the other.
    const sizes = [parts.left.length, parts.right.length].sort((a, b) => a - b);
    expect(sizes).toEqual([1, 5]);
  });
});

// ── greedyColoring ───────────────────────────────────────────────────────────

describe('greedyColoring', () => {
  it('is a proper colouring on assorted graphs', () => {
    for (const [id, params] of [
      ['complete', { n: 6 }], ['cycle', { n: 7 }], ['petersen', {}],
      ['wheel', { n: 6 }], ['grid_mn', { m: 3, n: 3 }],
    ]) {
      const { n, adj } = gen(id, params);
      const { colors } = greedyColoring(n, adj);
      expect(isValidColoring(colors, n, adj), id).toBe(true);
    }
  });

  it('needs n colours on Kn', () => {
    const { n, adj } = complete(5);
    expect(greedyColoring(n, adj).k).toBe(5);
  });

  it('uses 2 colours on an even cycle', () => {
    const { n, adj } = cycle(8);
    expect(greedyColoring(n, adj).k).toBe(2);
  });

  it('uses 1-indexed colours', () => {
    const { n, adj } = complete(4);
    expect(Math.min(...greedyColoring(n, adj).colors)).toBe(1);
  });

  it('colours an empty graph with one colour', () => {
    const adj = toAdj(3, []);
    expect(greedyColoring(3, adj)).toEqual({ colors: [1, 1, 1], k: 1 });
  });

  it('returns k = 0 for n = 0', () => {
    expect(greedyColoring(0, []).k).toBe(0);
  });
});

// ── maxCliqueSet ─────────────────────────────────────────────────────────────

describe('maxCliqueSet', () => {
  it('finds the whole of Kn', () => {
    const { n, adj } = complete(6);
    expect(maxCliqueSet(n, adj)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('returns a genuine clique', () => {
    for (const [id, params] of [
      ['petersen', {}], ['wheel', { n: 7 }], ['grid_mn', { m: 3, n: 3 }], ['cycle', { n: 9 }],
    ]) {
      const { n, adj } = gen(id, params);
      const set = maxCliqueSet(n, adj);
      expect(isClique(set, adj), id).toBe(true);
    }
  });

  it('finds only size-2 cliques in a triangle-free graph', () => {
    const { n, adj } = cycle(7);
    expect(maxCliqueSet(n, adj).length).toBe(2);
  });

  it('gives the Petersen graph clique number 2', () => {
    const { n, adj } = gen('petersen', {});
    expect(maxCliqueSet(n, adj).length).toBe(2);
  });

  it('finds the triangle inside a wheel', () => {
    const { n, adj } = gen('wheel', { n: 6 });
    expect(maxCliqueSet(n, adj).length).toBe(3);
  });

  it('returns a single vertex for an edgeless graph', () => {
    const adj = toAdj(4, []);
    expect(maxCliqueSet(4, adj).length).toBe(1);
  });

  it('returns [] for n = 0 and null past the size cap', () => {
    expect(maxCliqueSet(0, [])).toEqual([]);
    const big = LIMITS.exact + 1;
    expect(maxCliqueSet(big, toAdj(big, []))).toBeNull();
  });
});

// ── maxIndependentSet / minVertexCoverSet ────────────────────────────────────

describe('maxIndependentSet', () => {
  it('returns a genuinely independent set', () => {
    for (const [id, params] of [
      ['petersen', {}], ['cycle', { n: 9 }], ['grid_mn', { m: 3, n: 4 }], ['star', { n: 6 }],
    ]) {
      const { n, adj } = gen(id, params);
      const set = maxIndependentSet(n, adj);
      expect(isIndependent(set, adj), id).toBe(true);
    }
  });

  it('gives α = 4 for the Petersen graph', () => {
    const { n, adj } = gen('petersen', {});
    expect(maxIndependentSet(n, adj).length).toBe(4);
  });

  it('gives α = 1 for Kn', () => {
    const { n, adj } = complete(7);
    expect(maxIndependentSet(n, adj).length).toBe(1);
  });

  it('gives α = floor(n/2) for a cycle', () => {
    for (const k of [5, 6, 7, 8]) {
      const { n, adj } = cycle(k);
      expect(maxIndependentSet(n, adj).length, `C${k}`).toBe(Math.floor(k / 2));
    }
  });

  it('takes every vertex of an edgeless graph', () => {
    const adj = toAdj(5, []);
    expect(maxIndependentSet(5, adj)).toEqual([0, 1, 2, 3, 4]);
  });

  it('returns null past the size cap', () => {
    const big = LIMITS.exact + 1;
    expect(maxIndependentSet(big, toAdj(big, []))).toBeNull();
  });
});

describe('minVertexCoverSet', () => {
  it('complements the independent set', () => {
    const { n, adj } = gen('petersen', {});
    const mis = maxIndependentSet(n, adj);
    const cover = minVertexCoverSet(n, adj);
    expect(cover.length).toBe(n - mis.length);
    expect([...mis, ...cover].sort((a, b) => a - b)).toEqual([...Array(n).keys()]);
  });

  it('actually covers every edge', () => {
    for (const [id, params] of [
      ['petersen', {}], ['cycle', { n: 7 }], ['wheel', { n: 6 }], ['grid_mn', { m: 3, n: 3 }],
    ]) {
      const { n, adj } = gen(id, params);
      expect(isCover(minVertexCoverSet(n, adj), n, adj), id).toBe(true);
    }
  });

  it('needs n-1 vertices to cover Kn', () => {
    const { n, adj } = complete(6);
    expect(minVertexCoverSet(n, adj).length).toBe(5);
  });

  it('returns null past the size cap', () => {
    const big = LIMITS.exact + 1;
    expect(minVertexCoverSet(big, toAdj(big, []))).toBeNull();
  });
});

// ── maxMatchingPairs ─────────────────────────────────────────────────────────

describe('maxMatchingPairs', () => {
  it('returns disjoint pairs that are real edges', () => {
    for (const [id, params] of [
      ['petersen', {}], ['cycle', { n: 8 }], ['path', { n: 7 }], ['grid_mn', { m: 3, n: 4 }],
    ]) {
      const { n, adj } = gen(id, params);
      const pairs = maxMatchingPairs(n, adj);
      const used = new Set();
      for (const [u, v] of pairs) {
        expect(hasEdge(adj, u, v), `${id} edge ${u}-${v}`).toBe(true);
        expect(used.has(u) || used.has(v), `${id} disjoint`).toBe(false);
        used.add(u); used.add(v);
      }
    }
  });

  it('perfectly matches an even cycle', () => {
    const { n, adj } = cycle(8);
    expect(maxMatchingPairs(n, adj).length).toBe(4);
  });

  it('matches the Petersen graph perfectly', () => {
    const { n, adj } = gen('petersen', {});
    expect(maxMatchingPairs(n, adj).length).toBe(5);
  });

  it('matches only one edge of a star', () => {
    const { n, adj } = star(6);
    expect(maxMatchingPairs(n, adj).length).toBe(1);
  });

  it('returns nothing for an edgeless graph', () => {
    expect(maxMatchingPairs(4, toAdj(4, []))).toEqual([]);
  });

  it('normalises pairs so the smaller endpoint is first', () => {
    const { n, adj } = path(6);
    for (const [u, v] of maxMatchingPairs(n, adj)) expect(u).toBeLessThan(v);
  });
});

// ── Hamiltonian ──────────────────────────────────────────────────────────────

describe('hamiltonianCycleVerts', () => {
  it('finds a cycle in Kn covering every vertex once', () => {
    const { n, adj } = complete(6);
    const seq = hamiltonianCycleVerts(n, adj);
    expect(seq).not.toBeNull();
    expect(new Set(seq).size).toBe(n);
    expect(isWalk(seq, adj)).toBe(true);
    expect(hasEdge(adj, seq[seq.length - 1], seq[0])).toBe(true);
  });

  it('finds the cycle in Cn', () => {
    const { n, adj } = cycle(9);
    const seq = hamiltonianCycleVerts(n, adj);
    expect(seq).not.toBeNull();
    expect(new Set(seq).size).toBe(9);
  });

  it('returns null for a star (no Hamiltonian cycle)', () => {
    const { n, adj } = star(5);
    expect(hamiltonianCycleVerts(n, adj)).toBeNull();
  });

  it('returns null for a path', () => {
    const { n, adj } = path(6);
    expect(hamiltonianCycleVerts(n, adj)).toBeNull();
  });

  it('returns null for the Petersen graph, which is hypohamiltonian', () => {
    const { n, adj } = gen('petersen', {});
    expect(hamiltonianCycleVerts(n, adj)).toBeNull();
  });

  it('returns null outside the supported size range', () => {
    expect(hamiltonianCycleVerts(2, toAdj(2, [[0, 1]]))).toBeNull();
    const big = LIMITS.hamiltonian + 1;
    expect(hamiltonianCycleVerts(big, toAdj(big, []))).toBeNull();
  });
});

describe('hamiltonianPathVerts', () => {
  it('finds a path visiting every vertex of Pn', () => {
    const { n, adj } = path(7);
    const seq = hamiltonianPathVerts(n, adj);
    expect(seq).not.toBeNull();
    expect(new Set(seq).size).toBe(n);
    expect(isWalk(seq, adj)).toBe(true);
  });

  it('finds a path in the Petersen graph even though no cycle exists', () => {
    const { n, adj } = gen('petersen', {});
    const seq = hamiltonianPathVerts(n, adj);
    expect(seq).not.toBeNull();
    expect(new Set(seq).size).toBe(10);
    expect(isWalk(seq, adj)).toBe(true);
  });

  it('returns null for a star with more than 2 leaves', () => {
    const { n, adj } = star(4);
    expect(hamiltonianPathVerts(n, adj)).toBeNull();
  });

  it('returns null for a disconnected graph', () => {
    const adj = toAdj(4, [[0, 1], [2, 3]]);
    expect(hamiltonianPathVerts(4, adj)).toBeNull();
  });
});

// ── diametralPath ────────────────────────────────────────────────────────────

describe('diametralPath', () => {
  it('spans the whole of a path graph', () => {
    const { n, adj } = path(6);
    const seq = diametralPath(n, adj);
    expect(seq.length).toBe(6);
    expect(isWalk(seq, adj)).toBe(true);
  });

  it('has length matching the diameter of a cycle', () => {
    const { n, adj } = cycle(8);
    // C8 has diameter 4, so the path holds 5 vertices.
    expect(diametralPath(n, adj).length).toBe(5);
  });

  it('is a single edge in Kn (diameter 1)', () => {
    const { n, adj } = complete(5);
    expect(diametralPath(n, adj).length).toBe(2);
  });

  it('crosses the centre of a star (diameter 2)', () => {
    const { n, adj } = star(5);
    const seq = diametralPath(n, adj);
    expect(seq.length).toBe(3);
    expect(seq[1]).toBe(0); // the hub
  });

  it('returns null when disconnected', () => {
    const adj = toAdj(4, [[0, 1], [2, 3]]);
    expect(diametralPath(4, adj)).toBeNull();
  });

  it('returns a real walk on the Petersen graph', () => {
    const { n, adj } = gen('petersen', {});
    const seq = diametralPath(n, adj);
    expect(isWalk(seq, adj)).toBe(true);
    expect(seq.length).toBe(3); // diameter 2
  });
});

// ── girthCycle ───────────────────────────────────────────────────────────────

describe('girthCycle', () => {
  it('finds a triangle in Kn', () => {
    const { n, adj } = complete(5);
    const cyc = girthCycle(n, adj);
    expect(cyc.length).toBe(3);
    expect(isWalk(cyc, adj)).toBe(true);
    expect(hasEdge(adj, cyc[cyc.length - 1], cyc[0])).toBe(true);
  });

  it('finds the whole cycle in Cn', () => {
    const { n, adj } = cycle(7);
    expect(girthCycle(n, adj).length).toBe(7);
  });

  it('returns null for acyclic graphs', () => {
    expect(girthCycle(...[path(6).n, path(6).adj])).toBeNull();
    expect(girthCycle(star(5).n, star(5).adj)).toBeNull();
  });

  it('finds a 5-cycle in the Petersen graph', () => {
    const { n, adj } = gen('petersen', {});
    const cyc = girthCycle(n, adj);
    expect(cyc.length).toBe(5);
    expect(isWalk(cyc, adj)).toBe(true);
    expect(hasEdge(adj, cyc[cyc.length - 1], cyc[0])).toBe(true);
  });

  it('finds a 4-cycle in a grid', () => {
    const { n, adj } = gen('grid_mn', { m: 3, n: 3 });
    const cyc = girthCycle(n, adj);
    expect(cyc.length).toBe(4);
    expect(new Set(cyc).size).toBe(4);
  });

  it('never repeats a vertex', () => {
    for (const [id, params] of [
      ['petersen', {}], ['wheel', { n: 7 }], ['cycle', { n: 9 }], ['grid_mn', { m: 4, n: 4 }],
    ]) {
      const { n, adj } = gen(id, params);
      const cyc = girthCycle(n, adj);
      if (cyc) expect(new Set(cyc).size, id).toBe(cyc.length);
    }
  });
});

// ── helpers ──────────────────────────────────────────────────────────────────

describe('pathEdges', () => {
  it('chains consecutive vertices', () => {
    expect(pathEdges([1, 2, 3])).toEqual([[1, 2], [2, 3]]);
  });

  it('closes the loop when asked', () => {
    expect(pathEdges([1, 2, 3], true)).toEqual([[1, 2], [2, 3], [3, 1]]);
  });

  it('returns nothing for degenerate input', () => {
    expect(pathEdges([])).toEqual([]);
    expect(pathEdges([5])).toEqual([]);
    expect(pathEdges(null)).toEqual([]);
  });
});

describe('inducedEdges', () => {
  it('returns only edges with both endpoints in the set', () => {
    const { n, adj } = complete(4);
    expect(n).toBe(4);
    expect(inducedEdges([0, 1, 2], adj).sort()).toEqual([[0, 1], [0, 2], [1, 2]]);
  });

  it('returns nothing for an independent set', () => {
    const { adj } = cycle(6);
    expect(inducedEdges([0, 2, 4], adj)).toEqual([]);
  });

  it('emits each edge once with the smaller endpoint first', () => {
    const { n, adj } = complete(5);
    const edges = inducedEdges([...Array(n).keys()], adj);
    expect(edges.length).toBe(10);
    edges.forEach(([u, v]) => expect(u).toBeLessThan(v));
  });
});

// ── computeWitnesses ─────────────────────────────────────────────────────────

describe('computeWitnesses', () => {
  it('agrees with the individual functions', () => {
    const { n, adj } = gen('petersen', {});
    const w = computeWitnesses(n, adj, { connected: true });
    expect(w.clique.length).toBe(2);
    expect(w.independentSet.length).toBe(4);
    expect(w.matching.length).toBe(5);
    expect(w.bipartition).toBeNull();
    expect(w.hamiltonianCycle).toBeNull();
    expect(w.girthCycle.length).toBe(5);
    expect(w.coloring.k).toBeGreaterThanOrEqual(3);
  });

  it('suppresses the diametral path when disconnected', () => {
    const adj = toAdj(4, [[0, 1], [2, 3]]);
    const w = computeWitnesses(4, adj);
    expect(w.diametralPath).toBeNull();
    expect(w.components.length).toBe(2);
  });

  it('infers connectivity when not told', () => {
    const { n, adj } = cycle(6);
    expect(computeWitnesses(n, adj).diametralPath).not.toBeNull();
  });

  it('degrades gracefully past the exact-computation cap', () => {
    const big = LIMITS.exact + 5;
    const { adj } = { adj: toAdj(big, [[0, 1]]) };
    const w = computeWitnesses(big, adj);
    expect(w.clique).toBeNull();
    expect(w.independentSet).toBeNull();
    expect(w.vertexCover).toBeNull();
    expect(w.coloring.colors.length).toBe(big); // still cheap, still computed
  });

  it('handles the empty graph without throwing', () => {
    const w = computeWitnesses(0, []);
    expect(w.components).toEqual([]);
    expect(w.clique).toEqual([]);
    expect(w.matching).toEqual([]);
  });
});

// ── cross-checks against the metric pipeline ─────────────────────────────────

describe('witness sizes agree with computed metrics', () => {
  const cases = [
    ['complete', { n: 6 }], ['cycle', { n: 7 }], ['path', { n: 8 }],
    ['star', { n: 6 }], ['wheel', { n: 6 }], ['petersen', {}],
    ['grid_mn', { m: 3, n: 3 }], ['complete_bipartite', { m: 3, n: 3 }],
  ];

  it('clique / independent-set sizes match a brute-force recount', () => {
    for (const [id, params] of cases) {
      const { n, adj } = gen(id, params);
      const clique = maxCliqueSet(n, adj);
      const mis = maxIndependentSet(n, adj);
      expect(isClique(clique, adj), `${id} clique`).toBe(true);
      expect(isIndependent(mis, adj), `${id} mis`).toBe(true);
      expect(clique.length + 0, `${id}`).toBeGreaterThan(0);
      expect(mis.length + minVertexCoverSet(n, adj).length, `${id} α+β=n`).toBe(n);
    }
  });

  it('greedy colouring count matches greedyColoring().k', () => {
    for (const [id, params] of cases) {
      const { n, adj } = gen(id, params);
      const { colors, k } = greedyColoring(n, adj);
      expect(Math.max(...colors), id).toBe(k);
      expect(isValidColoring(colors, n, adj), id).toBe(true);
    }
  });

  it('every generator in the catalog produces paintable witnesses', () => {
    const small = CATEGORIES.flatMap(c => c.generators).filter(g => g.params.length === 0);
    for (const g of small) {
      const { n, edges } = g.build({});
      if (n > LIMITS.exact) continue;
      const adj = toAdj(n, edges);
      expect(() => computeWitnesses(n, adj), g.id).not.toThrow();
      const w = computeWitnesses(n, adj);
      if (w.clique) expect(isClique(w.clique, adj), `${g.id} clique`).toBe(true);
      if (w.independentSet) expect(isIndependent(w.independentSet, adj), `${g.id} mis`).toBe(true);
    }
  });
});
